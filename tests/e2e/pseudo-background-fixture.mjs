/**
 * Fundos em pseudo-elementos e com varias camadas (openspec/changes/capture-pseudo-elements).
 *
 * Pagina ficticia servida por interceptacao do Playwright, extensao real carregada:
 *  1. foto em ::before (como as manchetes do g1) aparece no dock
 *  2. fundo "linear-gradient(...), url(...)" aparece no dock
 *  3. icone data: em ::after nao aparece
 *
 * Uso: npm run build:extension && node tests/e2e/pseudo-background-fixture.mjs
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

const SITE = 'https://pseudo-fixture.test';
// PNG 1x1 real (o navegador so precisa de uma imagem valida; o tamanho vem do elemento)
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const DATA_ICON = `data:image/png;base64,${PNG.toString('base64')}`;

const PAGE = `<!doctype html><html lang="pt"><head><title>Fixture Fundos</title><style>
  .manchete { position: relative; width: 320px; height: 180px; }
  .manchete::before { content: ""; position: absolute; inset: 0; background-image: url("${SITE}/filters:max_age(3600)/manchete.jpg"); background-size: cover; }
  .capa { display: block; width: 300px; height: 200px; background-image: linear-gradient(rgba(0,0,0,.4), rgba(0,0,0,.4)), url(${SITE}/capa.png); }
  .icone { position: relative; width: 120px; height: 60px; }
  .icone::after { content: ""; position: absolute; width: 40px; height: 40px; background-image: url("${DATA_ICON}"); }
</style></head><body>
  <div class="manchete" id="m"></div>
  <a class="capa" id="c" href="#">capa</a>
  <div class="icone" id="i"></div>
</body></html>`;

async function main() {
  const { chromium } = loadPlaywright();
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'nx-pseudo-')), {
    executablePath: resolveChromium(),
    headless: true,
    viewport: { width: 1440, height: 900 },
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });
  await ctx.route(`${SITE}/`, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: PAGE }));
  // Predicado em vez de glob: a URL da manchete tem parenteses
  await ctx.route((url) => url.hostname === 'pseudo-fixture.test' && /\/(manchete\.jpg|capa\.png)$/.test(url.pathname), (r) =>
    r.fulfill({ status: 200, headers: { 'content-type': 'image/png', 'access-control-allow-origin': '*' }, body: PNG })
  );

  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const page = await ctx.newPage();
  await page.goto(`${SITE}/`, { waitUntil: 'load' });
  await page.waitForTimeout(2000);
  const tabId = await sw.evaluate(async () => (await chrome.tabs.query({})).find((t) => t.url?.startsWith('https://pseudo-fixture.test'))?.id);
  await sw.evaluate(async (id) => chrome.tabs.sendMessage(id, { action: 'openDock' }, { frameId: 0 }), tabId);
  const handle = await page.waitForSelector('#nexus-dock-iframe', { state: 'attached', timeout: 15000 });
  const frame = await handle.contentFrame();
  await page.waitForTimeout(4000);
  const dockSrcs = await frame.evaluate(() => Array.from(document.querySelectorAll('img')).map((i) => i.getAttribute('src') || ''));
  await page.screenshot({ path: path.join(outDir, 'pseudo-background-fixture.png') });

  const checks = [
    ['1 foto em ::before com parenteses na URL listada inteira no dock', dockSrcs.some((s) => s.includes('pseudo-fixture.test/filters:max_age(3600)/manchete.jpg'))],
    ['2 fundo com gradiente + url listado no dock', dockSrcs.some((s) => s.includes('pseudo-fixture.test/capa.png'))],
    ['3 icone data: em ::after ignorado', !dockSrcs.some((s) => s === DATA_ICON)],
  ];
  const passed = checks.filter(([, ok]) => ok).length;
  checks.forEach(([name, ok]) => console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${name}`));
  const details = { dockSrcs: dockSrcs.map((s) => s.slice(0, 120)) };
  console.log(JSON.stringify(details, null, 1));
  fs.writeFileSync(path.join(outDir, 'pseudo-background-fixture.json'), JSON.stringify({ runAt: new Date().toISOString(), checks, details }, null, 2));
  console.log(`RESULTADO: ${passed} passaram, ${checks.length - passed} falharam`);
  await ctx.close();
  process.exit(passed === checks.length ? 0 : 1);
}

main().catch((err) => {
  console.error('[pseudo-background-fixture] erro fatal:', err);
  process.exit(2);
});
