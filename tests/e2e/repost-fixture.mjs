/**
 * "Quem postou primeiro": copias da mesma imagem, com a extensao real carregada.
 *
 * Pagina sintetica (sem rede): a mesma imagem em 3 posts de autores diferentes —
 *   Fulano (3/set), Beltrana (1/set, a mais antiga) e Sicrano (so "5 h", sem data comparavel) —
 * mais imagens unicas. Imagens com PADRAO, nao cor lisa: toda imagem lisa tem o mesmo pHash e seria
 * marcada como copia de todas as outras. As copias variam o brilho (o pHash deve ignorar isso).
 *
 * Uso: npm run build:extension && node tests/e2e/repost-fixture.mjs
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
  // chromium-1243 nao ativa o service worker da extensao em headless (2026-09-17)
  const BROKEN_HEADLESS_REVISIONS = new Set(['1243']);
  const dirs = fs.readdirSync(base)
    .filter((d) => /^chromium-\d+$/.test(d) && !BROKEN_HEADLESS_REVISIONS.has(d.split('-')[1]))
    .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
  for (const d of dirs) {
    const p = path.join(base, d, 'chrome-win64', 'chrome.exe');
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

/** PNG w x h com cor por pixel: pixel(x, y) -> [r, g, b]. */
function pngFrom(w, h, pixel) {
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
    for (let x = 0; x < w; x++) raw.set(pixel(x, y), y * (w * 3 + 1) + 1 + x * 3);
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const W = 256;
const H = 192;
const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
const gray = (v) => [clamp(v), clamp(v), clamp(v)];

/** Padroes de baixa frequencia (o pHash olha a estrutura grossa da imagem). */
const PATTERNS = {
  // Imagem "compartilhada": bloco claro no canto superior esquerdo + faixa escura embaixo
  copia: (x, y) => (x < W * 0.4 && y < H * 0.45 ? 230 : y > H * 0.7 ? 30 : 120),
  gradH: (x) => (x / W) * 255,
  gradV: (_x, y) => (y / H) * 255,
  xadrez: (x, y) => ((Math.floor(x / (W / 2)) + Math.floor(y / (H / 2))) % 2 ? 220 : 40),
  radial: (x, y) => 255 - Math.hypot(x - W / 2, y - H / 2) * 1.6,
  diagonal: (x, y) => (x + y < (W + H) / 2 ? 200 : 60),
};

const IMAGES = {
  'copia-fulano': pngFrom(W, H, (x, y) => gray(PATTERNS.copia(x, y))),
  'copia-beltrana': pngFrom(W, H, (x, y) => gray(PATTERNS.copia(x, y) + 12)),
  'copia-sicrano': pngFrom(W, H, (x, y) => gray(PATTERNS.copia(x, y) - 10)),
  'unica-1': pngFrom(W, H, (x, y) => gray(PATTERNS.gradH(x, y))),
  'unica-2': pngFrom(W, H, (x, y) => gray(PATTERNS.gradV(x, y))),
  'unica-3': pngFrom(W, H, (x, y) => gray(PATTERNS.xadrez(x, y))),
  'unica-4': pngFrom(W, H, (x, y) => gray(PATTERNS.radial(x, y))),
  'unica-5': pngFrom(W, H, (x, y) => gray(PATTERNS.diagonal(x, y))),
};

const SITE = 'https://nexus-reposts.test';
const img = (name) => `<img width="${W}" height="${H}" alt="${name}" src="${SITE}/img/${name}.png">`;

const HTML = `<!doctype html><html lang="pt"><head><title>Fixture de repetidas</title></head><body style="font-family:sans-serif">
<article class="Post">
  <header><a class="author" href="/user/fulano">Fulano</a></header>
  <a href="/user/fulano/comments/1"><time datetime="2026-09-03T10:00:00Z">3 set</time></a>
  <p>Fulano repostou a imagem.</p>
  ${img('copia-fulano')} ${img('unica-1')}
</article>
<article class="Post">
  <header><a class="author" href="/user/beltrana">Beltrana</a></header>
  <a href="/user/beltrana/comments/2"><time datetime="2026-09-01T08:00:00Z">1 set</time></a>
  <p>Beltrana publicou primeiro.</p>
  ${img('copia-beltrana')} ${img('unica-2')}
</article>
<article class="Post">
  <header><a class="author" href="/user/sicrano">Sicrano</a></header>
  <span class="time">5 h</span>
  <p>Sicrano tambem postou, sem data comparavel.</p>
  ${img('copia-sicrano')} ${img('unica-3')}
</article>
${img('unica-4')} ${img('unica-5')}
</body></html>`;

async function main() {
  const { chromium } = loadPlaywright();
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'nx-repost-')), {
    executablePath: resolveChromium(),
    headless: true,
    viewport: { width: 1440, height: 900 },
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });

  await ctx.route(`${SITE}/**`, (route) => {
    const url = route.request().url();
    const m = url.match(/\/img\/([a-z0-9-]+)\.png/);
    if (m && IMAGES[m[1]]) {
      return route.fulfill({ status: 200, headers: { 'content-type': 'image/png', 'access-control-allow-origin': '*' }, body: IMAGES[m[1]] });
    }
    return route.fulfill({ status: 200, contentType: 'text/html', body: HTML });
  });

  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const page = await ctx.newPage();
  await page.goto(`${SITE}/feed`, { waitUntil: 'load' });
  await page.waitForTimeout(3000);
  const tabId = await sw.evaluate(async () => (await chrome.tabs.query({})).find((t) => t.url?.startsWith('https://nexus-reposts.test'))?.id);
  await sw.evaluate(async (id) => chrome.tabs.sendMessage(id, { action: 'toggleDock' }), tabId);
  const handle = await page.waitForSelector('#nexus-dock-iframe', { state: 'attached', timeout: 15000 });
  const frame = await handle.contentFrame();
  await page.waitForTimeout(5000);

  const flatCount = await frame.evaluate(() => document.querySelectorAll('button[aria-label="Ver em tela cheia"]').length);

  // Antes de rodar: a opcao "Repetidas" fica desabilitada com o motivo visivel.
  await frame.evaluate(() => document.querySelector('button[aria-label="Filtros"]')?.click());
  await page.waitForTimeout(500);
  const before = await frame.evaluate(() => ({
    disabled: document.querySelector('[data-testid="group-by-reposts"]')?.disabled ?? null,
    reason: document.querySelector('[data-testid="group-unavailable-reason"]')?.innerText || '',
  }));

  // Encontrar repetidas (menu "Mais ações" do rodape)
  await frame.evaluate(() => document.querySelector('button[title="Mais ações"]')?.click());
  await page.waitForTimeout(400);
  await frame.evaluate(() => Array.from(document.querySelectorAll('button')).find((b) => /Encontrar repetidas/.test(b.innerText))?.click());
  await frame.waitForFunction(() => /repetida|Nenhuma imagem/i.test(document.body.innerText) && !/Comparando/.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1000);

  const afterRun = await frame.evaluate(() => {
    const altOfCard = (el) => {
      let node = el;
      for (let i = 0; i < 8 && node; i++) {
        const im = node.querySelector && node.querySelector('img[alt]');
        if (im) return im.getAttribute('alt');
        node = node.parentElement;
      }
      return null;
    };
    return {
      badged: Array.from(document.querySelectorAll('[data-testid="repost-badge"]')).map(altOfCard),
      earliest: Array.from(document.querySelectorAll('[data-testid="repost-earliest"]')).map(altOfCard),
      notice: (document.body.innerText.match(/[^\n]*(cópia|repetida)[^\n]*/i) || [''])[0],
    };
  });

  // Agrupar por repetidas
  await frame.evaluate(() => document.querySelector('[data-testid="group-by-reposts"]')?.click());
  await page.waitForTimeout(1000);
  const grouped = await frame.evaluate(() => ({
    groups: Array.from(document.querySelectorAll('[data-testid="repost-group"]')).map((g) => g.innerText.replace(/\s+/g, ' ').trim()),
    none: Array.from(document.querySelectorAll('[data-testid="repost-group-none"]')).map((g) => g.innerText.replace(/\s+/g, ' ').trim()),
    cardsTotal: document.querySelectorAll('button[aria-label="Ver em tela cheia"]').length,
    pressed: Object.fromEntries(['none', 'author', 'destination', 'reposts'].map((k) => [k, document.querySelector(`[data-testid="group-by-${k}"]`)?.getAttribute('aria-pressed')])),
  }));
  await page.setViewportSize({ width: 1441, height: 901 });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(outDir, 'repost-agrupado.png') });

  // Detalhes da copia sem data comparavel
  await frame.evaluate(() => {
    const im = document.querySelector('img[alt="copia-sicrano"]');
    let node = im;
    for (let i = 0; i < 8 && node; i++) {
      const btn = node.querySelector && node.querySelector('[data-testid="card-details"]');
      if (btn) return btn.click();
      node = node.parentElement;
    }
  });
  await page.waitForTimeout(1500);
  const details = await frame.evaluate(() => {
    const d = document.querySelector('[data-testid="repost-details"]');
    return d ? d.innerText.replace(/\s+/g, ' ').trim() : null;
  });

  const checks = [
    ['antes de rodar, "Repetidas" desabilitada com o motivo', before.disabled === true && /Encontrar repetidas/.test(before.reason), JSON.stringify(before)],
    ['as 3 copias recebem o selo "Repetida"', afterRun.badged.length === 3 && ['copia-fulano', 'copia-beltrana', 'copia-sicrano'].every((a) => afterRun.badged.includes(a)), JSON.stringify(afterRun)],
    ['imagens unicas sem selo', !afterRun.badged.some((a) => /^unica/.test(a || '')), JSON.stringify(afterRun.badged)],
    ['"Mais antiga" so na copia de Beltrana (1/set)', afterRun.earliest.length === 1 && afterRun.earliest[0] === 'copia-beltrana', JSON.stringify(afterRun.earliest)],
    ['agrupar mostra 1 conjunto de 3 com a mais antiga', grouped.groups.length === 1 && /3 vezes/.test(grouped.groups[0]) && /Mais antiga: Beltrana/.test(grouped.groups[0]), JSON.stringify(grouped.groups)],
    ['resto em "Sem cópia nesta lista"', grouped.none.length === 1 && /Sem cópia/.test(grouped.none[0]), JSON.stringify(grouped.none)],
    ['nada se perde ao agrupar', grouped.cardsTotal === flatCount, JSON.stringify({ agrupado: grouped.cardsTotal, plano: flatCount })],
    ['so "Repetidas" marcada no seletor', grouped.pressed.reposts === 'true' && grouped.pressed.none === 'false', JSON.stringify(grouped.pressed)],
    ['Detalhes listam as 3 copias', Boolean(details && /aparece 3 vezes/.test(details) && /Fulano/.test(details) && /Beltrana/.test(details) && /Sicrano/.test(details)), String(details)],
    ['copia sem data aparece como "Sem data comparável"', Boolean(details && /Sem data comparável/.test(details)), String(details)],
    ['Detalhes avisam que nao prova a origem na internet', Boolean(details && /não prova quem publicou primeiro na internet/.test(details)), String(details)],
  ];
  const passed = checks.filter(([, ok]) => ok).length;
  checks.forEach(([name, ok, detail]) => console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${name}${ok ? '' : ` -> ${detail}`}`));
  fs.writeFileSync(path.join(outDir, 'repost-fixture.json'), JSON.stringify({ runAt: new Date().toISOString(), before, afterRun, grouped, details }, null, 2));
  console.log(`RESULTADO: ${passed} passaram, ${checks.length - passed} falharam`);
  await ctx.close();
  process.exit(passed === checks.length ? 0 : 1);
}

main().catch((err) => {
  console.error('[fixture] erro fatal:', err);
  process.exit(2);
});
