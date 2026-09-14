/**
 * CA-01 — Benchmark de criacao de ZIP com 300 imagens reais.
 *
 * Replica extension/offscreen.js `handleBatchZipCreation` (JSZip, pasta "nexus_export", DEFLATE nivel 6,
 * generateAsync) e, para comparacao, o caminho de ZIP do dock (src/components/NexusExtractorDock.tsx,
 * pastas "imagens" + nexus_manifesto.json, generateAsync({type:'blob'}) sem compressao => STORE).
 *
 * Mede APENAS o empacotamento com os bytes ja em memoria. O fetch das imagens (sequencial no offscreen,
 * offscreen.js:39) depende da rede e nao entra no tempo.
 *
 * Fases:
 *   1. Corpus: baixa 300 imagens distintas (JPEG/PNG, thumburl 1024 px) da Wikimedia Commons para
 *      audit/evidence/bench/cache/images/ (reaproveita cache).
 *   2. Node: 1 aquecimento descartado + 5 execucoes por configuracao.
 *   3. Chromium headless (se Playwright disponivel): mesmo JSZip do pacote da extensao
 *      (extension/jszip.min.js), entrada Blob (como offscreen.js:41-42), saida blob + FileReader.readAsDataURL.
 *
 * Uso: npx tsx scripts/bench/zip-300.ts [--no-browser] [--download-only]
 */
import fs from 'fs';
import path from 'path';
import { performance } from 'perf_hooks';
import JSZip from 'jszip';
import {
  BENCH_DIR,
  CACHE_DIR,
  REPO_ROOT,
  commonsQuery,
  ensureDir,
  environment,
  launchChromium,
  loadPlaywright,
  median,
  mergeResults,
  percentileNearestRank,
  politeFetch,
  round,
  safeName,
  sha256,
  sleep,
} from './lib/common';

const TARGET = 300;
const RUNS = 5;
const SPEC_LIMIT_MS = 4500;
const IMG_DIR = path.join(CACHE_DIR, 'images');
const MANIFEST = path.join(IMG_DIR, 'manifest.json');
const args = new Set(process.argv.slice(2));

interface ImgEntry {
  file: string;
  title: string;
  sourceUrl: string;
  apiMime: string;
  detectedType: 'jpeg' | 'png';
  bytes: number;
  sha256: string;
}

function detectType(b: Uint8Array): 'jpeg' | 'png' | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png';
  return null;
}

async function buildCorpus(): Promise<{ entries: ImgEntry[]; stats: Record<string, number> }> {
  ensureDir(IMG_DIR);
  let entries: ImgEntry[] = [];
  if (fs.existsSync(MANIFEST)) {
    entries = (JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) as ImgEntry[]).filter((e) => {
      const p = path.join(IMG_DIR, e.file);
      return fs.existsSync(p) && sha256(fs.readFileSync(p)) === e.sha256;
    });
  }
  const stats = { apiCalls: 0, candidates: 0, skippedMime: 0, httpFail: 0, badMagic: 0, duplicates: 0, downloaded: 0, fromCache: entries.length };
  const titles = new Set(entries.map((e) => e.title));
  const hashes = new Set(entries.map((e) => e.sha256));

  while (entries.length < TARGET && stats.apiCalls < 80) {
    stats.apiCalls++;
    let infos;
    try {
      ({ infos } = await commonsQuery({
        action: 'query',
        generator: 'random',
        grnnamespace: '6',
        grnlimit: '50',
        prop: 'imageinfo',
        iiprop: 'url|mime|size',
        iiurlwidth: '1024',
      }));
    } catch (e) {
      console.warn('[corpus] falha na API:', (e as Error).message);
      await sleep(3000);
      continue;
    }
    for (const info of infos) {
      if (entries.length >= TARGET) break;
      stats.candidates++;
      if (!['image/jpeg', 'image/png'].includes(info.mime) || !info.thumburl) {
        stats.skippedMime++;
        continue;
      }
      if (titles.has(info.title)) {
        stats.duplicates++;
        continue;
      }
      try {
        const res = await politeFetch(info.thumburl, { retries: 3 });
        if (!res.ok) {
          stats.httpFail++;
          await res.arrayBuffer().catch(() => undefined);
          continue;
        }
        const buf = new Uint8Array(await res.arrayBuffer());
        const type = detectType(buf);
        if (!type) {
          stats.badMagic++;
          continue;
        }
        const h = sha256(buf);
        if (hashes.has(h)) {
          stats.duplicates++;
          continue;
        }
        const file = `${String(entries.length + 1).padStart(3, '0')}_${safeName(info.title, 60)}.${type === 'jpeg' ? 'jpg' : 'png'}`;
        fs.writeFileSync(path.join(IMG_DIR, file), buf);
        entries.push({ file, title: info.title, sourceUrl: info.thumburl, apiMime: info.mime, detectedType: type, bytes: buf.byteLength, sha256: h });
        titles.add(info.title);
        hashes.add(h);
        stats.downloaded++;
        if (entries.length % 25 === 0) {
          console.log(`[corpus] ${entries.length}/${TARGET}`);
          fs.writeFileSync(MANIFEST, JSON.stringify(entries, null, 2));
        }
      } catch (e) {
        stats.httpFail++;
      }
      await sleep(200);
    }
    fs.writeFileSync(MANIFEST, JSON.stringify(entries, null, 2));
    await sleep(1000);
  }
  fs.writeFileSync(MANIFEST, JSON.stringify(entries, null, 2));
  return { entries, stats };
}

