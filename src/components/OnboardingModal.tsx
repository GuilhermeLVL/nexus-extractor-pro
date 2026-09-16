import React, { useState, useEffect } from 'react';
import { 
  Compass, ShieldCheck, Code, Eye, ArrowRight, ArrowLeft, 
  X, Check, Terminal, Layers, Play 
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface OnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateToSection?: (sectionId: string) => void;
  onSelectScenarioPreset?: (siteIndex: number) => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  isOpen,
  onClose,
  onNavigateToSection,
  onSelectScenarioPreset,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  // 0: "Vamos colocar você em movimento (Escolha)", 1: "Ação Imediata & Benefício"
  const [step, setStep] = useState<number>(0);
  const [chosenOption, setChosenOption] = useState<'explore' | 'create' | 'lab' | 'demo'>('lab');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const options = [
    {
      id: 'lab',
      title: 'Abrir o laboratório interativo',
      caption: 'Experimente a extração de mídias em 6 páginas fictícias montadas para a demonstração.',
      icon: Play,
      targetSection: 'simulator',
      scenarioIndex: 0,
      benefit: 'Acesso imediato à bancada de testes completa, com atalhos e zoom de até 20x.',
      actionLabel: 'Entrar no laboratório agora',
    },
    {
      id: 'explore',
      title: 'Ver como funciona',
      caption: 'Conheça as três tarefas do app: baixar, descobrir origem e investigar a página.',
      icon: Compass,
      targetSection: 'how-it-works',
      scenarioIndex: 0,
      benefit: 'Visão panorâmica das tarefas principais, sem sobrecarga de informação.',
      actionLabel: 'Ver como funciona',
    },
    {
      id: 'create',
      title: 'Extrair mídias e gerar pacotes .ZIP',
      caption: 'Aprenda a contornar bloqueios de clique direito e baixar em lote na memória.',
      icon: Layers,
      targetSection: 'simulator',
      scenarioIndex: 1,
      benefit: 'Baixe coleções completas em segundos sem disparar pop-ups do navegador.',
      actionLabel: 'Iniciar extração em lote',
    },
    {
      id: 'demo',
      title: 'Descobrir a origem de uma imagem',
      caption: 'Veja como a busca reversa encontra onde uma imagem já apareceu antes.',
      icon: ShieldCheck,
      targetSection: 'simulator',
      scenarioIndex: 5,
      benefit: 'Abre a busca reversa nos próprios buscadores (Google Lens, TinEye, Yandex, Bing).',
      actionLabel: 'Ver busca reversa',
    },
  ];

  const currentOptionData = options.find((o) => o.id === chosenOption) || options[0];

  const handleTriggerAction = () => {
    onClose();
    if (onSelectScenarioPreset) {
      onSelectScenarioPreset(currentOptionData.scenarioIndex);
    }
    if (onNavigateToSection) {
      onNavigateToSection(currentOptionData.targetSection);
    }
  };

  return (
    <div 
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150"
    >
      <div 
        className={`relative w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col transition-all duration-200 ${
          isDark 
            ? 'bg-neutral-900 border-neutral-700 text-neutral-100' 
            : 'bg-white border-neutral-300 text-neutral-900'
        }`}
      >
        {/* Topbar do Modal */}
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-neutral-200 dark:border-neutral-800">
          <span className="text-xs font-mono uppercase tracking-wider text-neutral-500">
            {step === 0 ? 'Primeiro Valor · Ativação' : 'Caminho Selecionado'}
          </span>

          <button
            onClick={onClose}
            aria-label="Fechar introdução"
            className="p-1 rounded-lg text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Corpo do Onboarding de Primeiro Valor */}
        <div className="p-6 sm:p-8 space-y-6">
          {step === 0 ? (
            <div className="space-y-6">
              <div>
                <h3 id="onboarding-title" className="text-2xl sm:text-3xl font-bold font-display tracking-tight mb-2">
                  Vamos colocar você em movimento.
                </h3>
                <p className={`text-sm leading-relaxed ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
                  Escolha por onde começar para irmos direto ao ponto sem introduções longas.
                </p>
              </div>

              <div className="space-y-2.5">
                {options.map((opt) => {
                  const Icon = opt.icon;
                  const isSelected = chosenOption === opt.id;
                  return (
                    <button
                      key={opt.id}
                      onClick={() => setChosenOption(opt.id as any)}
                      className={`w-full p-3.5 rounded-xl border text-left transition-all flex items-center gap-3.5 ${
                        isSelected
                          ? isDark
                            ? 'bg-white text-black border-white shadow-md'
                            : 'bg-black text-white border-black shadow-md'
                          : isDark
                            ? 'bg-neutral-950/40 border-neutral-800 hover:border-neutral-700 text-neutral-300'
                            : 'bg-neutral-50 border-neutral-200 hover:border-neutral-400 text-neutral-800'
                      }`}
                    >
                      <div className={`p-2 rounded-lg border shrink-0 ${
                        isSelected
                          ? isDark ? 'bg-neutral-100 text-black border-neutral-300' : 'bg-neutral-900 text-white border-neutral-700'
                          : isDark ? 'bg-neutral-900 border-neutral-800 text-neutral-400' : 'bg-white border-neutral-300 text-neutral-600'
                      }`}>
                        <Icon className="w-4 h-4" />
                      </div>

                      <div className="flex-1">
                        <div className="font-display font-semibold text-sm">
                          {opt.title}
                        </div>
                        <div className={`text-[12px] mt-0.5 leading-normal ${
                          isSelected ? (isDark ? 'text-neutral-700' : 'text-neutral-300') : 'text-neutral-500'
                        }`}>
                          {opt.caption}
                        </div>
                      </div>

                      {isSelected && <Check className="w-4 h-4 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              <div>
                <span className="text-xs font-mono uppercase tracking-wider text-neutral-500 block mb-1">
                  Ativação Direta
                </span>
                <h3 id="onboarding-title" className="text-2xl sm:text-3xl font-bold font-display tracking-tight mb-2">
                  {currentOptionData.title}
                </h3>
                <p className={`text-sm leading-relaxed ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
                  {currentOptionData.caption}
                </p>
              </div>

              {/* Benefício Imediato */}
              <div className={`p-4 rounded-xl border text-xs font-mono space-y-2 ${
                isDark ? 'bg-neutral-950 border-neutral-800 text-neutral-300' : 'bg-neutral-50 border-neutral-200 text-neutral-700'
              }`}>
                <div className="text-neutral-500 uppercase text-[12px]">Benefício Imediato:</div>
                <div className="font-sans text-sm font-medium leading-relaxed">
                  {currentOptionData.benefit}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Rodapé de Navegação */}
        <div className="px-6 py-4 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between bg-neutral-50/50 dark:bg-neutral-950/50">
          <div>
            {step === 1 ? (
              <button
                onClick={() => setStep(0)}
                className="px-3 py-1.5 rounded-md text-xs font-mono text-neutral-500 hover:text-neutral-900 dark:hover:text-white flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Voltar</span>
              </button>
            ) : (
              <button
                onClick={onClose}
                className="px-3 py-1.5 text-xs font-mono text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
              >
                Pular
              </button>
            )}
          </div>

          <div>
            {step === 0 ? (
              <button
                onClick={() => setStep(1)}
                className={`px-4 py-2 rounded-lg text-xs font-mono font-medium border flex items-center gap-2 transition-all ${
                  isDark 
                    ? 'bg-white text-black border-white hover:bg-neutral-200' 
                    : 'bg-black text-white border-black hover:bg-neutral-800'
                }`}
              >
                <span>Continuar</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                onClick={handleTriggerAction}
                className={`px-5 py-2.5 rounded-lg text-xs font-mono font-medium border flex items-center gap-2 transition-all ${
                  isDark 
                    ? 'bg-white text-black border-white hover:bg-neutral-200' 
                    : 'bg-black text-white border-black hover:bg-neutral-800'
                }`}
              >
                <span>{currentOptionData.actionLabel}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
