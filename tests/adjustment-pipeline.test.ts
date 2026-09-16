/**
 * Pilha de ajustes nao destrutiva do editor unificado (openspec/changes/unified-media-editor-phase1).
 * Execucao: npx tsx tests/adjustment-pipeline.test.ts
 */

import {
  ADJUSTMENT_TYPES,
  adjustmentLabel,
  buildFilterString,
  createAdjustmentLayer,
  type AdjustmentLayer,
} from '../src/utils/adjustmentPipeline';

let passed = 0;
let failed = 0;
const assert = (cond: boolean, name: string) => {
  if (cond) {
    console.log(`  [PASS] ${name}`);
    passed++;
  } else {
    console.error(`  [FAIL] ${name}`);
    failed++;
  }
};

// 1. Intensidade 0 nao produz efeito algum
for (const meta of ADJUSTMENT_TYPES) {
  const layer = createAdjustmentLayer(meta.type, 0);
  assert(buildFilterString([layer]) === '', `${meta.type} em 0: sem fragmento no filtro (neutro)`);
}

// 2. Intensidade > 0 sempre produz algum fragmento reconhecivel do tipo certo
const CSS_FN: Record<string, string> = {
  brightness: 'brightness(',
  contrast: 'contrast(',
  saturation: 'saturate(',
  temperature: 'sepia(',
  blur: 'blur(',
  sharpen: 'contrast(', // realce usa contrast+saturate+brightness combinados
  grayscale: 'grayscale(',
};
for (const meta of ADJUSTMENT_TYPES) {
  const layer = createAdjustmentLayer(meta.type, 50);
  const css = buildFilterString([layer]);
  assert(css.includes(CSS_FN[meta.type]), `${meta.type} em 50: filtro contem ${CSS_FN[meta.type]} (${css})`);
}

// 3. Monotonicidade: intensidade maior produz um numero maior no fragmento (exceto blur em px, checado a parte)
function firstNumber(css: string): number {
  const m = css.match(/\(([\d.]+)/);
  return m ? Number(m[1]) : NaN;
}
for (const meta of ADJUSTMENT_TYPES) {
  const low = firstNumber(buildFilterString([createAdjustmentLayer(meta.type, 20)]));
  const high = firstNumber(buildFilterString([createAdjustmentLayer(meta.type, 90)]));
  assert(high > low, `${meta.type}: intensidade 90 gera valor maior que 20 (${low} -> ${high})`);
}

// 4. Ocultar (visible=false) remove o ajuste do filtro combinado sem afetar os outros
{
  const bright: AdjustmentLayer = { ...createAdjustmentLayer('brightness', 60) };
  const sat: AdjustmentLayer = { ...createAdjustmentLayer('saturation', 40), visible: false };
  const css = buildFilterString([bright, sat]);
  assert(css.includes('brightness(') && !css.includes('saturate('), `ajuste oculto nao entra no filtro, o visivel continua (${css})`);
}

// 5. Reexibir preserva a mesma intensidade configurada antes (o estado fica no objeto, nao se perde)
{
  const layer = createAdjustmentLayer('blur', 35);
  const hidden = { ...layer, visible: false };
  const shown = { ...hidden, visible: true };
  assert(buildFilterString([hidden]) === '', 'oculto: sem blur no filtro');
  assert(buildFilterString([shown]).includes('blur(') && shown.intensity === 35, 'reexibido: blur volta com a mesma intensidade (35)');
}

// 6. Ordem importa: desfoque antes de nitidez (realce) muda o filtro combinado vs a ordem inversa
{
  const blur = createAdjustmentLayer('blur', 50);
  const sharpen = createAdjustmentLayer('sharpen', 50);
  const a = buildFilterString([blur, sharpen]);
  const b = buildFilterString([sharpen, blur]);
  assert(a !== b, `ordem dos ajustes muda o filtro combinado (${a} vs ${b})`);
  assert(a.indexOf('blur(') < a.indexOf('contrast('), 'desfoque-depois-realce: blur aparece antes no filtro combinado');
}

// 7. Rotulos em portugues, sem termo cru
for (const meta of ADJUSTMENT_TYPES) {
  assert(adjustmentLabel(meta.type) === meta.label && !/^[a-z]+$/.test(meta.label), `rotulo de ${meta.type}: "${meta.label}"`);
}

// 8. Multiplos ajustes visiveis combinam num unico filtro, na ordem da pilha
{
  const layers = [createAdjustmentLayer('brightness', 50), createAdjustmentLayer('grayscale', 30)];
  const css = buildFilterString(layers);
  assert(css.includes('brightness(') && css.includes('grayscale('), `pilha combinada tem os dois fragmentos (${css})`);
  assert(css.indexOf('brightness(') < css.indexOf('grayscale('), 'ordem da pilha preservada no filtro combinado');
}

console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam`);
if (failed > 0) process.exit(1);
