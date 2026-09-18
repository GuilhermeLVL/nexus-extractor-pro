/**
 * Fase 1 do redesenho de UX com a extensao real (openspec/changes/ux-phase1-honest-main-path).
 *
 * Pagina ficticia servida por interceptacao do Playwright:
 *  1. nenhum botao do Nexus sobre as imagens antes de passar o mouse; nenhum elemento do site com position alterado
 *  2. botao aparece ao passar o mouse e some ao sair
 *  3. ZIP com 1 imagem que falha: progresso, aviso "2 baixada(s), 1 falharam" com a lista, ZIP sem .txt
 *  4. popup numa pagina interna: mostra o motivo e nao fecha
 *  5. injecao sob demanda numa aba ja ativa nao duplica o dock
 *
 * Uso: npm run build:extension && npm run dev (outro terminal) && node tests/e2e/ux-phase1-fixture.mjs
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
  const t = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => {
    let c = 0xffffffff;
    for (const x of buf) c = t[(c ^ x) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const l = Buffer.alloc(4);
    l.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([l, td, c]);
  };
  const ih = Buffer.alloc(13);
  ih.writeUInt32BE(w, 0);
  ih.writeUInt32BE(h, 4);
  ih[8] = 8;
  ih[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set([r, g, b], y * (w * 3 + 1) + 1 + x * 3);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const SITE = 'https://ux-fase1.test';

async function main() {
  const health = await fetch('http://127.0.0.1:3008/api/health').then((r) => r.ok).catch(() => false);
  if (!health) throw new Error('servidor Nexus fora do ar em 127.0.0.1:3008 (rode npm run dev)');

  const { chromium } = loadPlaywright();
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'nx-ux1-')), {
    executablePath: resolveChromium(),
    headless: true,
    acceptDownloads: true,
    viewport: { width: 1440, height: 900 },
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });
  const PAGE = `<!doctype html><html lang="pt"><head><meta charset="utf-8"><title>Fixture fase 1</title></head><body style="margin:40px">
    <div class="card" id="card-a" style="display:inline-block;margin:10px"><img id="img-a" src="${SITE}/a.png" width="320" height="240" alt="Foto A"></div>
    <div class="card" id="card-b" style="display:inline-block;margin:10px"><img id="img-b" src="${SITE}/b.png" width="320" height="240" alt="Foto B"></div>
    <div class="card" id="card-c" style="display:inline-block;margin:10px"><img id="img-c" src="${SITE}/c.png" width="320" height="240" alt="Foto C"></div>
    <p style="margin-top:400px">Rodapé</p></body></html>`;
  let failC = false;
  await ctx.route(`${SITE}/`, (r) => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: PAGE }));
  await ctx.route((u) => u.hostname === 'ux-fase1.test' && /\/[abc]\.png$/.test(u.pathname), (r) => {
    const name = new URL(r.request().url()).pathname;
    if (name === '/c.png' && failC) return r.fulfill({ status: 404, body: 'nao encontrado' });
    const color = name === '/a.png' ? [200, 60, 60] : name === '/b.png' ? [60, 160, 60] : [60, 60, 200];
    return r.fulfill({ status: 200, headers: { 'content-type': 'image/png', 'access-control-allow-origin': '*' }, body: png(320, 240, color) });
  });

  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const extId = new URL(sw.url()).host;
  const details = {};

  const page = await ctx.newPage();
  await page.goto(`${SITE}/`, { waitUntil: 'load' });
  await page.waitForTimeout(2500);

  // 1. pagina limpa
  const visibleBadges = () =>
    page.evaluate(() => Array.from(document.querySelectorAll('.nexus-inline-badge-container')).filter((el) => getComputedStyle(el).display !== 'none').length);
  details.badgesBeforeHover = await visibleBadges();
  details.cardPositions = await page.evaluate(() => Array.from(document.querySelectorAll('.card')).map((c) => c.style.position || ''));

  // 2. hover
  await page.hover('#img-a');
  await page.waitForTimeout(400);
  details.badgesOnHover = await visibleBadges();
  details.triggerLabel = await page.evaluate(() => document.querySelector('.nexus-inline-trigger-btn')?.getAttribute('aria-label') || '');
  await page.screenshot({ path: path.join(outDir, 'ux-fase1-hover.png') });
  await page.mouse.move(1300, 850);
  await page.waitForTimeout(900);
  details.badgesAfterLeave = await visibleBadges();
  details.cardPositionsAfter = await page.evaluate(() => Array.from(document.querySelectorAll('.card')).map((c) => c.style.position || ''));

  // 3. ZIP com falha
  const tabId = await sw.evaluate(async () => (await chrome.tabs.query({})).find((t) => t.url?.startsWith('https://ux-fase1.test'))?.id);
  await sw.evaluate(async (id) => chrome.tabs.sendMessage(id, { action: 'openDock' }, { frameId: 0 }), tabId);
  const frame = await (await page.waitForSelector('#nexus-dock-iframe', { state: 'attached', timeout: 15000 })).contentFrame();
  await page.waitForTimeout(4000);
  failC = true;
  const downloadPromise = page.waitForEvent('download', { timeout: 60000 }).catch(() => null);
  await frame.getByRole('button', { name: /Baixar todas|Baixar selecionadas/ }).last().click();
  const download = await downloadPromise;
  await frame.getByTestId('dock-notice').waitFor({ timeout: 30000 }).catch(() => {});
  details.noticeTone = await frame.getByTestId('dock-notice').getAttribute('data-tone').catch(() => null);
  details.noticeText = ((await frame.getByTestId('dock-notice').textContent().catch(() => '')) || '').replace(/\s+/g, ' ');
  await frame.locator('[data-testid="dock-notice"] summary').click().catch(() => {});
  details.noticeDetails = await frame.getByTestId('dock-notice-details').locator('li').allTextContents().catch(() => []);
  await page.screenshot({ path: path.join(outDir, 'ux-fase1-zip-aviso.png') });
  let zipNames = [];
  if (download) {
    const zipPath = path.join(outDir, 'ux-fase1.zip');
    await download.saveAs(zipPath);
    const JSZip = require(path.join(root, 'node_modules', 'jszip'));
    const zip = await JSZip.loadAsync(fs.readFileSync(zipPath));
    zipNames = Object.keys(zip.files).filter((n) => !zip.files[n].dir);
  }
  details.zipNames = zipNames;

  // 4. popup numa pagina interna (a propria aba do popup e chrome-extension://)
  const popup = await ctx.newPage();
  await popup.goto(`chrome-extension://${extId}/popup.html`);
  await popup.waitForTimeout(800);
  await popup.click('#btnOpenDock').catch((e) => (details.popupClickError = e.message));
  await popup.waitForTimeout(800);
  details.popupClosed = popup.isClosed();
  details.popupMessage = popup.isClosed() ? '' : ((await popup.locator('#liveMediaCounts').textContent().catch(() => '')) || '');

  // 5. injecao sob demanda numa aba com o script ativo: nao duplica
  const injection = await popup.evaluate((id) => new Promise((resolve) => chrome.runtime.sendMessage({ action: 'ENSURE_CONTENT_SCRIPT', tabId: id }, resolve)), tabId).catch((e) => ({ error: e.message }));
  details.injection = injection;
  await page.waitForTimeout(800);
  await sw.evaluate(async (id) => chrome.tabs.sendMessage(id, { action: 'openDock' }, { frameId: 0 }), tabId).catch(() => {});
  await page.waitForTimeout(800);
  details.dockContainers = await page.evaluate(() => document.querySelectorAll('#nexus-extractor-container').length);

  const checks = [
    ['1 nenhum botao sobre as imagens antes do hover', details.badgesBeforeHover === 0],
    ['1b nenhum elemento do site com position alterado', details.cardPositions.every((p) => p === '') && details.cardPositionsAfter.every((p) => p === '')],
    ['2 botao aparece ao passar o mouse, com nome acessivel', details.badgesOnHover === 1 && /Nexus/.test(details.triggerLabel)],
    ['2b botao some ao tirar o mouse', details.badgesAfterLeave === 0],
    ['3 aviso de erro com "2 baixada(s), 1 falharam"', details.noticeTone === 'error' && /2 baixada\(s\), 1 falharam/.test(details.noticeText)],
    ['3b lista cita a imagem que falhou', details.noticeDetails.some((d) => /Foto C/.test(d))],
    ['3c ZIP com as 2 imagens e sem .txt', zipNames.filter((n) => /^imagens\//.test(n)).length === 2 && !zipNames.some((n) => n.endsWith('.txt'))],
    ['4 popup em pagina interna mostra o motivo e nao fecha', !details.popupClosed && /páginas internas/.test(details.popupMessage)],
    ['5 injecao sob demanda responde e nao duplica o dock', details.injection?.success === true && details.dockContainers === 1],
  ];
  const passed = checks.filter(([, ok]) => ok).length;
  checks.forEach(([name, ok]) => console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${name}`));
  console.log(JSON.stringify(details, null, 1));
  fs.writeFileSync(path.join(outDir, 'ux-fase1-fixture.json'), JSON.stringify({ runAt: new Date().toISOString(), checks, details }, null, 2));
  console.log(`RESULTADO: ${passed} passaram, ${checks.length - passed} falharam`);
  await ctx.close();
  process.exit(passed === checks.length ? 0 : 1);
}

main().catch((err) => {
  console.error('[ux-phase1-fixture] erro fatal:', err);
  process.exit(2);
});
