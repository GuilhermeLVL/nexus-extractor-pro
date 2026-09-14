// T1: busca, filtros e paleta de comandos do dock da extensao em paginas reais.
import fs from 'fs';
import { launch, watch, openDock, captureMediaList, baseFilter, codeSearch, intentFormat, countCards, tier, sleep, OUT } from './lib.mjs';

const SITES = [
  { name: 'wikipedia-brasil', url: 'https://pt.wikipedia.org/wiki/Brasil' },
  { name: 'unsplash', url: 'https://unsplash.com/' },
  { name: 'reddit-pics', url: 'https://www.reddit.com/r/pics/' },
];
const only = process.env.SITES ? process.env.SITES.split(',') : null;

function pickWords(list, field) {
  const freq = new Map();
  list.forEach((m) => String(m[field] || '').toLowerCase().split(/[^a-zà-ÿ0-9]+/).filter((w) => w.length >= 5).forEach((w) => freq.set(w, (freq.get(w) || 0) + 1)));
  return [...freq.entries()].sort((a, b) => a[1] - b[1]); // menos frequente primeiro (busca seletiva)
}

async function setSearch(frame, q) {
  const input = frame.locator('input[placeholder^="Pesquisar por título"]');
  await input.fill(q);
  await sleep(500);
  return countCards(frame);
}

