/**
 * Pilha de ajustes não destrutiva do editor unificado (openspec/changes/unified-media-editor-phase1
 * e, para máscara/ajuste local, unified-media-editor-phase2).
 *
 * Cada AdjustmentLayer guarda tipo + intensidade (0-100, 0 = sem efeito) + visibilidade + máscara;
 * nunca o resultado já aplicado. A pilha inteira é recalculada a partir da imagem original a cada
 * mudança (applyAdjustmentStack), então ocultar/reordenar/remover um ajuste ou desfazer um traço da
 * máscara nunca perde informação dos outros nem exige desfazer em cascata.
 *
 * Composição por camada (fase 2): cada ajuste é desenhado sobre uma cópia do estado atual, recortado
 * pela máscara, e composto de volta — o mesmo modelo de "camada de ajuste com máscara" do Photoshop/
 * Lightroom. Uma camada com mask.kind === 'global' produz o mesmo resultado da fase 1 (a máscara
 * "recorta" a imagem inteira, ou seja, não recorta nada).
 */

export type AdjustmentType =
  | 'brightness'
  | 'contrast'
  | 'saturation'
  | 'blur'
  | 'grayscale'
  | 'sharpen'
  | 'temperature';

export interface Point {
  x: number;
  y: number;
}

export interface BrushStroke {
  points: Point[];
  /** Raio do pincel em pixels do canvas de trabalho. */
  radius: number;
  /** Fluxo desta passada, 0-100: opacidade de UMA passada. Passadas repetidas se acumulam. */
  flow: number;
}

export type AdjustmentMask =
  | { kind: 'global' }
  | { kind: 'brush'; strokes: BrushStroke[]; feather: number }
  | { kind: 'gradient'; from: Point; to: Point };

/** Fluxo (0-100, "quanto desta passada") -> alfa de desenho (0-1). Fora da faixa é limitado. */
export function flowToAlpha(flow: number): number {
  return Math.max(0, Math.min(100, flow)) / 100;
}

/** Pluma (0-100, "dureza da borda") -> raio de desfoque em pixels aplicado à máscara. 0 = borda nítida. */
export function featherToBlurPx(feather: number): number {
  return (Math.max(0, Math.min(100, feather)) / 100) * 24;
}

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

/** Troca a abrangência da camada. Virar "só esta área" começa sem traço nenhum (nada pintado ainda). */
export function setLayerScope(layer: AdjustmentLayer, scope: 'global' | 'local'): AdjustmentLayer {
  if (scope === 'global') return { ...layer, mask: { kind: 'global' } };
  if (layer.mask.kind === 'brush') return layer;
  return { ...layer, mask: { kind: 'brush', strokes: [], feather: 40 } };
}

/** Acrescenta um traço à máscara de pincel da camada. Sem efeito se a camada não tiver máscara local. */
export function addStrokeToLayer(layer: AdjustmentLayer, stroke: BrushStroke): AdjustmentLayer {
  if (layer.mask.kind !== 'brush') return layer;
  return { ...layer, mask: { ...layer.mask, strokes: [...layer.mask.strokes, stroke] } };
}

/** Desfaz só o último traço pintado nesta camada; os anteriores continuam. */
export function undoLastStroke(layer: AdjustmentLayer): AdjustmentLayer {
  if (layer.mask.kind !== 'brush' || layer.mask.strokes.length === 0) return layer;
  return { ...layer, mask: { ...layer.mask, strokes: layer.mask.strokes.slice(0, -1) } };
}

