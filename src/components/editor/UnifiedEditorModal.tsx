/**
 * Editar imagem: tela única que substitui ArtStudioModal (pintura), ArtConverterModal (corte/
 * formato/escala) e a aba "Remover fundo" do AssetTreatmentsModal — o usuário combina as quatro
 * operações antes de um único salvamento (openspec/changes/unified-media-editor-phase1, e para
 * ajuste local por máscara, unified-media-editor-phase2).
 *
 * Três camadas de canvas empilhadas, nunca uma recompondo a outra:
 *  - `previewCanvasRef`: imagem original -> corte -> remoção de fundo -> pilha de ajustes, cada um
 *    global ou só numa área pintada (recalculada do zero a cada mudança; nunca regrava a imagem-
 *    fonte antes de salvar).
 *  - `maskOverlayCanvasRef`: só um indicador visual (nunca exportado) da área pintada da máscara da
 *    camada de ajuste selecionada; ativo só na seção Ajustar, com uma camada em "só esta área".
 *  - `paintCanvasRef`: traços do pincel, por cima, só recebe o mouse quando a seção Pintar está
 *    ativa. Trocar um ajuste nunca apaga o que foi pintado (o ArtStudioModal antigo tinha esse bug).
 * Ao salvar, o preview e o traço do pincel são compostos num canvas final e exportados (a máscara de
 * ajuste já está embutida no preview pela pilha de ajustes; o indicador visual não entra no arquivo).
 */
import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  X, Download, LoaderCircle, Palette, Crop, Check, Pencil, Brush,
  SlidersHorizontal, Eraser, Undo, Trash2, Plus, Eye, EyeOff, FlipHorizontal, Contrast, Image as ImageIcon,
  Layers, Type as TypeIcon, Square, Circle, Group, Ungroup, ChevronUp, ChevronDown, GripVertical,
  ImagePlus, Bold, AlignLeft, AlignCenter, AlignRight, Save, FolderOpen, Copy, Sparkles,
} from 'lucide-react';
import { MediaItem } from '../../types';
import { loadImageBlob } from '../../utils/imageFingerprint';
import { extractColorsFromImageData, applySolidBackgroundRemoval } from '../../utils/forensicsAndProcessing';
import { removeBackground } from '../../services/ai/visionService';
import { useModalDialog } from '../../hooks/useModalDialog';
import {
  ADJUSTMENT_TYPES,
  AdjustmentLayer,
  AdjustmentType,
  BrushStroke,
  Point,
  addStrokeToLayer,
  adjustmentLabel,
  applyAdjustmentStack,
  buildMaskCanvas,
  createAdjustmentLayer,
  setLayerScope,
  setMaskFeather,
  undoLastStroke,
} from '../../utils/adjustmentPipeline';
import {
  ContentLayer,
  ShapeKind,
  createImageLayer,
  createShapeLayer,
  createTextLayer,
  deleteLayer as deleteContentLayer,
  duplicateLayer as duplicateContentLayerFn,
  groupLayers,
  moveLayer as moveContentLayer,
  moveLayerToIndex,
  reorderLayer,
  resizeLayer as resizeContentLayer,
  ungroupLayers,
} from '../../utils/contentLayers';

type EditorSection = 'adjust' | 'crop' | 'paint' | 'layers' | 'removebg';
type AspectPreset = 'original' | '1:1' | '16:9' | '9:16' | '4:5';
type ExportFormat = 'png' | 'jpeg' | 'webp';

interface UnifiedEditorModalProps {
  item: MediaItem;
  isOpen: boolean;
  onClose: () => void;
  initialSection?: EditorSection;
}

const SECTIONS: { key: EditorSection; label: string; icon: typeof SlidersHorizontal }[] = [
  { key: 'adjust', label: 'Ajustar', icon: SlidersHorizontal },
  { key: 'crop', label: 'Cortar e converter', icon: Crop },
  { key: 'paint', label: 'Pintar', icon: Brush },
  { key: 'layers', label: 'Camadas', icon: Layers },
  { key: 'removebg', label: 'Remover fundo', icon: Eraser },
];

const BRUSH_COLORS = ['#ef4444', '#f97316', '#f59e0b', '#10b981', '#d4d4d8', '#8b5cf6', '#ffffff', '#000000'];

function cropRect(origW: number, origH: number, aspect: AspectPreset) {
  let x = 0, y = 0, w = origW, h = origH;
  if (aspect === '1:1') {
    const side = Math.min(origW, origH);
    x = (origW - side) / 2; y = (origH - side) / 2; w = side; h = side;
  } else if (aspect === '16:9' || aspect === '9:16') {
    const [rw, rh] = aspect === '16:9' ? [16, 9] : [9, 16];
    const targetH = Math.round(origW * (rh / rw));
    if (targetH <= origH) { y = (origH - targetH) / 2; h = targetH; }
    else { const targetW = Math.round(origH * (rw / rh)); x = (origW - targetW) / 2; w = targetW; }
  } else if (aspect === '4:5') {
    const targetW = Math.round(origH * (4 / 5));
    if (targetW <= origW) { x = (origW - targetW) / 2; w = targetW; }
    else { const targetH = Math.round(origW * (5 / 4)); y = (origH - targetH) / 2; h = targetH; }
  }
  return { x, y, w, h };
}

/** Desenha as camadas de conteúdo (texto/forma/imagem) na ordem da lista — reusada tanto no canvas
 * de trabalho (com a seleção por cima) quanto na composição final achatada (sem seleção). */
function drawContentLayers(ctx: CanvasRenderingContext2D, layers: ContentLayer[], images: Map<string, HTMLImageElement>): void {
  for (const layer of layers) {
    if (!layer.visible) continue;
    ctx.save();
    ctx.globalAlpha = layer.opacity;
    if (layer.type === 'text') {
      ctx.font = `${layer.bold ? 'bold ' : ''}${layer.fontSize}px system-ui, sans-serif`;
      ctx.fillStyle = layer.color;
      ctx.textBaseline = 'top';
      ctx.textAlign = layer.align;
      const lineHeight = layer.fontSize * 1.25;
      const tx = layer.align === 'center' ? layer.x + layer.width / 2 : layer.align === 'right' ? layer.x + layer.width : layer.x;
      layer.text.split('\n').forEach((line, i) => ctx.fillText(line, tx, layer.y + i * lineHeight));
    } else if (layer.type === 'shape') {
      ctx.fillStyle = layer.fill;
      if (layer.shapeKind === 'rect') {
        ctx.fillRect(layer.x, layer.y, layer.width, layer.height);
        if (layer.strokeWidth > 0) { ctx.strokeStyle = layer.stroke; ctx.lineWidth = layer.strokeWidth; ctx.strokeRect(layer.x, layer.y, layer.width, layer.height); }
      } else {
        ctx.beginPath();
        ctx.ellipse(layer.x + layer.width / 2, layer.y + layer.height / 2, Math.max(1, layer.width / 2), Math.max(1, layer.height / 2), 0, 0, Math.PI * 2);
        ctx.fill();
        if (layer.strokeWidth > 0) { ctx.strokeStyle = layer.stroke; ctx.lineWidth = layer.strokeWidth; ctx.stroke(); }
      }
    } else {
      const img = images.get(layer.id);
      if (img) ctx.drawImage(img, layer.x, layer.y, layer.width, layer.height);
    }
    ctx.restore();
  }
}

/** Caixa de seleção + alça de redimensionar da camada de conteúdo ativa — só um indicador visual,
 * nunca entra na composição final (mesmo princípio da fase 2 para a máscara de ajuste). */
function drawContentSelection(ctx: CanvasRenderingContext2D, layer: ContentLayer): void {
  ctx.save();
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.strokeRect(layer.x, layer.y, layer.width, layer.height);
  ctx.setLineDash([]);
  ctx.fillStyle = '#38bdf8';
  const hs = 10;
  ctx.fillRect(layer.x + layer.width - hs / 2, layer.y + layer.height - hs / 2, hs, hs);
  ctx.restore();
}

