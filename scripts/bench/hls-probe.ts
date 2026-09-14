/**
 * CA-02 — Sonda: o que o app realmente salva quando o item e um stream HLS.
 *
 * Nao ha conversao HLS -> MP4 no codigo (ver audit/evidence/bench/README.md). Esta sonda so documenta, com
 * um stream publico de teste, quais bytes o caminho de ZIP do dock gravaria com extensao .mp4
 * (src/components/NexusExtractorDock.tsx:842 e 852-860: busca item.src via /api/proxy-media, que repassa
 * os bytes sem transformacao em server.ts:134-152).
 *
 * Uso: npx tsx scripts/bench/hls-probe.ts
 */
import fs from 'fs';
import path from 'path';
import { BENCH_DIR, environment, mergeResults, politeFetch } from './lib/common';

const STREAM = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8';

async function main() {
  const env = environment();
  const res = await politeFetch(STREAM, { retries: 2 });
  const buf = new Uint8Array(await res.arrayBuffer());
  const text = Buffer.from(buf).toString('utf8');
  const hasFtyp = buf.length > 12 && Buffer.from(buf.slice(4, 8)).toString('latin1') === 'ftyp';
  const variants = text.split('\n').filter((l) => l.trim() && !l.startsWith('#'));

  let media: Record<string, unknown> | null = null;
  if (variants.length) {
    const mediaUrl = new URL(variants[0].trim(), STREAM).toString();
    const mres = await politeFetch(mediaUrl, { retries: 2 });
    const mtext = await mres.text();
    const segs = mtext.split('\n').filter((l) => l.trim() && !l.startsWith('#'));
    const durations = [...mtext.matchAll(/#EXTINF:([\d.]+)/g)].map((m) => Number(m[1]));
    media = {
      url: mediaUrl,
      status: mres.status,
      segments: segs.length,
      segmentExtensions: [...new Set(segs.map((s) => path.extname(s.split('?')[0]) || '(sem extensao)'))],
      totalDurationS: Math.round(durations.reduce((a, b) => a + b, 0) * 10) / 10,
    };
  }

  const result = {
    criterion: 'CA-02: manifesto HLS interceptado, chunks baixados em memoria e .mp4 com audio e video sincronizados (SPEC.md:117)',
    status: 'nao implementado',
    environment: env,
    probe: {
      stream: STREAM,
      httpStatus: res.status,
      contentType: res.headers.get('content-type'),
      bytes: buf.byteLength,
      startsWithEXTM3U: text.startsWith('#EXTM3U'),
      isMp4_ftypBoxAtOffset4: hasFtyp,
      variantPlaylists: variants.length,
      firstVariant: media,
      interpretation:
        'Os bytes que o ZIP do dock gravaria como <dominio>_video_<id>_<n>.mp4 sao o texto da playlist m3u8, nao um MP4. Nenhum segmento e baixado.',
    },
    measured: false,
    notMeasuredReason: 'Nao existe codigo de concatenacao/remux de segmentos nem geracao de MP4 para medir.',
  };
  mergeResults('CA-02', result);
  fs.writeFileSync(path.join(BENCH_DIR, 'hls-probe.json'), JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(result, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
