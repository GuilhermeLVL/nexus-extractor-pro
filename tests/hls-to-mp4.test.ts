/**
 * Testes da leitura de playlists HLS (sem rede; fetch simulado).
 * Execucao: npx tsx tests/hls-to-mp4.test.ts
 */

import { resolveHlsPlaylist, HlsConversionError, isHlsUrl, rebaseFragmentedMp4, convertHlsToMp4 } from '../src/utils/hlsToMp4';

// --- construtor minimo de caixas MP4 para o teste de rebase ---
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u64 = (n: number) => [...u32(Math.floor(n / 2 ** 32)), ...u32(n >>> 0)];
const box = (type: string, ...payload: number[][]) => {
  const body = payload.flat();
  return [...u32(8 + body.length), ...Array.from(type, (c) => c.charCodeAt(0)), ...body];
};
const trak = (trackId: number, timescale: number, handler: string) =>
  box(
    'trak',
    box('tkhd', [0, 0, 0, 0], u32(0), u32(0), u32(trackId)),
    box('mdia', box('mdhd', [0, 0, 0, 0], u32(0), u32(0), u32(timescale), u32(0), [0, 0, 0, 0]), box('hdlr', [0, 0, 0, 0], u32(0), Array.from(handler, (c) => c.charCodeAt(0)), new Array(12).fill(0)))
  );
const moof = (trackId: number, baseDecode: number, version: 0 | 1) =>
  box('moof', box('traf', box('tfhd', [0, 0, 0, 0], u32(trackId)), box('tfdt', [version, 0, 0, 0], version === 1 ? u64(baseDecode) : u32(baseDecode))));
const readTfdt = (bytes: Uint8Array, occurrence: number, version: 0 | 1) => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let found = -1;
  for (let i = 0; i + 4 <= bytes.length; i++) {
    if (bytes[i] === 0x74 && bytes[i + 1] === 0x66 && bytes[i + 2] === 0x64 && bytes[i + 3] === 0x74 && ++found === occurrence) {
      const off = i + 4 + 4;
      return version === 1 ? Number(view.getBigUint64(off)) : view.getUint32(off);
    }
  }
  return NaN;
};

let passed = 0;
let failed = 0;
const assert = (cond: boolean, name: string) => {
  if (cond) {
    console.log(`  [PASS] ${name}`);
    passed++;
  } else {
    console.error(`  [FAIL] ${name}`);
    failed++;
  }
};

const fakeFetch = (files: Record<string, string>) =>
  (async (url: string) => {
    const body = files[String(url)];
    return body === undefined ? new Response('not found', { status: 404 }) : new Response(body, { status: 200 });
  }) as unknown as typeof fetch;

/** Simula um servidor que respeita (ou, com `ignoreRange`, ignora) o header HTTP Range. */
const fakeRangeFetch = (files: Record<string, string>, opts: { ignoreRange?: boolean } = {}) =>
  (async (url: string, init?: RequestInit) => {
    const body = files[String(url)];
    if (body === undefined) return new Response('not found', { status: 404 });
    const rangeHeader = (init?.headers as Record<string, string> | undefined)?.Range;
    const match = !opts.ignoreRange && rangeHeader?.match(/bytes=(\d+)-(\d+)/);
    if (match) {
      const start = Number(match[1]);
      const end = Number(match[2]);
      return new Response(body.slice(start, end + 1), { status: 206 });
    }
    return new Response(body, { status: 200 });
  }) as unknown as typeof fetch;

async function expectCode(promise: Promise<unknown>, code: string, name: string) {
  try {
    await promise;
    assert(false, `${name} (nao lancou)`);
  } catch (err) {
    assert(err instanceof HlsConversionError && err.code === code, `${name} -> ${(err as any)?.code}: ${(err as any)?.message}`);
  }
}

const VOD_TS = `#EXTM3U
#EXT-X-VERSION:3
#EXT-X-TARGETDURATION:10
#EXTINF:10.0,
seg0.ts
#EXTINF:9.5,
seg1.ts
#EXTINF:4.25,
https://cdn.example.com/abs/seg2.ts
#EXT-X-ENDLIST`;

