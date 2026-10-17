/**
 * Importacao assistida de resultados com a extensao real (openspec/changes/assisted-result-import).
 *
 * Buscadores simulados por interceptacao do Playwright (nenhuma consulta real ao TinEye/Lens/Yandex/Bing):
 *  1. painel: "Buscar na web" abre as 4 abas
 *  2. botao "Importar para o Nexus" aparece so na pagina de RESULTADOS (nao na pagina comum)
 *  3. clique no TinEye simulado importa so os links externos (sem tineye.com nem login)
 *  4. pagina de resultados sem links externos avisa e nao importa
 *  5. painel mostra o resumo e o dossie marca a aparicao "Encontrada no TinEye pelo usuario"
 *
 * Uso: npm run build:extension && npm run dev (outro terminal) && node tests/e2e/result-import-fixture.mjs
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
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set([r, g, b], y * (w * 3 + 1) + 1 + x * 3);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const SITE = 'https://import-fixture.test';
const TINEYE_RESULTS = `<!doctype html><html><head><title>TinEye resultados (simulado)</title></head><body>
  <h1>Resultados</h1>
  <a href="https://tineye.com/search/abc?page=2">Proxima pagina</a>
  <a href="https://accounts.google.com/login">Entrar</a>
  <div class="match"><a href="https://noticia.exemplo.test/materia">noticia.exemplo.test</a></div>
  <div class="match"><a href="https://blog.exemplo.test/post#comentarios">blog.exemplo.test</a></div>
  <a href="https://blog.exemplo.test/post">blog (duplicado)</a>
  <a href="https://oculto.exemplo.test/nao-visivel" style="display:none">oculto</a>
</body></html>`;
const EMPTY_RESULTS = `<!doctype html><html><head><title>Sem resultados (simulado)</title></head><body><a href="https://yandex.com/images/">Voltar</a></body></html>`;

async function main() {
  const health = await fetch('http://127.0.0.1:3008/api/health').then((r) => r.ok).catch(() => false);
  if (!health) throw new Error('servidor Nexus fora do ar em 127.0.0.1:3008 (rode npm run dev)');

  const { chromium } = loadPlaywright();
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'nx-import-')), {
    executablePath: resolveChromium(),
    headless: true,
    viewport: { width: 1440, height: 900 },
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });
  const PAGE = `<!doctype html><html><head><title>Fixture Importacao</title></head><body style="margin:40px">
    <article><h1>Materia de teste</h1><p>Pagina ficticia com uma foto para a busca assistida.</p>
    <img id="foto" width="400" height="300" alt="foto de teste" src="${SITE}/foto.png"></article></body></html>`;
  await ctx.route(`${SITE}/`, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: PAGE }));
  await ctx.route(`${SITE}/foto.png`, (r) => r.fulfill({ status: 200, headers: { 'content-type': 'image/png', 'access-control-allow-origin': '*' }, body: png(400, 300, [40, 120, 200]) }));
  // Buscadores simulados: nada sai para os sites reais
  await ctx.route((u) => u.hostname === 'tineye.com', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: TINEYE_RESULTS }));
  await ctx.route((u) => /(^|\.)yandex\.com$/.test(u.hostname), (r) => r.fulfill({ status: 200, contentType: 'text/html', body: EMPTY_RESULTS }));
  await ctx.route((u) => u.hostname === 'lens.google.com' || /(^|\.)bing\.com$/.test(u.hostname), (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>simulado</body></html>' }));

  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 20000 });

  const page = await ctx.newPage();
  await page.goto(`${SITE}/`, { waitUntil: 'load' });
  await page.waitForTimeout(2000);
  const details = {};
  details.buttonOnNormalPage = await page.locator('#nexus-import-results-btn').count();

  const tabId = await sw.evaluate(async () => (await chrome.tabs.query({})).find((t) => t.url?.startsWith('https://import-fixture.test'))?.id);
  await sw.evaluate(async (id) => chrome.tabs.sendMessage(id, { action: 'openDock' }, { frameId: 0 }), tabId);
  const handle = await page.waitForSelector('#nexus-dock-iframe', { state: 'attached', timeout: 15000 });
  const frame = await handle.contentFrame();
  await page.waitForTimeout(3500);

  await frame.getByRole('button', { name: 'Investigar', exact: true }).click();
  await frame.getByRole('button', { name: 'Capturar página' }).click();
  await page.waitForTimeout(3000);
  await frame.getByRole('tab', { name: 'Dossiê', exact: true }).click();
  const panel = frame.getByTestId('panel-provenance');
  await panel.waitFor({ timeout: 8000 });
  const options = await panel.locator('select option').allTextContents();
  const imageOption = options.findIndex((o) => /^Imagem/.test(o));
  if (imageOption > 0) await panel.locator('select').selectOption({ index: imageOption });

  // 1. abre as 4 abas. Abas criadas pelo service worker escapam do ctx.route do Playwright e iriam aos
  // buscadores reais: chrome.tabs.create e substituido por um registro, e as paginas de resultado
  // simuladas sao abertas pelo proprio Playwright (onde a interceptacao vale).
  await sw.evaluate(() => {
    self.__nexusCreatedTabs = [];
    chrome.tabs.create = async (opts) => {
      self.__nexusCreatedTabs.push(opts.url);
      return { id: -1, url: opts.url };
    };
  });
  // O botao se chama "Buscar em todos (N)" desde c0b8a4f (antes "Buscar na web")
  await panel.getByRole('button', { name: /^Buscar em todos/ }).click();
  await page.waitForTimeout(1500);
  details.openedTabs = await sw.evaluate(() => self.__nexusCreatedTabs);
  const opened = [];
  for (const url of details.openedTabs) {
    if (!/tineye\.com|yandex\.com/.test(url)) continue;
    const p = await ctx.newPage();
    await p.goto(url, { waitUntil: 'load' });
    opened.push(p);
  }

  // 2-3. TinEye simulado: botao e importacao
  const tineye = opened.find((p) => p.url().startsWith('https://tineye.com/search'));
  let importedFromTineye = null;
  if (tineye) {
    await tineye.waitForSelector('#nexus-import-results-btn', { timeout: 10000 }).catch(() => {});
    details.buttonOnTineye = await tineye.locator('#nexus-import-results-btn').count();
    await tineye.click('#nexus-import-results-btn').catch((e) => (details.tineyeClickError = e.message));
    await tineye.waitForTimeout(800);
    importedFromTineye = await sw.evaluate(async () => (await chrome.storage.local.get('nexus_imported_results')).nexus_imported_results?.[0] || null);
    details.tineyeButtonText = await tineye.locator('#nexus-import-results-btn').textContent().catch(() => '');
    await tineye.screenshot({ path: path.join(outDir, 'result-import-tineye.png') });
  }
  details.importedFromTineye = importedFromTineye;

  // 4. Yandex simulado sem links externos
  const yandex = opened.find((p) => /yandex\.com\/images\/search/.test(p.url()));
  if (yandex) {
    await yandex.waitForSelector('#nexus-import-results-btn', { timeout: 10000 }).catch(() => {});
    await yandex.click('#nexus-import-results-btn').catch((e) => (details.yandexClickError = e.message));
    // O botao espera ate 25 s pelos resultados antes de avisar que nao ha links
    await yandex
      .waitForFunction(() => /Nenhum link de outro site/.test(document.getElementById('nexus-import-results-btn')?.textContent || ''), null, { timeout: 35000 })
      .catch(() => {});
    details.yandexButtonText = await yandex.locator('#nexus-import-results-btn').textContent().catch(() => '');
    details.importsAfterYandex = await sw.evaluate(async () => ((await chrome.storage.local.get('nexus_imported_results')).nexus_imported_results || []).length);
  }

  // 5. painel recebe e o dossie marca a origem
  await page.bringToFront();
  await frame.getByTestId('provenance-import-summary').waitFor({ timeout: 8000 }).catch(() => {});
  details.importSummary = (await frame.getByTestId('provenance-import-summary').textContent().catch(() => '')) || '';
  await panel.getByRole('button', { name: 'Descobrir origem', exact: true }).click();
  await frame
    .waitForFunction(() => document.querySelector('[data-testid="panel-provenance"] [data-testid="dossier-v2-view"]'), null, { timeout: 90000 })
    .catch(() => {});
  details.sources = await panel.locator('[data-testid="v2-appearance-source"]').evaluateAll((els) => els.map((e) => ({ source: e.getAttribute('data-source'), text: e.textContent })));
  await page.screenshot({ path: path.join(outDir, 'result-import-panel.png') });

  const links = importedFromTineye?.links || [];
  const checks = [
    ['1 painel abre as 4 abas de busca', ['lens.google.com', 'tineye.com', 'yandex.com', 'bing.com'].every((h) => details.openedTabs.some((u) => u.includes(h)))],
    ['2 botao ausente em pagina comum', details.buttonOnNormalPage === 0],
    ['2b botao presente na pagina de resultados do TinEye', details.buttonOnTineye === 1],
    ['3 importa so links externos visiveis, sem duplicata', links.length === 2 && links.includes('https://noticia.exemplo.test/materia') && links.includes('https://blog.exemplo.test/post')],
    ['3b registro com buscador tineye', importedFromTineye?.engine === 'tineye'],
    ['4 sem links externos: avisa e nao grava', /Nenhum link de outro site/.test(details.yandexButtonText || '') && details.importsAfterYandex === 1],
    ['5 painel mostra o resumo da importacao', /2 links importados do TinEye/.test(details.importSummary)],
    ['5b dossie marca "Encontrada no TinEye pelo usuario"', details.sources.some((s) => s.source === 'found_via_tineye' && /TinEye pelo usu/.test(s.text || ''))],
  ];
  const passed = checks.filter(([, ok]) => ok).length;
  checks.forEach(([name, ok]) => console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${name}`));
  console.log(JSON.stringify(details, null, 1));
  fs.writeFileSync(path.join(outDir, 'result-import-fixture.json'), JSON.stringify({ runAt: new Date().toISOString(), checks, details }, null, 2));
  console.log(`RESULTADO: ${passed} passaram, ${checks.length - passed} falharam`);
  await ctx.close();
  process.exit(passed === checks.length ? 0 : 1);
}

main().catch((err) => {
  console.error('[result-import-fixture] erro fatal:', err);
  process.exit(2);
});
