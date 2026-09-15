// Utilitarios compartilhados dos testes de busca (somente analise; nao altera o repositorio).
import { createRequire } from 'module';
import fs from 'fs';
import os from 'os';
import path from 'path';

const require = createRequire(import.meta.url);
export const ROOT = process.cwd().replace(/\\/g, '/');
export const EXT = `${ROOT}/extension`;
export const OUT = `${ROOT}/audit/evidence/analysis-search`;
fs.mkdirSync(`${OUT}/shots`, { recursive: true });

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launch({ headed = false } = {}) {
  const { chromium } = require(path.join(process.env.APPDATA, 'npm/node_modules/@playwright/mcp/node_modules/playwright'));
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-search-'));
  const context = await chromium.launchPersistentContext(userDataDir, {
    executablePath: path.join(process.env.LOCALAPPDATA, 'ms-playwright/chromium-1234/chrome-win64/chrome.exe'),
    headless: !headed,
    viewport: { width: 1440, height: 900 },
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
    locale: 'pt-BR',
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  let [sw] = context.serviceWorkers();
  if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 20000 });
  // Gancho de teste: o Lens usa shadow DOM fechado; com nexus_e2e ele abre para os seletores dos testes.
  await sw.evaluate(() => chrome.storage.local.set({ nexus_e2e: true }));
  return { context, sw };
}

/** Coleta erros de console e de rede de uma pagina (e de seus frames). */
export function watch(page) {
  const log = { console: [], network: [] };
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') log.console.push(`[${m.type()}] ${m.text().slice(0, 300)}`);
  });
  page.on('pageerror', (e) => log.console.push(`[pageerror] ${String(e).slice(0, 300)}`));
  page.on('requestfailed', (r) => log.network.push(`FAILED ${r.url().slice(0, 200)} ${r.failure()?.errorText}`));
  page.on('response', (r) => {
    if (r.status() >= 400 && /localhost:3008|wikipedia|wikiquote|wikidata/.test(r.url())) log.network.push(`HTTP ${r.status()} ${r.url().slice(0, 200)}`);
  });
  return log;
}

export async function openDock(page, sw, url) {
  const tabId = await sw.evaluate(async (u) => {
    const tabs = await chrome.tabs.query({});
    const t = tabs.find((x) => x.url && x.url.startsWith(u.slice(0, 30))) || tabs[tabs.length - 1];
    return t?.id ?? null;
  }, url);
  await sw.evaluate(async (id) => chrome.tabs.sendMessage(id, { action: 'toggleDock' }).catch(() => null), tabId);
  const h = await page.waitForSelector('#nexus-dock-iframe', { state: 'attached', timeout: 15000 }).catch(() => null);
  if (!h) return { tabId, frame: null };
  const frame = await h.contentFrame();
  await frame.waitForLoadState('domcontentloaded');
  await sleep(3500);
  return { tabId, frame, handle: h };
}

/** Pede um scan ao content script e captura o snapshot NEXUS_SYNC_MEDIA recebido pelo iframe. */
export async function captureMediaList(frame) {
  await frame.evaluate(() => {
    window.__nx = [];
    if (!window.__nxHooked) {
      window.addEventListener('message', (e) => {
        if (e.data && e.data.type === 'NEXUS_SYNC_MEDIA') window.__nx.push(e.data.mediaList);
      });
      window.__nxHooked = true;
    }
    window.parent.postMessage({ type: 'NEXUS_SCAN_REQUEST' }, '*');
  });
  await sleep(2500);
  return frame.evaluate(() => (window.__nx.length ? window.__nx[window.__nx.length - 1] : null));
}