async function run() {
  console.log('\n[1] Playlist de midia VOD com TS');
  const info = await resolveHlsPlaylist('https://v.example.com/path/media.m3u8', { fetchImpl: fakeFetch({ 'https://v.example.com/path/media.m3u8': VOD_TS }) });
  assert(info.container === 'ts', 'container TS detectado');
  assert(info.segments.length === 3 && info.segments[0].url === 'https://v.example.com/path/seg0.ts', 'URLs relativas resolvidas');
  assert(info.segments[2].url === 'https://cdn.example.com/abs/seg2.ts', 'URL absoluta preservada');
  assert(Math.abs(info.totalDuration - 23.75) < 1e-9, `duracao somada dos EXTINF (${info.totalDuration})`);

  console.log('\n[2] Playlist mestre: escolhe variante');
  const master = `#EXTM3U
#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=640x360,CODECS="avc1.4d401e,mp4a.40.2"
low/index.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=5000000,RESOLUTION=1920x1080
hi/index.m3u8`;
  const files = {
    'https://v.example.com/master.m3u8': master,
    'https://v.example.com/low/index.m3u8': VOD_TS,
    'https://v.example.com/hi/index.m3u8': VOD_TS,
  };
  const hi = await resolveHlsPlaylist('https://v.example.com/master.m3u8', { fetchImpl: fakeFetch(files) });
  assert(hi.variant?.bandwidth === 5000000 && hi.mediaPlaylistUrl.endsWith('/hi/index.m3u8'), 'padrao: maior banda');
  const low = await resolveHlsPlaylist('https://v.example.com/master.m3u8', { fetchImpl: fakeFetch(files), preferLowestBandwidth: true });
  assert(low.variant?.resolution === '640x360', 'opcao: menor banda');
  const limited = await resolveHlsPlaylist('https://v.example.com/master.m3u8', { fetchImpl: fakeFetch(files), maxSegments: 2 });
  assert(limited.segments.length === 2 && Math.abs(limited.totalDuration - 19.5) < 1e-9, 'maxSegments limita segmentos e duracao');

  {
    const withAudioOnly = `#EXTM3U
#EXT-X-STREAM-INF:BANDWIDTH=65000,CODECS="mp4a.40.2"
audio/index.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=300000,CODECS="avc1.4d400d,mp4a.40.2"
low/index.m3u8`;
    const lowest = await resolveHlsPlaylist('https://v.example.com/m2.m3u8', {
      preferLowestBandwidth: true,
      fetchImpl: fakeFetch({ 'https://v.example.com/m2.m3u8': withAudioOnly, 'https://v.example.com/audio/index.m3u8': VOD_TS, 'https://v.example.com/low/index.m3u8': VOD_TS }),
    });
    assert(lowest.variant?.bandwidth === 300000, 'menor banda ignora variante somente de audio quando ha video (regressao bipbop)');
  }

  console.log('\n[3] fMP4 com EXT-X-MAP');
  const fmp4 = await resolveHlsPlaylist('https://v.example.com/f.m3u8', {
    fetchImpl: fakeFetch({ 'https://v.example.com/f.m3u8': `#EXTM3U\n#EXT-X-MAP:URI="init.mp4"\n#EXTINF:4,\n0.m4s\n#EXTINF:4,\n1.m4s\n#EXT-X-ENDLIST` }),
  });
  assert(fmp4.container === 'fmp4' && fmp4.initSegmentUrl === 'https://v.example.com/init.mp4', 'init segment resolvido');

  console.log('\n[4] Casos nao suportados geram erro explicito');
  await expectCode(
    resolveHlsPlaylist('https://v.example.com/live.m3u8', { fetchImpl: fakeFetch({ 'https://v.example.com/live.m3u8': VOD_TS.replace('#EXT-X-ENDLIST', '') }) }),
    'LIVE',
    'ao vivo'
  );
  await expectCode(
    resolveHlsPlaylist('https://v.example.com/k.m3u8', {
      fetchImpl: fakeFetch({ 'https://v.example.com/k.m3u8': VOD_TS.replace('#EXT-X-VERSION:3', '#EXT-X-KEY:METHOD=AES-128,URI="key.bin"') }),
    }),
    'ENCRYPTED',
    'AES-128'
  );
  await expectCode(
    resolveHlsPlaylist('https://v.example.com/a.m3u8', {
      fetchImpl: fakeFetch({
        'https://v.example.com/a.m3u8': `#EXTM3U\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aud",NAME="en",URI="audio/en.m3u8"\n#EXT-X-STREAM-INF:BANDWIDTH=1000,AUDIO="aud"\nvideo.m3u8`,
      }),
    }),
    'SEPARATE_AUDIO',
    'audio em playlist separada'
  );
  await expectCode(
    resolveHlsPlaylist('https://v.example.com/x.m3u8', { fetchImpl: fakeFetch({ 'https://v.example.com/x.m3u8': '<html>login</html>' }) }),
    'NOT_HLS',
    'resposta que nao e playlist'
  );

  console.log('\n[5] Rebase de MP4 fragmentado preserva deslocamento A/V (regressao: +185,76 ms no bipbop)');
  {
    // Fonte: video (90 kHz) comeca em 10,000 s; audio (48 kHz) comeca em 10,09578 s => audio +95,78 ms
    const videoStart = 10 * 90000;
    const audioStart = Math.round(10.09578 * 48000);
    const mp4 = new Uint8Array([
      ...box('moov', trak(1, 90000, 'vide'), trak(2, 48000, 'soun')),
      ...moof(1, videoStart, 1),
      ...moof(2, audioStart, 0),
      ...moof(1, videoStart + 90000 * 2, 1),
    ]);
    const { bytes, baseSeconds } = rebaseFragmentedMp4(mp4);
    const v0 = readTfdt(bytes, 0, 1) / 90000;
    const a0 = readTfdt(bytes, 1, 0) / 48000;
    const v1 = readTfdt(bytes, 2, 1) / 90000;
    assert(Math.abs(baseSeconds - 10) < 1e-9, `base comum = menor inicio (${baseSeconds} s)`);
    assert(v0 === 0, 'video passa a comecar em 0');
    assert(Math.abs((a0 - v0) * 1000 - 95.78) < 0.03, `deslocamento audio-video preservado (${((a0 - v0) * 1000).toFixed(3)} ms)`);
    assert(Math.abs(v1 - 2) < 1e-9, 'fragmentos seguintes da mesma trilha mantem a distancia (2 s)');
  }

  console.log('\n[7] EXT-X-BYTERANGE: offset explicito, implicito e #EXT-X-MAP');
  {
    const byterangePlaylist = `#EXTM3U
#EXT-X-MAP:URI="init.m4s",BYTERANGE="800@0"
#EXTINF:4.0,
#EXT-X-BYTERANGE:1000@0
segment.m4s
#EXTINF:4.0,
#EXT-X-BYTERANGE:1500
segment.m4s
#EXT-X-ENDLIST`;
    const info = await resolveHlsPlaylist('https://v.example.com/br.m3u8', {
      fetchImpl: fakeFetch({ 'https://v.example.com/br.m3u8': byterangePlaylist }),
    });
    assert(info.container === 'fmp4', 'ainda reconhece fMP4 com BYTERANGE');
    assert(info.initSegmentByterange?.offset === 0 && info.initSegmentByterange?.length === 800, 'BYTERANGE do EXT-X-MAP parseado');
    assert(info.segments[0].byterange?.offset === 0 && info.segments[0].byterange?.length === 1000, 'primeiro segmento: offset explicito');
    assert(
      info.segments[1].byterange?.offset === 1000 && info.segments[1].byterange?.length === 1500,
      `segundo segmento: offset implicito = fim do anterior (${JSON.stringify(info.segments[1].byterange)})`
    );
  }

  console.log('\n[8] Conversao ponta a ponta com EXT-X-BYTERANGE (servidor honra e ignora Range)');
  {
    const playlist = `#EXTM3U
#EXT-X-MAP:URI="init.m4s"
#EXTINF:2,
#EXT-X-BYTERANGE:3@0
combined.m4s
#EXTINF:2,
#EXT-X-BYTERANGE:3
combined.m4s
#EXT-X-ENDLIST`;
    const files = {
      'https://v.example.com/e2e.m3u8': playlist,
      'https://v.example.com/init.m4s': 'INIT',
      'https://v.example.com/combined.m4s': 'ABCDEFGHIJ',
    };
    const honoring = await convertHlsToMp4('https://v.example.com/e2e.m3u8', { fetchImpl: fakeRangeFetch(files) });
    assert((await honoring.blob.text()) === 'INITABCDEF', 'servidor honra Range (206): so os bytes pedidos');

    const ignoring = await convertHlsToMp4('https://v.example.com/e2e.m3u8', {
      fetchImpl: fakeRangeFetch(files, { ignoreRange: true }),
    });
    assert((await ignoring.blob.text()) === 'INITABCDEF', 'servidor ignora Range (200 completo): recorte manual produz o mesmo resultado');
  }

  console.log('\n[6] Deteccao de URL');
  assert(isHlsUrl('https://a/b/index.m3u8?token=1') && !isHlsUrl('https://a/b/video.mp4'), 'isHlsUrl');

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
