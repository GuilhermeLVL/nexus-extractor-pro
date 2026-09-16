/**
 * Camadas de conteudo do editor unificado (openspec/changes/unified-media-editor-phase3).
 * Execucao: npx tsx tests/content-layers.test.ts
 */

import {
  createTextLayer,
  createShapeLayer,
  createImageLayer,
  moveLayer,
  resizeLayer,
  duplicateLayer,
  deleteLayer,
  reorderLayer,
  moveLayerToIndex,
  groupLayers,
  ungroupLayers,
  groupBoundingBox,
  type ContentLayer,
} from '../src/utils/contentLayers';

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

// 1. Criar camadas: cada tipo comeca visivel, sem grupo, com o conteudo pedido
{
  const text = createTextLayer('Ola', 10, 20);
  assert(text.type === 'text' && text.text === 'Ola' && text.x === 10 && text.y === 20 && text.visible && !text.groupId, 'createTextLayer: tipo, posicao e conteudo corretos');
  const shape = createShapeLayer('ellipse', 5, 5);
  assert(shape.type === 'shape' && shape.shapeKind === 'ellipse' && shape.visible, 'createShapeLayer: tipo e forma corretos');
  const image = createImageLayer('data:image/png;base64,AAA', 0, 0, 100, 80);
  assert(image.type === 'image' && image.src === 'data:image/png;base64,AAA' && image.width === 100 && image.height === 80, 'createImageLayer: src e tamanho corretos');
  assert(text.id !== shape.id && shape.id !== image.id, 'ids sao unicos entre camadas');
}

// 2. moveLayer: move so a camada pedida quando nao esta em grupo
{
  const a = createTextLayer('A', 0, 0);
  const b = createShapeLayer('rect', 100, 100);
  const moved = moveLayer([a, b], a.id, 5, -5);
  const movedA = moved.find((l) => l.id === a.id)!;
  const untouchedB = moved.find((l) => l.id === b.id)!;
  assert(movedA.x === 5 && movedA.y === -5, 'moveLayer: camada movida pelo delta pedido');
  assert(untouchedB.x === 100 && untouchedB.y === 100, 'moveLayer: camada fora do grupo nao se move');
}

// 3. moveLayer com grupo: move todos os membros pelo mesmo delta
{
  const a = createTextLayer('A', 0, 0);
  const b = createShapeLayer('rect', 50, 50);
  const c = createShapeLayer('ellipse', 200, 200);
  let layers: ContentLayer[] = groupLayers([a, b, c], [a.id, b.id]);
  layers = moveLayer(layers, a.id, 10, 20);
  const movedA = layers.find((l) => l.id === a.id)!;
  const movedB = layers.find((l) => l.id === b.id)!;
  const untouchedC = layers.find((l) => l.id === c.id)!;
  assert(movedA.x === 10 && movedA.y === 20, 'moveLayer em grupo: camada arrastada move pelo delta');
  assert(movedB.x === 60 && movedB.y === 70, 'moveLayer em grupo: outro membro do grupo move pelo mesmo delta');
  assert(untouchedC.x === 200 && untouchedC.y === 200, 'moveLayer em grupo: camada fora do grupo nao se move');
}

// 4. resizeLayer: aplica a MESMA VARIACAO (nao o mesmo tamanho absoluto) aos membros do grupo
{
  const a = createShapeLayer('rect', 0, 0); // 160x60
  const b = createShapeLayer('ellipse', 0, 0); // 160x60
  let layers: ContentLayer[] = groupLayers([a, b], [a.id, b.id]);
  layers = resizeLayer(layers, a.id, 200, 100); // dw=+40, dh=+40
  const ra = layers.find((l) => l.id === a.id)!;
  const rb = layers.find((l) => l.id === b.id)!;
  assert(ra.width === 200 && ra.height === 100, 'resizeLayer: camada redimensionada para o tamanho pedido');
  assert(rb.width === 200 && rb.height === 100, 'resizeLayer em grupo: outro membro recebe a mesma variacao (mesmo tamanho inicial)');
}
{
  const a = createShapeLayer('rect', 0, 0); // 160x60
  const b = createShapeLayer('ellipse', 0, 0);
  b.width = 300; b.height = 20; // tamanho inicial diferente
  let layers: ContentLayer[] = groupLayers([a, b], [a.id, b.id]);
  layers = resizeLayer(layers, a.id, 200, 100); // dw=+40, dh=+40
  const rb = layers.find((l) => l.id === b.id)!;
  assert(rb.width === 340 && rb.height === 60, 'resizeLayer em grupo: variacao (nao o valor absoluto) e aplicada quando os tamanhos iniciais diferem');
}
assert(resizeLayer([createShapeLayer('rect')], 'inexistente', 5, 5).length === 1, 'resizeLayer: id inexistente nao quebra');

