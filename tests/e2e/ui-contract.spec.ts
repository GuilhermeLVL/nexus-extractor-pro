/**
 * Contrato de UI (relatorio 02 §8, item imediato 3): fixa via `toMatchAriaSnapshot` a estrutura
 * exata de abas e disclosure onde 3 bugs recentes ocorreram em `extension-real-sites.mjs`
 * (commits e56e5ad e 034f950), para que uma mudanca de estrutura quebre aqui — em segundos, sem
 * precisar rodar o fixture pesado contra um site real — em vez de so ser descoberta la:
 *
 *   1. As abas do painel "Investigar" (DossierSidePanel.tsx) sao `role="tab"`, nao "button".
 *   2. O painel de dossie de imagem (NexusUnifiedDossierModal.tsx) tem abas "Buscar na web" e
 *      "Dossiê" DISTINTAS — conteudo de uma nao deveria ser lido esperando estar na outra.
 *   3. O pHash fica dentro de um `<details>/<summary>` fechado por padrao — ler o texto antes de
 *      expandir sempre dava vazio.
 *
 * Este teste verifica ESTRUTURA (roles, labels, disclosure), nao o resultado funcional do dossie
 * (isso continua coberto por `extension-real-sites.mjs`, que espera o pHash/resumo serem gerados).
 *
 * Pre-requisitos: `npm run build:extension` e `npm run dev` (servidor em http://localhost:3008).
 * Execucao: `npm run test:e2e-ui-contract`.
 */
import { test, expect, chromium, type BrowserContext, type Page, type Worker } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const extensionPath = path.join(root, 'extension');
const TEST_PAGE_URL = 'https://pt.wikipedia.org/wiki/Biblioteca_Nacional_do_Brasil';

/**
 * O Chromium que o `@playwright/test` 1.63.0 baixa por padrao ("Chrome for Testing" 153.x,
 * `chromium-1243`) nao ativa o service worker da extensao em modo headless neste ambiente
 * (confirmado: timeout de 30s esperando o evento "serviceworker", funciona normalmente com
 * `headless: false`). O mesmo padrao ja existia em `extension-real-sites.mjs` para "Chrome
 * estavel" desde a v137; aqui vai um passo alem e evita tambem o Chromium OSS mais recente.
 * Preferimos qualquer outra build de Chromium ja baixada em `ms-playwright` que NAO seja a
 * default atual do Playwright — mais robusto a versoes futuras do que fixar um numero.
 */
function resolveChromium(defaultExecutablePath: string | undefined): string | undefined {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const base = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), '.cache'), 'ms-playwright');
  if (!fs.existsSync(base)) return undefined;
  const dirs = fs
    .readdirSync(base)
    .filter((d) => /^chromium-\d+$/.test(d))
    .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
  for (const d of dirs) {
    for (const rel of ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe', 'chrome-linux/chrome', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium']) {
      const candidate = path.join(base, d, rel);
      if (fs.existsSync(candidate) && candidate !== defaultExecutablePath) return candidate;
    }
  }
  return undefined;
}

let context: BrowserContext;
let page: Page;
let sw: Worker;
let nexusTabId: number | null = null;

test.beforeAll(async () => {
  if (!fs.existsSync(path.join(extensionPath, 'assets', 'dock.js'))) {
    test.skip(true, 'extension/assets/dock.js ausente. Rode "npm run build:extension" antes deste teste.');
  }
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-ui-contract-'));
  const headless = !process.env.HEADED;
  let defaultExecutablePath: string | undefined;
  try {
    defaultExecutablePath = chromium.executablePath();
  } catch {
    // executablePath indisponivel; segue sem default conhecido
  }
  const executablePath = headless ? resolveChromium(defaultExecutablePath) : undefined;
  context = await chromium.launchPersistentContext(userDataDir, {
    headless,
    ...(executablePath ? { executablePath } : {}),
    viewport: { width: 1440, height: 900 },
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });

  sw = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker', { timeout: 30_000 }));

  page = await context.newPage();
  await page.goto(TEST_PAGE_URL, { waitUntil: 'domcontentloaded', timeout: 45_000 });
  await page.waitForTimeout(4000);

  // @types/chrome nao esta instalado (convencao ja usada em src/services/ai/semanticSearch.ts):
  // acessa `chrome` via `globalThis as any` em vez de assumir o global ambiente.
  nexusTabId = await sw.evaluate(async (pageUrl) => {
    const chrome = (globalThis as any).chrome;
    const tabs = await chrome.tabs.query({});
    const tab = tabs.find((t: any) => t.url && t.url.startsWith(pageUrl.slice(0, 30))) || tabs[tabs.length - 1];
    return tab?.id ?? null;
  }, page.url());

  await sw.evaluate(async (id) => {
    const chrome = (globalThis as any).chrome;
    await chrome.tabs.sendMessage(id, { action: 'toggleDock' }).catch(() => {});
  }, nexusTabId);
});

