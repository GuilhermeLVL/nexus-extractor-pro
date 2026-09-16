import React, { useState } from 'react';
import { Navbar } from './components/Navbar';
import { Hero } from './components/Hero';
import { FeatureCardsCompact } from './components/FeatureCardsCompact';
import { LiveSimulator } from './components/LiveSimulator';
import { FinalCTASection } from './components/FinalCTASection';
import { HowItWorksSection } from './components/HowItWorksSection';
import { FAQSection } from './components/FAQSection';
import { ExtensionDownloadCenter } from './components/ExtensionDownloadCenter';
import { BookmarkletSection } from './components/BookmarkletSection';
import { Footer } from './components/Footer';
import { OnboardingModal } from './components/OnboardingModal';
import { ScrollNavigationDirector } from './components/ScrollNavigationDirector';

export default function App() {
  const [isOnboardingOpen, setIsOnboardingOpen] = useState<boolean>(false);

  const scrollTo = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleOpenExtension = () => {
    scrollTo('extension');
  };

  const handleStartOnboarding = () => {
    setIsOnboardingOpen(true);
  };

  return (
    <div className="min-h-screen transition-colors duration-200 dark:bg-neutral-950 dark:text-neutral-50 bg-white text-neutral-900 flex flex-col selection:bg-neutral-900 selection:text-white dark:selection:bg-white dark:selection:text-neutral-950">
      {/* Diretor de Scroll com Barra de Progresso Monocromática */}
      <ScrollNavigationDirector
        onStartOnboarding={handleStartOnboarding}
        onScrollTo={scrollTo}
      />

      {/* Modal de Onboarding de Primeiro Valor ("Vamos colocar você em movimento") */}
      <OnboardingModal
        isOpen={isOnboardingOpen}
        onClose={() => setIsOnboardingOpen(false)}
        onNavigateToSection={scrollTo}
      />

      {/* Header Sticky com Navegação Rápida */}
      <Navbar
        onScrollTo={scrollTo}
        onOpenExtensionModal={handleOpenExtension}
        onStartOnboarding={handleStartOnboarding}
      />

      {/* Conteúdo da Landing Page */}
      <main className="flex-1">
        {/* Momento 1: Hero - o que o app faz, com "Instalar" como botão principal */}
        <Hero
          onOpenExtensionModal={handleOpenExtension}
          onScrollToHowItWorks={() => scrollTo('how-it-works')}
        />

        {/* Instalação do Pacote da Extensão (.ZIP): logo depois do topo, como o proprio botao "Instalar" pede */}
        <ExtensionDownloadCenter id="extension" />

        {/* Como Funciona: as 3 tarefas do app (Baixar, Descobrir origem, Investigar a página) */}
        <HowItWorksSection
          id="how-it-works"
          onScrollToSimulator={() => scrollTo('simulator')}
          onStartOnboarding={handleStartOnboarding}
        />

        {/* Recursos em Cards Compactos com Micro-Previews e Hover Dinâmico */}
        <FeatureCardsCompact
          id="features"
          onNavigateToSimulator={() => scrollTo('simulator')}
        />

        {/* Laboratório Vivo - A Estação de Trabalho Navegável */}
        <LiveSimulator />

        {/* Perguntas Frequentes (FAQ): privacidade, limites e IA */}
        <FAQSection id="faq" />

        {/* Chamada para Ação Final */}
        <FinalCTASection
          id="final-cta"
          onScrollToSimulator={() => scrollTo('simulator')}
          onOpenExtensionModal={handleOpenExtension}
        />

        {/* Bookmarklet de Acesso Rápido */}
        <BookmarkletSection id="bookmarklet" />
      </main>

      {/* Rodapé Editorial */}
      <Footer
        onScrollTo={scrollTo}
        onOpenExtensionModal={handleOpenExtension}
      />
    </div>
  );
}