/** Muda a Pluma (dureza da borda) da máscara de pincel da camada. */
export function setMaskFeather(layer: AdjustmentLayer, feather: number): AdjustmentLayer {
  if (layer.mask.kind !== 'brush') return layer;
  return { ...layer, mask: { ...layer.mask, feather } };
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

/** Desenha os traços de uma máscara de pincel num canvas em branco (alfa = mapa da máscara). */
function paintBrushMask(ctx: CanvasRenderingContext2D, strokes: BrushStroke[]): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#fff';
  ctx.fillStyle = '#fff';
  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;
    ctx.globalAlpha = flowToAlpha(stroke.flow);
    ctx.lineWidth = stroke.radius * 2;
    if (stroke.points.length === 1) {
      // ponto isolado (clique sem arrastar): um circulo do raio do pincel
      ctx.beginPath();
      ctx.arc(stroke.points[0].x, stroke.points[0].y, stroke.radius, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    // Um unico stroke() por traço: pontos que se cruzam dentro do mesmo traço nao dobram o alfa,
    // so passadas SEPARADAS (traços diferentes) se acumulam — e assim que Fluxo baixo "constroi"
    // o efeito com passadas repetidas, sem "queimar" com um zigue-zague dentro da mesma passada.
    ctx.beginPath();
    ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
    for (const p of stroke.points.slice(1)) ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** Mapa de alfa (branco = onde o ajuste vale) para uma máscara não global, na resolução de trabalho. */
export function buildMaskCanvas(mask: AdjustmentMask, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx || mask.kind === 'global') return canvas;

  if (mask.kind === 'gradient') {
    const grad = ctx.createLinearGradient(mask.from.x, mask.from.y, mask.to.x, mask.to.y);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    return canvas;
  }

  // mask.kind === 'brush'
  paintBrushMask(ctx, mask.strokes);
  const blurPx = featherToBlurPx(mask.feather);
  if (blurPx <= 0) return canvas;
  // Pluma: suaviza a borda desenhando a máscara nítida de novo, com blur, num canvas novo.
  const soft = document.createElement('canvas');
  soft.width = width;
  soft.height = height;
  const sctx = soft.getContext('2d');
  if (!sctx) return canvas;
  sctx.filter = `blur(${blurPx}px)`;
  sctx.drawImage(canvas, 0, 0);
  return soft;
}

/**
 * Redesenha `source` em `canvas` com a pilha de ajustes aplicada. Sempre a partir da imagem
 * original: nunca reaplica sobre um canvas já filtrado, então a pilha continua editável.
 *
 * Caminho rápido: se todas as camadas visíveis são globais, um único ctx.filter combinado (como na
 * fase 1) já dá o resultado certo. Caminho por camada (fase 2): qualquer camada com máscara local
 * (pincel/gradiente) precisa ser composta uma a uma — filtra o estado atual, recorta pela máscara,
 * compõe de volta — porque um filtro CSS não tem como valer só numa área do desenho.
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

  const active = layers.filter((l) => l.visible && l.intensity > 0 && fragmentFor(l.type, l.intensity));
  const allGlobal = active.every((l) => l.mask.kind === 'global');

  let resultSource: CanvasImageSource = source;
  let resultFilter = 'none';

  if (allGlobal) {
    resultFilter = buildFilterString(active) || 'none';
  } else {
    // Estado acumulado, camada por camada.
    let current = document.createElement('canvas');
    current.width = width;
    current.height = height;
    current.getContext('2d')!.drawImage(source, 0, 0, width, height);

    for (const layer of active) {
      const filtered = document.createElement('canvas');
      filtered.width = width;
      filtered.height = height;
      const fctx = filtered.getContext('2d')!;
      fctx.filter = fragmentFor(layer.type, layer.intensity);
      fctx.drawImage(current, 0, 0);

      if (layer.mask.kind === 'global') {
        current = filtered;
        continue;
      }

      const maskCanvas = buildMaskCanvas(layer.mask, width, height);
      fctx.filter = 'none';
      fctx.globalCompositeOperation = 'destination-in';
      fctx.drawImage(maskCanvas, 0, 0);

      const next = document.createElement('canvas');
      next.width = width;
      next.height = height;
      const nctx = next.getContext('2d')!;
      nctx.drawImage(current, 0, 0);
      nctx.drawImage(filtered, 0, 0); // recorte filtrado por cima, so onde a mascara tem alfa
      current = next;
    }
    resultSource = current;
  }

  ctx.save();
  ctx.clearRect(0, 0, width, height);
  const fragments = [resultFilter === 'none' ? '' : resultFilter];
  if (options.invert) fragments.push('invert(1)');
  ctx.filter = fragments.filter(Boolean).join(' ') || 'none';
  if (options.mirror) {
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(resultSource, 0, 0, width, height);
  ctx.restore();
}
