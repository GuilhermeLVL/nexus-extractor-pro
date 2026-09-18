/**
 * Fluxos de interface com a extensao real (validacao final das changes A, B e C).
 *
 * Pagina ficticia servida por interceptacao do Playwright; servidor Nexus local em 127.0.0.1:3008.
 *  1. Sniper: Adicionar tem handler (botao vira Adicionado)            -> capture-frames-and-extension-ux 2.2
 *  2. Inspector: transparencia verificada nos pixels              -> creator-and-dev-tools 2.6
 *  3. Painel lateral: rastrear proveniencia mostra o dossie v2    -> dossier-v2-completion 2.3
 *  4. Painel lateral: privacidade local bloqueia com motivo       -> dossier-v2-completion 2.3
 *  5. Lens: lista de limitacoes {field, reason} exibida           -> dossier-v2-completion 2.4
 *
 * Uso: npm run dev (outro terminal) && node tests/e2e/ui-flows-fixture.mjs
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
/** PNG RGBA real: metade esquerda opaca, metade direita totalmente transparente. */
function pngWithAlpha(w, h) {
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
  ihdr[9] = 6;
  const row = w * 4 + 1;
  const raw = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) raw.set(x < w / 2 ? [40, 120, 220, 255] : [0, 0, 0, 0], y * row + 1 + x * 4);
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const SITE = 'https://ui-flows-fixture.test';