test.afterAll(async () => {
  await context?.close();
});

test('contrato 1: abas do painel Investigar sao tabs de verdade (nao botoes)', async () => {
  const iframeHandle = await page.waitForSelector('#nexus-dock-iframe', { state: 'attached', timeout: 15_000 });
  const frame = await iframeHandle.contentFrame();
  await frame!.waitForLoadState('domcontentloaded');

  await frame!.getByRole('button', { name: 'Investigar', exact: true }).click();

  const tablist = frame!.getByRole('tablist', { name: 'Seções da investigação' });
  await expect(tablist).toMatchAriaSnapshot(`
    - tablist "Seções da investigação":
      - tab "Capturar" [selected]
      - tab "Resumir"
      - tab "Extrair"
      - tab "Perguntar"
      - tab "Dossiê"
      - tab "Configurações"
  `);
});

test('contrato 2 e 3: dossie de imagem abre em "Origem", tem abas distintas e pHash num <details> fechado em "Detalhes"', async () => {
  const imageSrc = await page.evaluate(() => {
    const imgs = Array.from(document.images).filter(
      (i) => /^https?:\/\//.test(i.currentSrc || i.src) && i.naturalWidth >= 100 && i.naturalHeight >= 100
    );
    return imgs[0] ? imgs[0].currentSrc || imgs[0].src : null;
  });
  test.skip(!imageSrc, 'Nenhuma imagem elegivel encontrada na pagina de teste');

  await sw.evaluate(
    async ({ id, src }) => (globalThis as any).chrome.tabs.sendMessage(id, { action: 'NEXUS_CONTEXT_INSPECT_IMAGE', src }),
    { id: nexusTabId, src: imageSrc as string }
  );

  const handle = await page.waitForSelector('#nexus-dock-iframe', { state: 'attached', timeout: 10_000 });
  const dockFrame = await handle.contentFrame();
  await dockFrame!.getByText('Investigar mídia').first().waitFor({ timeout: 15_000 });

  // Contrato 2: as duas abas existem, com nomes distintos, e "Dossiê" comeca fechada (nao selecionada) —
  // e exatamente a suposicao errada que o bug antigo fazia (ler conteudo da aba "Dossiê" estando em
  // "Buscar na web"). Se os rotulos ou a aba inicial mudarem, este snapshot quebra aqui.
  // Este modal roda dentro do iframe estreito do dock (`#nexus-dock-iframe`): um <iframe> e um
  // browsing context proprio, com viewport igual ao TAMANHO DO IFRAME, nao ao da pagina hospedeira
  // — por isso o breakpoint `lg:` do Tailwind nunca ativa aqui, e as abas mostram sempre o rotulo
  // curto ("Buscar"), nunca o longo ("Buscar na web"), mesmo com a pagina em 1440px de largura.
  // O DossierSidePanel (contrato 1) usa o MESMO aria-label e pode continuar montado por baixo;
  // "Comentários" so existe nas abas deste modal de dossie de imagem, entao filtra por ela.
  const tablist = dockFrame!
    .getByRole('tablist', { name: 'Seções da investigação' })
    .filter({ has: dockFrame!.getByRole('tab', { name: 'Comentários' }) })
    .first();
  // Redesenho de 2026-09-23 (resultado primeiro): abre em "Origem" (com a contagem de aparicoes
  // quando ja houver), "Detalhes" tem impressao digital e contexto, "Comentarios" a discussao.
  await expect(tablist).toMatchAriaSnapshot(`
    - tablist "Seções da investigação":
      - tab /^Origem/ [selected]
      - tab "Detalhes"
      - tab "Comentários"
  `);

  // Contrato 3: o pHash fica na aba Detalhes, num <details> fechado por padrao — innerText vazio antes de expandir.
  await tablist.getByRole('tab', { name: 'Detalhes' }).click();
  const phashLocator = dockFrame!.locator('[data-testid="dossier-phash"]');
  const detailsLocator = phashLocator.locator('xpath=ancestor::details[1]');
  await expect(detailsLocator).toBeAttached({ timeout: 15_000 });
  expect(await detailsLocator.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  const textBeforeExpand = (await phashLocator.innerText().catch(() => '')).trim();
  expect(textBeforeExpand).toBe('');

  await detailsLocator.locator('summary').first().click();
  expect(await detailsLocator.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(true);
});
