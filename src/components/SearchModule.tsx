import React, { useState, useEffect } from 'react';
import { Globe, Image as ImageIcon, Sparkles } from 'lucide-react';
import { MediaItem } from '../types';

interface SearchModuleProps {
  onSearch: (query: string) => void;
}

export const SearchModule: React.FC<SearchModuleProps> = ({ onSearch }) => {
  const [query, setQuery] = useState('');
  
  const handleAiSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    const q = e.target.value.toLowerCase();
    setQuery(q);
    onSearch(q);
  };

  const openWebSearch = () => {
    if (!query.trim()) return;
    window.open(`https://google.com/search?q=${encodeURIComponent(query)}`, '_blank');
  };

  return (
    <div className="mb-4 bg-neutral-900/50 p-4 rounded-xl border border-neutral-800 space-y-4">
      
      <div className="relative">
        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
          <Sparkles className="h-4 w-4 text-blue-400" />
        </div>
        <input
          type="text"
          value={query}
          onChange={handleAiSearch}
          placeholder="Busca Semântica (ex: 'natureza', 'arquitetura', 'rosto')"
          className="block w-full pl-9 pr-3 py-2.5 bg-neutral-950 border border-neutral-700 rounded-lg text-sm text-neutral-200 placeholder-neutral-500 focus:outline-none focus:border-blue-500 transition-colors"
        />
      </div>

      <div className="flex gap-2">
        <button
          onClick={openWebSearch}
          disabled={!query.trim()}
          className="flex-1 flex items-center justify-center gap-2 px-3 py-2 bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 disabled:cursor-not-allowed border border-neutral-700 rounded-md text-xs font-medium text-white transition-colors"
        >
          <Globe className="w-3.5 h-3.5" />
          Pesquisar na Web
        </button>
        <button
          onClick={() => {
            alert('Para buscar imagens similares na web, clique no botão de Busca Reversa em uma mídia específica.');
          }}
          className="flex-1 flex items-center justify-center gap-2 px-3 py-2 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 rounded-md text-xs font-medium text-white transition-colors"
        >
          <ImageIcon className="w-3.5 h-3.5" />
          Busca Reversa (Lens)
        </button>
      </div>

    </div>
  );
};
