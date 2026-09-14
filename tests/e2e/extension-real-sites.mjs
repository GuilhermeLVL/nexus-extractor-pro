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

const SITES = [
  { name: 'wikipedia', url: 'https://pt.wikipedia.org/wiki/Biblioteca_Nacional_do_Brasil' },
  { name: 'reddit', url: 'https://www.reddit.com/r/EarthPorn/' },
  { name: 'youtube', url: 'https://www.youtube.com/watch?v=jNQXAC9IVRw' },
  { name: 'x', url: 'https://x.com/NASA' },
  { name: 'pinterest', url: 'https://br.pinterest.com/ideas/' },
];

const PANEL_OWN_TEXT = /Captura Controlada|Dossie de Investigacao|Analise Pericial/;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function checkServer() {
  try {
    const res = await fetch('http://localhost:3008/api/health');
    return await res.json();
  } catch {
    return null;
  }
}

async function runSite(context, sw, site) {
  const result = { site: site.name, url: site.url, steps: {}, errors: [] };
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
    const dossierTab = frame.getByRole('button', { name: /Dossie de Investigacao/ });
    if (await dossierTab.count()) {
      await dossierTab.first().click();
      await frame.getByRole('button', { name: /Capturar Pagina/ }).click();
      const captured = await frame.getByText('Captura Concluida').waitFor({ timeout: 12000 }).then(() => true).catch(() => false);
      result.steps.captureOk = captured;
      if (captured) {
        const preview = await frame.locator('p.font-serif').first().innerText().catch(() => '');
        const paragraphs = await frame.getByText(/^Paragrafos:/).first().innerText().catch(() => '');
        result.steps.capturePreview = preview.slice(0, 200);
        result.steps.captureParagraphs = paragraphs;
        result.steps.captureIsPanelText = PANEL_OWN_TEXT.test(preview);
        if (result.steps.captureIsPanelText) result.errors.push('Captura trouxe o texto do proprio painel');
      } else {
        const toast = await frame.locator('div.animate-fadeIn span').first().innerText().catch(() => '');
        result.steps.captureToast = toast;
        result.errors.push(`Captura falhou: ${toast || 'sem mensagem'}`);
      }

      // Resumo: precisa gerar conteudo real OU erro explicito
      if (captured) {
        await frame.getByRole('button', { name: /Gerar Resumo/ }).click().catch(() => {});
        await sleep(8000);
        const toast = await frame.locator('div.animate-fadeIn span').first().innerText().catch(() => '');
        const summaries = await frame.getByText(/^Resumos Produzidos \((\d+)\)/).first().innerText().catch(() => '');
        result.steps.summaryToast = toast;
        result.steps.summaryCounter = summaries;
        const explicitError = /Falha ao resumir|Nenhuma IA disponivel|AI_UNAVAILABLE|indisponivel|inacessivel/i.test(toast);
        const produced = /\((?!0\))\d+\)/.test(summaries);
        result.steps.summaryHonest = explicitError || produced;
        if (!result.steps.summaryHonest) result.errors.push('Resumo sem resultado e sem erro explicito');
      }
    } else {
      result.errors.push('Aba "Dossie de Investigacao" nao encontrada no dock');
    }

    await page.screenshot({ path: path.join(outDir, `${site.name}.png`) });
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
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: 'chromium',
    headless: process.env.HEADED ? false : true,
    viewport: { width: 1440, height: 900 },
    locale: 'pt-BR',
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });

  let [sw] = context.serviceWorkers();
  if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 20000 });
  console.log('[e2e] service worker:', sw.url());

  const results = [];
  for (const site of SITES) {
    console.log(`[e2e] ${site.name} -> ${site.url}`);
    const r = await runSite(context, sw, site);
    console.log(JSON.stringify(r, null, 2));
    results.push(r);
  }
  await context.close();

  const report = { runAt: new Date().toISOString(), server: health, results };
  fs.writeFileSync(path.join(outDir, 'results.json'), JSON.stringify(report, null, 2));
  const failedSites = results.filter((r) => r.errors.length > 0).map((r) => r.site);
  console.log(`[e2e] concluido. Sites com falha: ${failedSites.length ? failedSites.join(', ') : 'nenhum'}`);
  process.exit(failedSites.length ? 1 : 0);
}

main().catch((err) => {
  console.error('[e2e] erro fatal:', err);
  process.exit(2);
});
