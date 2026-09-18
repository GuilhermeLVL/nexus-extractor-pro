/**
 * Captura em iframes e controles da extensao (openspec/changes/capture-frames-and-extension-ux).
 *
 * Paginas ficticias servidas por interceptacao do Playwright (sem rede), extensao real carregada:
 *  1. imagem dentro de iframe de OUTRA origem aparece no dock (crossOriginFrame)
 *  2. um unico container do dock (subframes nao criam interface)
 *  3. Alt+X com foco dentro do dock fecha o dock
 *  4. tamanho minimo do container: 320x400
 *  5. toggle "Dock" desligado impede a abertura por comando
 *  6. contagem rapida do popup usa a varredura do dock (ignora pixel de rastreamento)
 *
 * Uso: npm run build:extension && node tests/e2e/frames-fixture.mjs
 */
import { createRequire } from 'module';
import fs from 'fs';
import os from 'os';
import path from 'path';
import zlib from 'zlib';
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

function png(w, h, [r, g, b]) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => {
    let c = 0xffffffff;
    for (const byte of buf) c = crcTable[(c ^ byte) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) raw.set([r, g, b], y * (w * 3 + 1) + 1 + x * 3);
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const SITE = 'https://frames-fixture.test';
const ADS = 'https://ads.other-origin.test';

const PAGE = `<!doctype html><html lang="pt"><head><title>Fixture Iframes</title></head><body style="font-family:sans-serif">
<h1>Pagina com iframe de outra origem</h1>
<img id="top-img" width="320" height="240" alt="imagem da pagina" src="${SITE}/topo.png">
<img width="1" height="1" src="https://bat.bing.com/action/0?ti=1">
<iframe id="ad" src="${ADS}/banner.html" width="400" height="300" title="anuncio"></iframe>
</body></html>`;

const AD = `<!doctype html><html><body style="margin:0"><img id="ad-img" width="300" height="250" alt="banner do anuncio" src="${ADS}/banner.png"></body></html>`;

async function main() {
  const { chromium } = loadPlaywright();
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'nx-frames-')), {
    executablePath: resolveChromium(),
    headless: true,
    viewport: { width: 1440, height: 900 },
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });
  await ctx.route(`${SITE}/topo.png`, (r) => r.fulfill({ status: 200, headers: { 'content-type': 'image/png' }, body: png(320, 240, [200, 60, 60]) }));
  await ctx.route(`${SITE}/`, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: PAGE }));
  await ctx.route(`${ADS}/banner.html`, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: AD }));
  await ctx.route(`${ADS}/banner.png`, (r) => r.fulfill({ status: 200, headers: { 'content-type': 'image/png', 'access-control-allow-origin': '*' }, body: png(300, 250, [60, 60, 200]) }));
  await ctx.route('https://bat.bing.com/**', (r) => r.fulfill({ status: 204, body: '' }));

  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const page = await ctx.newPage();
  await page.goto(`${SITE}/`, { waitUntil: 'load' });
  await page.waitForTimeout(2500);
  const tabId = await sw.evaluate(async () => (await chrome.tabs.query({})).find((t) => t.url?.startsWith('https://frames-fixture.test'))?.id);
  const send = (msg) => sw.evaluate(async ({ id, m }) => new Promise((resolve) => chrome.tabs.sendMessage(id, m, { frameId: 0 }, (res) => resolve(res || null))), { id: tabId, m: msg });

  // 6. contagem rapida
  const stats = await send({ action: 'GET_QUICK_MEDIA_STATS' });

  // Abre o dock e espera itens do iframe chegarem
  await send({ action: 'openDock' });
  const handle = await page.waitForSelector('#nexus-dock-iframe', { state: 'attached', timeout: 15000 });
  const frame = await handle.contentFrame();
  await page.waitForTimeout(5000);
  const dockImgs = await frame.evaluate(() => Array.from(document.querySelectorAll('img')).map((i) => i.getAttribute('src') || ''));
  const containers = await page.evaluate(() => document.querySelectorAll('#nexus-extractor-container').length);
  const adFrameContainers = await page.frames().find((f) => f.url().startsWith(ADS))?.evaluate(() => document.querySelectorAll('#nexus-extractor-container, #nexus-sniper-card').length).catch(() => -1);
  const minSize = await page.evaluate(() => {
    const el = document.getElementById('nexus-extractor-container');
    const cs = el ? getComputedStyle(el) : null;
    return cs ? { minWidth: cs.minWidth, minHeight: cs.minHeight } : null;
  });
  await page.screenshot({ path: path.join(outDir, 'frames-fixture-dock.png') });

  // 3. Alt+X com foco no dock
  await frame.locator('body').click({ position: { x: 20, y: 200 } }).catch(() => {});
  await frame.locator('body').press('Alt+x');
  await page.waitForTimeout(1200);
  const containersAfterAltX = await page.evaluate(() => document.querySelectorAll('#nexus-extractor-container').length);

  // 5. toggle Dock desligado
  await sw.evaluate(async () => chrome.storage.local.set({ nexus_mode_dock: false }));
  await page.waitForTimeout(500);
  await send({ action: 'openDock' });
  await page.waitForTimeout(1500);
  const containersWithDockOff = await page.evaluate(() => document.querySelectorAll('#nexus-extractor-container').length);
  await sw.evaluate(async () => chrome.storage.local.set({ nexus_mode_dock: true }));

  const checks = [
    ['1 imagem do iframe de outra origem listada no dock', dockImgs.some((s) => s.includes('ads.other-origin.test/banner.png'))],
    ['1b imagem da pagina listada no dock', dockImgs.some((s) => s.includes('frames-fixture.test/topo.png'))],
    ['2 um unico container do dock no frame principal', containers === 1],
    ['2b iframe nao criou dock nem sniper', adFrameContainers === 0],
    ['3 Alt+X com foco no dock fecha o dock', containersAfterAltX === 0],
    ['4 tamanho minimo 320x400', minSize?.minWidth === '320px' && minSize?.minHeight === '400px'],
    ['5 toggle Dock desligado impede abertura', containersWithDockOff === 0],
    ['6 contagem rapida ignora pixel de rastreamento', stats?.success === true && stats.imgs === 1],
  ];
  const passed = checks.filter(([, ok]) => ok).length;
  checks.forEach(([name, ok]) => console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${name}`));
  const details = { stats, dockImgs, containers, adFrameContainers, minSize, containersAfterAltX, containersWithDockOff };
  console.log(JSON.stringify(details, null, 1));
  fs.writeFileSync(path.join(outDir, 'frames-fixture.json'), JSON.stringify({ runAt: new Date().toISOString(), checks, details }, null, 2));
  console.log(`RESULTADO: ${passed} passaram, ${checks.length - passed} falharam`);
  await ctx.close();
  process.exit(passed === checks.length ? 0 : 1);
}

main().catch((err) => {
  console.error('[frames-fixture] erro fatal:', err);
  process.exit(2);
});