type Timing = { buildMs: number; generateMs: number; totalMs: number; outBytes: number };

async function nodeRun(
  imgs: { name: string; data: Uint8Array; b64: string }[],
  mode: 'offscreen-deflate6-bytes' | 'offscreen-deflate6-base64' | 'dock-store-bytes',
  outType: 'blob' | 'uint8array',
): Promise<Timing> {
  const t0 = performance.now();
  const zip = new JSZip();
  if (mode === 'dock-store-bytes') {
    const folder = zip.folder('imagens') || zip;
    zip.folder('videos');
    imgs.forEach((im, i) => folder.file(`web_img_${i + 1}_${i + 1}.jpg`, im.data));
    zip.file('nexus_manifesto.json', JSON.stringify(imgs.map((im, i) => ({ index: i + 1, name: im.name })), null, 2));
  } else {
    const folder = zip.folder('nexus_export') || zip;
    imgs.forEach((im) => {
      if (mode === 'offscreen-deflate6-base64') folder.file(im.name, im.b64, { base64: true });
      else folder.file(im.name, im.data);
    });
  }
  const t1 = performance.now();
  const out: any =
    mode === 'dock-store-bytes'
      ? await zip.generateAsync({ type: outType as any })
      : await zip.generateAsync({ type: outType as any, compression: 'DEFLATE', compressionOptions: { level: 6 } });
  const t2 = performance.now();
  const outBytes = outType === 'blob' ? (out as Blob).size : (out as Uint8Array).byteLength;
  return { buildMs: t1 - t0, generateMs: t2 - t1, totalMs: t2 - t0, outBytes };
}

function summarize(runs: Timing[]) {
  const tot = runs.map((r) => r.totalMs);
  return {
    runsMs: runs.map((r) => ({ build: round(r.buildMs, 1), generate: round(r.generateMs, 1), total: round(r.totalMs, 1) })),
    medianTotalMs: round(median(tot), 1),
    p95TotalMs_nearestRank: round(percentileNearestRank(tot, 95), 1),
    minTotalMs: round(Math.min(...tot), 1),
    maxTotalMs: round(Math.max(...tot), 1),
    outputMB: round(runs[0].outBytes / 1024 ** 2, 2),
    passesSpec_median: median(tot) < SPEC_LIMIT_MS,
    passesSpec_p95: percentileNearestRank(tot, 95) < SPEC_LIMIT_MS,
  };
}

