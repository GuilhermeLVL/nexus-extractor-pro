/**
 * Benchmark CA-03 (SPEC): reducao de bytes E integridade vetorial de SVGs reais.
 *
 * Corpus: audit/evidence/bench/cache/svg (Wikimedia Commons, baixado por scripts/bench/svg-optimize.ts).
 * Para cada SVG, no Chromium (mesmos modulos do app via Vite em http://localhost:3008):
 *   - motores: "svgo" (src/utils/svgOptimizer.ts) e "regex" (sanitizeAndOptimizeSvg)
 *   - validade: DOMParser image/svg+xml sem parsererror e raiz <svg>
 *   - integridade: rasteriza original e otimizado em 256 px e compara pixels
 *     (diferenca media por canal 0-255 e % de pixels com diferenca > 32 em algum canal)
 *
 * Uso: npm run dev (outro terminal) e `node tests/e2e/svg-integrity-benchmark.mjs`
 * Saida: audit/evidence/svg-integrity/results.json e README.md
 */

import { createRequire } from 'module';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const cacheDir = path.join(root, 'audit', 'evidence', 'bench', 'cache', 'svg');
const outDir = path.join(root, 'audit', 'evidence', 'svg-integrity');
fs.mkdirSync(outDir, { recursive: true });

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

const percentile = (arr, p) => {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
};

