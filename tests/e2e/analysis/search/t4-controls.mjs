// T4: controles. (a) Bing: formato usado pelo app x formato atual, mesma imagem publica.
// (b) Ctrl+K com foco na pagina host (fora do iframe do dock).
import fs from 'fs';
import { launch, openDock, probeEngineUrl, sleep, OUT } from './lib.mjs';

const IMG = 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f9/Biblioteca_nacional_rio_janeiro.jpg/330px-Biblioteca_nacional_rio_janeiro.jpg';
const enc = encodeURIComponent(IMG);

async function run() {
  const { context, sw } = await launch();
  const R = { runAt: new Date().toISOString(), image: IMG, bing: {}, hostCtrlK: {} };
  try {
    R.bing.appFormat = await probeEngineUrl(context, `https://www.bing.com/images/searchbyimage?cbir=sbi&imgurl=${enc}`, 't4-bing-app-format');
    R.bing.currentFormat = await probeEngineUrl(context, `https://www.bing.com/images/search?view=detailv2&iss=sbi&form=SBIVSP&sbisrc=UrlPaste&q=imgurl:${enc}`, 't4-bing-current-format');

    const page = await context.newPage();
    await page.goto('https://unsplash.com/', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await sleep(6000);
    const { frame } = await openDock(page, sw, page.url());
    if (frame) {
      await page.mouse.click(200, 600); // foco na pagina host
      await sleep(300);
      R.hostCtrlK.activeElementIsIframe = await page.evaluate(() => document.activeElement?.id === 'nexus-dock-iframe');
      await page.keyboard.press('Control+k');
      await sleep(1200);
      R.hostCtrlK.paletteOpened = await frame.locator('input[placeholder^="Digite um comando"]').isVisible().catch(() => false);
      R.hostCtrlK.hostUrlAfter = page.url();
      await page.screenshot({ path: `${OUT}/shots/t4-host-ctrlk.png` });
    } else {
      R.hostCtrlK.note = 'dock nao injetado';
    }
  } catch (e) {
    R.exception = String(e?.stack || e).slice(0, 600);
  } finally {
    fs.writeFileSync(`${OUT}/t4-controls.json`, JSON.stringify(R, null, 2));
    console.log(JSON.stringify(R, null, 2));
    await context.close();
  }
}
run();
