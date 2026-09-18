/**
 * Busca semantica no dock (openspec/changes/ai-vision-and-semantic-search), com a extensao real.
 * Verifica que a IA semantica reordena por conceito (nao substring) e que a busca de texto simples
 * continua sendo o padrao. Usa alt text distinto para controlar o que cada item "significa" para o
 * embedding, sem nenhuma palavra da consulta aparecer literalmente no item esperado.
 *
 * Uso: npm run build:extension && npm run dev (outro terminal) && node tests/e2e/semantic-search-fixture.mjs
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
    try { return require(c); } catch {}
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
function png(w, h, color) {
  const t = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf) => { let c = 0xffffffff; for (const x of buf) c = t[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; for (let x = 0; x < w; x++) raw.set(color, y * (w * 3 + 1) + 1 + x * 3); }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const SITE = 'https://semantic-search.test';

async function launchWithRetry(chromium, attempts = 4) {
  let lastErr;
  for (let i = 1; i <= attempts; i++) {
    const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'nx-semsearch-')), {
      executablePath: resolveChromium(),
      headless: true,
      viewport: { width: 1280, height: 800 },
      args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`, '--no-sandbox'],
    });
    try {
      let [sw] = ctx.serviceWorkers();
      if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 30000 });
      return { ctx, sw };
    } catch (err) {
      lastErr = err;
      console.log(`[semantic-search-fixture] tentativa ${i}/${attempts} falhou ao registrar o service worker, tentando de novo...`);
      await ctx.close().catch(() => {});
      await new Promise((r) => setTimeout(r, 15000));
    }
  }
  throw lastErr;
}

async function main() {
  const health = await fetch('http://127.0.0.1:3008/api/health').then((r) => r.ok).catch(() => false);
  if (!health) throw new Error('servidor Nexus fora do ar em 127.0.0.1:3008 (rode npm run dev)');

  const { chromium } = loadPlaywright();
  const { ctx, sw } = await launchWithRetry(chromium);
  const details = {};
  try {
    // Alt text em ingles: Xenova/all-MiniLM-L6-v2 e um modelo de embeddings majoritariamente
    // treinado em ingles — usar ingles aqui isola o teste da qualidade multilingue do modelo,
    // que nao e o que este teste quer medir. Nenhuma palavra da consulta aparece no alt do item.
    const GATO = png(220, 180, [200, 140, 40]);
    const CARRO = png(220, 180, [60, 60, 200]);
    const PAGE = `<!doctype html><html lang="pt"><head><meta charset="utf-8"><title>Fixture busca semantica</title></head><body style="margin:40px">
      <img id="foto-gato" src="${SITE}/gato.png" width="220" height="180" alt="orange cat sleeping on the couch">
      <img id="foto-carro" src="${SITE}/carro.png" width="220" height="180" alt="blue sports car on the highway">
    </body></html>`;
    await ctx.route(`${SITE}/`, (r) => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: PAGE }));
    await ctx.route(`${SITE}/gato.png`, (r) => r.fulfill({ status: 200, headers: { 'content-type': 'image/png', 'access-control-allow-origin': '*' }, body: GATO }));
    await ctx.route(`${SITE}/carro.png`, (r) => r.fulfill({ status: 200, headers: { 'content-type': 'image/png', 'access-control-allow-origin': '*' }, body: CARRO }));

    const page = await ctx.newPage();
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    await page.goto(`${SITE}/`, { waitUntil: 'load' });
    await page.waitForTimeout(1500);

    const tabId = await sw.evaluate(async () => (await chrome.tabs.query({})).find((t) => t.url?.startsWith('https://semantic-search.test'))?.id);
    await sw.evaluate(async (id) => chrome.tabs.sendMessage(id, { action: 'openDock' }, { frameId: 0 }), tabId);
    const frame = await (await page.waitForSelector('#nexus-dock-iframe', { state: 'attached', timeout: 15000 })).contentFrame();
    await frame.getByTestId('media-card').first().waitFor({ timeout: 15000 });
    details.itemCount = await frame.getByTestId('media-card').count();
    await page.waitForTimeout(1500);

    // Abre a busca (icone de lupa na barra) e ativa a IA semantica.
    await frame.getByRole('button', { name: 'Buscar mídias', exact: true }).click();
    await frame.getByRole('button', { name: 'IA semântica', exact: false }).waitFor({ timeout: 10000 });
    await frame.getByRole('button', { name: 'IA semântica', exact: false }).click();

    const searchInput = frame.locator('input[type="text"]').first();
    // Consulta conceitual: nao contem nenhuma palavra do alt text do item esperado ("orange cat
    // sleeping on the couch"), so o significado (felino de estimacao) deve aproximar os dois.
    await searchInput.fill('small furry feline pet that purrs');

    const deadline = Date.now() + 90000;
    let semanticOrder = null;
    let lastAlts = null;
    while (Date.now() < deadline) {
      await page.waitForTimeout(1500);
      const cards = await frame.getByTestId('media-card').all();
      const alts = await Promise.all(cards.map((c) => c.locator('img').first().getAttribute('alt').catch(() => null)));
      lastAlts = alts;
      if (alts.length > 0 && alts[0] && /cat/.test(alts[0])) {
        semanticOrder = alts;
        break;
      }
    }
    details.semanticOrder = semanticOrder;
    details.lastAltsSeen = lastAlts;

    // Controle: busca de texto simples pela palavra exata "car" deve continuar funcionando.
    await searchInput.fill('');
    await frame.getByRole('button', { name: 'IA semântica', exact: false }).click(); // desliga IA semantica
    await searchInput.fill('car');
    await page.waitForTimeout(500);
    const textSearchCards = await frame.getByTestId('media-card').all();
    const textSearchAlts = await Promise.all(textSearchCards.map((c) => c.locator('img').first().getAttribute('alt').catch(() => null)));
    details.textSearchAlts = textSearchAlts;
    details.pageErrors = pageErrors;

    await page.screenshot({ path: path.join(outDir, 'semantic-search-fixture.png') });

    const checks = [
      ['1 dois itens capturados', details.itemCount === 2],
      ['2 nenhum erro de pagina', details.pageErrors.length === 0],
      ['3 busca por conceito ("small furry feline pet that purrs") traz o item do gato primeiro, sem nenhuma dessas palavras aparecer no alt', Array.isArray(details.semanticOrder) && /cat/.test(details.semanticOrder[0] || '')],
      ['4 busca de texto simples por "car" ainda funciona (filtra so o item do carro)', Array.isArray(details.textSearchAlts) && details.textSearchAlts.length === 1 && /car/.test(details.textSearchAlts[0] || '')],
    ];
    const passed = checks.filter(([, ok]) => ok).length;
    checks.forEach(([name, ok]) => console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${name}`));
    console.log(JSON.stringify(details, null, 1));
    fs.writeFileSync(path.join(outDir, 'semantic-search-fixture.json'), JSON.stringify({ runAt: new Date().toISOString(), checks, details }, null, 2));
    console.log(`RESULTADO: ${passed} passaram, ${checks.length - passed} falharam`);
    await ctx.close();
    process.exit(passed === checks.length ? 0 : 1);
  } catch (err) {
    console.error('[semantic-search-fixture] erro fatal:', err);
    console.log(JSON.stringify(details, null, 1));
    await ctx.close();
    process.exit(2);
  }
}

main();
