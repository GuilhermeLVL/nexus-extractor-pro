/**
 * CA-03 — Benchmark do otimizador SVG `sanitizeAndOptimizeSvg` (src/utils/forensicsAndProcessing.ts:43).
 *
 * Corpus: >= 200 SVGs reais da Wikimedia Commons (filemime:image/svg+xml, arquivo original, <= 3 MB)
 * + todo .svg do repositorio em public/ e extension/ (exceto node_modules).
 *
 * Para cada arquivo: boa formacao XML da entrada e da saida (verificador proprio em lib/xml-check.ts e,
 * se Playwright disponivel, DOMParser('image/svg+xml') do Chromium), root <svg> no namespace SVG,
 * preservacao de viewBox/width/height, reducao declarada (reductionPercentage) e reducao real em bytes UTF-8.
 * O otimizador NAO e alterado; defeitos sao apenas reportados.
 *
 * Uso: npx tsx scripts/bench/svg-optimize.ts [--no-browser] [--download-only]
 */
import fs from 'fs';
import path from 'path';
import { performance } from 'perf_hooks';
import { pathToFileURL } from 'url';
import { checkXmlWellFormed, isValidViewBox, SVG_NS, XmlCheck } from './lib/xml-check';
import {
  BENCH_DIR,
  CACHE_DIR,
  REPO_ROOT,
  commonsQuery,
  ensureDir,
  environment,
  launchChromium,
  loadPlaywright,
  mean,
  median,
  mergeResults,
  percentileNearestRank,
  politeFetch,
  round,
  safeName,
  sha256,
  sleep,
} from './lib/common';

const TARGET = 220;
const MIN_REQUIRED = 200;
const MAX_BYTES = 3 * 1024 * 1024;
const SVG_DIR = path.join(CACHE_DIR, 'svg');
const MANIFEST = path.join(SVG_DIR, 'manifest.json');
const args = new Set(process.argv.slice(2));

interface SvgEntry {
  file: string;
  title: string;
  sourceUrl: string;
  bytes: number;
  sha256: string;
  origin: 'commons' | 'repo';
}

