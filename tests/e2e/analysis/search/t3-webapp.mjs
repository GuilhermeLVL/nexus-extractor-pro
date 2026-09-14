// T3: web app (http://localhost:3008) — busca/filtros do dock do simulador, paleta, dossie, Consultar.
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { baseFilter, codeSearch, intentFormat, sleep, OUT, watch, probeEngineUrl } from './lib.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(path.join(process.env.APPDATA, 'npm/node_modules/@playwright/mcp/node_modules/playwright'));

async function readDockMediaList(page) {
  return page.evaluate(() => {
    const btn = document.querySelector('button[title="Pesquisar Mídias"]');
    if (!btn) return null;
    const key = Object.keys(btn).find((k) => k.startsWith('__reactFiber$'));
    let f = btn[key];
    while (f) {
      if (f.memoizedProps && Array.isArray(f.memoizedProps.mediaList)) {
        return f.memoizedProps.mediaList.map((m) => ({ type: m.type, src: m.src, alt: m.alt, title: m.title, width: m.width, height: m.height, mimeType: m.mimeType, aiAnalysis: m.aiAnalysis }));
      }
      f = f.return;
    }
    return null;
  });
}
const cards = (page) => page.evaluate(() => {
  const btn = document.querySelector('button[title="Pesquisar Mídias"]');
  const dock = btn?.closest('div.z-40') || document;
  const grid = dock.querySelector('div[style*="grid-template-columns"]');
  return { cards: grid ? grid.children.length : 0, emptyState: /Nenhuma mídia encontrada com o filtro atual/.test(dock.innerText) };
});

