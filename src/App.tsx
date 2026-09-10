import React from 'react';
import { Navbar } from './components/Navbar';
import { Hero } from './components/Hero';
import { LiveSimulator } from './components/LiveSimulator';
import { FeaturesSection } from './components/FeaturesSection';
import { ExtensionDownloadCenter } from './components/ExtensionDownloadCenter';
import { BrainstormSection } from './components/BrainstormSection';
import { BookmarkletSection } from './components/BookmarkletSection';
import { Footer } from './components/Footer';

export default function App() {
  const scrollTo = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleOpenExtension = () => {
    scrollTo('extension');
  };

  return (
    <div className="min-h-screen transition-colors duration-300 dark:bg-neutral-950 dark:text-neutral-50 bg-white text-neutral-900 flex flex-col selection:bg-neutral-900 selection:text-white dark:selection:bg-white dark:selection:text-neutral-900">
      {/* Navbar */}
      <Navbar
        onScrollTo={scrollTo}
        onOpenExtensionModal={handleOpenExtension}
      />

      {/* Main Content */}
      <main className="flex-1">
        {/* 1. Hero Section */}
        <Hero
          onScrollToSimulator={() => scrollTo('simulator')}
          onOpenExtensionModal={handleOpenExtension}
          onScrollToBookmarklet={() => scrollTo('bookmarklet')}
        />

        {/* 2. Interactive Live Simulator Sandbox */}
        <LiveSimulator />

        {/* 3. Features Breakdown */}
        <FeaturesSection id="features" />

        {/* 4. Browser Extension Download & Installation Center */}
        <ExtensionDownloadCenter id="extension" />

        {/* 5. Brainstorming & Architecture Roadmap */}
        <BrainstormSection id="brainstorm" />

        {/* 6. Bookmarklet & Injectable Console Script */}
        <BookmarkletSection id="bookmarklet" />
      </main>

      {/* Footer */}
      <Footer
        onScrollTo={scrollTo}
        onOpenExtensionModal={handleOpenExtension}
      />
    </div>
  );
}
