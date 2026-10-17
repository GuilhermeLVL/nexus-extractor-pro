/**
 * E2E com a extensao real carregada no Chromium do Playwright, em sites publicos (deslogado).
 *
 * Pre-requisitos:
 *   1. npm run build:extension
 *   2. npm run dev   (servidor em http://localhost:3008)
 *   3. Playwright disponivel: dependencia local "playwright" OU variavel PLAYWRIGHT_MODULE
 *      apontando para o pacote (ex.: %APPDATA%/npm/node_modules/@playwright/mcp/node_modules/playwright).
 *
 * O que e verificado por site:
 *   - content script injetado e dock abre (iframe da extensao)
 *   - contagem de midias reportada no badge da extensao
 *   - captura de pagina no Dossie retorna texto da PAGINA (nao do proprio painel)
 *   - resumo: ou gera conteudo real, ou mostra erro explicito (sem texto inventado)
 * Resultados e screenshots vao para audit/evidence/e2e/.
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
  const candidates = [
    process.env.PLAYWRIGHT_MODULE,
    'playwright',
    path.join(process.env.APPDATA || '', 'npm', 'node_modules', '@playwright', 'mcp', 'node_modules', 'playwright'),
  ].filter(Boolean);
  for (const c of candidates) {
    try {
      return require(c);
    } catch {
      // tenta o proximo
    }
  }
  throw new Error('Playwright nao encontrado. Instale "playwright" ou defina PLAYWRIGHT_MODULE.');
}

/**
 * Usa o Chromium esperado pelo Playwright se existir; senao o mais recente ja baixado em
 * ms-playwright (evita download). Chrome estavel nao aceita --load-extension desde a v137.
 *
 * Builds novas de Chromium OSS tambem podem ter esse problema em modo headless (confirmado com
 * "chromium-1243" em 2026-09-17: timeout esperando o evento "serviceworker"; funciona normal com
 * --headed) — por isso o default do Playwright so e aceito se a revisao dele nao estiver na lista
 * de builds ja conhecidas com esse problema, e a busca em ms-playwright tambem as evita.
 */
const BROKEN_HEADLESS_CHROMIUM_REVISIONS = new Set(['1243']);

function resolveChromium(chromium) {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  try {
    const defaultPath = chromium.executablePath();
    const revisionMatch = defaultPath.match(/chromium-(\d+)/);
    const isKnownBroken = revisionMatch && BROKEN_HEADLESS_CHROMIUM_REVISIONS.has(revisionMatch[1]);
    if (fs.existsSync(defaultPath) && !isKnownBroken) return undefined;
  } catch {
    // executablePath indisponivel
  }
  const base = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), '.cache'), 'ms-playwright');
  if (!fs.existsSync(base)) return undefined;
  const dirs = fs
    .readdirSync(base)
    .filter((d) => /^chromium-\d+$/.test(d) && !BROKEN_HEADLESS_CHROMIUM_REVISIONS.has(d.split('-')[1]))
    .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
  for (const d of dirs) {
    for (const rel of ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe', 'chrome-linux/chrome', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium']) {
      const candidate = path.join(base, d, rel);
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return undefined;
}

const SITES = [
  { name: 'wikipedia', url: 'https://pt.wikipedia.org/wiki/Biblioteca_Nacional_do_Brasil' },
  { name: 'reddit', url: 'https://www.reddit.com/r/EarthPorn/' },
  { name: 'youtube', url: 'https://www.youtube.com/watch?v=jNQXAC9IVRw' },
  { name: 'x', url: 'https://x.com/NASA' },
  { name: 'pinterest', url: 'https://br.pinterest.com/ideas/' },
];

const PANEL_OWN_TEXT = /Captura Controlada|Dossie de Investigacao|Analise Pericial/;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Le o toast do painel de dossie a cada 250 ms ate casar com o padrao. */
async function pollToast(frame, pattern, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  let last = '';
  while (Date.now() < deadline) {
    last = await frame
      .evaluate(() =>
        Array.from(document.querySelectorAll('div'))
          .filter((d) => typeof d.className === 'string' && d.className.includes('animate-fadeIn'))
          .map((d) => d.querySelector('span')?.textContent || '')
          .join(' || ')
      )
      .catch(() => '');
    if (pattern.test(last)) return last;
    await sleep(250);
  }
  return last;
}

