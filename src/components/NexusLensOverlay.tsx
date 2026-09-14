import React, { useState, useRef, useEffect, useCallback } from 'react';
import { 
  Copy, Download, Sparkles, ExternalLink, X, Check, Crop, Search, ShieldCheck
} from 'lucide-react';

interface SelectionBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface NexusLensOverlayProps {
  isOpen: boolean;
  containerRef?: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  onLaunchDossier: (croppedDataUrl: string, dimensions: string) => void;
}

export const NexusLensOverlay: React.FC<NexusLensOverlayProps> = ({
  isOpen,
  containerRef,
  onClose,
  onLaunchDossier,
}) => {
  const [isDrawing, setIsDrawing] = useState<boolean>(false);
  const [selection, setSelection] = useState<SelectionBox | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [croppedDataUrl, setCroppedDataUrl] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const startPointRef = useRef<{ x: number; y: number } | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);

  // Reset when opening/closing
  useEffect(() => {
    if (isOpen) {
      setSelection(null);
      setCroppedDataUrl(null);
      setCopied(false);
      setToastMessage(null);
    }
  }, [isOpen]);

  // Handle ESC key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Extract pixels from the viewport or container under the selection
  const captureCroppedPixels = useCallback(async (box: SelectionBox): Promise<string | null> => {
    try {
      const targetElement = containerRef?.current || overlayRef.current?.parentElement || document.body;
      const rect = targetElement.getBoundingClientRect();

      // Find any images or videos intersecting with the selection box
      const mediaElements = Array.from(targetElement.querySelectorAll('img, video')) as (HTMLImageElement | HTMLVideoElement)[];
      
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(box.width));
      canvas.height = Math.max(1, Math.round(box.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;

      // Dark neutral fallback fill
      ctx.fillStyle = '#09090b';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      let foundIntersectingMedia = false;

      for (const media of mediaElements) {
        const mediaRect = media.getBoundingClientRect();
        // Check intersection with selection box (relative to targetElement)
        const mediaLeft = mediaRect.left - rect.left;
        const mediaTop = mediaRect.top - rect.top;
        const mediaRight = mediaLeft + mediaRect.width;
        const mediaBottom = mediaTop + mediaRect.height;

        const selRight = box.x + box.width;
        const selBottom = box.y + box.height;

        const isIntersecting = !(
          box.x > mediaRight ||
          selRight < mediaLeft ||
          box.y > mediaBottom ||
          selBottom < mediaTop
        );

        if (isIntersecting) {
          try {
            // Source coordinates within the media
            const natWidth = (media as HTMLImageElement).naturalWidth || (media as HTMLVideoElement).videoWidth || mediaRect.width;
            const natHeight = (media as HTMLImageElement).naturalHeight || (media as HTMLVideoElement).videoHeight || mediaRect.height;

            const sx = Math.max(0, (box.x - mediaLeft) * (natWidth / mediaRect.width));
            const sy = Math.max(0, (box.y - mediaTop) * (natHeight / mediaRect.height));
            const sWidth = Math.min(
              natWidth - sx,
              box.width * (natWidth / mediaRect.width)
            );
            const sHeight = Math.min(
              natHeight - sy,
              box.height * (natHeight / mediaRect.height)
            );

            // Destination coords on canvas
            const dx = Math.max(0, mediaLeft - box.x);
            const dy = Math.max(0, mediaTop - box.y);
            const dWidth = Math.min(canvas.width - dx, box.width);
            const dHeight = Math.min(canvas.height - dy, box.height);

            if (media.tagName.toLowerCase() === 'img') {
              ctx.drawImage(media as HTMLImageElement, sx, sy, sWidth, sHeight, dx, dy, dWidth, dHeight);
              foundIntersectingMedia = true;
            } else if (media.tagName.toLowerCase() === 'video') {
              ctx.drawImage(media as HTMLVideoElement, sx, sy, sWidth, sHeight, dx, dy, dWidth, dHeight);
              foundIntersectingMedia = true;
            }
          } catch (corsErr) {
            console.warn('Canvas drawImage error (possible CORS):', corsErr);
          }
        }
      }

      // If no direct intersecting element was cleanly rendered, draw a crisp placeholder with coords
      if (!foundIntersectingMedia) {
        ctx.fillStyle = '#27272a';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#fafafa';
        ctx.font = 'bold 13px sans-serif';
        ctx.fillText('Nexus Lens Snippet', 12, 24);
        ctx.fillStyle = '#a1a1aa';
        ctx.font = '11px monospace';
        ctx.fillText(`${Math.round(box.width)}x${Math.round(box.height)}px`, 12, 42);
      }

      const dataUrl = canvas.toDataURL('image/png');
      return dataUrl;
    } catch (e) {
      console.error('Error capturing cropped pixels:', e);
      return null;
    }
  }, [containerRef]);

  // Mouse / Touch handlers for drawing selection
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }

    if (!overlayRef.current) return;
    const rect = overlayRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    startPointRef.current = { x, y };
    setIsDrawing(true);
    setSelection({ x, y, width: 0, height: 0 });
    setCroppedDataUrl(null);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDrawing || !startPointRef.current || !overlayRef.current) return;
    const rect = overlayRef.current.getBoundingClientRect();
    const currentX = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const currentY = Math.max(0, Math.min(rect.height, e.clientY - rect.top));

    const left = Math.min(startPointRef.current.x, currentX);
    const top = Math.min(startPointRef.current.y, currentY);
    const width = Math.abs(currentX - startPointRef.current.x);
    const height = Math.abs(currentY - startPointRef.current.y);

    setSelection({ x: left, y: top, width, height });
  };

  const handleMouseUp = async () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    startPointRef.current = null;

    if (selection && selection.width > 20 && selection.height > 20) {
      const dataUrl = await captureCroppedPixels(selection);
      setCroppedDataUrl(dataUrl);
    } else {
      // Too small, reset
      setSelection(null);
    }
  };

  // Resize and Move state
  const activeHandleRef = useRef<string | null>(null);
  const dragStartRef = useRef<{ mouseX: number; mouseY: number; box: SelectionBox } | null>(null);

  // Resize / Move start handler
  const handleHandleMouseDown = (e: React.MouseEvent, handleType: string) => {
    e.stopPropagation();
    e.preventDefault();
    if (!selection) return;

    activeHandleRef.current = handleType;
    dragStartRef.current = {
      mouseX: e.clientX,
      mouseY: e.clientY,
      box: { ...selection },
    };

    const handleWindowMouseMove = (moveEv: MouseEvent) => {
      if (!activeHandleRef.current || !dragStartRef.current || !overlayRef.current) return;

      const dx = moveEv.clientX - dragStartRef.current.mouseX;
      const dy = moveEv.clientY - dragStartRef.current.mouseY;
      const orig = dragStartRef.current.box;
      const rect = overlayRef.current.getBoundingClientRect();

      let newX = orig.x;
      let newY = orig.y;
      let newW = orig.width;
      let newH = orig.height;

      const type = activeHandleRef.current;

      if (type === 'move') {
        newX = Math.max(0, Math.min(rect.width - newW, orig.x + dx));
        newY = Math.max(0, Math.min(rect.height - newH, orig.y + dy));
      } else if (type === 'tl') {
        newX = Math.min(orig.x + dx, orig.x + orig.width - 30);
        newY = Math.min(orig.y + dy, orig.y + orig.height - 30);
        newW = orig.width - (newX - orig.x);
        newH = orig.height - (newY - orig.y);
      } else if (type === 'tr') {
        newY = Math.min(orig.y + dy, orig.y + orig.height - 30);
        newW = Math.max(30, orig.width + dx);
        newH = orig.height - (newY - orig.y);
      } else if (type === 'bl') {
        newX = Math.min(orig.x + dx, orig.x + orig.width - 30);
        newW = orig.width - (newX - orig.x);
        newH = Math.max(30, orig.height + dy);
      } else if (type === 'br') {
        newW = Math.max(30, orig.width + dx);
        newH = Math.max(30, orig.height + dy);
      } else if (type === 't') {
        newY = Math.min(orig.y + dy, orig.y + orig.height - 30);
        newH = orig.height - (newY - orig.y);
      } else if (type === 'b') {
        newH = Math.max(30, orig.height + dy);
      } else if (type === 'l') {
        newX = Math.min(orig.x + dx, orig.x + orig.width - 30);
        newW = orig.width - (newX - orig.x);
      } else if (type === 'r') {
        newW = Math.max(30, orig.width + dx);
      }

      setSelection({
        x: Math.max(0, newX),
        y: Math.max(0, newY),
        width: Math.min(rect.width - newX, newW),
        height: Math.min(rect.height - newY, newH),
      });
    };

    const handleWindowMouseUp = async () => {
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', handleWindowMouseUp);

      if (activeHandleRef.current) {
        activeHandleRef.current = null;
        dragStartRef.current = null;
        setSelection((latest) => {
          if (latest && latest.width >= 30 && latest.height >= 30) {
            captureCroppedPixels(latest).then((dataUrl) => {
              if (dataUrl) setCroppedDataUrl(dataUrl);
            });
          }
          return latest;
        });
      }
    };

    window.addEventListener('mousemove', handleWindowMouseMove);
    window.addEventListener('mouseup', handleWindowMouseUp);
  };

  // Action: Copy to Clipboard
  const handleCopyImage = async () => {
    if (!croppedDataUrl) return;
    try {
      const res = await fetch(croppedDataUrl);
      const blob = await res.blob();
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': blob })
      ]);
      setCopied(true);
      setToastMessage('Recorte copiado para a área de transferência!');
      setTimeout(() => {
        setCopied(false);
        setToastMessage(null);
      }, 2500);
    } catch {
      await navigator.clipboard.writeText(croppedDataUrl);
      setCopied(true);
      setToastMessage('Link Base64 copiado!');
      setTimeout(() => {
        setCopied(false);
        setToastMessage(null);
      }, 2500);
    }
  };

  // Action: Download Cropped Image
  const handleDownload = () => {
    if (!croppedDataUrl) return;
    const a = document.createElement('a');
    a.href = croppedDataUrl;
    a.download = `nexus-lens-crop-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setToastMessage('Download iniciado!');
    setTimeout(() => setToastMessage(null), 2000);
  };

  // Action: Launch Dossier
  const handleLaunchDossier = () => {
    if (!croppedDataUrl || !selection) return;
    const dims = `${Math.round(selection.width)}x${Math.round(selection.height)}px`;
    onLaunchDossier(croppedDataUrl, dims);
  };

  // Action: Open Google Lens (auto-copies image to clipboard and opens Lens)
  const handleOpenGoogleLens = async () => {
    if (croppedDataUrl) {
      try {
        const res = await fetch(croppedDataUrl);
        const blob = await res.blob();
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': blob })
        ]);
      } catch {}
    }
    window.open('https://lens.google.com/', '_blank');
    setToastMessage('Recorte copiado! Pressione Ctrl+V no Google Lens para colar.');
    setTimeout(() => setToastMessage(null), 3500);
  };

  if (!isOpen) return null;

  const isNearBottom = selection && overlayRef.current && (selection.y + selection.height + 70 > overlayRef.current.clientHeight);

  return (
    <div 
      ref={overlayRef}
      className="absolute inset-0 z-50 overflow-hidden cursor-crosshair select-none"
      style={{ touchAction: 'none' }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
    >
      {/* Dark semi-transparent scrim veil */}
      <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-[1px] transition-opacity" />

      {/* Top instruction bar */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 z-10 flex items-center gap-3 px-4 py-2 rounded-full bg-slate-900/90 border border-zinc-200/40 text-xs font-medium text-slate-200 shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-top-2">
        <div className="w-2 h-2 rounded-full bg-zinc-300 animate-pulse" />
        <span>Arraste para recortar • Ajuste pelas laterais ou mova a seleção • <kbd className="bg-white/20 px-1.5 py-0.5 rounded text-[10px] text-white">Esc</kbd> para sair</span>
        <button aria-label="Fechar (ESC ou Botão Direito)" 
          onClick={onClose}
          className="ml-2 p-1 hover:bg-white/10 rounded-full text-slate-400 hover:text-white transition-colors"
          title="Fechar (ESC ou Botão Direito)"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Toast Notification */}
      {toastMessage && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-4 py-2 rounded-lg bg-zinc-200 text-white text-xs font-semibold shadow-xl backdrop-blur-md animate-in fade-in duration-200">
          <Check className="w-4 h-4" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Active Selection Bounding Box (Google Lens Style with 8 Interactive Handles) */}
      {selection && (
        <div
          className="absolute pointer-events-auto transition-[border-color] duration-150 group"
          style={{
            left: `${selection.x}px`,
            top: `${selection.y}px`,
            width: `${selection.width}px`,
            height: `${selection.height}px`,
            boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.55)',
          }}
          onMouseDown={(e) => e.stopPropagation()}
          onMouseUp={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Central draggable surface to move the box */}
          <div 
            className="absolute inset-3 cursor-move z-10" 
            title="Arraste para mover o recorte"
            onMouseDown={(e) => handleHandleMouseDown(e, 'move')}
          />

          {/* Glowing boundary */}
          <div className="absolute inset-0 border border-zinc-300/80 rounded-xl" />

          {/* 4 Interactive Corner Resize Handles */}
          <div 
            onMouseDown={(e) => handleHandleMouseDown(e, 'tl')}
            className="absolute -top-2 -left-2 w-5 h-5 cursor-nwse-resize z-30"
            title="Redimensionar"
          />
          <div 
            onMouseDown={(e) => handleHandleMouseDown(e, 'tr')}
            className="absolute -top-2 -right-2 w-5 h-5 cursor-nesw-resize z-30"
            title="Redimensionar"
          />
          <div 
            onMouseDown={(e) => handleHandleMouseDown(e, 'bl')}
            className="absolute -bottom-2 -left-2 w-5 h-5 cursor-nesw-resize z-30"
            title="Redimensionar"
          />
          <div 
            onMouseDown={(e) => handleHandleMouseDown(e, 'br')}
            className="absolute -bottom-2 -right-2 w-5 h-5 cursor-nwse-resize z-30"
            title="Redimensionar"
          />

          {/* 4 Interactive Edge Resize Handles */}
          <div 
            onMouseDown={(e) => handleHandleMouseDown(e, 't')}
            className="absolute -top-1.5 left-5 right-5 h-3 cursor-ns-resize z-20"
            title="Redimensionar altura"
          />
          <div 
            onMouseDown={(e) => handleHandleMouseDown(e, 'b')}
            className="absolute -bottom-1.5 left-5 right-5 h-3 cursor-ns-resize z-20"
            title="Redimensionar altura"
          />
          <div 
            onMouseDown={(e) => handleHandleMouseDown(e, 'l')}
            className="absolute top-5 bottom-5 -left-1.5 w-3 cursor-ew-resize z-20"
            title="Redimensionar largura"
          />
          <div 
            onMouseDown={(e) => handleHandleMouseDown(e, 'r')}
            className="absolute top-5 bottom-5 -right-1.5 w-3 cursor-ew-resize z-20"
            title="Redimensionar largura"
          />

          {/* Visual Google Lens Corner Brackets */}
          <div className="absolute -top-1 -left-1 w-6 h-6 border-t-[3.5px] border-l-[3.5px] border-white rounded-tl-xl shadow-sm pointer-events-none z-10" />
          <div className="absolute -top-1 -right-1 w-6 h-6 border-t-[3.5px] border-r-[3.5px] border-white rounded-tr-xl shadow-sm pointer-events-none z-10" />
          <div className="absolute -bottom-1 -left-1 w-6 h-6 border-b-[3.5px] border-l-[3.5px] border-white rounded-bl-xl shadow-sm pointer-events-none z-10" />
          <div className="absolute -bottom-1 -right-1 w-6 h-6 border-b-[3.5px] border-r-[3.5px] border-white rounded-br-xl shadow-sm pointer-events-none z-10" />

          {/* Floating Action Pill directly under (or above) the Bounding Box */}
          {!isDrawing && selection.width >= 30 && (
            <div 
              onMouseDown={(e) => e.stopPropagation()}
              onMouseUp={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className={`absolute left-1/2 -translate-x-1/2 ${
                isNearBottom ? '-top-14' : '-bottom-14'
              } flex items-center gap-1.5 p-1.5 rounded-full bg-slate-900/95 border border-zinc-200/40 shadow-2xl backdrop-blur-md animate-in zoom-in-95 duration-150 text-slate-200 z-30 whitespace-nowrap`}
            >
              {/* Copy as Image Button */}
              <button
                onClick={handleCopyImage}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 text-xs font-semibold text-white transition-all"
                title="Copiar imagem recortada"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-zinc-200" />}
                <span>{copied ? 'Copiado' : 'Copiar'}</span>
              </button>

              {/* Download Crop */}
              <button
                onClick={handleDownload}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 text-xs font-semibold text-white transition-all"
                title="Baixar recorte em PNG"
              >
                <Download className="w-3.5 h-3.5 text-amber-300" />
                <span>Salvar</span>
              </button>

              {/* Launch Origin Dossier (OSINT + AI) */}
              <button
                onClick={handleLaunchDossier}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-gradient-to-r from-zinc-200 to-zinc-300 hover:from-zinc-300 hover:to-zinc-200 active:scale-95 text-xs font-bold text-white shadow-lg shadow-zinc-200/25 transition-all"
                title="Abrir Dossiê de Origem e Linha do Tempo (OSINT + IA)"
              >
                <Sparkles className="w-3.5 h-3.5 text-yellow-300 animate-pulse" />
                <span>Investigar Origem</span>
              </button>

              {/* Direct Google Lens */}
              <button
                onClick={handleOpenGoogleLens}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 text-xs font-semibold text-slate-200 hover:text-white transition-all"
                title="Buscar no Google Lens Web (Ctrl+V para colar)"
              >
                <Search className="w-3.5 h-3.5 text-zinc-300" />
                <span>Lens</span>
              </button>

              {/* Cancel / Close */}
              <button aria-label="Limpar seleção"
                onClick={() => setSelection(null)}
                className="p-1.5 hover:bg-zinc-200/20 rounded-full text-slate-400 hover:text-zinc-200 transition-colors"
                title="Limpar seleção"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
