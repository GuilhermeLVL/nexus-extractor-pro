/**
 * Regressao das miniaturas do dock (relato: varios tiles "IMG 700x540" sem imagem).
 *
 * Site ficticio servido por interceptacao do Playwright (sem rede), com a extensao real carregada.
 * Casos:
 *  1. srcset com virgulas na URL (padrao Cloudinary)            -> miniatura deve carregar
 *  2. data-original aponta para versao inexistente (404)         -> usa a imagem carregada (thumbSrc)
 *  3. data-url aponta para a pagina do post (HTML)               -> nao pode virar a URL da imagem
 *  4. pixel de rastreamento de host de anuncio (204, nao carrega)-> nao entra na grade
 *  5. imagem com Cross-Origin-Resource-Policy: same-site         -> dock recupera via service worker
 *  6. tres variantes HLS do mesmo video (mobile/sd/hd.m3u8)      -> um unico tile de stream, sem <img>
 *
 * Uso: npm run build:extension && node tests/e2e/dock-thumbnails-fixture.mjs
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

/** PNG solido w x h (cor distinta por caso) sem dependencias. */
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

const SITE = 'https://nexus-fixture.test';
const CDN = 'https://cdn.nexus-fixture.test';
const OTHER = 'https://img.other-origin.test';

const HTML = `<!doctype html><html lang="pt"><head><title>Fixture Miniaturas</title></head><body style="font-family:sans-serif">
<h1>Fixture de miniaturas</h1>
<p>1 srcset com virgulas</p>
<img id="c1" width="320" height="240" alt="caso1" src="${CDN}/c_fill,w_320,h_240/foto1.png"
     srcset="${CDN}/c_fill,w_320,h_240/foto1.png 320w, ${CDN}/c_fill,w_700,h_540/foto1.png 700w">
<p>2 data-original inexistente</p>
<img id="c2" width="320" height="240" alt="caso2" src="${CDN}/foto2-700x540.png" data-original="${CDN}/foto2-original-removida.png">
<p>3 data-url de post</p>
<img id="c3" width="320" height="240" alt="caso3" src="${CDN}/foto3.png" data-url="${SITE}/post/123-titulo-da-noticia">
<p>4 pixel de rastreamento</p>
<img id="c4" width="1" height="1" style="display:none" src="https://bat.bing.com/action/0?ti=1">
<p>5 CORP same-site</p>
<img id="c5" width="320" height="240" alt="caso5" src="${OTHER}/protegida.png">
<video id="v" width="320" height="180" muted></video>
<script>
  // Simula o player buscando tres variantes HLS do mesmo video
  ['mobile','sd','hd'].forEach((v) => fetch('${CDN}/videos/abc123/' + v + '.m3u8').catch(() => {}));
</script>
</body></html>`;

