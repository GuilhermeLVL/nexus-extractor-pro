/**
 * Remocao de fundo por IA (BEN2 via @huggingface/transformers) no editor unificado, com a
 * extensao real. Verifica que o modo "IA" de fato baixa/roda o modelo local e produz um recorte
 * com alfa transparente no canto que era fundo solido na fixture — nao so "sem erro".
 *
 * Uso: npm run build:extension && npm run dev (outro terminal) && node tests/e2e/ai-background-removal-fixture.mjs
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
function fixturePng() {
  const W = 200, H = 200;
  const t = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf) => { let c = 0xffffffff; for (const x of buf) c = t[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 2;
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const inCenter = x >= 40 && x < 160 && y >= 40 && y < 160;
      const [r, g, b] = inCenter ? [40, 120, 200] : [255, 255, 255];
      raw.set([r, g, b], y * (W * 3 + 1) + 1 + x * 3);
    }
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const SITE = 'https://ai-bg-removal.test';

// Ambiente com pouca memoria livre pode falhar o registro do service worker da extensao de forma
// intermitente (nao um bug do codigo); tenta algumas vezes com um contexto novo antes de desistir.
async function launchWithRetry(chromium, attempts = 6) {
  let lastErr;
  for (let i = 1; i <= attempts; i++) {
    const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'nx-aibg-')), {
      executablePath: resolveChromium(),
      headless: true,
      viewport: { width: 1280, height: 800 },
      // --no-sandbox: ambiente com AV/EDR bloqueando o sandbox do Chromium ("Sandbox cannot access
      // executable ... Access is denied") apos muitos lancamentos consecutivos nesta maquina.
      args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`, '--no-sandbox'],
    });
    try {
      let [sw] = ctx.serviceWorkers();
      if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 30000 });
      return { ctx, sw };
    } catch (err) {
      lastErr = err;
      console.log(`[ai-background-removal-fixture] tentativa ${i}/${attempts} falhou ao registrar o service worker (maquina provavelmente sob contencao de recursos), tentando de novo em 20s...`);
      await ctx.close().catch(() => {});
      await new Promise((r) => setTimeout(r, 20000));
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
    const PNG = fixturePng();
    const PAGE = `<!doctype html><html lang="pt"><head><meta charset="utf-8"><title>Fixture IA</title></head><body style="margin:40px">
      <img id="foto" src="${SITE}/foto.png" width="200" height="200" alt="Foto de teste">
    </body></html>`;
    await ctx.route(`${SITE}/`, (r) => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: PAGE }));
    await ctx.route(`${SITE}/foto.png`, (r) => r.fulfill({ status: 200, headers: { 'content-type': 'image/png', 'access-control-allow-origin': '*' }, body: PNG }));

    const page = await ctx.newPage();
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    await page.goto(`${SITE}/`, { waitUntil: 'load' });
    await page.waitForTimeout(1500);

    const tabId = await sw.evaluate(async () => (await chrome.tabs.query({})).find((t) => t.url?.startsWith('https://ai-bg-removal.test'))?.id);
    await sw.evaluate(async (id) => chrome.tabs.sendMessage(id, { action: 'openDock' }, { frameId: 0 }), tabId);
    const frame = await (await page.waitForSelector('#nexus-dock-iframe', { state: 'attached', timeout: 15000 })).contentFrame();
    await frame.getByTestId('media-card').first().waitFor({ timeout: 15000 });
    await page.waitForTimeout(1000);

    // Clique por coordenada (nao role-based): mesmo padrao comprovadamente estavel de
    // tests/e2e/unified-editor-fixture.mjs.
    const card = frame.getByTestId('media-card').first();
    const box = await card.boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.75);
    await frame.getByRole('button', { name: 'Editar imagem', exact: true }).waitFor({ timeout: 15000 });
    await frame.getByRole('button', { name: 'Editar imagem', exact: true }).click();

    const editor = frame.getByTestId('unified-editor-modal');
    await editor.getByRole('tab', { name: 'Remover fundo', exact: true }).waitFor({ timeout: 10000 });
    await page.waitForTimeout(1200);
    await editor.getByRole('tab', { name: 'Remover fundo', exact: true }).click();
    await editor.getByRole('checkbox', { name: 'Remover fundo' }).check();
    await page.waitForTimeout(300);

    // Modo IA (botao "IA", ao lado de "Cor sólida")
    await editor.getByRole('button', { name: 'IA', exact: true }).click();
    details.detalhesTecnicosPresent = await editor.getByText('Detalhes técnicos').count();

    // Acionar o recorte por IA: baixa o modelo BEN2 real do Hugging Face Hub na primeira vez.
    await editor.getByRole('button', { name: 'Recortar com IA', exact: true }).click();

    // Espera o worker concluir (download real do modelo + inferencia): folga generosa.
    const previewCanvas = editor.getByTestId('editor-preview-canvas');
    const deadline = Date.now() + 180000;
    let cornerAlpha = null;
    let lastError = null;
    while (Date.now() < deadline) {
      const errText = await editor.locator('[role="alert"]').textContent().catch(() => null);
      if (errText) { lastError = errText; break; }
      const stillLoading = await editor.getByRole('button', { name: /Recortar com IA|Recalcular com IA/ }).count();
      // Uma vez que o botao voltar ao texto normal (nao "Processando..."), o recorte esta pronto.
      const btnText = await editor.locator('button', { hasText: /Recortar com IA|Recalcular com IA/ }).first().textContent().catch(() => '');
      if (btnText && /Recortar com IA|Recalcular com IA/.test(btnText)) {
        cornerAlpha = await previewCanvas.evaluate((c) => c.getContext('2d').getImageData(2, 2, 1, 1).data[3]);
        break;
      }
      await page.waitForTimeout(1000);
    }
    details.lastError = lastError;
    details.cornerAlphaAfterAiRemoval = cornerAlpha;
    details.pageErrors = pageErrors;

    await page.screenshot({ path: path.join(outDir, 'ai-background-removal-fixture.png') });

    const checks = [
      ['1 botao "IA" mostra "Detalhes técnicos" (nao expõe nome de modelo cru na tela principal)', details.detalhesTecnicosPresent > 0],
      ['2 nenhum erro de pagina (pageerror) durante o processo', details.pageErrors.length === 0],
      ['3 recorte por IA concluiu sem erro declarado na tela', !details.lastError],
      ['4 canto que era fundo solido na fixture ficou transparente (alfa baixo) apos o recorte por IA', typeof details.cornerAlphaAfterAiRemoval === 'number' && details.cornerAlphaAfterAiRemoval < 60],
    ];
    const passed = checks.filter(([, ok]) => ok).length;
    checks.forEach(([name, ok]) => console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${name}`));
    console.log(JSON.stringify(details, null, 1));
    fs.writeFileSync(path.join(outDir, 'ai-background-removal-fixture.json'), JSON.stringify({ runAt: new Date().toISOString(), checks, details }, null, 2));
    console.log(`RESULTADO: ${passed} passaram, ${checks.length - passed} falharam`);
    await ctx.close();
    process.exit(passed === checks.length ? 0 : 1);
  } catch (err) {
    console.error('[ai-background-removal-fixture] erro fatal:', err);
    console.log(JSON.stringify(details, null, 1));
    await ctx.close();
    process.exit(2);
  }
}

main();
