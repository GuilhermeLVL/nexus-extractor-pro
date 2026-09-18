/**
 * HLS (.m3u8) -> MP4 no navegador (CA-02 do SPEC).
 *
 * Suportado: VOD sem criptografia, playlist mestre (escolhe a variante de maior BANDWIDTH) ou de midia,
 *   - segmentos fMP4 (#EXT-X-MAP): concatena init + segmentos;
 *   - segmentos MPEG-TS: remux para MP4 fragmentado com mux.js (audio e video no mesmo arquivo);
 *   - EXT-X-BYTERANGE (segmento e/ou #EXT-X-MAP referenciando um intervalo de bytes do mesmo arquivo,
 *     comum em CDNs que empacotam varios segmentos num unico recurso): busca via header HTTP `Range`;
 *     se o servidor/proxy ignorar o `Range` e devolver o arquivo inteiro (200 em vez de 206), recorta
 *     o intervalo manualmente a partir da resposta completa.
 * Nao suportado (erro explicito, nunca arquivo falso): transmissao ao vivo, EXT-X-KEY (AES/DRM)
 * e audio em playlist separada (EXT-X-MEDIA TYPE=AUDIO com URI).
 */

import { apiUrl } from '../services/apiBase';

export class HlsConversionError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'HlsConversionError';
    this.code = code;
  }
}

export interface HlsByteRange {
  offset: number;
  length: number;
}

export interface HlsPlaylistInfo {
  mediaPlaylistUrl: string;
  variant?: { bandwidth?: number; resolution?: string; codecs?: string };
  segments: { url: string; duration: number; byterange?: HlsByteRange }[];
  initSegmentUrl?: string;
  initSegmentByterange?: HlsByteRange;
  totalDuration: number;
  container: 'ts' | 'fmp4';
}

export interface HlsConversionResult {
  blob: Blob;
  bytes: number;
  durationSeconds: number;
  segments: number;
  method: 'fmp4-concat' | 'ts-remux';
  variant?: HlsPlaylistInfo['variant'];
  mediaPlaylistUrl: string;
  /** Primeiro DTS (s) de video e audio no primeiro segmento TS de origem, para verificar sincronia. */
  sourceTiming?: { videoFirstDts: number | null; audioFirstDts: number | null };
}

export interface HlsConversionOptions {
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
  /** Limite de memoria (bytes somados dos segmentos). Padrao 600 MB. */
  maxBytes?: number;
  concurrency?: number;
  fetchImpl?: typeof fetch;
  /** Escolhe a variante de MENOR banda (padrao: maior). */
  preferLowestBandwidth?: boolean;
  /** Converte apenas os N primeiros segmentos (previa/testes); a duracao reportada acompanha. */
  maxSegments?: number;
}

const attr = (line: string, name: string): string | undefined => {
  const m = line.match(new RegExp(`${name}=("([^"]*)"|[^,]*)`));
  return m ? m[2] ?? m[1] : undefined;
};

/**
 * Parseia o valor de BYTERANGE ("<length>" ou "<length>@<offset>"). Quando o offset e omitido, o HLS
 * (RFC 8216 §4.3.2.2) define que o intervalo comeca logo apos o ultimo byte do intervalo anterior do
 * mesmo recurso — por isso recebe `previousEnd` como padrao.
 */
const parseByteRange = (value: string, previousEnd: number): HlsByteRange => {
  const [lengthStr, offsetStr] = value.split('@');
  const length = parseInt(lengthStr, 10) || 0;
  const offset = offsetStr !== undefined ? parseInt(offsetStr, 10) || 0 : previousEnd;
  return { offset, length };
};

/** Baixa com fallback para o proxy do servidor quando o CORS bloqueia (web app). */
async function fetchWithFallback(
  url: string,
  fetchImpl: typeof fetch,
  signal?: AbortSignal,
  headers?: Record<string, string>
): Promise<Response> {
  try {
    const res = await fetchImpl(url, { signal, credentials: 'omit', headers });
    if (res.ok) return res;
    throw new HlsConversionError('HTTP', `HTTP ${res.status} em ${url}`);
  } catch (err: any) {
    if (err?.name === 'AbortError') throw err;
    if (err instanceof HlsConversionError) throw err;
    const proxied = await fetchImpl(apiUrl(`/api/proxy-media?url=${encodeURIComponent(url)}`), { signal, headers });
    if (!proxied.ok) throw new HlsConversionError('FETCH_FAILED', `Falha ao baixar ${url} (CORS/rede; proxy HTTP ${proxied.status})`);
    return proxied;
  }
}

