import React from 'react';
import { 
  Play, Bot, Eye, Terminal, ShieldCheck, Archive, 
  ArrowRight, Layers, SlidersHorizontal, CheckCircle2 
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface FeatureCardsCompactProps {
  id?: string;
  onNavigateToSimulator: () => void;
}

export const FeatureCardsCompact: React.FC<FeatureCardsCompactProps> = ({
  id = 'features-compact',
  onNavigateToSimulator,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const cards = [
    {
      title: 'Laboratório interativo',
      description: 'Experimente o fluxo em páginas fictícias de demonstração, sem instalar nada.',
      icon: Play,
      tag: 'Demonstração',
      miniVisual: (
        <div className="flex items-center gap-2 font-mono text-[12px] text-neutral-400">
          <span className="w-1.5 h-1.5 rounded-full bg-neutral-400 animate-pulse" />
          <span>6 cenários ativos</span>
        </div>
      ),
      action: 'Abrir bancada',
    },
    {
      title: 'Rolar e coletar',
      description: 'Role a página automaticamente para juntar mídias de feeds e listas longas.',
      icon: Bot,
      tag: 'Automação',
      miniVisual: (
        <div className="flex items-center gap-1 font-mono text-[12px] text-neutral-400">
          <span>&gt; rolando a página...</span>
        </div>
      ),
      action: 'Ver rolagem',
    },
    {
      title: 'Zoom de até 20x',
      description: 'Examine cada pixel com ampliação de até 2000% e filtros de contraste.',
      icon: Eye,
      tag: 'Inspeção',
      miniVisual: (
        <div className="flex items-center gap-2 font-mono text-[12px] text-neutral-400">
          <span>Zoom: 2000%</span>
          <span>·</span>
          <span>#2B313D</span>
        </div>
      ),
      action: 'Ver detalhes',
    },
    {
      title: 'Paleta de comandos (⌘K)',
      description: 'Navegue, filtre formatos e execute tarefas na velocidade do pensamento.',
      icon: Terminal,
      tag: 'Produtividade',
      miniVisual: (
        <div className="flex items-center gap-1 font-mono text-[12px]">
          <kbd className="px-1 py-0.5 rounded border border-neutral-700 bg-neutral-800 text-neutral-300">⌘K</kbd>
          <kbd className="px-1 py-0.5 rounded border border-neutral-700 bg-neutral-800 text-neutral-300">Alt+S</kbd>
        </div>
      ),
      action: 'Explorar atalhos',
    },
    {
      title: 'Impressão digital do arquivo',
      description: 'Gere o hash SHA-256 do arquivo instantaneamente, direto no seu navegador.',
      icon: ShieldCheck,
      tag: 'Integridade',
      miniVisual: (
        <div className="font-mono text-[12px] text-neutral-400 truncate">
          SHA-256: 4e0f16d3f23b7a...
        </div>
      ),
      action: 'Ver detalhes',
    },
    {
      title: 'Download em lote (.ZIP)',
      description: 'Baixe dezenas de mídias de uma vez sem disparar pop-ups no navegador.',
      icon: Archive,
      tag: 'Compactação',
      miniVisual: (
        <div className="font-mono text-[12px] text-neutral-400">
          ZIP em RAM · 0 pop-ups
        </div>
      ),
      action: 'Ver exportação',
    },
  ];

  return (
    <section 
      id={id} 
      className={`py-24 border-b transition-colors duration-200 ${
        isDark ? 'bg-neutral-950 border-neutral-800 text-neutral-100' : 'bg-white border-neutral-200 text-neutral-900'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Cabeçalho Compacto */}
        <div className="max-w-2xl mb-12 space-y-3">
          <div className={`inline-block px-3 py-1 text-xs font-mono tracking-wider uppercase border rounded-md ${
            isDark 
              ? 'bg-neutral-900 border-neutral-800 text-neutral-400' 
              : 'bg-neutral-100 border-neutral-300 text-neutral-600'
          }`}>
            Recursos Essenciais
          </div>

          <h2 className="text-3xl sm:text-4xl font-bold font-display tracking-tight">
            Ferramentas precisas para cada etapa do seu fluxo.
          </h2>
        </div>

        {/* Grade de Cards Visuais e Compactos com Micro-Previews */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {cards.map((card, idx) => {
            const Icon = card.icon;
            return (
              <div
                key={idx}
                onClick={onNavigateToSimulator}
                className={`p-6 rounded-2xl border transition-all duration-200 cursor-pointer flex flex-col justify-between group hover:-translate-y-1 ${
                  isDark 
                    ? 'bg-neutral-900/40 border-neutral-800 hover:border-neutral-500 hover:bg-neutral-900/80 shadow-md' 
                    : 'bg-neutral-50 border-neutral-200 hover:border-neutral-400 hover:bg-white shadow-sm'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center border transition-all ${
                      isDark ? 'bg-neutral-950 border-neutral-800 text-neutral-300 group-hover:text-white group-hover:border-neutral-700' : 'bg-white border-neutral-300 text-neutral-700 group-hover:text-black group-hover:border-neutral-400'
                    }`}>
                      <Icon className="w-4 h-4" />
                    </div>

                    <span className="text-[12px] font-mono uppercase tracking-wider text-neutral-500 border border-neutral-200 dark:border-neutral-800 px-2 py-0.5 rounded">
                      {card.tag}
                    </span>
                  </div>

                  <div>
                    <h3 className="font-display font-semibold text-lg tracking-tight mb-1.5 transition-colors group-hover:text-black dark:group-hover:text-white">
                      {card.title}
                    </h3>
                    <p className={`text-xs leading-relaxed ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
                      {card.description}
                    </p>
                  </div>
                </div>

                {/* Micro-preview & Ação */}
                <div className="mt-6 pt-4 border-t border-neutral-200/50 dark:border-neutral-800/60 flex items-center justify-between">
                  <div>{card.miniVisual}</div>

                  <span className="text-xs font-mono font-medium flex items-center gap-1 text-neutral-500 group-hover:text-neutral-950 dark:group-hover:text-neutral-100 transition-colors">
                    <span>{card.action}</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
