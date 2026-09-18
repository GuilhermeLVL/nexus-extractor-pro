/**
 * Benchmark CA-05 (SPEC): precisao do pHash DCT de src/utils/imageFingerprint.ts em imagens REAIS.
 *
 * Populacao: imagens aleatorias do Wikimedia Commons (JPEG/PNG, miniatura 512 px), baixadas e
 * cacheadas em %TEMP%/nexus-phash-cache. As transformacoes e o hash rodam no Chromium, com o
 * mesmo modulo usado pela extensao (servido pelo Vite em http://localhost:3008).
 *
 * Pares positivos: original x versao transformada (mesma imagem).
 * Pares negativos: original x outra imagem do conjunto (NEG_PER_IMAGE por imagem).
 * "Match" = distancia de Hamming <= limiar (padrao 5, o mesmo usado no dock).
 *
 * Uso: npm run dev (em outro terminal) e depois
 *   node tests/e2e/phash-benchmark.mjs [quantidade=1000]
 * Saida: audit/evidence/phash/results.json e README.md
 */

import { createRequire } from 'module';
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const outDir = path.join(root, 'audit', 'evidence', 'phash');
const cacheDir = path.join(os.tmpdir(), 'nexus-phash-cache');
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(cacheDir, { recursive: true });

const TARGET = Number(process.argv[2]) || 1000;
const THRESHOLD = 5;
const NEG_PER_IMAGE = 5;
const UA = 'NexusExtractorPhashBenchmark/1.0 (auditoria local; uso nao comercial)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function loadPlaywright() {
  for (const c of [process.env.PLAYWRIGHT_MODULE, 'playwright', path.join(process.env.APPDATA || '', 'npm/node_modules/@playwright/mcp/node_modules/playwright')].filter(Boolean)) {
    try {
      return require(c);
    } catch {}
  }
  throw new Error('Playwright nao encontrado');
}

function resolveChromium() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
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

