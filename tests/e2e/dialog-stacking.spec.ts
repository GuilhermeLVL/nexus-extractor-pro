/**
 * Guerra de z-index resolvida via <dialog> nativo (relatório 23 §4, DESIGN.md): LightboxModal,
 * UnifiedEditorModal e AssetTreatmentsModal usam `useModalDialog` (top layer do navegador) em vez
 * de `z-[N]` manual. Este teste fixa o comportamento que dependia da ordem de fechamento —
 * abrir o editor de dentro do Lightbox e confirmar que UM Escape fecha só o editor, não os dois.
 *
 * Pré-requisitos: `npm run build:extension` e `npm run dev` (servidor em http://localhost:3008).
 */
import { test, expect, chromium, type BrowserContext, type Page, type Worker } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const extensionPath = path.join(root, 'extension');
const TEST_PAGE_URL = 'https://pt.wikipedia.org/wiki/Biblioteca_Nacional_do_Brasil';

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

test.beforeAll(async () => {
  if (!fs.existsSync(path.join(extensionPath, 'assets', 'dock.js'))) {
    test.skip(true, 'extension/assets/dock.js ausente. Rode "npm run build:extension" antes deste teste.');
  }
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-dialog-stacking-'));
  const headless = !process.env.HEADED;
  let defaultExecutablePath: string | undefined;
  try {
    defaultExecutablePath = chromium.executablePath();
  } catch {
    // executablePath indisponivel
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

  const tabId = await sw.evaluate(async (pageUrl) => {
    const chrome = (globalThis as any).chrome;
    const tabs = await chrome.tabs.query({});
    const tab = tabs.find((t: any) => t.url && t.url.startsWith(pageUrl.slice(0, 30))) || tabs[tabs.length - 1];
    return tab?.id ?? null;
  }, page.url());
  await sw.evaluate(async (id) => {
    const chrome = (globalThis as any).chrome;
    await chrome.tabs.sendMessage(id, { action: 'toggleDock' }).catch(() => {});
  }, tabId);
});

test.afterAll(async () => {
  await context?.close();
});

test('um Escape com o editor aberto dentro do Lightbox fecha só o editor', async () => {
  const iframeHandle = await page.waitForSelector('#nexus-dock-iframe', { state: 'attached', timeout: 15_000 });
  const frame = await iframeHandle.contentFrame();
  await frame!.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(2000);

  await frame!.getByRole('button', { name: 'Ver em tela cheia' }).first().click({ timeout: 15_000 });
  const lightboxDialog = frame!.locator('dialog').first();
  await expect(lightboxDialog).toBeVisible({ timeout: 10_000 });
  expect(await lightboxDialog.evaluate((el) => (el as HTMLDialogElement).open)).toBe(true);

  await frame!.getByRole('button', { name: 'Editar imagem' }).click({ timeout: 10_000 });
  const editorHost = frame!.locator('[data-testid="unified-editor-modal"]');
  await expect(editorHost).toBeVisible({ timeout: 10_000 });

  await frame!.locator('body').press('Escape');
  await page.waitForTimeout(300);

  await expect(editorHost).toHaveCount(0);
  await expect(lightboxDialog).toBeVisible();
  expect(await lightboxDialog.evaluate((el) => (el as HTMLDialogElement).open)).toBe(true);

  await frame!.locator('body').press('Escape');
  await page.waitForTimeout(300);
  await expect(frame!.locator('dialog')).toHaveCount(0);
});