async function browserBench(entries: ImgEntry[]) {
  const pw = loadPlaywright();
  if (!pw) return { measured: false, reason: 'Playwright nao encontrado (dependencia local, PLAYWRIGHT_MODULE ou @playwright/mcp global)' };
  const jszipSrc = fs.readFileSync(path.join(REPO_ROOT, 'extension', 'jszip.min.js'));
  let browser: any;
  let executable = '';
  try {
    ({ browser, executable } = await launchChromium(pw.chromium));
  } catch (e) {
    return { measured: false, reason: `Falha ao iniciar Chromium: ${(e as Error).message.split('\n')[0]}` };
  }
  try {
    const page = await browser.newPage();
    await page.route('http://bench.local/**', async (route: any) => {
      const u = new URL(route.request().url());
      if (u.pathname === '/index.html') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>zip bench</title>' });
      if (u.pathname === '/jszip.min.js') return route.fulfill({ contentType: 'application/javascript', body: jszipSrc });
      const f = decodeURIComponent(u.pathname.replace('/img/', ''));
      const p = path.join(IMG_DIR, f);
      if (fs.existsSync(p)) return route.fulfill({ contentType: f.endsWith('.png') ? 'image/png' : 'image/jpeg', body: fs.readFileSync(p) });
      return route.fulfill({ status: 404, body: '' });
    });
    await page.goto('http://bench.local/index.html');
    await page.addScriptTag({ url: 'http://bench.local/jszip.min.js' });
    const loaded = await page.evaluate(async (files: string[]) => {
      const w = window as any;
      w.__items = [];
      for (const f of files) {
        const res = await fetch(`/img/${encodeURIComponent(f)}`);
        w.__items.push({ filename: f, blob: await res.blob() });
      }
      return { n: w.__items.length, jszip: w.JSZip?.version, bytes: w.__items.reduce((a: number, it: any) => a + it.blob.size, 0) };
    }, entries.map((e) => e.file));

    const runOnce = (mode: 'offscreen' | 'dock') =>
      page.evaluate(async (m: string) => {
        const w = window as any;
        const t0 = performance.now();
        const zip = new w.JSZip();
        if (m === 'dock') {
          const folder = zip.folder('imagens') || zip;
          zip.folder('videos');
          w.__items.forEach((it: any, i: number) => folder.file(`web_img_${i + 1}_${i + 1}.jpg`, it.blob));
          zip.file('nexus_manifesto.json', JSON.stringify(w.__items.map((it: any, i: number) => ({ index: i + 1, name: it.filename })), null, 2));
        } else {
          const folder = zip.folder('nexus_export') || zip;
          w.__items.forEach((it: any) => folder.file(it.filename, it.blob));
        }
        const t1 = performance.now();
        const blob: Blob =
          m === 'dock'
            ? await zip.generateAsync({ type: 'blob' })
            : await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
        const t2 = performance.now();
        let dataUrlMs: number | null = null;
        if (m === 'offscreen') {
          await new Promise<void>((resolve) => {
            const r = new FileReader();
            r.onloadend = () => resolve();
            r.readAsDataURL(blob);
          });
          dataUrlMs = performance.now() - t2;
        }
        return { buildMs: t1 - t0, generateMs: t2 - t1, totalMs: t2 - t0, outBytes: blob.size, dataUrlMs };
      }, mode);

    const result: Record<string, unknown> = {
      measured: true,
      playwright: `${pw.version} (${pw.source})`,
      chromium: browser.version(),
      chromiumExecutable: executable,
      headless: true,
      jszipVersionInPage: loaded.jszip,
      itemsLoaded: loaded.n,
      inputMB: round(loaded.bytes / 1024 ** 2, 2),
      note: 'Entrada Blob (como offscreen.js:41-42); a leitura do Blob pelo JSZip ocorre dentro de generateAsync. dataUrlMs = FileReader.readAsDataURL do ZIP (offscreen.js:56-60), fora do tempo de ZIP.',
    };
    for (const mode of ['offscreen', 'dock'] as const) {
      await runOnce(mode); // aquecimento
      const runs: any[] = [];
      for (let r = 0; r < RUNS; r++) runs.push(await runOnce(mode));
      const s = summarize(runs);
      const dataUrl = runs.map((r) => r.dataUrlMs).filter((x) => x !== null) as number[];
      result[mode === 'offscreen' ? 'offscreenDeflate6_blobInput' : 'dockStore_blobInput'] = {
        ...s,
        ...(dataUrl.length ? { dataUrlMedianMs: round(median(dataUrl), 1), dataUrlRunsMs: dataUrl.map((x) => round(x, 1)) } : {}),
      };
      console.log(`[chromium] ${mode}: mediana ${s.medianTotalMs} ms, p95 ${s.p95TotalMs_nearestRank} ms, saida ${s.outputMB} MB`);
    }
    return result;
  } finally {
    await browser.close();
  }
}

