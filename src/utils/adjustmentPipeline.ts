/**
 * Pilha de ajustes não destrutiva do editor unificado (openspec/changes/unified-media-editor-phase1).
 *
 * Cada AdjustmentLayer guarda tipo + intensidade (0-100, 0 = sem efeito) + visibilidade; nunca o
 * resultado já aplicado. A pilha inteira é recalculada a partir da imagem original a cada mudança
 * (buildFilterString + applyAdjustmentStack), então ocultar/reordenar/remover um ajuste nunca perde
 * informação dos outros nem exige desfazer em cascata.
 *
 * mask fica sempre { kind: 'global' } nesta fase (o tipo já inclui 'brush'/'gradient' para a fase 2,
 * de ajuste local, sem quebrar quem salvar um AdjustmentLayer agora).
 */

export type AdjustmentType =
  | 'brightness'
  | 'contrast'
  | 'saturation'
  | 'blur'
  | 'grayscale'
  | 'sharpen'
  | 'temperature';

export interface BrushStroke {
  points: { x: number; y: number }[];
  radius: number;
}

export type AdjustmentMask =
  | { kind: 'global' }
  | { kind: 'brush'; strokes: BrushStroke[]; feather: number }
  | { kind: 'gradient'; from: { x: number; y: number }; to: { x: number; y: number } };

export interface AdjustmentLayer {
  id: string;
  type: AdjustmentType;
  /** 0-100. 0 = sem efeito algum (estado neutro). */
  intensity: number;
  visible: boolean;
  mask: AdjustmentMask;
}

export interface AdjustmentTypeMeta {
  type: AdjustmentType;
  label: string;
  /** Unidade mostrada ao lado do valor (ex.: "%"); vazio quando o numero basta. */
  unit: string;
}

export const ADJUSTMENT_TYPES: AdjustmentTypeMeta[] = [
  { type: 'brightness', label: 'Brilho', unit: '%' },
  { type: 'contrast', label: 'Contraste', unit: '%' },
  { type: 'saturation', label: 'Saturação', unit: '%' },
  { type: 'temperature', label: 'Temperatura', unit: '%' },
  { type: 'blur', label: 'Desfoque', unit: '%' },
  { type: 'sharpen', label: 'Realce', unit: '%' },
  { type: 'grayscale', label: 'Preto e branco', unit: '%' },
];

export function adjustmentLabel(type: AdjustmentType): string {
  return ADJUSTMENT_TYPES.find((t) => t.type === type)?.label || type;
}

let layerIdCounter = 0;
export function createAdjustmentLayer(type: AdjustmentType, intensity = 50): AdjustmentLayer {
  layerIdCounter += 1;
  return { id: `adj_${Date.now()}_${layerIdCounter}`, type, intensity, visible: true, mask: { kind: 'global' } };
}

/** Fragmento de filtro CSS para UM ajuste, na intensidade dada. t = intensidade/100, sempre 0 a 1. */
function fragmentFor(type: AdjustmentType, intensity: number): string {
  const t = Math.max(0, Math.min(100, intensity)) / 100;
  switch (type) {
    case 'brightness':
      // 0 = 100% (sem mudanca), 100 = 180% (bem mais claro)
      return `brightness(${100 + t * 80}%)`;
    case 'contrast':
      return `contrast(${100 + t * 100}%)`;
    case 'saturation':
      // Só aumenta a saturação; reduzir até cinza é o ajuste "Preto e branco" à parte.
      return `saturate(${100 + t * 150}%)`;
    case 'temperature':
      // Aproximação via sepia: desloca a imagem para tons quentes sem depender de manipulação
      // pixel a pixel (fora do orçamento desta fase; ver plano, fase futura de ajuste por canal).
      return `sepia(${t * 60}%)`;
    case 'blur':
      return `blur(${t * 10}px)`;
    case 'sharpen':
      // Mesma combinação já usada (fixa) no realce binário do Lightbox, agora proporcional à
      // intensidade: em 100 reproduz exatamente o efeito antigo (contrast 180%, saturate 140%,
      // brightness 110%).
      return `contrast(${100 + t * 80}%) saturate(${100 + t * 40}%) brightness(${100 + t * 10}%)`;
    case 'grayscale':
      return `grayscale(${t * 100}%)`;
    default:
      return '';
  }
}

/** Filtro CSS combinado de todos os ajustes visíveis, na ordem em que aparecem na pilha. */
export function buildFilterString(layers: AdjustmentLayer[]): string {
  return layers
    .filter((l) => l.visible && l.intensity > 0)
    .map((l) => fragmentFor(l.type, l.intensity))
    .join(' ')
    .trim();
}

/**
 * Redesenha `source` em `canvas` com a pilha de ajustes aplicada (ctx.filter). Sempre a partir da
 * imagem original: nunca reaplica sobre um canvas já filtrado, então a pilha continua editável.
 * extraTransform (ex.: "scaleX(-1)") entra antes do drawImage, para Espelhar/Negativo binários que
 * ficam fora da pilha de ajustes.
 */
export function applyAdjustmentStack(
  canvas: HTMLCanvasElement,
  source: CanvasImageSource,
  width: number,
  height: number,
  layers: AdjustmentLayer[],
  options: { invert?: boolean; mirror?: boolean } = {}
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  canvas.width = width;
  canvas.height = height;
  ctx.save();
  ctx.clearRect(0, 0, width, height);
  const fragments = [buildFilterString(layers)];
  if (options.invert) fragments.push('invert(1)');
  ctx.filter = fragments.filter(Boolean).join(' ') || 'none';
  if (options.mirror) {
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, 0, 0, width, height);
  ctx.restore();
}
