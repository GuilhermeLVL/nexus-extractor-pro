/** Regras dos controles de video (extension/videoControls.js, openspec/changes/video-hud-reliability). */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const code = fs.readFileSync(path.resolve('extension/videoControls.js'), 'utf8');
const sandbox: any = { URL };
sandbox.self = sandbox;
vm.runInNewContext(code, sandbox);
const VC = sandbox.NexusVideoControls;

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean, detail = '') {
  if (cond) {
    passed++;
    console.log(`  [PASS] ${name}`);
  } else {
    failed++;
    console.log(`  [FAIL] ${name} ${detail}`);
  }
}
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;

console.log('\n[video-controls] stepTime');
check('avanca 1 quadro a 30 fps', near(VC.stepTime(1, 1, 30, 10), 1 + 1 / 30));
check('recua 1 quadro a 25 fps medido', near(VC.stepTime(1, -1, 25, 10), 1 - 1 / 25));
check('duracao NaN nao volta ao inicio (bug antigo: min(0, ...))', near(VC.stepTime(5, 1, 30, NaN), 5 + 1 / 30), String(VC.stepTime(5, 1, 30, NaN)));
check('duracao Infinity (stream) nao limita', near(VC.stepTime(5, 1, 30, Infinity), 5 + 1 / 30));
check('nao passa da duracao', VC.stepTime(9.99, 1, 30, 10) === 10);
check('nao fica negativo', VC.stepTime(0.01, -1, 30, 10) === 0);
check('fps invalido cai para 30', near(VC.stepTime(0, 1, 0, 10), 1 / 30));

console.log('\n[video-controls] canBoostAudio');
check('mesma origem liberada', VC.canBoostAudio('https://site.com/v.mp4', 'https://site.com', null).ok === true);
check('blob (MSE) liberado', VC.canBoostAudio('blob:https://site.com/abc', 'https://site.com', null).ok === true);
const cross = VC.canBoostAudio('https://cdn.other.com/v.mp4', 'https://site.com', null);
check('outra origem sem CORS bloqueada com motivo', cross.ok === false && /silenciaria/.test(cross.reason), JSON.stringify(cross));
check('outra origem com crossorigin liberada', VC.canBoostAudio('https://cdn.other.com/v.mp4', 'https://site.com', 'anonymous').ok === true);
check('URL relativa resolvida contra a pagina', VC.canBoostAudio('/v.mp4', 'https://site.com', null).ok === true);
check('sem fonte bloqueada', VC.canBoostAudio('', 'https://site.com', null).ok === false);

console.log('\n[video-controls] nextLoopTime');
check('passou de B volta para A', VC.nextLoopTime(4.01, 2, 4) === 2);
check('dentro do trecho nao mexe', VC.nextLoopTime(3, 2, 4) === null);
check('sem B nao ha loop', VC.nextLoopTime(10, 2, null) === null);
check('B antes de A e invalido', VC.nextLoopTime(10, 5, 4) === null);

console.log('\n[video-controls] fpsFromSamples');
check('24 fps medidos', VC.fpsFromSamples({ presentedFrames: 10, mediaTime: 1 }, { presentedFrames: 34, mediaTime: 2 }) === 24);
check('amostra sem avanco devolve null', VC.fpsFromSamples({ presentedFrames: 10, mediaTime: 1 }, { presentedFrames: 10, mediaTime: 1 }) === null);
check('valor absurdo descartado', VC.fpsFromSamples({ presentedFrames: 0, mediaTime: 0 }, { presentedFrames: 10000, mediaTime: 1 }) === null);

console.log(`RESULTADO: ${passed} passaram, ${failed} falharam`);
if (failed > 0) process.exitCode = 1;