async function main() {
  const health = await fetch('http://127.0.0.1:3008/api/health').then((r) => r.ok).catch(() => false);
  if (!health) throw new Error('servidor Nexus fora do ar em 127.0.0.1:3008 (rode npm run dev)');

  const { chromium } = loadPlaywright();
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'nx-uiflows-')), {
    executablePath: resolveChromium(),
    headless: true,
    viewport: { width: 1440, height: 900 },
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });
  const HTML = `<!doctype html><html><head><title>Fixture Fluxos de Interface</title></head><body style="margin:40px">
  <article><h1>Relatorio ficticio de teste</h1><p>Pagina de teste com uma imagem PNG com transparencia real para validar o Sniper, o Inspector, a proveniencia e o Lens.</p>
  <img id="alpha-img" width="400" height="300" alt="logo com transparencia" src="${SITE}/logo-alpha.png"></article>
  </body></html>`;
  await ctx.route(`${SITE}/`, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: HTML }));
  await ctx.route(`${SITE}/logo-alpha.png`, (r) => r.fulfill({ status: 200, headers: { 'content-type': 'image/png', 'access-control-allow-origin': '*' }, body: pngWithAlpha(400, 300) }));

  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  await sw.evaluate(() => chrome.storage.local.set({ nexus_e2e: true }));

  const page = await ctx.newPage();
  await page.goto(`${SITE}/`, { waitUntil: 'load' });
  await page.waitForTimeout(2000);
  const tabId = await sw.evaluate(async () => (await chrome.tabs.query({})).find((t) => t.url?.startsWith('https://ui-flows-fixture.test'))?.id);
  const send = (msg) => sw.evaluate(async ({ id, m }) => chrome.tabs.sendMessage(id, m, { frameId: 0 }), { id: tabId, m: msg });

  await send({ action: 'openDock' });
  const handle = await page.waitForSelector('#nexus-dock-iframe', { state: 'attached', timeout: 15000 });
  const frame = await handle.contentFrame();
  await page.waitForTimeout(4000);
  const details = {};

  // 1. Sniper
  await send({ action: 'toggleSniper' });
  await page.mouse.move(10, 10);
  await page.hover('#alpha-img');
  await page.waitForSelector('#nexus-sniper-card', { state: 'visible', timeout: 5000 }).catch(() => {});
  await page.click('#nexus-sniper-capture-btn').catch((e) => (details.sniperClickError = e.message));
  details.sniperButtonText = await page.evaluate(() => document.getElementById('nexus-sniper-capture-btn')?.innerText || '');
  await send({ action: 'toggleSniper' });

  // 2. Inspector: transparencia
  const inspectorBtn = frame.getByRole('button', { name: 'Detalhes da mídia', exact: true }).first();
  await inspectorBtn.click({ force: true }).catch((e) => (details.inspectorClickError = e.message));
  const alphaInfo = frame.getByTestId('alpha-info');
  await alphaInfo.waitFor({ timeout: 10000 }).catch(() => {});
  await frame.waitForFunction(() => !/Verificando/.test(document.querySelector('[data-testid="alpha-info"]')?.textContent || 'Verificando'), null, { timeout: 15000 }).catch(() => {});
  details.alphaInfo = (await alphaInfo.textContent().catch(() => '')) || '';
  await page.screenshot({ path: path.join(outDir, 'ui-flows-inspector.png') });
  await frame.locator('body').press('Escape');
  await page.waitForTimeout(800);

  // 3. Painel lateral: proveniencia
  await frame.getByRole('button', { name: 'Investigar', exact: true }).click();
  await frame.getByRole('button', { name: 'Capturar página' }).click();
  await page.waitForTimeout(3000);
  await frame.getByRole('tab', { name: 'Dossiê', exact: true }).click();
  const panel = frame.getByTestId('panel-provenance');
  await panel.waitFor({ timeout: 8000 });
  const options = await panel.locator('select option').allTextContents().catch(() => []);
  details.provenanceTargets = options;
  const imageOption = options.findIndex((o) => /^Imagem/.test(o));
  if (imageOption > 0) await panel.locator('select').selectOption({ index: imageOption });
  await panel.getByRole('button', { name: 'Descobrir origem', exact: true }).click();
  await frame.waitForFunction(() => {
    const p = document.querySelector('[data-testid="panel-provenance"]');
    return Boolean(p?.querySelector('[data-testid="dossier-v2-view"]') || p?.querySelector('[role="alert"]'));
  }, null, { timeout: 60000 }).catch(() => {});
  details.provenanceError = (await panel.locator('[role="alert"]').textContent().catch(() => '')) || '';
  details.provenanceView = await panel.getByTestId('dossier-v2-view').count();
  details.provenanceOriginConfidence = (await panel.getByTestId('v2-origin-confidence').textContent().catch(() => '')) || '';
  // Sem nenhuma aparicao real (fixture sintetica): as duas secoes de origem viram uma linha compacta
  // em vez do selo de confianca (openspec: distill do modal de investigacao).
  details.noOriginSignal = await panel.getByTestId('v2-no-origin-signal').count();
  details.provenanceText = ((await panel.textContent().catch(() => '')) || '').slice(0, 600);
  // Provedores gratuitos: busca manual no navegador e campo de paginas informadas pelo usuario
  details.userUrlsField = await panel.getByTestId('provenance-user-urls').count();
  // Busca manual agora vive so em WebSearchActions (v2-manual-search foi removido de DossierV2View por
  // ser redundante: WebSearchActions ja aparece acima, no mesmo painel).
  details.manualSearchLinks = await panel.getByTestId('web-search-actions').locator('a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href') || '')).catch(() => []);
  await page.screenshot({ path: path.join(outDir, 'ui-flows-provenance.png') });

  // 4. Privacidade local bloqueia o rastreamento
  await frame.getByRole('tab', { name: 'Configurações', exact: true }).click();
  const privacy = frame.locator('input[type="checkbox"]').first();
  await privacy.check();
  await frame.getByRole('tab', { name: 'Dossiê', exact: true }).click();
  details.localOnlyNotice = await frame.getByTestId('provenance-local-only').count();
  details.trackDisabledLocalOnly = await frame.getByTestId('panel-provenance').getByRole('button', { name: 'Descobrir origem', exact: true }).isDisabled().catch(() => null);
  await frame.getByRole('tab', { name: 'Configurações', exact: true }).click();
  await privacy.uncheck();

  // 5. Lens: limitacoes
  await send({ action: 'ACTIVATE_NEXUS_LENS', mediaUrl: `${SITE}/logo-alpha.png` });
  const dossierBtn = page.locator('#nexus-lens-host .nexus-btn-primary');
  await dossierBtn.first().waitFor({ timeout: 10000 }).catch(() => {});
  await dossierBtn.first().click().catch((e) => (details.lensClickError = e.message));
  const body = page.locator('#nexus-lens-host #nexus-dossier-body');
  await page.waitForFunction(() => {
    const host = document.getElementById('nexus-lens-host');
    const text = host?.shadowRoot?.querySelector('#nexus-dossier-body')?.textContent || '';
    return /Informações não disponíveis|Falha|erro/i.test(text);
  }, null, { timeout: 90000 }).catch(() => {});
  details.lensBody = ((await body.textContent().catch(() => '')) || '').replace(/\s+/g, ' ').slice(0, 800);
  await page.screenshot({ path: path.join(outDir, 'ui-flows-lens.png') });

  const checks = [
    ['1 Sniper: Adicionar responde (Adicionado)', details.sniperButtonText === 'Adicionado'],
    ['2 Inspector: pixels transparentes detectados', /Tem pixels transparentes/.test(details.alphaInfo)],
    ['3 Painel lateral: dossie v2 de proveniencia exibido', details.provenanceView === 1 && (details.provenanceOriginConfidence.length > 0 || details.noOriginSignal === 1)],
    ['3b Painel lateral: campo de paginas encontradas pelo usuario', details.userUrlsField === 1],
    ['3c Dossie: busca manual no TinEye e Google Lens no navegador', details.manualSearchLinks.some((h) => /tineye\.com\/search/.test(h)) && details.manualSearchLinks.some((h) => /lens\.google\.com/.test(h))],
    ['4 Privacidade local: aviso e botao desabilitado', details.localOnlyNotice === 1 && details.trackDisabledLocalOnly === true],
    ['5 Lens: lista de limitacoes exibida', /Informações não disponíveis/.test(details.lensBody)],
  ];
  const passed = checks.filter(([, ok]) => ok).length;
  checks.forEach(([name, ok]) => console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${name}`));
  console.log(JSON.stringify(details, null, 1));
  fs.writeFileSync(path.join(outDir, 'ui-flows-fixture.json'), JSON.stringify({ runAt: new Date().toISOString(), checks, details }, null, 2));
  console.log(`RESULTADO: ${passed} passaram, ${checks.length - passed} falharam`);
  await ctx.close();
  process.exit(passed === checks.length ? 0 : 1);
}

main().catch((err) => {
  console.error('[ui-flows-fixture] erro fatal:', err);
  process.exit(2);
});
