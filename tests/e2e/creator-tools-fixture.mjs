/**
 * Ferramentas de criacao e dev com a extensao real (openspec/changes/creator-and-dev-tools).
 *
 * Pagina ficticia servida por interceptacao do Playwright (sem rede):
 *  1. ZIP em lote com "Converter para PNG": o arquivo WebP sai como .png com assinatura PNG valida
 *  2. manifesto do ZIP registra o mimeType real
 *  3. PNG original (nao convertivel) mantem extensao .png
 *  4. content.js responde NEXUS_GET_COMPUTED_STYLES com estilos reais do elemento
 *
 * Uso: npm run build:extension && node tests/e2e/creator-tools-fixture.mjs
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

const SITE = 'https://creator-fixture.test';
const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

async function main() {
  const { chromium } = loadPlaywright();
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'nx-creator-')), {
    executablePath: resolveChromium(),
    headless: true,
    acceptDownloads: true,
    viewport: { width: 1440, height: 900 },
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });

  // WebP real gerado pelo proprio Chromium
  const gen = await ctx.newPage();
  const webpBase64 = await gen.evaluate(async () => {
    const c = new OffscreenCanvas(320, 240);
    const g = c.getContext('2d');
    g.fillStyle = '#3060c0';
    g.fillRect(0, 0, 320, 240);
    const blob = await c.convertToBlob({ type: 'image/webp', quality: 0.9 });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let bin = '';
    bytes.forEach((b) => (bin += String.fromCharCode(b)));
    return btoa(bin);
  });
  await gen.close();
  const webp = Buffer.from(webpBase64, 'base64');

  const HTML = `<!doctype html><html><head><title>Fixture Criacao</title></head><body>
  <img id="webp-img" width="320" height="240" alt="foto webp" src="${SITE}/foto.webp" style="border-radius:16px;object-fit:cover;box-shadow:0 20px 25px rgba(0,0,0,.3)">
  <img id="png-img" width="320" height="240" alt="foto png" src="${SITE}/foto.png">
  </body></html>`;
  await ctx.route(`${SITE}/`, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: HTML }));
  await ctx.route(`${SITE}/foto.webp`, (r) => r.fulfill({ status: 200, headers: { 'content-type': 'image/webp', 'access-control-allow-origin': '*' }, body: webp }));
  await ctx.route(`${SITE}/foto.png`, (r) => r.fulfill({ status: 200, headers: { 'content-type': 'image/png', 'access-control-allow-origin': '*' }, body: png(320, 240, [200, 80, 40]) }));

  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const page = await ctx.newPage();
  await page.goto(`${SITE}/`, { waitUntil: 'load' });
  await page.waitForTimeout(2000);
  const tabId = await sw.evaluate(async () => (await chrome.tabs.query({})).find((t) => t.url?.startsWith('https://creator-fixture.test'))?.id);
  await sw.evaluate(async (id) => chrome.tabs.sendMessage(id, { action: 'openDock' }, { frameId: 0 }), tabId);
  const handle = await page.waitForSelector('#nexus-dock-iframe', { state: 'attached', timeout: 15000 });
  const frame = await handle.contentFrame();
  await page.waitForTimeout(4000);

  // 4. estilos computados pelo mesmo canal usado pelo Inspector
  const elementId = await page.evaluate(() => document.getElementById('webp-img')?.getAttribute('data-nexus-id') || '');
  const stylesReply = await frame.evaluate(
    (id) =>
      new Promise((resolve) => {
        const requestId = `e2e_${Date.now()}`;
        const hostOrigin = window.location.ancestorOrigins?.[0] || 'https://creator-fixture.test';
        const onMessage = (event) => {
          if (event.source !== window.parent || event.origin !== hostOrigin) return;
          if (event.data?.type === 'NEXUS_COMPUTED_STYLES' && event.data.requestId === requestId) {
            window.removeEventListener('message', onMessage);
            resolve(event.data);
          }
        };
        window.addEventListener('message', onMessage);
        window.parent.postMessage({ type: 'NEXUS_GET_COMPUTED_STYLES', elementId: id, requestId }, hostOrigin);
        setTimeout(() => resolve(null), 4000);
      }),
    elementId
  );

  // 1-3. ZIP com conversao para PNG
  await frame.getByRole('button', { name: 'Configurações', exact: true }).click();
  await frame.getByTestId('zip-convert-format').selectOption('png');
  await frame.getByRole('button', { name: 'Configurações', exact: true }).click();
  const downloadPromise = page.waitForEvent('download', { timeout: 30000 });
  await frame.locator('body').press('Alt+d');
  const download = await downloadPromise;
  const zipPath = path.join(outDir, 'creator-tools-fixture.zip');
  await download.saveAs(zipPath);

  const JSZip = require(path.join(root, 'node_modules', 'jszip'));
  const zip = await JSZip.loadAsync(fs.readFileSync(zipPath));
  const names = Object.keys(zip.files);
  const manifest = JSON.parse(await zip.file('nexus_manifesto.json').async('string'));
  const imageFiles = names.filter((n) => n.startsWith('imagens/') && !zip.files[n].dir);
  const converted = [];
  for (const n of imageFiles) {
    const bytes = await zip.file(n).async('uint8array');
    converted.push({ name: n, pngSignature: PNG_SIG.every((b, i) => bytes[i] === b), riff: String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' });
  }

  const checks = [
    ['1 dois arquivos de imagem no ZIP, todos .png', imageFiles.length === 2 && imageFiles.every((n) => n.endsWith('.png'))],
    ['1b nenhum arquivo WebP (RIFF) restante', converted.every((c) => !c.riff)],
    ['1c assinaturas PNG validas', converted.length === 2 && converted.every((c) => c.pngSignature)],
    ['2 manifesto com mimeType image/png', manifest.length === 2 && manifest.every((m) => m.mimeType === 'image/png')],
    ['4 estilos computados reais recebidos', Boolean(stylesReply && !stylesReply.error && stylesReply.styles?.borderRadius === '16px' && stylesReply.styles?.objectFit === 'cover')],
  ];
  const passed = checks.filter(([, ok]) => ok).length;
  checks.forEach(([name, ok]) => console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${name}`));
  const details = { names, manifest, converted, stylesReply };
  console.log(JSON.stringify(details, null, 1));
  fs.writeFileSync(path.join(outDir, 'creator-tools-fixture.json'), JSON.stringify({ runAt: new Date().toISOString(), checks, details }, null, 2));
  console.log(`RESULTADO: ${passed} passaram, ${checks.length - passed} falharam`);
  await ctx.close();
  process.exit(passed === checks.length ? 0 : 1);
}

main().catch((err) => {
  console.error('[creator-tools-fixture] erro fatal:', err);
  process.exit(2);
});
