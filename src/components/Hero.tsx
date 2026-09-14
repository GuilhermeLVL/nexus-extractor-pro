import React, { useState, useEffect } from 'react';
import { 
  Download, Play, Compass, ArrowRight, ShieldCheck, Eye, 
  Layers, SlidersHorizontal, Terminal, Archive, Sparkles, Check, 
  ChevronRight, Laptop, Monitor 
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface HeroProps {
  onScrollToSimulator: () => void;
  onOpenExtensionModal: () => void;
  onScrollToHowItWorks: () => void;
  onStartOnboarding: () => void;
}

export const Hero: React.FC<HeroProps> = ({
  onScrollToSimulator,
  onOpenExtensionModal,
  onScrollToHowItWorks,
  onStartOnboarding,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [mounted, setMounted] = useState<boolean>(false);
  const [activeModuleTab, setActiveModuleTab] = useState<'feed' | 'dock' | 'export'>('feed');

  useEffect(() => {
    // Sequência de entrada orquestrada
    const timer = setTimeout(() => setMounted(true), 50);
    return () => clearTimeout(timer);
  }, []);

  return (
    <section 
      id="hero" 
      className={`relative pt-24 pb-20 overflow-hidden border-b transition-colors duration-200 ${
        isDark ? 'bg-neutral-950 text-neutral-50 border-neutral-850' : 'bg-white text-neutral-900 border-neutral-200'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="flex flex-col items-center text-center max-w-4xl mx-auto space-y-6 mb-16">
          {/* 1. Nome ou Categoria do Produto */}
          <div 
            className={`inline-flex items-center gap-2 px-3 py-1 rounded-md text-xs font-mono uppercase tracking-wider border border-neutral-300 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400 transition-all duration-700 ${
              mounted ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-2'
            }`}
          >
            <span>Nexus Extractor Pro · Ecossistema de Mídia Web</span>
            <span>·</span>
            <span>Manifest V3</span>
          </div>

          {/* 2. Frase Principal de Forte Impacto (Apresentação do Produto Completo) */}
          <h1 
            className={`font-display text-4xl sm:text-6xl lg:text-7xl font-bold tracking-tight leading-[1.08] max-w-4xl transition-all duration-700 delay-100 ${
              mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
            }`}
          >
            Um novo espaço para desconstruir, explorar e extrair a web.
          </h1>

          {/* 3. Frase Secundária Curta */}
          <p 
            className={`text-base sm:text-lg lg:text-xl leading-relaxed max-w-2xl font-sans font-light transition-all duration-700 delay-200 ${
              isDark ? 'text-neutral-400' : 'text-neutral-600'
            } ${mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'}`}
          >
            Reúna visualização em feed dinâmico, decodificação de Shadow DOM profundo e exportação em lote em um único ambiente integrado.
          </p>

          {/* 4. CTAs Principais */}
          <div 
            className={`flex flex-wrap items-center justify-center gap-3.5 pt-2 transition-all duration-700 delay-300 ${
              mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
            }`}
          >
            <button
              onClick={onScrollToSimulator}
              className={`px-6 py-3.5 rounded-xl font-medium text-sm border flex items-center gap-2.5 transition-all active:scale-95 shadow-md ${
                isDark
                  ? 'bg-white text-black border-white hover:bg-neutral-200'
                  : 'bg-neutral-900 text-white border-neutral-900 hover:bg-black'
              }`}
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Explorar o Aplicativo</span>
            </button>

            <button
              onClick={onScrollToHowItWorks}
              className={`px-6 py-3.5 rounded-xl font-medium text-sm border flex items-center gap-2.5 transition-all active:scale-95 ${
                isDark
                  ? 'bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border-neutral-700'
                  : 'bg-white hover:bg-neutral-100 text-neutral-800 border-neutral-300 shadow-sm'
              }`}
            >
              <Compass className="w-4 h-4" />
              <span>Ver Como Funciona</span>
            </button>

            <button
              onClick={onOpenExtensionModal}
              className={`px-5 py-3.5 rounded-xl font-medium text-sm border flex items-center gap-2 transition-all active:scale-95 ${
                isDark
                  ? 'bg-transparent hover:bg-neutral-900 text-neutral-400 hover:text-white border-neutral-800'
                  : 'bg-transparent hover:bg-neutral-50 text-neutral-600 hover:text-neutral-900 border-neutral-200'
              }`}
            >
              <Download className="w-4 h-4" />
              <span>Baixar Extensão (.ZIP)</span>
            </button>
          </div>
        </div>

        {/* 5. DEMONSTRAÇÃO AMPLA DO APLICATIVO COMO SISTEMA COMPLETO */}
        <div 
          className={`max-w-5xl mx-auto rounded-2xl border shadow-2xl overflow-hidden transition-all duration-1000 ease-out ${
            isDark ? 'bg-neutral-900 border-neutral-800' : 'bg-neutral-50 border-neutral-300'
          } ${
            mounted ? 'opacity-100 scale-100' : 'opacity-0 scale-[0.96]'
          }`}
        >
          {/* Topbar do Sistema Completo */}
          <div className={`px-5 py-3.5 border-b flex items-center justify-between text-xs font-mono select-none ${
            isDark ? 'bg-neutral-950 border-neutral-800 text-neutral-400' : 'bg-white border-neutral-200 text-neutral-600'
          }`}>
            <div className="flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-neutral-600 dark:bg-neutral-700" />
              <span className="w-2.5 h-2.5 rounded-full bg-neutral-600 dark:bg-neutral-700" />
              <span className="w-2.5 h-2.5 rounded-full bg-neutral-600 dark:bg-neutral-700" />
              <span className="ml-2 font-medium tracking-wide">NEXUS EXTRACTOR PRO WORKBENCH · V8.2</span>
            </div>

            {/* Alternador de Módulos da Demonstração */}
            <div className="flex items-center gap-1">
              <button
                onClick={() => setActiveModuleTab('feed')}
                className={`px-2.5 py-1 rounded text-[11px] font-mono transition-all ${
                  activeModuleTab === 'feed'
                    ? isDark ? 'bg-white text-black font-bold' : 'bg-black text-white font-bold'
                    : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                1. Feed Dinâmico
              </button>

              <button
                onClick={() => setActiveModuleTab('dock')}
                className={`px-2.5 py-1 rounded text-[11px] font-mono transition-all ${
                  activeModuleTab === 'dock'
                    ? isDark ? 'bg-white text-black font-bold' : 'bg-black text-white font-bold'
                    : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                2. Dock de Ferramentas
              </button>

              <button
                onClick={() => setActiveModuleTab('export')}
                className={`px-2.5 py-1 rounded text-[11px] font-mono transition-all ${
                  activeModuleTab === 'export'
                    ? isDark ? 'bg-white text-black font-bold' : 'bg-black text-white font-bold'
                    : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                3. Painel de Exportação
              </button>
            </div>
          </div>

          {/* Maquete Integrada em Camadas (Mostra todo o ecossistema) */}
          <div className="p-6 sm:p-8 space-y-6">
            {/* Barra de Status do Ecossistema */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
              <div className={`p-3 rounded-xl border ${
                isDark ? 'bg-neutral-950/60 border-neutral-800' : 'bg-white border-neutral-200'
              }`}>
                <div className="text-neutral-500 text-[10px] uppercase">Navegação</div>
                <div className="font-bold mt-0.5">6 Cenários Web</div>
              </div>

              <div className={`p-3 rounded-xl border ${
                isDark ? 'bg-neutral-950/60 border-neutral-800' : 'bg-white border-neutral-200'
              }`}>
                <div className="text-neutral-500 text-[10px] uppercase">Mapeamento</div>
                <div className="font-bold mt-0.5">Shadow DOM Ativo</div>
              </div>

              <div className={`p-3 rounded-xl border ${
                isDark ? 'bg-neutral-950/60 border-neutral-800' : 'bg-white border-neutral-200'
              }`}>
                <div className="text-neutral-500 text-[10px] uppercase">Perícia</div>
                <div className="font-bold mt-0.5">Lupa Óptica 20x</div>
              </div>

              <div className={`p-3 rounded-xl border ${
                isDark ? 'bg-neutral-950/60 border-neutral-800' : 'bg-white border-neutral-200'
              }`}>
                <div className="text-neutral-500 text-[10px] uppercase">Saída</div>
                <div className="font-bold mt-0.5">ZIP em RAM (0 pop-ups)</div>
              </div>
            </div>

            {/* Vista Central Integrada: O Navegador com o Dock Flutuante e a Galeria */}
            <div className={`relative rounded-xl border overflow-hidden p-6 ${
              isDark ? 'bg-neutral-950 border-neutral-850' : 'bg-white border-neutral-200'
            }`}>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                {/* Visualização de Conteúdo em Andamento (7 colunas) */}
                <div className="md:col-span-7 space-y-4">
                  <div className="flex items-center justify-between text-xs font-mono text-neutral-500">
                    <span>ÁREA DE TRABALHO PRINCIPAL</span>
                    <span className="px-2 py-0.5 rounded border border-neutral-300 dark:border-neutral-700">
                      EM OPERAÇÃO
                    </span>
                  </div>

                  {/* Card Central com Preview Limpo */}
                  <div className={`p-4 rounded-xl border ${
                    isDark ? 'bg-neutral-900 border-neutral-800' : 'bg-neutral-50 border-neutral-200'
                  }`}>
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-8 h-8 rounded-full bg-neutral-300 dark:bg-neutral-700" />
                      <div>
                        <div className="text-xs font-bold font-mono">Portal de Investigação Forense</div>
                        <div className="text-[10px] text-neutral-500 font-mono">chronos-dispatch.org/satellite-804</div>
                      </div>
                    </div>

                    <div className="relative rounded-lg h-36 bg-neutral-950 overflow-hidden border border-neutral-800 flex items-center justify-center">
                      <div className="absolute inset-0 bg-grid-pattern-dark opacity-40" />
                      <div className="relative z-10 text-center space-y-1">
                        <div className="text-xs font-mono text-white font-bold">Mídia Matriz 4K Decodificada</div>
                        <div className="text-[10px] font-mono text-neutral-400">Dimensões: 3840x2160px · Sem compressão</div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Dock de Ferramentas Integrado Lateral (5 colunas) */}
                <div className={`md:col-span-5 p-5 rounded-xl border space-y-4 ${
                  isDark ? 'bg-neutral-900/40 border-neutral-800' : 'bg-neutral-50 border-neutral-200'
                }`}>
                  <div className="text-xs font-mono uppercase tracking-wider text-neutral-500 font-semibold flex items-center justify-between">
                    <span>Dock Flutuante</span>
                    <span className="text-[10px] px-1.5 py-0.2 rounded border border-neutral-700">ATIVO (D)</span>
                  </div>

                  <div className="space-y-2 font-mono text-xs">
                    <div className={`p-2 rounded-lg border flex items-center justify-between ${
                      isDark ? 'bg-neutral-950 border-neutral-800' : 'bg-white border-neutral-300'
                    }`}>
                      <span>Lupa Forense (20x)</span>
                      <Eye className="w-3.5 h-3.5 text-neutral-400" />
                    </div>

                    <div className={`p-2 rounded-lg border flex items-center justify-between ${
                      isDark ? 'bg-neutral-950 border-neutral-800' : 'bg-white border-neutral-300'
                    }`}>
                      <span>Deep Miner Automático</span>
                      <span className="w-2 h-2 rounded-full bg-neutral-400" />
                    </div>

                    <div className={`p-2 rounded-lg border flex items-center justify-between ${
                      isDark ? 'bg-neutral-950 border-neutral-800' : 'bg-white border-neutral-300'
                    }`}>
                      <span>Citações ABNT / APA</span>
                      <Check className="w-3.5 h-3.5 text-neutral-400" />
                    </div>

                    <div className={`p-2 rounded-lg border flex items-center justify-between ${
                      isDark ? 'bg-neutral-950 border-neutral-800' : 'bg-white border-neutral-300'
                    }`}>
                      <span>Compactação ZIP</span>
                      <Archive className="w-3.5 h-3.5 text-neutral-400" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