async function run() {
  const browser = await chromium.launch({ executablePath: path.join(process.env.LOCALAPPDATA, 'ms-playwright/chromium-1234/chrome-win64/chrome.exe'), headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'pt-BR' });
  const page = await context.newPage();
  const log = watch(page);
  const R = { runAt: new Date().toISOString(), search: [], palette: {}, dossier: {}, notes: [] };
  try {
    await page.goto('http://localhost:3008/', { waitUntil: 'networkidle', timeout: 60000 });
    await sleep(2000);
    const searchBtn = page.locator('button[title="Pesquisar Mídias"]').first();
    R.dockSearchButtonCount = await page.locator('button[title="Pesquisar Mídias"]').count();
    if (!R.dockSearchButtonCount) {
      // dock pode estar fechado: procurar botao que abre
      R.notes.push('botao de busca do dock nao encontrado na carga inicial');
    }
    await searchBtn.scrollIntoViewIfNeeded();
    await sleep(1000);
    const list = (await readDockMediaList(page)) || [];
    R.mediaListCount = list.length;
    const base = baseFilter(list);
    R.baseCount = base.length;
    R.fieldStats = { withAlt: base.filter((m) => m.alt).length, withMime: base.filter((m) => m.mimeType).length, withTags: base.filter((m) => m.aiAnalysis?.tags?.length).length, formats: base.reduce((a, m) => { const f = intentFormat(m) || '(desconhecido)'; a[f] = (a[f] || 0) + 1; return a; }, {}) };
    R.initial = await cards(page);
    await searchBtn.click();
    await sleep(300);
    const input = page.locator('input[placeholder^="Pesquisar por título"]').first();
    const d = base.find((m) => m.width && m.height);
    const qs = ['neon', 'montanhas', 'video', 'img', 'jpg', 'png', '4k', 'hd', d ? `${d.width}x${d.height}` : null, 'xyzzy'].filter(Boolean);
    for (const q of qs) {
      await input.fill(q);
      await sleep(400);
      const ui = await cards(page);
      R.search.push({ query: q, uiCards: ui.cards, emptyState: ui.emptyState, expectedByCode: codeSearch(base, q).length, expectedByIntentFormat: ['jpg', 'png'].includes(q) ? base.filter((m) => intentFormat(m) === q).length : undefined, match: ui.cards === codeSearch(base, q).length });
    }
    await input.fill('neon');
    await sleep(300);
    await page.screenshot({ path: `${OUT}/shots/t3-web-search-neon.png` });
    await input.fill('');

    // Paleta
    R.palette.buttonVisible = await page.locator('button[title^="Paleta de Comandos"]').first().isVisible().catch(() => false);
    await page.keyboard.press('Control+k');
    await sleep(1000);
    const pal = page.locator('input[placeholder^="Digite um comando"]');
    R.palette.opensWithCtrlK = await pal.isVisible().catch(() => false);
    if (R.palette.opensWithCtrlK) {
      await pal.fill('vídeos');
      await pal.press('Enter');
      await sleep(500);
      R.palette.afterVideo = { ...(await cards(page)), expected: baseFilter(list, 'video').length };
      await page.keyboard.press('Control+k');
      await sleep(600);
      await pal.fill('vetores');
      await pal.press('Enter');
      await sleep(500);
      R.palette.afterSvg = await cards(page);
      await page.keyboard.press('Control+k');
      await sleep(600);
      await pal.fill('citações');
      await pal.press('Enter');
      await sleep(1500);
      const body = await page.locator('body').innerText();
      R.palette.afterQuotes = { quotesModal: /Pensador|ABNT/.test(body) && /Wikiquote/.test(body) && /buscar cita|pesquisar cita/i.test(body), inspectorResearcher: /Dorks & Consultas Investigativas/.test(body) };
      await page.screenshot({ path: `${OUT}/shots/t3-web-palette-quotes.png` });
      await page.keyboard.press('Escape');
      await sleep(400);
      // restaurar filtro "Todas"
      await page.keyboard.press('Control+k');
      await sleep(400);
    }
    await page.keyboard.press('Escape');

    // Dossie a partir do botao "Dossiê SHA-256"
    const dosBtn = page.getByRole('button', { name: /Dossiê SHA-256/ });
    await dosBtn.scrollIntoViewIfNeeded();
    await dosBtn.click();
    await sleep(15000);
    await page.getByRole('tab', { name: /Busca Reversa/ }).click().catch(async () => page.getByRole('button', { name: /Busca Reversa/ }).first().click().catch(() => {}));
    await sleep(1000);
    R.dossier.links = await page.evaluate(() => Array.from(document.querySelectorAll('a[href]')).filter((a) => /lens\.google|tineye|yandex|bing\.com\/images/.test(a.href)).map((a) => ({ label: a.innerText.split('\n')[0], href: a.href })));
    R.dossier.uploadButtonEnabled = await page.getByRole('button', { name: /Enviar arquivo para TinEye/ }).isEnabled().catch(() => null);
    R.dossier.uploadHint = await page.getByText(/apenas na extensao/).first().innerText().catch(() => null);
    const wi = page.locator('input[placeholder^="Nome de pessoa, obra"]');
    if (await wi.count()) {
      await wi.fill('Machado de Assis');
      await page.getByRole('button', { name: /^Consultar$/ }).click();
      await sleep(4000);
      R.dossier.consultar = await page.evaluate(() => { const a = Array.from(document.querySelectorAll('a')).find((x) => /Abrir artigo/.test(x.innerText)); return a ? { href: a.href, title: a.closest('div')?.parentElement?.querySelector('h4')?.innerText } : null; });
    }
    await page.screenshot({ path: `${OUT}/shots/t3-web-dossier-reverse.png` });
    R.dossier.aiNotice = (await page.locator('body').innerText()).match(/IA nao utilizada[^\n]*|GEMINI_API_KEY[^\n]*|sem nenhuma chave[^\n]*/gi)?.slice(0, 3) || [];
    // Validar um link (Bing) do web app, pois a URL e do Unsplash com querystring
    const bing = R.dossier.links.find((l) => /bing/.test(l.href));
    if (bing) R.dossier.bingProbe = await probeEngineUrl(context, bing.href, 't3-web-engine-bing');
  } catch (e) {
    R.exception = String(e?.stack || e).slice(0, 800);
    await page.screenshot({ path: `${OUT}/shots/t3-erro.png` }).catch(() => {});
  } finally {
    R.console = log.console.slice(0, 30);
    R.network = log.network.slice(0, 30);
    fs.writeFileSync(`${OUT}/t3-webapp.json`, JSON.stringify(R, null, 2));
    console.log(JSON.stringify(R, null, 2));
    await browser.close();
  }
}
run();