async function fetchJson(url, attempt = 0) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (res.status === 429 && attempt < 5) {
    await sleep(2000 * (attempt + 1));
    return fetchJson(url, attempt + 1);
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** Coleta metadados de imagens aleatorias ate atingir o alvo. */
async function collectImageList(target) {
  const listFile = path.join(cacheDir, `list-${target}.json`);
  if (fs.existsSync(listFile)) return JSON.parse(fs.readFileSync(listFile, 'utf-8'));
  const seen = new Map();
  let rounds = 0;
  while (seen.size < target && rounds < 400) {
    rounds++;
    const url =
      'https://commons.wikimedia.org/w/api.php?action=query&generator=random&grnnamespace=6&grnlimit=50' +
      '&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=512&format=json&origin=*';
    try {
      const data = await fetchJson(url);
      for (const page of Object.values(data?.query?.pages || {})) {
        const info = page.imageinfo?.[0];
        if (!info?.thumburl) continue;
        if (!/^image\/(jpeg|png)$/.test(info.mime)) continue;
        if ((info.width || 0) < 256 || (info.height || 0) < 256) continue;
        if (!seen.has(page.title)) seen.set(page.title, { title: page.title, url: info.thumburl, mime: info.mime });
      }
    } catch (err) {
      console.warn('[phash] lista:', err.message);
      await sleep(1500);
    }
  }
  const list = Array.from(seen.values()).slice(0, target);
  fs.writeFileSync(listFile, JSON.stringify(list));
  return list;
}

async function downloadAll(list) {
  const results = [];
  let cursor = 0;
  let failures = 0;
  const worker = async () => {
    while (cursor < list.length) {
      const item = list[cursor++];
      const file = path.join(cacheDir, crypto.createHash('sha1').update(item.url).digest('hex'));
      try {
        if (!fs.existsSync(file)) {
          let res;
          for (let attempt = 0; attempt < 4; attempt++) {
            res = await fetch(item.url, { headers: { 'User-Agent': UA } });
            if (res.status !== 429) break;
            await sleep(2000 * (attempt + 1));
          }
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
        }
        results.push({ ...item, file });
      } catch {
        failures++;
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return { images: results, failures };
}

const percentile = (arr, p) => {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
};

async function main() {
  const health = await fetch('http://localhost:3008/api/health').then((r) => r.json()).catch(() => null);
  if (!health) throw new Error('Servidor/Vite em http://localhost:3008 inacessivel. Rode "npm run dev".');

  console.log(`[phash] coletando ${TARGET} imagens aleatorias do Wikimedia Commons...`);
  const list = await collectImageList(TARGET);
  const { images, failures } = await downloadAll(list);
  console.log(`[phash] ${images.length} imagens disponiveis (${failures} falhas de download)`);

  const { chromium } = loadPlaywright();
  const browser = await chromium.launch({ executablePath: resolveChromium(), headless: true });
  const page = await browser.newPage();
  // Sem o cliente HMR do Vite a pagina nao recarrega se arquivos de src/ mudarem durante a medicao
  // (a primeira execucao perdeu o contexto exatamente assim).
  await page.route('**/@vite/client', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/javascript',
      body: 'export const createHotContext=()=>({accept(){},dispose(){},prune(){},invalidate(){},on(){},send(){},data:{}});export const injectQuery=(u)=>u;export const updateStyle=()=>{};export const removeStyle=()=>{};',
    })
  );
  const initPage = async () => {
  await page.goto('http://localhost:3008/', { waitUntil: 'domcontentloaded' });
  await page.evaluate(async () => {
    const mod = await import('/src/utils/imageFingerprint.ts');
    window.__fp = mod;
    const decode = async (blob) => createImageBitmap(blob);
    const toPixelsHash = (source, w, h, draw) => {
      const c = new OffscreenCanvas(w, h);
      const ctx = c.getContext('2d', { willReadFrequently: true });
      draw(ctx, c);
      const d = ctx.getImageData(0, 0, w, h).data;
      return mod.fingerprintFromPixels(d, w, h).pHash;
    };
    const canvasToBitmap = async (c, type, quality) => createImageBitmap(await c.convertToBlob({ type, quality }));
    window.__hashAll = async (b64, mime) => {
      const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
      const bmp = await decode(new Blob([bytes], { type: mime }));
      const W = bmp.width;
      const H = bmp.height;
      const out = {};
      out.original = toPixelsHash(bmp, W, H, (ctx) => ctx.drawImage(bmp, 0, 0));

      out.resize50 = toPixelsHash(bmp, Math.max(1, Math.round(W / 2)), Math.max(1, Math.round(H / 2)), (ctx, c) => ctx.drawImage(bmp, 0, 0, c.width, c.height));

      {
        const c = new OffscreenCanvas(W, H);
        c.getContext('2d').drawImage(bmp, 0, 0);
        const jpg = await canvasToBitmap(c, 'image/jpeg', 0.4);
        out.jpeg40 = toPixelsHash(jpg, W, H, (ctx) => ctx.drawImage(jpg, 0, 0));
      }

      out.brightness120 = toPixelsHash(bmp, W, H, (ctx) => {
        ctx.filter = 'brightness(1.2)';
        ctx.drawImage(bmp, 0, 0);
      });

      out.crop5 = toPixelsHash(bmp, W, H, (ctx) => {
        const dx = Math.round(W * 0.05);
        const dy = Math.round(H * 0.05);
        ctx.drawImage(bmp, dx, dy, W - 2 * dx, H - 2 * dy, 0, 0, W, H);
      });

      out.watermark = toPixelsHash(bmp, W, H, (ctx) => {
        ctx.drawImage(bmp, 0, 0);
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.font = `${Math.round(H / 14)}px sans-serif`;
        ctx.fillText('@nexus-watermark', W * 0.05, H * 0.93);
      });

      out.flipH = toPixelsHash(bmp, W, H, (ctx) => {
        ctx.translate(W, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(bmp, 0, 0);
      });

      out.rotate90 = toPixelsHash(bmp, H, W, (ctx) => {
        ctx.translate(H, 0);
        ctx.rotate(Math.PI / 2);
        ctx.drawImage(bmp, 0, 0);
      });

      bmp.close();
      return out;
    };
  });
  };
  await initPage();

  const hashes = [];
  let decodeFailures = 0;
  let contextRecoveries = 0;
  const started = Date.now();
  const BATCH = 10;
  const evaluateBatch = (batch) => page.evaluate(async (items) => {
      const r = [];
      for (const it of items) {
        try {
          r.push({ title: it.title, h: await window.__hashAll(it.b64, it.mime) });
        } catch (e) {
          r.push({ title: it.title, error: String(e?.message || e) });
        }
      }
      return r;
    }, batch);

  for (let i = 0; i < images.length; i += BATCH) {
    const batch = images.slice(i, i + BATCH).map((img) => ({ b64: fs.readFileSync(img.file).toString('base64'), mime: img.mime, title: img.title }));
    let res;
    try {
      res = await evaluateBatch(batch);
    } catch (err) {
      contextRecoveries++;
      console.warn(`[phash] contexto perdido no lote ${i / BATCH} (${String(err?.message || err).split('\n')[0]}); recarregando`);
      await initPage();
      res = await evaluateBatch(batch);
    }
    for (const r of res) {
      if (r.error) decodeFailures++;
      else hashes.push(r);
    }
    if ((i / BATCH) % 10 === 0) console.log(`[phash] ${Math.min(i + BATCH, images.length)}/${images.length}`);
  }
  const elapsedMs = Date.now() - started;
  await browser.close();

  const ham = (a, b) => {
    let d = 0;
    for (let k = 0; k < a.length; k++) {
      let x = parseInt(a[k], 16) ^ parseInt(b[k], 16);
      while (x) {
        d += x & 1;
        x >>= 1;
      }
    }
    return d;
  };

  const ROBUST = ['resize50', 'jpeg40', 'brightness120', 'crop5', 'watermark'];
  const NON_ROBUST = ['flipH', 'rotate90'];
  const posDist = {};
  for (const t of [...ROBUST, ...NON_ROBUST]) posDist[t] = hashes.map((x) => ham(x.h.original, x.h[t]));

  // Negativos deterministicos: cada imagem contra as NEG_PER_IMAGE seguintes (circular)
  const negDist = [];
  const exactHashCollisions = new Set();
  for (let i = 0; i < hashes.length; i++) {
    for (let k = 1; k <= NEG_PER_IMAGE && k < hashes.length; k++) {
      const j = (i + k * 37) % hashes.length;
      if (j === i) continue;
      const d = ham(hashes[i].h.original, hashes[j].h.original);
      negDist.push(d);
      if (d === 0) exactHashCollisions.add([hashes[i].title, hashes[j].title].sort().join(' || '));
    }
  }

  const summarize = (thr) => {
    const perTransform = {};
    let tp = 0;
    let pos = 0;
    for (const t of ROBUST) {
      const hits = posDist[t].filter((d) => d <= thr).length;
      perTransform[t] = { recall: hits / posDist[t].length, medianHamming: percentile(posDist[t], 50), p95Hamming: percentile(posDist[t], 95) };
      tp += hits;
      pos += posDist[t].length;
    }
    for (const t of NON_ROBUST) {
      const hits = posDist[t].filter((d) => d <= thr).length;
      perTransform[t] = { recall: hits / posDist[t].length, medianHamming: percentile(posDist[t], 50), note: 'transformacao fora do escopo do pHash (esperado baixo)' };
    }
    const fp = negDist.filter((d) => d <= thr).length;
    const fpr = fp / negDist.length;
    const recall = tp / pos;
    // Precisao com classes balanceadas (1 negativo por positivo), para nao depender da proporcao amostrada
    const balancedPrecision = recall / (recall + fpr || 1);
    const rawPrecision = tp / (tp + fp || 1);
    return { threshold: thr, recallRobust: recall, falsePositiveRate: fpr, falsePositives: fp, balancedPrecision, rawPrecision, perTransform };
  };

  const sweep = [0, 2, 4, 5, 6, 8, 10, 12].map(summarize);
  const main = summarize(THRESHOLD);

  const report = {
    runAt: new Date().toISOString(),
    population: {
      source: 'Wikimedia Commons, generator=random, namespace File, JPEG/PNG >= 256 px, miniatura 512 px',
      requested: TARGET,
      listed: list.length,
      downloadFailures: failures,
      decodeFailures,
      contextRecoveries,
      hashed: hashes.length,
      positivePairsRobust: hashes.length * ROBUST.length,
      negativePairs: negDist.length,
    },
    environment: { node: process.version, cpu: os.cpus()[0]?.model, chromium: resolveChromium() },
    timing: { totalMs: elapsedMs, msPerImageAll8Hashes: hashes.length ? Math.round(elapsedMs / hashes.length) : null },
    specTarget: 'CA-05: precisao do pHash >= 98%',
    atThreshold5: main,
    negativeHammingPercentiles: { p1: percentile(negDist, 1), p5: percentile(negDist, 5), p50: percentile(negDist, 50) },
    zeroDistanceNegativePairs: Array.from(exactHashCollisions).slice(0, 20),
    thresholdSweep: sweep,
  };
  fs.writeFileSync(path.join(outDir, 'results.json'), JSON.stringify(report, null, 2));

  const pct = (x) => `${(x * 100).toFixed(2)}%`;
  const md = [
    '# Benchmark CA-05 — pHash DCT em imagens reais',
    '',
    `Execucao: ${report.runAt} · CPU: ${report.environment.cpu} · Node ${process.version} · Chromium headless`,
    '',
    '## Populacao',
    `- Fonte: ${report.population.source}`,
    `- Imagens com hash: ${hashes.length} (falhas de download: ${failures}; de decodificacao: ${decodeFailures})`,
    `- Pares positivos (5 transformacoes que o pHash deve tolerar): ${report.population.positivePairsRobust}`,
    `- Pares negativos (imagens diferentes): ${negDist.length}`,
    '',
    `## Resultado no limiar Hamming <= ${THRESHOLD}`,
    `- Precisao balanceada: **${pct(main.balancedPrecision)}** (meta SPEC >= 98%: ${main.balancedPrecision >= 0.98 ? 'ATINGIDA' : 'NAO ATINGIDA'})`,
    `- Precisao bruta nesta amostra: ${pct(main.rawPrecision)} · Taxa de falso positivo: ${pct(main.falsePositiveRate)} (${main.falsePositives} pares)`,
    `- Recall nas transformacoes toleradas: ${pct(main.recallRobust)}`,
    '',
    '| Transformacao | Recall | Hamming mediana | Hamming p95 |',
    '|---|---|---|---|',
    ...Object.entries(main.perTransform).map(([t, v]) => `| ${t} | ${pct(v.recall)} | ${v.medianHamming} | ${v.p95Hamming ?? '-'} |`),
    '',
    'flipH e rotate90 nao sao invariancias do pHash DCT; aparecem apenas para documentar o limite.',
    '',
    '## Varredura de limiar',
    '| Limiar | Recall | FPR | Precisao balanceada |',
    '|---|---|---|---|',
    ...sweep.map((s) => `| ${s.threshold} | ${pct(s.recallRobust)} | ${pct(s.falsePositiveRate)} | ${pct(s.balancedPrecision)} |`),
    '',
    '## Limitacoes',
    '- Imagens aleatorias do Commons (fotos, mapas, digitalizacoes); nao representa feeds sociais, memes ou capturas de tela.',
    '- Transformacoes sinteticas geradas no navegador, nao reuploads reais em plataformas.',
    '- Pares negativos amostrados (nao todos contra todos); pares com distancia 0 podem ser duplicatas reais do Commons (listadas em results.json).',
    '- Precisao balanceada assume proporcao 1:1 entre pares iguais e diferentes; em deduplicacao real a proporcao depende do feed.',
  ].join('\n');
  fs.writeFileSync(path.join(outDir, 'README.md'), md);
  console.log(md);
}

main().catch((err) => {
  console.error('[phash] erro fatal:', err);
  process.exit(1);
});