export const UnifiedEditorModal: React.FC<UnifiedEditorModalProps> = ({ item, isOpen, onClose, initialSection = 'adjust' }) => {
  const [section, setSection] = useState<EditorSection>(initialSection);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(true);

  // Cortar e converter
  const [aspect, setAspect] = useState<AspectPreset>('original');
  const [scale, setScale] = useState<1 | 2 | 3>(1);
  const [format, setFormat] = useState<ExportFormat>('png');
  const [quality, setQuality] = useState<number>(0.92);
  const [palette, setPalette] = useState<string[]>([]);
  const [copiedColor, setCopiedColor] = useState<string | null>(null);

  // Ajustar
  const [layers, setLayers] = useState<AdjustmentLayer[]>([]);
  const [invert, setInvert] = useState<boolean>(false);
  const [mirror, setMirror] = useState<boolean>(false);
  // Camada com a mascara de pincel ativa (so uma por vez): so-la que recebe o traco no canvas.
  const [activeMaskLayerId, setActiveMaskLayerId] = useState<string | null>(null);
  const [maskRadius, setMaskRadius] = useState<number>(30);
  const [maskFlow, setMaskFlow] = useState<number>(50);
  const isMaskDrawingRef = useRef<boolean>(false);
  const pendingStrokeRef = useRef<Point[]>([]);

  // Pintar
  const [brushColor, setBrushColor] = useState<string>('#ef4444');
  const [brushSize, setBrushSize] = useState<number>(6);
  const isDrawingRef = useRef<boolean>(false);

  // Camadas (fase 3): objetos de conteúdo posicionáveis (texto, forma, imagem), independentes da
  // pilha de ajustes e do traço de pintura.
  const [contentLayers, setContentLayers] = useState<ContentLayer[]>([]);
  const [activeContentLayerId, setActiveContentLayerId] = useState<string | null>(null);
  const [groupSelection, setGroupSelection] = useState<Set<string>>(new Set());
  const [projectError, setProjectError] = useState<string | null>(null);
  const contentCanvasRef = useRef<HTMLCanvasElement>(null);
  const contentImagesRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const contentDragRef = useRef<{ mode: 'move' | 'resize'; id: string; lastX: number; lastY: number } | null>(null);
  const dragRowIdRef = useRef<string | null>(null);
  const layerFileInputRef = useRef<HTMLInputElement>(null);
  const projectFileInputRef = useRef<HTMLInputElement>(null);

  // Remover fundo
  const [bgRemovalOn, setBgRemovalOn] = useState<boolean>(false);
  const [bgMode, setBgMode] = useState<'solid' | 'ai'>('solid');
  const [bgTolerance, setBgTolerance] = useState<number>(40);
  const [bgColor, setBgColor] = useState<'white' | 'black'>('white');
  const [bgError, setBgError] = useState<string | null>(null);
  const [bgAiLoading, setBgAiLoading] = useState<boolean>(false);
  const [bgAiProgress, setBgAiProgress] = useState<string>('');
  const aiMaskedBitmapRef = useRef<ImageBitmap | null>(null);

  const sourceRef = useRef<ImageBitmap | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const maskOverlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const paintCanvasRef = useRef<HTMLCanvasElement>(null);
  const [dims, setDims] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  // 1. Carrega a imagem original UMA vez por abertura (createImageBitmap: sem canvas "tainted" em
  // CDNs sem CORS, mesma tecnica ja usada no ArtConverterModal).
  useEffect(() => {
    if (!isOpen || !item || item.type !== 'img') return;
    let cancelled = false;
    setIsProcessing(true);
    setLoadError(null);
    (async () => {
      try {
        const { blob } = await loadImageBlob(item.src);
        const bmp = await createImageBitmap(blob);
        if (cancelled) { bmp.close(); return; }
        sourceRef.current = bmp;
        setIsProcessing(false);
      } catch (err: any) {
        if (cancelled) return;
        setLoadError(`Não foi possível ler esta imagem: ${err?.message || 'o site pode ter bloqueado o acesso'}. Tente abrir a mídia em uma nova aba.`);
        setIsProcessing(false);
      }
    })();
    return () => { cancelled = true; sourceRef.current?.close(); sourceRef.current = null; };
  }, [isOpen, item]);

  // 2. Corte + remocao de fundo + pilha de ajustes, sempre a partir da imagem original (nao destrutivo).
  const redraw = useCallback(() => {
    const src = sourceRef.current;
    const canvas = previewCanvasRef.current;
    if (!src || !canvas) return;
    const rect = cropRect(src.width, src.height, aspect);
    const w = Math.max(1, Math.round(rect.w * scale));
    const h = Math.max(1, Math.round(rect.h * scale));

    // Canvas intermediario: recorte na resolucao final, antes de remover fundo e ajustar
    const base = document.createElement('canvas');
    base.width = w;
    base.height = h;
    const bctx = base.getContext('2d', { willReadFrequently: bgRemovalOn }) as CanvasRenderingContext2D | null;
    if (!bctx) return;
    bctx.imageSmoothingEnabled = true;
    bctx.imageSmoothingQuality = 'high';
    if (format === 'jpeg') {
      bctx.fillStyle = '#ffffff';
      bctx.fillRect(0, 0, w, h);
    }
    bctx.drawImage(src, rect.x, rect.y, rect.w, rect.h, 0, 0, w, h);

    if (bgRemovalOn) {
      if (bgMode === 'ai' && aiMaskedBitmapRef.current) {
        bctx.clearRect(0, 0, w, h);
        if (format === 'jpeg') {
          bctx.fillStyle = '#ffffff';
          bctx.fillRect(0, 0, w, h);
        }
        bctx.drawImage(aiMaskedBitmapRef.current, 0, 0, w, h);
        setBgError(null);
      } else {
        try {
          const imgData = bctx.getImageData(0, 0, w, h);
          const target = bgColor === 'white' ? { r: 255, g: 255, b: 255 } : { r: 0, g: 0, b: 0 };
          applySolidBackgroundRemoval(imgData, target, bgTolerance);
          bctx.putImageData(imgData, 0, 0);
          setBgError(null);
        } catch (err: any) {
          setBgError('Não foi possível remover o fundo desta imagem. O site pode ter bloqueado a leitura; tente outra imagem.');
        }
      }
    }

    applyAdjustmentStack(canvas, base, w, h, layers, { invert, mirror });
    setDims({ w, h });

    // Paleta dominante (amostra pequena, so precisa ser aproximada)
    try {
      const sample = document.createElement('canvas');
      sample.width = 24; sample.height = 24;
      const sctx = sample.getContext('2d', { willReadFrequently: true });
      if (sctx) {
        sctx.drawImage(base, 0, 0, 24, 24);
        const colors = extractColorsFromImageData(sctx.getImageData(0, 0, 24, 24).data, 6);
        setPalette(colors.map((c) => c.hex));
      }
    } catch { /* amostra de paleta e so cosmetica */ }
  }, [aspect, scale, format, bgRemovalOn, bgMode, bgTolerance, bgColor, layers, invert, mirror]);

  useEffect(() => {
    if (!isProcessing && sourceRef.current) redraw();
  }, [isProcessing, redraw]);

  // Redimensiona o canvas de pintura junto com o preview, preservando o que ja foi desenhado
  // (o traço não é apagado ao trocar um ajuste: os dois canvases nunca se recompõem um no outro).
  useEffect(() => {
    const paint = paintCanvasRef.current;
    if (!paint || dims.w === 0) return;
    if (paint.width === dims.w && paint.height === dims.h) return;
    const prevData = paint.width > 0 ? paint.getContext('2d')?.getImageData(0, 0, paint.width, paint.height) : null;
    paint.width = dims.w;
    paint.height = dims.h;
    if (prevData) paint.getContext('2d')?.putImageData(prevData, 0, 0);
  }, [dims]);

  // Indicador visual (nunca exportado) da area da mascara da camada de ajuste ativa: um tingimento
  // vermelho semi-transparente sobre onde o ajuste ja foi pintado, mais o traco em andamento.
  const renderMaskOverlay = useCallback((pending?: Point[]) => {
    const canvas = maskOverlayCanvasRef.current;
    if (!canvas) return;
    if (canvas.width !== dims.w || canvas.height !== dims.h) {
      canvas.width = dims.w;
      canvas.height = dims.h;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx || !dims.w) return;
    ctx.clearRect(0, 0, dims.w, dims.h);
    const layer = layers.find((l) => l.id === activeMaskLayerId);
    if (!layer || layer.mask.kind !== 'brush') return;
    const strokes = pending && pending.length > 0
      ? [...layer.mask.strokes, { points: pending, radius: maskRadius, flow: maskFlow }]
      : layer.mask.strokes;
    if (strokes.length === 0) return;
    const maskCanvas = buildMaskCanvas({ ...layer.mask, strokes }, dims.w, dims.h);
    ctx.drawImage(maskCanvas, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = '#f43f5e';
    ctx.globalAlpha = 0.5;
    ctx.fillRect(0, 0, dims.w, dims.h);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }, [dims, layers, activeMaskLayerId, maskRadius, maskFlow]);

  useEffect(() => { renderMaskOverlay(); }, [renderMaskOverlay]);

  // Camadas de conteúdo: redesenha do estado a cada mudança (nunca acumula traço, é sempre vetorial),
  // com a caixa de seleção da camada ativa por cima quando a seção Camadas está aberta.
  const renderContentCanvas = useCallback(() => {
    const canvas = contentCanvasRef.current;
    if (!canvas || dims.w === 0) return;
    if (canvas.width !== dims.w || canvas.height !== dims.h) {
      canvas.width = dims.w;
      canvas.height = dims.h;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, dims.w, dims.h);
    drawContentLayers(ctx, contentLayers, contentImagesRef.current);
    if (section === 'layers') {
      const active = contentLayers.find((l) => l.id === activeContentLayerId);
      if (active) drawContentSelection(ctx, active);
    }
  }, [dims, contentLayers, activeContentLayerId, section]);

  useEffect(() => { renderContentCanvas(); }, [renderContentCanvas]);

  // Carrega (uma vez) a imagem de cada camada do tipo "imagem" a partir do data URL guardado nela.
  useEffect(() => {
    contentLayers.forEach((layer) => {
      if (layer.type === 'image' && !contentImagesRef.current.has(layer.id)) {
        const img = new Image();
        img.onload = () => { contentImagesRef.current.set(layer.id, img); renderContentCanvas(); };
        img.src = layer.src;
      }
    });
  }, [contentLayers, renderContentCanvas]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, onClose]);

  if (!isOpen || item.type !== 'img') return null;

  // --- Pintar: eventos do canvas de traço, so ativos com a secao Pintar aberta ---
  const canvasPoint = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = paintCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  };
  const startPaint = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (section !== 'paint') return;
    isDrawingRef.current = true;
    const ctx = paintCanvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = canvasPoint(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.strokeStyle = brushColor;
    ctx.lineWidth = brushSize;
    ctx.lineCap = 'round';
  };
  const movePaint = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || section !== 'paint') return;
    const ctx = paintCanvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = canvasPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };
  const stopPaint = () => { isDrawingRef.current = false; };
  const clearPaint = () => {
    const canvas = paintCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  // --- Ajustar: adicionar/remover/mostrar-ocultar camadas ---
  const addLayer = (type: AdjustmentType) => {
    if (layers.some((l) => l.type === type)) return;
    setLayers((prev) => [...prev, createAdjustmentLayer(type)]);
  };
  const updateLayer = (id: string, patch: Partial<AdjustmentLayer>) =>
    setLayers((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const removeLayer = (id: string) => {
    setLayers((prev) => prev.filter((l) => l.id !== id));
    if (activeMaskLayerId === id) setActiveMaskLayerId(null);
  };

  // --- Ajustar: escopo da mascara (toda a imagem / so esta area), pincel da mascara, desfazer ---
  const setScope = (id: string, scope: 'global' | 'local') => {
    setLayers((prev) => prev.map((l) => (l.id === id ? setLayerScope(l, scope) : l)));
    setActiveMaskLayerId(scope === 'local' ? id : (activeMaskLayerId === id ? null : activeMaskLayerId));
  };
  const setFeather = (id: string, feather: number) =>
    setLayers((prev) => prev.map((l) => (l.id === id ? setMaskFeather(l, feather) : l)));
  const undoMaskStroke = (id: string) =>
    setLayers((prev) => prev.map((l) => (l.id === id ? undoLastStroke(l) : l)));

  const maskCanvasPoint = (e: React.MouseEvent<HTMLCanvasElement>): Point => {
    const canvas = maskOverlayCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  };
  const startMaskPaint = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (section !== 'adjust' || !activeMaskLayerId) return;
    isMaskDrawingRef.current = true;
    pendingStrokeRef.current = [maskCanvasPoint(e)];
    renderMaskOverlay(pendingStrokeRef.current);
  };
  const moveMaskPaint = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isMaskDrawingRef.current || section !== 'adjust' || !activeMaskLayerId) return;
    pendingStrokeRef.current = [...pendingStrokeRef.current, maskCanvasPoint(e)];
    renderMaskOverlay(pendingStrokeRef.current);
  };
  const stopMaskPaint = () => {
    if (!isMaskDrawingRef.current || !activeMaskLayerId) { isMaskDrawingRef.current = false; return; }
    isMaskDrawingRef.current = false;
    const points = pendingStrokeRef.current;
    pendingStrokeRef.current = [];
    if (points.length === 0) return;
    const stroke: BrushStroke = { points, radius: maskRadius, flow: maskFlow };
    setLayers((prev) => prev.map((l) => (l.id === activeMaskLayerId ? addStrokeToLayer(l, stroke) : l)));
  };

  // --- Camadas: adicionar, mover/redimensionar por arrastar, duplicar, reordenar, agrupar ---
  const activeContentLayer = contentLayers.find((l) => l.id === activeContentLayerId);

  const addTextLayer = () => {
    const layer = createTextLayer('Texto', 40, 40);
    setContentLayers((prev) => [...prev, layer]);
    setActiveContentLayerId(layer.id);
  };
  const addShapeLayerOfKind = (kind: ShapeKind) => {
    const layer = createShapeLayer(kind, 40, 40);
    setContentLayers((prev) => [...prev, layer]);
    setActiveContentLayerId(layer.id);
  };
  const handleAddImageLayerFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const layer = createImageLayer(String(reader.result), 40, 40);
      setContentLayers((prev) => [...prev, layer]);
      setActiveContentLayerId(layer.id);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };
  const updateContentLayer = (id: string, patch: Record<string, unknown>) =>
    setContentLayers((prev) => prev.map((l) => (l.id === id ? ({ ...l, ...patch } as ContentLayer) : l)));
  const removeContentLayer = (id: string) => {
    setContentLayers((prev) => deleteContentLayer(prev, id));
    if (activeContentLayerId === id) setActiveContentLayerId(null);
    setGroupSelection((prev) => { const next = new Set(prev); next.delete(id); return next; });
    contentImagesRef.current.delete(id);
  };
  const duplicateContentLayer = (id: string) => setContentLayers((prev) => duplicateContentLayerFn(prev, id));
  const reorderContentLayer = (id: string, dir: 'up' | 'down') => setContentLayers((prev) => reorderLayer(prev, id, dir));
  const toggleGroupSelection = (id: string) => setGroupSelection((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const groupSelected = () => {
    setContentLayers((prev) => groupLayers(prev, Array.from(groupSelection)));
    setGroupSelection(new Set());
  };
  const ungroupActive = () => {
    if (activeContentLayer?.groupId) setContentLayers((prev) => ungroupLayers(prev, activeContentLayer.groupId as string));
  };
  const startRowDrag = (id: string) => { dragRowIdRef.current = id; };
  const dropRowOn = (targetId: string) => {
    const dragId = dragRowIdRef.current;
    dragRowIdRef.current = null;
    if (!dragId || dragId === targetId) return;
    const targetIndex = contentLayers.findIndex((l) => l.id === targetId);
    setContentLayers((prev) => moveLayerToIndex(prev, dragId, targetIndex));
  };

  const contentCanvasPoint = (e: React.MouseEvent<HTMLCanvasElement>): Point => {
    const canvas = contentCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  };
  const RESIZE_HANDLE_TOLERANCE = 14;
  const startContentDrag = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (section !== 'layers') return;
    const pt = contentCanvasPoint(e);
    if (activeContentLayer) {
      const hx = activeContentLayer.x + activeContentLayer.width;
      const hy = activeContentLayer.y + activeContentLayer.height;
      if (Math.abs(pt.x - hx) <= RESIZE_HANDLE_TOLERANCE && Math.abs(pt.y - hy) <= RESIZE_HANDLE_TOLERANCE) {
        contentDragRef.current = { mode: 'resize', id: activeContentLayer.id, lastX: pt.x, lastY: pt.y };
        return;
      }
    }
    for (let i = contentLayers.length - 1; i >= 0; i--) {
      const l = contentLayers[i];
      if (l.visible && pt.x >= l.x && pt.x <= l.x + l.width && pt.y >= l.y && pt.y <= l.y + l.height) {
        setActiveContentLayerId(l.id);
        contentDragRef.current = { mode: 'move', id: l.id, lastX: pt.x, lastY: pt.y };
        return;
      }
    }
    setActiveContentLayerId(null);
  };
  const moveContentDrag = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const drag = contentDragRef.current;
    if (!drag || section !== 'layers') return;
    const pt = contentCanvasPoint(e);
    const dx = pt.x - drag.lastX;
    const dy = pt.y - drag.lastY;
    contentDragRef.current = { ...drag, lastX: pt.x, lastY: pt.y };
    if (drag.mode === 'move') {
      setContentLayers((prev) => moveContentLayer(prev, drag.id, dx, dy));
    } else {
      const layer = contentLayers.find((l) => l.id === drag.id);
      if (layer) setContentLayers((prev) => resizeContentLayer(prev, drag.id, layer.width + dx, layer.height + dy));
    }
  };
  const stopContentDrag = () => { contentDragRef.current = null; };

  // --- Salvar: compoe preview (corte + fundo + ajustes) + camadas de conteudo + traco do pincel ---
  const handleSave = () => {
    const preview = previewCanvasRef.current;
    const paint = paintCanvasRef.current;
    if (!preview) return;
    const out = document.createElement('canvas');
    out.width = preview.width;
    out.height = preview.height;
    const octx = out.getContext('2d');
    if (!octx) return;
    octx.drawImage(preview, 0, 0);
    drawContentLayers(octx, contentLayers, contentImagesRef.current);
    if (paint) octx.drawImage(paint, 0, 0);
    const mime = `image/${format}`;
    const dataUrl = out.toDataURL(mime, quality);
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `nexus_editado_${item.id}.${format}`;
    a.click();
  };

  // --- Projeto: preserva a estrutura de camadas (ajustes + camadas de conteudo) para reabrir depois ---
  const handleSaveProject = () => {
    const project = {
      version: 1, aspect, scale, format, quality,
      layers, invert, mirror, bgRemovalOn, bgTolerance, bgColor,
      contentLayers,
    };
    const blob = new Blob([JSON.stringify(project)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexus_projeto_${item.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const handleOpenProjectFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const project = JSON.parse(String(reader.result));
        setAspect(project.aspect ?? 'original');
        setScale(project.scale ?? 1);
        setFormat(project.format ?? 'png');
        setQuality(project.quality ?? 0.92);
        setLayers(Array.isArray(project.layers) ? project.layers : []);
        setInvert(!!project.invert);
        setMirror(!!project.mirror);
        setBgRemovalOn(!!project.bgRemovalOn);
        setBgTolerance(project.bgTolerance ?? 40);
        setBgColor(project.bgColor === 'black' ? 'black' : 'white');
        contentImagesRef.current.clear();
        setContentLayers(Array.isArray(project.contentLayers) ? project.contentLayers : []);
        setActiveContentLayerId(null);
        setProjectError(null);
      } catch {
        setProjectError('Não foi possível abrir este projeto: o arquivo não é um projeto válido deste editor.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const copyColor = (hex: string) => {
    navigator.clipboard.writeText(hex);
    setCopiedColor(hex);
    setTimeout(() => setCopiedColor(null), 2000);
  };

  const handleTriggerAiRemoval = async () => {
    setBgAiLoading(true);
    setBgError(null);
    try {
      const res = await removeBackground(item.src, (msg) => setBgAiProgress(msg));
      if (res && res.dataUrl) {
        const { blob } = await loadImageBlob(res.dataUrl);
        const bmp = await createImageBitmap(blob);
        aiMaskedBitmapRef.current = bmp;
        setBgMode('ai');
        setBgRemovalOn(true);
      } else {
        throw new Error('Retorno inválido do modelo de visão.');
      }
    } catch (err: any) {
      setBgError(`Falha ao remover fundo via IA: ${err?.message || 'Erro no Web Worker'}`);
    } finally {
      setBgAiLoading(false);
      setBgAiProgress('');
    }
  };

  const { dialogRef, onBackdropClick } = useModalDialog(isOpen);

  return (
    <dialog
      ref={dialogRef}
      className="m-auto w-full max-w-5xl h-[90vh] p-4 border-0 bg-transparent backdrop:bg-black/85 backdrop:backdrop-blur-md select-none animate-in fade-in duration-200"
      onClick={onBackdropClick(onClose)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        data-testid="unified-editor-modal"
        className="w-full h-full bg-zinc-900 border border-white/15 rounded-2xl shadow-2xl overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-zinc-950 border-b border-white/10 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-zinc-800 border border-white/10 flex items-center justify-center text-zinc-200">
              <Pencil className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Editar imagem</h2>
              <p className="text-xs text-zinc-400">Ajuste, corte, pinte e remova o fundo antes de salvar</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
            title="Fechar" aria-label="Fechar"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Abas das secoes */}
        <div className="flex gap-1 px-4 pt-2 bg-zinc-950/60 border-b border-white/10 shrink-0" role="tablist" aria-label="Ferramentas de edição">
          {SECTIONS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              role="tab"
              aria-selected={section === key}
              onClick={() => setSection(key)}
              className={`px-3 py-2 text-xs font-semibold rounded-t-lg flex items-center gap-1.5 cursor-pointer border-b-2 transition-colors ${
                section === key ? 'text-white border-white bg-zinc-900' : 'text-zinc-400 border-transparent hover:text-white hover:bg-zinc-800/50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="flex-1 flex overflow-hidden">
          {/* Preview: duas camadas empilhadas (ajustes+corte / traço do pincel) */}
          <div className="flex-1 bg-zinc-950 flex items-center justify-center overflow-auto p-4 relative">
            {loadError ? (
              <div className="text-center text-xs text-red-300 max-w-xs" role="alert">{loadError}</div>
            ) : isProcessing && !dims.w ? (
              <div className="flex flex-col items-center gap-2 text-zinc-400">
                <LoaderCircle className="w-6 h-6 animate-spin" aria-hidden="true" />
                <span className="text-xs">Carregando a imagem...</span>
              </div>
            ) : (
              <div className="relative max-w-full max-h-full" style={{ aspectRatio: dims.w && dims.h ? `${dims.w}/${dims.h}` : undefined }}>
                <canvas ref={previewCanvasRef} data-testid="editor-preview-canvas" className="max-w-full max-h-[calc(90vh-160px)] object-contain shadow-2xl border border-white/10 block" />
                {/* Camadas de conteúdo (texto/forma/imagem) + caixa de seleção quando a seção Camadas está aberta */}
                <canvas
                  ref={contentCanvasRef}
                  data-testid="editor-content-canvas"
                  onMouseDown={startContentDrag}
                  onMouseMove={moveContentDrag}
                  onMouseUp={stopContentDrag}
                  onMouseLeave={stopContentDrag}
                  className="absolute inset-0 w-full h-full"
                  style={{
                    pointerEvents: section === 'layers' ? 'auto' : 'none',
                    cursor: section === 'layers' ? 'move' : 'default',
                  }}
                />
                <canvas
                  ref={paintCanvasRef}
                  data-testid="editor-paint-canvas"
                  onMouseDown={startPaint}
                  onMouseMove={movePaint}
                  onMouseUp={stopPaint}
                  onMouseLeave={stopPaint}
                  className="absolute inset-0 w-full h-full"
                  style={{ pointerEvents: section === 'paint' ? 'auto' : 'none', cursor: section === 'paint' ? 'crosshair' : 'default' }}
                />
                {/* So um indicador visual de onde a mascara de ajuste ja vale; nunca vai para o arquivo salvo */}
                <canvas
                  ref={maskOverlayCanvasRef}
                  data-testid="editor-mask-canvas"
                  onMouseDown={startMaskPaint}
                  onMouseMove={moveMaskPaint}
                  onMouseUp={stopMaskPaint}
                  onMouseLeave={stopMaskPaint}
                  className="absolute inset-0 w-full h-full"
                  style={{
                    pointerEvents: section === 'adjust' && activeMaskLayerId ? 'auto' : 'none',
                    cursor: section === 'adjust' && activeMaskLayerId ? 'crosshair' : 'default',
                  }}
                />
              </div>
            )}
          </div>

          {/* Painel lateral: controles da secao ativa */}
          <div className="w-72 border-l border-white/10 bg-zinc-900/60 p-4 overflow-y-auto space-y-5 text-xs shrink-0">
            {section === 'adjust' && (
              <>
                <div className="space-y-2">
                  {layers.length === 0 && (
                    <p className="text-zinc-500">Nenhum ajuste aplicado. Adicione um abaixo.</p>
                  )}
                  {layers.map((layer) => (
                    <div key={layer.id} data-testid={`adjust-layer-${layer.type}`} className="p-2.5 rounded-xl bg-zinc-950 border border-white/10 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-zinc-200">{adjustmentLabel(layer.type)}</span>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => updateLayer(layer.id, { visible: !layer.visible })}
                            className="p-1 rounded text-zinc-400 hover:text-white cursor-pointer"
                            aria-label={layer.visible ? `Ocultar ${adjustmentLabel(layer.type)}` : `Mostrar ${adjustmentLabel(layer.type)}`}
                            title={layer.visible ? 'Ocultar' : 'Mostrar'}
                          >
                            {layer.visible ? <Eye className="w-3.5 h-3.5" aria-hidden="true" /> : <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />}
                          </button>
                          <button
                            onClick={() => removeLayer(layer.id)}
                            className="p-1 rounded text-zinc-400 hover:text-red-300 cursor-pointer"
                            aria-label={`Remover ${adjustmentLabel(layer.type)}`}
                            title="Remover"
                          >
                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                      <input
                        type="range" min={0} max={100}
                        value={layer.intensity}
                        onChange={(e) => updateLayer(layer.id, { intensity: Number(e.target.value), visible: true })}
                        disabled={!layer.visible}
                        aria-label={`Intensidade de ${adjustmentLabel(layer.type)}`}
                        className="w-full accent-zinc-300 h-1 bg-zinc-800 rounded-full appearance-none disabled:opacity-40"
                      />
                      <div className="text-right text-zinc-500 font-mono">{layer.intensity}</div>

                      {/* Abrangencia: toda a imagem (padrao) ou so a area pintada com o pincel */}
                      <div className="grid grid-cols-2 gap-1 pt-1 border-t border-white/10">
                        <button
                          onClick={() => setScope(layer.id, 'global')}
                          aria-pressed={layer.mask.kind === 'global'}
                          className={`px-1.5 py-1 rounded-md flex items-center justify-center gap-1 cursor-pointer ${layer.mask.kind === 'global' ? 'bg-zinc-700 text-white' : 'bg-zinc-900 text-zinc-400 hover:text-white'}`}
                        >
                          <ImageIcon className="w-3 h-3" aria-hidden="true" /> Toda a imagem
                        </button>
                        <button
                          onClick={() => setScope(layer.id, 'local')}
                          aria-pressed={layer.mask.kind === 'brush'}
                          className={`px-1.5 py-1 rounded-md flex items-center justify-center gap-1 cursor-pointer ${layer.mask.kind === 'brush' ? 'bg-zinc-700 text-white' : 'bg-zinc-900 text-zinc-400 hover:text-white'}`}
                        >
                          <Brush className="w-3 h-3" aria-hidden="true" /> Só esta área
                        </button>
                      </div>

                      {layer.mask.kind === 'brush' && (
                        <div className="pt-1.5 space-y-1.5">
                          {activeMaskLayerId === layer.id ? (
                            <p className="text-zinc-400">Pinte sobre a imagem para escolher onde este ajuste vale.</p>
                          ) : (
                            <button
                              onClick={() => setActiveMaskLayerId(layer.id)}
                              className="w-full py-1 rounded-md bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white font-medium cursor-pointer"
                            >
                              Continuar pintando esta área
                            </button>
                          )}
                          <div>
                            <label className="flex justify-between text-zinc-400">
                              <span title="Intensidade de cada passada do pincel; passadas repetidas se acumulam">Fluxo</span>
                              <span className="font-mono">{maskFlow}</span>
                            </label>
                            <input
                              type="range" min={5} max={100}
                              value={maskFlow}
                              onChange={(e) => setMaskFlow(Number(e.target.value))}
                              aria-label="Fluxo do pincel da máscara"
                              className="w-full accent-zinc-300 h-1 bg-zinc-800 rounded-full appearance-none"
                            />
                          </div>
                          <div>
                            <label className="flex justify-between text-zinc-400">
                              <span title="Dureza da borda da área pintada: 0 é nítida, 100 é bem suave">Pluma</span>
                              <span className="font-mono">{layer.mask.feather}</span>
                            </label>
                            <input
                              type="range" min={0} max={100}
                              value={layer.mask.feather}
                              onChange={(e) => setFeather(layer.id, Number(e.target.value))}
                              aria-label="Pluma da máscara"
                              className="w-full accent-zinc-300 h-1 bg-zinc-800 rounded-full appearance-none"
                            />
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-zinc-500">{layer.mask.strokes.length} traço(s) pintado(s)</span>
                            <button
                              onClick={() => undoMaskStroke(layer.id)}
                              disabled={layer.mask.strokes.length === 0}
                              className="px-2 py-1 rounded-md bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white font-medium flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                            >
                              <Undo className="w-3 h-3" aria-hidden="true" /> Desfazer traço
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {activeMaskLayerId && (
                  <div>
                    <label className="flex justify-between text-zinc-400">
                      <span>Tamanho do pincel da máscara</span>
                      <span className="font-mono">{maskRadius}px</span>
                    </label>
                    <input
                      type="range" min={5} max={120}
                      value={maskRadius}
                      onChange={(e) => setMaskRadius(Number(e.target.value))}
                      aria-label="Tamanho do pincel da máscara"
                      className="w-full accent-zinc-300 h-1 bg-zinc-800 rounded-full appearance-none"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <span className="font-bold text-zinc-300">Adicionar ajuste</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {ADJUSTMENT_TYPES.filter((t) => !layers.some((l) => l.type === t.type)).map((t) => (
                      <button
                        key={t.type}
                        onClick={() => addLayer(t.type)}
                        className="px-2 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-medium flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3 shrink-0" aria-hidden="true" /> {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t border-white/10 space-y-1.5">
                  <span className="font-bold text-zinc-300">Outros</span>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => setInvert((v) => !v)}
                      aria-pressed={invert}
                      className={`flex-1 px-2 py-1.5 rounded-lg border font-medium flex items-center justify-center gap-1 cursor-pointer ${invert ? 'bg-zinc-200 text-zinc-950 border-zinc-200' : 'bg-zinc-800 text-zinc-300 border-white/10 hover:text-white'}`}
                    >
                      <Contrast className="w-3.5 h-3.5" aria-hidden="true" /> Negativo
                    </button>
                    <button
                      onClick={() => setMirror((v) => !v)}
                      aria-pressed={mirror}
                      className={`flex-1 px-2 py-1.5 rounded-lg border font-medium flex items-center justify-center gap-1 cursor-pointer ${mirror ? 'bg-zinc-200 text-zinc-950 border-zinc-200' : 'bg-zinc-800 text-zinc-300 border-white/10 hover:text-white'}`}
                    >
                      <FlipHorizontal className="w-3.5 h-3.5" aria-hidden="true" /> Espelhar
                    </button>
                  </div>
                  {(layers.length > 0 || invert || mirror) && (
                    <button
                      onClick={() => { setLayers([]); setInvert(false); setMirror(false); }}
                      className="w-full py-1.5 flex items-center justify-center gap-1.5 font-medium text-zinc-400 hover:text-white bg-zinc-800 hover:bg-zinc-700 rounded-lg cursor-pointer"
                    >
                      <Undo className="w-3.5 h-3.5" aria-hidden="true" /> Restaurar imagem
                    </button>
                  )}
                </div>
              </>
            )}

            {section === 'crop' && (
              <>
                <div className="space-y-1.5">
                  <label className="font-bold text-zinc-300 flex items-center gap-1.5">
                    <Crop className="w-3.5 h-3.5" aria-hidden="true" /> Recorte automático
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {([
                      ['original', 'Original'], ['1:1', '1:1 Quadrado'], ['16:9', '16:9 Vídeo'],
                      ['9:16', '9:16 Vertical'], ['4:5', '4:5 Retrato'],
                    ] as const).map(([id, label]) => (
                      <button
                        key={id}
                        onClick={() => setAspect(id)}
                        className={`py-1.5 px-1 rounded-lg border font-medium transition-all ${aspect === id ? 'bg-zinc-100 text-zinc-950 font-bold border-white' : 'bg-zinc-950 border-white/10 text-zinc-400 hover:text-white'}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="font-bold text-zinc-300">Tamanho final</span>
                  <div className="grid grid-cols-3 gap-1.5 text-center">
                    {([[1, '1x'], [2, '2x'], [3, '3x']] as const).map(([val, label]) => (
                      <button
                        key={val}
                        onClick={() => setScale(val)}
                        className={`py-1.5 rounded-lg border font-semibold transition-all ${scale === val ? 'bg-zinc-200 text-zinc-950 border-zinc-300' : 'bg-zinc-950 border-white/10 text-zinc-400 hover:text-white'}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="font-bold text-zinc-300">Formato</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([['png', 'Sem perda'], ['jpeg', 'Comprimido'], ['webp', 'Menor']] as const).map(([id, note]) => (
                      <button
                        key={id}
                        onClick={() => setFormat(id)}
                        className={`p-1.5 rounded-xl border flex flex-col items-center transition-all ${format === id ? 'bg-zinc-950/40 border-zinc-200 text-zinc-200' : 'bg-zinc-950/60 border-white/10 text-zinc-400 hover:text-white'}`}
                      >
                        <span className="font-bold uppercase">{id}</span>
                        <span className="opacity-60">{note}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {format !== 'png' && (
                  <div className="space-y-1.5">
                    <div className="flex justify-between">
                      <span className="font-bold text-zinc-300">Qualidade</span>
                      <span className="font-mono text-zinc-300">{Math.round(quality * 100)}%</span>
                    </div>
                    <input
                      type="range" min={0.2} max={1} step={0.05}
                      value={quality}
                      onChange={(e) => setQuality(Number(e.target.value))}
                      aria-label="Qualidade da compressão"
                      className="w-full accent-zinc-200 h-1.5 bg-zinc-800 rounded-full appearance-none"
                    />
                  </div>
                )}

                {palette.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="font-bold text-zinc-300 flex items-center gap-1.5">
                      <Palette className="w-3.5 h-3.5" aria-hidden="true" /> Paleta (clique para copiar)
                    </span>
                    <div className="flex gap-1.5">
                      {palette.map((hex) => (
                        <button
                          key={hex}
                          onClick={() => copyColor(hex)}
                          style={{ backgroundColor: hex }}
                          className="flex-1 h-7 rounded-lg border border-white/20 flex items-center justify-center cursor-pointer"
                          aria-label={`Copiar cor ${hex}`} title={`Copiar cor ${hex}`}
                        >
                          {copiedColor === hex && <Check className="w-3.5 h-3.5 text-white" aria-hidden="true" />}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {section === 'paint' && (
              <>
                <div className="space-y-1.5">
                  <label className="text-zinc-300 block">Cor do pincel</label>
                  <div className="flex flex-wrap gap-1.5">
                    {BRUSH_COLORS.map((c) => (
                      <button
                        key={c}
                        onClick={() => setBrushColor(c)}
                        aria-label={`Usar cor ${c}`} title={`Usar cor ${c}`}
                        className={`w-6 h-6 rounded-full border-2 ${brushColor === c ? 'scale-110 border-white' : 'border-transparent'}`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                    <input
                      type="color" value={brushColor} onChange={(e) => setBrushColor(e.target.value)}
                      aria-label="Escolher outra cor" title="Escolher outra cor"
                      className="w-6 h-6 rounded cursor-pointer border-0 p-0"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-zinc-300 flex justify-between">
                    <span>Tamanho do pincel</span>
                    <span className="font-mono text-zinc-500">{brushSize}px</span>
                  </label>
                  <input
                    type="range" min={1} max={50} value={brushSize}
                    onChange={(e) => setBrushSize(Number(e.target.value))}
                    aria-label="Tamanho do pincel"
                    className="w-full accent-zinc-300 h-1 bg-zinc-800 rounded-full appearance-none"
                  />
                </div>
                <p className="text-zinc-500">Clique e arraste sobre a imagem para desenhar.</p>
                <button
                  onClick={clearPaint}
                  className="w-full py-1.5 flex items-center justify-center gap-1.5 font-medium text-red-300 hover:text-red-200 bg-zinc-800 hover:bg-zinc-700 rounded-lg cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> Limpar desenhos
                </button>
              </>
            )}

            {section === 'layers' && (
              <>
                <div className="space-y-1.5">
                  <span className="font-bold text-zinc-300">Adicionar camada</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button onClick={addTextLayer} className="px-2 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-medium flex items-center gap-1 cursor-pointer">
                      <TypeIcon className="w-3.5 h-3.5" aria-hidden="true" /> Texto
                    </button>
                    <button onClick={() => addShapeLayerOfKind('rect')} className="px-2 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-medium flex items-center gap-1 cursor-pointer">
                      <Square className="w-3.5 h-3.5" aria-hidden="true" /> Retângulo
                    </button>
                    <button onClick={() => addShapeLayerOfKind('ellipse')} className="px-2 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-medium flex items-center gap-1 cursor-pointer">
                      <Circle className="w-3.5 h-3.5" aria-hidden="true" /> Elipse
                    </button>
                    <button onClick={() => layerFileInputRef.current?.click()} className="px-2 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-medium flex items-center gap-1 cursor-pointer">
                      <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" /> Imagem
                    </button>
                    <input ref={layerFileInputRef} type="file" accept="image/*" className="hidden" onChange={handleAddImageLayerFile} aria-label="Escolher arquivo de imagem para a camada" />
                  </div>
                </div>

                <div className="space-y-1.5">
                  {contentLayers.length === 0 && (
                    <p className="text-zinc-500">Nenhuma camada de conteúdo. Adicione texto, forma ou imagem.</p>
                  )}
                  {[...contentLayers].reverse().map((layer) => {
                    const Icon = layer.type === 'text' ? TypeIcon : layer.type === 'shape' ? (layer.shapeKind === 'rect' ? Square : Circle) : ImageIcon;
                    const name = layer.type === 'text' ? (layer.text || 'Texto') : layer.type === 'shape' ? (layer.shapeKind === 'rect' ? 'Retângulo' : 'Elipse') : 'Imagem';
                    return (
                      <div
                        key={layer.id}
                        data-testid={`content-layer-${layer.type}`}
                        draggable
                        onDragStart={() => startRowDrag(layer.id)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => dropRowOn(layer.id)}
                        onClick={() => setActiveContentLayerId(layer.id)}
                        className={`p-2 rounded-xl border space-y-1 cursor-pointer ${activeContentLayerId === layer.id ? 'bg-zinc-800 border-zinc-500' : 'bg-zinc-950 border-white/10'}`}
                      >
                        <div className="flex items-center gap-1.5">
                          <GripVertical className="w-3 h-3 text-zinc-600 shrink-0" aria-hidden="true" />
                          <input
                            type="checkbox"
                            checked={groupSelection.has(layer.id)}
                            onChange={() => toggleGroupSelection(layer.id)}
                            onClick={(e) => e.stopPropagation()}
                            aria-label={`Selecionar ${name} para agrupar`}
                            className="w-3.5 h-3.5 accent-zinc-300 cursor-pointer"
                          />
                          <Icon className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
                          <span className="flex-1 truncate font-medium text-zinc-200">{name}{layer.groupId ? ' (grupo)' : ''}</span>
                          <button onClick={(e) => { e.stopPropagation(); updateContentLayer(layer.id, { visible: !layer.visible }); }} aria-label={layer.visible ? `Ocultar ${name}` : `Mostrar ${name}`} title={layer.visible ? 'Ocultar' : 'Mostrar'} className="p-1 rounded text-zinc-400 hover:text-white cursor-pointer">
                            {layer.visible ? <Eye className="w-3 h-3" aria-hidden="true" /> : <EyeOff className="w-3 h-3" aria-hidden="true" />}
                          </button>
                          <button onClick={(e) => { e.stopPropagation(); duplicateContentLayer(layer.id); }} aria-label={`Duplicar ${name}`} title="Duplicar" className="p-1 rounded text-zinc-400 hover:text-white cursor-pointer">
                            <Copy className="w-3 h-3" aria-hidden="true" />
                          </button>
                          <button onClick={(e) => { e.stopPropagation(); reorderContentLayer(layer.id, 'up'); }} aria-label={`Subir ${name}`} title="Subir" className="p-1 rounded text-zinc-400 hover:text-white cursor-pointer">
                            <ChevronUp className="w-3 h-3" aria-hidden="true" />
                          </button>
                          <button onClick={(e) => { e.stopPropagation(); reorderContentLayer(layer.id, 'down'); }} aria-label={`Descer ${name}`} title="Descer" className="p-1 rounded text-zinc-400 hover:text-white cursor-pointer">
                            <ChevronDown className="w-3 h-3" aria-hidden="true" />
                          </button>
                          <button onClick={(e) => { e.stopPropagation(); removeContentLayer(layer.id); }} aria-label={`Excluir ${name}`} title="Excluir" className="p-1 rounded text-zinc-400 hover:text-red-300 cursor-pointer">
                            <X className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex gap-1.5">
                  <button
                    onClick={groupSelected}
                    disabled={groupSelection.size < 2}
                    className="flex-1 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-zinc-200 font-medium flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Group className="w-3.5 h-3.5" aria-hidden="true" /> Agrupar
                  </button>
                  <button
                    onClick={ungroupActive}
                    disabled={!activeContentLayer?.groupId}
                    className="flex-1 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-zinc-200 font-medium flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Ungroup className="w-3.5 h-3.5" aria-hidden="true" /> Desagrupar
                  </button>
                </div>

                {activeContentLayer && (
                  <div className="pt-2 border-t border-white/10 space-y-1.5" data-testid="content-layer-properties">
                    {activeContentLayer.type === 'text' && (
                      <>
                        <div className="space-y-1.5">
                          <label className="text-zinc-300 block">Texto</label>
                          <textarea
                            value={activeContentLayer.text}
                            onChange={(e) => updateContentLayer(activeContentLayer.id, { text: e.target.value })}
                            aria-label="Conteúdo do texto"
                            rows={2}
                            className="w-full p-1.5 rounded-lg bg-zinc-950 border border-white/10 text-zinc-200 resize-none"
                          />
                        </div>
                        <div>
                          <label className="flex justify-between text-zinc-400">
                            <span>Tamanho da fonte</span>
                            <span className="font-mono">{activeContentLayer.fontSize}px</span>
                          </label>
                          <input
                            type="range" min={10} max={72}
                            value={activeContentLayer.fontSize}
                            onChange={(e) => updateContentLayer(activeContentLayer.id, { fontSize: Number(e.target.value) })}
                            aria-label="Tamanho da fonte"
                            className="w-full accent-zinc-300 h-1 bg-zinc-800 rounded-full appearance-none"
                          />
                        </div>
                        <div className="flex items-center gap-1.5">
                          <input type="color" value={activeContentLayer.color} onChange={(e) => updateContentLayer(activeContentLayer.id, { color: e.target.value })} aria-label="Cor do texto" title="Cor do texto" className="w-6 h-6 rounded cursor-pointer border-0 p-0" />
                          <button onClick={() => updateContentLayer(activeContentLayer.id, { bold: !activeContentLayer.bold })} aria-pressed={activeContentLayer.bold} aria-label="Negrito" title="Negrito" className={`p-1.5 rounded-lg cursor-pointer ${activeContentLayer.bold ? 'bg-zinc-200 text-zinc-950' : 'bg-zinc-800 text-zinc-300'}`}>
                            <Bold className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          {([['left', AlignLeft, 'à esquerda'], ['center', AlignCenter, 'ao centro'], ['right', AlignRight, 'à direita']] as const).map(([al, AlignIcon, desc]) => (
                            <button key={al} onClick={() => updateContentLayer(activeContentLayer.id, { align: al })} aria-pressed={activeContentLayer.align === al} aria-label={`Alinhar ${desc}`} title={`Alinhar ${desc}`} className={`p-1.5 rounded-lg cursor-pointer ${activeContentLayer.align === al ? 'bg-zinc-200 text-zinc-950' : 'bg-zinc-800 text-zinc-300'}`}>
                              <AlignIcon className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                    {activeContentLayer.type === 'shape' && (
                      <>
                        <div className="flex items-center gap-1.5">
                          <button onClick={() => updateContentLayer(activeContentLayer.id, { shapeKind: 'rect' })} aria-pressed={activeContentLayer.shapeKind === 'rect'} aria-label="Retângulo" title="Retângulo" className={`p-1.5 rounded-lg cursor-pointer ${activeContentLayer.shapeKind === 'rect' ? 'bg-zinc-200 text-zinc-950' : 'bg-zinc-800 text-zinc-300'}`}>
                            <Square className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button onClick={() => updateContentLayer(activeContentLayer.id, { shapeKind: 'ellipse' })} aria-pressed={activeContentLayer.shapeKind === 'ellipse'} aria-label="Elipse" title="Elipse" className={`p-1.5 rounded-lg cursor-pointer ${activeContentLayer.shapeKind === 'ellipse' ? 'bg-zinc-200 text-zinc-950' : 'bg-zinc-800 text-zinc-300'}`}>
                            <Circle className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <input type="color" value={activeContentLayer.fill} onChange={(e) => updateContentLayer(activeContentLayer.id, { fill: e.target.value })} aria-label="Cor de preenchimento" title="Cor de preenchimento" className="w-6 h-6 rounded cursor-pointer border-0 p-0" />
                          <input type="color" value={activeContentLayer.stroke} onChange={(e) => updateContentLayer(activeContentLayer.id, { stroke: e.target.value })} aria-label="Cor da borda" title="Cor da borda" className="w-6 h-6 rounded cursor-pointer border-0 p-0" />
                        </div>
                        <div>
                          <label className="flex justify-between text-zinc-400">
                            <span>Espessura da borda</span>
                            <span className="font-mono">{activeContentLayer.strokeWidth}px</span>
                          </label>
                          <input
                            type="range" min={0} max={12}
                            value={activeContentLayer.strokeWidth}
                            onChange={(e) => updateContentLayer(activeContentLayer.id, { strokeWidth: Number(e.target.value) })}
                            aria-label="Espessura da borda"
                            className="w-full accent-zinc-300 h-1 bg-zinc-800 rounded-full appearance-none"
                          />
                        </div>
                      </>
                    )}
                    <div>
                      <label className="flex justify-between text-zinc-400">
                        <span>Opacidade</span>
                        <span className="font-mono">{Math.round(activeContentLayer.opacity * 100)}%</span>
                      </label>
                      <input
                        type="range" min={0} max={100}
                        value={Math.round(activeContentLayer.opacity * 100)}
                        onChange={(e) => updateContentLayer(activeContentLayer.id, { opacity: Number(e.target.value) / 100 })}
                        aria-label="Opacidade da camada"
                        className="w-full accent-zinc-300 h-1 bg-zinc-800 rounded-full appearance-none"
                      />
                    </div>
                  </div>
                )}
                <p className="text-zinc-500">Arraste o corpo da camada selecionada para mover, ou a alça no canto para redimensionar.</p>
              </>
            )}

            {section === 'removebg' && (
              <>
                <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-zinc-950 border border-white/10 cursor-pointer">
                  <span className="font-semibold text-zinc-200">Remover fundo</span>
                  <input type="checkbox" checked={bgRemovalOn} onChange={(e) => setBgRemovalOn(e.target.checked)} className="w-4 h-4 accent-zinc-300 cursor-pointer" />
                </label>

                {bgError && <p className="text-red-300 text-xs" role="alert">{bgError}</p>}

                {bgRemovalOn && (
                  <>
                    <div className="flex gap-1.5 p-1 bg-zinc-950 rounded-xl border border-white/10">
                      <button
                        onClick={() => setBgMode('ai')}
                        className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${bgMode === 'ai' ? 'bg-zinc-200 text-zinc-950 shadow-sm' : 'text-zinc-400 hover:text-white'}`}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        IA
                      </button>
                      <button
                        onClick={() => setBgMode('solid')}
                        className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${bgMode === 'solid' ? 'bg-zinc-200 text-zinc-950 shadow-sm' : 'text-zinc-400 hover:text-white'}`}
                      >
                        <Eraser className="w-3.5 h-3.5" />
                        Cor sólida
                      </button>
                    </div>

                    {bgMode === 'ai' ? (
                      <div className="p-3 bg-zinc-950/60 rounded-xl border border-white/10 space-y-2">
                        <button
                          onClick={handleTriggerAiRemoval}
                          disabled={bgAiLoading}
                          className="w-full py-2 px-3 rounded-lg bg-zinc-200 hover:bg-white text-zinc-950 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-all"
                        >
                          {bgAiLoading ? (
                            <>
                              <LoaderCircle className="w-3.5 h-3.5 animate-spin" />
                              <span>{bgAiProgress || 'Processando imagem...'}</span>
                            </>
                          ) : (
                            <>
                              <Sparkles className="w-3.5 h-3.5 text-zinc-900" />
                              <span>{aiMaskedBitmapRef.current ? 'Recalcular com IA' : 'Recortar com IA'}</span>
                            </>
                          )}
                        </button>
                        <details className="text-xs text-zinc-500">
                          <summary className="cursor-pointer">Detalhes técnicos</summary>
                          <p className="mt-1 text-zinc-400">
                            Modelo: BEN2 (executa localmente no navegador via aceleração gráfica
                            WebGPU quando disponível, ou WASM como alternativa; nenhum dado sai do
                            seu computador).
                          </p>
                        </details>
                      </div>
                    ) : (
                      <>
                        <div className="space-y-1.5">
                          <div className="flex justify-between">
                            <span className="text-zinc-300 text-xs" title="Quanto maior, mais tons parecidos com a cor do fundo são removidos">Tolerância do fundo</span>
                            <span className="font-mono text-zinc-300 text-xs">{bgTolerance}</span>
                          </div>
                          <input
                            type="range" min={10} max={90} value={bgTolerance}
                            onChange={(e) => setBgTolerance(Number(e.target.value))}
                            aria-label="Tolerância do fundo"
                            className="w-full accent-zinc-300 h-1.5 bg-zinc-800 rounded-lg"
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-zinc-400 text-xs">Cor do fundo:</span>
                          <button
                            onClick={() => setBgColor('white')}
                            className={`px-2 py-1 rounded-md text-xs font-semibold border ${bgColor === 'white' ? 'bg-white text-zinc-950 border-white' : 'bg-zinc-900 text-zinc-300 border-white/10'}`}
                          >Branco</button>
                          <button
                            onClick={() => setBgColor('black')}
                            className={`px-2 py-1 rounded-md text-xs font-semibold border ${bgColor === 'black' ? 'bg-zinc-800 text-white border-zinc-600' : 'bg-zinc-900 text-zinc-300 border-white/10'}`}
                          >Preto</button>
                        </div>
                      </>
                    )}
                  </>
                )}
                <p className="text-zinc-500 text-xs">A imagem é processada localmente e não é enviada para nenhum servidor.</p>
              </>
            )}
          </div>
        </div>

        {/* Rodape */}
        <div className="px-5 py-3 bg-zinc-950 border-t border-white/10 flex items-center justify-between shrink-0 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-zinc-500 shrink-0">{dims.w > 0 ? `${dims.w}×${dims.h}px` : ''}</span>
            {projectError && <span className="text-red-300 truncate" role="alert">{projectError}</span>}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <input ref={projectFileInputRef} type="file" accept="application/json" className="hidden" onChange={handleOpenProjectFile} aria-label="Escolher arquivo de projeto para abrir" />
            <button
              onClick={() => projectFileInputRef.current?.click()}
              className="px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-semibold flex items-center gap-1.5 cursor-pointer"
              title="Abrir projeto" aria-label="Abrir projeto"
            >
              <FolderOpen className="w-4 h-4" aria-hidden="true" />
              <span>Abrir projeto</span>
            </button>
            <button
              onClick={handleSaveProject}
              className="px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-semibold flex items-center gap-1.5 cursor-pointer"
              title="Salvar projeto" aria-label="Salvar projeto"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              <span>Salvar projeto</span>
            </button>
            <button onClick={onClose} data-testid="editor-footer-close-button" className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-semibold cursor-pointer">
              Fechar
            </button>
            <button
              onClick={handleSave}
              disabled={!dims.w}
              className="px-5 py-2 rounded-xl bg-zinc-200 hover:bg-zinc-300 text-zinc-950 font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Baixar imagem editada</span>
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
};
