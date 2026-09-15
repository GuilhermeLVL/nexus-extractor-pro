import React from 'react';
import { ShieldCheck, Terminal, Download } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { NexusLogo } from './NexusLogo';

interface FooterProps {
  onScrollTo: (id: string) => void;
  onOpenExtensionModal: () => void;
}

export const Footer: React.FC<FooterProps> = ({ onScrollTo, onOpenExtensionModal }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <footer className={`border-t transition-colors duration-200 py-16 ${
      isDark ? 'bg-neutral-950 border-neutral-850 text-neutral-400' : 'bg-white border-neutral-200 text-neutral-600'
    }`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-12 mb-12">
          {/* Coluna 1: Identidade e Princípios */}
          <div className="md:col-span-2 space-y-4">
            <div className="flex items-center gap-3">
              <div className={`w-7 h-7 rounded-lg flex items-center justify-center border ${
                isDark ? 'bg-neutral-900 border-neutral-700 text-white' : 'bg-neutral-100 border-neutral-300 text-black'
              }`}>
                <NexusLogo size={16} />
              </div>
              <span className={`font-bold font-display tracking-tight text-base ${
                isDark ? 'text-white' : 'text-neutral-900'
              }`}>
                NEXUS EXTRACTOR PRO
              </span>
              <span className={`px-1.5 py-0.2 rounded text-[10px] font-mono border ${
                isDark ? 'bg-neutral-900 border-neutral-800 text-neutral-400' : 'bg-neutral-100 border-neutral-300 text-neutral-600'
              }`}>
                v8.2 SOTA
              </span>
            </div>

            <p className="max-w-md leading-relaxed text-xs sm:text-sm">
              Plataforma de alta precisão para desconstrução e perícia de mídias na web. Desenvolvida para superar restrições de Shadow DOM, virtualização de lista e compressão destrutiva com processamento estritamente local.
            </p>

            <div className="flex items-center gap-2 text-xs font-mono">
              <ShieldCheck className="w-4 h-4 text-neutral-500" />
              <span>Privacidade Absoluta · Zero Telemetria ou Envio em Nuvem.</span>
            </div>
          </div>

          {/* Coluna 2: Navegação Rápida */}
          <div>
            <h4 className={`font-mono text-xs uppercase tracking-wider font-semibold mb-4 ${
              isDark ? 'text-neutral-200' : 'text-neutral-900'
            }`}>
              Navegação
            </h4>
            <ul className="space-y-2.5 text-xs font-mono">
              <li>
                <button 
                  onClick={() => onScrollTo('what-is')} 
                  className={`transition-colors ${isDark ? 'hover:text-white' : 'hover:text-black'}`}
                >
                  O que é
                </button>
              </li>
              <li>
                <button 
                  onClick={() => onScrollTo('how-it-works')} 
                  className={`transition-colors ${isDark ? 'hover:text-white' : 'hover:text-black'}`}
                >
                  Como funciona
                </button>
              </li>
              <li>
                <button 
                  onClick={() => onScrollTo('simulator')} 
                  className={`transition-colors ${isDark ? 'hover:text-white' : 'hover:text-black'}`}
                >
                  Laboratório Interativo
                </button>
              </li>
              <li>
                <button 
                  onClick={() => onScrollTo('features')} 
                  className={`transition-colors ${isDark ? 'hover:text-white' : 'hover:text-black'}`}
                >
                  Catálogo de Recursos
                </button>
              </li>
              <li>
                <button 
                  onClick={() => onScrollTo('practical-examples')} 
                  className={`transition-colors ${isDark ? 'hover:text-white' : 'hover:text-black'}`}
                >
                  Exemplos Práticos
                </button>
              </li>
              <li>
                <button 
                  onClick={() => onScrollTo('faq')} 
                  className={`transition-colors ${isDark ? 'hover:text-white' : 'hover:text-black'}`}
                >
                  FAQ & Ajuda
                </button>
              </li>
            </ul>
          </div>

          {/* Coluna 3: Downloads & Acesso */}
          <div>
            <h4 className={`font-mono text-xs uppercase tracking-wider font-semibold mb-4 ${
              isDark ? 'text-neutral-200' : 'text-neutral-900'
            }`}>
              Instalação
            </h4>
            <div className="space-y-2.5 font-mono text-xs">
              <button
                onClick={onOpenExtensionModal}
                className={`w-full py-2 px-3 rounded-lg border flex items-center justify-center gap-2 transition-colors ${
                  isDark 
                    ? 'bg-neutral-900 border-neutral-800 hover:bg-neutral-800 text-white' 
                    : 'bg-neutral-100 border-neutral-300 hover:bg-neutral-200 text-neutral-900'
                }`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Extensão (.ZIP)</span>
              </button>

              <button
                onClick={() => onScrollTo('bookmarklet')}
                className={`w-full py-2 px-3 rounded-lg border flex items-center justify-center gap-2 transition-colors ${
                  isDark 
                    ? 'bg-neutral-950 border-neutral-850 hover:bg-neutral-900 text-neutral-300' 
                    : 'bg-white border-neutral-200 hover:bg-neutral-50 text-neutral-700'
                }`}
              >
                <Terminal className="w-3.5 h-3.5" />
                <span>Bookmarklet (não suportado)</span>
              </button>
            </div>
          </div>
        </div>

        {/* Linha Final de Créditos e Metadados */}
        <div className={`pt-8 border-t flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-mono ${
          isDark ? 'border-neutral-850 text-neutral-500' : 'border-neutral-200 text-neutral-500'
        }`}>
          <div>
            Nexus Extractor Pro · Licença de Código Aberto para Pesquisa e Desenvolvimento.
          </div>
          <div className="flex items-center gap-4">
            <span>TypeScript & React 19</span>
            <span>·</span>
            <span>Chrome Manifest V3</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