// Replica fiel de src/utils/forensicsAndProcessing.ts:468 e NexusExtractorDock.tsx:694-759
export function tier(w, h) {
  if (!w || !h) return 'standard';
  if (w <= 128 && h <= 128) return 'icon';
  const p = w * h;
  if (w >= 3840 || h >= 2160 || p >= 8000000) return '4k';
  if (w >= 1920 || h >= 1080 || p >= 2000000) return 'fhd';
  if (w >= 1280 || h >= 720 || p >= 900000) return 'hd';
  return 'standard';
}
export function baseFilter(list, type = 'all', minSize = 80) {
  return list.filter((m) => {
    if (type !== 'all' && m.type !== type) return false;
    if (m.width && m.height && (m.width < minSize || m.height < minSize)) return false;
    return true;
  });
}
export function codeSearch(list, query) {
  const q = query.trim().toLowerCase();
  if (!q) return list;
  return list.filter((m) => {
    const tags = m.aiAnalysis?.tags?.join(' ').toLowerCase() || '';
    const caption = m.aiAnalysis?.caption?.toLowerCase() || '';
    const alt = m.alt?.toLowerCase() || '';
    const title = m.title?.toLowerCase() || '';
    const type = (m.type || '').toLowerCase();
    const srcPath = (m.src || '').split(/[?#]/)[0].toLowerCase();
    const extMatch = srcPath.startsWith('data:') ? srcPath.match(/^data:[a-z]+\/([a-z0-9.+-]+)/) : srcPath.match(/\.([a-z0-9]{2,5})$/);
    const ext = extMatch ? extMatch[1] : '';
    const mime = (m.mimeType || '').toLowerCase();
    const dims = m.width && m.height ? `${m.width}x${m.height}` : '';
    const t = m.width && m.height ? tier(m.width, m.height) : '';
    return tags.includes(q) || caption.includes(q) || alt.includes(q) || title.includes(q) || type === q ||
      (ext !== '' && (ext === q || `.${ext}` === q)) || (mime !== '' && mime.includes(q)) ||
      (dims !== '' && dims.includes(q.replace(/\s*[×x*]\s*/g, 'x'))) || (t !== '' && t === q);
  });
}
/** Formato "real" pela URL: extensao do caminho OU parametro fm/format/ext (ex.: Unsplash ?fm=jpg). */
export function intentFormat(m) {
  const src = m.src || '';
  if (src.startsWith('data:')) return (src.match(/^data:[a-z]+\/([a-z0-9.+-]+)/i) || [])[1]?.toLowerCase() || '';
  try {
    const u = new URL(src);
    const ext = (u.pathname.toLowerCase().match(/\.([a-z0-9]{2,5})$/) || [])[1];
    if (ext) return ext === 'jpeg' ? 'jpg' : ext;
    const p = u.searchParams.get('fm') || u.searchParams.get('format') || u.searchParams.get('ext');
    return p ? p.toLowerCase().replace('jpeg', 'jpg') : '';
  } catch {
    return '';
  }
}

/** Conta cartoes renderizados na grade do dock (itemsPerPage padrao = todos). */
export async function countCards(frame) {
  return frame.evaluate(() => {
    const grid = document.querySelector('div[style*="grid-template-columns"]');
    const empty = /Nenhuma mídia encontrada com o filtro atual/.test(document.body.innerText);
    return { cards: grid ? grid.children.length : 0, emptyState: empty };
  });
}

/** Abre uma URL de buscador numa aba nova e descreve o que o site mostrou. */
export async function probeEngineUrl(context, url, shotName, waitMs = 9000) {
  const p = await context.newPage();
  const rec = { requested: url };
  try {
    const resp = await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    rec.httpStatus = resp?.status() ?? null;
    await sleep(waitMs);
    rec.finalUrl = p.url();
    rec.title = await p.title().catch(() => '');
    const body = await p.locator('body').innerText().catch(() => '');
    rec.bodyExcerpt = body.replace(/\s+/g, ' ').slice(0, 400);
    rec.errorSignals = (body.match(/invalid url|url inv[aá]lid|could not (read|download)|n[aã]o foi poss[ií]vel|unusual traffic|tr[aá]fego incomum|captcha|are you a robot|you're not a robot|not a robot|robot|verify you are human|access denied|something went wrong|algo deu errado|error|erro|no results|nenhum resultado|0 results/gi) || []).slice(0, 8);
    rec.shot = `shots/${shotName}.png`;
    await p.screenshot({ path: `${OUT}/${rec.shot}` }).catch(() => {});
  } catch (e) {
    rec.exception = String(e?.message || e).slice(0, 300);
  } finally {
    await p.close().catch(() => {});
  }
  return rec;
}
