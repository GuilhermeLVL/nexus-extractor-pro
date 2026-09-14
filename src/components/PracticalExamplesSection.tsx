import React, { useState } from 'react';
import { 
  ShieldCheck, BookOpen, Code, Layers, CheckCircle2, 
  ArrowRight, Copy, Check, Eye, Download 
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface PracticalExamplesSectionProps {
  id?: string;
  onNavigateToSimulator?: () => void;
}

export const PracticalExamplesSection: React.FC<PracticalExamplesSectionProps> = ({
  id = 'practical-examples',
  onNavigateToSimulator,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [activeExampleIndex, setActiveExampleIndex] = useState<number>(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const examples = [
    {
      id: 'ex-osint',
      title: 'Auditoria de Imagem em Investigação Jornalística',
      category: 'Perícia Forense & Cadeia de Custódia',
      icon: ShieldCheck,
      context: 'Um jornalista investigativo recebe uma imagem veiculada em rede social alegando conter provas sobre um incidente recente, porém a imagem foi redimensionada e os metadados EXIF foram eliminados pela plataforma anfitriã.',
      problem: 'O botão direito está bloqueado na página e o arquivo exibido no feed é uma miniatura WebP de baixa fidelidade, incapaz de revelar micro-artefatos de edição ou difusão de inteligência artificial.',
      action: 'O pesquisador utiliza o Nexus Extractor para recuperar a URL da imagem matriz descompactada no Shadow DOM, aciona a Lupa Forense com zoom de 1600%, aplica o filtro monocromático de realce de bordas e computa o hash criptográfico SHA-256 local.',
      result: 'Identificação de inconsistências estruturais nos pixels de iluminação e geração imediata de um laudo probatório em Markdown com assinatura criptográfica para publicação ética.',
      featureUsed: 'Lupa Forense 20x & Dossiê Criptográfico SHA-256',
      codeSnippet: `Arquivo: documento_pericial_evidencia_402.png\nDimensões: 3840x2160px (Resolução Nativa sem Compressão)\nHash SHA-256: 4e0f16d3f23b7a5a8e312b91c841e2bfd60920420b98f24b22c07bf285f2694b\nCustódia: Autenticada sem envio de dados externos`,
    },
    {
      id: 'ex-academic',
      title: 'Curadoria Bibliográfica para Artigo e Tese Acadêmica',
      category: 'Pesquisa & Ciência Aberta',
      icon: BookOpen,
      context: 'Um pesquisador de doutorado está coletando gráficos e diagramas comparativos publicados em portais científicos para compor a fundamentação teórica de sua dissertação.',
      problem: 'A transcrição manual de autores, títulos, datas e URLs de acesso consome horas e gera erros de digitação recorrentes na formatação de normas bibliográficas rígidas.',
      action: 'Ao inspecionar o gráfico com o Nexus Quotes, o extrator lê os nós semânticos de autor e publicação no DOM e gera a referência instantaneamente nos formatos ABNT NBR 6023, APA 7ª Edição e CSL-JSON.',
      result: 'Importação direta do arquivo .csl.json no Zotero e Mendeley sem digitação manual e com garantia de registro da data de acesso.',
      featureUsed: 'Nexus Quotes (Citações ABNT NBR 6023 & CSL-JSON)',
      codeSnippet: `SANTOS, Marina. Mapeamento geoespacial de dados meteorológicos. Pulse Science, 2026.\nDisponível em: <https://pulse.social/@marina_creative/status/post-1>.\nAcesso em: 13 set. 2026.`,
    },
    {
      id: 'ex-frontend',
      title: 'Higienização de Ícones SVG e Conversão para Tailwind',
      category: 'Engenharia de Frontend & UI/UX',
      icon: Code,
      context: 'Um desenvolvedor precisa incorporar um conjunto de ilustrações vetoriais encontradas em um repositório web para uma nova interface desenhada no Figma.',
      problem: 'O código SVG bruto do site possui dezenas de metadados desnecessários do Illustrator, estilos embutidos conflitantes e IDs duplicados que quebram o CSS global da aplicação React.',
      action: 'O desenvolvedor seleciona o vetor no Nexus Inspector, processa o arquivo pelo SVGO em tempo real, extrai a paleta de cores dominante e converte o layout para classes de utilitário Tailwind CSS v4.',
      result: 'Redução de 68% no tamanho do arquivo vetorial e código JSX tipado pronto para colagem direta no projeto.',
      featureUsed: 'SVGO Optimizer & Tailwind CSS v4 Generator',
      codeSnippet: `export const IconAnalytics = () => (\n  <svg viewBox="0 0 24 24" className="w-5 h-5 text-neutral-900 dark:text-neutral-100" fill="none" stroke="currentColor" strokeWidth={1.5}>\n    <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75Z" />\n  </svg>\n);`,
    },
    {
      id: 'ex-bulk',
      title: 'Extração Contínua em Feed com Rolagem Virtual',
      category: 'Extração em Lote & Desempenho',
      icon: Layers,
      context: 'Um gestor de ativos digitais precisa catalogar todas as imagens de um catálogo com mais de 80 produtos em uma página que utiliza virtualização de lista (onde imagens somem da memória ao rolar).',
      problem: 'A tentativa de salvar arquivo por arquivo levaria mais de uma hora e o navegador dispararia bloqueios de múltiplos downloads simultâneos.',
      action: 'O usuário ativa o Deep Miner para navegar com rolagem suave controlada, acumulando todos os nós em memória, aplica o filtro de proporção 1:1 e clica em "Baixar Lote ZIP".',
      result: 'Um único arquivo compactado .ZIP é gerado diretamente na memória RAM do computador em menos de 4 segundos, preservando a nomenclatura original.',
      featureUsed: 'Deep Miner & Compactação ZIP em Memória',
      codeSnippet: `Pacote: catalogo_completo_ativos_2026.zip\nQuantidade de arquivos: 84 mídias selecionadas\nTaxa de conversão: WebP -> PNG sem perdas\nTempo total de processamento: 3.8s`,
    },
  ];

  const current = examples[activeExampleIndex];
  const CurrentIcon = current.icon;

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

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
            Exemplos Práticos
          </div>

          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold font-display tracking-tight leading-[1.15]">
            Situações reais onde o método manual falha.
          </h2>

          <p className={`text-base sm:text-lg leading-relaxed ${
            isDark ? 'text-neutral-400' : 'text-neutral-600'
          }`}>
            Casos concretos documentando o contexto, o obstáculo técnico, a intervenção executada e o resultado final obtido.
          </p>
        </div>

        {/* Abas Superiores de Seleção de Exemplo */}
        <div className={`grid grid-cols-2 md:grid-cols-4 gap-2 mb-8 p-1.5 rounded-xl border ${
          isDark ? 'bg-neutral-900/60 border-neutral-800' : 'bg-neutral-100 border-neutral-200'
        }`}>
          {examples.map((ex, idx) => (
            <button
              key={ex.id}
              onClick={() => setActiveExampleIndex(idx)}
              className={`py-3 px-4 rounded-lg text-left transition-all text-xs font-mono font-medium flex items-center gap-2.5 ${
                activeExampleIndex === idx
                  ? isDark
                    ? 'bg-neutral-800 text-white shadow-sm border border-neutral-700'
                    : 'bg-white text-black shadow-sm border border-neutral-300'
                  : isDark
                    ? 'text-neutral-400 hover:text-neutral-200'
                    : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              <span className="font-bold opacity-60">0{idx + 1}.</span>
              <span className="truncate">{ex.title.split(' ')[0]} {ex.title.split(' ')[1]}</span>
            </button>
          ))}
        </div>

        {/* Painel do Exemplo Selecionado */}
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
                  {current.category}
                </span>
                <h3 className="text-2xl font-bold font-display tracking-tight">
                  {current.title}
                </h3>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className={`text-xs font-mono px-3 py-1.5 rounded border ${
                isDark ? 'bg-neutral-950 border-neutral-800 text-neutral-400' : 'bg-white border-neutral-300 text-neutral-600'
              }`}>
                Recurso: {current.featureUsed}
              </span>
            </div>
          </div>

          {/* Grid de 4 Etapas: Contexto, Problema, Ação, Resultado */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">
            <div className="space-y-2">
              <div className="text-xs font-mono uppercase font-bold text-neutral-500 tracking-wider">
                1. Contexto de Trabalho
              </div>
              <p className={`text-sm leading-relaxed ${isDark ? 'text-neutral-300' : 'text-neutral-700'}`}>
                {current.context}
              </p>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-mono uppercase font-bold text-neutral-500 tracking-wider">
                2. Obstáculo Técnico
              </div>
              <p className={`text-sm leading-relaxed ${isDark ? 'text-neutral-300' : 'text-neutral-700'}`}>
                {current.problem}
              </p>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-mono uppercase font-bold text-neutral-500 tracking-wider">
                3. Intervenção do Nexus
              </div>
              <p className={`text-sm leading-relaxed ${isDark ? 'text-neutral-300' : 'text-neutral-700'}`}>
                {current.action}
              </p>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-mono uppercase font-bold text-neutral-500 tracking-wider">
                4. Resultado Concreto
              </div>
              <p className={`text-sm leading-relaxed font-medium ${isDark ? 'text-white' : 'text-black'}`}>
                {current.result}
              </p>
            </div>
          </div>

          {/* Saída Real do Resultado */}
          <div className="space-y-2 pt-4 border-t border-neutral-200 dark:border-neutral-800">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-medium text-neutral-500">
                Saída Gerada pelo Nexus:
              </span>
              <button
                onClick={() => handleCopy(current.codeSnippet, current.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-mono border transition-all ${
                  isDark ? 'bg-neutral-950 border-neutral-800 hover:bg-neutral-800 text-neutral-300' : 'bg-white border-neutral-300 hover:bg-neutral-100 text-neutral-700'
                }`}
              >
                {copiedId === current.id ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar Amostra</span>
                  </>
                )}
              </button>
            </div>

            <div className={`p-4 rounded-xl font-mono text-xs border overflow-x-auto ${
              isDark ? 'bg-neutral-950 border-neutral-800 text-neutral-300' : 'bg-white border-neutral-200 text-neutral-800'
            }`}>
              <pre className="whitespace-pre-wrap">{current.codeSnippet}</pre>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