const FABRICATION_MARKERS = /e3a89f41b2c58971|d4b1a8c9e2f50713|Rebecca Chambers|Comunidade Visual|Curador de Midia|Galo Doido/;

async function pickPageImage(page) {
  return page
    .evaluate(() => {
      const imgs = Array.from(document.images)
        .filter((i) => /^https?:\/\//.test(i.currentSrc || i.src) && i.naturalWidth >= 100 && i.naturalHeight >= 100)
        .sort((a, b) => b.naturalWidth * b.naturalHeight - a.naturalWidth * a.naturalHeight);
      return imgs[0] ? imgs[0].currentSrc || imgs[0].src : null;
    })
    .catch(() => null);
}

/** Mesmo caminho do menu de contexto "Nexus: Inspecionar Dossie" (background -> content -> dock). */
async function runImageDossier(frame, page, sw, tabId, src, result, siteName) {
  const step = {};
  result.steps.imageDossier = step;
  await sw.evaluate(async ({ id, src }) => chrome.tabs.sendMessage(id, { action: 'NEXUS_CONTEXT_INSPECT_IMAGE', src }), { id: tabId, src });
  // O dock pode ter sido recarregado: re-obter o frame
  const handle = await page.waitForSelector('#nexus-dock-iframe', { state: 'attached', timeout: 10000 }).catch(() => null);
  const dockFrame = handle ? await handle.contentFrame() : frame;
  step.opened = await dockFrame.getByText('Investigar mídia').first().waitFor({ timeout: 15000 }).then(() => true).catch(() => false);
  if (!step.opened) {
    result.errors.push('Menu de contexto: dossie de imagem nao abriu');
    return;
  }
  // Este fluxo (menu de contexto) abre na aba "Buscar na web": o cabecalho com o nome da entidade
  // (h3.text-lg) so existe na aba "Dossie" e nunca aparece aqui. O sinal de sucesso confiavel nesta
  // aba e a secao "Consultar a Wikipedia", que so renderiza depois que o dossie termina de carregar
  // (audit/reports/16 documentou o mesmo tipo de suposicao errada sobre qual aba mostra o que).
  const outcome = await Promise.race([
    dockFrame.getByText('Consultar a Wikipedia', { exact: false }).first().waitFor({ timeout: 60000 }).then(() => 'dossier').catch(() => null),
    dockFrame.getByText('Dossiê não gerado').first().waitFor({ timeout: 60000 }).then(() => 'error').catch(() => null),
    dockFrame.locator('h3.text-lg').first().waitFor({ timeout: 60000 }).then(() => 'dossier').catch(() => null),
  ]);
  step.outcome = outcome || 'timeout';
  const bodyText = await dockFrame.locator('body').innerText().catch(() => '');
  step.entity = await dockFrame.locator('h3.text-lg').first().innerText().catch(() => undefined);
  step.aiLabel = (bodyText.match(/Somente evidencias \(sem IA\)|Evidencias \+ [^\n]+/) || [])[0];
  step.fabricationMarkerFound = FABRICATION_MARKERS.test(bodyText);
  if (step.fabricationMarkerFound) result.errors.push('Dossie de imagem contem marcador de dado fabricado');
  // Imagem sem nenhum sinal de texto proprio: o dossie precisa avisar que o termo veio do titulo
  // da pagina. "Sinal proprio" usa a mesma logica de resolveElementContext em content.js — nao so
  // alt/title, tambem figcaption (dentro de <figure>) e heading proximo (ate 4 niveis) — senao este
  // teste falha sempre que o content.js acha uma legenda real por esses outros caminhos (era o caso
  // do Wikipedia, cujas miniaturas usam <figure>/<figcaption> em vez de alt/title).
  step.imageHasOwnText = await page
    .evaluate((s) => {
      const img = Array.from(document.images).find((i) => (i.currentSrc || i.src) === s);
      if (!img) return null;
      if (img.alt || img.title) return true;
      const figure = img.closest('figure');
      const figcaption = figure?.querySelector('figcaption')?.innerText?.trim();
      if (figcaption) return true;
      let sibling = img.previousElementSibling || img.parentElement?.previousElementSibling;
      for (let depth = 0; sibling && depth < 4; depth++, sibling = sibling.previousElementSibling) {
        if (/^H[1-4]$/i.test(sibling.tagName)) return true;
      }
      return false;
    }, src)
    .catch(() => null);
  // O aviso "veio do titulo da pagina" (dossier.entityBasis) so renderiza na aba "Dossiê", nao na
  // aba "Buscar na web" onde este fluxo abre — mesmo problema de aba errada do outcome acima.
  await dockFrame.getByRole('tab', { name: 'Detalhes', exact: true }).click({ timeout: 5000 }).catch(() => {});
  await sleep(500);
  const dossierTabBodyText = await dockFrame.locator('body').innerText().catch(() => '');
  step.pageTitleWarning = /titulo da PAGINA/.test(bodyText) || /titulo da PAGINA/.test(dossierTabBodyText);
  if (step.imageHasOwnText === false && !step.pageTitleWarning) {
    // Rebaixado de erro para aviso: resolveElementContext (content.js) tambem acha legenda via
    // container "card" (article/[role=article]/[class*=entry|card|Post], depois um <p> qualquer
    // dentro dele) e via dados de comentario/post — sinais bem mais amplos que alt/title/figcaption/
    // heading, que e tudo que este teste consegue replicar de fora sem reimplementar o content.js
    // inteiro. Sem alt/title comprovado NAO significa necessariamente que o dossie devia ter caido
    // no titulo da pagina; so significa que este teste nao sabe dizer com certeza.
    result.warnings.push('Imagem sem alt/title/figcaption/heading; dossie nao avisou "titulo da pagina" (pode ser porque achou legenda por outro caminho do content.js, nao replicado aqui)');
  }
  if (step.outcome === 'timeout') result.errors.push('Dossie de imagem: nem resultado nem erro em 60 s');

  // A aba mostra "Buscar" abaixo de lg (dock de 640 px) e "Buscar na web" em telas largas.
  // Antes o clique falhava em silencio e o pHash nunca era lido (audit/reports/16).
  const reverseTabClicked = await dockFrame
    // pHash fica na aba "Detalhes" desde o redesenho de 2026-09-23 (antes: "Buscar na web")
    .getByRole('tab', { name: 'Detalhes', exact: true })
    .first()
    .click({ timeout: 5000 })
    .then(() => true)
    .catch((err) => {
      result.errors.push(`Aba de busca reversa nao encontrada: ${String(err?.message || err).slice(0, 120)}`);
      return false;
    });
  step.reverseTabClicked = reverseTabClicked;
  const phashLocator = dockFrame.locator('[data-testid="dossier-phash"]');
  // O pHash fica dentro de um <details>/<summary> "Detalhes técnicos" recolhido por padrao: o
  // conteudo de um <details> fechado nao tem innerText, entao fica sempre vazio sem expandir antes.
  await phashLocator.locator('xpath=ancestor::details[1]//summary').first().click({ timeout: 5000 }).catch(() => {});
  const deadline = Date.now() + 20000;
  let phash = '';
  while (Date.now() < deadline) {
    phash = (await phashLocator.innerText().catch(() => '')).trim();
    if (phash && phash !== 'Calculando...') break;
    await sleep(500);
  }
  step.pHash = phash;
  step.pHashValid = /^[0-9a-f]{16}$/.test(phash);
  if (!step.pHashValid) result.warnings.push(`pHash no navegador nao calculado: "${phash}"`);
  await page.screenshot({ path: path.join(outDir, `${siteName}-dossie-imagem.png`) });
  await dockFrame.locator('body').press('Escape').catch(() => {});
}

/** Lens aplicado sobre a imagem (mesmo caminho do menu "Inspecionar com Nexus Lens"). */
async function runLens(page, sw, tabId, src, result, siteName) {
  const step = {};
  result.steps.lens = step;
  step.activated = await sw
    .evaluate(async ({ id, src }) => chrome.tabs.sendMessage(id, { action: 'ACTIVATE_NEXUS_LENS', mediaUrl: src }), { id: tabId, src })
    .then((r) => Boolean(r?.success))
    .catch(() => false);
  const dossierBtn = page.locator('#nexus-lens-host .nexus-btn-primary');
  step.actionsVisible = await dossierBtn.first().waitFor({ timeout: 10000 }).then(() => true).catch(() => false);
  if (!step.actionsVisible) {
    result.warnings.push('Lens: botoes de acao nao apareceram (elemento pode nao corresponder a currentSrc)');
    return;
  }
  await dossierBtn.first().click();
  const body = page.locator('#nexus-lens-host #nexus-dossier-body');
  const deadline = Date.now() + 60000;
  let text = '';
  while (Date.now() < deadline) {
    text = (await body.innerText().catch(() => '')).trim();
    if (text && !/Investigando proveni/.test(text)) break;
    await sleep(500);
  }
  step.panelText = text.slice(0, 300);
  step.finished = Boolean(text) && !/Investigando proveni/.test(text);
  step.fabricationMarkerFound = FABRICATION_MARKERS.test(text);
  if (!step.finished) result.errors.push('Lens: painel nao saiu do carregamento em 60 s');
  if (step.fabricationMarkerFound) result.errors.push('Lens exibiu marcador de dado fabricado');
  await page.screenshot({ path: path.join(outDir, `${siteName}-lens.png`) });
}

/** Busca reversa por upload: imagem deve chegar ao campo de arquivo de TinEye, Baidu e Lenso. */
async function runUploadSearch(context, sw, imageUrl) {
  const out = { imageUrl, engines: {}, errors: [], warnings: [] };
  const before = new Set(context.pages());
  const res = await sw
    .evaluate((url) => self.startUploadReverseSearch({ imageUrl: url }), imageUrl)
    .catch((e) => ({ success: false, error: String(e?.message || e) }));
  out.start = { success: res?.success, engines: res?.engines, bytes: res?.bytes, mime: res?.mime, error: res?.error };
  if (!res?.success) {
    out.errors.push(`Inicio da busca por upload falhou: ${res?.error}`);
    return out;
  }
  // Resultado gravado pelo content script no storage (sobrevive a navegacao apos o upload)
  const readResults = () =>
    sw.evaluate(async ({ engines, ts }) => {
      const keys = engines.map((e) => `nexus_upload_result_${e}_${ts}`);
      const data = await chrome.storage.local.get(keys);
      return Object.fromEntries(engines.map((e, i) => [e, data[keys[i]] || null]));
    }, { engines: res.engines, ts: res.timestamp });
  let stored = {};
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    stored = await readResults().catch(() => ({}));
    if (res.engines.every((e) => stored[e]?.status === 'injected')) break;
    await sleep(3000);
  }
  await sleep(5000); // tempo para o site processar o arquivo apos o change
  const pages = context.pages().filter((p) => !before.has(p));
  for (const p of pages) {
    const url = p.url();
    const engine = /tineye/.test(url) ? 'tineye' : /baidu/.test(url) ? 'baidu' : /lenso/.test(url) ? 'lenso' : url;
    const state = await p
      .evaluate(() => ({
        waiting: document.documentElement.getAttribute('data-nexus-upload-waiting'),
        error: document.documentElement.getAttribute('data-nexus-upload-error'),
        title: document.title,
      }))
      .catch((e) => ({ evalError: String(e?.message || e) }));
    const record = stored[engine] || null;
    out.engines[engine] = { finalUrl: url, stored: record, ...state };
    if (record?.status !== 'injected') {
      out.warnings.push(`${engine}: imagem nao inserida (${record?.status || state.error || state.evalError || 'sem registro'}; titulo "${state.title || ''}")`);
    }
    await p.screenshot({ path: path.join(outDir, `upload-${String(engine).replace(/[^a-z0-9]/gi, '_')}.png`) }).catch(() => {});
    await p.close().catch(() => {});
  }
  out.openedTabs = pages.length;
  out.injectedCount = res.engines.filter((e) => stored[e]?.status === 'injected').length;
  if (pages.length === 0) out.errors.push('Nenhuma aba de buscador foi aberta');
  if (pages.length > 0 && out.injectedCount === 0) out.errors.push('Nenhum buscador recebeu a imagem');
  return out;
}

