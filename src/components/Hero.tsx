import React, { useState, useEffect } from 'react';
import {
  Download, Compass, Eye,
  Archive, Check, ChevronsDown,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface HeroProps {
  onOpenExtensionModal: () => void;
  onScrollToHowItWorks: () => void;
}

export const Hero: React.FC<HeroProps> = ({
  onOpenExtensionModal,
  onScrollToHowItWorks,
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
        isDark ? 'bg-neutral-950 text-neutral-50 border-neutral-800' : 'bg-white text-neutral-900 border-neutral-200'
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
            <span>Nexus Extractor Pro</span>
            <span>·</span>
            <span>Extensão para Chrome, Edge e Brave</span>
          </div>

          {/* 2. Frase Principal: diz o que o app faz */}
          <h1
            className={`font-display text-4xl sm:text-6xl lg:text-7xl font-bold tracking-tight leading-[1.08] max-w-4xl transition-all duration-700 delay-100 ${
              mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
            }`}
          >
            Encontre, baixe e descubra a origem de imagens e vídeos de qualquer página.
          </h1>

          {/* 3. Frase Secundária Curta */}
          <p
            className={`text-base sm:text-lg lg:text-xl leading-relaxed max-w-2xl font-sans font-light transition-all duration-700 delay-200 ${
              isDark ? 'text-neutral-400' : 'text-neutral-600'
            } ${mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'}`}
          >
            Um painel sobre a página com as mídias já visíveis, uma busca reversa que abre nos próprios buscadores e um download em lote — tudo processado no seu computador.
          </p>

          {/* 4. CTAs Principais: um botão principal (Instalar) e um secundário (Ver como funciona) */}
          <div
            className={`flex flex-wrap items-center justify-center gap-3.5 pt-2 transition-all duration-700 delay-300 ${
              mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
            }`}
          >
            <button
              onClick={onOpenExtensionModal}
              className={`px-6 py-3.5 rounded-xl font-medium text-sm border flex items-center gap-2.5 transition-all active:scale-95 shadow-md ${
                isDark
                  ? 'bg-white text-black border-white hover:bg-neutral-200'
                  : 'bg-neutral-900 text-white border-neutral-900 hover:bg-black'
              }`}
            >
              <Download className="w-4 h-4" />
              <span>Instalar</span>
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
              <span>Ver como funciona</span>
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
              <span className="ml-2 font-medium tracking-wide">Painel Nexus sobre a página</span>
            </div>

            {/* Alternador de Módulos da Demonstração */}
            <div className="flex items-center gap-1">
              <button
                onClick={() => setActiveModuleTab('feed')}
                className={`px-2.5 py-1 rounded text-[12px] font-mono transition-all ${
                  activeModuleTab === 'feed'
                    ? isDark ? 'bg-white text-black font-bold' : 'bg-black text-white font-bold'
                    : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                1. Mídias da página
              </button>

              <button
                onClick={() => setActiveModuleTab('dock')}
                className={`px-2.5 py-1 rounded text-[12px] font-mono transition-all ${
                  activeModuleTab === 'dock'
                    ? isDark ? 'bg-white text-black font-bold' : 'bg-black text-white font-bold'
                    : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                2. Painel Nexus
              </button>

              <button
                onClick={() => setActiveModuleTab('export')}
                className={`px-2.5 py-1 rounded text-[12px] font-mono transition-all ${
                  activeModuleTab === 'export'
                    ? isDark ? 'bg-white text-black font-bold' : 'bg-black text-white font-bold'
                    : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                3. Baixar em lote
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
                <div className="text-neutral-500 text-[12px] uppercase">Detecção</div>
                <div className="font-bold mt-0.5">Mídias na página</div>
              </div>

              <div className={`p-3 rounded-xl border ${
                isDark ? 'bg-neutral-950/60 border-neutral-800' : 'bg-white border-neutral-200'
              }`}>
                <div className="text-neutral-500 text-[12px] uppercase">Origem</div>
                <div className="font-bold mt-0.5">Busca reversa</div>
              </div>

              <div className={`p-3 rounded-xl border ${
                isDark ? 'bg-neutral-950/60 border-neutral-800' : 'bg-white border-neutral-200'
              }`}>
                <div className="text-neutral-500 text-[12px] uppercase">Inspeção</div>
                <div className="font-bold mt-0.5">Zoom até 20x</div>
              </div>

              <div className={`p-3 rounded-xl border ${
                isDark ? 'bg-neutral-950/60 border-neutral-800' : 'bg-white border-neutral-200'
              }`}>
                <div className="text-neutral-500 text-[12px] uppercase">Saída</div>
                <div className="font-bold mt-0.5">Download em ZIP</div>
              </div>
            </div>

            {/* Vista Central Integrada: O Navegador com o Dock Flutuante e a Galeria */}
            <div className={`relative rounded-xl border overflow-hidden p-6 ${
              isDark ? 'bg-neutral-950 border-neutral-800' : 'bg-white border-neutral-200'
            }`}>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                {/* Visualização de Conteúdo em Andamento (7 colunas) */}
                <div className="md:col-span-7 space-y-4">
                  <div className="flex items-center justify-between text-xs font-mono text-neutral-500">
                    <span>Área de trabalho</span>
                    <span className="px-2 py-0.5 rounded border border-neutral-300 dark:border-neutral-700">
                      Em operação
                    </span>
                  </div>

                  {/* Card Central com Preview Limpo */}
                  <div className={`p-4 rounded-xl border ${
                    isDark ? 'bg-neutral-900 border-neutral-800' : 'bg-neutral-50 border-neutral-200'
                  }`}>
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-8 h-8 rounded-full bg-neutral-300 dark:bg-neutral-700" />
                      <div>
                        <div className="text-xs font-bold font-mono">Página de exemplo</div>
                        <div className="text-[12px] text-neutral-500 font-mono">exemplo.com/artigo-com-fotos</div>
                      </div>
                    </div>

                    <div className="relative rounded-lg h-36 bg-neutral-950 overflow-hidden border border-neutral-800 flex items-center justify-center">
                      <div className="absolute inset-0 bg-grid-pattern-dark opacity-40" />
                      <div className="relative z-10 text-center space-y-1">
                        <div className="text-xs font-mono text-white font-bold">Imagem em alta resolução</div>
                        <div className="text-[12px] font-mono text-neutral-400">3840×2160px</div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Dock de Ferramentas Integrado Lateral (5 colunas) */}
                <div className={`md:col-span-5 p-5 rounded-xl border space-y-4 ${
                  isDark ? 'bg-neutral-900/40 border-neutral-800' : 'bg-neutral-50 border-neutral-200'
                }`}>
                  <div className="text-xs font-mono uppercase tracking-wider text-neutral-500 font-semibold flex items-center justify-between">
                    <span>Painel Nexus</span>
                    <span className="text-[12px] px-1.5 py-0.2 rounded border border-neutral-700">Ativo (Alt+X)</span>
                  </div>

                  <div className="space-y-2 font-mono text-xs">
                    <div className={`p-2 rounded-lg border flex items-center justify-between ${
                      isDark ? 'bg-neutral-950 border-neutral-800' : 'bg-white border-neutral-300'
                    }`}>
                      <span>Zoom (até 20x)</span>
                      <Eye className="w-3.5 h-3.5 text-neutral-400" />
                    </div>

                    <div className={`p-2 rounded-lg border flex items-center justify-between ${
                      isDark ? 'bg-neutral-950 border-neutral-800' : 'bg-white border-neutral-300'
                    }`}>
                      <span>Rolar e coletar</span>
                      <ChevronsDown className="w-3.5 h-3.5 text-neutral-400" />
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