async function main() {
  const env = environment();
  console.log('[env]', env);
  const { entries, stats } = await buildCorpus();
  console.log('[corpus]', stats, 'total', entries.length);
  if (args.has('--download-only')) return;

  const population = {
    n: entries.length,
    target: TARGET,
    source: 'Wikimedia Commons, generator=random (namespace File), thumburl com iiurlwidth=1024 (imagens menores ficam no tamanho original)',
    types: {
      jpeg: entries.filter((e) => e.detectedType === 'jpeg').length,
      png: entries.filter((e) => e.detectedType === 'png').length,
    },
    inputMB: round(entries.reduce((a, e) => a + e.bytes, 0) / 1024 ** 2, 2),
    meanImageKB: round(entries.reduce((a, e) => a + e.bytes, 0) / entries.length / 1024, 1),
    maxImageKB: round(Math.max(...entries.map((e) => e.bytes)) / 1024, 1),
    corpusStats: stats,
    manifest: path.relative(REPO_ROOT, MANIFEST).replace(/\\/g, '/'),
  };
  if (entries.length < TARGET) {
    console.warn(`[corpus] ATENCAO: apenas ${entries.length} imagens (alvo ${TARGET}). O resultado nao corresponde ao CA-01.`);
  }

  const imgs = entries.map((e) => {
    const data = new Uint8Array(fs.readFileSync(path.join(IMG_DIR, e.file)));
    return { name: e.file, data, b64: Buffer.from(data).toString('base64') };
  });

  const outType: 'blob' | 'uint8array' = (JSZip as any).support?.blob ? 'blob' : 'uint8array';
  const node: Record<string, unknown> = {
    jszipVersion: (JSZip as any).version,
    jszipSupportBlob: Boolean((JSZip as any).support?.blob),
    outputType: outType,
    runs: RUNS,
    warmupRunsDiscarded: 1,
  };
  for (const mode of ['offscreen-deflate6-bytes', 'offscreen-deflate6-base64', 'dock-store-bytes'] as const) {
    await nodeRun(imgs, mode, outType); // aquecimento
    const runs: Timing[] = [];
    for (let r = 0; r < RUNS; r++) runs.push(await nodeRun(imgs, mode, outType));
    const s = summarize(runs);
    node[mode] = s;
    console.log(`[node] ${mode}: mediana ${s.medianTotalMs} ms, p95 ${s.p95TotalMs_nearestRank} ms, saida ${s.outputMB} MB`);
  }
  // Conversao para data URL (offscreen.js:56-60) — medida a parte, proxy em Node via base64 do Buffer.
  {
    const zip = new JSZip();
    const folder = zip.folder('nexus_export')!;
    imgs.forEach((im) => folder.file(im.name, im.data));
    const bytes: Uint8Array = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 6 } });
    const t: number[] = [];
    for (let r = 0; r < RUNS; r++) {
      const a = performance.now();
      const s = 'data:application/zip;base64,' + Buffer.from(bytes).toString('base64');
      t.push(performance.now() - a);
      void s.length;
    }
    node.dataUrlConversion = { medianMs: round(median(t), 1), runsMs: t.map((x) => round(x, 1)), note: 'Buffer.toString(base64) em Node; nao e FileReader' };
  }

  let chromium: unknown = { measured: false, reason: 'desativado por --no-browser' };
  if (!args.has('--no-browser')) chromium = await browserBench(entries);

  const offscreenNode = node['offscreen-deflate6-bytes'] as ReturnType<typeof summarize>;
  const offscreenChromium = (chromium as any)?.offscreenDeflate6_blobInput as ReturnType<typeof summarize> | undefined;
  const result = {
    criterion: 'CA-01: tempo de ZIP < 4.5 s para lote de 300 imagens (SPEC.md:116)',
    specLimitMs: SPEC_LIMIT_MS,
    environment: env,
    population,
    scope:
      'Somente empacotamento (zip.file + generateAsync) com bytes ja em memoria. Fetch das imagens excluido: no offscreen ele e sequencial (offscreen.js:37-43) e depende da rede.',
    node,
    chromium,
    verdict: {
      basis: offscreenChromium ? 'Chromium headless, config offscreen (DEFLATE 6, entrada Blob)' : 'Node, config offscreen (DEFLATE 6, entrada Uint8Array)',
      medianMs: (offscreenChromium ?? offscreenNode).medianTotalMs,
      p95MsNearestRank: (offscreenChromium ?? offscreenNode).p95TotalMs_nearestRank,
      pass: entries.length >= TARGET && (offscreenChromium ?? offscreenNode).passesSpec_p95,
      nodePass: entries.length >= TARGET && offscreenNode.passesSpec_p95,
    },
    limitations: [
      'Node e Chromium headless sao proxies do documento offscreen da extensao; nao foi medido dentro do offscreen document real.',
      'n=5 execucoes por configuracao: p95 por nearest-rank equivale ao maximo das 5.',
      'Nenhum remetente de OFFSCREEN_ZIP_REQUEST foi encontrado em src/ ou extension/ (grep); o caminho de ZIP usado pela UI e o do dock (STORE, sem compressao).',
      'Tempo de rede (fetch das 300 imagens) nao incluido; tempo ponta a ponta no navegador sera maior.',
    ],
  };
  mergeResults('CA-01', result);
  fs.writeFileSync(path.join(BENCH_DIR, 'zip-300.json'), JSON.stringify(result, null, 2) + '\n');
  console.log('[ok] resultados em audit/evidence/bench/results.json e zip-300.json');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
