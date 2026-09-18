/**
 * Links associados a midia e agrupamento por autor, com a extensao real carregada.
 *
 * Pagina sintetica servida por interceptacao do Playwright (sem rede), cobrindo os casos que
 * motivaram a mudanca:
 *  1. <a href="youtube.com/watch"><img></a>        -> vira link "self" (imagem que e um link)
 *  2. dois posts do mesmo /user/fulano + um de /user/beltrana -> 2 grupos ao agrupar por autor
 *  3. <a href="/fotos/grande.jpg"><img>            -> NAO vira link associado (e ampliacao de galeria)
 *  4. <a href="javascript:void(0)"> e <a href="#">  -> filtrados
 *
 * Uso: npm run build:extension && node tests/e2e/media-links-fixture.mjs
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
  // (confirmado com "chromium-1243" em 2026-09-17). Evita builds com esse problema conhecido.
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

/** PNG solido w x h sem dependencias. */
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

const SITE = 'https://nexus-links.test';

const HTML = `<!doctype html><html lang="pt"><head><title>Fixture de links e autores</title></head><body style="font-family:sans-serif">
<h1>Feed de teste</h1>

<!-- 1. Imagem que e, na verdade, um link para o YouTube -->
<article class="Post">
  <a href="https://www.youtube.com/watch?v=abc12345678"><img id="yt" width="320" height="240" alt="capa do video" src="${SITE}/img/yt.png"></a>
</article>

<!-- 2a. Primeiro post de Fulano: 3 imagens -->
<article class="Post">
  <header><a class="author" href="/user/fulano">Fulano da Silva</a></header>
  <a href="/user/fulano/comments/1"><time datetime="2026-09-01T10:00:00Z">1 set</time></a>
  <p>Primeira publicacao do Fulano com tres fotos.</p>
  <img width="320" height="240" alt="f1" src="${SITE}/img/f1.png">
  <img width="320" height="240" alt="f2" src="${SITE}/img/f2.png">
  <img width="320" height="240" alt="f3" src="${SITE}/img/f3.png">
  <a href="javascript:void(0)">acao sem destino</a>
  <a href="#">ancora vazia</a>
</article>

<!-- 2b. Segundo post do MESMO Fulano: 1 imagem -->
<article class="Post">
  <header><a class="author" href="/user/fulano">Fulano da Silva</a></header>
  <p>Segunda publicacao do mesmo autor.</p>
  <img width="320" height="240" alt="f4" src="${SITE}/img/f4.png">
</article>

<!-- 2c. Post de outra pessoa -->
<article class="Post">
  <header><a class="author" href="/user/beltrana">Beltrana</a></header>
  <p>Publicacao de outra pessoa.</p>
  <img width="320" height="240" alt="b1" src="${SITE}/img/b1.png">
</article>

<!-- 3. Link para o arquivo de imagem maior: ampliacao de galeria, nao informacao -->
<a href="${SITE}/fotos/grande.jpg"><img id="galeria" width="320" height="240" alt="miniatura" src="${SITE}/fotos/peq.png"></a>

<!-- 5. Conteiner com publicacoes de autores DIFERENTES, como o player do YouTube com as sugestoes
     do fim do video (classe ytp-cards-* casa com div[class*="card"]). Cada sugestao tem o proprio
     autor; a imagem solta do conteiner nao tem nenhum. -->
<div class="ytp-cards-teaser player-card">
  <a class="sugestao" href="/watch?v=s1"><img width="320" height="240" alt="sug-a1" src="${SITE}/img/s1.png"><span class="info-author">Canal A</span></a>
  <a class="sugestao" href="/watch?v=s2"><img width="320" height="240" alt="sug-a2" src="${SITE}/img/s2.png"><span class="info-author">Canal A</span></a>
  <a class="sugestao" href="/watch?v=s3"><img width="320" height="240" alt="sug-b1" src="${SITE}/img/s3.png"><span class="info-author">Canal B</span></a>
  <img width="320" height="240" alt="solta" src="${SITE}/img/solta.png">
  <div class="ytp-speedmaster-user-edu"><div class="ytp-speedmaster-label">2x</div></div>
</div>

<!-- 6. Destinos: loja externa com rastreamento, encurtador e link interno -->
<section>
  <a href="https://loja.test/produto?utm_source=ig&utm_medium=post"><img width="320" height="240" alt="loja1" src="${SITE}/img/loja1.png"></a>
  <a href="https://bit.ly/abc123"><img width="320" height="240" alt="curto" src="${SITE}/img/curto.png"></a>
  <a href="/outra-pagina"><img width="320" height="240" alt="interno" src="${SITE}/img/interno.png"></a>
</section>
</body></html>`;

