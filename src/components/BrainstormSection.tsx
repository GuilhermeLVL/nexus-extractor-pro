import React from 'react';
import { 
  Sparkles, Radio, Cpu, Hash, Crosshair, Cloud, FileSpreadsheet, 
  Layers, CheckCircle2, ArrowUpRight, Zap, ShieldAlert, Video,
  Check, X, AlertTriangle
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface BrainstormSectionProps {
  id?: string;
}

export const BrainstormSection: React.FC<BrainstormSectionProps> = ({ id = 'brainstorm' }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const brainstormModules = [
    {
      icon: Radio,
      badge: 'Sniffer de Rede',
      title: 'Interceptador de Streams HLS & m3u8',
      status: 'Projetado para v7.0',
      statusColor: isDark ? 'text-neutral-300 bg-neutral-800 border-neutral-700' : 'text-neutral-700 bg-neutral-100 border-neutral-200',
      description:
        'Sites modernos como Instagram Reels, TikTok e Twitch não entregam URLs de vídeo estáticos no HTML — eles fragmentam o vídeo em centenas de pedaços (.ts/m3u8) ou blob:. Com a API de Network Sniffing no background script da extensão, o robô intercepta o tráfego de rede, remonta os segmentos e entrega o vídeo original em MP4 cristalino.',
      benefits: ['Fim definitivo das caixas de vídeo pretas', 'Captura de transmissões ao vivo', 'Qualidade nativa sem re-compressão'],
    },
    {
      icon: Cpu,
      badge: 'Inteligência Artificial',
      title: 'Classificador Semântico com Gemini Vision',
      status: 'Disponível no Core v6.5',
      statusColor: isDark ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' : 'text-emerald-700 bg-emerald-50 border-emerald-200',
      description:
        'Integração direta com o modelo multimodal Gemini Flash. O extrator envia as miniaturas selecionadas e gera tags automáticas, descrição alt em português para acessibilidade, paleta de cores dominante e filtro temático inteligente (ex: "selecione apenas fotos de produtos" ou "isole memes").',
      benefits: ['Automação de catalogação', 'Geração de legendas ricas', 'Busca por linguagem natural'],
    },
    {
      icon: Hash,
      badge: 'Otimização de Armazenamento',
      title: 'Deduplicação Inteligente via pHash',
      status: 'Em Desenvolvimento',
      statusColor: isDark ? 'text-amber-400 bg-amber-500/10 border-amber-500/20' : 'text-amber-700 bg-amber-50 border-amber-200',
      description:
        'Feeds sociais repetem a mesma imagem dezenas de vezes (avatares, miniaturas em carrosséis, variações de srcset). Em vez de comparar apenas a URL, o algoritmo pHash calcula a assinatura visual do arquivo. Se duas fotos forem visualmente idênticas mesmo com resoluções ou compressões diferentes, ele mantém apenas a versão em maior resolução.',
      benefits: ['Zero arquivos duplicados no ZIP', 'Economia de banda e memória', 'Downloads 40% mais rápidos'],
    },
    {
      icon: Crosshair,
      badge: 'UX Minimalista',
      title: 'Modo Sniper (Hover Quick-Capture)',
      status: 'Disponível na Extensão',
      statusColor: isDark ? 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20' : 'text-cyan-700 bg-cyan-50 border-cyan-200',
      description:
        'Inspirado no botão "Salvar" do Pinterest, o Modo Sniper permite que você use a ferramenta sem sequer abrir a janela do dock. Ao passar o mouse por qualquer mídia no site, um pequeno botão flutuante de download e captura surge no canto da imagem para arquivamento com 1 clique.',
      benefits: ['Navegação 100% limpa', 'Fluxo de trabalho ágil', 'Atalho direto por teclado'],
    },
    {
      icon: Cloud,
      badge: 'Integração Cloud',
      title: 'Envio Direto para Cloud Drives',
      status: 'Roadmap v7.2',
      statusColor: isDark ? 'text-blue-400 bg-blue-500/10 border-blue-500/20' : 'text-blue-700 bg-blue-50 border-blue-200',
      description:
        'Em vez de baixar gigabytes de imagens para a sua pasta Downloads local, conecte via OAuth. O Nexus Extractor faz o upload das coleções mineradas diretamente para uma pasta na nuvem, organizando por domínio e data.',
      benefits: ['Sem ocupar espaço no HD', 'Compartilhamento em equipe', 'Backup automático de pesquisas'],
    },
    {
      icon: FileSpreadsheet,
      badge: 'Engenharia de Dados',
      title: 'Extrator de Metadados em Planilhas',
      status: 'Disponível no Core v6.5',
      statusColor: isDark ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' : 'text-emerald-700 bg-emerald-50 border-emerald-200',
      description:
        'Para pesquisadores e analistas de mercado, o Nexus não extrai apenas o arquivo de imagem: ele extrai o texto ao redor, o nome do autor, as dimensões, texto alternativo (Alt) e data, exportando relatórios estruturados prontos para Excel.',
      benefits: ['Auditoria de SEO de imagens', 'Dataset rápido para machine learning', 'Catalogação de e-commerce'],
    },
  ];

  return (
    <section id={id} className={`py-24 border-b transition-colors duration-300 ${
      isDark ? 'bg-neutral-950 border-neutral-800' : 'bg-white border-neutral-200'
    }`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="max-w-3xl mb-16">
          <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-mono font-medium mb-6 ${
            isDark ? 'bg-neutral-900 border-neutral-800 text-neutral-300' : 'bg-neutral-50 border-neutral-200 text-neutral-600'
          }`}>
            <Sparkles className="w-3.5 h-3.5" />
            <span>Matriz de Inovações</span>
          </div>
          <h2 className={`font-display text-4xl sm:text-5xl font-bold tracking-tight mb-6 ${
            isDark ? 'text-neutral-50' : 'text-neutral-900'
          }`}>
            A Evolução de um Script
          </h2>
          <p className={`text-lg leading-relaxed ${
            isDark ? 'text-neutral-400' : 'text-neutral-600'
          }`}>
            Analisamos os pontos fortes de ferramentas renomadas. Veja como resolvemos as dores clássicas de extração web e os módulos que estamos adicionando.
          </p>
        </div>

        {/* Modules Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 mb-20">
          {brainstormModules.map((mod, idx) => {
            const Icon = mod.icon;
            return (
              <div
                key={idx}
                className={`p-6 rounded-2xl border transition-all duration-300 flex flex-col justify-between group hover:-translate-y-1 ${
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
                    <span className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-md border ${mod.statusColor}`}>
                      {mod.status}
                    </span>
                  </div>

                  <span className={`text-xs font-semibold block mb-2 ${isDark ? 'text-neutral-500' : 'text-neutral-500'}`}>
                    {mod.badge}
                  </span>
                  <h3 className={`text-lg font-bold mb-3 transition-colors ${
                    isDark ? 'text-neutral-200 group-hover:text-white' : 'text-neutral-800 group-hover:text-black'
                  }`}>
                    {mod.title}
                  </h3>
                  <p className={`text-sm leading-relaxed mb-6 ${
                    isDark ? 'text-neutral-400' : 'text-neutral-600'
                  }`}>
                    {mod.description}
                  </p>
                </div>

                <div className={`pt-5 border-t space-y-2 ${isDark ? 'border-neutral-800' : 'border-neutral-200'}`}>
                  {mod.benefits.map((b, bIdx) => (
                    <div key={bIdx} className={`flex items-center gap-2 text-xs ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
                      <CheckCircle2 className={`w-4 h-4 shrink-0 ${isDark ? 'text-neutral-500' : 'text-neutral-400'}`} />
                      <span>{b}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Comparison Table */}
        <div className={`p-8 rounded-2xl border ${
          isDark ? 'bg-neutral-900 border-neutral-800' : 'bg-neutral-50 border-neutral-200'
        }`}>
          <h3 className={`text-xl font-bold mb-2 flex items-center gap-2 ${isDark ? 'text-neutral-100' : 'text-neutral-900'}`}>
            <Zap className={`w-5 h-5 ${isDark ? 'text-neutral-400' : 'text-neutral-500'}`} />
            <span>Comparativo Arquitetural</span>
          </h3>
          <p className={`text-sm mb-8 ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
            Comparativo entre o método tradicional via Console/Extensões antigas e a arquitetura V6.5 do Nexus.
          </p>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className={`border-b font-medium ${isDark ? 'border-neutral-800 text-neutral-400' : 'border-neutral-200 text-neutral-500'}`}>
                  <th className="py-4 px-4 font-mono text-xs uppercase tracking-wider">Capacidade / Recurso</th>
                  <th className="py-4 px-4 font-mono text-xs uppercase tracking-wider">Extensões Comuns</th>
                  <th className="py-4 px-4 font-mono text-xs uppercase tracking-wider">Script Console</th>
                  <th className={`py-4 px-4 font-mono text-xs uppercase tracking-wider font-bold ${isDark ? 'text-neutral-200' : 'text-neutral-900'}`}>Nexus Extractor Pro</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isDark ? 'divide-neutral-800 text-neutral-300' : 'divide-neutral-200 text-neutral-700'}`}>
                <tr>
                  <td className="py-4 px-4 font-medium">Visualização Feed Snap</td>
                  <td className="py-4 px-4 opacity-70 flex items-center gap-1.5"><X className="w-3.5 h-3.5 text-rose-500 shrink-0" /> Apenas grade</td>
                  <td className="py-4 px-4 opacity-70"><span className="inline-flex items-center gap-1.5"><X className="w-3.5 h-3.5 text-rose-500 shrink-0" /> Inexistente</span></td>
                  <td className={`py-4 px-4 font-medium ${isDark ? 'text-neutral-200' : 'text-neutral-900'}`}><span className="inline-flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> IntersectionObserver + volume</span></td>
                </tr>
                <tr>
                  <td className="py-4 px-4 font-medium">Rastreamento "Espiar"</td>
                  <td className="py-4 px-4 opacity-70">Raramente</td>
                  <td className="py-4 px-4 opacity-70">Perde no scroll infinito</td>
                  <td className={`py-4 px-4 font-medium ${isDark ? 'text-neutral-200' : 'text-neutral-900'}`}><span className="inline-flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> Halo preciso anti-virtual scroll</span></td>
                </tr>
                <tr>
                  <td className="py-4 px-4 font-medium">Deep Miner Comentários</td>
                  <td className="py-4 px-4 opacity-70"><span className="inline-flex items-center gap-1.5"><X className="w-3.5 h-3.5 text-rose-500 shrink-0" /> Não clica no site</span></td>
                  <td className="py-4 px-4 opacity-70"><span className="inline-flex items-center gap-1.5"><AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" /> Risco de quebra</span></td>
                  <td className={`py-4 px-4 font-medium ${isDark ? 'text-neutral-200' : 'text-neutral-900'}`}><span className="inline-flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> Cirúrgico com restrição de rota</span></td>
                </tr>
                <tr>
                  <td className="py-4 px-4 font-medium">Download em Lote (.ZIP)</td>
                  <td className="py-4 px-4 opacity-70">Abre dezenas de abas</td>
                  <td className="py-4 px-4 opacity-70">Trava navegador</td>
                  <td className={`py-4 px-4 font-medium ${isDark ? 'text-neutral-200' : 'text-neutral-900'}`}><span className="inline-flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> Empacotamento unificado em memória</span></td>
                </tr>
                <tr>
                  <td className="py-4 px-4 font-medium">Blindagem CSS</td>
                  <td className="py-4 px-4 opacity-70">Parcial</td>
                  <td className="py-4 px-4 opacity-70"><span className="inline-flex items-center gap-1.5"><X className="w-3.5 h-3.5 text-rose-500 shrink-0" /> Ícones quebrados</span></td>
                  <td className={`py-4 px-4 font-medium ${isDark ? 'text-neutral-200' : 'text-neutral-900'}`}><span className="inline-flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> Isolamento rígido !important</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
};
