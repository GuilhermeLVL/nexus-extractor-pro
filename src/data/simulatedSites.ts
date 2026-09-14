import { SimulatedWebsite } from '../types';

export const SIMULATED_WEBSITES: SimulatedWebsite[] = [
  {
    id: 'social',
    name: 'Pulse Social (Estilo X / Instagram)',
    category: 'Feed Social & Comentários',
    iconName: 'Share2',
    description: 'Feed dinâmico com fotos de viagem, vídeos curtos, carrosséis e seções de comentários ocultas por botões "Ver mais".',
    posts: [
      {
        id: 'post-1',
        author: {
          name: 'Marina Santos',
          handle: '@marina_creative',
          avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
        },
        timeAgo: 'há 15 min',
        caption: 'Explorando as luzes do centro histórico ao entardecer. Arquitetura fascinante.',
        media: [
          {
            type: 'img',
            src: 'https://images.unsplash.com/photo-1513694203232-719a280e022f?w=1200&auto=format&fit=crop&q=80',
            alt: 'Arquitetura clássica com luz dourada ao entardecer',
            width: 1200,
            height: 800,
          },
        ],
        likes: 342,
        commentsCount: 24,
        commentsHidden: true,
        hiddenComments: [
          {
            author: 'Lucas Mendes',
            avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
            text: 'Que foto espetacular! Olha esse ângulo.',
            gifUrl: 'https://media.giphy.com/media/l0MYt5jPR6QX5pnqM/giphy.gif',
          },
          {
            author: 'Carla Rocha',
            avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80',
            text: 'Qual lente você usou nessa captura?',
          },
        ],
      },
      {
        id: 'post-re-dlss',
        author: {
          name: 'Gaming & Tech Insights',
          handle: '@digital_foundry_fan',
          avatar: 'https://images.unsplash.com/photo-1566492031773-4f4e44671857?w=150&auto=format&fit=crop&q=80',
        },
        timeAgo: 'há 10 min',
        caption: 'Comparativo gráfico: Reconstrução facial em Resident Evil Zero Remaster com DLSS 5 On vs Off. Olhem o nível de detalhe nos olhos da Rebecca Chambers!',
        media: [
          {
            type: 'img',
            src: 'https://images.unsplash.com/photo-1542751371-adc38448a05e?w=1200&auto=format&fit=crop&q=80',
            alt: 'Comparativo Rebecca Chambers Resident Evil Zero com DLSS 5 On',
            width: 1280,
            height: 720,
          },
        ],
        likes: 1840,
        commentsCount: 92,
        commentsHidden: true,
        hiddenComments: [
          {
            author: 'Leon Kennedy Fan',
            avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
            text: 'O jogo original do GameCube de 2002 já era lindo, mas o remaster com upscaling ficou absurdo!',
          },
        ],
      },
      {
        id: 'post-2',
        author: {
          name: 'Tech & Motion Studios',
          handle: '@motion_lab',
          avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
        },
        timeAgo: 'há 42 min',
        caption: 'Prévia da nossa nova simulação de iluminação 3D e renderização volumétrica em tempo real.',
        media: [
          {
            type: 'video',
            src: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
            alt: 'Vídeo demo de chamas e partículas em alta definição',
            width: 1280,
            height: 720,
          },
        ],
        likes: 819,
        commentsCount: 56,
        commentsHidden: true,
        hiddenComments: [
          {
            author: 'Eduardo Lima',
            avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80',
            text: 'Ficou surreal! O frame rate tá impecável.',
          },
          {
            author: 'Beatriz Silva',
            avatar: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=150&auto=format&fit=crop&q=80',
            text: 'Ansiosa pelo tutorial completo!',
            gifUrl: 'https://media.giphy.com/media/26AHONQ79FdWZhAI0/giphy.gif',
          },
        ],
      },
      {
        id: 'post-3',
        author: {
          name: 'Cyberpunk Aesthetic',
          handle: '@neon_dreams',
          avatar: 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=150&auto=format&fit=crop&q=80',
        },
        timeAgo: 'há 2 horas',
        caption: 'Noites de chuva em Neo-Tóquio. Reflexos de neon no asfalto molhado.',
        media: [
          {
            type: 'img',
            src: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?w=1200&auto=format&fit=crop&q=80',
            alt: 'Cidade futurista à noite com luzes neon e chuva',
            width: 1200,
            height: 900,
          },
          {
            type: 'img',
            src: 'https://images.unsplash.com/photo-1542751371-adc38448a05e?w=1200&auto=format&fit=crop&q=80',
            alt: 'Setup gamer com iluminação neon azul e ciano',
            width: 1200,
            height: 800,
          },
        ],
        likes: 1250,
        commentsCount: 88,
        commentsHidden: true,
        hiddenComments: [
          {
            author: 'Renato F.',
            avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&auto=format&fit=crop&q=80',
            text: 'Sensacional essa paleta de cores.',
          },
        ],
      },
      {
        id: 'post-4',
        author: {
          name: 'Natureza Selvagem',
          handle: '@wildplanet',
          avatar: 'https://images.unsplash.com/photo-1527980965255-d3b416303d12?w=150&auto=format&fit=crop&q=80',
        },
        timeAgo: 'há 3 horas',
        caption: 'Momento raro capturado na floresta nórdica. Olha a tranquilidade deste cervo.',
        media: [
          {
            type: 'video',
            src: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/friday.mp4',
            alt: 'Vídeo da natureza em movimento e paisagem verde',
            width: 1280,
            height: 720,
          },
          {
            type: 'img',
            src: 'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=1200&auto=format&fit=crop&q=80',
            alt: 'Montanhas com neblina matinal e árvores',
            width: 1200,
            height: 800,
          },
        ],
        likes: 2410,
        commentsCount: 104,
        commentsHidden: true,
        hiddenComments: [],
      },
    ],
  },
  {
    id: 'ecommerce',
    name: 'Aura Studio (E-Commerce & Vitrine)',
    category: 'Catálogo de Produtos & Carrosséis',
    iconName: 'ShoppingBag',
    description: 'Loja moderna de design e tecnologia com carrosséis de produtos, galerias com zoom e banners em background-image CSS.',
    posts: [
      {
        id: 'ecom-1',
        author: {
          name: 'Aura Official Store',
          handle: '@aura_design',
          avatar: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=150&auto=format&fit=crop&q=80',
        },
        timeAgo: 'Novo Lançamento',
        caption: 'Headphone Aura Horizon Pro — Cancelamento ativo de ruído, acabamento em titânio e áudio espacial imersivo.',
        media: [
          {
            type: 'img',
            src: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=1200&auto=format&fit=crop&q=80',
            alt: 'Fone de ouvido preto premium isolado em fundo suave',
            width: 1000,
            height: 1000,
          },
          {
            type: 'img',
            src: 'https://images.unsplash.com/photo-1484704849700-f032a568e944?w=1200&auto=format&fit=crop&q=80',
            alt: 'Headphone descansando em mesa de madeira clean',
            width: 1200,
            height: 800,
          },
        ],
        likes: 450,
        commentsCount: 31,
        commentsHidden: true,
        hiddenComments: [
          {
            author: 'Cliente Verificado',
            avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
            text: 'Comprei e a qualidade é impressionante! Entrega muito rápida.',
          },
        ],
      },
      {
        id: 'ecom-2',
        author: {
          name: 'Aura Living',
          handle: '@aura_minimal',
          avatar: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=150&auto=format&fit=crop&q=80',
        },
        timeAgo: 'Destaque da Semana',
        caption: 'Luminária de mesa escultórica com regulação tátil de intensidade e temperatura de cor quente.',
        media: [
          {
            type: 'img',
            src: 'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?w=1200&auto=format&fit=crop&q=80',
            alt: 'Luminária nórdica minimalista sobre aparador',
            width: 1000,
            height: 1200,
          },
        ],
        likes: 672,
        commentsCount: 15,
        commentsHidden: true,
        hiddenComments: [],
      },
      {
        id: 'ecom-3',
        author: {
          name: 'Aura Gadgets',
          handle: '@aura_gear',
          avatar: 'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=150&auto=format&fit=crop&q=80',
        },
        timeAgo: 'Destaque',
        caption: 'Smartwatch Titan Series X com display OLED sapphire e rastreamento biométrico em tempo real.',
        media: [
          {
            type: 'img',
            src: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=1200&auto=format&fit=crop&q=80',
            alt: 'Relógio inteligente branco moderno sobre fundo cinza minimalista',
            width: 1200,
            height: 900,
          },
          {
            type: 'video',
            src: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
            alt: 'Apresentação em vídeo do produto',
            width: 1280,
            height: 720,
          },
        ],
        likes: 1890,
        commentsCount: 42,
        commentsHidden: true,
        hiddenComments: [],
      },
    ],
  },
  {
    id: 'portfolio',
    name: 'Vortex Visuals (Portfólio & Fotografia)',
    category: 'Alta Resolução & Arte',
    iconName: 'Camera',
    description: 'Galeria fotográfica de ponta contendo fotografias de arquitetura, paisagens cinematográficas e retratos editoriais.',
    posts: [
      {
        id: 'port-1',
        author: {
          name: 'Alexandre Fontes',
          handle: '@alex_lens',
          avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80',
        },
        timeAgo: 'Exposição 2026',
        caption: 'Série "Horizontes Geométricos" — O encontro do concreto brutalista com a luz natural.',
        media: [
          {
            type: 'img',
            src: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=1400&auto=format&fit=crop&q=85',
            alt: 'Arranca-céus espelhados refletindo o céu azul',
            width: 1400,
            height: 933,
          },
          {
            type: 'img',
            src: 'https://images.unsplash.com/photo-1497366216548-37526070297c?w=1400&auto=format&fit=crop&q=85',
            alt: 'Interior corporativo moderno com vidro e linhas retas',
            width: 1400,
            height: 933,
          },
        ],
        likes: 3100,
        commentsCount: 78,
        commentsHidden: true,
        hiddenComments: [],
      },
      {
        id: 'port-2',
        author: {
          name: 'Helena Valente',
          handle: '@helena_nature',
          avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&auto=format&fit=crop&q=80',
        },
        timeAgo: 'Expedição Patagônia',
        caption: 'Geleiras milenares e lagos de água turquesa. Uma sensação indescritível de paz e imensidão.',
        media: [
          {
            type: 'img',
            src: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?w=1400&auto=format&fit=crop&q=85',
            alt: 'Picos nevados sob céu claro na Patagônia',
            width: 1400,
            height: 933,
          },
          {
            type: 'img',
            src: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1400&auto=format&fit=crop&q=85',
            alt: 'Vale com rio sinuoso refletindo árvores outonais',
            width: 1400,
            height: 933,
          },
        ],
        likes: 4210,
        commentsCount: 112,
        commentsHidden: true,
        hiddenComments: [],
      },
    ],
  },
  {
    id: 'art-concept',
    name: 'Canvas (Concept Art & 3D)',
    category: 'Artes Digitais & Renders',
    iconName: 'Palette',
    description: 'Plataforma para artistas digitais, modeladores 3D e ilustradores exibirem artes conceituais de alta qualidade e paletas criativas.',
    posts: [
      {
        id: 'art-1',
        author: {
          name: 'CyberRonin',
          handle: '@cyber_ronin',
          avatar: 'https://images.unsplash.com/photo-1578632767115-351597cf2477?w=150&auto=format&fit=crop&q=80',
        },
        timeAgo: 'há 10 horas',
        caption: 'Environment Concept para jogo de exploração espacial. Renderizado em Unreal Engine 5 com texturas procedurais.',
        media: [
          {
            type: 'img',
            src: 'https://images.unsplash.com/photo-1614729939124-032f0b56c9ce?w=1400&auto=format&fit=crop&q=85',
            alt: 'Planeta alienígena com anéis e nave espacial exploradora',
            width: 1400,
            height: 788,
          },
          {
            type: 'img',
            src: 'https://images.unsplash.com/photo-1618331835717-801e976710b2?w=1400&auto=format&fit=crop&q=85',
            alt: 'Superfície de marte com rover',
            width: 1400,
            height: 788,
          },
        ],
        likes: 8500,
        commentsCount: 310,
        commentsHidden: true,
        hiddenComments: [],
      },
      {
        id: 'art-2',
        author: {
          name: 'Sophia UI',
          handle: '@sophia_design',
          avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=150&auto=format&fit=crop&q=80',
        },
        timeAgo: 'Ontem',
        caption: 'Estudo de tipografia e layout para aplicativo Fintech dark mode.',
        media: [
          {
            type: 'img',
            src: 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=1200&auto=format&fit=crop&q=80',
            alt: 'Interface de aplicativo de dados financeiros',
            width: 1200,
            height: 900,
          },
        ],
        likes: 1230,
        commentsCount: 45,
        commentsHidden: true,
        hiddenComments: [
          {
            author: 'UX Builder',
            avatar: 'https://images.unsplash.com/photo-1599566150163-29194dcaad36?w=150&auto=format&fit=crop&q=80',
            text: 'Gostei muito da paleta azul escura com acentos em neon!',
          }
        ],
      }
    ],
  },
  {
    id: 'news-portal',
    name: 'TechTribune (Portal de Notícias)',
    category: 'Conteúdo Misto & Infográficos',
    iconName: 'Globe',
    description: 'Portal de tecnologia contendo matérias longas, infográficos, banners de anúncios e vídeos embutidos.',
    posts: [
      {
        id: 'news-1',
        author: {
          name: 'Redação TechTribune',
          handle: '@techtribune',
          avatar: 'https://images.unsplash.com/photo-1504711434969-e33886168f5c?w=150&auto=format&fit=crop&q=80',
        },
        timeAgo: 'Última Hora',
        caption: 'A nova revolução dos chips de silício. Como arquiteturas neuromórficas podem mudar o mercado de IAs locais.',
        media: [
          {
            type: 'img',
            src: 'https://images.unsplash.com/photo-1518770660439-4636190af475?w=1200&auto=format&fit=crop&q=80',
            alt: 'Microchip brilhante em placa de circuito verde',
            width: 1200,
            height: 675,
          },
          {
            type: 'video',
            src: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/friday.mp4',
            alt: 'Animação 3D de demonstração',
            width: 1280,
            height: 720,
          },
        ],
        likes: 420,
        commentsCount: 15,
        commentsHidden: true,
        hiddenComments: [],
      }
    ]
  },
  {
    id: 'chronos-forensic',
    name: 'Chronos Dispatch (OSINT & Perícia Forense)',
    category: 'Perícia Óptica & Investigação',
    iconName: 'ShieldCheck',
    description: 'Portal de jornalismo investigativo com imagens de satélite 4K, diagramas científicos e citações para análise com Lupa 20x e laudo SHA-256.',
    posts: [
      {
        id: 'osint-1',
        author: {
          name: 'Dra. Elena Vasquez',
          handle: '@elena_forensics',
          avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80',
        },
        timeAgo: 'Investigação Especial',
        caption: 'Laudo Pericial #804: Análise por satélite multiespectral de anomalias térmicas em cratera vulcânica. Use a Lupa Forense em 10x ou 20x para examinar fissuras de magma e micro-relevo.',
        media: [
          {
            type: 'img',
            src: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=1600&auto=format&fit=crop&q=90',
            alt: 'Fotografia de satélite da Terra com luzes noturnas e atmosfera azul em alta resolução',
            width: 1600,
            height: 900,
          },
          {
            type: 'img',
            src: 'https://images.unsplash.com/photo-1446776811953-b23d57bd21aa?w=1600&auto=format&fit=crop&q=90',
            alt: 'Módulo orbital da estação espacial com detalhes de painéis solares para zoom forense',
            width: 1600,
            height: 1067,
          },
        ],
        likes: 1950,
        commentsCount: 68,
        commentsHidden: true,
        hiddenComments: [
          {
            author: 'Prof. Arthur Sterling',
            avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
            text: 'Dados fascinantes! Acabei de extrair a citação em CSL-JSON para o Zotero do laboratório.',
          },
        ],
      },
      {
        id: 'academic-2',
        author: {
          name: 'Instituto de Bioengenharia Quântica',
          handle: '@quantum_bio',
          avatar: 'https://images.unsplash.com/photo-1532094349884-543bc11b234d?w=150&auto=format&fit=crop&q=80',
        },
        timeAgo: 'Publicação Científica',
        caption: 'Artigo: Visualização cristalográfica de nano-estruturas proteicas sintetizadas em gravidade zero. DOI: 10.1038/s41586-026-0892-x.',
        media: [
          {
            type: 'img',
            src: 'https://images.unsplash.com/photo-1507668077129-56e32842fceb?w=1400&auto=format&fit=crop&q=85',
            alt: 'Estrutura geométrica molecular com iluminação refratada em alta definição',
            width: 1400,
            height: 933,
          },
        ],
        likes: 3120,
        commentsCount: 94,
        commentsHidden: true,
        hiddenComments: [],
      }
    ]
  }
];

