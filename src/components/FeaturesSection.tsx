import React, { useState } from 'react';
import { 
  Terminal, Eye, Sparkles, Code, ShieldCheck, Cpu, 
  Smartphone, Archive, Target, Bot, Filter, Layers, 
  CheckCircle2, ArrowUpRight 
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface FeaturesSectionProps {
  id?: string;
}

export const FeaturesSection: React.FC<FeaturesSectionProps> = ({ id = 'features' }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [activeCategory, setActiveCategory] = useState<'all' | 'capture' | 'forensic' | 'dev' | 'export'>('all');

  const categories = [
    { id: 'all', label: 'Todos os Recursos' },
    { id: 'capture', label: 'Captura & Mineração' },
    { id: 'forensic', label: 'Perícia & Análise' },
    { id: 'dev', label: 'Desenvolvimento & UI' },
    { id: 'export', label: 'Exportação & Lote' },
  ];

  const features = [
    {
      icon: Terminal,
      category: 'dev',
      categoryLabel: 'Produtividade',
      title: 'Paleta de Comandos Universal',
      shortcut: '⌘K / Ctrl+K',
      description: 'Navegação sem mouse inspirada em Raycast e Linear. Alterne modos de exibição, filtre formatos de arquivo e execute tarefas em alta velocidade.',
      benefit: 'Elimina cliques repetitivos e acelera o fluxo de trabalho diário em mais de 70%.',
    },
    {
      icon: Eye,
      category: 'forensic',
      categoryLabel: 'Perícia Óptica',
      title: 'Lupa Forense de até 20x (2000%)',
      shortcut: 'Lightbox 20x',
      description: 'Motor de ampliação com interpolação de vizinho mais próximo para examinar micro-pixels sem suavização artificial indesejada.',
      benefit: 'Permite identificar artefatos de compressão, descontinuidades de IA generativa e montagens com facilidade.',
    },
    {
      icon: ShieldCheck,
      category: 'forensic',
      categoryLabel: 'Cadeia de Custódia',
      title: 'Hash Criptográfico SHA-256',
      shortcut: 'SHA-256 Local',
      description: 'Cálculo de assinatura criptográfica inviolável computada diretamente no cliente antes de qualquer modificação de arquivo.',
      benefit: 'Garante autenticidade probatória indispensável para jornalismo de dados e processos jurídicos.',
    },
    {
      icon: Code,
      category: 'dev',
      categoryLabel: 'Engenharia Frontend',
      title: 'Otimização SVGO & Tailwind v4',
      shortcut: 'SVG para JSX',
      description: 'Limpeza automática de metadados inúteis do Figma e Illustrator, com tradução de estilos computados para classes Tailwind CSS v4.',
      benefit: 'Vetores até 65% mais leves e componentes React prontos para uso em produção.',
    },
    {
      icon: Sparkles,
      category: 'capture',
      categoryLabel: 'Inteligência Visual',
      title: 'Deduplicação por pHash (64-bit)',
      shortcut: 'Perceptual Hash',
      description: 'Algoritmo de hash perceptual que agrupa imagens idênticas em diferentes resoluções ou avatares repetidos em comentários longos.',
      benefit: 'Elimina redundância em feeds densos, mantendo apenas a melhor versão de cada ativo.',
    },
    {
      icon: Archive,
      category: 'export',
      categoryLabel: 'Performance MV3',
      title: 'Compactação ZIP em Memória RAM',
      shortcut: 'Exportação Limpa',
      description: 'Agregação assíncrona de dezenas de mídias em um único container ZIP gerado no navegador, sem disparar bloqueadores de pop-up.',
      benefit: 'Baixe 50 imagens de uma só vez em menos de 5 segundos com zero sobrecarga no sistema.',
    },
    {
      icon: Target,
      category: 'capture',
      categoryLabel: 'Navegação Reversa',
      title: 'Rastreamento de Origem ("Espiar")',
      shortcut: 'Salto DOM',
      description: 'Cada mídia retém a coordenada geométrica do elemento pai na página original. O botão de alvo rola o site até o local exato com realce visual.',
      benefit: 'Permite conferir o contexto de publicação da imagem sem precisar procurar manualmente no feed.',
    },
    {
      icon: Bot,
      category: 'capture',
      categoryLabel: 'Automação Segura',
      title: 'Deep Miner com Trava de Domínio',
      shortcut: 'Mineração Contínua',
      description: 'Expansão automática de seções colapsadas ("Ver mais comentários", "Carregar mais") com proteção estrita para não navegar para fora da página.',
      benefit: 'Desenterra anexos, GIFs e fotos em respostas sem risco de redirecionamentos indesejados.',
    },
    {
      icon: Smartphone,
      category: 'capture',
      categoryLabel: 'Experiência de Uso',
      title: 'Modo Feed com Snap Scroll Centralizado',
      shortcut: 'TikTok Style Scroll',
      description: 'Visualização vertical contínua com ancoragem automática de tela e reprodução inteligente de vídeos via Intersection Observer.',
      benefit: 'Inspeção rápida de mídias dinâmicas com controles nativos de volume e tela cheia.',
    },
    {
      icon: Filter,
      category: 'capture',
      categoryLabel: 'Filtragem Geométrica',
      title: 'Filtro de Proporção & Canal Alfa',
      shortcut: '1:1 · 16:9 · 9:16',
      description: 'Segregação instantânea de arquivos por proporção geométrica ou detecção exclusiva de imagens com fundo transparente real (PNG/WebP alfa).',
      benefit: 'Descarte imediato de banners de publicidade e foco nos formatos de interesse.',
    },
    {
      icon: Layers,
      category: 'dev',
      categoryLabel: 'Arquitetura',
      title: 'Isolamento Estrito contra CSS Hospedeiro',
      shortcut: 'Zero Conflito',
      description: 'A interface flutuante opera com regras de isolamento CSS estritas, garantindo que o estilo de nenhum site terceiro distorça seus botões.',
      benefit: 'Apresentação consistente e previsível em 100% dos portais da web.',
    },
    {
      icon: Cpu,
      category: 'forensic',
      categoryLabel: 'Pesquisa Acadêmica',
      title: 'Nexus Quotes (Citações ABNT & APA)',
      shortcut: 'ABNT NBR 6023',
      description: 'Geração automática de referências bibliográficas formatadas para Zotero, Mendeley e teses a partir dos metadados semânticos do artigo.',
      benefit: 'Economiza tempo na redação de trabalhos científicos e garante conformidade com as normas.',
    },
  ];

  const filteredFeatures = activeCategory === 'all' 
    ? features 
    : features.filter(f => f.category === activeCategory);

  return (
    <section 
      id={id} 
      className={`py-28 border-b transition-colors duration-200 ${
        isDark ? 'bg-neutral-950 border-neutral-850 text-neutral-100' : 'bg-white border-neutral-200 text-neutral-900'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Cabeçalho */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
          <div className="max-w-2xl space-y-4">
            <div className={`inline-block px-3 py-1 text-xs font-mono tracking-wider uppercase border rounded-md ${
              isDark 
                ? 'bg-neutral-900 border-neutral-800 text-neutral-400' 
                : 'bg-neutral-100 border-neutral-300 text-neutral-600'
            }`}>
              Catálogo de Recursos
            </div>

            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold font-display tracking-tight leading-[1.15]">
              Recursos de engenharia construídos com propósito.
            </h2>

            <p className={`text-base leading-relaxed ${
              isDark ? 'text-neutral-400' : 'text-neutral-600'
            }`}>
              Cada funcionalidade foi lapidada para resolver um gargalo específico na manipulação, inspeção e preservação de mídias web.
            </p>
          </div>

          {/* Filtro de Categorias */}
          <div className={`flex flex-wrap gap-1.5 p-1.5 rounded-xl border ${
            isDark ? 'bg-neutral-900/60 border-neutral-800' : 'bg-neutral-100 border-neutral-200'
          }`}>
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id as any)}
                className={`py-1.5 px-3 rounded-lg text-xs font-mono font-medium transition-all ${
                  activeCategory === cat.id
                    ? isDark
                      ? 'bg-neutral-800 text-white border border-neutral-700 shadow-sm'
                      : 'bg-white text-black border border-neutral-300 shadow-sm'
                    : isDark
                      ? 'text-neutral-400 hover:text-neutral-200'
                      : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {/* Grade de Recursos */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredFeatures.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={idx}
                className={`p-6 rounded-xl border transition-all flex flex-col justify-between ${
                  isDark 
                    ? 'bg-neutral-900/40 border-neutral-800 hover:border-neutral-700 hover:bg-neutral-900/70' 
                    : 'bg-neutral-50 border-neutral-200 hover:border-neutral-400 hover:bg-white'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center border ${
                      isDark ? 'bg-neutral-950 border-neutral-800 text-neutral-300' : 'bg-white border-neutral-300 text-neutral-700'
                    }`}>
                      <Icon className="w-4 h-4" />
                    </div>

                    <span className={`text-[11px] font-mono px-2 py-0.5 rounded border ${
                      isDark ? 'bg-neutral-950 border-neutral-800 text-neutral-400' : 'bg-white border-neutral-300 text-neutral-600'
                    }`}>
                      {item.shortcut}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-500 block mb-1">
                      {item.categoryLabel}
                    </span>
                    <h3 className="font-display font-semibold text-base sm:text-lg">
                      {item.title}
                    </h3>
                  </div>

                  <p className={`text-xs sm:text-sm leading-relaxed ${
                    isDark ? 'text-neutral-400' : 'text-neutral-600'
                  }`}>
                    {item.description}
                  </p>
                </div>

                <div className="mt-6 pt-4 border-t border-neutral-200/50 dark:border-neutral-800/60">
                  <div className="text-xs font-mono text-neutral-500">
                    <span className="font-semibold text-neutral-700 dark:text-neutral-300 mr-1">
                      Benefício:
                    </span>
                    {item.benefit}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