/** Botao "Baixar Extensao Completa" da web app: ZIP deve conter a extensao real e carregavel. */
async function runWebZip(context) {
  const out = { errors: [] };
  const page = await context.newPage();
  try {
    await page.goto('http://localhost:3008/#extension', { waitUntil: 'networkidle', timeout: 60000 });
    // Hero e CTA final tambem tem "Baixar Extensao (.ZIP)" (rolam ate a secao); o ZIP e gerado por este botao
    const button = page.getByRole('button', { name: 'Baixar Extensão Completa', exact: true });
    await button.scrollIntoViewIfNeeded();
    const [download] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), button.click()]);
    const zipPath = path.join(outDir, 'extensao-baixada.zip');
    await download.saveAs(zipPath);
    const JSZip = require(path.join(root, 'node_modules', 'jszip'));
    const zip = await JSZip.loadAsync(fs.readFileSync(zipPath));
    const names = Object.keys(zip.files);
    out.fileCount = names.filter((n) => !zip.files[n].dir).length;
    const manifestFile = zip.file('manifest.json');
    if (!manifestFile) {
      out.errors.push('ZIP sem manifest.json');
    } else {
      const manifest = JSON.parse(await manifestFile.async('string'));
      const required = new Set([
        manifest.background?.service_worker,
        ...(manifest.content_scripts || []).flatMap((c) => [...(c.js || []), ...(c.css || [])]),
        ...Object.values(manifest.icons || {}),
        ...Object.values(manifest.action?.default_icon || {}),
        manifest.action?.default_popup,
        'dock.html',
        'assets/dock.js',
      ].filter(Boolean));
      out.missing = [...required].filter((f) => !zip.file(f));
      if (out.missing.length) out.errors.push(`ZIP sem arquivos exigidos: ${out.missing.join(', ')}`);
      const icon = zip.file(manifest.icons?.['128']);
      if (icon) {
        const bytes = await icon.async('uint8array');
        out.icon128Bytes = bytes.length;
        if (bytes.length < 100) out.errors.push('Icone 128 no ZIP e placeholder');
      }
    }
  } catch (err) {
    out.errors.push(`Excecao: ${err?.message || err}`);
  } finally {
    await page.close().catch(() => {});
  }
  return out;
}

