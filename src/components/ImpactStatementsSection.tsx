import React from 'react';
import { Layers, ShieldCheck, Zap, ArrowRight, Eye, Code } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface ImpactStatementsSectionProps {
  id?: string;
  onNavigateToSimulator: () => void;
}

export const ImpactStatementsSection: React.FC<ImpactStatementsSectionProps> = ({
  id = 'impact',
  onNavigateToSimulator,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const statements = [
    {
      number: '01',
      headline: 'Tudo começa em um único espaço.',
      subhead: 'Do feed de redes sociais a portais complexos com Shadow DOM, todas as mídias convergem para uma mesa de trabalho limpa.',
      icon: Layers,
      highlight: 'Zero Developer Tools manual',
    },
    {
      number: '02',
      headline: 'Menos complexidade. Mais controle.',
      subhead: 'Sem cliques repetitivos ou bloqueios de botão direito. Extraia, inspecione pixels e gere laudos com comandos diretos.',
      icon: Zap,
      highlight: 'Produtividade sem mouse',
    },
    {
      number: '03',
      headline: 'Do primeiro teste ao resultado final.',
      subhead: 'Audite a integridade visual com hash SHA-256 inviolável e exporte containers ZIP diretamente da memória RAM.',
      icon: ShieldCheck,
      highlight: '100% Processamento Local',
    },
  ];

  return (
    <section 
      id={id} 
      className={`py-24 border-b transition-colors duration-200 ${
        isDark ? 'bg-neutral-900/60 border-neutral-850 text-neutral-100' : 'bg-neutral-100/70 border-neutral-200 text-neutral-900'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {statements.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div 
                key={idx}
                className={`p-8 rounded-2xl border transition-all duration-200 flex flex-col justify-between group ${
                  isDark 
                    ? 'bg-neutral-950 border-neutral-800 hover:border-neutral-700' 
                    : 'bg-white border-neutral-300 hover:border-neutral-400 shadow-sm'
                }`}
              >
                <div className="space-y-6">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-neutral-500 tracking-wider">
                      {item.number}
                    </span>
                    <div className={`p-2.5 rounded-xl border transition-all ${
                      isDark ? 'bg-neutral-900 border-neutral-800 text-neutral-300' : 'bg-neutral-100 border-neutral-200 text-neutral-800'
                    }`}>
                      <Icon className="w-4 h-4" />
                    </div>
                  </div>

                  <h3 className="font-display text-2xl font-bold tracking-tight leading-snug">
                    {item.headline}
                  </h3>

                  <p className={`text-xs sm:text-sm leading-relaxed ${
                    isDark ? 'text-neutral-400' : 'text-neutral-600'
                  }`}>
                    {item.subhead}
                  </p>
                </div>

                <div className="pt-6 mt-6 border-t border-neutral-200/60 dark:border-neutral-800/80 flex items-center justify-between text-xs font-mono">
                  <span className="text-neutral-500">{item.highlight}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
