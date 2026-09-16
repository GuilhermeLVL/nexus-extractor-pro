import React, { useState } from 'react';
import { Download, ScanSearch, Info, ArrowRight } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface HowItWorksSectionProps {
  id?: string;
  onScrollToSimulator?: () => void;
  onStartOnboarding?: () => void;
}

export const HowItWorksSection: React.FC<HowItWorksSectionProps> = ({
  id = 'how-it-works',
  onScrollToSimulator,
  onStartOnboarding,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [activeStepIndex, setActiveStepIndex] = useState<number>(0);

  const tasks = [
    {
      title: 'Baixar',
      subtitle: 'Uma mídia ou todas de uma vez',
      description: 'Passe o mouse sobre qualquer imagem, vídeo ou GIF da página para baixar na hora, ou selecione várias e baixe todas juntas em um arquivo ZIP.',
      icon: Download,
      examplePreview: 'Funciona em feeds, galerias e Shadow DOM',
    },
    {
      title: 'Descobrir origem',
      subtitle: 'Desde quando e onde mais aparece',
      description: 'Abra a busca reversa direto nos buscadores (Google Lens, TinEye, Yandex, Bing) para ver onde uma imagem já apareceu antes e a data mais antiga encontrada.',
      icon: ScanSearch,
      examplePreview: 'Abre nos próprios buscadores, você acompanha o resultado',
    },
    {
      title: 'Investigar a página',
      subtitle: 'Código, cores e outros detalhes',
      description: 'Veja o código-fonte de qualquer mídia, a paleta de cores da imagem, a impressão digital do arquivo (hash) e outros detalhes técnicos, tudo no seu navegador.',
      icon: Info,
      examplePreview: 'Sem enviar nada para servidor além do que você pedir',
    },
  ];

  return (
    <section
      id={id}
      className={`py-28 border-b transition-colors duration-200 ${
        isDark ? 'bg-neutral-950 border-neutral-800 text-neutral-100' : 'bg-white border-neutral-200 text-neutral-900'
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
            Como funciona
          </div>

          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold font-display tracking-tight leading-[1.15]">
            Três tarefas, feitas na própria página.
          </h2>

          <p className={`text-base sm:text-lg leading-relaxed ${
            isDark ? 'text-neutral-400' : 'text-neutral-600'
          }`}>
            O painel Nexus aparece sobre qualquer site: baixe o que encontrar, descubra a origem de uma imagem ou veja os detalhes técnicos de uma mídia, sem sair da página.
          </p>
        </div>

        {/* Grade das 3 Tarefas com Foco Interativo */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {tasks.map((task, idx) => {
            const TaskIcon = task.icon;
            const isActive = activeStepIndex === idx;

            return (
              <div
                key={task.title}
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
                  <div className="flex items-center justify-between">
                    <div className={`p-2 rounded-lg border ${
                      isActive
                        ? isDark ? 'bg-neutral-800 border-neutral-700' : 'bg-neutral-100 border-neutral-300'
                        : isDark ? 'bg-neutral-950 border-neutral-800' : 'bg-white border-neutral-200'
                    }`}>
                      <TaskIcon className="w-4 h-4" />
                    </div>
                  </div>

                  <div>
                    <h3 className="font-display font-semibold text-lg">
                      {task.title}
                    </h3>
                    <span className="text-[12px] font-mono text-neutral-500 block mt-0.5">
                      {task.subtitle}
                    </span>
                  </div>

                  <p className="text-sm leading-relaxed">
                    {task.description}
                  </p>
                </div>

                {/* Exemplo visual / Estado */}
                <div className="mt-6 pt-4 border-t border-neutral-200/40 dark:border-neutral-800/60">
                  <div className="text-[12px] font-mono uppercase tracking-wider text-neutral-500">
                    {task.examplePreview}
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
              Você pode ver uma demonstração passo a passo no tour guiado.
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
              Iniciar tour guiado
            </button>

            <button
              onClick={onScrollToSimulator}
              className={`px-4 py-2 rounded-lg border transition-all flex items-center gap-1.5 ${
                isDark
                  ? 'bg-white text-black border-white hover:bg-neutral-200'
                  : 'bg-black text-white border-black hover:bg-neutral-800'
              }`}
            >
              <span>Abrir laboratório</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
