import React from 'react';
import { Terminal, ArrowRight } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface BookmarkletSectionProps {
  id?: string;
}

/**
 * Nota informativa: o modo bookmarklet/console nao e suportado.
 * A secao e mantida (com o mesmo id) para que links existentes para #bookmarklet
 * continuem levando a uma explicacao em vez de a um script desatualizado.
 */
export const BookmarkletSection: React.FC<BookmarkletSectionProps> = ({ id = 'bookmarklet' }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <section id={id} className={`py-16 border-b transition-colors duration-300 ${
      isDark ? 'bg-neutral-950 border-neutral-800' : 'bg-white border-neutral-200'
    }`}>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className={`p-8 rounded-2xl border ${
          isDark ? 'bg-neutral-900 border-neutral-800' : 'bg-neutral-50 border-neutral-200'
        }`}>
          <div className="flex items-center gap-3 mb-4">
            <Terminal className={`w-5 h-5 ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`} />
            <h2 className={`text-xl font-bold ${isDark ? 'text-neutral-100' : 'text-neutral-900'}`}>
              Bookmarklet e Console: não suportados
            </h2>
          </div>
          <p className={`text-sm leading-relaxed mb-6 ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
            O Nexus Extractor Pro depende de APIs exclusivas de extensões (downloads, offscreen, side panel,
            webRequest e captura de aba), que não ficam disponíveis para scripts injetados por bookmarklet ou
            colados no Console. Para usar a ferramenta em outros sites, instale a extensão.
          </p>
          <a
            href="#extension"
            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-lg font-medium text-sm transition-colors ${
              isDark ? 'bg-white text-neutral-950 hover:bg-neutral-200' : 'bg-neutral-950 text-white hover:bg-neutral-800'
            }`}
          >
            Ir para a instalação da extensão
            <ArrowRight className="w-4 h-4" />
          </a>
        </div>
      </div>
    </section>
  );
};