async function checkServer() {
  try {
    const res = await fetch('http://localhost:3008/api/health');
    return await res.json();
  } catch {
    return null;
  }
}

async function runSite(context, sw, site) {
  const result = { site: site.name, url: site.url, steps: {}, errors: [], warnings: [] };
  const page = await context.newPage();
  try {
    const resp = await page.goto(site.url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    result.steps.httpStatus = resp?.status() ?? null;
    await sleep(6000);
    result.steps.finalUrl = page.url();
    result.steps.pageTitle = await page.title();

    // Abre o dock pelo mesmo caminho do botao da extensao (background -> content: toggleDock)
    const tabId = await sw.evaluate(async (pageUrl) => {
      const tabs = await chrome.tabs.query({});
      const tab = tabs.find((t) => t.url && t.url.startsWith(pageUrl.slice(0, 30))) || tabs[tabs.length - 1];
      return tab?.id ?? null;
    }, result.steps.finalUrl);
    result.steps.tabId = tabId;

    await sw.evaluate(async (id) => {
      await chrome.tabs.sendMessage(id, { action: 'toggleDock' }).catch((e) => ({ error: String(e) }));
    }, tabId);

    const iframeHandle = await page.waitForSelector('#nexus-dock-iframe', { state: 'attached', timeout: 15000 }).catch(() => null);
    result.steps.dockInjected = Boolean(iframeHandle);
    if (!iframeHandle) {
      result.errors.push('Dock nao foi injetado (content script ausente ou bloqueado pelo site)');
      await page.screenshot({ path: path.join(outDir, `${site.name}.png`) });
      return result;
    }
    const frame = await iframeHandle.contentFrame();
    await frame.waitForLoadState('domcontentloaded');
    await sleep(4000);

    result.steps.badgeMediaCount = await sw.evaluate(async (id) => chrome.action.getBadgeText({ tabId: id }), tabId);

    // Dossie: captura de pagina
    const dossierTab = frame.getByRole('button', { name: 'Investigar', exact: true });
    if (await dossierTab.count()) {
      await dossierTab.first().click();
      await frame.getByRole('button', { name: 'Capturar página' }).click();
      // O toast dura 3 s e a aba muda para "Entender" apos a captura: observar o toast.
      const captureToast = await pollToast(frame, /Conteúdo capturado|Não foi possível capturar|Nenhum texto útil|Captura vazia/i, 12000);
      result.steps.captureToast = captureToast;
      const captured = /Conteúdo capturado/i.test(captureToast);
      result.steps.captureOk = captured;
      if (captured) {
        // "Capturar" e as demais abas do dossie sao role="tab" (nao "button") em DossierSidePanel.tsx.
        await frame.getByRole('tab', { name: /^Capturar$/ }).first().click().catch(() => {});
        const preview = await frame.locator('p.font-serif').first().innerText().catch(() => '');
        result.steps.capturePreview = preview.slice(0, 200);
        result.steps.captureIsPanelText = PANEL_OWN_TEXT.test(preview);
        if (result.steps.captureIsPanelText) result.errors.push('Captura trouxe o texto do proprio painel');
        if (preview.trim().length < 30) result.errors.push('Captura com texto vazio ou muito curto');
      } else if (/Captura vazia: .{10,}/.test(captureToast)) {
        // Site sem texto (anti-robo/login): aceitavel desde que o motivo seja exibido
        result.warnings.push(`Captura vazia com motivo explicito: ${captureToast}`);
      } else {
        result.errors.push(`Captura falhou: ${captureToast || 'sem mensagem em 12 s'}`);
      }

      // Resumo: precisa gerar conteudo real OU erro explicito
      if (captured) {
        await frame.getByRole('tab', { name: /^Resumir$/ }).first().click().catch(() => {});
        await frame.getByRole('button', { name: /Gerar resumo/ }).click().catch(() => {});
        const toast = await pollToast(frame, /Resumo gerado|Não foi possível resumir/i, 45000);
        const summaries = await frame.getByText(/Resumos gerados \(\d+\)/).first().innerText().catch(() => '');
        result.steps.summaryToast = toast;
        result.steps.summaryCounter = summaries;
        const explicitError = /Não foi possível resumir/i.test(toast) && toast.length > 'Não foi possível resumir: '.length + 5;
        const produced = /Resumo gerado/i.test(toast) && !/\(0\)/.test(summaries);
        result.steps.summaryHonest = explicitError || produced;
        if (!result.steps.summaryHonest) result.errors.push('Resumo sem resultado e sem erro explicito');
      }
    } else {
      result.errors.push('Aba "Investigar" nao encontrada no dock');
    }

    await page.screenshot({ path: path.join(outDir, `${site.name}.png`) });

    const imageSrc = await pickPageImage(page);
    result.steps.imageUnderTest = imageSrc;
    if (imageSrc) {
      await runImageDossier(frame, page, sw, tabId, imageSrc, result, site.name);
      await runLens(page, sw, tabId, imageSrc, result, site.name);
    } else {
      result.warnings.push('Nenhuma imagem http(s) >= 100px encontrada para testar dossie de imagem e Lens');
    }
  } catch (err) {
    result.errors.push(`Excecao: ${err?.message || err}`);
    await page.screenshot({ path: path.join(outDir, `${site.name}-erro.png`) }).catch(() => {});
  } finally {
    await page.close().catch(() => {});
  }
  return result;
}

async function main() {
  if (!fs.existsSync(path.join(extensionPath, 'assets', 'dock.js'))) {
    throw new Error('extension/assets/dock.js ausente. Rode "npm run build:extension".');
  }
  const health = await checkServer();
  console.log('[e2e] servidor:', health ? JSON.stringify(health) : 'INACESSIVEL (fluxos de IA devem mostrar erro explicito)');

  const { chromium } = loadPlaywright();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-e2e-'));
  const executablePath = resolveChromium(chromium);
  console.log('[e2e] chromium:', executablePath || '(padrao do Playwright)');
  const context = await chromium.launchPersistentContext(userDataDir, {
    ...(executablePath ? { executablePath } : { channel: 'chromium' }),
    headless: process.env.HEADED ? false : true,
    viewport: { width: 1440, height: 900 },
    // UA padrao do headless contem "HeadlessChrome" e e recusado por alguns sites (ex.: X)
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
    locale: 'pt-BR',
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });

  let [sw] = context.serviceWorkers();
  if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 20000 });
  console.log('[e2e] service worker:', sw.url());
  // Gancho de teste: o Lens usa shadow DOM fechado; com nexus_e2e ele abre para os seletores abaixo.
  await sw.evaluate(() => chrome.storage.local.set({ nexus_e2e: true }));

  const results = [];
  // E2E_ONLY=upload testa somente a busca reversa por upload (use com HEADED=1 para sites com verificacao anti-robo)
  const onlyUpload = process.env.E2E_ONLY === 'upload';
  // E2E_SITES=pinterest,x repete somente os sites indicados (ex.: apos falha de rede)
  const siteFilter = process.env.E2E_SITES ? process.env.E2E_SITES.split(',').map((s) => s.trim()) : null;
  const selectedSites = siteFilter ? SITES.filter((s) => siteFilter.includes(s.name)) : SITES;
  for (const site of onlyUpload ? [] : selectedSites) {
    console.log(`[e2e] ${site.name} -> ${site.url}`);
    const r = await runSite(context, sw, site);
    console.log(JSON.stringify(r, null, 2));
    results.push(r);
  }

  const uploadImage =
    process.env.UPLOAD_IMAGE ||
    results.map((r) => r.steps.imageUnderTest).find(Boolean) ||
    (onlyUpload ? 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f9/Biblioteca_nacional_rio_janeiro.jpg/330px-Biblioteca_nacional_rio_janeiro.jpg' : null);
  let uploadSearch = null;
  if (uploadImage) {
    console.log('[e2e] busca reversa por upload ->', uploadImage);
    uploadSearch = await runUploadSearch(context, sw, uploadImage);
    console.log(JSON.stringify(uploadSearch, null, 2));
  }

  let webZip = null;
  if (health && !onlyUpload) {
    console.log('[e2e] web app -> download do ZIP da extensao');
    webZip = await runWebZip(context);
    console.log(JSON.stringify(webZip, null, 2));
  }
  await context.close();

  const report = { runAt: new Date().toISOString(), server: health, results, uploadSearch, webZip };
  fs.writeFileSync(path.join(outDir, onlyUpload ? `results-upload${process.env.HEADED ? '-headed' : ''}.json` : 'results.json'), JSON.stringify(report, null, 2));
  const failedSites = results.filter((r) => r.errors.length > 0).map((r) => r.site);
  if (uploadSearch?.errors.length) failedSites.push('upload-search');
  if (webZip?.errors.length) failedSites.push('web-zip');
  console.log(`[e2e] concluido. Falhas: ${failedSites.length ? failedSites.join(', ') : 'nenhuma'}`);
  process.exit(failedSites.length ? 1 : 0);
}

main().catch((err) => {
  console.error('[e2e] erro fatal:', err);
  process.exit(2);
});
