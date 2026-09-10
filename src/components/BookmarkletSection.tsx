import React, { useState } from 'react';
import { BOOKMARKLET_CODE, EXTENSION_CONTENT_JS } from '../data/extensionCode';
import { Terminal, Copy, Check, Bookmark, ExternalLink, ShieldCheck, Sparkles } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface BookmarkletSectionProps {
  id?: string;
}

export const BookmarkletSection: React.FC<BookmarkletSectionProps> = ({ id = 'bookmarklet' }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [copiedBookmarklet, setCopiedBookmarklet] = useState<boolean>(false);

  const handleCopyConsoleCode = () => {
    navigator.clipboard.writeText(EXTENSION_CONTENT_JS);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleCopyBookmarklet = () => {
    navigator.clipboard.writeText(BOOKMARKLET_CODE);
    setCopiedBookmarklet(true);
    setTimeout(() => setCopiedBookmarklet(false), 2000);
  };

  return (
    <section id={id} className={`py-24 border-b transition-colors duration-300 ${
      isDark ? 'bg-neutral-950 border-neutral-800' : 'bg-white border-neutral-200'
    }`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-mono font-medium mb-6 ${
            isDark ? 'bg-neutral-900 border-neutral-800 text-neutral-300' : 'bg-neutral-50 border-neutral-200 text-neutral-600'
          }`}>
            <Terminal className="w-3.5 h-3.5" />
            <span>Execução Direta Rápida</span>
          </div>
          <h2 className={`font-display text-4xl sm:text-5xl font-bold tracking-tight mb-6 ${
            isDark ? 'text-neutral-50' : 'text-neutral-900'
          }`}>
            Bookmarklet & Console
          </h2>
          <p className={`text-lg leading-relaxed ${
            isDark ? 'text-neutral-400' : 'text-neutral-600'
          }`}>
            Se você não quer instalar a extensão, arraste o Bookmarklet para seus favoritos ou copie o script para o Console (F12).
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
          {/* Bookmarklet Card */}
          <div className={`p-8 rounded-2xl border flex flex-col justify-between transition-colors ${
            isDark ? 'bg-neutral-900 border-neutral-800' : 'bg-neutral-50 border-neutral-200'
          }`}>
            <div>
              <div className="flex items-center gap-4 mb-6">
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center border ${
                  isDark ? 'bg-neutral-950 border-neutral-800 text-neutral-300' : 'bg-white border-neutral-200 text-neutral-700'
                }`}>
                  <Bookmark className="w-5 h-5" />
                </div>
                <div>
                  <h3 className={`text-xl font-bold mb-1 ${isDark ? 'text-neutral-100' : 'text-neutral-900'}`}>
                    Bookmarklet
                  </h3>
                  <p className={`text-xs ${isDark ? 'text-neutral-400' : 'text-neutral-500'}`}>
                    Arraste para os favoritos
                  </p>
                </div>
              </div>

              <p className={`text-sm leading-relaxed mb-8 ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
                Arraste o botão abaixo para a sua barra de favoritos. Clique nele em qualquer site para iniciar o Nexus.
              </p>

              {/* Draggable Button */}
              <div className={`p-6 rounded-xl border border-dashed mb-8 text-center ${
                isDark ? 'bg-neutral-950 border-neutral-700' : 'bg-white border-neutral-300'
              }`}>
                <p className={`text-xs mb-4 ${isDark ? 'text-neutral-400' : 'text-neutral-500'}`}>
                  👇 Arraste para a barra de favoritos:
                </p>
                <a
                  href={BOOKMARKLET_CODE}
                  onClick={(e) => {
                    e.preventDefault();
                    alert('Arraste este botão para a Barra de Favoritos (Ctrl+Shift+B)!');
                  }}
                  className={`inline-flex items-center gap-2 px-6 py-3 rounded-lg font-bold text-sm cursor-grab active:cursor-grabbing transition-transform hover:-translate-y-0.5 select-none ${
                    isDark 
                      ? 'bg-white text-neutral-950 hover:bg-neutral-200' 
                      : 'bg-neutral-950 text-white hover:bg-neutral-800'
                  }`}
                >
                  <Sparkles className={`w-4 h-4 ${isDark ? 'text-neutral-900' : 'text-white'}`} />
                  Injetar Nexus Pro
                </a>
              </div>
            </div>

            <div className={`flex items-center justify-between pt-5 border-t text-xs ${isDark ? 'border-neutral-800' : 'border-neutral-200'}`}>
              <span className={isDark ? 'text-neutral-500' : 'text-neutral-500'}>Ou copie a URL:</span>
              <button
                onClick={handleCopyBookmarklet}
                className={`px-4 py-2 rounded-md font-medium flex items-center gap-1.5 transition-colors ${
                  isDark 
                    ? 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200' 
                    : 'bg-neutral-200 hover:bg-neutral-300 text-neutral-800'
                }`}
              >
                {copiedBookmarklet ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>Copiar URL</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Console Code Card */}
          <div className={`p-8 rounded-2xl border flex flex-col justify-between transition-colors ${
            isDark ? 'bg-neutral-900 border-neutral-800' : 'bg-neutral-50 border-neutral-200'
          }`}>
            <div>
              <div className="flex items-center gap-4 mb-6">
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center border ${
                  isDark ? 'bg-neutral-950 border-neutral-800 text-neutral-300' : 'bg-white border-neutral-200 text-neutral-700'
                }`}>
                  <Terminal className="w-5 h-5" />
                </div>
                <div>
                  <h3 className={`text-xl font-bold mb-1 ${isDark ? 'text-neutral-100' : 'text-neutral-900'}`}>
                    Console Code
                  </h3>
                  <p className={`text-xs ${isDark ? 'text-neutral-400' : 'text-neutral-500'}`}>
                    Cole no DevTools (F12)
                  </p>
                </div>
              </div>

              <p className={`text-sm leading-relaxed mb-6 ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
                O script completo e minificado para injeção direta no console.
              </p>

              {/* Code preview snippet */}
              <div className={`p-5 rounded-xl font-mono text-xs max-h-[148px] overflow-y-auto mb-8 border ${
                isDark ? 'bg-neutral-950 border-neutral-800 text-neutral-300' : 'bg-white border-neutral-200 text-neutral-600'
              }`}>
                <div className={isDark ? 'text-neutral-500' : 'text-neutral-400'}>// Nexus Extractor Pro v6.5</div>
                <div className={isDark ? 'text-neutral-200' : 'text-neutral-800'}>window.__NEXUS_EXTRACTOR_INITIALIZED__ = true;</div>
                <div className={isDark ? 'text-neutral-400' : 'text-neutral-500'}>const state = &#123; urls: new Set(), media: [] &#125;;</div>
                <div className={isDark ? 'text-neutral-400' : 'text-neutral-500'}>// ... Features ...</div>
                <div className={isDark ? 'text-neutral-200' : 'text-neutral-800'}>scanMedia();</div>
              </div>
            </div>

            <div className={`flex items-center justify-between pt-5 border-t text-xs ${isDark ? 'border-neutral-800' : 'border-neutral-200'}`}>
              <span className={isDark ? 'text-neutral-500' : 'text-neutral-500'}>Script blindado</span>
              <button
                onClick={handleCopyConsoleCode}
                className={`px-5 py-2.5 rounded-lg font-bold flex items-center gap-2 transition-transform hover:-translate-y-0.5 active:scale-95 ${
                  isDark 
                    ? 'bg-white text-neutral-950 hover:bg-neutral-200' 
                    : 'bg-neutral-950 text-white hover:bg-neutral-800'
                }`}
              >
                {copiedCode ? (
                  <>
                    <Check className="w-4 h-4 font-bold" />
                    <span>Copiado!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>Copiar Script</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
