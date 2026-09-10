import React from 'react';
import { 
  Layers, Smartphone, Target, Bot, Archive, ShieldCheck, 
  Sparkles, Maximize2, Filter, Eye, Cpu, Zap, Code, Database 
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
      icon: Smartphone,
      title: 'Modo Feed (TikTok Snap Scroll)',
      tag: 'Inovação v6.0',
      description: 'Navegue pelas mídias com rolagem vertical suave que trava exatamente no centro da tela. Vídeos dão play automático via Intersection Observer e contam com controle de volume nativo.',
    },
    {
      icon: Layers,
      title: 'Modo Galeria com Zoom Dinâmico',
      tag: 'Produtividade',
      description: 'Visão panorâmica em grade de cards. Ajuste o tamanho das miniaturas de 90px a 280px com slider em tempo real, passe o mouse para testar vídeos e selecione com caixas de marcação rápida.',
    },
    {
      icon: Target,
      title: 'Botão "Espiar" (Track Origin)',
      tag: 'Exclusivo Nexus',
      description: 'Toda mídia salva a coordenada exata de onde nasceu na página. Clique no botão de alvo para o site rolar suavemente até o post original e destacar a imagem com um halo neon pulsante.',
    },
    {
      icon: Bot,
      title: 'Deep Miner Cirúrgico & Seguro',
      tag: 'Automação',
      description: 'Varre a página em segundo plano procurando por botões como "Ver mais", "Mostrar comentários" e "Carregar mais". Possui trava inteligente de rota para não navegar acidentalmente para fora da página.',
    },
    {
      icon: Archive,
      title: 'Download em Lote com ZIP',
      tag: 'Performance',
      description: 'Esqueça o navegador abrindo 80 janelas de download. O Nexus empacota todas as mídias selecionadas em um único arquivo .zip organizado com relatório JSON de metadados.',
    },
    {
      icon: Code,
      title: 'Exportação para Desenvolvedores',
      tag: 'API Ready',
      description: 'Gere payloads JSON estruturados com metadados (alt, url, dimensões, IA tags) ou scripts bash .sh com comandos cURL para download automatizado no seu backend.',
    },
    {
      icon: Filter,
      title: 'Filtro Sniper de Resolução',
      tag: 'Qualidade',
      description: 'Defina a régua de tamanho mínimo em pixels. O robô ignora sumariamente botões, avatares de 30px, favicons e pixels invisíveis de rastreamento de anunciantes.',
    },
    {
      icon: Database,
      title: 'Integração via Webhook',
      tag: 'Automação',
      description: 'Configure URLs de Webhook no painel do Nexus para receber payloads em tempo real (HTTP POST) à medida que novas mídias são mineradas em uma página web.',
    },
    {
      icon: Maximize2,
      title: 'Lightbox Modo Cinema PRO',
      tag: 'Visualização',
      description: 'Abra qualquer foto ou vídeo em tela cheia com fundo translúcido e navegue pela galeria inteira usando as setas do teclado (← e →) ou faça download em alta definição instantaneamente.',
    },
    {
      icon: ShieldCheck,
      title: 'Blindagem Total contra CSS do Site',
      tag: 'Engenharia',
      description: 'O layout do painel flutuante e do lightbox possui proteção rigorosa com regras !important e dimensões rígidas, impedindo que o CSS agressivo de redes sociais esmague os botões.',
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
