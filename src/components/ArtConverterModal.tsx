import React, { useState, useEffect, useRef } from 'react';
import {
  X, Download, LoaderCircle, Palette, Crop, Check,
  Image as ImageIcon, FileImage, Scaling
} from 'lucide-react';
import { MediaItem } from '../types';
import { extractColorsFromImageData } from '../utils/forensicsAndProcessing';
import { loadImageBlob } from '../utils/imageFingerprint';

interface ArtConverterModalProps {
  item: MediaItem;
  isOpen: boolean;
  onClose: () => void;
}

export const ArtConverterModal: React.FC<ArtConverterModalProps> = ({ item, isOpen, onClose }) => {
  const [targetFormat, setTargetFormat] = useState<'png' | 'jpeg' | 'webp'>('png');
  const [quality, setQuality] = useState<number>(0.92);
  const [scale, setScale] = useState<number>(1);
  const [aspectRatio, setAspectRatio] = useState<'original' | '1:1' | '16:9' | '9:16' | '4:5'>('original');
  const [estimatedSize, setEstimatedSize] = useState<string>('Calculando...');
  const [convertedDataUrl, setConvertedDataUrl] = useState<string>('');
  const [palette, setPalette] = useState<string[]>([]);
  const [copiedColor, setCopiedColor] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Process conversion, crop and scale via offscreen canvas
  useEffect(() => {
    if (!isOpen || !item) return;

    setIsProcessing(true);
    let cancelled = false;
    // Bytes por fetch direto ou proxy + createImageBitmap: sem canvas "tainted" em CDNs sem CORS
    // (antes <img crossOrigin> fazia toDataURL falhar e a conversao nao acontecia)
    (async () => {
      let img: ImageBitmap;
      try {
        const { blob } = await loadImageBlob(item.src);
        img = await createImageBitmap(blob);
      } catch (loadErr) {
        console.error('Não foi possível carregar a imagem para conversão:', loadErr);
        if (!cancelled) {
          setEstimatedSize('Indisponível: não foi possível ler a imagem');
          setIsProcessing(false);
        }
        return;
      }
      if (cancelled) {
        img.close();
        return;
      }
      try {
        const origW = img.width;
        const origH = img.height;

        // Calculate Crop bounding box based on selected Aspect Ratio
        let sourceX = 0;
        let sourceY = 0;
        let sourceW = origW;
        let sourceH = origH;

        if (aspectRatio === '1:1') {
          const side = Math.min(origW, origH);
          sourceX = (origW - side) / 2;
          sourceY = (origH - side) / 2;
          sourceW = side;
          sourceH = side;
        } else if (aspectRatio === '16:9') {
          const targetH = Math.round(origW * (9 / 16));
          if (targetH <= origH) {
            sourceY = (origH - targetH) / 2;
            sourceH = targetH;
          } else {
            const targetW = Math.round(origH * (16 / 9));
            sourceX = (origW - targetW) / 2;
            sourceW = targetW;
          }
        } else if (aspectRatio === '9:16') {
          const targetW = Math.round(origH * (9 / 16));
          if (targetW <= origW) {
            sourceX = (origW - targetW) / 2;
            sourceW = targetW;
          } else {
            const targetH = Math.round(origW * (16 / 9));
            sourceY = (origH - targetH) / 2;
            sourceH = targetH;
          }
        } else if (aspectRatio === '4:5') {
          const targetW = Math.round(origH * (4 / 5));
          if (targetW <= origW) {
            sourceX = (origW - targetW) / 2;
            sourceW = targetW;
          } else {
            const targetH = Math.round(origW * (5 / 4));
            sourceY = (origH - targetH) / 2;
            sourceH = targetH;
          }
        }

        const finalW = Math.round(sourceW * scale);
        const finalH = Math.round(sourceH * scale);

        const canvas = canvasRef.current || document.createElement('canvas');
        canvas.width = finalW;
        canvas.height = finalH;
        const ctx = canvas.getContext('2d');

        if (ctx) {
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';

          // If JPEG, fill white background to avoid black transparency
          if (targetFormat === 'jpeg') {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, finalW, finalH);
          }

          ctx.drawImage(img, sourceX, sourceY, sourceW, sourceH, 0, 0, finalW, finalH);

          const mime = `image/${targetFormat}`;
          const dataUrl = canvas.toDataURL(mime, quality);
          setConvertedDataUrl(dataUrl);

          // Calculate size from base64 string
          const bytes = Math.round((dataUrl.length * 3) / 4);
          if (bytes < 1024 * 1024) {
            setEstimatedSize(`${(bytes / 1024).toFixed(1)} KB`);
          } else {
            setEstimatedSize(`${(bytes / (1024 * 1024)).toFixed(2)} MB`);
          }

          // Sample Dominant Palette
          try {
            const sampleCanvas = document.createElement('canvas');
            sampleCanvas.width = 24;
            sampleCanvas.height = 24;
            const sCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
            if (sCtx) {
              sCtx.drawImage(img, 0, 0, 24, 24);
              const pData = sCtx.getImageData(0, 0, 24, 24).data;
              const colors = extractColorsFromImageData(pData, 6);
              const hexList = colors.map(c => c.hex);
              if (hexList.length > 0) {
                setPalette(hexList);
              }
            }
          } catch {}
        }
      } catch (err) {
        console.error('Error converting media:', err);
      } finally {
        img.close();
        if (!cancelled) setIsProcessing(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isOpen, item, targetFormat, quality, scale, aspectRatio]);

  // Escape key listener
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleDownloadConverted = () => {
    if (!convertedDataUrl) return;
    const a = document.createElement('a');
    a.href = convertedDataUrl;
    a.download = `nexus_export_${item.id}_${aspectRatio}_${scale}x.${targetFormat}`;
    a.click();
  };

  const copyColor = (hex: string) => {
    navigator.clipboard.writeText(hex);
    setCopiedColor(hex);
    setTimeout(() => setCopiedColor(null), 2500);
  };

  return (
    <div 
      className="fixed inset-0 z-[80] bg-black/85 backdrop-blur-md flex items-center justify-center p-4 select-none animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-3.5 bg-neutral-950 border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-zinc-200/15 border border-zinc-200/30 flex items-center justify-center text-zinc-300">
              <FileImage className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <span>Converter e recortar</span>
                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-neutral-800 text-zinc-300">
                  Criação
                </span>
              </h3>
              <p className="text-[11px] text-neutral-400">Mude o formato, ajuste a compressão e recorte a imagem. A prévia atualiza na hora.</p>
            </div>
          </div>
          <button
            aria-label="Fechar"
            title="Fechar"
            onClick={onClose}
            className="p-1 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main Body */}
        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
          {/* Left Column: Live Preview & Canvas */}
          <div className="flex flex-col items-center justify-center bg-neutral-950 rounded-xl border border-neutral-800 p-4 relative overflow-hidden min-h-[260px]">
            {isProcessing ? (
              <div className="flex flex-col items-center gap-2 text-neutral-400">
                <LoaderCircle className="w-6 h-6 animate-spin text-zinc-300" />
                <span className="text-xs">Gerando a prévia...</span>
              </div>
            ) : convertedDataUrl ? (
              <img
                src={convertedDataUrl}
                alt="Prévia da imagem convertida"
                className="max-w-full max-h-[260px] object-contain rounded-lg shadow-xl"
              />
            ) : (
              <ImageIcon className="w-12 h-12 text-neutral-700" />
            )}

            {/* Live Size & Resolution Badge */}
            <div className="absolute bottom-3 inset-x-3 flex items-center justify-between px-3 py-1.5 rounded-lg bg-neutral-900/90 backdrop-blur-md border border-neutral-800 text-[11px] font-mono">
              <span className="text-neutral-400">
                Tamanho estimado: <strong className="text-emerald-400">{estimatedSize}</strong>
              </span>
              <span className="text-neutral-400">
                Proporção: <strong className="text-zinc-300">{aspectRatio} ({scale}x)</strong>
              </span>
            </div>
          </div>

          {/* Right Column: Controls & Configuration */}
          <div className="space-y-4">
            {/* Format Selector */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-neutral-300">Formato</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'png', label: 'PNG: mantém a transparência', note: 'Sem perda de qualidade' },
                  { id: 'jpeg', label: 'JPEG: bom para fotos', note: 'Comprimido' },
                  { id: 'webp', label: 'WebP: arquivo menor', note: 'Arquivo menor' },
                ].map((fmt) => (
                  <button
                    key={fmt.id}
                    title={fmt.label}
                    onClick={() => setTargetFormat(fmt.id as any)}
                    className={`p-2 rounded-xl border flex flex-col items-center transition-all ${
                      targetFormat === fmt.id
                        ? 'bg-zinc-950/40 border-zinc-200 text-zinc-200 shadow-sm'
                        : 'bg-neutral-950/60 border-neutral-800 text-neutral-400 hover:text-white hover:border-neutral-700'
                    }`}
                  >
                    <span className="font-bold text-xs uppercase">{fmt.id}</span>
                    <span className="text-[9px] opacity-60 mt-0.5">{fmt.note}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Smart Crop Presets */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  className="text-[11px] font-bold text-neutral-300 flex items-center gap-1.5"
                  title="Recorta a imagem a partir do centro na proporção escolhida"
                >
                  <Crop className="w-3.5 h-3.5 text-zinc-300" />
                  <span>Recorte automático</span>
                </label>
              </div>
              <div className="grid grid-cols-5 gap-1.5 text-center">
                {[
                  { id: 'original', label: 'Original' },
                  { id: '1:1', label: '1:1 Quadrado' },
                  { id: '16:9', label: '16:9 Vídeo' },
                  { id: '9:16', label: '9:16 Vertical' },
                  { id: '4:5', label: '4:5 Retrato' },
                ].map((ar) => (
                  <button
                    key={ar.id}
                    onClick={() => setAspectRatio(ar.id as any)}
                    className={`py-1.5 px-1 rounded-lg border text-[10px] font-medium transition-all ${
                      aspectRatio === ar.id
                        ? 'bg-neutral-100 text-neutral-950 font-bold border-white shadow-sm'
                        : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-white'
                    }`}
                  >
                    {ar.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Scale Multiplier */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-neutral-300 flex items-center gap-1.5">
                <Scaling className="w-3.5 h-3.5 text-zinc-300" />
                <span>Tamanho final</span>
              </label>
              <div className="grid grid-cols-3 gap-2 text-center">
                {[
                  { val: 1, label: '1x (tamanho original)' },
                  { val: 2, label: '2x (dobro do tamanho)' },
                  { val: 3, label: '3x (alta resolução para impressão)' },
                ].map((s) => (
                  <button
                    key={s.val}
                    onClick={() => setScale(s.val)}
                    className={`py-1.5 rounded-lg border text-xs font-semibold transition-all ${
                      scale === s.val
                        ? 'bg-zinc-200 text-neutral-950 font-bold border-zinc-300 shadow-sm'
                        : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-white'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Quality Slider (for JPEG & WebP) */}
            {targetFormat !== 'png' && (
              <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800 space-y-1.5">
                <div className="flex justify-between items-center text-[11px]">
                  <span className="font-bold text-neutral-300">Qualidade da compressão</span>
                  <span className="font-mono text-zinc-300">{Math.round(quality * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0.2"
                  max="1.0"
                  step="0.05"
                  value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}
                  className="w-full accent-zinc-200 cursor-pointer h-1.5 bg-neutral-800 rounded-full appearance-none"
                />
              </div>
            )}

            {/* Color Palette Extraction */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-neutral-300 flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-zinc-300" />
                <span>Paleta de cores (clique para copiar)</span>
              </label>
              <div className="flex items-center gap-2 bg-neutral-950 p-2 rounded-xl border border-neutral-800">
                {palette.map((color, idx) => (
                  <button
                    key={idx}
                    onClick={() => copyColor(color)}
                    style={{ backgroundColor: color }}
                    className="flex-1 h-7 rounded-lg border border-white/20 shadow-sm transition-transform hover:scale-110 relative flex items-center justify-center cursor-pointer"
                    aria-label={`Copiar cor ${color}`}
                    title={`Copiar cor ${color}`}
                  >
                    {copiedColor === color && (
                      <Check className="w-3.5 h-3.5 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-neutral-950 border-t border-neutral-800 flex items-center justify-between">
          <div className="text-[11px] text-neutral-400">
            Arquivo final: <strong className="text-white uppercase">{targetFormat}</strong> ({estimatedSize})
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 font-semibold text-xs transition-colors"
            >
              Fechar
            </button>
            <button
              onClick={handleDownloadConverted}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-zinc-200 to-zinc-200 hover:from-zinc-300 hover:to-zinc-300 text-neutral-950 font-bold text-xs flex items-center gap-1.5 shadow-lg shadow-zinc-950/40 transition-all active:scale-95 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Baixar arquivo</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
