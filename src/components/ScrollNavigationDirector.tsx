import React, { useState, useEffect } from 'react';
import { ArrowUp, Compass } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface ScrollNavigationDirectorProps {
  onStartOnboarding: () => void;
  onScrollTo: (id: string) => void;
}

export const ScrollNavigationDirector: React.FC<ScrollNavigationDirectorProps> = ({
  onStartOnboarding,
  onScrollTo,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [scrollProgress, setScrollProgress] = useState<number>(0);
  const [activeSection, setActiveSection] = useState<string>('hero');
  const [showBackToTop, setShowBackToTop] = useState<boolean>(false);

  const sections = [
    { id: 'hero', label: 'Início' },
    { id: 'extension', label: 'Instalar' },
    { id: 'how-it-works', label: 'Como funciona' },
    { id: 'features', label: 'Recursos' },
    { id: 'simulator', label: 'Laboratório' },
    { id: 'final-cta', label: 'Começar' },
  ];

  useEffect(() => {
    const handleScroll = () => {
      const winScroll = document.documentElement.scrollTop || document.body.scrollTop;
      const height = document.documentElement.scrollHeight - document.documentElement.clientHeight;
      const scrolled = height > 0 ? (winScroll / height) * 100 : 0;
      setScrollProgress(scrolled);
      setShowBackToTop(winScroll > 350);

      const scrollPosition = winScroll + 200;
      for (let i = sections.length - 1; i >= 0; i--) {
        const el = document.getElementById(sections[i].id);
        if (el) {
          const top = el.offsetTop;
          if (scrollPosition >= top) {
            setActiveSection(sections[i].id);
            break;
          }
        }
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <>
      {/* Barra de Progresso Superior Minimalista (Preto e Branco 2px) */}
      <div className="fixed top-0 left-0 right-0 h-[2px] z-50 pointer-events-none">
        <div 
          className={`h-full transition-all duration-150 ease-out ${
            isDark ? 'bg-white' : 'bg-black'
          }`}
          style={{ width: `${scrollProgress}%` }}
        />
      </div>

      {/* Menu Flutuante Lateral de Seções Compacto (Desktop) */}
      <aside 
        aria-label="Navegação rápida pelas etapas da página"
        className="fixed right-4 top-1/2 -translate-y-1/2 z-40 hidden 2xl:flex flex-col items-end gap-2 pointer-events-none select-none"
      >
        <div className={`p-2 rounded-xl border backdrop-blur-md shadow-lg flex flex-col gap-1 pointer-events-auto transition-all ${
          isDark 
            ? 'bg-neutral-950/90 border-neutral-800' 
            : 'bg-white/90 border-neutral-200'
        }`}>
          {sections.map((sec) => {
            const isActive = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                onClick={() => onScrollTo(sec.id)}
                className="group flex items-center justify-end gap-2 py-1 px-1.5 rounded transition-all text-right"
                title={`Ir para ${sec.label}`}
              >
                <span className={`text-[12px] font-mono tracking-tight opacity-0 group-hover:opacity-100 transition-opacity duration-150 ${
                  isActive 
                    ? isDark ? 'text-white opacity-100 font-bold' : 'text-black opacity-100 font-bold' 
                    : isDark ? 'text-neutral-400' : 'text-neutral-600'
                }`}>
                  {sec.label}
                </span>

                <div className={`h-1.5 rounded-full transition-all duration-200 ${
                  isActive 
                    ? isDark ? 'w-5 bg-white' : 'w-5 bg-black' 
                    : isDark 
                      ? 'w-1.5 bg-neutral-700 group-hover:bg-neutral-400' 
                      : 'w-1.5 bg-neutral-300 group-hover:bg-neutral-600'
                }`} />
              </button>
            );
          })}
        </div>
      </aside>

      {/* Botões Flutuantes de Ação Inferiores */}
      <div className="fixed bottom-6 right-6 z-40 flex items-center gap-2.5">
        <button
          onClick={onStartOnboarding}
          className={`px-3.5 py-2.5 rounded-xl text-xs font-mono font-medium flex items-center gap-2 border shadow-lg backdrop-blur-md transition-all active:scale-95 ${
            isDark
              ? 'bg-neutral-900 border-neutral-700 text-white hover:bg-neutral-800'
              : 'bg-white border-neutral-300 text-black hover:bg-neutral-100'
          }`}
          title="Começar agora"
        >
          <Compass className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Começar</span>
        </button>

        {showBackToTop && (
          <button
            onClick={() => onScrollTo('hero')}
            aria-label="Voltar ao início da página"
            className={`p-2.5 rounded-xl border shadow-lg backdrop-blur-md transition-all active:scale-95 ${
              isDark 
                ? 'bg-neutral-900 border-neutral-700 text-neutral-200 hover:text-white hover:bg-neutral-800' 
                : 'bg-white border-neutral-300 text-neutral-700 hover:text-black hover:bg-neutral-100'
            }`}
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </>
  );
};
