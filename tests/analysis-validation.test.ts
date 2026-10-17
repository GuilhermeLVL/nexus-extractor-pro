/**
 * Validacao da analise de imagem (src/services/ai/analysisValidation.ts). Casos vindos de
 * saidas reais do moondream via Ollama (2026-09-23): JSON valido mas ecoando a instrucao.
 */
import { sanitizeAnalysis, isUsableAnalysis, isInstructionEcho } from '../src/services/ai/analysisValidation';

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean, detail = '') {
  if (cond) { passed++; console.log(`  [PASS] ${name}`); } else { failed++; console.log(`  [FAIL] ${name} ${detail}`); }
}

console.log('\n[analysis-validation]');
const echoed = sanitizeAnalysis({ caption: '', tags: ['ate 8 tags'], palette: ['#HEX das 5 cores dominantes'], detectedObjects: ['objetos visiveis'], imageToPrompt: { midjourney: 'prompt em ingles', flux: 'prompt em ingles' } });
check('eco real do moondream vira analise vazia', echoed.tags.length === 0 && echoed.detectedObjects.length === 0 && !echoed.imageToPrompt, JSON.stringify(echoed));
check('analise vazia nao e utilizavel (rota devolve 502 AI_BAD_OUTPUT)', !isUsableAnalysis(echoed));

const good = sanitizeAnalysis({ caption: ' Quadrado vermelho sobre fundo branco ', category: 'Arte Digital', tags: ['vermelho', 'Vermelho', 'quadrado', ''], palette: ['#DC141E', 'vermelho', '#ffffff'], detectedObjects: ['quadrado'], detectedText: [], imageToPrompt: { midjourney: 'red square --ar 1:1 --v 6.0 --style raw', flux: 'A red square.' } });
check('analise real e mantida', isUsableAnalysis(good) && good.caption === 'Quadrado vermelho sobre fundo branco');
check('tags deduplicadas sem vazias', good.tags.join(',') === 'vermelho,quadrado', good.tags.join(','));
check('paleta so com #RRGGBB', good.palette.join(',') === '#DC141E,#ffffff');
check('prompts preservados', good.imageToPrompt?.midjourney.includes('--style raw') === true);
check('entrada invalida nao quebra', !isUsableAnalysis(sanitizeAnalysis(null)) && !isUsableAnalysis(sanitizeAnalysis({ tags: 'x' })));
check('texto normal nao e confundido com eco', !isInstructionEcho('gato laranja') && isInstructionEcho('ate 8 tags'));

console.log(`RESULTADO: ${passed} passaram, ${failed} falharam`);
if (failed > 0) process.exit(1);
