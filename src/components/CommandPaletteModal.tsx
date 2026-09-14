import React, { useState, useEffect } from 'react';
import { 
  Command, Search, Layers, Download, Palette, Code, 
  Shield, Sparkles, Filter, X, ArrowRight, CheckCircle2,
  BookOpen, Quote
} from 'lucide-react';

interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectWorkspace: (ws: 'user' | 'artist' | 'dev' | 'researcher') => void;
  onBatchZipDownload: () => void;
  onToggleMining: () => void;
  isMining: boolean;
  onFilterType: (type: string) => void;
  onDeduplicatePHash?: () => void;
  onOpenKnowledgeModal?: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  isOpen,
  onClose,
  onSelectWorkspace,
  onBatchZipDownload,
  onToggleMining,
  isMining,
  onFilterType,
  onDeduplicatePHash,
  onOpenKnowledgeModal,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  const actions = [
    {
      id: 'ws-user',
      title: 'Mudar para Perfil: Usuário (Download & Feeds)',
      icon: <Download className="w-4 h-4 text-zinc-300" />,
      category: 'Perfis de Trabalho',
      run: () => onSelectWorkspace('user'),
    },
    {
      id: 'ws-artist',
      title: 'Mudar para Perfil: Artista (Paletas & Prompts IA)',
      icon: <Palette className="w-4 h-4 text-zinc-300" />,
      category: 'Perfis de Trabalho',
      run: () => onSelectWorkspace('artist'),
    },
    {
      id: 'ws-dev',
      title: 'Mudar para Perfil: Desenvolvedor (SVGO & Tailwind v4)',
      icon: <Code className="w-4 h-4 text-emerald-400" />,
      category: 'Perfis de Trabalho',
      run: () => onSelectWorkspace('dev'),
    },
    {
      id: 'ws-researcher',
      title: 'Mudar para Perfil: Busca & OSINT (SHA-256 & Forense)',
      icon: <Shield className="w-4 h-4 text-amber-400" />,
      category: 'Perfis de Trabalho',
      run: () => onSelectWorkspace('researcher'),
    },
    {
      id: 'batch-zip',
      title: 'Baixar Todos os Selecionados como Arquivo .ZIP',
      icon: <Download className="w-4 h-4 text-zinc-200" />,
      category: 'Ações em Lote',
      run: onBatchZipDownload,
    },
    {
      id: 'dedup-phash',
      title: 'Deduplicar Galeria Automaticamente (pHash Perceptual)',
      icon: <Sparkles className="w-4 h-4 text-zinc-300" />,
      category: 'Inteligência Visual',
      run: () => onDeduplicatePHash && onDeduplicatePHash(),
    },
    {
      id: 'open-knowledge',
      title: 'Descobrir Citações & Pensadores (ABNT / Wikiquote / Wikidata)',
      icon: <BookOpen className="w-4 h-4 text-amber-400" />,
      category: 'Inteligência Semântica',
      run: () => onOpenKnowledgeModal && onOpenKnowledgeModal(),
    },
    {
      id: 'toggle-mining',
      title: isMining ? 'Pausar Mineração Contínua (Deep Mining)' : 'Iniciar Mineração Contínua (Deep Mining)',
      icon: <Layers className="w-4 h-4 text-zinc-300" />,
      category: 'Captura Web',
      run: onToggleMining,
    },
    {
      id: 'filter-images',
      title: 'Filtrar apenas Imagens (PNG, JPG, WebP)',
      icon: <Filter className="w-4 h-4 text-neutral-400" />,
      category: 'Filtros Rápidos',
      run: () => onFilterType('img'),
    },
    {
      id: 'filter-videos',
      title: 'Filtrar apenas Vídeos e Streams (MP4, HLS)',
      icon: <Filter className="w-4 h-4 text-neutral-400" />,
      category: 'Filtros Rápidos',
      run: () => onFilterType('video'),
    },
    {
      id: 'filter-svg',
      title: 'Filtrar apenas Vetores e Ícones (SVG)',
      icon: <Filter className="w-4 h-4 text-neutral-400" />,
      category: 'Filtros Rápidos',
      run: () => onFilterType('svg'),
    },
  ];

  const filtered = actions.filter((a) =>
    a.title.toLowerCase().includes(query.toLowerCase()) ||
    a.category.toLowerCase().includes(query.toLowerCase())
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        if (isOpen) onClose();
      }
      if (!isOpen) return;

      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % (filtered.length || 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + filtered.length) % (filtered.length || 1));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (filtered[selectedIndex]) {
          filtered[selectedIndex].run();
          onClose();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, filtered, selectedIndex, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-md z-[100] flex items-start justify-center pt-24 p-4 animate-in fade-in duration-150">
      <div 
        className="w-full max-w-xl bg-neutral-950 border border-white/10 rounded-2xl shadow-2xl overflow-hidden flex flex-col font-sans"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Header */}
        <div className="p-3 border-b border-white/10 flex items-center gap-3 bg-neutral-900/60">
          <Search className="w-5 h-5 text-neutral-400 ml-1" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Digite um comando ou atalho... (ex: Artista, ZIP, SVG)"
            className="flex-1 bg-transparent text-sm text-white placeholder-neutral-500 outline-none"
          />
          <kbd className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 text-neutral-400 border border-white/10">
            ESC
          </kbd>
        </div>

        {/* Action List */}
        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-neutral-500">
              Nenhum comando encontrado para "{query}"
            </div>
          ) : (
            filtered.map((item, idx) => {
              const isSel = idx === selectedIndex;
              return (
                <div
                  key={item.id}
                  onClick={() => {
                    item.run();
                    onClose();
                  }}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`flex items-center justify-between p-2.5 rounded-xl cursor-pointer transition-all ${
                    isSel 
                      ? 'bg-zinc-200/20 text-white border border-zinc-200/40 shadow-sm' 
                      : 'text-neutral-300 hover:bg-white/5 border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="p-1.5 rounded-lg bg-black/40 border border-white/10">
                      {item.icon}
                    </div>
                    <div>
                      <h4 className="text-xs font-semibold leading-tight">{item.title}</h4>
                      <span className="text-[10px] font-mono text-neutral-400">{item.category}</span>
                    </div>
                  </div>
                  {isSel && <ArrowRight className="w-3.5 h-3.5 text-zinc-300" />}
                </div>
              );
            })
          )}
        </div>

        {/* Footer shortcuts */}
        <div className="p-2.5 border-t border-white/10 bg-neutral-900/40 flex items-center justify-between text-[11px] text-neutral-400 font-mono">
          <div className="flex items-center gap-2">
            <span>↑↓ Navegar</span>
            <span>•</span>
            <span>↵ Executar</span>
          </div>
          <span>Nexus Command ⌘K</span>
        </div>
      </div>
    </div>
  );
};
