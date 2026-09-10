import React from 'react';
import { Layers, Github, Heart, Shield, Terminal, Download, Sparkles } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface FooterProps {
  onScrollTo: (id: string) => void;
  onOpenExtensionModal: () => void;
}

export const Footer: React.FC<FooterProps> = ({ onScrollTo, onOpenExtensionModal }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <footer className={`border-t transition-colors duration-300 py-14 ${
      isDark ? 'bg-neutral-950 border-neutral-800' : 'bg-white border-neutral-200'
    }`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10 mb-12">
          {/* Col 1: Brand */}
          <div className="md:col-span-2 space-y-4">
            <div className="flex items-center gap-3">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center border ${
                isDark ? 'bg-neutral-900 border-neutral-700 text-neutral-300' : 'bg-neutral-100 border-neutral-300 text-neutral-700'
              }`}>
                <Layers className="w-4 h-4" />
              </div>
              <span className={`font-black font-display tracking-tight ${
                isDark ? 'text-white' : 'text-neutral-900'
              }`}>
                NEXUS EXTRACTOR PRO
              </span>
              <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                isDark ? 'bg-neutral-900 border-neutral-700 text-neutral-400' : 'bg-neutral-100 border-neutral-300 text-neutral-600'
              }`}>
                v6.5
              </span>
            </div>
            <p className={`max-w-sm leading-relaxed text-sm ${
              isDark ? 'text-neutral-400' : 'text-neutral-600'
            }`}>
              Extrator e gerenciador de mídias de alto desempenho para a web. Desenvolvido para transformar raspagem de dados em uma experiência fluida com visualização em Galeria e Feed (estilo TikTok), Deep Miner e download em lote ZIP.
            </p>
            <div className={`flex items-center gap-2 text-[11px] ${
              isDark ? 'text-neutral-500' : 'text-neutral-500'
            }`}>
              <Shield className={`w-3.5 h-3.5 ${isDark ? 'text-emerald-500' : 'text-emerald-600'}`} />
              <span>100% Client-Safe — Não coleta nem transmite dados privados.</span>
            </div>
          </div>

          {/* Col 2: Navigation */}
          <div>
            <h4 className={`font-bold uppercase tracking-widest font-mono text-xs mb-4 ${
              isDark ? 'text-neutral-300' : 'text-neutral-800'
            }`}>
              Navegação
            </h4>
            <ul className={`space-y-3 text-sm ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
              <li>
                <button onClick={() => onScrollTo('simulator')} className={`transition-colors ${isDark ? 'hover:text-white' : 'hover:text-black'}`}>
                  Simulador Interativo
                </button>
              </li>
              <li>
                <button onClick={() => onScrollTo('features')} className={`transition-colors ${isDark ? 'hover:text-white' : 'hover:text-black'}`}>
                  Recursos do Extrator
                </button>
              </li>
              <li>
                <button onClick={() => onScrollTo('extension')} className={`transition-colors ${isDark ? 'hover:text-white' : 'hover:text-black'}`}>
                  Instalação da Extensão
                </button>
              </li>
              <li>
                <button onClick={() => onScrollTo('brainstorm')} className={`transition-colors ${isDark ? 'hover:text-white' : 'hover:text-black'}`}>
                  Roadmap & Brainstorm
                </button>
              </li>
              <li>
                <button onClick={() => onScrollTo('bookmarklet')} className={`transition-colors ${isDark ? 'hover:text-white' : 'hover:text-black'}`}>
                  Script de Console & Favorito
                </button>
              </li>
            </ul>
          </div>

          {/* Col 3: Extension Package */}
          <div>
            <h4 className={`font-bold uppercase tracking-widest font-mono text-xs mb-4 ${
              isDark ? 'text-neutral-300' : 'text-neutral-800'
            }`}>
              Downloads
            </h4>
            <div className="space-y-3">
              <button
                onClick={onOpenExtensionModal}
                className={`w-full py-2.5 px-3 rounded-lg font-medium text-sm flex items-center justify-center gap-2 transition-colors border ${
                  isDark 
                    ? 'bg-neutral-900 border-neutral-700 hover:bg-neutral-800 text-white' 
                    : 'bg-neutral-100 border-neutral-300 hover:bg-neutral-200 text-neutral-900'
                }`}
              >
                <Download className="w-4 h-4" />
                <span>Extensão (.ZIP)</span>
              </button>

              <button
                onClick={() => onScrollTo('bookmarklet')}
                className={`w-full py-2.5 px-3 rounded-lg font-medium text-sm flex items-center justify-center gap-2 transition-colors border ${
                  isDark 
                    ? 'bg-neutral-900 border-neutral-800 hover:bg-neutral-700 text-neutral-300' 
                    : 'bg-white border-neutral-300 hover:bg-neutral-100 text-neutral-700'
                }`}
              >
                <Terminal className="w-4 h-4" />
                <span>Bookmarklet JS</span>
              </button>
            </div>
          </div>
        </div>

        {/* Bottom credits */}
        <div className={`pt-8 border-t flex flex-col sm:flex-row items-center justify-between gap-4 text-xs ${
          isDark ? 'border-neutral-800 text-neutral-500' : 'border-neutral-200 text-neutral-500'
        }`}>
          <div>
            © {new Date().getFullYear()} Nexus Extractor Pro. Construído para a comunidade web & open-source.
          </div>
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              Desenvolvido com <Heart className="w-3.5 h-3.5 text-neutral-500 fill-neutral-500" /> e TypeScript
            </span>
            <span>·</span>
            <span>Chrome Manifest V3</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
