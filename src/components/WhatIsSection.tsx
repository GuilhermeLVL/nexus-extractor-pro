import React, { useState } from 'react';
import { Layers, ShieldCheck, Eye, ArrowRight, Code, Database, Search } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface WhatIsSectionProps {
  id?: string;
  onExploreSimulator: () => void;
}

export const WhatIsSection: React.FC<WhatIsSectionProps> = ({ 
  id = 'what-is',
  onExploreSimulator 
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [activeLayer, setActiveLayer] = useState<'dom' | 'shadow' | 'network'>('shadow');

  const layerData = {
    dom: {
      tag: 'Camada 01 · DOM Superficial',
      title: 'A barreira do clique direito e divs sobrepostas',
      description: 'Gatilhos JavaScript e camadas transparentes bloqueiam o menu de contexto tradicional, impedindo o salvamento direto de imagens e vídeos.',
      codeSnippet: `<div class="media-guard-overlay" oncontextmenu="return false;">\n  <div style="background-image: url('preview_thumb_320x180.webp');"></div>\n</div>`,
      status: 'Bloqueado por JavaScript',
    },
    shadow: {
      tag: 'Camada 02 · Shadow DOM & Virtual Scroll',
      title: 'Mídias isoladas em componentes encapsulados',
      description: 'Feeds modernos destroem nós fora do viewport para economizar memória. O Nexus mantém o registro contínuo dos nós e alcança árvores protegidas.',
      codeSnippet: `#shadow-root (closed)\n  <video src="blob:https://host/stream-4k.mp4" playsinline></video>\n  <meta property="nexus:source" content="original_raw_4k.png" />`,
      status: 'Decodificado com Sucesso',
    },
    network: {
      tag: 'Camada 03 · Matriz Original & Custódia',
      title: 'Arquivo cru sem compressão da plataforma',
      description: 'O extrator reconstitui o link primário do CDN, ignora restrições do player e extrai o arquivo intacto acompanhado de hash SHA-256 e citação bibliográfica.',
      codeSnippet: `Hash SHA-256: 8f4b23c91d...e7a1\nDimensões: 3840x2160px (4K)\nTempo de extração: 42ms`,
      status: 'Disponível para Download Local',
    },
  };

  return (
    <section 
      id={id} 
      className={`py-28 border-b transition-colors duration-200 ${
        isDark ? 'bg-neutral-950 border-neutral-850 text-neutral-100' : 'bg-white border-neutral-200 text-neutral-900'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Sub-header de categoria */}
        <div className="flex flex-col items-start mb-16 space-y-4 max-w-3xl">
          <div className={`px-3 py-1 text-xs font-mono tracking-wider uppercase border rounded-md ${
            isDark 
              ? 'bg-neutral-900 border-neutral-800 text-neutral-400' 
              : 'bg-neutral-100 border-neutral-300 text-neutral-600'
          }`}>
            Visão Geral do Produto
          </div>

          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold font-display tracking-tight leading-[1.15]">
            O que é o Nexus Extractor e qual problema ele resolve.
          </h2>

          <p className={`text-base sm:text-lg leading-relaxed ${
            isDark ? 'text-neutral-400' : 'text-neutral-600'
          }`}>
            Páginas modernas não são documentos estáticos. Elas utilizam Shadow DOM, rolagem virtualizada, camadas transparentes contra clique direito e fragmentação de vídeo para dificultar a inspeção e a preservação de dados. O Nexus Extractor é um ambiente de desconstrução visual e forense que recupera a mídia matriz diretamente do cliente, sem poluir a página anfitriã e sem enviar seus dados para nenhum servidor externo.
          </p>
        </div>

        {/* Grid Dividido (50 / 50): Narrativa Textual + Maquete de Desconstrução */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          {/* Coluna Esquerda: Pilares e Perfil Beneficiado (7 colunas) */}
          <div className="lg:col-span-6 space-y-8">
            <div className="space-y-6">
              <div className={`p-6 rounded-xl border transition-all ${
                isDark ? 'bg-neutral-900/50 border-neutral-800' : 'bg-neutral-50 border-neutral-200'
              }`}>
                <div className="flex items-center gap-3 mb-2">
                  <span className="w-2 h-2 rounded-full bg-neutral-400 dark:bg-neutral-200" />
                  <h3 className="font-display font-semibold text-lg">Para quem foi criado</h3>
                </div>
                <p className={`text-sm leading-relaxed ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
                  Pesquisadores acadêmicos, jornalistas de investigação OSINT, designers de produto e engenheiros de software que precisam coletar mídias, validar autenticidade com hash SHA-256 e extrair vetores SVGO sem atrito manual.
                </p>
              </div>

              <div className={`p-6 rounded-xl border transition-all ${
                isDark ? 'bg-neutral-900/50 border-neutral-800' : 'bg-neutral-50 border-neutral-200'
              }`}>
                <div className="flex items-center gap-3 mb-2">
                  <span className="w-2 h-2 rounded-full bg-neutral-400 dark:bg-neutral-200" />
                  <h3 className="font-display font-semibold text-lg">A principal transformação</h3>
                </div>
                <p className={`text-sm leading-relaxed ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
                  Substitui dezenas de minutos de tentativas manuais com o Developer Tools por uma interface consolidada que detecta nós ocultos, audita os pixels com Lupa de até 20x e gera arquivos ZIP compactados no navegador em 1 clique.
                </p>
              </div>
            </div>

            <div className="pt-2">
              <button
                onClick={onExploreSimulator}
                className={`inline-flex items-center gap-2.5 px-5 py-3 rounded-lg text-sm font-medium border transition-all ${
                  isDark 
                    ? 'bg-neutral-100 text-neutral-950 border-neutral-100 hover:bg-white' 
                    : 'bg-neutral-900 text-white border-neutral-900 hover:bg-black'
                }`}
              >
                <span>Ver Demonstração no Laboratório</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Coluna Direita: Maquete Interativa de Camadas (6 colunas) */}
          <div className="lg:col-span-6">
            <div className={`rounded-xl border overflow-hidden ${
              isDark ? 'bg-neutral-900 border-neutral-800' : 'bg-neutral-100 border-neutral-300'
            }`}>
              {/* Topbar da Maquete */}
              <div className={`px-4 py-3 border-b flex items-center justify-between text-xs font-mono ${
                isDark ? 'bg-neutral-950 border-neutral-800 text-neutral-400' : 'bg-white border-neutral-200 text-neutral-600'
              }`}>
                <span className="font-semibold tracking-wide">DESCONSTRUTOR DE CAMADAS DOM</span>
                <span className="text-[11px] px-2 py-0.5 rounded border border-neutral-700 dark:border-neutral-800 bg-neutral-800/40">
                  TEMPO REAL
                </span>
              </div>

              {/* Seletor de Camadas */}
              <div className={`grid grid-cols-3 border-b text-xs font-mono ${
                isDark ? 'bg-neutral-950/60 border-neutral-800' : 'bg-neutral-200/60 border-neutral-300'
              }`}>
                {(['dom', 'shadow', 'network'] as const).map((layerKey) => (
                  <button
                    key={layerKey}
                    onClick={() => setActiveLayer(layerKey)}
                    className={`py-2.5 px-2 text-center transition-all ${
                      activeLayer === layerKey
                        ? isDark 
                          ? 'bg-neutral-900 text-white font-bold border-b-2 border-white' 
                          : 'bg-white text-black font-bold border-b-2 border-black'
                        : isDark ? 'text-neutral-400 hover:text-neutral-200' : 'text-neutral-600 hover:text-black'
                    }`}
                  >
                    {layerKey === 'dom' && 'Superfície'}
                    {layerKey === 'shadow' && 'Shadow DOM'}
                    {layerKey === 'network' && 'Matriz Crua'}
                  </button>
                ))}
              </div>

              {/* Corpo da Maquete */}
              <div className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-medium text-neutral-500 uppercase">
                    {layerData[activeLayer].tag}
                  </span>
                  <span className={`text-[11px] font-mono px-2 py-0.5 rounded border ${
                    isDark 
                      ? 'bg-neutral-950 border-neutral-800 text-neutral-300' 
                      : 'bg-white border-neutral-300 text-neutral-700'
                  }`}>
                    {layerData[activeLayer].status}
                  </span>
                </div>

                <h4 className="font-display text-base font-semibold">
                  {layerData[activeLayer].title}
                </h4>

                <p className={`text-xs sm:text-sm leading-relaxed ${
                  isDark ? 'text-neutral-400' : 'text-neutral-600'
                }`}>
                  {layerData[activeLayer].description}
                </p>

                {/* Bloco de Código Terminal */}
                <div className={`p-4 rounded-lg font-mono text-xs overflow-x-auto border ${
                  isDark 
                    ? 'bg-neutral-950 text-neutral-300 border-neutral-800' 
                    : 'bg-white text-neutral-800 border-neutral-200'
                }`}>
                  <pre className="whitespace-pre-wrap">{layerData[activeLayer].codeSnippet}</pre>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