async function buildCorpus() {
  ensureDir(SVG_DIR);
  let entries: SvgEntry[] = [];
  if (fs.existsSync(MANIFEST)) {
    entries = (JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) as SvgEntry[]).filter((e) => {
      const p = path.join(SVG_DIR, e.file);
      return fs.existsSync(p) && sha256(fs.readFileSync(p)) === e.sha256;
    });
  }
  const stats = { apiCalls: 0, candidates: 0, skippedMime: 0, skippedTooLarge: 0, httpFail: 0, notSvg: 0, duplicates: 0, downloaded: 0, fromCache: entries.length };
  const titles = new Set(entries.map((e) => e.title));
  const hashes = new Set(entries.map((e) => e.sha256));

  while (entries.length < TARGET && stats.apiCalls < 40) {
    stats.apiCalls++;
    let infos;
    try {
      ({ infos } = await commonsQuery({
        action: 'query',
        generator: 'search',
        gsrsearch: 'filemime:image/svg+xml',
        gsrnamespace: '6',
        gsrlimit: '50',
        gsrsort: 'random',
        prop: 'imageinfo',
        iiprop: 'url|mime|size',
      }));
    } catch (e) {
      console.warn('[corpus] falha na API:', (e as Error).message);
      await sleep(3000);
      continue;
    }
    for (const info of infos) {
      if (entries.length >= TARGET) break;
      stats.candidates++;
      if (info.mime !== 'image/svg+xml') {
        stats.skippedMime++;
        continue;
      }
      if (info.size > MAX_BYTES) {
        stats.skippedTooLarge++;
        continue;
      }
      if (titles.has(info.title)) {
        stats.duplicates++;
        continue;
      }
      try {
        const res = await politeFetch(info.url, { retries: 3 });
        if (!res.ok) {
          stats.httpFail++;
          await res.arrayBuffer().catch(() => undefined);
          continue;
        }
        const buf = new Uint8Array(await res.arrayBuffer());
        const text = Buffer.from(buf).toString('utf8');
        if (!/<svg[\s>]/i.test(text)) {
          stats.notSvg++;
          continue;
        }
        const h = sha256(buf);
        if (hashes.has(h)) {
          stats.duplicates++;
          continue;
        }
        const file = `${String(entries.length + 1).padStart(3, '0')}_${safeName(info.title, 70)}`.replace(/\.svg$/i, '') + '.svg';
        fs.writeFileSync(path.join(SVG_DIR, file), buf);
        entries.push({ file, title: info.title, sourceUrl: info.url, bytes: buf.byteLength, sha256: h, origin: 'commons' });
        titles.add(info.title);
        hashes.add(h);
        stats.downloaded++;
        if (entries.length % 25 === 0) console.log(`[corpus] ${entries.length}/${TARGET}`);
      } catch {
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

function repoSvgs(): { file: string; abs: string }[] {
  const out: { file: string; abs: string }[] = [];
  const walk = (dir: string) => {
    if (!fs.existsSync(dir)) return;
    for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
      if (d.name === 'node_modules') continue;
      const abs = path.join(dir, d.name);
      if (d.isDirectory()) walk(abs);
      else if (d.name.toLowerCase().endsWith('.svg')) out.push({ file: path.relative(REPO_ROOT, abs).replace(/\\/g, '/'), abs });
    }
  };
  walk(path.join(REPO_ROOT, 'public'));
  walk(path.join(REPO_ROOT, 'extension'));
  return out;
}

const ROOT_ATTRS = ['viewBox', 'width', 'height'] as const;

function rootInfo(c: XmlCheck) {
  if (!c.ok || !c.root) return null;
  return {
    isSvg: c.root.localName === 'svg' && c.root.namespaceUri === SVG_NS,
    localName: c.root.localName,
    namespaceUri: c.root.namespaceUri,
    viewBox: c.root.attrs.viewBox,
    width: c.root.attrs.width,
    height: c.root.attrs.height,
  };
}

function suspectCause(raw: string, err: string): string {
  if (/prefixo de namespace nao declarado/.test(err)) {
    const m = /"([^"]+)"/.exec(err);
    return `remocao de xmlns:${m?.[1] ?? '?'} mantendo elementos/atributos com esse prefixo (regex das linhas 56-60)`;
  }
  if (/<!DOCTYPE[^>]*\[/i.test(raw)) return 'DOCTYPE com subconjunto interno cortado por /<!DOCTYPE.*?>/ (linha 52)';
  if (/<sodipodi:namedview\b[^>]*[^/]>/.test(raw)) return 'sodipodi:namedview com filhos cortado no primeiro "/>" (linha 61)';
  return 'causa nao classificada automaticamente';
}

async function main() {
  const env = environment();
  console.log('[env]', env);
  // Modulo do otimizador: padrao = arvore de trabalho; SVG_OPTIMIZER_MODULE permite medir outra versao
  // (ex.: extraida de um commit). BENCH_TAG separa os arquivos/chave de saida.
  const optimizerPath = path.resolve(process.env.SVG_OPTIMIZER_MODULE || path.join(REPO_ROOT, 'src', 'utils', 'forensicsAndProcessing.ts'));
  const tag = process.env.BENCH_TAG ? process.env.BENCH_TAG.replace(/[^\w.-]/g, '_') : '';
  const { sanitizeAndOptimizeSvg } = (await import(pathToFileURL(optimizerPath).href)) as {
    sanitizeAndOptimizeSvg: (raw: string) => { cleanSvg: string; reductionPercentage: number };
  };
  const optimizer = {
    module: optimizerPath,
    sourceSha256: sha256(fs.readFileSync(optimizerPath)),
    label: process.env.SVG_OPTIMIZER_LABEL || 'arvore de trabalho no momento da execucao',
  };
  console.log('[optimizer]', optimizer);
  const { entries, stats } = await buildCorpus();
  console.log('[corpus]', stats, 'commons', entries.length);
  if (args.has('--download-only')) return;

  const files: { name: string; origin: 'commons' | 'repo'; raw: string; sourceUrl?: string }[] = entries.map((e) => ({
    name: e.file,
    origin: 'commons',
    raw: fs.readFileSync(path.join(SVG_DIR, e.file), 'utf8'),
    sourceUrl: e.sourceUrl,
  }));
  for (const r of repoSvgs()) files.push({ name: r.file, origin: 'repo', raw: fs.readFileSync(r.abs, 'utf8') });

  // Validacao opcional em Chromium
  const pw = args.has('--no-browser') ? null : loadPlaywright();
  let browser: any = null;
  let page: any = null;
  let browserInfo: Record<string, unknown> = { used: false, reason: args.has('--no-browser') ? '--no-browser' : 'Playwright nao encontrado' };
  if (pw) {
    try {
      const launched = await launchChromium(pw.chromium);
      browser = launched.browser;
      page = await browser.newPage();
      await page.setContent('<!doctype html><title>svg check</title>');
      browserInfo = { used: true, playwright: `${pw.version} (${pw.source})`, chromium: browser.version(), executable: launched.executable };
    } catch (e) {
      browserInfo = { used: false, reason: `Falha ao iniciar Chromium: ${(e as Error).message.split('\n')[0]}` };
      browser = null;
    }
  }
  const domCheck = async (s: string) =>
    page.evaluate((src: string) => {
      const doc = new DOMParser().parseFromString(src, 'image/svg+xml');
      const pe = doc.getElementsByTagName('parsererror')[0];
      const root = doc.documentElement;
      return {
        ok: !pe,
        error: pe ? (pe.textContent || '').replace(/\s+/g, ' ').slice(0, 200) : undefined,
        rootLocal: root?.localName,
        rootNs: root?.namespaceURI,
      };
    }, s);

  const rows: any[] = [];
  for (const f of files) {
    const inBytes = Buffer.byteLength(f.raw, 'utf8');
    const inCheck = checkXmlWellFormed(f.raw);
    const t0 = performance.now();
    const res = sanitizeAndOptimizeSvg(f.raw);
    const ms = performance.now() - t0;
    const outBytes = Buffer.byteLength(res.cleanSvg, 'utf8');
    const outCheck = checkXmlWellFormed(res.cleanSvg);
    const inRoot = rootInfo(inCheck);
    const outRoot = rootInfo(outCheck);
    const row: any = {
      name: f.name,
      origin: f.origin,
      sourceUrl: f.sourceUrl,
      inBytes,
      outBytes,
      reportedReductionPct: res.reductionPercentage,
      byteReductionPct: round(((inBytes - outBytes) / inBytes) * 100, 2),
      optimizeMs: round(ms, 2),
      input: { wellFormed: inCheck.ok, error: inCheck.error, root: inRoot },
      output: { wellFormed: outCheck.ok, error: outCheck.error, context: outCheck.context, root: outRoot },
    };
    if (page) {
      row.input.chromium = await domCheck(f.raw);
      row.output.chromium = await domCheck(res.cleanSvg);
    }
    const inValid = page ? row.input.chromium.ok && row.input.chromium.rootLocal === 'svg' : inCheck.ok && !!inRoot?.isSvg;
    const outValid = page ? row.output.chromium.ok && row.output.chromium.rootLocal === 'svg' && row.output.chromium.rootNs === SVG_NS : outCheck.ok && !!outRoot?.isSvg;
    row.inputValid = inValid;
    row.outputValid = outValid;
    row.brokenByOptimizer = inValid && !outValid;
    if (row.brokenByOptimizer) row.suspectedCause = suspectCause(f.raw, `${outCheck.error ?? ''} ${row.output.chromium?.error ?? ''}`);

    // Atributos do root: perdidos / adicionados
    if (inRoot && outRoot) {
      row.rootAttrsLost = ROOT_ATTRS.filter((a) => inRoot[a] !== undefined && outRoot[a] === undefined);
      row.rootAttrsChanged = ROOT_ATTRS.filter((a) => inRoot[a] !== undefined && outRoot[a] !== undefined && inRoot[a] !== outRoot[a]);
      row.viewBoxAdded = inRoot.viewBox === undefined && outRoot.viewBox !== undefined;
      if (row.viewBoxAdded) {
        // O otimizador pega o primeiro width="N"/height="N" do documento inteiro (linhas 69-74), nao do root.
        const vb = String(outRoot.viewBox).trim().split(/\s+/);
        const rw = inRoot.width !== undefined ? parseFloat(inRoot.width) : NaN;
        const rh = inRoot.height !== undefined ? parseFloat(inRoot.height) : NaN;
        row.addedViewBox = outRoot.viewBox;
        row.rootWidthHeight = [inRoot.width ?? null, inRoot.height ?? null];
        row.addedViewBoxMatchesRoot = Number(vb[2]) === rw && Number(vb[3]) === rh;
      }
    }
    row.outputViewBoxValid = isValidViewBox(outRoot?.viewBox);
    // Riscos semanticos (nao quebram XML): colapso de espacos em conteudo sensivel e ids removidos ainda referenciados
    const risks: string[] = [];
    if (/xml:space\s*=\s*["']preserve["']/.test(f.raw) && /\s{2,}|\n/.test(f.raw)) risks.push('xml:space="preserve" presente; \\s+ colapsado para um espaco');
    const removedIds = [...f.raw.matchAll(/id="(Layer_\d+)"/gi)].map((m) => m[1]).filter((id) => new RegExp(`#${id}\\b`).test(f.raw));
    if (removedIds.length) risks.push(`id removido ainda referenciado: ${removedIds.slice(0, 3).join(', ')}`);
    row.semanticRisks = risks;
    // Aprovacao por arquivo pelo texto do CA-03
    row.passesCA03 = outValid && row.outputViewBoxValid && row.reportedReductionPct >= 25;
    rows.push(row);
  }
  if (browser) await browser.close();

  const pct = (xs: number[]) => ({
    mean: round(mean(xs), 2),
    median: round(median(xs), 2),
    p10_nearestRank: round(percentileNearestRank(xs, 10), 2),
    p90_nearestRank: round(percentileNearestRank(xs, 90), 2),
    min: round(Math.min(...xs), 2),
    max: round(Math.max(...xs), 2),
    shareAtLeast25Pct: round((xs.filter((x) => x >= 25).length / xs.length) * 100, 2),
  });
  const group = (subset: any[]) => {
    const validIn = subset.filter((r) => r.inputValid);
    const broken = subset.filter((r) => r.brokenByOptimizer);
    return {
      n: subset.length,
      inputMB: round(subset.reduce((a, r) => a + r.inBytes, 0) / 1024 ** 2, 2),
      outputMB: round(subset.reduce((a, r) => a + r.outBytes, 0) / 1024 ** 2, 2),
      aggregateByteReductionPct: round((1 - subset.reduce((a, r) => a + r.outBytes, 0) / subset.reduce((a, r) => a + r.inBytes, 0)) * 100, 2),
      reportedReductionPct: pct(subset.map((r) => r.reportedReductionPct)),
      byteReductionPct: pct(subset.map((r) => r.byteReductionPct)),
      inputValid: validIn.length,
      inputInvalid: subset.length - validIn.length,
      brokenByOptimizer: broken.length,
      brokenShareOfValidInputsPct: validIn.length ? round((broken.length / validIn.length) * 100, 2) : null,
      outputValid: subset.filter((r) => r.outputValid).length,
      rootAttrLossFiles: subset.filter((r) => r.rootAttrsLost?.length).length,
      viewBoxAddedFiles: subset.filter((r) => r.viewBoxAdded).length,
      viewBoxAddedMismatchRootFiles: subset.filter((r) => r.viewBoxAdded && !r.addedViewBoxMatchesRoot).length,
      outputWithValidViewBox: subset.filter((r) => r.outputViewBoxValid).length,
      semanticRiskFiles: subset.filter((r) => r.semanticRisks.length).length,
      passCA03PerFile: subset.filter((r) => r.passesCA03).length,
      passCA03PerFilePct: round((subset.filter((r) => r.passesCA03).length / subset.length) * 100, 2),
      optimizeMsMedian: round(median(subset.map((r) => r.optimizeMs)), 2),
    };
  };

  // Concordancia verificador proprio x Chromium
  let agreement: unknown = null;
  if (browserInfo.used) {
    const pairs = rows.flatMap((r) => [
      [r.input.wellFormed, r.input.chromium.ok],
      [r.output.wellFormed, r.output.chromium.ok],
    ]);
    agreement = {
      documents: pairs.length,
      agree: pairs.filter(([a, b]) => a === b).length,
      ownOkChromiumFail: pairs.filter(([a, b]) => a && !b).length,
      ownFailChromiumOk: pairs.filter(([a, b]) => !a && b).length,
    };
  }

  const causes: Record<string, number> = {};
  rows.filter((r) => r.brokenByOptimizer).forEach((r) => (causes[r.suspectedCause] = (causes[r.suspectedCause] ?? 0) + 1));
  const defectExamples = rows
    .filter((r) => r.brokenByOptimizer)
    .slice(0, 12)
    .map((r) => ({
      file: r.name,
      sourceUrl: r.sourceUrl,
      suspectedCause: r.suspectedCause,
      ownCheckerError: r.output.error,
      chromiumError: r.output.chromium?.error,
      contextNearError: r.output.context,
    }));
  const attrLossExamples = rows
    .filter((r) => r.rootAttrsLost?.length || r.rootAttrsChanged?.length)
    .slice(0, 8)
    .map((r) => ({ file: r.name, lost: r.rootAttrsLost, changed: r.rootAttrsChanged }));

  const all = group(rows);
  const commons = group(rows.filter((r) => r.origin === 'commons'));
  const repo = rows.some((r) => r.origin === 'repo') ? group(rows.filter((r) => r.origin === 'repo')) : null;
  const result = {
    criterion: 'CA-03: SVG passa no parser XML, tem viewBox valido e reducao de bytes >= 25% (SPEC.md:118)',
    environment: env,
    optimizer,
    population: {
      commonsFiles: entries.length,
      repoFiles: rows.filter((r) => r.origin === 'repo').map((r) => r.name),
      minRequired: MIN_REQUIRED,
      source: 'Wikimedia Commons, generator=search filemime:image/svg+xml, gsrsort=random, arquivo original <= 3 MB; mais .svg de public/ e extension/',
      corpusStats: stats,
      manifest: path.relative(REPO_ROOT, MANIFEST).replace(/\\/g, '/'),
    },
    validator: {
      own: 'scripts/bench/lib/xml-check.ts (boa formacao + namespaces, parcial)',
      chromium: browserInfo,
      basisForValidity: browserInfo.used ? 'Chromium DOMParser image/svg+xml (sem parsererror, root svg no namespace SVG)' : 'verificador proprio (parcial)',
      agreement,
    },
    notes: [
      'reductionPercentage do otimizador usa String.length (unidades UTF-16) e Math.round; byteReductionPct usa bytes UTF-8.',
      'O otimizador e um conjunto de regex, nao SVGO (src/utils/forensicsAndProcessing.ts:48-66).',
      'Integridade visual (rasterizacao antes/depois) NAO foi medida.',
    ],
    all,
    commons,
    repo,
    brokenCauses: causes,
    defectExamples,
    attrLossExamples,
    verdict: {
      medianReportedReductionPct: all.reportedReductionPct.median,
      medianByteReductionPct: all.byteReductionPct.median,
      passReductionByMedian: all.reportedReductionPct.median >= 25,
      brokenByOptimizer: all.brokenByOptimizer,
      passPerFilePct: all.passCA03PerFilePct,
      pass: entries.length >= MIN_REQUIRED && all.reportedReductionPct.median >= 25 && all.brokenByOptimizer === 0,
    },
  };
  const suffix = tag ? `-${tag}` : '';
  mergeResults(tag ? `CA-03${suffix}` : 'CA-03', result);
  fs.writeFileSync(path.join(BENCH_DIR, `svg-optimize${suffix}.json`), JSON.stringify(result, null, 2) + '\n');
  fs.writeFileSync(path.join(BENCH_DIR, `svg-optimize-files${suffix}.json`), JSON.stringify(rows, null, 2) + '\n');
  console.log('[resumo]', JSON.stringify({ all, causes, agreement }, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
