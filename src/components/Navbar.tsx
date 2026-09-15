import React, { useState } from 'react';
import { Download, Compass, Sun, Moon, Menu, X } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { NexusLogo } from './NexusLogo';

interface NavbarProps {
  onScrollTo: (id: string) => void;
  onOpenExtensionModal: () => void;
  onStartOnboarding: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ 
  onScrollTo, 
  onOpenExtensionModal,
  onStartOnboarding 
}) => {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  const navLinks = [
    { label: 'Em ação', id: 'showcase' },
    { label: 'Como funciona', id: 'how-it-works' },
    { label: 'Recursos', id: 'features' },
    { label: 'Laboratório', id: 'simulator' },
    { label: 'FAQ', id: 'faq' },
    { label: 'Extensão', id: 'extension' },
  ];

  const handleNavClick = (id: string) => {
    onScrollTo(id);
    setMobileMenuOpen(false);
  };

  return (
    <header className={`sticky top-0 z-30 backdrop-blur-md border-b transition-colors duration-200 ${
      isDark 
        ? 'bg-neutral-950/85 border-neutral-850 text-neutral-50' 
        : 'bg-white/85 border-neutral-200 text-neutral-900'
    }`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Marca Tipográfica Minimalista */}
        <div 
          onClick={() => onScrollTo('hero')}
          className="flex items-center gap-2.5 cursor-pointer select-none group"
        >
          <div className={`w-7 h-7 flex items-center justify-center rounded-lg border transition-all ${
            isDark ? 'bg-neutral-900 border-neutral-700 text-white' : 'bg-neutral-100 border-neutral-300 text-black'
          }`}>
            <NexusLogo size={16} />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="font-display font-bold text-sm tracking-tight">
              NEXUS
            </span>
            <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded border ${
              isDark 
                ? 'bg-neutral-900 text-neutral-400 border-neutral-800' 
                : 'bg-neutral-100 text-neutral-600 border-neutral-300'
            }`}>
              v8.2
            </span>
          </div>
        </div>

        {/* Links de Navegação Desktop Curtos */}
        <nav className="hidden md:flex items-center gap-6 text-xs font-mono font-medium">
          {navLinks.map((link) => (
            <button 
              key={link.id}
              onClick={() => handleNavClick(link.id)}
              className={`transition-colors py-1 ${
                isDark ? 'text-neutral-400 hover:text-white' : 'text-neutral-600 hover:text-black'
              }`}
            >
              {link.label}
            </button>
          ))}
        </nav>

        {/* Ações e Controles */}
        <div className="flex items-center gap-2">
          {/* Botão de Ativação / Tour */}
          <button
            onClick={onStartOnboarding}
            className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-medium border transition-all ${
              isDark
                ? 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:text-white hover:bg-neutral-800'
                : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:text-black hover:bg-neutral-100'
            }`}
            title="Começar agora"
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Começar</span>
          </button>

          {/* Alternador de Tema */}
          <button
            onClick={toggleTheme}
            aria-label={isDark ? 'Alternar para modo claro' : 'Alternar para modo escuro'}
            className={`p-2 rounded-lg border transition-all ${
              isDark
                ? 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white hover:bg-neutral-800'
                : 'bg-neutral-50 border-neutral-200 text-neutral-600 hover:text-black hover:bg-neutral-100'
            }`}
          >
            {isDark ? (
              <Sun className="w-3.5 h-3.5" />
            ) : (
              <Moon className="w-3.5 h-3.5" />
            )}
          </button>

          {/* Botão de Download Extensão */}
          <button
            onClick={onOpenExtensionModal}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-medium border transition-all ${
              isDark
                ? 'bg-white text-black border-white hover:bg-neutral-200'
                : 'bg-neutral-900 text-white border-neutral-900 hover:bg-black'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            <span>Baixar (.ZIP)</span>
          </button>

          {/* Menu Hambúrguer Mobile */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Abrir menu de navegação"
            className={`md:hidden p-2 rounded-lg border ${
              isDark ? 'bg-neutral-900 border-neutral-800 text-neutral-400' : 'bg-neutral-50 border-neutral-200 text-neutral-600'
            }`}
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Menu Mobile Retrátil */}
      {mobileMenuOpen && (
        <div className={`md:hidden px-4 pt-3 pb-6 border-b space-y-2 font-mono text-xs ${
          isDark ? 'bg-neutral-950 border-neutral-850' : 'bg-white border-neutral-200'
        }`}>
          {navLinks.map((link) => (
            <button
              key={link.id}
              onClick={() => handleNavClick(link.id)}
              className={`w-full py-2 px-3 text-left rounded-md transition-colors ${
                isDark ? 'hover:bg-neutral-900 text-neutral-300' : 'hover:bg-neutral-100 text-neutral-800'
              }`}
            >
              {link.label}
            </button>
          ))}
          <div className="pt-2 border-t border-neutral-200 dark:border-neutral-850">
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                onStartOnboarding();
              }}
              className="w-full py-2 rounded-lg border text-center text-xs font-mono"
            >
              Começar Agora
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
