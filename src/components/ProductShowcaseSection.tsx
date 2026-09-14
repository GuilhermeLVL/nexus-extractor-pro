import React, { useState } from 'react';
import { 
  Compass, Eye, Layers, Archive, ArrowRight, Check, 
  Sparkles, Target, Shield, Play, SlidersHorizontal, 
  Crosshair, Maximize2, Zap 
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface ProductShowcaseSectionProps {
  id?: string;
  onExploreSimulator: () => void;
}

export const ProductShowcaseSection: React.FC<ProductShowcaseSectionProps> = ({
  id = 'showcase',
  onExploreSimulator,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [activeFlow, setActiveFlow] = useState<'explore' | 'capture' | 'inspect' | 'export'>('explore');

  const flows = [
    {
      id: 'explore',
      label: 'Explorar',
      tag: 'Fluxo 01',
      title: 'Navegue em feed ou galeria com ancoragem suave.',
      description: 'Role verticalmente pelo conteúdo com trava automática no centro da tela ou visualize todo o acervo em uma grade responsiva com reprodução instantânea de vídeos.',
      icon: Compass,
      metricLabel: 'Modos de Visualização',
      metricValue: 'Feed & Grade',
    },
    {
      id: 'capture',
      label: 'Capturar',
      tag: 'Fluxo 02',
      title: 'Desconstrua Shadow DOMs e camadas protegidas.',
      description: 'O motor varre o DOM profundo em busca de mídias ocultas por regras de CSS, carrosséis de produtos e feeds com virtualização, contornando bloqueios de clique direito.',
      icon: Layers,
      metricLabel: 'Profundidade de Varredura',
      metricValue: 'Shadow DOM Fechado',
    },
    {
      id: 'inspect',
      label: 'Inspecionar',
      tag: 'Fluxo 03',
      title: 'Audite cada pixel com Lupa Forense de até 20x.',
      description: 'Amplie imagens em até 2000% com interpolação precisa de sub-pixels, examine canais de cor, aplique filtros de realce de bordas e extraia componentes React JSX de vetores SVG.',
      icon: Eye,
      metricLabel: 'Ampliação Óptica',
      metricValue: 'Até 2000% (20x)',
    },
    {
      id: 'export',
      label: 'Exportar',
      tag: 'Fluxo 04',
      title: 'Compacte em ZIP e emita a cadeia de custódia.',
      description: 'Baixe dezenas de arquivos em um único pacote ZIP gerado diretamente na memória RAM do computador, acompanhado de laudo com hash SHA-256 e citações em ABNT/APA.',
      icon: Archive,
      metricLabel: 'Processamento Local',
      metricValue: '100% Client-Side',
    },
  ];

  const current = flows.find((f) => f.id === activeFlow) || flows[0];

  return (
    <section 
      id={id} 
      className={`py-24 border-b transition-colors duration-200 ${
        isDark ? 'bg-neutral-950 border-neutral-850 text-neutral-100' : 'bg-white border-neutral-200 text-neutral-900'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Cabeçalho Compacto */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
          <div className="max-w-xl space-y-3">
            <div className={`inline-block px-3 py-1 text-xs font-mono tracking-wider uppercase border rounded-md ${
              isDark 
                ? 'bg-neutral-900 border-neutral-800 text-neutral-400' 
                : 'bg-neutral-100 border-neutral-300 text-neutral-600'
            }`}>
              Veja o Produto em Ação
            </div>

            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold font-display tracking-tight leading-[1.15]">
              Quatro fluxos. Uma única interface integrada.
            </h2>
          </div>

          {/* Segmented Control / Seletor de Abas */}
          <div className={`flex flex-wrap p-1.5 rounded-xl border ${
            isDark ? 'bg-neutral-900/60 border-neutral-800' : 'bg-neutral-100 border-neutral-200'
          }`}>
            {flows.map((flow) => {
              const Icon = flow.icon;
              const isActive = activeFlow === flow.id;
              return (
                <button
                  key={flow.id}
                  onClick={() => setActiveFlow(flow.id as any)}
                  className={`py-2 px-3.5 rounded-lg text-xs font-mono font-medium flex items-center gap-2 transition-all ${
                    isActive
                      ? isDark
                        ? 'bg-white text-black shadow-md border border-white font-bold'
                        : 'bg-black text-white shadow-md border border-black font-bold'
                      : isDark
                        ? 'text-neutral-400 hover:text-white'
                        : 'text-neutral-600 hover:text-black'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{flow.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Palco Central de Demonstração Interativa */}
        <div className={`rounded-2xl border overflow-hidden transition-all shadow-xl ${
          isDark ? 'bg-neutral-900/50 border-neutral-800' : 'bg-neutral-50 border-neutral-300'
        }`}>
          {/* Topbar da Demonstração */}
          <div className={`px-5 py-3 border-b flex items-center justify-between text-xs font-mono select-none ${
            isDark ? 'bg-neutral-950 border-neutral-800 text-neutral-400' : 'bg-white border-neutral-200 text-neutral-600'
          }`}>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-neutral-600 dark:bg-neutral-700" />
              <span className="w-2.5 h-2.5 rounded-full bg-neutral-600 dark:bg-neutral-700" />
              <span className="w-2.5 h-2.5 rounded-full bg-neutral-600 dark:bg-neutral-700" />
              <span className="ml-2 font-medium uppercase tracking-wide">
                NEXUS SHOWCASE · {current.tag}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <span className="hidden sm:inline text-neutral-500">
                {current.metricLabel}: <strong className="text-neutral-900 dark:text-neutral-100">{current.metricValue}</strong>
              </span>
            </div>
          </div>

          {/* Grid: Painel de Informação Rápida + Maquete Viva do Fluxo */}
          <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-neutral-200 dark:divide-neutral-800">
            {/* Lado Esquerdo: Mensagem Curta & Ação (4 colunas) */}
            <div className="lg:col-span-4 p-6 sm:p-8 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <span className="text-xs font-mono uppercase tracking-wider text-neutral-500 block">
                  {current.tag} · {current.label}
                </span>

                <h3 className="text-xl sm:text-2xl font-bold font-display tracking-tight leading-snug">
                  {current.title}
                </h3>

                <p className={`text-xs sm:text-sm leading-relaxed ${
                  isDark ? 'text-neutral-400' : 'text-neutral-600'
                }`}>
                  {current.description}
                </p>
              </div>

              <div className="pt-4 space-y-3">
                <button
                  onClick={onExploreSimulator}
                  className={`w-full py-3 px-4 rounded-xl text-xs font-mono font-medium border flex items-center justify-center gap-2 transition-all active:scale-95 ${
                    isDark 
                      ? 'bg-white text-black border-white hover:bg-neutral-200' 
                      : 'bg-black text-white border-black hover:bg-neutral-800'
                  }`}
                >
                  <span>Experimentar este fluxo ao vivo</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>

                <div className="flex items-center justify-center gap-2 text-[11px] font-mono text-neutral-500">
                  <span>Atalho no laboratório:</span>
                  <kbd className="px-1.5 py-0.5 rounded border border-neutral-300 dark:border-neutral-700 bg-neutral-200/50 dark:bg-neutral-800/50 text-neutral-700 dark:text-neutral-300">
                    ⌘K
                  </kbd>
                </div>
              </div>
            </div>

            {/* Lado Direito: Visualização Específica do Fluxo Selecionado (8 colunas) */}
            <div className={`lg:col-span-8 p-6 sm:p-8 flex items-center justify-center min-h-[380px] ${
              isDark ? 'bg-neutral-950/70' : 'bg-white'
            }`}>
              {/* FLUXO 1: EXPLORAR */}
              {activeFlow === 'explore' && (
                <div className="w-full space-y-4 animate-in fade-in duration-200">
                  <div className="flex items-center justify-between text-xs font-mono text-neutral-500">
                    <span>VISUALIZAÇÃO EM FEED (SNAP SCROLL)</span>
                    <span className="px-2 py-0.5 rounded border border-neutral-300 dark:border-neutral-700">
                      INTERSECTION OBSERVER ATIVO
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className={`p-3 rounded-xl border flex flex-col justify-between aspect-[3/4] ${
                      isDark ? 'bg-neutral-900 border-neutral-800' : 'bg-neutral-50 border-neutral-200'
                    }`}>
                      <div className="h-32 rounded-lg bg-neutral-800/80 dark:bg-neutral-800 flex items-center justify-center text-neutral-400">
                        <Play className="w-6 h-6 fill-current opacity-60" />
                      </div>
                      <div className="space-y-1 mt-2">
                        <div className="text-xs font-bold font-mono">reels_orbit_01.mp4</div>
                        <div className="text-[10px] text-neutral-500 font-mono">1080x1920 · 60fps</div>
                      </div>
                    </div>

                    <div className={`p-3 rounded-xl border flex flex-col justify-between aspect-[3/4] ring-2 ${
                      isDark ? 'bg-neutral-900 border-white ring-white/30' : 'bg-neutral-50 border-black ring-black/20'
                    }`}>
                      <div className="relative h-32 rounded-lg bg-neutral-700/80 dark:bg-neutral-700 overflow-hidden flex items-center justify-center">
                        <div className="absolute inset-0 bg-grid-pattern-dark opacity-40" />
                        <div className="px-2 py-1 rounded bg-black/80 text-white text-[10px] font-mono border border-white/20">
                          FOCO ATIVO (CENTRALIZADO)
                        </div>
                      </div>
                      <div className="space-y-1 mt-2">
                        <div className="text-xs font-bold font-mono">foto_principal_4k.png</div>
                        <div className="text-[10px] text-neutral-500 font-mono">3840x2160 · 4K UHD</div>
                      </div>
                    </div>

                    <div className={`p-3 rounded-xl border flex flex-col justify-between aspect-[3/4] ${
                      isDark ? 'bg-neutral-900 border-neutral-800' : 'bg-neutral-50 border-neutral-200'
                    }`}>
                      <div className="h-32 rounded-lg bg-neutral-800/80 dark:bg-neutral-800 flex items-center justify-center text-neutral-400">
                        <Maximize2 className="w-6 h-6 opacity-40" />
                      </div>
                      <div className="space-y-1 mt-2">
                        <div className="text-xs font-bold font-mono">galeria_render_03.webp</div>
                        <div className="text-[10px] text-neutral-500 font-mono">1920x1080 · Sem compressão</div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* FLUXO 2: CAPTURAR */}
              {activeFlow === 'capture' && (
                <div className="w-full space-y-4 animate-in fade-in duration-200 font-mono text-xs">
                  <div className="flex items-center justify-between text-neutral-500">
                    <span>INSPEÇÃO PROFUNDA DE NÓS DOM</span>
                    <span className="px-2 py-0.5 rounded border border-neutral-300 dark:border-neutral-700 text-[10px]">
                      SHADOW DOM FECHADO DECIFRADO
                    </span>
                  </div>

                  <div className={`p-4 rounded-xl border space-y-2.5 ${
                    isDark ? 'bg-neutral-900 border-neutral-800 text-neutral-300' : 'bg-neutral-50 border-neutral-200 text-neutral-800'
                  }`}>
                    <div className="text-neutral-500">// Camada 01: Barreira de clique direito superada</div>
                    <div className="text-neutral-400">&lt;div class="layer-overlay" style="pointer-events: none"&gt;</div>
                    <div className="pl-4 text-neutral-500">// Camada 02: Shadow Root encapsulado</div>
                    <div className="pl-4 font-bold text-neutral-900 dark:text-neutral-100">&lt;shadow-root mode="closed"&gt;</div>
                    <div className="pl-8 text-neutral-600 dark:text-neutral-300 bg-neutral-200/50 dark:bg-neutral-800/60 p-2 rounded border border-neutral-300 dark:border-neutral-700">
                      &lt;video src="https://host/stream_master_raw_4k.mp4" playsinline&gt;&lt;/video&gt;
                      <span className="block text-[10px] text-neutral-500 mt-1 font-semibold">
                        [NEXUS HOOK]: 1 elemento de mídia matriz extraído com sucesso
                      </span>
                    </div>
                    <div className="pl-4 font-bold text-neutral-900 dark:text-neutral-100">&lt;/shadow-root&gt;</div>
                    <div className="text-neutral-400">&lt;/div&gt;</div>
                  </div>
                </div>
              )}

              {/* FLUXO 3: INSPECIONAR */}
              {activeFlow === 'inspect' && (
                <div className="w-full space-y-4 animate-in fade-in duration-200 font-mono text-xs">
                  <div className="flex items-center justify-between text-neutral-500">
                    <span>AMPLIAÇÃO FORENSE 20x (2000%)</span>
                    <span className="px-2 py-0.5 rounded border border-neutral-300 dark:border-neutral-700 text-[10px]">
                      FILTRO MONOCROMÁTICO ATIVO
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Retícula com Grid de Pixels */}
                    <div className="relative rounded-xl border border-neutral-300 dark:border-neutral-800 bg-neutral-900 h-44 overflow-hidden flex items-center justify-center">
                      <div className="absolute inset-0 bg-grid-pattern-dark opacity-60" />
                      
                      {/* Mira Central */}
                      <div className="relative z-10 w-20 h-20 rounded-full border border-white/50 flex items-center justify-center">
                        <div className="w-2 h-2 rounded-full bg-white" />
                        <div className="absolute inset-x-0 h-px bg-white/40" />
                        <div className="absolute inset-y-0 w-px bg-white/40" />
                      </div>

                      <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/80 text-[10px] text-white">
                        X: 1920.40 | Y: 1080.00
                      </div>
                    </div>

                    {/* Telemetria do Ponto */}
                    <div className={`p-4 rounded-xl border space-y-2 flex flex-col justify-between ${
                      isDark ? 'bg-neutral-900 border-neutral-800' : 'bg-neutral-50 border-neutral-200'
                    }`}>
                      <div>
                        <div className="text-neutral-500 text-[10px] uppercase">Análise de Sub-pixel:</div>
                        <div className="text-lg font-bold font-display mt-0.5">#2B313D</div>
                        <div className="text-[11px] text-neutral-400 mt-1">
                          R: 43 | G: 49 | B: 61 | A: 255
                        </div>
                      </div>

                      <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 text-[10px] text-neutral-500">
                        Difusão IA: <strong className="text-neutral-900 dark:text-neutral-100">Zero anomalia estrutural</strong>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* FLUXO 4: EXPORTAR */}
              {activeFlow === 'export' && (
                <div className="w-full space-y-4 animate-in fade-in duration-200 font-mono text-xs">
                  <div className="flex items-center justify-between text-neutral-500">
                    <span>EMPACOTAMENTO EM MEMÓRIA RAM</span>
                    <span className="px-2 py-0.5 rounded border border-neutral-300 dark:border-neutral-700 text-[10px]">
                      STATUS: 100% CONCLUÍDO
                    </span>
                  </div>

                  <div className={`p-5 rounded-xl border space-y-4 ${
                    isDark ? 'bg-neutral-900 border-neutral-800' : 'bg-neutral-50 border-neutral-200'
                  }`}>
                    <div className="flex items-center justify-between">
                      <span className="font-bold">nexus_export_lote_2026.zip</span>
                      <span className="text-neutral-500">32 Arquivos · 48.4 MB</span>
                    </div>

                    {/* Barra de Progresso Minimalista */}
                    <div className="w-full h-2 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                      <div className={`h-full w-full ${isDark ? 'bg-white' : 'bg-black'}`} />
                    </div>

                    <div className="space-y-1.5 text-[11px] pt-2 border-t border-neutral-200 dark:border-neutral-800 text-neutral-500">
                      <div>Assinatura SHA-256: <strong className="text-neutral-900 dark:text-neutral-100 font-normal">4e0f16d3f23b7a5a8e312b91c841e...</strong></div>
                      <div>Formato de Citação: <strong className="text-neutral-900 dark:text-neutral-100 font-normal">ABNT NBR 6023 + CSL-JSON (Zotero)</strong></div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
