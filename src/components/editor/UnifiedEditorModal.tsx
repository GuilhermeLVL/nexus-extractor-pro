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
} from 'lucide-react';
import { MediaItem } from '../../types';
import { loadImageBlob } from '../../utils/imageFingerprint';
import { extractColorsFromImageData, applySolidBackgroundRemoval } from '../../utils/forensicsAndProcessing';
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

type EditorSection = 'adjust' | 'crop' | 'paint' | 'removebg';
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

  // Remover fundo
  const [bgRemovalOn, setBgRemovalOn] = useState<boolean>(false);
  const [bgTolerance, setBgTolerance] = useState<number>(40);
  const [bgColor, setBgColor] = useState<'white' | 'black'>('white');
  const [bgError, setBgError] = useState<string | null>(null);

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
  }, [aspect, scale, format, bgRemovalOn, bgTolerance, bgColor, layers, invert, mirror]);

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

  // --- Salvar: compoe preview (corte + fundo + ajustes) com o traco do pincel, no formato escolhido ---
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
    if (paint) octx.drawImage(paint, 0, 0);
    const mime = `image/${format}`;
    const dataUrl = out.toDataURL(mime, quality);
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `nexus_editado_${item.id}.${format}`;
    a.click();
  };

  const copyColor = (hex: string) => {
    navigator.clipboard.writeText(hex);
    setCopiedColor(hex);
    setTimeout(() => setCopiedColor(null), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/85 backdrop-blur-md flex items-center justify-center p-4 select-none animate-in fade-in duration-200"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        data-testid="unified-editor-modal"
        className="w-full max-w-5xl h-[90vh] bg-zinc-900 border border-white/15 rounded-2xl shadow-2xl overflow-hidden flex flex-col"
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
                <canvas ref={previewCanvasRef} className="max-w-full max-h-[calc(90vh-160px)] object-contain shadow-2xl border border-white/10 block" />
                <canvas
                  ref={paintCanvasRef}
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

            {section === 'removebg' && (
              <>
                <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-zinc-950 border border-white/10 cursor-pointer">
                  <span className="font-semibold text-zinc-200">Remover fundo</span>
                  <input type="checkbox" checked={bgRemovalOn} onChange={(e) => setBgRemovalOn(e.target.checked)} className="w-4 h-4 accent-zinc-300 cursor-pointer" />
                </label>
                {bgError && <p className="text-red-300" role="alert">{bgError}</p>}
                {bgRemovalOn && (
                  <>
                    <div className="space-y-1.5">
                      <div className="flex justify-between">
                        <span className="text-zinc-300" title="Quanto maior, mais tons parecidos com a cor do fundo são removidos">Tolerância do fundo</span>
                        <span className="font-mono text-zinc-300">{bgTolerance}</span>
                      </div>
                      <input
                        type="range" min={10} max={90} value={bgTolerance}
                        onChange={(e) => setBgTolerance(Number(e.target.value))}
                        aria-label="Tolerância do fundo"
                        className="w-full accent-zinc-300 h-1.5 bg-zinc-800 rounded-lg"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-zinc-400">Cor do fundo:</span>
                      <button
                        onClick={() => setBgColor('white')}
                        className={`px-2 py-1 rounded-md font-semibold border ${bgColor === 'white' ? 'bg-white text-zinc-950 border-white' : 'bg-zinc-900 text-zinc-300 border-white/10'}`}
                      >Branco</button>
                      <button
                        onClick={() => setBgColor('black')}
                        className={`px-2 py-1 rounded-md font-semibold border ${bgColor === 'black' ? 'bg-zinc-800 text-white border-zinc-600' : 'bg-zinc-900 text-zinc-300 border-white/10'}`}
                      >Preto</button>
                    </div>
                  </>
                )}
                <p className="text-zinc-500">A imagem é processada aqui e não é enviada para nenhum servidor.</p>
              </>
            )}
          </div>
        </div>

        {/* Rodape */}
        <div className="px-5 py-3 bg-zinc-950 border-t border-white/10 flex items-center justify-between shrink-0">
          <span className="text-zinc-500">{dims.w > 0 ? `${dims.w}×${dims.h}px` : ''}</span>
          <div className="flex items-center gap-2">
            <button onClick={onClose} className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-semibold cursor-pointer">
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
    </div>
  );
};
