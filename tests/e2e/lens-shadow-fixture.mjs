/**
 * Shadow DOM do Nexus Lens com a extensao real (openspec/changes/ui-tokens-and-honesty).
 *  1. sem a flag nexus_e2e, a pagina ve o host do Lens mas shadowRoot === null (modo closed)
 *  2. com a flag, o shadow e aberto e contem a UI do Lens (gancho so para testes)
 *
 * Uso: node tests/e2e/lens-shadow-fixture.mjs
 */
import { createRequire } from 'module';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const extensionPath = path.join(root, 'extension');
const outDir = path.join(root, 'audit', 'evidence', 'e2e');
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

const SITE = 'https://lens-fixture.test';
// PNG 1x1 real
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

async function probeLens(ctx, sw) {
  const page = await ctx.newPage();
  await page.goto(`${SITE}/`, { waitUntil: 'load' });
  await page.waitForTimeout(1500);
  const tabId = await sw.evaluate(async () => (await chrome.tabs.query({})).find((t) => t.url?.startsWith('https://lens-fixture.test'))?.id);
  await sw.evaluate(async ({ id, src }) => chrome.tabs.sendMessage(id, { action: 'ACTIVATE_NEXUS_LENS', mediaUrl: src }, { frameId: 0 }), { id: tabId, src: `${SITE}/img.png` });
  await page.waitForSelector('#nexus-lens-host', { state: 'attached', timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(800);
  const state = await page.evaluate(() => {
    const host = document.getElementById('nexus-lens-host');
    return {
      hostExists: Boolean(host),
      shadowRootVisibleToPage: host ? host.shadowRoot !== null : null,
      shadowChildren: host?.shadowRoot ? host.shadowRoot.childElementCount : 0,
    };
  });
  await page.close();
  return state;
}

async function main() {
  const { chromium } = loadPlaywright();
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'nx-lens-')), {
    executablePath: resolveChromium(),
    headless: true,
    viewport: { width: 1280, height: 900 },
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });
  const HTML = `<!doctype html><html><head><title>Fixture Lens</title></head><body><img src="${SITE}/img.png" width="200" height="200"></body></html>`;
  await ctx.route(`${SITE}/`, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: HTML }));
  await ctx.route(`${SITE}/img.png`, (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));

  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 20000 });

  await sw.evaluate(() => chrome.storage.local.remove('nexus_e2e'));
  const closed = await probeLens(ctx, sw);
  await sw.evaluate(() => chrome.storage.local.set({ nexus_e2e: true }));
  const open = await probeLens(ctx, sw);

  const checks = [
    ['1a host do Lens criado sem a flag', closed.hostExists === true],
    ['1b shadowRoot inacessivel a pagina (closed)', closed.shadowRootVisibleToPage === false],
    ['2a com nexus_e2e o shadow fica aberto', open.shadowRootVisibleToPage === true],
    ['2b shadow aberto contem a UI do Lens', open.shadowChildren > 0],
  ];
  const passed = checks.filter(([, ok]) => ok).length;
  checks.forEach(([name, ok]) => console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${name}`));
  const details = { closed, open };
  console.log(JSON.stringify(details, null, 1));
  fs.writeFileSync(path.join(outDir, 'lens-shadow-fixture.json'), JSON.stringify({ runAt: new Date().toISOString(), checks, details }, null, 2));
  console.log(`RESULTADO: ${passed} passaram, ${checks.length - passed} falharam`);
  await ctx.close();
  process.exit(passed === checks.length ? 0 : 1);
}

main().catch((err) => {
  console.error('[lens-shadow-fixture] erro fatal:', err);
  process.exit(2);
});
