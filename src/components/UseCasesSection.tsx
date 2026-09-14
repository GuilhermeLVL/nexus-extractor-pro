import React, { useState } from 'react';
import { 
  ShieldCheck, BookOpen, Code, Cpu, ArrowRight, CheckCircle2, 
  Terminal, Shield, Copy, Check 
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface UseCasesSectionProps {
  id?: string;
  onNavigateToSimulator?: () => void;
}

export const UseCasesSection: React.FC<UseCasesSectionProps> = ({ 
  id = 'use-cases',
  onNavigateToSimulator
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [activeTab, setActiveTab] = useState<number>(0);

  const useCases = [
    {
      id: 'osint',
      title: 'Investigação Jornalística & OSINT',
      userType: 'Peritos Forenses & Repórteres Investigativos',
      primaryNeed: 'Autenticação visual de evidências digitais, preservação de cadeia de custódia e caça a desinformação.',
      recommendedFeature: 'Lupa Forense 20x & Dossiê Criptográfico SHA-256',
      example: 'Verificação de montagens em imagens de satélite ou desastres com metabusca reversa simultânea em 4 motores (Google, Yandex, Bing, TinEye).',
      benefit: 'Gera laudos probatórios com assinatura de hash e carimbo de tempo invioláveis para ancorar matérias jornalísticas.',
      icon: ShieldCheck,
      metrics: [
        { label: 'Magnifier Óptico', value: '20x' },
        { label: 'Custódia Digital', value: 'SHA-256' },
        { label: 'Motores Integrados', value: '4 Buscadores' },
      ],
    },
    {
      id: 'academic',
      title: 'Pesquisa Acadêmica & Curadoria Científica',
      userType: 'Pesquisadores, Doutorandos & Professores',
      primaryNeed: 'Coleta rápida de gráficos, infográficos e figuras com referência bibliográfica padronizada para dissertações.',
      recommendedFeature: 'Nexus Quotes (Citações ABNT NBR 6023, APA e CSL-JSON)',
      example: 'Captura de diagramas em artigos de divulgação científica com conversão instantânea de metadados para importação no Zotero e Mendeley.',
      benefit: 'Elimina transcrições manuais e evita erros de citação acadêmica em publicações formais.',
      icon: BookOpen,
      metrics: [
        { label: 'Geração de Citação', value: '1 Clique' },
        { label: 'Compatibilidade', value: 'CSL-JSON' },
        { label: 'Erros de Digitação', value: 'Zero' },
      ],
    },
    {
      id: 'dev',
      title: 'Engenharia de Frontend & UI/UX Design',
      userType: 'Desenvolvedores React & Designers de Interfaces',
      primaryNeed: 'Higienização de vetores SVG brutos da web e extração de tokens visuais sem poluição de código.',
      recommendedFeature: 'SVGO Optimizer & Tradutor Tailwind CSS v4',
      example: 'Inspeção de ícones em páginas de concorrentes para obter código JSX limpo e valores computados em HEX/HSL.',
      benefit: 'Reduz o peso de vetores em mais de 60% e entrega componentes funcionais prontos para o repositório.',
      icon: Code,
      metrics: [
        { label: 'Redução de Peso SVG', value: '-65%' },
        { label: 'Sintaxe Gerada', value: 'Tailwind v4' },
        { label: 'Exportação', value: 'React JSX' },
      ],
    },
    {
      id: 'creators',
      title: 'Criadores de Conteúdo & Treinamento de IA',
      userType: 'Engenheiros de IA Generativa & Curadores de Mídia',
      primaryNeed: 'Download em massa de datasets limpos de imagens e vídeos com legendagem para fine-tuning de modelos neurais.',
      recommendedFeature: 'Deep Miner & Compactação ZIP em Memória',
      example: 'Coleta de centenas de amostras de referências artísticas em feeds infinitos sem disparar bloqueios anti-download do navegador.',
      benefit: 'Economiza dias de raspagem manual e gera pacotes compactados diretamente na RAM do cliente.',
      icon: Cpu,
      metrics: [
        { label: 'Velocidade ZIP', value: '4.2s / 50 itens' },
        { label: 'Processamento', value: '100% Local' },
        { label: 'Formatos Suportados', value: 'JPG, PNG, WebP' },
      ],
    },
  ];

  const current = useCases[activeTab];
  const CurrentIcon = current.icon;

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
            Onde e Para Quem Usar
          </div>

          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold font-display tracking-tight leading-[1.15]">
            Projetado para fluxos de trabalho que exigem rigor.
          </h2>

          <p className={`text-base sm:text-lg leading-relaxed ${
            isDark ? 'text-neutral-400' : 'text-neutral-600'
          }`}>
            Identifique como o Nexus Extractor se integra exatamente às demandas específicas da sua disciplina profissional.
          </p>
        </div>

        {/* Abas de Perfis */}
        <div className={`grid grid-cols-2 lg:grid-cols-4 gap-2 mb-8 p-1.5 rounded-xl border ${
          isDark ? 'bg-neutral-900/60 border-neutral-800' : 'bg-neutral-100 border-neutral-200'
        }`}>
          {useCases.map((uc, idx) => {
            const Icon = uc.icon;
            const isActive = activeTab === idx;
            return (
              <button
                key={uc.id}
                onClick={() => setActiveTab(idx)}
                className={`py-3 px-4 rounded-lg text-left transition-all text-xs font-mono font-medium flex items-center gap-2.5 ${
                  isActive
                    ? isDark
                      ? 'bg-neutral-800 text-white shadow-sm border border-neutral-700'
                      : 'bg-white text-black shadow-sm border border-neutral-300'
                    : isDark
                      ? 'text-neutral-400 hover:text-neutral-200'
                      : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{uc.title.split(' ')[0]} {uc.title.split(' ')[1]}</span>
              </button>
            );
          })}
        </div>

        {/* Card do Perfil Ativo */}
        <div className={`p-8 sm:p-10 rounded-2xl border transition-all ${
          isDark ? 'bg-neutral-900/40 border-neutral-800' : 'bg-neutral-50 border-neutral-200'
        }`}>
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-8 border-b border-neutral-200 dark:border-neutral-800 mb-8">
            <div className="flex items-center gap-4">
              <div className={`w-12 h-12 rounded-xl flex items-center justify-center border ${
                isDark ? 'bg-neutral-900 border-neutral-700 text-neutral-200' : 'bg-white border-neutral-300 text-neutral-800'
              }`}>
                <CurrentIcon className="w-6 h-6" />
              </div>
              <div>
                <span className="text-xs font-mono uppercase tracking-wider text-neutral-500 block mb-1">
                  Perfil de Usuário: {current.userType}
                </span>
                <h3 className="text-2xl font-bold font-display tracking-tight">
                  {current.title}
                </h3>
              </div>
            </div>

            {/* Métricas do Perfil */}
            <div className="flex flex-wrap items-center gap-3">
              {current.metrics.map((m, idx) => (
                <div 
                  key={idx}
                  className={`px-3 py-2 rounded-lg border text-center font-mono ${
                    isDark ? 'bg-neutral-950 border-neutral-800' : 'bg-white border-neutral-200'
                  }`}
                >
                  <div className="text-xs font-bold text-neutral-900 dark:text-neutral-100">
                    {m.value}
                  </div>
                  <div className="text-[10px] text-neutral-500 uppercase">
                    {m.label}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Grid de Detalhes: Necessidade, Recurso, Exemplo e Benefício */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">
            <div className="space-y-2">
              <div className="text-xs font-mono uppercase font-bold text-neutral-500 tracking-wider">
                Necessidade Central
              </div>
              <p className={`text-sm leading-relaxed ${isDark ? 'text-neutral-300' : 'text-neutral-700'}`}>
                {current.primaryNeed}
              </p>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-mono uppercase font-bold text-neutral-500 tracking-wider">
                Recurso Chave Recomendado
              </div>
              <p className={`text-sm leading-relaxed ${isDark ? 'text-neutral-300' : 'text-neutral-700'}`}>
                {current.recommendedFeature}
              </p>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-mono uppercase font-bold text-neutral-500 tracking-wider">
                Exemplo Prático de Utilização
              </div>
              <p className={`text-sm leading-relaxed ${isDark ? 'text-neutral-300' : 'text-neutral-700'}`}>
                {current.example}
              </p>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-mono uppercase font-bold text-neutral-500 tracking-wider">
                Benefício Concreto Obtido
              </div>
              <p className={`text-sm leading-relaxed font-medium ${isDark ? 'text-white' : 'text-black'}`}>
                {current.benefit}
              </p>
            </div>
          </div>

          {/* Chamada de Ação do Perfil */}
          <div className="pt-6 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
            <span className="text-xs font-mono text-neutral-500">
              Pronto para testar este perfil no simulador?
            </span>
            {onNavigateToSimulator && (
              <button
                onClick={onNavigateToSimulator}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-mono font-medium border transition-all ${
                  isDark 
                    ? 'bg-neutral-100 text-black border-neutral-100 hover:bg-white' 
                    : 'bg-neutral-900 text-white border-neutral-900 hover:bg-black'
                }`}
              >
                <span>Carregar Cenário no Laboratório</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