async function main() {
  const manifestPath = path.join(cacheDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) throw new Error('Corpus ausente: rode "npm run bench:svg" antes.');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
  const files = manifest.map((m) => ({ ...m, path: path.join(cacheDir, m.file) })).filter((m) => fs.existsSync(m.path));
  for (const extra of ['extension/icons/icon16.svg', 'extension/icons/icon48.svg', 'extension/icons/icon128.svg']) {
    const p = path.join(root, extra);
    if (fs.existsSync(p)) files.push({ file: extra, path: p, origin: 'repo' });
  }

  const health = await fetch('http://localhost:3008/api/health').then((r) => r.json()).catch(() => null);
  if (!health) throw new Error('Servidor/Vite em http://localhost:3008 inacessivel. Rode "npm run dev".');

  const { chromium } = loadPlaywright();
  const browser = await chromium.launch({ executablePath: resolveChromium(), headless: true });
  const page = await browser.newPage();
  await page.goto('http://localhost:3008/', { waitUntil: 'domcontentloaded' });
  await page.evaluate(async () => {
    const svgMod = await import('/src/utils/svgOptimizer.ts');
    const regexMod = await import('/src/utils/forensicsAndProcessing.ts');
    const SIZE = 256;

    const validate = (svg) => {
      const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
      const err = doc.querySelector('parsererror');
      const rootEl = doc.documentElement;
      return {
        valid: !err && rootEl?.localName === 'svg' && rootEl.namespaceURI === 'http://www.w3.org/2000/svg',
        viewBox: rootEl?.getAttribute?.('viewBox') || null,
        error: err ? err.textContent.slice(0, 160) : null,
      };
    };

    const raster = (svg) =>
      new Promise((resolve) => {
        const blob = new Blob([svg], { type: 'image/svg+xml' });
        const url = URL.createObjectURL(blob);
        const img = new Image();
        const timer = setTimeout(() => {
          URL.revokeObjectURL(url);
          resolve(null);
        }, 15000);
        img.onload = () => {
          clearTimeout(timer);
          try {
            const c = new OffscreenCanvas(SIZE, SIZE);
            const ctx = c.getContext('2d', { willReadFrequently: true });
            ctx.fillStyle = '#fff';
            ctx.fillRect(0, 0, SIZE, SIZE);
            ctx.drawImage(img, 0, 0, SIZE, SIZE);
            resolve(ctx.getImageData(0, 0, SIZE, SIZE).data);
          } catch {
            resolve(null);
          } finally {
            URL.revokeObjectURL(url);
          }
        };
        img.onerror = () => {
          clearTimeout(timer);
          URL.revokeObjectURL(url);
          resolve(null);
        };
        img.src = url;
      });

    const compare = (a, b) => {
      if (!a || !b) return null;
      let sum = 0;
      let differing = 0;
      for (let i = 0; i < a.length; i += 4) {
        const dr = Math.abs(a[i] - b[i]);
        const dg = Math.abs(a[i + 1] - b[i + 1]);
        const db = Math.abs(a[i + 2] - b[i + 2]);
        sum += dr + dg + db;
        if (dr > 32 || dg > 32 || db > 32) differing++;
      }
      return { meanAbsDiff: sum / ((a.length / 4) * 3), differingPixelPct: (differing / (a.length / 4)) * 100 };
    };

    window.__benchOne = async (raw) => {
      const bytes = (s) => new TextEncoder().encode(s).length;
      const inputBytes = bytes(raw);
      const originalValid = validate(raw);
      const originalRaster = await raster(raw);
      const out = { inputBytes, originalValid: originalValid.valid, originalRendered: Boolean(originalRaster) };

      const t0 = performance.now();
      const svgo = await svgMod.optimizeSvg(raw);
      const svgoMs = performance.now() - t0;
      const t1 = performance.now();
      const rx = regexMod.sanitizeAndOptimizeSvg(raw);
      const regexMs = performance.now() - t1;

      for (const [name, result, ms] of [
        ['svgo', svgo, svgoMs],
        ['regex', { cleanSvg: rx.cleanSvg, engine: 'regex' }, regexMs],
      ]) {
        const v = validate(result.cleanSvg);
        const r = v.valid ? await raster(result.cleanSvg) : null;
        out[name] = {
          engineUsed: result.engine,
          fallbackError: result.error,
          outputBytes: bytes(result.cleanSvg),
          reductionPct: inputBytes ? ((inputBytes - bytes(result.cleanSvg)) / inputBytes) * 100 : 0,
          valid: v.valid,
          hasViewBox: Boolean(v.viewBox),
          parseError: v.error,
          rendered: Boolean(r),
          diff: compare(originalRaster, r),
          ms,
        };
      }
      return out;
    };
  });

  const rows = [];
  const started = Date.now();
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const raw = fs.readFileSync(f.path, 'utf-8');
    try {
      const r = await page.evaluate((svg) => window.__benchOne(svg), raw);
      rows.push({ file: f.file, origin: f.origin, ...r });
    } catch (err) {
      rows.push({ file: f.file, origin: f.origin, error: String(err?.message || err).slice(0, 200) });
    }
    if (i % 25 === 0) console.log(`[svg] ${i + 1}/${files.length}`);
  }
  await browser.close();

  // Integridade: arquivos em que o original renderiza; "mantida" = diferenca media <= 2/255 e <= 1% dos pixels
  const INTEGRITY_MEAN = 2;
  const INTEGRITY_PIXELS = 1;
  const summarize = (engine) => {
    const ok = rows.filter((r) => !r.error && r.originalValid);
    const red = ok.map((r) => r[engine].reductionPct);
    const comparable = ok.filter((r) => r.originalRendered && r[engine].diff);
    const intact = comparable.filter((r) => r[engine].diff.meanAbsDiff <= INTEGRITY_MEAN && r[engine].diff.differingPixelPct <= INTEGRITY_PIXELS);
    const passBoth = ok.filter(
      (r) =>
        r[engine].valid &&
        r[engine].hasViewBox &&
        r[engine].reductionPct >= 25 &&
        (!r.originalRendered || (r[engine].diff && r[engine].diff.meanAbsDiff <= INTEGRITY_MEAN && r[engine].diff.differingPixelPct <= INTEGRITY_PIXELS))
    );
    return {
      files: ok.length,
      medianReductionPct: percentile(red, 50),
      meanReductionPct: red.reduce((a, b) => a + b, 0) / (red.length || 1),
      p10ReductionPct: percentile(red, 10),
      p90ReductionPct: percentile(red, 90),
      shareAtLeast25Pct: (red.filter((x) => x >= 25).length / (red.length || 1)) * 100,
      invalidOutputs: ok.filter((r) => !r[engine].valid).length,
      missingViewBox: ok.filter((r) => r[engine].valid && !r[engine].hasViewBox).length,
      renderComparable: comparable.length,
      visuallyIntact: intact.length,
      visuallyIntactPct: (intact.length / (comparable.length || 1)) * 100,
      worstDiffs: comparable
        .map((r) => ({ file: r.file, ...r[engine].diff }))
        .sort((a, b) => b.differingPixelPct - a.differingPixelPct)
        .slice(0, 8),
      fallbacks: engine === 'svgo' ? ok.filter((r) => r.svgo.engineUsed !== 'svgo').map((r) => ({ file: r.file, error: r.svgo.fallbackError })) : undefined,
      passAllCriteriaPct: (passBoth.length / (ok.length || 1)) * 100,
      medianMs: percentile(ok.map((r) => r[engine].ms), 50),
    };
  };

  const report = {
    runAt: new Date().toISOString(),
    environment: { node: process.version, cpu: os.cpus()[0]?.model, chromium: resolveChromium() },
    population: {
      source: 'Wikimedia Commons (arquivos SVG originais aleatorios, <= 3 MB) + icones do repositorio',
      files: rows.length,
      originalsInvalid: rows.filter((r) => !r.error && !r.originalValid).length,
      originalsNotRenderable: rows.filter((r) => !r.error && r.originalValid && !r.originalRendered).length,
      errors: rows.filter((r) => r.error).length,
    },
    integrityRule: `diferenca media <= ${INTEGRITY_MEAN}/255 por canal e <= ${INTEGRITY_PIXELS}% de pixels com diferenca > 32, raster 256x256 sobre fundo branco`,
    specTarget: 'CA-03: XML valido, viewBox valido, reducao de bytes >= 25%, integridade vetorial mantida',
    svgo: summarize('svgo'),
    regex: summarize('regex'),
    totalMs: Date.now() - started,
  };
  fs.writeFileSync(path.join(outDir, 'results.json'), JSON.stringify(report, null, 2));
  fs.writeFileSync(path.join(outDir, 'per-file.json'), JSON.stringify(rows, null, 2));

  const f2 = (x) => (x == null ? '-' : Number(x).toFixed(1));
  const line = (name, s) => `| ${name} | ${s.files} | ${f2(s.medianReductionPct)}% | ${f2(s.shareAtLeast25Pct)}% | ${s.invalidOutputs} | ${s.missingViewBox} | ${s.visuallyIntact}/${s.renderComparable} (${f2(s.visuallyIntactPct)}%) | ${f2(s.passAllCriteriaPct)}% |`;
  const md = [
    '# Benchmark CA-03 — SVGO real x saneador regex (bytes e integridade visual)',
    '',
    `Execucao: ${report.runAt} · CPU: ${report.environment.cpu} · Chromium headless`,
    '',
    `Populacao: ${report.population.files} SVGs (${report.population.source}). Originais invalidos: ${report.population.originalsInvalid}; nao renderizaveis: ${report.population.originalsNotRenderable}; erros: ${report.population.errors}.`,
    '',
    `Regra de integridade: ${report.integrityRule}.`,
    '',
    '| Motor | Arquivos | Reducao mediana | Arquivos >= 25% | Saidas invalidas | Sem viewBox | Visualmente intactos | Passam em todos os criterios |',
    '|---|---|---|---|---|---|---|---|',
    line('SVGO 4.1.0 (preset-default, multipass, 3 casas)', report.svgo),
    line('Saneador regex (reserva)', report.regex),
    '',
    `Uso do fallback regex pelo optimizeSvg: ${report.svgo.fallbacks?.length ?? 0} arquivo(s).`,
    '',
    '## Limitacoes',
    '- Raster em 256 px: diferencas sub-pixel e detalhes finos podem nao aparecer; SVGs com fontes externas ou scripts dependem do ambiente.',
    '- A reducao "mediana >= 25%" do SPEC nao define populacao; aqui e o Commons aleatorio (mapas, brasoes, diagramas), que ja costuma vir otimizado em parte.',
  ].join('\n');
  fs.writeFileSync(path.join(outDir, 'README.md'), md);
  console.log(md);
}

main().catch((err) => {
  console.error('[svg] erro fatal:', err);
  process.exit(1);
});
