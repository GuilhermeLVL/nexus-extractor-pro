import React from 'react';
import { Layers, Download, Sparkles, Terminal, PlayCircle, Sun, Moon } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface NavbarProps {
  onScrollTo: (id: string) => void;
  onOpenExtensionModal: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onScrollTo, onOpenExtensionModal }) => {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <header className={`sticky top-0 z-50 backdrop-blur-md border-b transition-colors duration-300 ${
      isDark 
        ? 'bg-neutral-950/80 border-neutral-800 text-neutral-50' 
        : 'bg-white/80 border-neutral-200 text-neutral-900'
    }`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Brand with Minimalist Precision */}
        <div 
          onClick={() => onScrollTo('hero')}
          className="flex items-center gap-3 cursor-pointer group select-none"
        >
          <div className={`w-8 h-8 flex items-center justify-center rounded-lg border transition-transform duration-300 group-hover:scale-105 ${
            isDark ? 'bg-neutral-900 border-neutral-700' : 'bg-neutral-100 border-neutral-300'
          }`}>
            <Layers className={`w-4 h-4 ${isDark ? 'text-neutral-100' : 'text-neutral-900'}`} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display font-bold text-sm tracking-tight">
                NEXUS
              </span>
              <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                isDark 
                  ? 'bg-neutral-900 text-neutral-300 border-neutral-700' 
                  : 'bg-neutral-100 text-neutral-600 border-neutral-300'
              }`}>
                V6.5
              </span>
            </div>
          </div>
        </div>

        {/* Desktop Navigation Links */}
        <nav className={`hidden md:flex items-center gap-6 text-xs font-medium tracking-wide ${
          isDark ? 'text-neutral-400' : 'text-neutral-500'
        }`}>
          <button 
            onClick={() => onScrollTo('simulator')}
            className={`transition-colors ${isDark ? 'hover:text-neutral-50' : 'hover:text-neutral-900'}`}
          >
            Simulador
          </button>
          <button 
            onClick={() => onScrollTo('features')}
            className={`transition-colors ${isDark ? 'hover:text-neutral-50' : 'hover:text-neutral-900'}`}
          >
            Arquitetura
          </button>
          <button 
            onClick={() => onScrollTo('extension')}
            className={`transition-colors ${isDark ? 'hover:text-neutral-50' : 'hover:text-neutral-900'}`}
          >
            Extensão
          </button>
          <button 
            onClick={() => onScrollTo('brainstorm')}
            className={`transition-colors ${isDark ? 'hover:text-neutral-50' : 'hover:text-neutral-900'}`}
          >
            Roadmap
          </button>
        </nav>

        {/* Controls: Theme Switcher & Actions */}
        <div className="flex items-center gap-3">
          {/* Theme Switcher Button */}
          <button
            onClick={toggleTheme}
            className={`p-1.5 rounded-lg border transition-all duration-200 flex items-center justify-center ${
              isDark
                ? 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white hover:bg-neutral-800'
                : 'bg-neutral-50 border-neutral-200 text-neutral-500 hover:text-black hover:bg-neutral-100'
            }`}
            title={isDark ? 'Modo Claro' : 'Modo Escuro'}
          >
            {isDark ? (
              <Sun className="w-4 h-4" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>

          <button
            onClick={onOpenExtensionModal}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
              isDark
                ? 'bg-neutral-50 text-neutral-950 hover:bg-neutral-200'
                : 'bg-neutral-900 text-white hover:bg-neutral-800'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            <span>Baixar .ZIP</span>
          </button>
        </div>
      </div>
    </header>
  );
};
