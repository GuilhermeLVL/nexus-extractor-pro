import React, { useState } from 'react';
import { 
  Compass, Search, Eye, SlidersHorizontal, Archive, 
  ArrowRight, ShieldCheck, CheckCircle2 
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface HowItWorksSectionProps {
  id?: string;
  onOpenExtensionModal?: () => void;
  onScrollToSimulator?: () => void;
  onStartOnboarding?: () => void;
}

export const HowItWorksSection: React.FC<HowItWorksSectionProps> = ({
  id = 'how-it-works',
  onOpenExtensionModal,
  onScrollToSimulator,
  onStartOnboarding,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [activeStepIndex, setActiveStepIndex] = useState<number>(0);

  const steps = [
    {
      number: '01',
      title: 'Definição do Objetivo',
      subtitle: 'Navegação até a página anfitriã',
      description: 'Abra qualquer website em seu navegador ou carregue o ambiente no simulador. O Nexus Extractor pode ser acionado por atalho de teclado (⌘K ou D), pelo botão de extensão ou pelo Bookmarklet universal.',
      icon: Compass,
      examplePreview: 'Atalho: ⌘K ou tecla D para alternar o Dock',
    },
    {
      number: '02',
      title: 'Varredura e Processamento',
      subtitle: 'Desconstrução profunda do DOM',
      description: 'O motor de extração penetra nós de Shadow DOM, lê background-images do CSS e mapeia feeds com virtualização infinita sem recarregar a página e sem quebrar os links do site.',
      icon: Search,
      examplePreview: 'Identificação: Imagens, Vídeos MP4/HLS e SVGs limpos',
    },
    {
      number: '03',
      title: 'Exploração Óptica dos Dados',
      subtitle: 'Galeria fluida ou Feed vertical',
      description: 'Navegue pelos arquivos coletados em grade dinâmica ou feed com scroll centralizado. Abra qualquer item no Lightbox para inspecionar cada pixel com ampliação de até 2000% (20x).',
      icon: Eye,
      examplePreview: 'Inspeção: Lupa 20x com filtros de contraste e negativo',
    },
    {
      number: '04',
      title: 'Ajuste e Filtragem Precisa',
      subtitle: 'Personalização sem perda de dados',
      description: 'Filtre por proporção de aspecto (1:1, 16:9, 9:16), isole vetores SVGO, extraia paletas de cores computadas para Tailwind v4 ou remova imagens duplicadas com o algoritmo pHash de 64 bits.',
      icon: SlidersHorizontal,
      examplePreview: 'Filtragem: Otimizador SVGO e Deduplicação pHash',
    },
    {
      number: '05',
      title: 'Custódia e Exportação em Lote',
      subtitle: 'Arquivo ZIP e laudo criptográfico',
      description: 'Compacte dezenas de mídias em um único container ZIP gerado na memória RAM em segundos. Exporte laudos probatórios com hash SHA-256 e referências acadêmicas formatadas em ABNT ou APA.',
      icon: Archive,
      examplePreview: 'Exportação: Pacote ZIP sem pop-ups e Hash SHA-256',
    },
  ];

  return (
    <section 
      id={id} 
      className={`py-28 border-b transition-colors duration-200 ${
        isDark ? 'bg-neutral-950 border-neutral-850 text-neutral-100' : 'bg-white border-neutral-200 text-neutral-900'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Cabeçalho */}
        <div className="max-w-3xl mb-16 space-y-4">
          <div className={`inline-block px-3 py-1 text-xs font-mono tracking-wider uppercase border rounded-md ${
            isDark 
              ? 'bg-neutral-900 border-neutral-800 text-neutral-400' 
              : 'bg-neutral-100 border-neutral-300 text-neutral-600'
          }`}>
            Fluxo Metodológico
          </div>

          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold font-display tracking-tight leading-[1.15]">
            Como funciona em 5 etapas sequenciais.
          </h2>

          <p className={`text-base sm:text-lg leading-relaxed ${
            isDark ? 'text-neutral-400' : 'text-neutral-600'
          }`}>
            Do carregamento da página à emissão da cadeia de custódia com hash SHA-256, cada etapa garante controle visual total e zero atrito técnico.
          </p>
        </div>

        {/* Grade de 5 Etapas com Foco Interativo */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          {steps.map((step, idx) => {
            const StepIcon = step.icon;
            const isActive = activeStepIndex === idx;

            return (
              <div
                key={step.number}
                onClick={() => setActiveStepIndex(idx)}
                className={`p-6 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                  isActive
                    ? isDark
                      ? 'bg-neutral-900 border-white text-white shadow-lg'
                      : 'bg-white border-black text-black shadow-md'
                    : isDark
                      ? 'bg-neutral-900/30 border-neutral-800 text-neutral-400 hover:border-neutral-700 hover:text-neutral-200'
                      : 'bg-neutral-50 border-neutral-200 text-neutral-600 hover:border-neutral-400 hover:text-neutral-900'
                }`}
              >
                <div className="space-y-4">
                  {/* Número e Ícone */}
                  <div className="flex items-center justify-between">
                    <span className={`font-mono text-2xl font-bold tracking-tight ${
                      isActive ? (isDark ? 'text-white' : 'text-black') : 'text-neutral-500'
                    }`}>
                      {step.number}
                    </span>
                    <div className={`p-2 rounded-lg border ${
                      isActive
                        ? isDark ? 'bg-neutral-800 border-neutral-700' : 'bg-neutral-100 border-neutral-300'
                        : isDark ? 'bg-neutral-950 border-neutral-850' : 'bg-white border-neutral-200'
                    }`}>
                      <StepIcon className="w-4 h-4" />
                    </div>
                  </div>

                  <div>
                    <h3 className="font-display font-semibold text-base">
                      {step.title}
                    </h3>
                    <span className="text-[11px] font-mono text-neutral-500 block mt-0.5">
                      {step.subtitle}
                    </span>
                  </div>

                  <p className="text-xs leading-relaxed">
                    {step.description}
                  </p>
                </div>

                {/* Exemplo visual / Estado */}
                <div className="mt-6 pt-4 border-t border-neutral-200/40 dark:border-neutral-800/60">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-500">
                    {step.examplePreview}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Rodapé da Seção com Ações Guiadas */}
        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 pt-8 border-t border-neutral-200 dark:border-neutral-800 text-xs font-mono text-neutral-500">
          <div className="flex items-center gap-2">
            <span>Dica de uso:</span>
            <span className="text-neutral-700 dark:text-neutral-300">
              Você pode iniciar uma demonstração passo a passo a qualquer momento no tour guiado.
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onStartOnboarding}
              className={`px-4 py-2 rounded-lg border transition-all ${
                isDark 
                  ? 'bg-neutral-900 border-neutral-700 hover:bg-neutral-800 text-neutral-200' 
                  : 'bg-neutral-100 border-neutral-300 hover:bg-neutral-200 text-neutral-800'
              }`}
            >
              Iniciar Onboarding Interativo
            </button>

            <button
              onClick={onScrollToSimulator}
              className={`px-4 py-2 rounded-lg border transition-all flex items-center gap-1.5 ${
                isDark 
                  ? 'bg-white text-black border-white hover:bg-neutral-200' 
                  : 'bg-black text-white border-black hover:bg-neutral-800'
              }`}
            >
              <span>Abrir Laboratório</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
