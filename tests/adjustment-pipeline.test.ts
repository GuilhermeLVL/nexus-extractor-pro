/**
 * Pilha de ajustes nao destrutiva do editor unificado (openspec/changes/unified-media-editor-phase1).
 * Execucao: npx tsx tests/adjustment-pipeline.test.ts
 */

import {
  ADJUSTMENT_TYPES,
  adjustmentLabel,
  addStrokeToLayer,
  buildFilterString,
  createAdjustmentLayer,
  featherToBlurPx,
  flowToAlpha,
  setLayerScope,
  setMaskFeather,
  undoLastStroke,
  type AdjustmentLayer,
  type BrushStroke,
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

// --- Fase 2: ajuste local (mascara de pincel) ---------------------------------------------------

// 9. flowToAlpha e featherToBlurPx: 0 no minimo, 100 no maximo, faixa limitada
assert(flowToAlpha(0) === 0 && flowToAlpha(100) === 1, 'flowToAlpha: 0->0, 100->1');
assert(flowToAlpha(50) === 0.5, 'flowToAlpha: 50->0.5');
assert(flowToAlpha(-10) === 0 && flowToAlpha(200) === 1, 'flowToAlpha: fora da faixa e limitado (0-100)');
assert(featherToBlurPx(0) === 0, 'featherToBlurPx: 0 -> sem desfoque (borda nitida)');
assert(featherToBlurPx(100) > featherToBlurPx(50) && featherToBlurPx(50) > featherToBlurPx(0), 'featherToBlurPx: monotonico');

// 10. setLayerScope: "local" comeca sem traco nenhum; "global" descarta a mascara
{
  const layer = createAdjustmentLayer('saturation', 60);
  assert(layer.mask.kind === 'global', 'camada nova comeca global');
  const local = setLayerScope(layer, 'local');
  assert(local.mask.kind === 'brush' && local.mask.strokes.length === 0, 'virar "local" comeca com a mascara vazia');
  const backToGlobal = setLayerScope(local, 'global');
  assert(backToGlobal.mask.kind === 'global', 'voltar para "global" descarta a mascara de pincel');
}

// 11. addStrokeToLayer: acumula tracos; sem efeito numa camada global
{
  const stroke1: BrushStroke = { points: [{ x: 0, y: 0 }, { x: 10, y: 10 }], radius: 8, flow: 40 };
  const stroke2: BrushStroke = { points: [{ x: 5, y: 5 }], radius: 8, flow: 40 };
  let layer = setLayerScope(createAdjustmentLayer('brightness'), 'local');
  layer = addStrokeToLayer(layer, stroke1);
  assert(layer.mask.kind === 'brush' && layer.mask.strokes.length === 1, 'primeiro traco entra na mascara');
  layer = addStrokeToLayer(layer, stroke2);
  assert(layer.mask.kind === 'brush' && layer.mask.strokes.length === 2, 'segundo traco se acumula, nao substitui');

  const globalLayer = createAdjustmentLayer('brightness');
  const unchanged = addStrokeToLayer(globalLayer, stroke1);
  assert(unchanged.mask.kind === 'global', 'addStrokeToLayer nao tem efeito numa camada global');
}

// 12. undoLastStroke: remove so o ultimo, preserva os anteriores; sem tracos, nao quebra
{
  const s = (n: number): BrushStroke => ({ points: [{ x: n, y: n }], radius: 5, flow: 50 });
  let layer = setLayerScope(createAdjustmentLayer('contrast'), 'local');
  layer = addStrokeToLayer(layer, s(1));
  layer = addStrokeToLayer(layer, s(2));
  layer = addStrokeToLayer(layer, s(3));
  layer = undoLastStroke(layer);
  assert(layer.mask.kind === 'brush' && layer.mask.strokes.length === 2, 'desfazer remove so o ultimo traco (2 continuam)');
  assert(layer.mask.kind === 'brush' && layer.mask.strokes[0].points[0].x === 1 && layer.mask.strokes[1].points[0].x === 2, 'os tracos que restam sao os dois primeiros, na ordem');
  const empty = setLayerScope(createAdjustmentLayer('contrast'), 'local');
  assert(undoLastStroke(empty).mask.kind === 'brush', 'desfazer sem traco nenhum nao quebra');
}

// 13. setMaskFeather: muda so a pluma, mantem os tracos; sem efeito numa camada global
{
  let layer = setLayerScope(createAdjustmentLayer('blur'), 'local');
  layer = addStrokeToLayer(layer, { points: [{ x: 1, y: 1 }], radius: 4, flow: 70 });
  layer = setMaskFeather(layer, 80);
  assert(layer.mask.kind === 'brush' && layer.mask.feather === 80 && layer.mask.strokes.length === 1, 'pluma mudou, traco continua');
  const globalLayer = createAdjustmentLayer('blur');
  assert(setMaskFeather(globalLayer, 80).mask.kind === 'global', 'setMaskFeather nao tem efeito numa camada global');
}

// 14. Trocar de "local" para "global" e voltar para "local" comeca vazio de novo (nao restaura tracos antigos)
{
  let layer = setLayerScope(createAdjustmentLayer('saturation'), 'local');
  layer = addStrokeToLayer(layer, { points: [{ x: 9, y: 9 }], radius: 6, flow: 60 });
  layer = setLayerScope(layer, 'global');
  layer = setLayerScope(layer, 'local');
  assert(layer.mask.kind === 'brush' && layer.mask.strokes.length === 0, 'voltar a "local" depois de "global" comeca sem tracos');
}

console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam`);
if (failed > 0) process.exit(1);