/** Le a playlist (mestre ou de midia) e devolve a lista de segmentos da variante escolhida. */
export async function resolveHlsPlaylist(url: string, options: HlsConversionOptions = {}): Promise<HlsPlaylistInfo> {
  const fetchImpl = options.fetchImpl || fetch;
  const text = await (await fetchWithFallback(url, fetchImpl, options.signal)).text();
  if (!text.trimStart().startsWith('#EXTM3U')) {
    throw new HlsConversionError('NOT_HLS', 'O endereco nao retornou uma playlist HLS (#EXTM3U ausente)');
  }
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  // Playlist mestre: escolhe a variante de maior banda
  if (lines.some((l) => l.startsWith('#EXT-X-STREAM-INF'))) {
    const variants: { url: string; bandwidth: number; resolution?: string; codecs?: string; audioGroup?: string }[] = [];
    for (let i = 0; i < lines.length; i++) {
      if (!lines[i].startsWith('#EXT-X-STREAM-INF')) continue;
      const uri = lines.slice(i + 1).find((l) => !l.startsWith('#'));
      if (!uri) continue;
      variants.push({
        url: new URL(uri, url).href,
        bandwidth: Number(attr(lines[i], 'BANDWIDTH')) || 0,
        resolution: attr(lines[i], 'RESOLUTION'),
        codecs: attr(lines[i], 'CODECS'),
        audioGroup: attr(lines[i], 'AUDIO'),
      });
    }
    if (variants.length === 0) throw new HlsConversionError('NO_VARIANTS', 'Playlist mestre sem variantes');
    // Variantes so de audio (CODECS sem avc/hevc/vp9/av1) nao servem quando existe video
    // (benchmark: a menor banda do bipbop da Apple era audio-only e gerava MP4 quase vazio).
    const hasVideoCodec = (codecs?: string) => !codecs || /avc|hvc|hev|vp0?9|av01|dvh/i.test(codecs);
    const withVideo = variants.filter((v) => hasVideoCodec(v.codecs));
    const pool = withVideo.length > 0 ? withVideo : variants;
    const best = pool.sort((a, b) => (options.preferLowestBandwidth ? a.bandwidth - b.bandwidth : b.bandwidth - a.bandwidth))[0];
    const separateAudio = best.audioGroup
      ? lines.some((l) => l.startsWith('#EXT-X-MEDIA') && /TYPE=AUDIO/.test(l) && attr(l, 'GROUP-ID') === best.audioGroup && attr(l, 'URI'))
      : false;
    if (separateAudio) {
      throw new HlsConversionError('SEPARATE_AUDIO', 'Audio em playlist separada (EXT-X-MEDIA) ainda nao e suportado: o MP4 sairia sem som');
    }
    const media = await resolveHlsPlaylist(best.url, options);
    return { ...media, variant: { bandwidth: best.bandwidth, resolution: best.resolution, codecs: best.codecs } };
  }

  if (!lines.some((l) => l.startsWith('#EXT-X-ENDLIST'))) {
    throw new HlsConversionError('LIVE', 'Transmissao ao vivo (sem #EXT-X-ENDLIST) nao pode ser convertida em arquivo');
  }
  const key = lines.find((l) => l.startsWith('#EXT-X-KEY'));
  if (key && attr(key, 'METHOD') !== 'NONE') {
    throw new HlsConversionError('ENCRYPTED', `Conteudo criptografado (${attr(key, 'METHOD')}); conversao nao suportada`);
  }
  const mapLine = lines.find((l) => l.startsWith('#EXT-X-MAP'));
  const initUri = mapLine ? attr(mapLine, 'URI') : undefined;
  const mapByteRangeAttr = mapLine ? attr(mapLine, 'BYTERANGE') : undefined;
  const initSegmentByterange = mapByteRangeAttr ? parseByteRange(mapByteRangeAttr, 0) : undefined;

  const segments: { url: string; duration: number; byterange?: HlsByteRange }[] = [];
  let pendingDuration = 0;
  let pendingByteRange: HlsByteRange | undefined;
  let byteRangeCursor = 0;
  for (const line of lines) {
    if (line.startsWith('#EXTINF:')) {
      pendingDuration = parseFloat(line.slice(8)) || 0;
    } else if (line.startsWith('#EXT-X-BYTERANGE:')) {
      pendingByteRange = parseByteRange(line.slice('#EXT-X-BYTERANGE:'.length), byteRangeCursor);
      byteRangeCursor = pendingByteRange.offset + pendingByteRange.length;
    } else if (!line.startsWith('#')) {
      segments.push({ url: new URL(line, url).href, duration: pendingDuration, byterange: pendingByteRange });
      pendingDuration = 0;
      pendingByteRange = undefined;
    }
  }
  if (segments.length === 0) throw new HlsConversionError('NO_SEGMENTS', 'Playlist sem segmentos');
  if (options.maxSegments && options.maxSegments > 0) segments.splice(options.maxSegments);

  return {
    mediaPlaylistUrl: url,
    segments,
    initSegmentUrl: initUri ? new URL(initUri, url).href : undefined,
    initSegmentByterange,
    totalDuration: segments.reduce((s, x) => s + x.duration, 0),
    container: initUri || segments.every((s) => /\.(m4s|mp4|m4v|cmfv)(\?|$)/i.test(s.url)) ? 'fmp4' : 'ts',
  };
}

