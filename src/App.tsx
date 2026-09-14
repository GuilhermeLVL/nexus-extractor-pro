import React, { useState } from 'react';
import { Navbar } from './components/Navbar';
import { Hero } from './components/Hero';
import { ProductShowcaseSection } from './components/ProductShowcaseSection';
import { ImpactStatementsSection } from './components/ImpactStatementsSection';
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

      {/* Conteúdo da Landing Page em 6 Momentos Marcantes e Visuais */}
      <main className="flex-1">
        {/* Momento 1: Hero - Apresentação do Ecossistema Completo com Entrada Cinematográfica */}
        <Hero
          onScrollToSimulator={() => scrollTo('simulator')}
          onOpenExtensionModal={handleOpenExtension}
          onScrollToHowItWorks={() => scrollTo('showcase')}
          onStartOnboarding={handleStartOnboarding}
        />

        {/* Momento 2: Demonstração Interativa dos 4 Fluxos ("Veja o Produto em Ação") */}
        <ProductShowcaseSection
          id="showcase"
          onExploreSimulator={() => scrollTo('simulator')}
        />

        {/* Como Funciona: Visão Passo a Passo da Arquitetura e Engenharia */}
        <HowItWorksSection
          id="how-it-works"
          onOpenExtensionModal={handleOpenExtension}
          onScrollToSimulator={() => scrollTo('simulator')}
          onStartOnboarding={handleStartOnboarding}
        />

        {/* Momento 3: Benefícios em Frases Curtas com Alto Contraste */}
        <ImpactStatementsSection
          id="impact"
          onNavigateToSimulator={() => scrollTo('simulator')}
        />

        {/* Momento 4: Recursos em Cards Compactos com Micro-Previews e Hover Dinâmico */}
        <FeatureCardsCompact
          id="features"
          onNavigateToSimulator={() => scrollTo('simulator')}
        />

        {/* Momento 5: Laboratório Vivo - A Estação de Trabalho Navegável */}
        <LiveSimulator />

        {/* Perguntas Frequentes (FAQ): Esclarecimentos Técnicos e Funcionais */}
        <FAQSection id="faq" />

        {/* Momento 6: Chamada para Ação Final & Condução Limpa */}
        <FinalCTASection
          id="final-cta"
          onScrollToSimulator={() => scrollTo('simulator')}
          onOpenExtensionModal={handleOpenExtension}
        />

        {/* Instalação do Pacote da Extensão (.ZIP) */}
        <ExtensionDownloadCenter id="extension" />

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
