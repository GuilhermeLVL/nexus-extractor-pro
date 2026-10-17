/** Legendas pareadas para dataset LoRA (src/utils/loraCaption.ts): so dado real, sem legenda generica. */
import { buildLoraCaption, pairedCaptionName } from '../src/utils/loraCaption';

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean, detail = '') {
  if (cond) { passed++; console.log(`  [PASS] ${name}`); } else { failed++; console.log(`  [FAIL] ${name} ${detail}`); }
}

console.log('\n[lora-caption]');
check('sem analise de IA -> null (nada inventado)', buildLoraCaption(undefined) === null && buildLoraCaption({ tags: [] }) === null);
const txt = buildLoraCaption({ caption: 'Gato laranja\nno sofá', tags: ['Gato', 'sofá', 'gato'], detectedObjects: ['almofada, azul'] });
check('legenda + tags deduplicadas em minusculas', txt === 'Gato laranja no sofá, gato, sofá, almofada  azul', String(txt));
check('trigger word vem primeiro', buildLoraCaption({ tags: ['x'] }, 'nxstyle') === 'nxstyle, x');
check('nome pareado troca a extensao', pairedCaptionName('web_image_1_1.webp') === 'web_image_1_1.txt');
check('sem legenda generica tipo "8k"', !/8k|high quality/i.test(String(txt)));

console.log(`RESULTADO: ${passed} passaram, ${failed} falharam`);
if (failed > 0) process.exit(1);