async function main() {
  const { chromium } = loadPlaywright();
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'nx-fix-')), {
    executablePath: resolveChromium(),
    headless: true,
    viewport: { width: 1440, height: 900 },
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });
  const served = [];
  const pngHeaders = (extra = {}) => ({ 'content-type': 'image/png', 'access-control-allow-origin': '*', ...extra });
  await ctx.route(`${SITE}/**`, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: HTML }));
  await ctx.route(`${CDN}/**`, (route) => {
    const u = route.request().url();
    served.push(u);
    if (u.includes('original-removida')) return route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' });
    if (u.endsWith('.m3u8')) return route.fulfill({ status: 200, contentType: 'application/x-mpegURL', body: '#EXTM3U\n#EXT-X-ENDLIST\n' });
    const color = u.includes('foto1') ? [220, 40, 40] : u.includes('foto2') ? [40, 180, 60] : [40, 90, 220];
    return route.fulfill({ status: 200, headers: pngHeaders(), body: png(320, 240, color) });
  });
  // Protecao contra hotlink: bloqueia (403) quando o pedido vem do iframe da extensao; libera a pagina e o
  // service worker. (A interceptacao do Playwright nao aplica CORP, entao o bloqueio e simulado pelo status.)
  await ctx.route(`${OTHER}/**`, (route) => {
    const req = route.request();
    let origin = 'service-worker';
    try {
      origin = req.frame().url().startsWith('chrome-extension://') ? 'dock-iframe' : 'page';
    } catch {
      origin = 'service-worker';
    }
    served.push(`${req.url()} <- ${origin}`);
    if (origin === 'dock-iframe') return route.fulfill({ status: 403, contentType: 'text/plain', body: 'hotlink bloqueado' });
    return route.fulfill({ status: 200, headers: { 'content-type': 'image/png' }, body: png(320, 240, [240, 200, 20]) });
  });
  await ctx.route('https://bat.bing.com/**', (route) => route.fulfill({ status: 204, body: '' }));

  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const page = await ctx.newPage();
  await page.goto(`${SITE}/`, { waitUntil: 'load' });
  await page.waitForTimeout(3000);
  // O detector de streams do background so ve trafego real; aqui injetamos as mesmas mensagens que ele envia
  const tabId = await sw.evaluate(async () => (await chrome.tabs.query({})).find((t) => t.url?.startsWith('https://nexus-fixture.test'))?.id);
  await sw.evaluate(async (id) => chrome.tabs.sendMessage(id, { action: 'toggleDock' }), tabId);
  const handle = await page.waitForSelector('#nexus-dock-iframe', { state: 'attached', timeout: 15000 });
  const frame = await handle.contentFrame();
  for (const v of ['mobile', 'sd', 'hd']) {
    await sw.evaluate(async ({ id, url }) => chrome.tabs.sendMessage(id, { action: 'hls_stream_detected', url, type: 'hls' }), { id: tabId, url: `${CDN}/videos/abc123/${v}.m3u8` });
  }
  await page.waitForTimeout(6000);

  const state = await frame.evaluate(() => {
    const tiles = Array.from(document.querySelectorAll('img')).map((i) => ({
      src: (i.getAttribute('src') || '').slice(0, 120),
      loaded: i.naturalWidth > 0,
      hidden: i.style.display === 'none',
      retry: i.dataset.nexusRetry || '0',
    }));
    return {
      tiles,
      fallbackTiles: Array.from(document.querySelectorAll('.img-fallback-tile')).map((f) => f.textContent),
      streamTiles: Array.from(document.querySelectorAll('span')).filter((s) => s.textContent.trim() === 'Vídeo em streaming').length,
      hlsChips: Array.from(document.querySelectorAll('div')).filter((d) => d.childElementCount === 0 && d.textContent.trim() === 'HLS').length,
      m3u8Imgs: Array.from(document.querySelectorAll('img')).filter((i) => /\.m3u8/.test(i.getAttribute('src') || '')).length,
      bodyText: document.body.innerText.slice(0, 400),
    };
  });
  await page.screenshot({ path: path.join(outDir, 'dock-thumbnails-fixture.png') });

  const has = (pattern) => state.tiles.some((t) => pattern.test(t.src) && t.loaded && !t.hidden) || state.tiles.some((t) => /^data:image\/png/.test(t.src) && t.loaded && pattern.source.includes('protegida'));
  const checks = [
    ['1 srcset com virgulas carrega', state.tiles.some((t) => /c_fill,w_(320|700),h_(240|540)\/foto1\.png/.test(t.src) && t.loaded && !t.hidden)],
    ['2 hi-res inexistente: miniatura carregada', state.tiles.some((t) => /foto2-700x540\.png/.test(t.src) && t.loaded && !t.hidden)],
    ['3 data-url de post nao vira imagem', !state.tiles.some((t) => /\/post\/123/.test(t.src)) && state.tiles.some((t) => /foto3\.png/.test(t.src) && t.loaded)],
    ['4 pixel de rastreamento fora da grade', !state.tiles.some((t) => /bat\.bing\.com/.test(t.src))],
    ['5 imagem bloqueada no iframe recuperada via service worker', state.tiles.some((t) => t.src.startsWith('data:image/png') && t.loaded && !t.hidden && t.retry === '2')],
    ['6 variantes HLS agrupadas num tile de stream sem <img>', state.streamTiles === 1 && state.m3u8Imgs === 0],
    ['nenhum placeholder "Nao carregou"', state.fallbackTiles.length === 0],
  ];
  const passed = checks.filter(([, ok]) => ok).length;
  checks.forEach(([name, ok]) => console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${name}`));
  console.log(JSON.stringify({ tiles: state.tiles, fallbackTiles: state.fallbackTiles, streamTiles: state.streamTiles, m3u8Imgs: state.m3u8Imgs }, null, 1));
  fs.writeFileSync(path.join(outDir, 'dock-thumbnails-fixture.json'), JSON.stringify({ runAt: new Date().toISOString(), checks, state, served }, null, 2));
  console.log(`RESULTADO: ${passed} passaram, ${checks.length - passed} falharam`);
  await ctx.close();
  process.exit(passed === checks.length ? 0 : 1);
}

main().catch((err) => {
  console.error('[fixture] erro fatal:', err);
  process.exit(2);
});