async function run() {
  const { context, sw } = await launch();
  const report = { runAt: new Date().toISOString(), sites: [] };
  for (const site of SITES.filter((s) => !only || only.includes(s.name))) {
    const r = { site: site.name, url: site.url, search: [], filters: [], palette: {}, notes: [] };
    report.sites.push(r);
    const page = await context.newPage();
    const log = watch(page);
    try {
      await page.goto(site.url, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await sleep(7000);
      await page.mouse.wheel(0, 1500);
      await sleep(2500);
      r.pageTitle = await page.title();
      const { frame } = await openDock(page, sw, page.url());
      if (!frame) { r.notes.push('dock nao injetado'); continue; }
      const frameLog = { console: [] };
      const list = (await captureMediaList(frame)) || [];
      r.snapshotCount = list.length;
      r.headerCount = await frame.evaluate(() => {
        const s = Array.from(document.querySelectorAll('span.font-mono')).find((x) => /^\d+$/.test(x.textContent.trim()));
        return s ? Number(s.textContent.trim()) : null;
      });
      const base = baseFilter(list);
      r.baseAfterMinSize = base.length;
      r.initialCards = await countCards(frame);
      r.fieldStats = {
        withAlt: base.filter((m) => m.alt).length,
        titleFromPage: base.filter((m) => m.titleFromPage).length,
        withMimeType: base.filter((m) => m.mimeType).length,
        withAiTags: base.filter((m) => m.aiAnalysis?.tags?.length).length,
        withPalette: base.filter((m) => m.aiAnalysis?.palette?.length).length,
        withDims: base.filter((m) => m.width && m.height).length,
        types: base.reduce((a, m) => ((a[m.type] = (a[m.type] || 0) + 1), a), {}),
        pathExtParseable: base.filter((m) => /\.([a-z0-9]{2,5})$/i.test((m.src || '').split(/[?#]/)[0])).length,
        intentFormats: base.reduce((a, m) => { const f = intentFormat(m) || '(desconhecido)'; a[f] = (a[f] || 0) + 1; return a; }, {}),
        svgBySrc: base.filter((m) => /\.svg(\?|#|$)/i.test(m.src || '')).length,
        gifType: base.filter((m) => m.type === 'gif').length,
      };
      r.sampleItems = base.slice(0, 5).map((m) => ({ type: m.type, alt: (m.alt || '').slice(0, 60), title: (m.title || '').slice(0, 60), titleFromPage: m.titleFromPage, w: m.width, h: m.height, srcHost: (() => { try { return new URL(m.src).host; } catch { return m.src?.slice(0, 20); } })(), intentFormat: intentFormat(m) }));

      // Abrir barra de busca
      await frame.locator('button[title="Pesquisar Mídias"]').click();
      await sleep(400);
      const altWords = pickWords(base.filter((m) => m.alt), 'alt');
      const titleWord = (r.pageTitle.toLowerCase().match(/[a-zà-ÿ]{5,}/) || [])[0];
      const dimsItem = base.find((m) => m.width && m.height);
      const queries = [
        ...(altWords.length ? [{ q: altWords[0][0], kind: 'palavra do alt (rara)' }] : []),
        ...(altWords.length > 1 ? [{ q: altWords[altWords.length - 1][0], kind: 'palavra do alt (frequente)' }] : []),
        ...(titleWord ? [{ q: titleWord, kind: 'palavra do titulo da PAGINA' }] : []),
        { q: 'video', kind: 'tipo' }, { q: 'img', kind: 'tipo' }, { q: 'imagem', kind: 'tipo em PT' },
        { q: '4k', kind: 'faixa' }, { q: 'fhd', kind: 'faixa' }, { q: '1080p', kind: 'rotulo do filtro' },
        { q: 'png', kind: 'formato' }, { q: 'jpg', kind: 'formato' }, { q: 'svg', kind: 'formato' }, { q: 'webp', kind: 'formato' },
        ...(dimsItem ? [{ q: `${dimsItem.width}x${dimsItem.height}`, kind: 'WxH' }, { q: `${dimsItem.width} x ${dimsItem.height}`, kind: 'W x H com espacos' }, { q: `${dimsItem.width}×${dimsItem.height}`, kind: 'W×H (sinal de multiplicacao)' }] : []),
        { q: 'xyzzy-inexistente', kind: 'sem correspondencia' },
      ];
      for (const { q, kind } of queries) {
        const ui = await setSearch(frame, q);
        const expectedCode = codeSearch(base, q).length;
        let expectedIntent = null;
        if (kind === 'formato') expectedIntent = base.filter((m) => intentFormat(m) === q).length;
        if (kind.startsWith('palavra')) expectedIntent = base.filter((m) => `${m.alt || ''} ${m.contextualData?.caption || ''}`.toLowerCase().includes(q)).length;
        if (q === 'imagem') expectedIntent = base.filter((m) => m.type === 'img').length;
        if (q === '1080p') expectedIntent = base.filter((m) => tier(m.width, m.height) === 'fhd').length;
        r.search.push({ query: q, kind, uiCards: ui.cards, uiEmptyState: ui.emptyState, expectedByCode: expectedCode, expectedByIntent: expectedIntent, uiMatchesCode: ui.cards === expectedCode });
      }
      await frame.locator('input[placeholder^="Pesquisar por título"]').fill('');
      await sleep(300);
      if (titleWord) {
        await setSearch(frame, titleWord);
        await page.screenshot({ path: `${OUT}/shots/t1-${site.name}-search-titleword.png` });
        await frame.locator('input[placeholder^="Pesquisar por título"]').fill('');
      }
      await sleep(300);

      // Filtros de tipo: pills (>=700px) ou select (<700px)
      r.iframeWidth = await frame.evaluate(() => window.innerWidth);
      r.pillsVisible = await frame.getByRole('button', { name: /^Vídeos/ }).first().isVisible().catch(() => false);
      const select = frame.locator('select').filter({ has: frame.locator('option[value="gif"]') }).first();
      for (const [val, label] of [['video', 'Vídeos'], ['img', 'Imagens'], ['gif', 'SVGs (rotulo)'], ['all', 'Todas']]) {
        if (r.pillsVisible) await frame.getByRole('button', { name: new RegExp(`^${label.split(' ')[0]}`) }).first().click();
        else await select.selectOption(val);
        await sleep(500);
        const ui = await countCards(frame);
        r.filters.push({ filter: `tipo=${val} (${label})`, uiCards: ui.cards, expectedByCode: baseFilter(list, val).length, svgItemsBySrc: val === 'gif' ? r.fieldStats.svgBySrc : undefined });
      }
      // Filtros avancados
      await frame.locator('button[title^="Filtros Inteligentes"]').click();
      await sleep(400);
      for (const [label, fn] of [['4K UHD', (m) => tier(m.width, m.height) === '4k'], ['1080p', (m) => tier(m.width, m.height) === 'fhd'], ['Todas', () => true]]) {
        await frame.getByRole('button', { name: label, exact: true }).first().click();
        await sleep(400);
        const ui = await countCards(frame);
        r.filters.push({ filter: `resolucao=${label}`, uiCards: ui.cards, expectedByCode: base.filter(fn).length });
      }
      await frame.locator('button[title="Azuis"]').click();
      await sleep(400);
      r.filters.push({ filter: 'cor=Azuis', uiCards: (await countCards(frame)).cards, expectedByCode: base.filter((m) => m.aiAnalysis?.palette?.length).length === 0 ? 0 : 'depende de aiAnalysis.palette', itemsWithPalette: r.fieldStats.withPalette });
      await page.screenshot({ path: `${OUT}/shots/t1-${site.name}-filter-cor.png` });
      await frame.locator('button[title="Azuis"]').click();
      await sleep(300);
      await frame.getByRole('button', { name: /Sem Fundo/ }).click();
      await sleep(400);
      r.filters.push({ filter: 'transparente', uiCards: (await countCards(frame)).cards, expectedByCode: base.filter((m) => m.type === 'svg' || /\.png|\.webp/.test((m.src || '').toLowerCase()) || (m.src || '').startsWith('data:image/svg')).length, expectedByIntent_pngWebpSvg: base.filter((m) => ['png', 'webp', 'svg', 'svg+xml'].includes(intentFormat(m))).length });
      await frame.getByRole('button', { name: /Sem Fundo/ }).click();
      await sleep(300);

      // Paleta de comandos
      r.palette.buttonVisible = await frame.locator('button[title^="Paleta de Comandos"]').isVisible().catch(() => false);
      await frame.locator('button[title="Pesquisar Mídias"]').click().catch(() => {}); // fecha a busca
      await frame.locator('button[title="Pesquisar Mídias"]').click().catch(() => {}); // reabre para ter foco no iframe
      await frame.locator('input[placeholder^="Pesquisar por título"]').focus().catch(() => {});
      await page.keyboard.press('Control+k');
      await sleep(1200);
      const palInput = frame.locator('input[placeholder^="Digite um comando"]');
      r.palette.opensWithCtrlK = await palInput.isVisible().catch(() => false);
      if (!r.palette.opensWithCtrlK) {
        // teclado com foco na pagina host (fora do iframe)
        await page.mouse.click(10, 10);
        await page.keyboard.press('Control+k');
        await sleep(1000);
        r.palette.opensWithCtrlKFromHostPage = await palInput.isVisible().catch(() => false);
      }
      if (await palInput.isVisible().catch(() => false)) {
        await palInput.fill('vídeos');
        await sleep(300);
        r.palette.resultsFor_videos = await frame.locator('h4').allInnerTexts().catch(() => []);
        await palInput.press('Enter');
        await sleep(600);
        r.palette.afterVideoFilter = { selectValue: await select.inputValue().catch(() => null), uiCards: (await countCards(frame)).cards, expected: baseFilter(list, 'video').length };
        await page.keyboard.press('Control+k');
        await sleep(800);
        await palInput.fill('vetores');
        await palInput.press('Enter');
        await sleep(600);
        r.palette.afterSvgFilter = { selectValue: await select.inputValue().catch(() => null), uiCards: (await countCards(frame)).cards, itemsWithSvgSrc: r.fieldStats.svgBySrc, itemsTypeSvg: base.filter((m) => m.type === 'svg').length };
        await page.screenshot({ path: `${OUT}/shots/t1-${site.name}-palette-svg.png` });
        await page.keyboard.press('Control+k');
        await sleep(800);
        await palInput.fill('citações');
        await palInput.press('Enter');
        await sleep(2500);
        const body = await frame.locator('body').innerText();
        r.palette.afterQuotesAction = {
          knowledgeQuotesModalVisible: /Descobrir Citações|Pesquisar citação|Wikiquote/i.test(body) && /Pensador|ABNT/i.test(body),
          inspectorResearcherVisible: /Dorks & Consultas Investigativas|Metabusca Reversa & Proveniência/.test(body),
          bodyExcerpt: body.replace(/\s+/g, ' ').slice(0, 300),
        };
        await page.screenshot({ path: `${OUT}/shots/t1-${site.name}-palette-quotes.png` });
      } else {
        await page.screenshot({ path: `${OUT}/shots/t1-${site.name}-palette-not-open.png` });
      }
    } catch (e) {
      r.notes.push(`excecao: ${String(e?.message || e).slice(0, 400)}`);
      await page.screenshot({ path: `${OUT}/shots/t1-${site.name}-erro.png` }).catch(() => {});
    } finally {
      r.console = log.console.slice(0, 25);
      r.network = log.network.slice(0, 25);
      await page.close().catch(() => {});
    }
    console.log(JSON.stringify(r, null, 2));
  }
  fs.writeFileSync(`${OUT}/t1-dock-search.json`, JSON.stringify(report, null, 2));
  await context.close();
}
run().catch((e) => { console.error(e); process.exit(2); });
