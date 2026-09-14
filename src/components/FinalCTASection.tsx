import React from 'react';
import { ArrowRight, Download, Play, Terminal } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface FinalCTASectionProps {
  id?: string;
  onScrollToSimulator: () => void;
  onOpenExtensionModal: () => void;
}

export const FinalCTASection: React.FC<FinalCTASectionProps> = ({
  id = 'final-cta',
  onScrollToSimulator,
  onOpenExtensionModal,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <section 
      id={id} 
      className={`py-28 border-b transition-colors duration-200 ${
        isDark ? 'bg-neutral-950 border-neutral-800 text-neutral-100' : 'bg-white border-neutral-200 text-neutral-900'
      }`}
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className={`p-10 sm:p-16 rounded-2xl border text-center relative overflow-hidden transition-all ${
          isDark 
            ? 'bg-neutral-900/60 border-neutral-800' 
            : 'bg-neutral-50 border-neutral-300'
        }`}>
          {/* Tag de contexto */}
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md text-xs font-mono uppercase tracking-wider mb-6 border border-neutral-300 dark:border-neutral-700 bg-white/40 dark:bg-black/40 text-neutral-600 dark:text-neutral-300">
            <span>Comece em Segundos</span>
          </div>

          <h2 className="text-3xl sm:text-5xl font-bold font-display tracking-tight mb-6 max-w-2xl mx-auto leading-tight">
            Pronto para desconstruir qualquer página web?
          </h2>

          <p className={`text-base sm:text-lg leading-relaxed max-w-xl mx-auto mb-10 ${
            isDark ? 'text-neutral-400' : 'text-neutral-600'
          }`}>
            Experimente a extração forense diretamente no laboratório interativo ou instale o pacote Manifest V3 no seu navegador sem cadastro e com processamento 100% local.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-4">
            <button
              onClick={onScrollToSimulator}
              className={`px-6 py-3.5 rounded-xl font-medium text-sm border flex items-center gap-2.5 transition-all active:scale-95 ${
                isDark
                  ? 'bg-white text-black border-white hover:bg-neutral-200'
                  : 'bg-neutral-900 text-white border-neutral-900 hover:bg-black'
              }`}
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Abrir Laboratório Interativo</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              onClick={onOpenExtensionModal}
              className={`px-6 py-3.5 rounded-xl font-medium text-sm border flex items-center gap-2.5 transition-all active:scale-95 ${
                isDark
                  ? 'bg-neutral-950 hover:bg-neutral-800 text-neutral-300 border-neutral-800'
                  : 'bg-white hover:bg-neutral-100 text-neutral-800 border-neutral-300'
              }`}
            >
              <Download className="w-4 h-4" />
              <span>Baixar Extensão (.ZIP)</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