/**
 * Reposiciona o inicio de um MP4 fragmentado em 0 subtraindo UMA base comum de todas as trilhas
 * (reescreve moof/traf/tfdt). Preserva o deslocamento relativo audio/video da fonte.
 * O remux padrao do mux.js rebaseava cada trilha separadamente e introduzia desfasagem
 * (185,76 ms medidos no stream bipbop da Apple).
 */
export function rebaseFragmentedMp4(bytes: Uint8Array): { bytes: Uint8Array; baseSeconds: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const typeAt = (o: number) => String.fromCharCode(bytes[o + 4], bytes[o + 5], bytes[o + 6], bytes[o + 7]);
  type Box = { type: string; start: number; header: number; end: number };
  const boxes = (start: number, end: number): Box[] => {
    const list: Box[] = [];
    let o = start;
    while (o + 8 <= end) {
      let size = view.getUint32(o);
      let header = 8;
      if (size === 1) {
        size = Number(view.getBigUint64(o + 8));
        header = 16;
      } else if (size === 0) {
        size = end - o;
      }
      if (size < header || o + size > end) break;
      list.push({ type: typeAt(o), start: o, header, end: o + size });
      o += size;
    }
    return list;
  };
  const child = (box: Box, type: string) => boxes(box.start + box.header, box.end).filter((b) => b.type === type);

  const top = boxes(0, bytes.length);
  const timescales = new Map<number, number>();
  for (const moov of top.filter((b) => b.type === 'moov')) {
    for (const trak of child(moov, 'trak')) {
      const tkhd = child(trak, 'tkhd')[0];
      const mdhd = child(child(trak, 'mdia')[0] ?? trak, 'mdhd')[0];
      if (!tkhd || !mdhd) continue;
      const tkhdVersion = bytes[tkhd.start + tkhd.header];
      const trackId = view.getUint32(tkhd.start + tkhd.header + (tkhdVersion === 1 ? 20 : 12));
      const mdhdVersion = bytes[mdhd.start + mdhd.header];
      timescales.set(trackId, view.getUint32(mdhd.start + mdhd.header + (mdhdVersion === 1 ? 20 : 12)));
    }
  }

  const entries: { trackId: number; offset: number; version: number; value: number }[] = [];
  const first = new Map<number, number>();
  for (const moof of top.filter((b) => b.type === 'moof')) {
    for (const traf of child(moof, 'traf')) {
      const tfhd = child(traf, 'tfhd')[0];
      const tfdt = child(traf, 'tfdt')[0];
      if (!tfhd || !tfdt) continue;
      const trackId = view.getUint32(tfhd.start + tfhd.header + 4);
      const version = bytes[tfdt.start + tfdt.header];
      const offset = tfdt.start + tfdt.header + 4;
      const value = version === 1 ? Number(view.getBigUint64(offset)) : view.getUint32(offset);
      entries.push({ trackId, offset, version, value });
      if (!first.has(trackId)) first.set(trackId, value);
    }
  }
  if (timescales.size === 0 || first.size === 0) return { bytes, baseSeconds: 0 };

  const baseSeconds = Math.min(...Array.from(first, ([id, v]) => v / (timescales.get(id) || 1)));
  if (baseSeconds <= 0) return { bytes, baseSeconds: 0 };
  for (const e of entries) {
    const timescale = timescales.get(e.trackId) || 1;
    const next = Math.max(0, e.value - Math.round(baseSeconds * timescale));
    if (e.version === 1) view.setBigUint64(e.offset, BigInt(next));
    else view.setUint32(e.offset, next);
  }
  return { bytes, baseSeconds };
}

const concatBytes = (parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.byteLength, 0));
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.byteLength;
  }
  return out;
};

interface SegmentDescriptor {
  url: string;
  byterange?: HlsByteRange;
}

