/**
 * HUD de video da pagina com a extensao real (openspec/changes/video-hud-reliability).
 *
 * Video gerado pelo proprio Chromium (MediaRecorder de um canvas 640x360) e servido por interceptacao:
 *  1. HUD aparece ao passar o mouse sobre o video
 *  2. avancar 1 quadro move currentTime para frente (sem voltar a 0 com duracao desconhecida)
 *  3. captura de quadro baixa PNG na resolucao nativa (640x360)
 *  4. boost habilitado no video da mesma origem
 *  5. boost desabilitado, com motivo, no video de outra origem sem CORS
 *
 * Uso: node tests/e2e/video-hud-fixture.mjs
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

const SITE = 'https://video-fixture.test';
const OTHER = 'https://cdn.video-other.test';

async function main() {
  const { chromium } = loadPlaywright();
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'nx-video-')), {
    executablePath: resolveChromium(),
    headless: true,
    acceptDownloads: true,
    viewport: { width: 1440, height: 1000 },
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`, '--autoplay-policy=no-user-gesture-required'],
  });

  // Gera um WebM real de 3 s a 25 fps
  const gen = await ctx.newPage();
  await gen.setContent('<canvas id="c" width="640" height="360"></canvas>');
  const webmBase64 = await gen.evaluate(async () => {
    const canvas = document.getElementById('c');
    const g = canvas.getContext('2d');
    const stream = canvas.captureStream(25);
    const rec = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8' });
    const chunks = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    let frame = 0;
    const timer = setInterval(() => {
      g.fillStyle = `hsl(${(frame * 12) % 360}, 70%, 50%)`;
      g.fillRect(0, 0, 640, 360);
      g.fillStyle = '#fff';
      g.font = '48px sans-serif';
      g.fillText(`quadro ${frame++}`, 40, 200);
    }, 40);
    rec.start(200);
    await new Promise((r) => setTimeout(r, 3000));
    rec.stop();
    await new Promise((r) => (rec.onstop = r));
    clearInterval(timer);
    const buf = new Uint8Array(await new Blob(chunks, { type: 'video/webm' }).arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return btoa(bin);
  });
  await gen.close();
  const webm = Buffer.from(webmBase64, 'base64');

  const HTML = `<!doctype html><html><head><title>Fixture Video</title></head><body style="margin:20px">
  <video id="same" src="${SITE}/clip.webm" width="640" height="360" muted playsinline loop></video>
  <br><br>
  <video id="cross" src="${OTHER}/clip.webm" width="640" height="360" muted playsinline loop></video>
  </body></html>`;
  await ctx.route(`${SITE}/`, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: HTML }));
  const serveWebm = (r) => r.fulfill({ status: 200, headers: { 'content-type': 'video/webm', 'accept-ranges': 'bytes' }, body: webm });
  await ctx.route(`${SITE}/clip.webm`, serveWebm);
  await ctx.route(`${OTHER}/clip.webm`, serveWebm);

  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const page = await ctx.newPage();
  await page.goto(`${SITE}/`, { waitUntil: 'load' });
  await page.evaluate(async () => {
    for (const v of document.querySelectorAll('video')) {
      await v.play().catch(() => {});
    }
  });
  await page.waitForTimeout(2500);
  const tabId = await sw.evaluate(async () => (await chrome.tabs.query({})).find((t) => t.url?.startsWith('https://video-fixture.test'))?.id);
  // Varredura (anexa o HUD aos videos)
  await sw.evaluate(async (id) => chrome.tabs.sendMessage(id, { action: 'scanNow' }, { frameId: 0 }), tabId);
  await page.waitForTimeout(1500);

  // 1. HUD no video da mesma origem
  await page.hover('#same');
  await page.waitForSelector('.nexus-universal-video-hud', { timeout: 5000 });
  const sameBoost = await page.evaluate(() => {
    const b = document.querySelector('.nexus-universal-video-hud #nx-boost');
    return { disabled: b?.disabled ?? null, title: b?.getAttribute('title') || '' };
  });

  // 2. passo de quadro
  const before = await page.evaluate(() => {
    const v = document.getElementById('same');
    v.pause();
    return { t: v.currentTime, duration: v.duration };
  });
  await page.click('.nexus-universal-video-hud #nx-step-fwd');
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => document.getElementById('same').currentTime);

  // 3. captura nativa
  const downloadPromise = page.waitForEvent('download', { timeout: 15000 });
  await page.click('.nexus-universal-video-hud #nx-snap');
  const download = await downloadPromise;
  const framePath = path.join(outDir, 'video-hud-frame.png');
  await download.saveAs(framePath);
  const pngBytes = fs.readFileSync(framePath);
  const width = pngBytes.readUInt32BE(16);
  const height = pngBytes.readUInt32BE(20);
  const statusText = await page.evaluate(() => document.querySelector('.nexus-universal-video-hud #nx-status')?.textContent || '');

  // 5. boost no video de outra origem
  await page.mouse.move(5, 5);
  await page.evaluate(() => document.querySelector('.nexus-universal-video-hud #nx-close')?.click());
  await page.hover('#cross');
  await page.waitForFunction(() => document.querySelector('.nexus-universal-video-hud')?.dataset.targetId === document.getElementById('cross').getAttribute('data-nexus-id'), null, { timeout: 5000 }).catch(() => {});
  const crossBoost = await page.evaluate(() => {
    const b = document.querySelector('.nexus-universal-video-hud #nx-boost');
    return { disabled: b?.disabled ?? null, title: b?.getAttribute('title') || '', ariaLabel: b?.getAttribute('aria-label') || '' };
  });
  await page.screenshot({ path: path.join(outDir, 'video-hud-fixture.png') });

  const checks = [
    ['1 HUD aparece no video', true],
    ['2 +1 quadro avanca o tempo (sem voltar a 0)', after > before.t && after - before.t < 0.2],
    ['3 quadro salvo na resolucao nativa 640x360', width === 640 && height === 360],
    ['3b status informa o quadro salvo', /640x360/.test(statusText)],
    ['4 boost habilitado na mesma origem', sameBoost.disabled === false],
    ['5 boost desabilitado com motivo em outra origem sem CORS', crossBoost.disabled === true && /silenciaria/.test(crossBoost.title)],
    ['5b botoes do HUD com aria-label', crossBoost.ariaLabel.length > 0],
  ];
  const passed = checks.filter(([, ok]) => ok).length;
  checks.forEach(([name, ok]) => console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${name}`));
  const details = { before, after, width, height, statusText, sameBoost, crossBoost, webmBytes: webm.length };
  console.log(JSON.stringify(details, null, 1));
  fs.writeFileSync(path.join(outDir, 'video-hud-fixture.json'), JSON.stringify({ runAt: new Date().toISOString(), checks, details }, null, 2));
  console.log(`RESULTADO: ${passed} passaram, ${checks.length - passed} falharam`);
  await ctx.close();
  process.exit(passed === checks.length ? 0 : 1);
}

main().catch((err) => {
  console.error('[video-hud-fixture] erro fatal:', err);
  process.exit(2);
});
