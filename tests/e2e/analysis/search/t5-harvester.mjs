// T5: botao "Abrir Harvester de Citações & Paralelos" do inspector (researcher) — verifica se algo abre.
import fs from 'fs';
import { launch, openDock, sleep, OUT } from './lib.mjs';

async function run() {
  const { context, sw } = await launch();
  const R = { runAt: new Date().toISOString(), site: 'https://unsplash.com/' };
  try {
    const page = await context.newPage();
    await page.goto(R.site, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await sleep(6000);
    const { frame } = await openDock(page, sw, page.url());
    await frame.locator('button[title="Pesquisar Mídias"]').click();
    await frame.locator('input[placeholder^="Pesquisar por título"]').focus();
    await page.keyboard.press('Control+k');
    await sleep(900);
    const pal = frame.locator('input[placeholder^="Digite um comando"]');
    await pal.fill('citações');
    await pal.press('Enter');
    await sleep(2500);
    const harvester = frame.getByRole('button', { name: /Abrir Harvester de Citações/ });
    R.harvesterButtonVisible = await harvester.isVisible().catch(() => false);
    const snapshot = () => frame.evaluate(() => ({
      text: document.body.innerText,
      overlays: document.querySelectorAll('div.fixed').length,
      quoteUi: /Pesquisar citações|Paralelos Conceituais|ABNT|Wikiquote/i.test(document.body.innerText),
    }));
    const before = await snapshot();
    await page.screenshot({ path: `${OUT}/shots/t5-harvester-before.png` });
    if (R.harvesterButtonVisible) {
      await harvester.scrollIntoViewIfNeeded();
      await harvester.click();
      await sleep(2500);
    }
    const after = await snapshot();
    await page.screenshot({ path: `${OUT}/shots/t5-harvester-after.png` });
    R.before = { overlays: before.overlays, quoteUi: before.quoteUi, textLength: before.text.length };
    R.after = { overlays: after.overlays, quoteUi: after.quoteUi, textLength: after.text.length };
    R.bodyTextChanged = before.text !== after.text;
    R.newTextSample = after.text.replace(before.text, '').replace(/\s+/g, ' ').slice(0, 300);
  } catch (e) {
    R.exception = String(e?.message || e).split('\n')[0].slice(0, 300);
  } finally {
    fs.writeFileSync(`${OUT}/t5-harvester.json`, JSON.stringify(R, null, 2));
    console.log(JSON.stringify(R, null, 2));
    await context.close();
  }
}
run();
