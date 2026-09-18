/**
 * Benchmark CA-02 (SPEC): HLS -> MP4 com audio e video sincronizados, em streams publicos de teste.
 *
 * No Chromium (modulo src/utils/hlsToMp4.ts servido pelo Vite em http://localhost:3008):
 *   - converte o stream (variante de menor banda, primeiros N segmentos para limitar download)
 *   - reproduz o MP4 gerado num <video>: duracao, dimensoes, seek para o meio
 *   - decodifica o audio (AudioContext.decodeAudioData)
 *   - le as caixas do MP4: timescale por trilha (mdhd) e primeiro tfdt por trilha (moof/traf)
 *     => desalinhamento inicial audio x video em ms
 *
 * Uso: npm run dev (outro terminal) e `node tests/e2e/hls-mp4-benchmark.mjs`
 * Saida: audit/evidence/hls/results.json e README.md
 */

import { createRequire } from 'module';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const outDir = path.join(root, 'audit', 'evidence', 'hls');
fs.mkdirSync(outDir, { recursive: true });

const STREAMS = [
  { name: 'mux-bbb-ts', url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8', maxSegments: 6, expect: 'mp4' },
  { name: 'apple-bipbop-ts', url: 'https://devstreaming-cdn.apple.com/videos/streaming/examples/bipbop_4x3/bipbop_4x3_variant.m3u8', maxSegments: 6, expect: 'mp4' },
  { name: 'apple-fmp4-audio-separado', url: 'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8', maxSegments: 4, expect: 'SEPARATE_AUDIO' },
];

function loadPlaywright() {
  for (const c of [process.env.PLAYWRIGHT_MODULE, 'playwright', path.join(process.env.APPDATA || '', 'npm/node_modules/@playwright/mcp/node_modules/playwright')].filter(Boolean)) {
    try {
      return require(c);
    } catch {}
  }
  throw new Error('Playwright nao encontrado');
}

function resolveChromium() {
  const base = path.join(process.env.LOCALAPPDATA || '', 'ms-playwright');
  if (!fs.existsSync(base)) return undefined;
  // Builds novas de Chromium podem nao ativar o service worker da extensao em modo headless
  // (confirmado com "chromium-1243" em 2026-09-17: timeout esperando o evento "serviceworker";
  // funciona normal com --headed). Evita builds com esse problema ja conhecido.
  const BROKEN_HEADLESS_REVISIONS = new Set(['1243']);
  const dirs = fs.readdirSync(base).filter((d) => /^chromium-\d+$/.test(d) && !BROKEN_HEADLESS_REVISIONS.has(d.split('-')[1])).sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
  for (const d of dirs) {
    const p = path.join(base, d, 'chrome-win64', 'chrome.exe');
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

async function main() {
  const health = await fetch('http://localhost:3008/api/health').then((r) => r.json()).catch(() => null);
  if (!health) throw new Error('Servidor/Vite em http://localhost:3008 inacessivel. Rode "npm run dev".');

  const { chromium } = loadPlaywright();
  // Chromium do Playwright nao inclui codecs proprietarios (H.264/AAC); o Chrome estavel inclui.
  const chromePath = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const executablePath = process.env.CHROMIUM_PATH || (fs.existsSync(chromePath) ? chromePath : resolveChromium());
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage();
  await page.route('**/@vite/client', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/javascript',
      body: 'export const createHotContext=()=>({accept(){},dispose(){},prune(){},invalidate(){},on(){},send(){},data:{}});export const injectQuery=(u)=>u;export const updateStyle=()=>{};export const removeStyle=()=>{};',
    })
  );
  await page.goto('http://localhost:3008/', { waitUntil: 'domcontentloaded' });

  const results = [];
  for (const stream of STREAMS) {
    console.log(`[hls] ${stream.name}`);
    const r = await page.evaluate(async ({ url, maxSegments }) => {
      const out = {};
      const mod = await import('/src/utils/hlsToMp4.ts');
      const t0 = performance.now();
      let result;
      try {
        result = await mod.convertHlsToMp4(url, { preferLowestBandwidth: true, maxSegments });
      } catch (err) {
        return { error: { code: err.code || err.name, message: String(err.message || err) }, ms: performance.now() - t0 };
      }
      out.ms = Math.round(performance.now() - t0);
      out.method = result.method;
      out.bytes = result.bytes;
      out.segments = result.segments;
      out.expectedDuration = result.durationSeconds;
      out.variant = result.variant;
      const buffer = await result.blob.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      const view = new DataView(buffer);
      out.headBoxes = [];

      // --- parser minimo de caixas MP4 ---
      const type = (o) => String.fromCharCode(bytes[o + 4], bytes[o + 5], bytes[o + 6], bytes[o + 7]);
      const boxes = (start, end) => {
        const list = [];
        let o = start;
        while (o + 8 <= end) {
          let size = view.getUint32(o);
          let header = 8;
          if (size === 1) {
            size = Number(view.getBigUint64(o + 8));
            header = 16;
          } else if (size === 0) size = end - o;
          if (size < header || o + size > end) break;
          list.push({ type: type(o), start: o, header, end: o + size });
          o += size;
        }
        return list;
      };
      const child = (box, t) => boxes(box.start + box.header, box.end).filter((b) => b.type === t);
      const top = boxes(0, bytes.length);
      out.headBoxes = top.slice(0, 6).map((b) => b.type);
      const moov = top.find((b) => b.type === 'moov');
      const timescales = {};
      const handlers = {};
      if (moov) {
        for (const trak of child(moov, 'trak')) {
          const tkhd = child(trak, 'tkhd')[0];
          const v = bytes[tkhd.start + tkhd.header];
          const trackId = view.getUint32(tkhd.start + tkhd.header + (v === 1 ? 20 : 12));
          const mdia = child(trak, 'mdia')[0];
          const mdhd = child(mdia, 'mdhd')[0];
          const mv = bytes[mdhd.start + mdhd.header];
          timescales[trackId] = view.getUint32(mdhd.start + mdhd.header + (mv === 1 ? 20 : 12));
          const hdlr = child(mdia, 'hdlr')[0];
          handlers[trackId] = String.fromCharCode(...bytes.slice(hdlr.start + hdlr.header + 8, hdlr.start + hdlr.header + 12));
        }
      }
      const firstDecode = {};
      const lastDecodeEnd = {};
      for (const moof of top.filter((b) => b.type === 'moof')) {
        for (const traf of child(moof, 'traf')) {
          const tfhd = child(traf, 'tfhd')[0];
          const trackId = view.getUint32(tfhd.start + tfhd.header + 4);
          const tfdt = child(traf, 'tfdt')[0];
          if (!tfdt) continue;
          const tv = bytes[tfdt.start + tfdt.header];
          const base = tv === 1 ? Number(view.getBigUint64(tfdt.start + tfdt.header + 4)) : view.getUint32(tfdt.start + tfdt.header + 4);
          if (firstDecode[trackId] === undefined) firstDecode[trackId] = base;
          lastDecodeEnd[trackId] = base;
        }
      }
      out.tracks = Object.keys(timescales).map((id) => ({
        id: Number(id),
        handler: handlers[id],
        timescale: timescales[id],
        firstDecodeSeconds: firstDecode[id] !== undefined ? firstDecode[id] / timescales[id] : null,
      }));
      const video = out.tracks.find((t) => t.handler === 'vide');
      const audio = out.tracks.find((t) => t.handler === 'soun');
      out.hasVideoTrack = Boolean(video);
      out.hasAudioTrack = Boolean(audio);
      if (video && audio && video.firstDecodeSeconds != null && audio.firstDecodeSeconds != null) {
        // Deslocamento assinado (video - audio) no MP4 gerado
        out.outputOffsetMs = Math.round((video.firstDecodeSeconds - audio.firstDecodeSeconds) * 1000 * 100) / 100;
        out.startOffsetMs = Math.abs(out.outputOffsetMs);
      }
      // Mesmo deslocamento medido na FONTE (primeiro segmento TS). Desfasagem introduzida = diferenca entre os dois.
      if (result.sourceTiming && out.outputOffsetMs !== undefined) {
        const s = result.sourceTiming;
        if (s.videoFirstDts != null && s.audioFirstDts != null) {
          out.sourceOffsetMs = Math.round((s.videoFirstDts - s.audioFirstDts) * 1000 * 100) / 100;
          out.syncErrorMs = Math.round(Math.abs(out.outputOffsetMs - out.sourceOffsetMs) * 100) / 100;
        }
      }

      // --- reproducao real ---
      const blobUrl = URL.createObjectURL(result.blob);
      const el = document.createElement('video');
      el.muted = true;
      el.src = blobUrl;
      document.body.appendChild(el);
      const waitEvent = (target, name, ms) =>
        new Promise((resolve) => {
          const timer = setTimeout(() => resolve(false), ms);
          target.addEventListener(name, () => { clearTimeout(timer); resolve(true); }, { once: true });
          target.addEventListener('error', () => { clearTimeout(timer); resolve(false); }, { once: true });
        });
      out.canPlayTypeMp4 = el.canPlayType('video/mp4; codecs="avc1.42E01E, mp4a.40.2"');
      out.loadedMetadata = await waitEvent(el, 'loadedmetadata', 15000);
      out.mediaError = el.error ? { code: el.error.code, message: el.error.message } : null;
      if (out.loadedMetadata) {
        out.playbackDuration = el.duration;
        out.videoWidth = el.videoWidth;
        out.videoHeight = el.videoHeight;
        el.currentTime = Math.min(el.duration / 2, Math.max(0, el.duration - 1));
        out.seeked = await waitEvent(el, 'seeked', 15000);
        out.currentTimeAfterSeek = el.currentTime;
        try {
          await el.play();
          await new Promise((r) => setTimeout(r, 1500));
          out.advancedWhilePlaying = el.currentTime > out.currentTimeAfterSeek;
          el.pause();
        } catch (e) {
          out.playError = String(e?.message || e);
        }
      }
      try {
        const ctx = new OfflineAudioContext(1, 1, 44100);
        const audioBuffer = await ctx.decodeAudioData(buffer.slice(0));
        out.decodedAudioDuration = audioBuffer.duration;
      } catch (e) {
        out.audioDecodeError = String(e?.message || e);
      }
      URL.revokeObjectURL(blobUrl);
      el.remove();
      return out;
    }, stream);
    results.push({ ...stream, ...r });
    console.log(JSON.stringify({ ...stream, ...r }, null, 1));
  }
  await browser.close();

  const evaluate = (r) => {
    if (r.expect !== 'mp4') return { pass: r.error?.code === r.expect, reason: r.error ? `erro esperado ${r.error.code}` : 'deveria ter recusado' };
    if (r.error) return { pass: false, reason: `${r.error.code}: ${r.error.message}` };
    const durationOk = r.loadedMetadata && Math.abs(r.playbackDuration - r.expectedDuration) <= 1;
    // Criterio de sincronia: a conversao nao pode alterar o deslocamento audio/video que ja existe na fonte (tolerancia 1 ms)
    const syncOk = r.syncErrorMs !== undefined ? r.syncErrorMs <= 1 : r.startOffsetMs !== undefined && r.startOffsetMs <= 1;
    const pass = Boolean(r.hasVideoTrack && r.hasAudioTrack && r.loadedMetadata && r.videoWidth > 0 && r.seeked && durationOk && syncOk);
    return { pass, durationOk, reason: pass ? 'ok' : 'ver campos' };
  };
  const report = {
    runAt: new Date().toISOString(),
    environment: { node: process.version, cpu: os.cpus()[0]?.model, browser: executablePath },
    specTarget: 'CA-02: manifesto interceptado, chunks baixados, .mp4 com audio e video sincronizados; desfasagem 0 ms',
    note: 'Sincronia medida pelo primeiro tfdt de cada trilha no MP4 gerado (ms). Limite de segmentos por stream para conter o download.',
    results: results.map((r) => ({ ...r, verdict: evaluate(r) })),
  };
  fs.writeFileSync(path.join(outDir, 'results.json'), JSON.stringify(report, null, 2));
  const md = [
    '# Benchmark CA-02 — HLS para MP4',
    '',
    `Execucao: ${report.runAt} · ${report.environment.cpu} · navegador: ${executablePath}`,
    '',
    '| Stream | Esperado | Metodo | Segmentos | MB | Duracao HLS | Duracao no <video> | Dimensoes | Trilhas | Deslocamento A/V (saida / fonte) | Desfasagem introduzida | Seek | Audio decodificado | Resultado |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|',
    ...report.results.map((r) =>
      r.error
        ? `| ${r.name} | ${r.expect} | - | - | - | - | - | - | - | - | - | - | - | ${r.verdict.pass ? 'OK' : 'FALHA'} (${r.error.code}) |`
        : `| ${r.name} | ${r.expect} | ${r.method} | ${r.segments} | ${(r.bytes / 1048576).toFixed(1)} | ${r.expectedDuration?.toFixed(2)} s | ${r.playbackDuration?.toFixed(2) ?? '-'} s | ${r.videoWidth}x${r.videoHeight} | ${[r.hasVideoTrack && 'video', r.hasAudioTrack && 'audio'].filter(Boolean).join('+')} | ${r.outputOffsetMs ?? '-'} / ${r.sourceOffsetMs ?? '-'} ms | ${r.syncErrorMs ?? '-'} ms | ${r.seeked ? 'sim' : 'nao'} | ${r.decodedAudioDuration ? r.decodedAudioDuration.toFixed(2) + ' s' : r.audioDecodeError || '-'} | ${r.verdict.pass ? 'OK' : 'FALHA'} |`
    ),
    '',
    '## Limitacoes',
    '- Poucos segmentos por stream (limite de download); nao mede videos longos inteiros nem consumo de memoria.',
    '- Audio em playlist separada, criptografia (AES/DRM), ao vivo e byte-range sao recusados com erro explicito (nao implementados).',
    '- Sincronia verificada pelos timestamps de decodificacao do MP4; nao ha medicao perceptual.',
  ].join('\n');
  fs.writeFileSync(path.join(outDir, 'README.md'), md);
  console.log(md);
}

main().catch((err) => {
  console.error('[hls] erro fatal:', err);
  process.exit(1);
});
