import React from 'react';
import { 
  Layers, Smartphone, Target, Bot, Archive, ShieldCheck, 
  Sparkles, Maximize2, Filter, Eye, Cpu, Zap, Code, Database, Terminal 
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface FeaturesSectionProps {
  id?: string;
}

export const FeaturesSection: React.FC<FeaturesSectionProps> = ({ id = 'features' }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const features = [
    {
      icon: Terminal,
      title: 'Paleta de Comandos (⌘K)',
      tag: 'Produtividade v8.0',
      description: 'Navegação sem mouse inspirada em Raycast e Linear. Pressione ⌘K ou Ctrl+K para alternar entre perfis, filtrar formatos, disparar deduplicações e exportar lotes instantaneamente.',
    },
    {
      icon: Eye,
      title: 'Inspector Unificado (Adaptive Sheet)',
      tag: 'UX Raycast',
      description: 'Painel lateral dinâmico que consolida ferramentas para Desenvolvedores (SVGO e Tailwind), Artistas (HEX/HSL e Prompts), Pesquisadores (SHA-256 e Metabusca) e Usuários.',
    },
    {
      icon: Sparkles,
      title: 'Deduplicação Visual por pHash',
      tag: 'Inteligência',
      description: 'Algoritmo de hash perceptual de 64 bits que detecta variações de dimensão da mesma imagem ou avatares repetidos em feeds longos, fundindo redundâncias com zero perda de dados.',
    },
    {
      icon: Code,
      title: 'SVGO & Tailwind CSS v4 Computado',
      tag: 'Dev Tools',
      description: 'Limpeza vetorial em tempo real para ícones do Figma/Illustrator com geração de componentes React JSX e tradução de estilos computados em classes do Tailwind CSS v4.',
    },
    {
      icon: ShieldCheck,
      title: 'Custódia Forense SHA-256 & OSINT',
      tag: 'Pesquisa Forense',
      description: 'Geração imediata de hash criptográfico SHA-256 para cada ativo web, acompanhado de relatórios probatórios em Markdown e metabusca reversa integrada nos 4 maiores buscadores.',
    },
    {
      icon: Cpu,
      title: 'IA Multimodal & Datasets LoRA',
      tag: 'LLMOps Gemini',
      description: 'Pipelines estruturados para Image-to-Prompt (Midjourney v6 e Flux.1) e geração automática de pares de legenda (.txt) para fine-tuning e treinamento de modelos neurais.',
    },
    {
      icon: Smartphone,
      title: 'Modo Feed (TikTok Snap Scroll)',
      tag: 'Visualização',
      description: 'Navegue pelas mídias com rolagem vertical suave que trava exatamente no centro da tela. Vídeos dão play automático via Intersection Observer e contam com controle de volume nativo.',
    },
    {
      icon: Archive,
      title: 'Download em Lote com ZIP em Memória',
      tag: 'Performance MV3',
      description: 'Compactação assíncrona que não trava o navegador e não dispara dezenas de pop-ups. Opção integrada de conversão WebP para PNG/JPG sem perda de fidelidade.',
    },
    {
      icon: Target,
      title: 'Botão "Espiar" (Track Origin)',
      tag: 'Exclusivo Nexus',
      description: 'Toda mídia salva a coordenada exata de onde nasceu na página. Clique no botão de alvo para o site rolar suavemente até o post original e destacar o item com um halo neon pulsante.',
    },
    {
      icon: Bot,
      title: 'Deep Miner Cirúrgico & Seguro',
      tag: 'Automação',
      description: 'Varre a página em segundo plano procurando por botões como "Ver mais", "Mostrar comentários" e "Carregar mais". Possui trava inteligente para não navegar para fora da página.',
    },
    {
      icon: Filter,
      title: 'Filtros Proporcionais & Canal Alfa',
      tag: 'Precisão',
      description: 'Filtre mídias por aspecto geométrico (1:1, 9:16, 16:9) ou selecione exclusivamente arquivos com transparência real (canal alfa), descartando fundos opacos e lixo visual.',
    },
    {
      icon: Layers,
      title: 'Blindagem Total contra CSS do Site',
      tag: 'Engenharia',
      description: 'Layout isolado por regras estritas e Shadow DOM, garantindo que temas e estilos agressivos de páginas terceiras nunca distorçam os controles nem quebrem a interface.',
    },
  ];

  return (
    <section id={id} className={`py-24 border-b transition-colors duration-300 ${
      isDark ? 'bg-neutral-950 border-neutral-800' : 'bg-white border-neutral-200'
    }`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-20">
          <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-mono font-medium mb-6 ${
            isDark ? 'bg-neutral-900 border-neutral-800 text-neutral-300' : 'bg-neutral-50 border-neutral-200 text-neutral-600'
          }`}>
            <Zap className="w-3.5 h-3.5" />
            <span>Engenharia de Ponta a Ponta</span>
          </div>
          <h2 className={`font-display text-4xl sm:text-5xl font-bold tracking-tight mb-6 ${
            isDark ? 'text-neutral-50' : 'text-neutral-900'
          }`}>
            Projetado para Resolver Cada Gargalo da Web
          </h2>
          <p className={`text-lg leading-relaxed ${
            isDark ? 'text-neutral-400' : 'text-neutral-600'
          }`}>
            De sites com virtual scroll a carrosséis de produtos em e-commerce, o Nexus Extractor foi lapidado para extrair mídias sem falhas.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          {features.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={idx}
                className={`p-6 rounded-2xl border transition-all duration-300 group flex flex-col justify-between ${
                  isDark 
                    ? 'bg-neutral-900 border-neutral-800 hover:border-neutral-600' 
                    : 'bg-neutral-50 border-neutral-200 hover:border-neutral-400'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-6">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center transition-transform group-hover:scale-105 ${
                      isDark ? 'bg-neutral-950 border border-neutral-800' : 'bg-white border border-neutral-200'
                    }`}>
                      <Icon className={`w-5 h-5 ${isDark ? 'text-neutral-300' : 'text-neutral-700'}`} />
                    </div>
                    <span className={`text-[10px] font-mono tracking-widest uppercase px-2 py-0.5 rounded border ${
                      isDark ? 'bg-neutral-950 border-neutral-800 text-neutral-500' : 'bg-white border-neutral-200 text-neutral-500'
                    }`}>
                      {item.tag}
                    </span>
                  </div>

                  <h3 className={`font-bold text-lg mb-3 transition-colors ${
                    isDark ? 'text-neutral-200 group-hover:text-white' : 'text-neutral-800 group-hover:text-black'
                  }`}>
                    {item.title}
                  </h3>
                  <p className={`text-sm leading-relaxed ${
                    isDark ? 'text-neutral-500' : 'text-neutral-600'
                  }`}>
                    {item.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
