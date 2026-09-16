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
      question: 'A extensão envia minhas imagens ou dados para algum servidor?',
      answer: 'Não é preciso criar conta. Baixar mídias, aplicar zoom, ver a paleta de cores e calcular o hash do arquivo (SHA-256) acontecem só no seu navegador. A busca reversa abre nos próprios buscadores (Google Lens, TinEye, Yandex, Bing) — quem recebe a imagem é o buscador escolhido, não o Nexus. "Descobrir origem" e o resumo com IA, quando usados, consultam um serviço próprio do Nexus só com o que você pediu, nunca seu histórico de navegação.',
    },
    {
      question: 'Quais são os limites da extensão?',
      answer: 'Sites com verificação anti-robô ou que exigem login podem bloquear a captura; quando isso acontece, a extensão avisa o motivo em vez de falhar em silêncio. Vídeos protegidos por DRM (como Widevine ou FairPlay, usados por serviços de streaming) não são extraídos. A extensão funciona somente no computador (Chrome, Edge ou Brave); não há versão para celular.',
    },
    {
      question: 'Preciso de uma chave de IA para usar o Nexus?',
      answer: 'Não. Baixar mídias, descobrir a origem por busca reversa e ver detalhes técnicos funcionam sem nenhuma configuração de IA. Alguns recursos opcionais, como resumir uma página, usam a IA local do navegador quando disponível ou uma chave de IA configurada por você; sem isso, aparecem como indisponíveis, com o motivo explicado, em vez de mostrar um resultado inventado.',
    },
  ];

  return (
    <section 
      id={id} 
      className={`py-28 border-b transition-colors duration-200 ${
        isDark ? 'bg-neutral-950 border-neutral-800 text-neutral-100' : 'bg-white border-neutral-200 text-neutral-900'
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
            Privacidade, limites e IA.
          </h2>

          <p className={`text-base leading-relaxed ${
            isDark ? 'text-neutral-400' : 'text-neutral-600'
          }`}>
            As três perguntas que mais importam antes de instalar.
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
