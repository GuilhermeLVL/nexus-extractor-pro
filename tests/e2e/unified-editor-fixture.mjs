/**
 * Editor unificado com a extensao real (openspec/changes/unified-media-editor-phase1).
 *
 * Fluxo completo numa unica sessao: abrir pela tela cheia, ajustar com intensidade, cortar,
 * pintar, remover fundo e salvar — confere que os quatro efeitos ficam juntos no arquivo final.
 *
 * Uso: npm run build:extension && npm run dev (outro terminal) && node tests/e2e/unified-editor-fixture.mjs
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
    try { return require(c); } catch {}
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
// PNG 200x200: um quadrado central colorido (40..160) sobre fundo branco solido nas bordas,
// para verificar corte (1:1 ja e a proporcao) e remocao de fundo (branco nas bordas) com precisao.
function fixturePng() {
  const W = 200, H = 200;
  const t = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf) => { let c = 0xffffffff; for (const x of buf) c = t[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 2;
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const inCenter = x >= 40 && x < 160 && y >= 40 && y < 160;
      const [r, g, b] = inCenter ? [40, 120, 200] : [255, 255, 255];
      raw.set([r, g, b], y * (W * 3 + 1) + 1 + x * 3);
    }
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

function readPngIHDR(buf) {
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

const SITE = 'https://unified-editor.test';

async function main() {
  const health = await fetch('http://127.0.0.1:3008/api/health').then((r) => r.ok).catch(() => false);
  if (!health) throw new Error('servidor Nexus fora do ar em 127.0.0.1:3008 (rode npm run dev)');

  const { chromium } = loadPlaywright();
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'nx-editor-')), {
    executablePath: resolveChromium(),
    headless: true,
    acceptDownloads: true,
    viewport: { width: 1280, height: 800 },
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });
  const details = {};
  try {
    const PNG = fixturePng();
    const PAGE = `<!doctype html><html lang="pt"><head><meta charset="utf-8"><title>Fixture editor</title></head><body style="margin:40px">
      <img id="foto" src="${SITE}/foto.png" width="200" height="200" alt="Foto de teste">
    </body></html>`;
    await ctx.route(`${SITE}/`, (r) => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: PAGE }));
    await ctx.route(`${SITE}/foto.png`, (r) => r.fulfill({ status: 200, headers: { 'content-type': 'image/png', 'access-control-allow-origin': '*' }, body: PNG }));

    let [sw] = ctx.serviceWorkers();
    if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 20000 });

    const page = await ctx.newPage();
    await page.goto(`${SITE}/`, { waitUntil: 'load' });
    await page.waitForTimeout(2000);

    const tabId = await sw.evaluate(async () => (await chrome.tabs.query({})).find((t) => t.url?.startsWith('https://unified-editor.test'))?.id);
    await sw.evaluate(async (id) => chrome.tabs.sendMessage(id, { action: 'openDock' }, { frameId: 0 }), tabId);
    const frame = await (await page.waitForSelector('#nexus-dock-iframe', { state: 'attached', timeout: 15000 })).contentFrame();
    await frame.getByTestId('media-card').first().waitFor({ timeout: 15000 });
    await page.waitForTimeout(1000);

    // Abre a tela cheia (clique no card) e depois "Editar imagem"
    const card = frame.getByTestId('media-card').first();
    const box = await card.boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.75);
    await frame.getByRole('button', { name: 'Editar imagem', exact: true }).waitFor({ timeout: 10000 });
    details.editButtonFound = true;
    await frame.getByRole('button', { name: 'Editar imagem', exact: true }).click();

    // Escopo em unified-editor-modal: evita colidir com controles da tela cheia por baixo (z-[70])
    const editor = frame.getByTestId('unified-editor-modal');
    await editor.getByRole('tab', { name: 'Ajustar', exact: true }).waitFor({ timeout: 10000 });
    await page.waitForTimeout(1200); // carregamento da imagem original (createImageBitmap)

    // 1. Ajustar: adiciona Saturação e sobe a intensidade
    await editor.getByRole('button', { name: /Saturação/ }).click();
    const satSlider = editor.getByRole('slider', { name: 'Intensidade de Saturação' });
    await satSlider.waitFor({ timeout: 5000 });
    await satSlider.fill('80').catch(async () => {
      // input range pode nao aceitar fill(): ajusta via teclado
      await satSlider.focus();
      for (let i = 0; i < 30; i++) await frame.locator('body').press('ArrowRight');
    });
    await page.waitForTimeout(400);
    details.saturationValue = await satSlider.inputValue().catch(() => null);

    // 1b. Ajuste local (fase 2): adiciona Preto e branco só numa área pintada dentro do quadrado azul
    // e confere que o pixel pintado fica quase cinza enquanto o pixel fora, ainda dentro do quadrado
    // azul, continua colorido (a mascara localiza o efeito em vez de aplicar na imagem toda).
    await editor.getByRole('button', { name: /Preto e branco/ }).click();
    const grayscaleLayer = editor.getByTestId('adjust-layer-grayscale');
    await grayscaleLayer.waitFor({ timeout: 5000 });
    await grayscaleLayer.getByRole('button', { name: 'Só esta área' }).click();
    await page.waitForTimeout(200);
    const maskCanvas = editor.getByTestId('editor-mask-canvas');
    const mBox = await maskCanvas.boundingBox();
    // Traço dentro do quadrado azul (40..160 de 200), bem afastado do ponto de amostra "fora".
    await page.mouse.move(mBox.x + mBox.width * 0.4, mBox.y + mBox.height * 0.4);
    await page.mouse.down();
    await page.mouse.move(mBox.x + mBox.width * 0.55, mBox.y + mBox.height * 0.55, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(400);
    const previewCanvasEarly = editor.getByTestId('editor-preview-canvas');
    const spread = async (x, y) => previewCanvasEarly.evaluate(
      (c, [px, py]) => {
        const d = c.getContext('2d').getImageData(px, py, 1, 1).data;
        return Math.max(d[0], d[1], d[2]) - Math.min(d[0], d[1], d[2]);
      },
      [x, y]
    );
    details.maskedPixelSpread = await spread(95, 95); // dentro do traço pintado
    details.unmaskedBluePixelSpread = await spread(150, 150); // dentro do quadrado azul, fora do traço

    // 2. Cortar e converter: 1:1 (a fixture ja e 200x200, entao so confirma que o corte 1:1 funciona)
    await editor.getByRole('tab', { name: 'Cortar e converter', exact: true }).click();
    await editor.getByRole('button', { name: '1:1 Quadrado' }).click();
    await page.waitForTimeout(400);

    // 3. Pintar: um traço no meio do canvas
    await editor.getByRole('tab', { name: 'Pintar', exact: true }).click();
    await page.waitForTimeout(300);
    const paintCanvas = editor.getByTestId('editor-paint-canvas');
    const pBox = await paintCanvas.boundingBox();
    await page.mouse.move(pBox.x + pBox.width * 0.3, pBox.y + pBox.height * 0.3);
    await page.mouse.down();
    await page.mouse.move(pBox.x + pBox.width * 0.6, pBox.y + pBox.height * 0.6, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    details.paintedPixels = await paintCanvas.evaluate((c) => {
      const ctx = c.getContext('2d');
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      let nonTransparent = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 0) nonTransparent++;
      return nonTransparent;
    });

    // 4. Remover fundo: liga, mede a borda (branca na fixture) no canvas de preview
    await editor.getByRole('tab', { name: 'Remover fundo', exact: true }).click();
    await editor.getByRole('checkbox', { name: 'Remover fundo' }).check();
    await page.waitForTimeout(500);
    const previewCanvas = editor.getByTestId('editor-preview-canvas');
    details.cornerAlphaAfterRemoval = await previewCanvas.evaluate((c) => {
      const ctx = c.getContext('2d');
      const d = ctx.getImageData(2, 2, 1, 1).data; // canto: era fundo branco na fixture
      return d[3]; // alfa: deveria cair perto de 0
    });

    // Estado final do canvas de preview (dimensoes apos corte/escala)
    details.finalDims = await previewCanvas.evaluate((c) => ({ w: c.width, h: c.height }));

    // 4b. Camadas de conteudo (fase 3): adiciona um retangulo, confere que aparece na posicao padrao,
    // arrasta para outra posicao e confere que o retangulo "andou" (nao ficou nos dois lugares).
    await editor.getByRole('tab', { name: 'Camadas', exact: true }).click();
    await page.waitForTimeout(200);
    await editor.getByRole('button', { name: 'Retângulo', exact: true }).click();
    const contentCanvas = editor.getByTestId('editor-content-canvas');
    await page.waitForTimeout(200);
    const pixelAt = async (canvas, fx, fy) => canvas.evaluate(
      (c, [px, py]) => Array.from(c.getContext('2d').getImageData(px, py, 1, 1).data),
      [Math.round(fx * 200), Math.round(fy * 200)]
    );
    const isRedDominant = (d) => d[3] > 0 && d[0] > d[1] + 30 && d[0] > d[2] + 30;
    details.rectAtDefaultSpotBeforeMove = await pixelAt(contentCanvas, 0.5, 0.35); // (100,70): dentro do retangulo padrao (40..200, 40..100)
    const cBox = await contentCanvas.boundingBox();
    await page.mouse.move(cBox.x + cBox.width * 0.5, cBox.y + cBox.height * 0.35);
    await page.mouse.down();
    await page.mouse.move(cBox.x + cBox.width * 0.5, cBox.y + cBox.height * 0.85, { steps: 5 }); // desloca +100px em y
    await page.mouse.up();
    await page.waitForTimeout(300);
    details.rectAtOldSpotAfterMove = await pixelAt(contentCanvas, 0.5, 0.35);
    details.rectAtNewSpotAfterMove = await pixelAt(contentCanvas, 0.5, 0.85);

    // Salva o projeto (preserva a camada movida), fecha o editor e reabre para conferir que a camada
    // volta com a mesma posicao — unica forma de reabrir para editar depois (o PNG achatado nao guarda isso).
    const projectDownloadPromise = page.waitForEvent('download', { timeout: 15000 });
    await editor.getByRole('button', { name: 'Salvar projeto', exact: true }).click();
    const projectDownload = await projectDownloadPromise;
    const projectPath = path.join(outDir, 'unified-editor-project.json');
    await projectDownload.saveAs(projectPath);
    details.projectFileBytesLength = fs.statSync(projectPath).size;

    await editor.getByTestId('editor-footer-close-button').click();
    await page.waitForTimeout(300);
    await frame.getByRole('button', { name: 'Editar imagem', exact: true }).click();
    await editor.getByRole('tab', { name: 'Camadas', exact: true }).waitFor({ timeout: 10000 });
    await page.waitForTimeout(1200);
    await editor.getByRole('tab', { name: 'Camadas', exact: true }).click();
    details.layerListEmptyAfterReopenFresh = await editor.getByTestId('content-layer-shape').count();

    const [fileChooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      editor.getByRole('button', { name: 'Abrir projeto', exact: true }).click(),
    ]);
    await fileChooser.setFiles(projectPath);
    await page.waitForTimeout(500);
    details.layerCountAfterOpenProject = await editor.getByTestId('content-layer-shape').count();
    details.rectAtNewSpotAfterReopenProject = await pixelAt(editor.getByTestId('editor-content-canvas'), 0.5, 0.85);

    // 5. Salvar
    const downloadPromise = page.waitForEvent('download', { timeout: 15000 });
    await editor.getByRole('button', { name: 'Baixar imagem editada', exact: true }).click();
    const download = await downloadPromise;
    const savedPath = path.join(outDir, 'unified-editor-saved.png');
    await download.saveAs(savedPath);
    const savedBytes = fs.readFileSync(savedPath);
    details.savedFile = readPngIHDR(savedBytes);
    details.savedBytesLength = savedBytes.length;
    // Decodifica o PNG achatado final no proprio navegador pra confirmar que o retangulo (movido,
    // depois restaurado por "Abrir projeto") foi mesmo composto no arquivo, na posicao nova.
    details.savedFilePixelAtRectNewSpot = await page.evaluate(async ([b64, px, py]) => {
      const img = new Image();
      await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; img.src = `data:image/png;base64,${b64}`; });
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      return Array.from(ctx.getImageData(px, py, 1, 1).data);
    }, [savedBytes.toString('base64'), Math.round(0.5 * 200), Math.round(0.85 * 200)]);

    await page.screenshot({ path: path.join(outDir, 'unified-editor-fixture.png') });

    const checks = [
      ['1 botao "Editar imagem" abre o editor unificado', details.editButtonFound === true],
      ['2 slider de intensidade da Saturação aceita valor (nao e liga/desliga)', Number(details.saturationValue) >= 50],
      ['3 traço do pincel gera pixels nao transparentes no canvas de pintura', details.paintedPixels > 0],
      ['3b ajuste local: pixel fora do traço continua colorido (quadrado azul)', details.unmaskedBluePixelSpread > 60],
      ['3c ajuste local: pixel dentro do traço fica bem mais proximo do cinza', details.maskedPixelSpread < details.unmaskedBluePixelSpread * 0.75],
      ['4 remover fundo torna o canto (fundo branco da fixture) transparente', details.cornerAlphaAfterRemoval < 40],
      ['5 corte 1:1 resulta em canvas quadrado', details.finalDims.w === details.finalDims.h && details.finalDims.w > 0],
      ['6 salvar gera um PNG com as dimensoes do canvas final', details.savedFile.width === details.finalDims.w && details.savedFile.height === details.finalDims.h],
      ['7 arquivo salvo nao esta vazio', details.savedBytesLength > 500],
      ['8 camada de conteudo: retangulo aparece na posicao padrao (canvas de camadas)', isRedDominant(details.rectAtDefaultSpotBeforeMove)],
      ['9 camada de conteudo: mover tira o retangulo da posicao antiga', !isRedDominant(details.rectAtOldSpotAfterMove)],
      ['10 camada de conteudo: mover coloca o retangulo na posicao nova', isRedDominant(details.rectAtNewSpotAfterMove)],
      ['11 reabrir o editor (fechar + "Editar imagem" de novo) comeca sem camadas de conteudo', details.layerListEmptyAfterReopenFresh === 0],
      ['12 abrir projeto restaura a camada de conteudo salva', details.layerCountAfterOpenProject === 1],
      ['13 abrir projeto restaura a posicao exata da camada (nao volta pro padrao)', isRedDominant(details.rectAtNewSpotAfterReopenProject)],
      ['14 baixar imagem editada compoe a camada de conteudo no arquivo achatado final', isRedDominant(details.savedFilePixelAtRectNewSpot)],
    ];
    const passed = checks.filter(([, ok]) => ok).length;
    checks.forEach(([name, ok]) => console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${name}`));
    console.log(JSON.stringify(details, null, 1));
    fs.writeFileSync(path.join(outDir, 'unified-editor-fixture.json'), JSON.stringify({ runAt: new Date().toISOString(), checks, details }, null, 2));
    console.log(`RESULTADO: ${passed} passaram, ${checks.length - passed} falharam`);
    await ctx.close();
    process.exit(passed === checks.length ? 0 : 1);
  } catch (err) {
    console.error('[unified-editor-fixture] erro fatal:', err);
    console.log(JSON.stringify(details, null, 1));
    await ctx.close();
    process.exit(2);
  }
}

main();
