import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Download, Pencil, Brush, Undo, Trash2 } from 'lucide-react';
import { MediaItem } from '../types';

interface ArtStudioModalProps {
  item: MediaItem;
  isOpen: boolean;
  onClose: () => void;
}

export const ArtStudioModal: React.FC<ArtStudioModalProps> = ({ item, isOpen, onClose }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  
  const [isDrawing, setIsDrawing] = useState(false);
  const [color, setColor] = useState('#ef4444');
  const [brushSize, setBrushSize] = useState(5);
  const [filters, setFilters] = useState({
    brightness: 100,
    contrast: 100,
    saturation: 100,
    sepia: 0,
    grayscale: 0,
    blur: 0
  });

  // Setup Canvas and Image
  useEffect(() => {
    if (isOpen && item.type === 'img') {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.src = item.src;
      img.onload = () => {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (canvas && ctx) {
          canvas.width = img.width;
          canvas.height = img.height;
          ctx.drawImage(img, 0, 0);
        }
      };
      // Keep reference for re-applying filters later if needed
      imageRef.current = img;
    }
  }, [isOpen, item]);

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

  if (!isOpen || item.type !== 'img') return null;

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement>) => {
    setIsDrawing(true);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (canvas.width / rect.width);
    const y = (e.clientY - rect.top) * (canvas.height / rect.height);
    
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.strokeStyle = color;
    ctx.lineWidth = brushSize;
    ctx.lineCap = 'round';
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (canvas.width / rect.width);
    const y = (e.clientY - rect.top) * (canvas.height / rect.height);

    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    setIsDrawing(false);
  };

  const applyFilters = (newFilters: typeof filters = filters) => {
    if (newFilters !== filters) {
      setFilters(newFilters);
    }
    const canvas = canvasRef.current;
    const img = imageRef.current;
    if (!canvas || !img) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.filter = `
      brightness(${newFilters.brightness}%) 
      contrast(${newFilters.contrast}%) 
      saturate(${newFilters.saturation}%) 
      sepia(${newFilters.sepia}%) 
      grayscale(${newFilters.grayscale}%) 
      blur(${newFilters.blur}px)
    `;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);
  };

  // When filters change, re-apply them (Note: this erases current drawings in this simple implementation)
  useEffect(() => {
    applyFilters();
  }, [filters]);

  const handleExport = (format: 'png' | 'jpeg' | 'webp') => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dataUrl = canvas.toDataURL(`image/${format}`, 0.9);
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `nexus_art_${Date.now()}.${format}`;
    a.click();
  };

  const modalContent = (
    <div 
      className="fixed inset-0 z-[80] bg-neutral-950/90 backdrop-blur-sm flex items-center justify-center p-4 select-none animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl w-[95vw] h-[95vh] flex flex-col shadow-2xl overflow-hidden">
        
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-neutral-800">
          <div className="flex items-center gap-2 text-neutral-100 font-semibold">
            <Pencil className="w-5 h-5 text-neutral-400" />
            <span>Editar imagem</span>
          </div>
          <button aria-label="Fechar" title="Fechar" onClick={onClose} className="p-2 rounded-lg hover:bg-neutral-800 text-neutral-400 hover:text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-1 overflow-hidden">
          {/* Sidebar Tools */}
          <div className="w-72 border-r border-neutral-800 bg-neutral-900/50 p-5 overflow-y-auto space-y-6">
            
            {/* Drawing Tools */}
            <div>
              <h3 className="text-xs font-semibold text-neutral-400 mb-4 flex items-center gap-2">
                <Brush className="w-3.5 h-3.5" /> Desenho
              </h3>

              <div className="space-y-4">
                <div>
                  <label className="text-xs text-neutral-300 block mb-2">Cor do pincel</label>
                  <div className="flex flex-wrap gap-2">
                    {['#ef4444', '#f97316', '#f59e0b', '#10b981', '#d4d4d8', '#8b5cf6', '#ffffff', '#000000'].map(c => (
                      <button
                        key={c}
                        aria-label={`Usar cor ${c}`}
                        title={`Usar cor ${c}`}
                        onClick={() => setColor(c)}
                        className={`w-6 h-6 rounded-full border-2 transition-transform ${color === c ? 'scale-110 border-white' : 'border-transparent'}`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                    <input type="color" aria-label="Escolher outra cor" title="Escolher outra cor" value={color} onChange={e => setColor(e.target.value)} className="w-6 h-6 rounded cursor-pointer border-0 p-0" />
                  </div>
                </div>

                <div>
                  <label className="text-xs text-neutral-300 flex justify-between mb-2">
                    <span>Tamanho do pincel</span>
                    <span className="font-mono text-neutral-500">{brushSize}px</span>
                  </label>
                  <input
                    type="range"
                    min="1" max="50"
                    value={brushSize}
                    onChange={(e) => setBrushSize(Number(e.target.value))}
                    className="w-full accent-neutral-500 h-1 bg-neutral-800 rounded-full appearance-none"
                  />
                </div>
              </div>
            </div>

            <hr className="border-neutral-800" />

            {/* Filters */}
            <div>
              <h3 className="text-xs font-semibold text-neutral-400 mb-4">
                Ajustes de cor
              </h3>
              
              <div className="space-y-4">
                {[
                  { label: 'Brilho', key: 'brightness', min: 0, max: 200 },
                  { label: 'Contraste', key: 'contrast', min: 0, max: 200 },
                  { label: 'Saturação', key: 'saturation', min: 0, max: 200 },
                  { label: 'Sépia', key: 'sepia', min: 0, max: 100 },
                  { label: 'Tons de cinza', key: 'grayscale', min: 0, max: 100 },
                  { label: 'Desfoque', key: 'blur', min: 0, max: 20 }
                ].map((filter) => (
                  <div key={filter.key}>
                    <label className="text-xs text-neutral-300 flex justify-between mb-1.5">
                      <span>{filter.label}</span>
                      <span className="font-mono text-neutral-500">{filters[filter.key as keyof typeof filters]}{filter.key === 'blur' ? 'px' : '%'}</span>
                    </label>
                    <input
                      type="range"
                      min={filter.min}
                      max={filter.max}
                      value={filters[filter.key as keyof typeof filters]}
                      onChange={(e) => setFilters({ ...filters, [filter.key]: Number(e.target.value) })}
                      className="w-full accent-neutral-500 h-1 bg-neutral-800 rounded-full appearance-none"
                    />
                  </div>
                ))}

                <button 
                  onClick={() => setFilters({ brightness: 100, contrast: 100, saturation: 100, sepia: 0, grayscale: 0, blur: 0 })}
                  className="w-full py-2 flex items-center justify-center gap-2 text-xs font-medium text-neutral-400 hover:text-white bg-neutral-800 hover:bg-neutral-700 rounded-md transition-colors"
                >
                  <Undo className="w-3.5 h-3.5" /> Restaurar imagem
                </button>
              </div>
            </div>

          </div>

          {/* Canvas Area */}
          <div className="flex-1 bg-neutral-950 flex items-center justify-center overflow-auto p-4 relative group">
            <canvas
              ref={canvasRef}
              onMouseDown={startDrawing}
              onMouseMove={draw}
              onMouseUp={stopDrawing}
              onMouseOut={stopDrawing}
              className="max-w-full max-h-full object-contain shadow-2xl cursor-crosshair border border-neutral-800 bg-[url('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAMUlEQVQ4T2NkYGAQYcAP3hF0I8X/EQb/D01N53EQA/0DoxEwGgQjYDQIRsBoEAwIAAA42w/927X+2QAAAABJRU5ErkJggg==')]"
            />
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-4 py-2 bg-neutral-900/90 backdrop-blur rounded-full text-[10px] text-neutral-400 font-medium border border-neutral-800 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity">
              Clique e arraste para desenhar sobre a imagem
            </div>
          </div>
        </div>

        {/* Footer actions */}
        <div className="p-4 border-t border-neutral-800 flex justify-between items-center bg-neutral-900/80">
          <button 
            onClick={() => {
              applyFilters(); // Eases drawing
            }}
            className="flex items-center gap-2 text-xs font-medium text-red-400 hover:text-red-300 transition-colors px-3 py-2"
          >
            <Trash2 className="w-4 h-4" />
            Limpar desenhos
          </button>

          <div className="flex items-center gap-2">
            <span className="text-xs text-neutral-500 mr-2">Baixar como:</span>
            {(['png', 'webp', 'jpeg'] as const).map(fmt => (
              <button
                key={fmt}
                aria-label={`Baixar como ${fmt.toUpperCase()}`}
                title={`Baixar como ${fmt.toUpperCase()}`}
                onClick={() => handleExport(fmt)}
                className="px-4 py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white font-medium text-xs transition-colors flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                {fmt.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};
