/**
 * Fase 3 do redesenho de UX com a extensao real (openspec/changes/ux-phase3-task-navigation).
 *
 * Pagina ficticia sem texto (menos de 15 caracteres) com 14 imagens, servida por interceptacao do Playwright:
 *  1. painel com uma barra e um unico "Fechar painel" (Midias e Investigar)
 *  2. acoes do card aparecem com foco de teclado (nao so com o mouse)
 *  3. "Baixar" no card baixa a midia sem abrir outra tela
 *  4. clique no card abre a tela cheia
 *  5. "Descobrir origem" no card abre a investigacao com a imagem e o botao habilitado, sem capturar texto
 *  6. links importados enquanto o modal esta aberto entram no pedido de "Descobrir origem" do modal
 *  7. ultima linha de cards fica visivel acima do rodape
 *  8. "Rolar e coletar" mostra "Rolando a pagina" com "Parar"
 *  9. botao "Descobrir origem" sobre a midia na pagina abre a investigacao com a imagem
 *
 * Uso: npm run build:extension && npm run dev (outro terminal) && node tests/e2e/ux-phase3-fixture.mjs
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
  // (confirmado com "chromium-1243" em 2026-09-17: timeout esperando o evento "serviceworker";
  // funciona normal com --headed). Evita builds com esse problema ja conhecido.
  const BROKEN_HEADLESS_REVISIONS = new Set(['1243']);
  const dirs = fs.readdirSync(base).filter((d) => /^chromium-\d+$/.test(d) && !BROKEN_HEADLESS_REVISIONS.has(d.split('-')[1])).sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
  for (const d of dirs) {
    const p = path.join(base, d, 'chrome-win64', 'chrome.exe');
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}
function png(w, h, [r, g, b]) {
  const t = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => {
    let c = 0xffffffff;
    for (const x of buf) c = t[(c ^ x) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const l = Buffer.alloc(4);
    l.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([l, td, c]);
  };
  const ih = Buffer.alloc(13);
  ih.writeUInt32BE(w, 0);
  ih.writeUInt32BE(h, 4);
  ih[8] = 8;
  ih[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set([r, g, b], y * (w * 3 + 1) + 1 + x * 3);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const SITE = 'https://ux-fase3.test';
const COUNT = 14;

async function main() {
  const health = await fetch('http://127.0.0.1:3008/api/health').then((r) => r.ok).catch(() => false);
  if (!health) throw new Error('servidor Nexus fora do ar em 127.0.0.1:3008 (rode npm run dev)');

  const { chromium } = loadPlaywright();
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'nx-ux3-')), {
    executablePath: resolveChromium(),
    headless: true,
    acceptDownloads: true,
    viewport: { width: 1440, height: 900 },
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });
  // Sem texto visivel: so imagens (o cenario "pagina com pouco texto" da spec)
  const PAGE = `<!doctype html><html lang="pt"><head><meta charset="utf-8"><title>F3</title></head><body style="margin:20px">
    ${Array.from({ length: COUNT }, (_, i) => `<img id="img-${i}" src="${SITE}/f${i}.png" width="300" height="220" alt="">`).join('')}
    </body></html>`;
  await ctx.route(`${SITE}/`, (r) => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: PAGE }));
  await ctx.route((u) => u.hostname === 'ux-fase3.test' && /\/f\d+\.png$/.test(u.pathname), (r) => {
    const n = Number(new URL(r.request().url()).pathname.match(/\d+/)[0]);
    return r.fulfill({ status: 200, headers: { 'content-type': 'image/png', 'access-control-allow-origin': '*' }, body: png(300, 220, [(n * 37) % 255, 90, 200 - n * 5]) });
  });

  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  // Downloads feitos pela API da extensao nao geram evento de download no Playwright: registramos a chamada
  await sw.evaluate(() => {
    self.__nexusDownloads = [];
    if (chrome.downloads?.download) {
      const original = chrome.downloads.download.bind(chrome.downloads);
      chrome.downloads.download = (opts, cb) => {
        self.__nexusDownloads.push(opts?.url || '');
        return original(opts, cb);
      };
    }
  });
  const details = {};

  const page = await ctx.newPage();
  await page.goto(`${SITE}/`, { waitUntil: 'load' });
  await page.waitForTimeout(2500);
  details.pageTextLength = await page.evaluate(() => document.body.innerText.trim().length);

  const tabId = await sw.evaluate(async () => (await chrome.tabs.query({})).find((t) => t.url?.startsWith('https://ux-fase3.test'))?.id);
  await sw.evaluate(async (id) => chrome.tabs.sendMessage(id, { action: 'openDock' }, { frameId: 0 }), tabId);
  const frame = await (await page.waitForSelector('#nexus-dock-iframe', { state: 'attached', timeout: 15000 })).contentFrame();
  await frame.getByTestId('media-card').first().waitFor({ timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1500);

  // 1. uma barra, um Fechar
  details.headerCount = await frame.getByTestId('dock-header').count();
  details.closeButtonsMidias = await frame.getByRole('button', { name: 'Fechar painel', exact: true }).count();
  details.cardCount = await frame.getByTestId('media-card').count();

  // 2. foco de teclado mostra as acoes
  const firstCard = frame.getByTestId('media-card').first();
  // O card e coberto por um botao "Ver em tela cheia": o foco de teclado cai nele (focus-within do card)
  await firstCard.getByRole('button', { name: 'Ver em tela cheia' }).focus().catch((e) => (details.focusError = e.message));
  await page.waitForTimeout(400);
  details.actionOpacityOnFocus = await firstCard
    .getByTestId('card-download')
    .evaluate((el) => {
      let o = 1;
      for (let n = el; n && n.nodeType === 1; n = n.parentElement) o *= Number(getComputedStyle(n).opacity);
      return o;
    })
    .catch(() => null);
  details.checkboxVisible = await firstCard.getByRole('checkbox').first().isVisible().catch(() => false);

  // 3. Baixar no card
  const downloadEvent = page.waitForEvent('download', { timeout: 15000 }).then(() => true).catch(() => false);
  await firstCard.hover();
  await firstCard.getByTestId('card-download').click().catch((e) => (details.downloadClickError = e.message));
  details.downloadStarted = (await downloadEvent) || (await sw.evaluate(() => self.__nexusDownloads.length)) > 0;
  // Tela cheia pelo data-testid (o rodape do painel tambem tem um "Mais ações", entao o nome nao basta).
  // Antes era `div.fixed.inset-0.z-[70]`: quebrou quando a tela cheia virou <dialog> nativo, e o passo 3
  // (que afirma que baixar NAO abre a tela cheia) passou a passar sempre, sem testar nada.
  const fsOverlay = frame.getByTestId('fullscreen-viewer');
  details.lightboxAfterDownload = (await fsOverlay.count()) > 0;

  // 4. clique no card abre a tela cheia
  const box = await firstCard.boundingBox();
  if (box) await frame.page().mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.75);
  await fsOverlay.first().waitFor({ timeout: 8000 }).catch(() => {});
  details.lightboxOnCardClick = (await fsOverlay.count()) > 0;
  await page.screenshot({ path: path.join(outDir, 'ux-fase3-tela-cheia.png') });
  // Escape com o foco dentro da tela cheia (o body do iframe nao recebe foco e a tecla iria para a pagina)
  await fsOverlay.first().getByRole('button', { name: 'Mais ações', exact: true }).focus().catch((e) => (details.fullscreenFocusError = e.message.split('\n')[0]));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(700);
  details.escapeClosesFullscreen = (await fsOverlay.count()) === 0;
  if (!details.escapeClosesFullscreen) {
    await fsOverlay.first().getByRole('button', { name: 'Fechar', exact: true }).click().catch((e) => (details.fullscreenCloseError = e.message.split('\n')[0]));
    await page.waitForTimeout(700);
  }

  // 5. Descobrir origem no card, sem captura de texto
  const secondCard = frame.getByTestId('media-card').nth(1);
  await secondCard.hover();
  await secondCard.getByTestId('card-origin').click().catch((e) => (details.originClickError = e.message));
  const trackBtn = frame.getByTestId('modal-track-origin');
  // A busca automatica roda primeiro (redesenho de 2026-09-23); "Procurar de novo" aparece ao terminar
  await trackBtn.waitFor({ timeout: 45000 }).catch(() => {});
  details.modalTrackVisible = await trackBtn.isVisible().catch(() => false);
  details.modalTrackEnabled = await trackBtn.isEnabled().catch(() => false);

  // 6. importacao com o modal aberto entra no pedido
  await frame.evaluate(() => {
    window.__trackBodies = [];
    const original = window.fetch.bind(window);
    window.fetch = (input, init) => {
      if (String(input?.url || input).includes('/api/dossier/track')) window.__trackBodies.push(init?.body || '');
      return original(input, init);
    };
  });
  await sw.evaluate(async () => {
    await chrome.storage.local.set({
      nexus_imported_results: [
        { engine: 'tineye', label: 'TinEye', links: ['https://noticia.exemplo.test/materia', 'https://blog.exemplo.test/post'], pageUrl: 'https://tineye.com/search/x', at: Date.now() },
      ],
    });
  });
  await frame.getByTestId('provenance-import-summary').first().waitFor({ timeout: 8000 }).catch(() => {});
  details.modalImportSummary = ((await frame.getByTestId('provenance-import-summary').first().textContent().catch(() => '')) || '').trim();
  await trackBtn.click().catch((e) => (details.trackClickError = e.message));
  await page.waitForTimeout(1500);
  const bodies = await frame.evaluate(() => window.__trackBodies);
  details.trackBodies = bodies.length;
  try {
    const body = JSON.parse(bodies[bodies.length - 1] || '{}');
    details.trackUserUrls = (body.userProvidedUrls || []).map((u) => (typeof u === 'string' ? u : u.url));
    details.trackImageUrl = body.imageUrl || null;
  } catch {
    details.trackUserUrls = [];
  }
  await page.screenshot({ path: path.join(outDir, 'ux-fase3-origem-modal.png') });
  await frame.locator('body').press('Escape').catch(() => {});
  await page.waitForTimeout(700);
  await frame.getByRole('button', { name: 'Fechar', exact: true }).first().click({ timeout: 2000 }).catch(() => {});
  await page.waitForTimeout(500);

  // 7. ultima linha acima do rodape
  const grid = frame.getByTestId('dock-grid');
  await grid.evaluate((el) => el.scrollTo(0, el.scrollHeight)).catch(() => {});
  await page.waitForTimeout(600);
  const lastBox = await frame.getByTestId('media-card').last().boundingBox().catch(() => null);
  const footerBox = await frame.getByTestId('dock-footer').boundingBox().catch(() => null);
  details.lastCardBottom = lastBox ? Math.round(lastBox.y + lastBox.height) : null;
  details.footerTop = footerBox ? Math.round(footerBox.y) : null;
  details.countText = ((await frame.getByTestId('dock-count').textContent().catch(() => '')) || '').trim();
  await page.screenshot({ path: path.join(outDir, 'ux-fase3-grade-fim.png') });

  // 8. rotina ativa
  let rollBtn = frame.getByRole('button', { name: /Rolar e coletar/ }).first();
  if (!(await rollBtn.isVisible().catch(() => false))) {
    await frame.getByRole('button', { name: 'Mais ações', exact: true }).first().click().catch(() => {});
    await page.waitForTimeout(400);
    rollBtn = frame.getByRole('button', { name: /Rolar e coletar/ }).first();
  }
  await rollBtn.click().catch((e) => (details.rollClickError = e.message));
  await frame.getByTestId('routine-chip').waitFor({ timeout: 5000 }).catch(() => {});
  details.routineChipText = ((await frame.getByTestId('routine-chip').textContent().catch(() => '')) || '').trim();
  await frame.getByTestId('routine-chip').getByRole('button', { name: 'Parar' }).click().catch((e) => (details.stopClickError = e.message));
  await page.waitForTimeout(800);
  details.routineChipAfterStop = await frame.getByTestId('routine-chip').count();

  // 1b. Investigar tambem com um unico Fechar
  await frame.getByRole('button', { name: 'Investigar', exact: true }).click().catch(() => {});
  await page.waitForTimeout(1500);
  details.closeButtonsInvestigar = await frame.getByRole('button', { name: 'Fechar painel', exact: true }).count();
  await frame.getByRole('button', { name: 'Mídias', exact: true }).click().catch(() => {});
  await page.waitForTimeout(800);

  // 9. botao sobre a midia na pagina
  await page.evaluate(() => window.scrollTo(0, 0));
  // Primeira imagem, a esquerda: as da direita ficam por baixo do Painel Nexus aberto
  await page.hover('#img-0').catch(() => {});
  await page.waitForTimeout(700);
  await page.click('.nexus-inline-trigger-btn').catch(() => {});
  await page.waitForTimeout(400);
  details.hoverOriginClicked = await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('.nexus-inline-badge-container button, .nexus-inline-badge-container [role="button"]')).find((b) =>
      /Descobrir origem/.test(`${b.getAttribute('aria-label') || ''} ${b.getAttribute('title') || ''} ${b.textContent || ''}`)
    );
    if (!btn) return false;
    btn.click();
    return true;
  });
  // Desde o redesenho de 2026-09-23 a busca de origem comeca sozinha: o modal aberto mostra o
  // progresso ("origin-progress") e depois o resumo com "Procurar de novo" (modal-track-origin).
  const originState = frame.locator('[data-testid="origin-progress"], [data-testid="origin-summary"], [data-testid="modal-track-origin"]').first();
  await originState.waitFor({ timeout: 10000 }).catch(() => {});
  details.hoverOpensModal = await originState.isVisible().catch(() => false);

  const checks = [
    ['0 pagina sem texto (menos de 15 caracteres)', details.pageTextLength < 15],
    ['1 uma barra de cabecalho com um unico Fechar', details.headerCount === 1 && details.closeButtonsMidias === 1],
    ['1b Investigar com um unico Fechar', details.closeButtonsInvestigar === 1],
    ['2 acoes do card visiveis com foco de teclado e selecao sempre visivel', details.actionOpacityOnFocus !== null && details.actionOpacityOnFocus > 0.5 && details.checkboxVisible],
    ['3 Baixar no card inicia o download sem abrir outra tela', details.downloadStarted && !details.lightboxAfterDownload],
    ['4 clique no card abre a tela cheia', details.lightboxOnCardClick],
    ['5 Descobrir origem no card: botao habilitado sem capturar texto', details.modalTrackVisible && details.modalTrackEnabled],
    ['6 links importados entram no pedido do modal', details.trackUserUrls.includes('https://noticia.exemplo.test/materia') && details.trackUserUrls.includes('https://blog.exemplo.test/post') && /ux-fase3\.test/.test(details.trackImageUrl || '')],
    ['7 ultima linha visivel acima do rodape e contador "X de Y"', details.lastCardBottom !== null && details.footerTop !== null && details.lastCardBottom <= details.footerTop + 1 && new RegExp(`\\b${details.cardCount} de ${details.cardCount}\\b`).test(details.countText)],
    ['8 rotina ativa mostra "Rolando a página" com Parar', /Rolando a página/.test(details.routineChipText) && details.routineChipAfterStop === 0],
    ['9 botao sobre a midia abre a investigacao com a imagem', details.hoverOriginClicked && details.hoverOpensModal],
  ];
  const passed = checks.filter(([, ok]) => ok).length;
  checks.forEach(([name, ok]) => console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${name}`));
  console.log(JSON.stringify(details, null, 1));
  fs.writeFileSync(path.join(outDir, 'ux-fase3-fixture.json'), JSON.stringify({ runAt: new Date().toISOString(), checks, details }, null, 2));
  console.log(`RESULTADO: ${passed} passaram, ${checks.length - passed} falharam`);
  await ctx.close();
  process.exit(passed === checks.length ? 0 : 1);
}

main().catch((err) => {
  console.error('[ux-phase3-fixture] erro fatal:', err);
  process.exit(2);
});
