/**
 * Abre um Chromium de TESTE (perfil proprio, separado do Chrome pessoal) com a extensao
 * Nexus ja carregada, o roteiro de teste das melhorias e os sites de exemplo.
 *
 * Uso: `npm run dev` num terminal e `npm run test:browser` em outro.
 * O perfil fica em %LOCALAPPDATA%/nexus-test-profile (logins de teste persistem entre execucoes).
 * Feche a janela do navegador para encerrar.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const extensionPath = path.join(root, 'extension');
const roteiro = pathToFileURL(path.join(root, 'docs', 'roteiro-teste-melhorias.html')).href;

/** Chrome estavel recusa --load-extension; usa um Chromium ja baixado pelo Playwright. */
function resolveChromium() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const base = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), '.cache'), 'ms-playwright');
  if (!fs.existsSync(base)) return undefined;
  const dirs = fs
    .readdirSync(base)
    // chromium-1243 tem problema conhecido com a service worker da extensao (tests/e2e/extension-real-sites.mjs)
    .filter((d) => /^chromium-\d+$/.test(d) && d !== 'chromium-1243')
    .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
  for (const d of dirs) {
    for (const rel of ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe', 'chrome-linux/chrome']) {
      const candidate = path.join(base, d, rel);
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return undefined;
}

async function main() {
  if (!fs.existsSync(path.join(extensionPath, 'assets', 'dock.js'))) {
    throw new Error('Extensao nao compilada: rode "npm run build:extension".');
  }
  const health = await fetch('http://127.0.0.1:3008/api/health').then((r) => r.json()).catch(() => null);
  console.log(health ? `[teste] servidor ok: texto=${health.model} visao=${health.visionModel}` : '[teste] AVISO: servidor fora do ar (rode "npm run dev")');

  const profile = path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'nexus-test-profile');
  const executablePath = resolveChromium();
  const context = await chromium.launchPersistentContext(profile, {
    ...(executablePath ? { executablePath } : { channel: 'chromium' }),
    headless: false,
    viewport: null,
    locale: 'pt-BR',
    args: [
      '--start-maximized',
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
      // Sem GPU (renderizacao por software): com a VRAM esgotada (dwm.exe com 19 GB em 2026-09-23)
      // a janela abria congelada. NEXUS_TEST_GPU=1 volta a usar a GPU.
      ...(process.env.NEXUS_TEST_GPU === '1' ? [] : ['--disable-gpu', '--disable-gpu-compositing']),
    ],
  });
  let [sw] = context.serviceWorkers();
  if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 20000 });
  console.log('[teste] extensao carregada:', sw.url().split('/')[2]);

  const first = context.pages()[0] || (await context.newPage());
  await first.goto(roteiro);
  const wiki = await context.newPage();
  await wiki.goto('https://pt.wikipedia.org/wiki/Gato').catch(() => {});
  await first.bringToFront();
  console.log('[teste] navegador aberto. Feche a janela para encerrar.');
  await new Promise((resolve) => context.on('close', resolve));
}

main().catch((err) => {
  console.error('[teste] falhou:', err.message);
  process.exit(1);
});
