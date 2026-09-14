// T2: busca reversa (dossie, inspector, Lens), dorks, Consultar Wikipedia, upload e "Investigar" no dock da extensao.
// v2: aba "Busca" (rotulo curto em 640px), espera pelo conteudo da aba e secoes isoladas (uma falha nao aborta as demais).
import fs from 'fs';
import { launch, watch, openDock, captureMediaList, baseFilter, probeEngineUrl, sleep, OUT } from './lib.mjs';

const SITE = { name: 'wikipedia-machado', url: 'https://pt.wikipedia.org/wiki/Machado_de_Assis' };
const SKIP_UPLOAD = process.env.SKIP_UPLOAD === '1';
const errText = (e) => String(e?.message || e).split('\n')[0].slice(0, 300);

async function dockFrame(page) {
  const h = await page.waitForSelector('#nexus-dock-iframe', { state: 'attached', timeout: 10000 });
  return h.contentFrame();
}
async function readToast(frame, re) {
  return frame.evaluate((src) => {
    const rx = new RegExp(src, 'i');
    return Array.from(document.querySelectorAll('div,span,p')).map((d) => d.innerText || '').find((t) => rx.test(t) && t.length < 260) || null;
  }, re.source);
}

async function run() {
  const { context, sw } = await launch();
  const R = { runAt: new Date().toISOString(), site: SITE, steps: {}, sectionErrors: {} };
  const page = await context.newPage();
  const log = watch(page);
  let tabId;
  let item;
  let df;
  try {
    await page.goto(SITE.url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await sleep(6000);
    const opened = await openDock(page, sw, page.url());
    tabId = opened.tabId;
    const list = (await captureMediaList(opened.frame)) || [];
    const base = baseFilter(list).filter((m) => m.type === 'img' && /^https?:/.test(m.src));
    item = base.find((m) => /upload\.wikimedia\.org/.test(m.src) && m.alt && (m.width || 0) >= 200)
      || base.find((m) => /upload\.wikimedia\.org/.test(m.src) && (m.width || 0) >= 200)
      || base.find((m) => m.alt) || base[0];
    R.steps.itemUnderTest = { src: item?.src, alt: item?.alt, title: item?.title, titleFromPage: item?.titleFromPage, w: item?.width, h: item?.height };
  } catch (e) {
    R.sectionErrors.setup = errText(e);
  }

  // ---------- A. Dossie -> aba Busca Reversa ----------
  const A = (R.steps.dossierReverseTab = {});
  try {
    await sw.evaluate(async ({ id, src }) => chrome.tabs.sendMessage(id, { action: 'NEXUS_CONTEXT_INSPECT_IMAGE', src }), { id: tabId, src: item.src });
    df = await dockFrame(page);
    A.opened = await df.getByText('Nexus Intelligence Suite').first().waitFor({ timeout: 20000 }).then(() => true).catch(() => false);
    A.tabLabels = await df.evaluate(() => Array.from(document.querySelectorAll('[role="tab"], button')).map((b) => b.innerText.trim()).filter((t) => /^(Busca|Busca Reversa|Dossie.*|Coment.*|C)$/.test(t)));
    const tab = df.getByRole('tab', { name: /^Busca( Reversa)?$/ }).or(df.getByRole('button', { name: /^Busca( Reversa)?$/ })).first();
    await tab.click({ timeout: 10000 });
    A.reverseContentVisible = await df.getByText('Motores de busca visual').first().waitFor({ timeout: 45000 }).then(() => true).catch(() => false);
    A.links = await df.evaluate(() => Array.from(document.querySelectorAll('a[href]'))
      .filter((a) => /lens\.google|tineye|yandex|bing\.com/.test(a.href))
      .map((a) => ({ label: a.innerText.split('\n')[0].trim(), href: a.href })));
    A.uploadButtonEnabled = await df.getByRole('button', { name: /Enviar arquivo para TinEye/ }).isEnabled().catch(() => null);
    A.aiLabel = await readToast(df, /Somente evidencias \(sem IA\)|Evidencias \+/);
    await page.screenshot({ path: `${OUT}/shots/t2-dossier-reverse-tab.png` });
  } catch (e) {
    R.sectionErrors.dossierReverseTab = errText(e);
    await page.screenshot({ path: `${OUT}/shots/t2-dossier-reverse-tab-erro.png` }).catch(() => {});
  }

  // ---------- A2. Consultar Wikipedia (UI) ----------
  const C = (R.steps.consultarWikipedia = []);
  try {
    const wikiInput = df.locator('input[placeholder^="Nome de pessoa, obra"]');
    for (const q of ['Machado de Assis', 'Einstein imaginação']) {
      const rec = { query: q };
      try {
        await wikiInput.fill(q, { timeout: 10000 });
        const [resp] = await Promise.all([
          page.waitForResponse((r) => r.url().includes('/api/osint/search-knowledge'), { timeout: 30000 }).catch(() => null),
          df.getByRole('button', { name: /^Consultar$/ }).click(),
        ]);
        rec.requestSeenFromPage = Boolean(resp);
        rec.httpStatus = resp ? resp.status() : null;
        await sleep(2000);
        Object.assign(rec, await df.evaluate(() => {
          const a = Array.from(document.querySelectorAll('a')).find((x) => /Abrir artigo/.test(x.innerText));
          return { article: a ? a.parentElement?.querySelector('h4')?.innerText || null : null, href: a?.href || null };
        }));
        rec.toast = await readToast(df, /Artigo encontrado|Nenhum artigo|Consulta falhou|inacessivel/);
      } catch (e) {
        rec.exception = errText(e);
      }
      C.push(rec);
    }
    await page.screenshot({ path: `${OUT}/shots/t2-consultar-wikipedia.png` });
    // Servidor "offline": abortar a rota e observar a mensagem
    await context.route('**/api/osint/search-knowledge', (route) => route.abort('connectionrefused'));
    await wikiInput.fill('Machado de Assis');
    await df.getByRole('button', { name: /^Consultar$/ }).click();
    await sleep(2000);
    R.steps.consultarServerOffline = await readToast(df, /inacessivel|falhou/);
    await page.screenshot({ path: `${OUT}/shots/t2-consultar-offline.png` });
    await context.unroute('**/api/osint/search-knowledge');
  } catch (e) {
    R.sectionErrors.consultar = errText(e);
  }

  // ---------- A3. Validar links de busca reversa no buscador real ----------
  A.engineProbes = [];
  try {
    for (const l of A.links || []) A.engineProbes.push({ label: l.label, ...(await probeEngineUrl(context, l.href, `t2-engine-dossier-${l.label.replace(/\W+/g, '_')}`)) });
  } catch (e) {
    R.sectionErrors.engineProbes = errText(e);
  }

  // ---------- B. Upload reverse search (botao do dossie) ----------
  if (!SKIP_UPLOAD) {
    const B = (R.steps.uploadReverse = {});
    try {
      const before = new Set(context.pages());
      await df.getByRole('button', { name: /Enviar arquivo para TinEye/ }).click({ timeout: 10000 });
      await sleep(25000);
      B.message = await df.evaluate(() => Array.from(document.querySelectorAll('p')).map((p) => p.innerText).find((t) => /Abertas|Falha/.test(t)) || null);
      B.stored = await sw.evaluate(async () => {
        const all = await chrome.storage.local.get(null);
        return Object.fromEntries(Object.entries(all).filter(([k]) => k.startsWith('nexus_upload_result_')));
      });
      B.tabs = [];
      for (const p of context.pages().filter((x) => !before.has(x))) {
        const u = p.url();
        const eng = /tineye/.test(u) ? 'tineye' : /baidu/.test(u) ? 'baidu' : /lenso/.test(u) ? 'lenso' : u.slice(0, 40);
        B.tabs.push({ engine: eng, finalUrl: u, title: await p.title().catch(() => ''), excerpt: (await p.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 250) });
        await p.screenshot({ path: `${OUT}/shots/t2-upload-${eng.replace(/\W+/g, '_')}.png` }).catch(() => {});
        await p.close().catch(() => {});
      }
    } catch (e) {
      R.sectionErrors.uploadReverse = errText(e);
    }
  }
  try {
    await df.locator('body').press('Escape');
    await sleep(800);
  } catch {
    // modal ja fechado
  }

  // ---------- C. Inspector (researcher): dorks + metabusca ----------
  const I = (R.steps.inspectorResearcher = {});
  try {
    const f2 = await dockFrame(page);
    await f2.locator('button[title="Pesquisar Mídias"]').click();
    await f2.locator('input[placeholder^="Pesquisar por título"]').focus();
    await page.keyboard.press('Control+k');
    await sleep(1000);
    const pal = f2.locator('input[placeholder^="Digite um comando"]');
    I.paletteOpened = await pal.isVisible();
    await pal.fill('Busca & OSINT');
    await pal.press('Enter');
    await sleep(600);
    await page.keyboard.press('Control+k');
    await sleep(800);
    await pal.fill('citações');
    await pal.press('Enter');
    await sleep(2500);
    I.inspectorItemTitle = await f2.evaluate(() => document.querySelector('h3, h4')?.innerText || null);
    I.dorks = await f2.evaluate(() => Array.from(document.querySelectorAll('a[title="Abrir busca"]')).map((a) => {
      const row = a.parentElement?.parentElement;
      const spans = row ? row.querySelectorAll('span') : [];
      return { label: spans[0]?.innerText || null, query: spans[1]?.innerText || null, href: a.href };
    }));
    I.reverseLinks = await f2.evaluate(() => Array.from(document.querySelectorAll('a[href]')).filter((a) => /lens\.google|tineye|yandex|web\.archive/.test(a.href)).map((a) => ({ label: a.innerText.trim(), href: a.href })));
    await page.screenshot({ path: `${OUT}/shots/t2-inspector-researcher.png` });
    I.probes = [];
    for (const d of [...(I.dorks || []), ...(I.reverseLinks || []).filter((l) => /tineye|archive/.test(l.href))]) {
      I.probes.push({ label: d.label, ...(await probeEngineUrl(context, d.href, `t2-inspector-${String(d.label || 'x').replace(/\W+/g, '_').slice(0, 30)}`)) });
    }
    await page.keyboard.press('Escape');
  } catch (e) {
    R.sectionErrors.inspectorResearcher = errText(e);
  }

  // ---------- D. Lens panel (content.js) ----------
  const L = (R.steps.lensPanel = {});
  try {
    L.activated = await sw.evaluate(async ({ id, src }) => chrome.tabs.sendMessage(id, { action: 'ACTIVATE_NEXUS_LENS', mediaUrl: src }), { id: tabId, src: item.src }).then((r) => r?.success ?? r).catch((e) => String(e));
    const btn = page.locator('#nexus-lens-host .nexus-btn-primary');
    L.actionsVisible = await btn.first().waitFor({ timeout: 10000 }).then(() => true).catch(() => false);
    if (L.actionsVisible) {
      await btn.first().click();
      const deadline = Date.now() + 60000;
      let text = '';
      while (Date.now() < deadline) {
        text = (await page.locator('#nexus-lens-host #nexus-dossier-body').innerText().catch(() => '')).trim();
        if (text && !/Investigando proveni/.test(text)) break;
        await sleep(500);
      }
      L.bodyExcerpt = text.replace(/\s+/g, ' ').slice(0, 400);
      L.links = await page.locator('#nexus-lens-host a[href]').evaluateAll((as) => as.map((a) => ({ label: a.textContent.trim(), href: a.href })));
      L.uploadButton = await page.locator('#nexus-lens-host [data-nexus-upload-search]').count();
      await page.screenshot({ path: `${OUT}/shots/t2-lens-panel.png` });
      L.probes = [];
      for (const l of (L.links || []).filter((x) => /lens\.google|yandex/.test(x.href))) {
        L.probes.push({ label: l.label, ...(await probeEngineUrl(context, l.href, `t2-lens-${l.label.replace(/\W+/g, '_')}`)) });
      }
    }
  } catch (e) {
    R.sectionErrors.lensPanel = errText(e);
  }

  // ---------- E. Botoes inline "Busca Web" sobre imagens ----------
  const W = (R.steps.inlineBuscaWeb = {});
  try {
    await page.keyboard.press('Escape');
    const target = page.locator(`img[src="${item.src}"]`).first();
    await target.scrollIntoViewIfNeeded().catch(() => {});
    await target.hover().catch(() => {});
    await sleep(1200);
    W.buttons = await page.locator('.nexus-inline-act-btn').allInnerTexts().catch(() => []);
    W.buttonsCount = W.buttons.length;
  } catch (e) {
    R.sectionErrors.inlineBuscaWeb = errText(e);
  }

  // ---------- F. Painel "Dossie de Investigacao" -> Investigar ----------
  const S = (R.steps.sidePanelInvestigar = {});
  try {
    const f3 = await dockFrame(page);
    const dossTab = f3.getByRole('button', { name: /Dossie de Investigacao/ });
    S.tabExists = (await dossTab.count()) > 0;
    await dossTab.first().click();
    await f3.getByRole('button', { name: /Capturar Pagina/ }).click();
    await sleep(3000);
    await f3.getByRole('button', { name: /^Investigar$/ }).first().click();
    await f3.locator('input[placeholder^="Ex: Quais riscos"]').fill('Em que ano Machado de Assis nasceu?');
    S.submitEnabled = await f3.getByRole('button', { name: /Submeter Pergunta Pericial/ }).isEnabled();
    if (S.submitEnabled) {
      await f3.getByRole('button', { name: /Submeter Pergunta Pericial/ }).click();
      const deadline = Date.now() + 45000;
      let t = '';
      while (Date.now() < deadline) {
        t = await f3.evaluate(() => Array.from(document.querySelectorAll('div.animate-fadeIn span')).map((s) => s.innerText).join(' | '));
        if (t) break;
        await sleep(300);
      }
      S.toast = t;
      S.analysesCounter = await f3.getByText(/Consultas Realizadas \(\d+\)/).first().innerText().catch(() => null);
    }
    await page.screenshot({ path: `${OUT}/shots/t2-sidepanel-investigar.png` });
  } catch (e) {
    R.sectionErrors.sidePanelInvestigar = errText(e);
  }

  R.console = log.console.filter((c) => !/ResourceLoader|Codex|mediawiki/.test(c)).slice(0, 40);
  R.network = log.network.slice(0, 40);
  fs.writeFileSync(`${OUT}/t2-reverse.json`, JSON.stringify(R, null, 2));
  console.log(JSON.stringify(R, null, 2));
  await context.close();
}
run();
