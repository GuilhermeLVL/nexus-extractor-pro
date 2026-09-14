/**
 * Utilitarios compartilhados pelos benchmarks de aceite (CA-01, CA-02, CA-03).
 *
 * - Download educado da Wikimedia Commons (User-Agent descritivo, retry com backoff, pausa entre requisicoes).
 * - Estatisticas simples (media, mediana, percentis por nearest-rank).
 * - Metadados do ambiente (Node, CPU, SO, data).
 * - Escrita incremental de audit/evidence/bench/results.json (merge por chave).
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export const BENCH_DIR = path.join(REPO_ROOT, 'audit', 'evidence', 'bench');
export const CACHE_DIR = path.join(BENCH_DIR, 'cache');
export const RESULTS_PATH = path.join(BENCH_DIR, 'results.json');

export const USER_AGENT =
  'NexusExtractorProBench/1.0 (acceptance benchmark for an open audit; low-rate, cached; https://commons.wikimedia.org/wiki/Commons:API)';

export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** fetch com User-Agent, timeout e retry exponencial para 429/5xx/erros de rede. */
export async function politeFetch(
  url: string,
  opts: { retries?: number; timeoutMs?: number; accept?: string } = {},
): Promise<Response> {
  const retries = opts.retries ?? 4;
  const timeoutMs = opts.timeoutMs ?? 30000;
  let lastErr: unknown = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, 'Api-User-Agent': USER_AGENT, Accept: opts.accept ?? '*/*' },
        signal: ctrl.signal,
      });
      clearTimeout(t);
      if (res.status === 429 || res.status >= 500) {
        const retryAfter = Number(res.headers.get('retry-after'));
        const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 1000 * 2 ** attempt;
        lastErr = new Error(`HTTP ${res.status}`);
        await res.arrayBuffer().catch(() => undefined);
        await sleep(Math.min(wait, 30000));
        continue;
      }
      return res;
    } catch (e) {
      clearTimeout(t);
      lastErr = e;
      await sleep(1000 * 2 ** attempt);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

export interface CommonsImageInfo {
  title: string;
  url: string;
  thumburl?: string;
  mime: string;
  size: number;
  width?: number;
  height?: number;
  descriptionurl?: string;
}

/** Chama a API da Commons e devolve as paginas com imageinfo. */
export async function commonsQuery(params: Record<string, string>): Promise<{ infos: CommonsImageInfo[]; raw: any }> {
  const qs = new URLSearchParams({ format: 'json', formatversion: '2', ...params });
  const res = await politeFetch(`https://commons.wikimedia.org/w/api.php?${qs.toString()}`, { accept: 'application/json' });
  if (!res.ok) throw new Error(`Commons API HTTP ${res.status}`);
  const raw = await res.json();
  const pages: any[] = raw?.query?.pages ?? [];
  const infos: CommonsImageInfo[] = [];
  for (const p of pages) {
    const ii = p?.imageinfo?.[0];
    if (!ii) continue;
    infos.push({
      title: p.title,
      url: ii.url,
      thumburl: ii.thumburl,
      mime: ii.mime,
      size: ii.size,
      width: ii.width,
      height: ii.height,
      descriptionurl: ii.descriptionurl,
    });
  }
  return { infos, raw };
}

export function sha256(buf: Uint8Array | string): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

export function safeName(title: string, max = 80): string {
  return title
    .replace(/^File:/i, '')
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .slice(0, max);
}

export function ensureDir(p: string): void {
  fs.mkdirSync(p, { recursive: true });
}

// ---------------- estatistica ----------------
export function sortedCopy(xs: number[]): number[] {
  return [...xs].sort((a, b) => a - b);
}
export function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN;
}
/** Mediana classica (media dos dois centrais em n par). */
export function median(xs: number[]): number {
  if (!xs.length) return NaN;
  const s = sortedCopy(xs);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
/** Percentil por nearest-rank: valor de posicao ceil(p/100 * n). Com n=5, p95 = maximo. */
export function percentileNearestRank(xs: number[], p: number): number {
  if (!xs.length) return NaN;
  const s = sortedCopy(xs);
  const rank = Math.max(1, Math.ceil((p / 100) * s.length));
  return s[Math.min(rank, s.length) - 1];
}
export function round(x: number, digits = 2): number {
  const f = 10 ** digits;
  return Math.round(x * f) / f;
}

// ---------------- ambiente ----------------
export function environment(): Record<string, unknown> {
  const cpus = os.cpus();
  return {
    date: new Date().toISOString(),
    node: process.version,
    v8: process.versions.v8,
    platform: `${os.platform()} ${os.release()} ${os.arch()}`,
    cpuModel: cpus[0]?.model ?? 'desconhecido',
    logicalCores: cpus.length,
    totalMemGB: round(os.totalmem() / 1024 ** 3, 1),
  };
}

// ---------------- results.json ----------------
export function mergeResults(key: string, value: unknown): void {
  ensureDir(BENCH_DIR);
  let current: Record<string, unknown> = {};
  if (fs.existsSync(RESULTS_PATH)) {
    try {
      current = JSON.parse(fs.readFileSync(RESULTS_PATH, 'utf8'));
    } catch {
      current = {};
    }
  }
  current[key] = value;
  current.updatedAt = new Date().toISOString();
  fs.writeFileSync(RESULTS_PATH, JSON.stringify(current, null, 2) + '\n', 'utf8');
}

/**
 * Inicia Chromium headless. Se o binario esperado pela versao do Playwright nao estiver instalado,
 * tenta os Chromium ja presentes em %LOCALAPPDATA%/ms-playwright (mais recente primeiro).
 * Devolve o browser e o caminho usado (ou "padrao do Playwright").
 */
export async function launchChromium(chromium: any): Promise<{ browser: any; executable: string }> {
  try {
    return { browser: await chromium.launch({ headless: true }), executable: 'padrao do Playwright' };
  } catch (first) {
    const base = process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'ms-playwright') : '';
    const candidates: string[] = [];
    if (base && fs.existsSync(base)) {
      const dirs = fs.readdirSync(base).sort().reverse();
      for (const d of dirs) {
        if (d.startsWith('chromium_headless_shell-')) candidates.push(path.join(base, d, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe'));
      }
      for (const d of dirs) {
        if (/^chromium-\d+$/.test(d)) candidates.push(path.join(base, d, 'chrome-win64', 'chrome.exe'), path.join(base, d, 'chrome-win', 'chrome.exe'));
      }
    }
    for (const exe of candidates) {
      if (!fs.existsSync(exe)) continue;
      try {
        return { browser: await chromium.launch({ headless: true, executablePath: exe }), executable: exe };
      } catch {
        /* tenta o proximo */
      }
    }
    throw first;
  }
}

// ---------------- Playwright opcional ----------------
/**
 * Tenta carregar o Playwright: dependencia local, PLAYWRIGHT_MODULE ou o pacote do @playwright/mcp global.
 * Devolve null se nao encontrado (o benchmark continua so em Node e declara isso).
 */
export function loadPlaywright(): { chromium: any; source: string; version: string } | null {
  const req = createRequire(import.meta.url);
  const candidates = [
    process.env.PLAYWRIGHT_MODULE,
    'playwright',
    process.env.APPDATA ? path.join(process.env.APPDATA, 'npm', 'node_modules', '@playwright', 'mcp', 'node_modules', 'playwright') : undefined,
  ].filter(Boolean) as string[];
  for (const c of candidates) {
    try {
      const mod = req(c);
      let version = 'desconhecida';
      try {
        version = req(path.join(c === 'playwright' ? path.dirname(req.resolve('playwright/package.json')) : c, 'package.json')).version;
      } catch {
        /* ignore */
      }
      if (mod?.chromium) return { chromium: mod.chromium, source: c, version };
    } catch {
      /* tenta o proximo */
    }
  }
  return null;
}