// 5. duplicateLayer: clone deslocado, logo apos a original, sem grupo, id novo
{
  const a = createTextLayer('Original', 10, 10);
  const b = createShapeLayer('rect', 90, 90);
  let layers: ContentLayer[] = groupLayers([a, b], [a.id, b.id]);
  layers = duplicateLayer(layers, a.id);
  assert(layers.length === 3, 'duplicateLayer: adiciona uma camada, nao duplica o grupo inteiro');
  const index = layers.findIndex((l) => l.id === a.id);
  const clone = layers[index + 1];
  assert(clone.type === 'text' && (clone as any).text === 'Original', 'duplicateLayer: clone tem o mesmo conteudo');
  assert(clone.x === a.x + 16 && clone.y === a.y + 16, 'duplicateLayer: clone fica deslocado da original');
  assert(clone.id !== a.id && !clone.groupId, 'duplicateLayer: clone tem id novo e nao carrega o groupId da original');
}

// 6. deleteLayer: remove so a camada pedida
{
  const a = createTextLayer('A');
  const b = createShapeLayer('rect');
  const layers = deleteLayer([a, b], a.id);
  assert(layers.length === 1 && layers[0].id === b.id, 'deleteLayer: remove so a camada pedida');
}

// 7. reorderLayer: sobe/desce um passo; nas pontas da lista, nao faz nada
{
  const a = createTextLayer('A');
  const b = createShapeLayer('rect');
  const c = createShapeLayer('ellipse');
  let layers: ContentLayer[] = [a, b, c];
  layers = reorderLayer(layers, a.id, 'up');
  assert(layers.map((l) => l.id).join() === [b.id, a.id, c.id].join(), 'reorderLayer up: troca com o vizinho de cima');
  layers = reorderLayer(layers, c.id, 'down');
  assert(layers.map((l) => l.id).join() === [b.id, c.id, a.id].join(), 'reorderLayer down: troca com o vizinho de baixo');
  const unchanged = reorderLayer([a, b], a.id, 'down'); // 'a' ja e o primeiro (mais ao fundo); nao ha pra onde descer
  assert(unchanged.map((l) => l.id).join() === [a.id, b.id].join(), 'reorderLayer: na ponta da lista nao muda nada');
}

// 8. moveLayerToIndex: move para o indice pedido, limitado aos extremos da lista
{
  const a = createTextLayer('A');
  const b = createShapeLayer('rect');
  const c = createShapeLayer('ellipse');
  let layers: ContentLayer[] = moveLayerToIndex([a, b, c], c.id, 0);
  assert(layers.map((l) => l.id).join() === [c.id, a.id, b.id].join(), 'moveLayerToIndex: move para o inicio da lista');
  layers = moveLayerToIndex([a, b, c], a.id, 99);
  assert(layers.map((l) => l.id).join() === [b.id, c.id, a.id].join(), 'moveLayerToIndex: indice fora da faixa e limitado ao fim da lista');
}

// 9. groupLayers / ungroupLayers: agrupar precisa de 2+; desagrupar preserva posicao/tamanho/conteudo
{
  const a = createTextLayer('A', 1, 2);
  const b = createShapeLayer('rect', 3, 4);
  const onlyOne = groupLayers([a, b], [a.id]);
  assert(onlyOne.every((l) => l.groupId === null), 'groupLayers: um id sozinho nao agrupa nada');
  let layers: ContentLayer[] = groupLayers([a, b], [a.id, b.id]);
  const groupId = layers.find((l) => l.id === a.id)!.groupId;
  assert(!!groupId && layers.every((l) => l.groupId === groupId), 'groupLayers: as duas camadas recebem o mesmo groupId');
  layers = ungroupLayers(layers, groupId!);
  const ua = layers.find((l) => l.id === a.id)!;
  const ub = layers.find((l) => l.id === b.id)!;
  assert(!ua.groupId && !ub.groupId, 'ungroupLayers: groupId removido das duas');
  assert(ua.x === 1 && ua.y === 2 && (ua as any).text === 'A', 'ungroupLayers: preserva posicao e conteudo da primeira camada');
  assert(ub.x === 3 && ub.y === 4, 'ungroupLayers: preserva posicao da segunda camada');
}

// 10. groupBoundingBox: menor retangulo que cobre todos os membros; sem grupo -> null
{
  const a = createTextLayer('A', 0, 0); // 200x50 -> 0..200, 0..50
  const b = createShapeLayer('rect', 150, 30); // 160x60 -> 150..310, 30..90
  let layers: ContentLayer[] = groupLayers([a, b], [a.id, b.id]);
  const groupId = layers.find((l) => l.id === a.id)!.groupId!;
  const box = groupBoundingBox(layers, groupId);
  assert(box !== null && box.x === 0 && box.y === 0 && box.width === 310 && box.height === 90, `groupBoundingBox: cobre as duas camadas (${JSON.stringify(box)})`);
  assert(groupBoundingBox([a], 'grupo-inexistente') === null, 'groupBoundingBox: grupo inexistente retorna null');
}

console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam`);
if (failed > 0) process.exit(1);