async function downloadSegments(descriptors: SegmentDescriptor[], options: HlsConversionOptions): Promise<Uint8Array[]> {
  const fetchImpl = options.fetchImpl || fetch;
  const maxBytes = options.maxBytes ?? 600 * 1024 * 1024;
  const out: Uint8Array[] = new Array(descriptors.length);
  let cursor = 0;
  let done = 0;
  let total = 0;
  const worker = async () => {
    while (cursor < descriptors.length) {
      const index = cursor++;
      const { url, byterange } = descriptors[index];
      const headers = byterange
        ? { Range: `bytes=${byterange.offset}-${byterange.offset + byterange.length - 1}` }
        : undefined;
      const res = await fetchWithFallback(url, fetchImpl, options.signal, headers);
      let bytes = new Uint8Array(await res.arrayBuffer());
      if (byterange && res.status !== 206) {
        // Servidor/proxy ignorou o header Range e devolveu o recurso inteiro: recorta manualmente
        // pelo mesmo intervalo (os offsets do BYTERANGE sao sempre relativos ao arquivo completo).
        bytes = bytes.slice(byterange.offset, byterange.offset + byterange.length);
      }
      total += bytes.byteLength;
      if (total > maxBytes) {
        throw new HlsConversionError('TOO_LARGE', `Video excede o limite de ${Math.round(maxBytes / 1048576)} MB em memoria`);
      }
      out[index] = bytes;
      options.onProgress?.(++done, descriptors.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(options.concurrency ?? 4, descriptors.length) }, worker));
  return out;
}

export async function convertHlsToMp4(playlistUrl: string, options: HlsConversionOptions = {}): Promise<HlsConversionResult> {
  const info = await resolveHlsPlaylist(playlistUrl, options);

  if (info.container === 'fmp4') {
    const descriptors: SegmentDescriptor[] = [
      ...(info.initSegmentUrl ? [{ url: info.initSegmentUrl, byterange: info.initSegmentByterange }] : []),
      ...info.segments.map((s) => ({ url: s.url, byterange: s.byterange })),
    ];
    const parts = await downloadSegments(descriptors, options);
    const { bytes: rebasedFmp4 } = rebaseFragmentedMp4(concatBytes(parts));
    const blob = new Blob([rebasedFmp4 as BlobPart], { type: 'video/mp4' });
    return {
      blob,
      bytes: blob.size,
      durationSeconds: info.totalDuration,
      segments: info.segments.length,
      method: 'fmp4-concat',
      variant: info.variant,
      mediaPlaylistUrl: info.mediaPlaylistUrl,
    };
  }

  const tsParts = await downloadSegments(
    info.segments.map((s) => ({ url: s.url, byterange: s.byterange })),
    options
  );
  const muxModule: any = await import('mux.js');
  const muxjs = muxModule.default ?? muxModule;
  // Tempos da fonte (antes do remux): permitem provar que a conversao nao altera o deslocamento A/V
  let sourceTiming: HlsConversionResult['sourceTiming'];
  try {
    const inspected = muxjs.mp2t.tools.inspect(tsParts[0]);
    sourceTiming = {
      videoFirstDts: inspected?.video?.[0]?.dtsTime ?? null,
      audioFirstDts: inspected?.audio?.[0]?.dtsTime ?? null,
    };
  } catch {
    sourceTiming = undefined;
  }
  // keepOriginalTimestamps preserva o deslocamento A/V da fonte; o inicio e zerado depois por rebaseFragmentedMp4
  const transmuxer = new muxjs.mp4.Transmuxer({ remux: true, keepOriginalTimestamps: true });
  const output: Uint8Array[] = [];
  let initWritten = false;
  let hasVideo = false;
  let hasAudio = false;
  transmuxer.on('data', (segment: any) => {
    if (!initWritten && segment.initSegment?.byteLength) {
      output.push(new Uint8Array(segment.initSegment));
      initWritten = true;
    }
    if (segment.type === 'combined' || segment.type === 'video') hasVideo = hasVideo || Boolean(segment.info?.width || segment.type === 'combined');
    hasAudio = hasAudio || segment.type === 'combined' || segment.type === 'audio';
    output.push(new Uint8Array(segment.data));
  });
  for (const part of tsParts) {
    if (options.signal?.aborted) throw new DOMException('Cancelado', 'AbortError');
    transmuxer.push(part);
    transmuxer.flush();
  }
  const inputBytes = tsParts.reduce((s, p) => s + p.byteLength, 0);
  const { bytes: rebasedTs } = rebaseFragmentedMp4(concatBytes(output));
  const blob = new Blob([rebasedTs as BlobPart], { type: 'video/mp4' });
  // O MP4 remuxado deve ter tamanho da mesma ordem dos TS (so muda o container, ~10-20% de overhead TS)
  if (!initWritten || output.length < 2 || blob.size < inputBytes * 0.5) {
    throw new HlsConversionError(
      'REMUX_EMPTY',
      `O remux nao produziu MP4 valido (${blob.size} bytes a partir de ${inputBytes} bytes de TS; fluxos H.264/AAC nao reconhecidos)`
    );
  }
  return {
    blob,
    bytes: blob.size,
    durationSeconds: info.totalDuration,
    segments: info.segments.length,
    method: 'ts-remux',
    variant: info.variant,
    mediaPlaylistUrl: info.mediaPlaylistUrl,
    sourceTiming,
  };
}

export const isHlsUrl = (url?: string) => Boolean(url && /\.m3u8(\?|#|$)/i.test(url));