async function main() {
  const { chromium } = loadPlaywright();
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'nx-links-')), {
    executablePath: resolveChromium(),
    headless: true,
    viewport: { width: 1440, height: 900 },
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });

  await ctx.route(`${SITE}/**`, (route) => {
    const url = route.request().url();
    if (/\.(png|jpg)(\?|$)/i.test(url)) {
      const color = url.includes('yt') ? [220, 40, 40] : url.includes('b1') ? [40, 90, 220] : [40, 180, 60];
      return route.fulfill({ status: 200, headers: { 'content-type': 'image/png', 'access-control-allow-origin': '*' }, body: png(320, 240, color) });
    }
    return route.fulfill({ status: 200, contentType: 'text/html', body: HTML });
  });

  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 20000 });

  const page = await ctx.newPage();
  await page.goto(`${SITE}/feed`, { waitUntil: 'load' });
  await page.waitForTimeout(3000);

  const tabId = await sw.evaluate(async () => (await chrome.tabs.query({})).find((t) => t.url?.startsWith('https://nexus-links.test'))?.id);
  await sw.evaluate(async (id) => chrome.tabs.sendMessage(id, { action: 'toggleDock' }), tabId);
  const handle = await page.waitForSelector('#nexus-dock-iframe', { state: 'attached', timeout: 15000 });
  const frame = await handle.contentFrame();
  await page.waitForTimeout(5000);

  // O contexto capturado chega ao background pelo REPORT_MEDIA_ITEMS: globalMediaPool e a fonte
  // da verdade do que a extracao produziu.
  const captured = await sw.evaluate(() => ({
    items: [...globalMediaPool.values()].map((i) => ({ alt: i.alt, src: i.src, contextualData: i.contextualData })),
  }));

  const flatCount = await frame.evaluate(() => document.querySelectorAll('button[aria-label="Ver em tela cheia"]').length);

  // A gaveta de filtros comeca fechada: o chip so existe no DOM depois de abri-la.
  await frame.evaluate(() => {
    const drawer = document.querySelector('button[aria-label="Filtros"]');
    if (drawer) drawer.click();
  });
  await page.waitForTimeout(500);

  const state = await frame.evaluate(() => {
    const chip = document.querySelector('[data-testid="group-by-author"]');
    return {
      groupChip: Boolean(chip),
      groupChipDisabled: chip ? chip.disabled : null,
      groupChipText: chip ? chip.innerText.replace(/\s+/g, ' ').trim() : '',
    };
  });
  state.flatCount = flatCount;

  await page.screenshot({ path: path.join(outDir, 'media-links-plano.png') });

  let grouped = null;
  if (state.groupChip && !state.groupChipDisabled) {
    await frame.evaluate(() => document.querySelector('[data-testid="group-by-author"]').click());
    await page.waitForTimeout(1500);
    grouped = await frame.evaluate(() => ({
      groups: Array.from(document.querySelectorAll('[data-testid="author-group"]')).map((g) => g.innerText.replace(/\s+/g, ' ').trim()),
      ungrouped: document.querySelectorAll('[data-testid="author-group-none"]').length,
      cardsTotal: document.querySelectorAll('button[aria-label="Ver em tela cheia"]').length,
      chipPressed: document.querySelector('[data-testid="group-by-author"]').getAttribute('aria-pressed'),
      headerBoxes: Array.from(document.querySelectorAll('[data-testid="author-group"]')).map((g) => {
        const r = g.getBoundingClientRect();
        const cs = getComputedStyle(g);
        return { w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), display: cs.display, visibility: cs.visibility, opacity: cs.opacity };
      }),
      firstCardAlt: document.querySelector('img[alt]')?.getAttribute('alt') || '',
      cardOrder: Array.from(document.querySelectorAll('[style*="grid"] img[alt]')).map((i) => i.getAttribute('alt')),
    }));
    // O iframe do dock roda em outro processo e, em headless, nem sempre e repintado depois de
    // uma mudanca de estado: sem forcar um reflow, a captura sai com o quadro anterior (ja
    // observado aqui, com o DOM ja agrupado e a imagem ainda plana). Um ajuste de viewport
    // obriga o rasterizador a refazer o quadro.
    await page.setViewportSize({ width: 1441, height: 901 });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(outDir, 'media-links-agrupado.png') });
  }

  // Agrupar por destino: para onde cada midia leva quando clicada.
  let byDestination = null;
  const destChip = await frame.evaluate(() => {
    const c = document.querySelector('[data-testid="group-by-destination"]');
    return c ? { disabled: c.disabled, text: c.innerText.replace(/\s+/g, ' ').trim() } : null;
  });
  if (destChip && !destChip.disabled) {
    await frame.evaluate(() => document.querySelector('[data-testid="group-by-destination"]').click());
    await page.waitForTimeout(1200);
    byDestination = await frame.evaluate(() => ({
      groups: Array.from(document.querySelectorAll('[data-testid="destination-group"]')).map((g) => g.innerText.replace(/\s+/g, ' ').trim()),
      authorHeaders: document.querySelectorAll('[data-testid="author-group"]').length,
      cardsTotal: document.querySelectorAll('button[aria-label="Ver em tela cheia"]').length,
    }));
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(outDir, 'media-links-por-destino.png') });
  }
  const destGroup = (re) => (byDestination?.groups || []).find((g) => re.test(g)) || '';

  const items = (captured && captured.items) || [];
  const byAlt = (alt) => items.find((i) => i.alt === alt);
  const linksOf = (alt) => (byAlt(alt)?.contextualData?.links || []);

  const ytLinks = linksOf('capa do video');
  const galleryLinks = linksOf('miniatura');
  const fulanoItem = byAlt('f1');

  const checks = [
    ['itens capturados com contexto', items.length > 0, `itens=${items.length}`],
    ['imagem-link para o YouTube vira link "self"', ytLinks.some((l) => l.kind === 'self' && l.url.includes('youtube.com/watch')), JSON.stringify(ytLinks)],
    ['link para o arquivo de imagem NAO vira link associado', !galleryLinks.some((l) => /grande\.jpg/i.test(l.url)), JSON.stringify(galleryLinks)],
    ['perfil do autor capturado', Boolean(fulanoItem?.contextualData?.author?.profileUrl?.includes('/user/fulano')), JSON.stringify(fulanoItem?.contextualData?.author || null)],
    ['perfil aparece na lista de links', linksOf('f1').some((l) => l.kind === 'profile'), JSON.stringify(linksOf('f1'))],
    ['javascript: e # filtrados', !items.some((i) => (i.contextualData?.links || []).some((l) => /^javascript:|^#/.test(l.url))), 'ok'],
    ['texto ao redor preenchido', Boolean(fulanoItem?.contextualData?.surroundingText), String(fulanoItem?.contextualData?.surroundingText || '').slice(0, 60)],
    ['controle de agrupar existe', state.groupChip, JSON.stringify(state)],
    ['agrupar reune os 4 itens de Fulano em 1 grupo', Boolean(grouped && grouped.groups.some((g) => /Fulano/i.test(g) && /4 m/i.test(g))), JSON.stringify(grouped?.groups || [])],
    // Conteiner com varios autores (caso do player do YouTube): cada sugestao fica com o proprio autor.
    ['sugestao do Canal A atribuida ao Canal A', byAlt('sug-a1')?.contextualData?.author?.name === 'Canal A', JSON.stringify(byAlt('sug-a1')?.contextualData?.author || null)],
    ['sugestao do Canal B atribuida ao Canal B (nao ao primeiro do conteiner)', byAlt('sug-b1')?.contextualData?.author?.name === 'Canal B', JSON.stringify(byAlt('sug-b1')?.contextualData?.author || null)],
    ['imagem solta no conteiner fica sem autor', !byAlt('solta')?.contextualData?.author, JSON.stringify(byAlt('solta')?.contextualData?.author || null)],
    ['tooltip "2x" do player nunca vira autor', !items.some((i) => /^2x$/i.test(i.contextualData?.author?.name || '')), 'ok'],
    ['Canal A agrupa 2, nao engole o conteiner', Boolean(grouped && grouped.groups.some((g) => /Canal A/.test(g) && /2 m/i.test(g))), JSON.stringify(grouped?.groups || [])],
    ['quatro autores distintos (Fulano, Beltrana, Canal A, Canal B)', Boolean(grouped && grouped.groups.length === 4), JSON.stringify(grouped?.groups || [])],
    ['nada se perde ao agrupar', Boolean(grouped && grouped.cardsTotal === state.flatCount), JSON.stringify({ agrupado: grouped?.cardsTotal, plano: state.flatCount })],
    // Destino
    ['opcao Destino habilitada', Boolean(destChip && !destChip.disabled), JSON.stringify(destChip)],
    ['agrupar por destino troca o agrupamento (sem cabecalhos de autor)', Boolean(byDestination && byDestination.authorHeaders === 0), JSON.stringify(byDestination)],
    ['imagem-link do YouTube no grupo youtube.com', /youtube\.com.*1 m/i.test(destGroup(/youtube\.com/)), destGroup(/youtube\.com/)],
    ['loja externa marcada com rastreamento', /loja\.test.*1 com rastreamento/i.test(destGroup(/loja\.test/)), destGroup(/loja\.test/)],
    ['encurtador em "Link encurtado"', /Link encurtado.*1 m/i.test(destGroup(/Link encurtado/)), destGroup(/Link encurtado/)],
    ['links para o proprio site em "Dentro deste site" (3 sugestoes + 1 interno)', /Dentro deste site.*4 m/i.test(destGroup(/Dentro deste site/)), destGroup(/Dentro deste site/)],
    ['externos antes dos grupos especiais', /youtube\.com|loja\.test/.test((byDestination?.groups || [])[0] || '') && /Sem destino/.test((byDestination?.groups || []).slice(-1)[0] || ''), JSON.stringify(byDestination?.groups || [])],
    ['nada se perde ao agrupar por destino', Boolean(byDestination && byDestination.cardsTotal === state.flatCount), JSON.stringify({ destino: byDestination?.cardsTotal, plano: state.flatCount })],
  ];

  const passed = checks.filter(([, ok]) => ok).length;
  checks.forEach(([name, ok, detail]) => console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${name}${ok ? '' : ` -> ${detail}`}`));

  fs.writeFileSync(
    path.join(outDir, 'media-links-fixture.json'),
    JSON.stringify({ runAt: new Date().toISOString(), checks: checks.map(([n, ok, d]) => ({ n, ok, d })), state, grouped, items: items.map((i) => ({ alt: i.alt, links: i.contextualData?.links, author: i.contextualData?.author })) }, null, 2)
  );

  console.log(`RESULTADO: ${passed} passaram, ${checks.length - passed} falharam`);
  await ctx.close();
  process.exit(passed === checks.length ? 0 : 1);
}

main().catch((err) => {
  console.error('[fixture] erro fatal:', err);
  process.exit(2);
});
