import React from 'react';
import { Download, Play, Sparkles, CheckCircle2, ShieldCheck, Zap, Layers, RefreshCw, Box, Compass } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface HeroProps {
  onScrollToSimulator: () => void;
  onOpenExtensionModal: () => void;
  onScrollToBookmarklet: () => void;
}

export const Hero: React.FC<HeroProps> = ({
  onScrollToSimulator,
  onOpenExtensionModal,
  onScrollToBookmarklet,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <section id="hero" className={`relative pt-24 pb-24 overflow-hidden transition-colors duration-300 border-b ${
      isDark 
        ? 'bg-neutral-950 text-neutral-50 border-neutral-800' 
        : 'bg-white text-neutral-900 border-neutral-200'
    }`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col items-center text-center max-w-4xl mx-auto mb-20 space-y-8">
          {/* Editorial Architectural Copy */}
          <div className="space-y-8 text-center flex flex-col items-center">
            {/* Minimalist Sub-header */}
            <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-mono font-medium border ${
              isDark 
                ? 'bg-neutral-900 text-neutral-300 border-neutral-800' 
                : 'bg-neutral-50 text-neutral-600 border-neutral-200'
            }`}>
              <Sparkles className="w-3.5 h-3.5" />
              <span>NEXUS ENGINE v6.5 · MANIFEST V3</span>
            </div>

            {/* Headline */}
            <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl font-bold tracking-tight leading-[1.05]">
              Extração Óptica de Mídia{' '}
              <span className={`italic font-serif font-normal block mt-2 ${isDark ? 'text-neutral-400' : 'text-neutral-500'}`}>
                sem atrito.
              </span>
            </h1>

            {/* Body */}
            <p className={`text-lg sm:text-xl leading-relaxed max-w-2xl font-sans font-light ${
              isDark ? 'text-neutral-400' : 'text-neutral-600'
            }`}>
              Um extrator de última geração e extensão de navegador projetado com precisão. Localize mídias em camadas ocultas, feeds dinâmicos com scroll virtual, tags de vídeo protegidas e miniaturas de carrossel.
            </p>

            {/* CTA Action Buttons */}
            <div className="flex flex-wrap items-center justify-center gap-4 pt-4">
              <button
                onClick={onScrollToSimulator}
                className={`px-6 py-3.5 rounded-xl font-medium text-sm flex items-center gap-2 transition-all active:scale-95 ${
                  isDark
                    ? 'bg-white text-neutral-950 hover:bg-neutral-200'
                    : 'bg-neutral-950 text-white hover:bg-neutral-800'
                }`}
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Testar Simulador</span>
              </button>

              <button
                onClick={onOpenExtensionModal}
                className={`px-6 py-3.5 rounded-xl font-medium text-sm border flex items-center gap-2 transition-all active:scale-95 ${
                  isDark
                    ? 'bg-transparent hover:bg-neutral-900 text-neutral-300 border-neutral-800'
                    : 'bg-transparent hover:bg-neutral-50 text-neutral-700 border-neutral-200'
                }`}
              >
                <Download className="w-4 h-4" />
                <span>Baixar Extensão (.ZIP)</span>
              </button>
            </div>
          </div>
        </div>

        {/* High-Craft Minimalist Grid */}
        <div className={`grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6 p-8 rounded-2xl border transition-colors ${
          isDark 
            ? 'bg-neutral-900 border-neutral-800' 
            : 'bg-neutral-50 border-neutral-200'
        }`}>
          <div className="space-y-3">
            <Layers className={`w-5 h-5 ${isDark ? 'text-neutral-400' : 'text-neutral-500'}`} />
            <div>
              <div className="font-display text-lg font-bold">Modo Coringa</div>
              <p className={`text-sm mt-1 leading-relaxed ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
                Grade dinâmica ou scroll estilo feed com snap progressivo.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <CheckCircle2 className={`w-5 h-5 ${isDark ? 'text-neutral-400' : 'text-neutral-500'}`} />
            <div>
              <div className="font-display text-lg font-bold">Deep Miner</div>
              <p className={`text-sm mt-1 leading-relaxed ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
                Expansão cirúrgica de mídias sem quebrar links do site anfitrião.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <RefreshCw className={`w-5 h-5 ${isDark ? 'text-neutral-400' : 'text-neutral-500'}`} />
            <div>
              <div className="font-display text-lg font-bold">Rastreamento</div>
              <p className={`text-sm mt-1 leading-relaxed ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
                Salto visual com coordenadas precisas de tela para origem.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <ShieldCheck className={`w-5 h-5 ${isDark ? 'text-neutral-400' : 'text-neutral-500'}`} />
            <div>
              <div className="font-display text-lg font-bold">Zero Poluição</div>
              <p className={`text-sm mt-1 leading-relaxed ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
                Isolamento estrito CSS contra conflitos com a página alvo.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
