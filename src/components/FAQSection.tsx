import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface FAQSectionProps {
  id?: string;
}

export const FAQSection: React.FC<FAQSectionProps> = ({ id = 'faq' }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [openIndices, setOpenIndices] = useState<number[]>([0]);

  const toggleAccordion = (index: number) => {
    setOpenIndices((prev) => 
      prev.includes(index) 
        ? prev.filter((i) => i !== index) 
        : [...prev, index]
    );
  };

  const faqs = [
    {
      question: 'Como posso começar a usar o Nexus Extractor imediatamente?',
      answer: 'Você pode começar de duas maneiras: (1) Experimentando o Laboratório desta página, uma demonstração com páginas fictícias; ou (2) Instalando a extensão Manifest V3 descompactada (.ZIP) no Google Chrome, Brave, Edge ou Opera. O modo bookmarklet não é suportado, pois a extração depende de APIs exclusivas de extensão.',
    },
    {
      question: 'É necessário criar conta ou fornecer dados pessoais para utilizar?',
      answer: 'Não. O Nexus Extractor funciona 100% no lado do cliente (client-side). Toda a computação, análise forense de pixels, cálculo de hash SHA-256 e compactação ZIP acontecem exclusivamente na memória do seu próprio navegador. Nenhum histórico de navegação, URL ou imagem é transmitido para servidores de terceiros.',
    },
    {
      question: 'Como funciona a Lupa Forense de até 20x no Lightbox?',
      answer: 'Ao abrir qualquer mídia no visualizador, você pode aplicar ampliações ópticas de até 2000% com interpolação de pixel vizinho mais próximo. Isso permite analisar blocos de compressão JPEG, descontinuidades de difusão geradas por modelos de inteligência artificial generativa, artefatos de montagem e marcas d’água ocultas com filtros monocromáticos de alto contraste.',
    },
    {
      question: 'Como o extrator acessa imagens que estão protegidas contra o botão direito?',
      answer: 'A extensão não depende do botão direito: ela percorre o DOM da página, shadow DOM (aberto e fechado, via API da extensão), iframes e os vídeos detectados na rede. Isso ignora camadas transparentes e scripts que bloqueiam o menu de contexto. Conteúdo com DRM, páginas atrás de verificação anti-robô e iframes que o navegador não permite acessar continuam fora de alcance.',
    },
    {
      question: 'Como funciona a exportação em lote de arquivos .ZIP sem disparar pop-ups?',
      answer: 'Em vez de acionar dezenas de gatilhos de download no navegador (o que acionaria o bloqueio anti-spam do Chrome), o extrator baixa os buffers binários de forma assíncrona na memória RAM, empacota tudo em um único container ZIP utilizando a biblioteca JSZip e dispara um único download limpo para o usuário.',
    },
    {
      question: 'O aplicativo consegue extrair vídeos protegidos por DRM comercial?',
      answer: 'O Nexus extrai vídeos HTML5 nativos, fluxos MP4/WebM e transmissões HLS sem proteção. No entanto, fluxos de vídeo criptografados por sistemas DRM de chave protegida por hardware (como Widevine L1 ou FairPlay de serviços como Netflix ou Disney+) possuem chaves de descriptografia restritas no nível do sistema operacional e não são decifrados por respeito à integridade de direitos autorais.',
    },
    {
      question: 'Como funcionam os atalhos de navegação de teclado?',
      answer: 'A interface do Nexus foi projetada para produtividade sem mouse: pressione ⌘K ou Ctrl+K para abrir a Paleta de Comandos; pressione Alt+S para acionar o recorte de tela do Nexus Lens; pressione Alt+X para abrir ou fechar o Dock; e Alt+D para baixar as mídias filtradas em ZIP.',
    },
  ];

  return (
    <section 
      id={id} 
      className={`py-28 border-b transition-colors duration-200 ${
        isDark ? 'bg-neutral-950 border-neutral-850 text-neutral-100' : 'bg-white border-neutral-200 text-neutral-900'
      }`}
    >
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-16 space-y-4">
          <div className={`inline-block px-3 py-1 text-xs font-mono tracking-wider uppercase border rounded-md ${
            isDark 
              ? 'bg-neutral-900 border-neutral-800 text-neutral-400' 
              : 'bg-neutral-100 border-neutral-300 text-neutral-600'
          }`}>
            Perguntas Frequentes
          </div>

          <h2 className="text-3xl sm:text-4xl font-bold font-display tracking-tight">
            Esclarecimento técnico e documentação inicial.
          </h2>

          <p className={`text-base leading-relaxed ${
            isDark ? 'text-neutral-400' : 'text-neutral-600'
          }`}>
            Respostas diretas sobre privacidade, instalação, arquitetura e limites de uso da plataforma.
          </p>
        </div>

        {/* Lista de Accordions Acessíveis */}
        <div className="space-y-3">
          {faqs.map((faq, index) => {
            const isOpen = openIndices.includes(index);
            return (
              <div 
                key={index}
                className={`rounded-xl border transition-all ${
                  isDark 
                    ? isOpen ? 'bg-neutral-900/60 border-neutral-700' : 'bg-neutral-900/20 border-neutral-800 hover:border-neutral-700' 
                    : isOpen ? 'bg-neutral-50 border-neutral-300' : 'bg-white border-neutral-200 hover:border-neutral-300'
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleAccordion(index)}
                  aria-expanded={isOpen}
                  aria-controls={`faq-answer-${index}`}
                  className="w-full py-5 px-6 flex items-center justify-between text-left gap-4 transition-colors"
                >
                  <span className="font-display font-medium text-base sm:text-lg">
                    {faq.question}
                  </span>
                  <ChevronDown 
                    className={`w-5 h-5 shrink-0 transition-transform duration-200 text-neutral-500 ${
                      isOpen ? 'rotate-180 text-neutral-900 dark:text-neutral-100' : ''
                    }`} 
                  />
                </button>

                {isOpen && (
                  <div 
                    id={`faq-answer-${index}`}
                    className="px-6 pb-6 pt-1 border-t border-neutral-200/40 dark:border-neutral-800/60 text-sm leading-relaxed text-neutral-600 dark:text-neutral-300"
                  >
                    {faq.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
