/**
 * Camadas de CONTEÚDO do editor unificado (openspec/changes/unified-media-editor-phase3): texto,
 * forma ou uma segunda imagem sobreposta, cada uma com posição e tamanho próprios — diferente da
 * pilha de ajustes (fases 1/2), que é efeito sobre os pixels, não um objeto posicionável.
 *
 * Grupo é só metadado (`groupId` compartilhado): mover/redimensionar qualquer membro aplica a mesma
 * variação aos demais, via `applyDeltaToGroup`. Agrupar não implica excluir/duplicar em cascata.
 */

export type ContentLayerType = 'text' | 'shape' | 'image';
export type ShapeKind = 'rect' | 'ellipse';
export type TextAlign = 'left' | 'center' | 'right';

interface ContentLayerBase {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
  visible: boolean;
  groupId: string | null;
}

export interface TextContentLayer extends ContentLayerBase {
  type: 'text';
  text: string;
  color: string;
  fontSize: number;
  align: TextAlign;
  bold: boolean;
}

export interface ShapeContentLayer extends ContentLayerBase {
  type: 'shape';
  shapeKind: ShapeKind;
  fill: string;
  stroke: string;
  strokeWidth: number;
}

export interface ImageContentLayer extends ContentLayerBase {
  type: 'image';
  /** Data URL da imagem escolhida pelo usuário; reidratada em ImageBitmap só na hora de desenhar. */
  src: string;
}

export type ContentLayer = TextContentLayer | ShapeContentLayer | ImageContentLayer;

let idCounter = 0;
function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}_${Date.now()}_${idCounter}`;
}

const DEFAULT_SIZE = { width: 160, height: 60 };

export function createTextLayer(text = 'Texto', x = 40, y = 40): TextContentLayer {
  return {
    id: nextId('text'), type: 'text', x, y, width: 200, height: 50,
    opacity: 1, visible: true, groupId: null,
    text, color: '#ffffff', fontSize: 24, align: 'left', bold: false,
  };
}

export function createShapeLayer(shapeKind: ShapeKind = 'rect', x = 40, y = 40): ShapeContentLayer {
  return {
    id: nextId('shape'), type: 'shape', x, y, width: DEFAULT_SIZE.width, height: DEFAULT_SIZE.height,
    opacity: 1, visible: true, groupId: null,
    shapeKind, fill: '#ef4444', stroke: '#ffffff', strokeWidth: 0,
  };
}

export function createImageLayer(src: string, x = 40, y = 40, width = DEFAULT_SIZE.width, height = DEFAULT_SIZE.height): ImageContentLayer {
  return {
    id: nextId('image'), type: 'image', x, y, width, height,
    opacity: 1, visible: true, groupId: null, src,
  };
}

/** Membros do mesmo grupo que `id` (id incluso), ou só `[id]` se a camada não está num grupo. */
function groupMembers(layers: ContentLayer[], id: string): string[] {
  const layer = layers.find((l) => l.id === id);
  if (!layer || !layer.groupId) return [id];
  return layers.filter((l) => l.groupId === layer.groupId).map((l) => l.id);
}

/** Move a camada `id` por (dx, dy); se estiver num grupo, move os demais membros pela mesma variação. */
export function moveLayer(layers: ContentLayer[], id: string, dx: number, dy: number): ContentLayer[] {
  const members = new Set(groupMembers(layers, id));
  return layers.map((l) => (members.has(l.id) ? { ...l, x: l.x + dx, y: l.y + dy } : l));
}

/**
 * Redimensiona a camada `id` para (width, height); membros do mesmo grupo recebem a mesma variação
 * de largura/altura (mantendo a posição relativa entre eles), não o mesmo tamanho absoluto.
 */
export function resizeLayer(layers: ContentLayer[], id: string, width: number, height: number): ContentLayer[] {
  const target = layers.find((l) => l.id === id);
  if (!target) return layers;
  const dw = Math.max(10, width) - target.width;
  const dh = Math.max(10, height) - target.height;
  const members = new Set(groupMembers(layers, id));
  return layers.map((l) => (members.has(l.id)
    ? { ...l, width: Math.max(10, l.width + dw), height: Math.max(10, l.height + dh) }
    : l));
}

/** Duplica a camada `id`, deslocada, inserida logo acima da original. Nunca duplica o grupo inteiro. */
export function duplicateLayer(layers: ContentLayer[], id: string): ContentLayer[] {
  const index = layers.findIndex((l) => l.id === id);
  if (index === -1) return layers;
  const original = layers[index];
  const prefix = original.type === 'text' ? 'text' : original.type === 'shape' ? 'shape' : 'image';
  const copy: ContentLayer = { ...original, id: nextId(prefix), x: original.x + 16, y: original.y + 16, groupId: null };
  const next = [...layers];
  next.splice(index + 1, 0, copy);
  return next;
}

export function deleteLayer(layers: ContentLayer[], id: string): ContentLayer[] {
  return layers.filter((l) => l.id !== id);
}

/** Move a camada `id` uma posição para cima (renderiza mais tarde = mais acima) ou para baixo na lista. */
export function reorderLayer(layers: ContentLayer[], id: string, direction: 'up' | 'down'): ContentLayer[] {
  const index = layers.findIndex((l) => l.id === id);
  if (index === -1) return layers;
  const target = direction === 'up' ? index + 1 : index - 1;
  if (target < 0 || target >= layers.length) return layers;
  const next = [...layers];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/** Move a camada `id` para o índice `toIndex` da lista (arrastar na lista). */
export function moveLayerToIndex(layers: ContentLayer[], id: string, toIndex: number): ContentLayer[] {
  const fromIndex = layers.findIndex((l) => l.id === id);
  if (fromIndex === -1) return layers;
  const clamped = Math.max(0, Math.min(layers.length - 1, toIndex));
  const next = [...layers];
  const [item] = next.splice(fromIndex, 1);
  next.splice(clamped, 0, item);
  return next;
}

/** Agrupa duas ou mais camadas sob um novo groupId compartilhado. Menos de 2 ids não faz nada. */
export function groupLayers(layers: ContentLayer[], ids: string[]): ContentLayer[] {
  if (ids.length < 2) return layers;
  const groupId = nextId('group');
  const idSet = new Set(ids);
  return layers.map((l) => (idSet.has(l.id) ? { ...l, groupId } : l));
}

/** Desagrupa: remove o groupId de todas as camadas desse grupo, preservando posição/tamanho/conteúdo. */
export function ungroupLayers(layers: ContentLayer[], groupId: string): ContentLayer[] {
  return layers.map((l) => (l.groupId === groupId ? { ...l, groupId: null } : l));
}

/** Caixa delimitadora (menor retângulo que cobre todas as camadas visíveis de um grupo). */
export function groupBoundingBox(layers: ContentLayer[], groupId: string): { x: number; y: number; width: number; height: number } | null {
  const members = layers.filter((l) => l.groupId === groupId);
  if (members.length === 0) return null;
  const x0 = Math.min(...members.map((l) => l.x));
  const y0 = Math.min(...members.map((l) => l.y));
  const x1 = Math.max(...members.map((l) => l.x + l.width));
  const y1 = Math.max(...members.map((l) => l.y + l.height));
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}
