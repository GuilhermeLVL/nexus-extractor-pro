import React, { useState, useEffect, useMemo } from 'react';
import { QuoteItem, PhilosopherProfile, ConceptParallel, MediaItem } from '../types';
import { 
  X, Search, BookOpen, Quote, Sparkles, Copy, Check, ExternalLink, 
  Layers, Bookmark, Share2, Compass, GitBranch, ShieldCheck, UserCheck, 
  ArrowRight, Tag, BookMarked, RefreshCw, Library
} from 'lucide-react';
import { searchQuotes, resolveQuoteFromText, CANON_DATABASE } from '../services/quoteKnowledgeService';
import { getPhilosopherProfile } from '../services/wikidataService';
import { findConceptParallels, generateCitations } from '../utils/semanticSimilarity';

interface KnowledgeQuotesModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialText?: string;
  associatedMedia?: MediaItem | null;
  onLinkQuoteToMedia?: (quote: QuoteItem, mediaId: number) => void;
}

export const KnowledgeQuotesModal: React.FC<KnowledgeQuotesModalProps> = ({
  isOpen,
  onClose,
  initialText = '',
  associatedMedia = null,
  onLinkQuoteToMedia,
}) => {
  const [inputText, setInputText] = useState<string>(initialText || 'A sorte é o que acontece quando a preparação encontra a oportunidade.');
  const [currentQuote, setCurrentQuote] = useState<QuoteItem>(CANON_DATABASE[0]);
  const [authorProfile, setAuthorProfile] = useState<PhilosopherProfile | null>(null);
  const [activeTab, setActiveTab] = useState<'author' | 'parallels' | 'citations' | 'media'>('author');
  const [copiedFormat, setCopiedFormat] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [searchResults, setSearchResults] = useState<QuoteItem[]>([]);

  // Resolver a citação inicial ou quando o texto mudar
  useEffect(() => {
    let isMounted = true;
    const resolve = async () => {
      if (!inputText || inputText.trim().length === 0) return;
      setIsSearching(true);
      try {
        const resolved = await resolveQuoteFromText(inputText);
        if (isMounted) {
          setCurrentQuote(resolved);
          const profile = await getPhilosopherProfile(resolved.author);
          if (isMounted) setAuthorProfile(profile);
        }
      } finally {
        if (isMounted) setIsSearching(false);
      }
    };
    resolve();
    return () => { isMounted = false; };
  }, [inputText]);

  // Paralelos conceituais computados
  const conceptParallel: ConceptParallel = useMemo(() => {
    return findConceptParallels(currentQuote);
  }, [currentQuote]);

  // Citações formatadas
  const citations = useMemo(() => {
    return generateCitations(currentQuote, associatedMedia?.src);
  }, [currentQuote, associatedMedia]);

  const copyToClipboard = (text: string, formatId: string) => {
    navigator.clipboard.writeText(text);
    setCopiedFormat(formatId);
    setTimeout(() => setCopiedFormat(null), 2200);
  };

  const handleSelectQuickQuote = (q: QuoteItem) => {
    setInputText(q.text);
    setCurrentQuote(q);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100000] flex items-center justify-center p-3 sm:p-5 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div 
        className="w-full max-w-4xl max-h-[92vh] bg-neutral-900 border border-neutral-700/80 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-neutral-100 font-sans"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-neutral-950/90 border-b border-neutral-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-bold text-white tracking-wide flex items-center gap-1.5">
                  Nexus Knowledge & Citações Filosóficas
                </h3>
                <span className="px-2 py-0.5 rounded-full bg-amber-950/60 border border-amber-500/40 text-amber-300 text-[10px] font-semibold uppercase tracking-wider flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-amber-400" />
                  Wikiquote & Wikidata Aberta
                </span>
              </div>
              <p className="text-xs text-neutral-400">
                Resolução canônica, paralelos conceituais e exportação de referências sem custo de IA.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors"
            title="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Input & Search Strip */}
        <div className="px-5 py-3 bg-neutral-950/60 border-b border-neutral-800 flex flex-col gap-2 shrink-0">
          <div className="relative flex items-center">
            <Quote className="w-4 h-4 text-neutral-400 absolute left-3 pointer-events-none" />
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Cole uma citação, pensamento ou pesquise por autor/conceito..."
              className="w-full bg-neutral-900 border border-neutral-700/80 rounded-xl pl-9 pr-24 py-2 text-xs sm:text-sm text-neutral-200 placeholder-neutral-500 focus:outline-none focus:border-amber-500/60 focus:ring-1 focus:ring-amber-500/40 transition-all font-serif"
            />
            {isSearching && (
              <div className="absolute right-3 flex items-center gap-1 text-[11px] text-amber-400">
                <RefreshCw className="w-3 h-3 animate-spin" />
                <span>Buscando...</span>
              </div>
            )}
          </div>

          {/* Quick Canonical Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto py-0.5 no-scrollbar text-[11px]">
            <span className="text-neutral-500 font-medium shrink-0 flex items-center gap-1">
              <Library className="w-3 h-3 text-neutral-400" /> Canônicos:
            </span>
            {CANON_DATABASE.slice(0, 6).map((q) => (
              <button
                key={q.id}
                onClick={() => handleSelectQuickQuote(q)}
                className={`px-2 py-0.5 rounded-md border shrink-0 transition-all ${
                  currentQuote.id === q.id
                    ? 'bg-amber-950/50 border-amber-500/60 text-amber-300 font-medium'
                    : 'bg-neutral-900 hover:bg-neutral-800 border-neutral-800 text-neutral-400 hover:text-neutral-200'
                }`}
              >
                {q.author.split(' ')[0]}: {q.text.slice(0, 24)}...
              </button>
            ))}
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="px-5 bg-neutral-950/40 border-b border-neutral-800 flex items-center gap-1 shrink-0 text-xs">
          <button
            onClick={() => setActiveTab('author')}
            className={`px-3 py-2.5 font-medium border-b-2 transition-all flex items-center gap-1.5 ${
              activeTab === 'author'
                ? 'border-amber-400 text-amber-300'
                : 'border-transparent text-neutral-400 hover:text-neutral-200'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>Autor & Obra Canônica</span>
          </button>

          <button
            onClick={() => setActiveTab('parallels')}
            className={`px-3 py-2.5 font-medium border-b-2 transition-all flex items-center gap-1.5 ${
              activeTab === 'parallels'
                ? 'border-amber-400 text-amber-300'
                : 'border-transparent text-neutral-400 hover:text-neutral-200'
            }`}
          >
            <GitBranch className="w-3.5 h-3.5" />
            <span>Paralelos & Conexões Filosóficas</span>
          </button>

          <button
            onClick={() => setActiveTab('citations')}
            className={`px-3 py-2.5 font-medium border-b-2 transition-all flex items-center gap-1.5 ${
              activeTab === 'citations'
                ? 'border-amber-400 text-amber-300'
                : 'border-transparent text-neutral-400 hover:text-neutral-200'
            }`}
          >
            <BookMarked className="w-3.5 h-3.5" />
            <span>Exportação ABNT / BibTeX / APA</span>
          </button>

          {associatedMedia && (
            <button
              onClick={() => setActiveTab('media')}
              className={`px-3 py-2.5 font-medium border-b-2 transition-all flex items-center gap-1.5 ${
                activeTab === 'media'
                  ? 'border-amber-400 text-amber-300'
                  : 'border-transparent text-neutral-400 hover:text-neutral-200'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>Vincular à Mídia Ativa</span>
            </button>
          )}
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          
          {/* Main Quote Banner (Always Visible) */}
          <div className="p-4 rounded-xl bg-gradient-to-br from-amber-950/20 via-neutral-900 to-neutral-950 border border-amber-500/30 relative group shadow-sm">
            <Quote className="w-8 h-8 text-amber-500/20 absolute top-3 right-4 pointer-events-none" />
            <blockquote className="text-base sm:text-lg font-serif italic text-amber-100/95 leading-relaxed">
              "{currentQuote.text}"
            </blockquote>
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs border-t border-neutral-800/80 pt-2 font-sans">
              <div className="flex items-center gap-2">
                <span className="font-bold text-white tracking-wide">{currentQuote.author}</span>
                {currentQuote.work && (
                  <span className="text-neutral-400 italic">({currentQuote.work})</span>
                )}
                {currentQuote.yearOrEra && (
                  <span className="px-1.5 py-0.5 rounded bg-neutral-800 text-[10px] text-neutral-300">
                    {currentQuote.yearOrEra}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <span className="px-2 py-0.5 rounded-full bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 text-[10px] font-semibold uppercase">
                  {currentQuote.status}
                </span>
                <button
                  onClick={() => copyToClipboard(`"${currentQuote.text}" — ${currentQuote.author}`, 'main_quote')}
                  className="px-2 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-[11px] font-medium flex items-center gap-1 transition-colors"
                >
                  {copiedFormat === 'main_quote' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedFormat === 'main_quote' ? 'Copiado!' : 'Copiar'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* TAB 1: Autor & Contexto Histórico */}
          {activeTab === 'author' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Left: Bio card */}
              <div className="md:col-span-1 p-4 rounded-xl bg-neutral-950/70 border border-neutral-800 flex flex-col items-center text-center">
                <div className="w-24 h-24 rounded-full overflow-hidden border-2 border-amber-500/40 shadow-lg mb-3 bg-neutral-900">
                  <img
                    src={authorProfile?.imageUrl || 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/cd/Doble_herma_de_S%C3%A9neca_y_S%C3%B3crates_%28Antikensammlung_Berlin%29_01.jpg/240px-Doble_herma_de_S%C3%A9neca_y_S%C3%B3crates_%28Antikensammlung_Berlin%29_01.jpg'}
                    alt={currentQuote.author}
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                </div>
                <h4 className="font-bold text-sm text-white">{authorProfile?.name || currentQuote.author}</h4>
                <p className="text-xs text-amber-400 font-medium mt-0.5">
                  {authorProfile?.school || currentQuote.schoolOrMovement || 'Filosofia Universal'}
                </p>
                {authorProfile?.birthDeath && (
                  <span className="text-[11px] text-neutral-400 mt-1 font-mono">{authorProfile.birthDeath}</span>
                )}
                {authorProfile?.wikidataId && (
                  <a
                    href={`https://www.wikidata.org/wiki/${authorProfile.wikidataId}`}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 px-2.5 py-1 rounded-md bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-[11px] font-medium flex items-center gap-1 border border-neutral-700 transition-colors"
                  >
                    <span>Wikidata ({authorProfile.wikidataId})</span>
                    <ExternalLink className="w-2.5 h-2.5 text-neutral-400" />
                  </a>
                )}
              </div>

              {/* Right: Thought, Works and Context */}
              <div className="md:col-span-2 space-y-3">
                <div className="p-3.5 rounded-xl bg-neutral-950/60 border border-neutral-800">
                  <h5 className="text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1.5 flex items-center gap-1.5">
                    <Compass className="w-3.5 h-3.5 text-amber-400" /> Biografia & Enquadramento
                  </h5>
                  <p className="text-xs text-neutral-300 leading-relaxed">
                    {authorProfile?.description || 'Autor clássico documentado na base canônica e na Wikiquote.'}
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-neutral-950/60 border border-neutral-800">
                  <h5 className="text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-2 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" /> Ideias-Chave & Aforismos
                  </h5>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(authorProfile?.keyIdeas || ['Cultivo da virtude', 'Liberdade de pensamento', 'Exame da razão']).map((idea, idx) => (
                      <div key={idx} className="p-2 rounded-lg bg-neutral-900 border border-neutral-800/80 text-[11px] text-neutral-200 flex items-start gap-1.5">
                        <span className="text-amber-400 font-bold">•</span>
                        <span>{idea}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {authorProfile?.notableWorks && authorProfile.notableWorks.length > 0 && (
                  <div className="p-3.5 rounded-xl bg-neutral-950/60 border border-neutral-800">
                    <h5 className="text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1.5 flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-amber-400" /> Obras Notáveis
                    </h5>
                    <div className="flex flex-wrap gap-1.5">
                      {authorProfile.notableWorks.map((work, idx) => (
                        <span key={idx} className="px-2 py-0.5 rounded bg-neutral-900 border border-neutral-800 text-[11px] text-neutral-300 font-serif">
                          {work}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: Paralelos & Conexões Filosóficas */}
          {activeTab === 'parallels' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-neutral-950/80 border border-neutral-800">
                <div className="flex items-center gap-2 mb-1">
                  <GitBranch className="w-4 h-4 text-amber-400" />
                  <h4 className="text-sm font-bold text-white">{conceptParallel.concept}</h4>
                </div>
                <p className="text-xs text-neutral-300 leading-relaxed">
                  {conceptParallel.description}
                </p>
              </div>

              <div>
                <h5 className="text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-2.5">
                  Pensadores Paralelos & Conexões Históricas
                </h5>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {conceptParallel.parallelAuthors.map((item, idx) => (
                    <div key={idx} className="p-3.5 rounded-xl bg-neutral-950/60 border border-neutral-800/80 hover:border-amber-500/40 transition-all flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="font-bold text-xs text-amber-300">{item.author}</span>
                          <span className="px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-700 text-[10px] text-neutral-400">
                            {item.school}
                          </span>
                        </div>
                        <span className="inline-block px-1.5 py-0.5 rounded bg-amber-950/30 text-amber-400 text-[9px] font-semibold uppercase tracking-wider mb-2">
                          Relação: {item.relationType}
                        </span>
                        <p className="text-[11px] text-neutral-300 leading-normal">
                          {item.context}
                        </p>
                      </div>

                      <button
                        onClick={() => {
                          setInputText(`${item.author} ${conceptParallel.concept}`);
                        }}
                        className="mt-3 text-[11px] text-neutral-400 hover:text-amber-300 font-medium flex items-center gap-1 self-start transition-colors"
                      >
                        <span>Explorar este pensador</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {conceptParallel.relatedQuotes && conceptParallel.relatedQuotes.length > 0 && (
                <div className="p-3.5 rounded-xl bg-neutral-950/60 border border-neutral-800">
                  <h5 className="text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-2">
                    Aforismos Irmãos / Citações Correlacionadas
                  </h5>
                  <ul className="space-y-1.5 text-xs text-neutral-300 font-serif italic">
                    {conceptParallel.relatedQuotes.map((q, idx) => (
                      <li key={idx} className="p-2 rounded bg-neutral-900/60 border border-neutral-800/60 flex items-center justify-between gap-2">
                        <span>"{q}"</span>
                        <button
                          onClick={() => copyToClipboard(q, `parallel_${idx}`)}
                          className="px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-[10px] shrink-0 font-sans not-italic transition-colors"
                        >
                          {copiedFormat === `parallel_${idx}` ? 'Copiado!' : 'Copiar'}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: Exportação Acadêmica */}
          {activeTab === 'citations' && (
            <div className="space-y-3">
              {/* ABNT */}
              <div className="p-3.5 rounded-xl bg-neutral-950/60 border border-neutral-800">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-amber-300 uppercase">ABNT (NBR 6023)</span>
                  <button
                    onClick={() => copyToClipboard(citations.abnt, 'abnt')}
                    className="px-2.5 py-1 rounded-md bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-medium flex items-center gap-1 transition-colors"
                  >
                    {copiedFormat === 'abnt' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedFormat === 'abnt' ? 'Copiado!' : 'Copiar ABNT'}</span>
                  </button>
                </div>
                <p className="text-xs text-neutral-300 font-mono bg-neutral-900 p-2.5 rounded-lg border border-neutral-800 select-all">
                  {citations.abnt}
                </p>
              </div>

              {/* APA */}
              <div className="p-3.5 rounded-xl bg-neutral-950/60 border border-neutral-800">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-amber-300 uppercase">APA (7th Edition)</span>
                  <button
                    onClick={() => copyToClipboard(citations.apa, 'apa')}
                    className="px-2.5 py-1 rounded-md bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-medium flex items-center gap-1 transition-colors"
                  >
                    {copiedFormat === 'apa' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedFormat === 'apa' ? 'Copiado!' : 'Copiar APA'}</span>
                  </button>
                </div>
                <p className="text-xs text-neutral-300 font-mono bg-neutral-900 p-2.5 rounded-lg border border-neutral-800 select-all">
                  {citations.apa}
                </p>
              </div>

              {/* BibTeX */}
              <div className="p-3.5 rounded-xl bg-neutral-950/60 border border-neutral-800">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-amber-300 uppercase">BibTeX (LaTeX)</span>
                  <button
                    onClick={() => copyToClipboard(citations.bibtex, 'bibtex')}
                    className="px-2.5 py-1 rounded-md bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-medium flex items-center gap-1 transition-colors"
                  >
                    {copiedFormat === 'bibtex' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedFormat === 'bibtex' ? 'Copiado!' : 'Copiar BibTeX'}</span>
                  </button>
                </div>
                <pre className="text-[11px] text-neutral-300 font-mono bg-neutral-900 p-2.5 rounded-lg border border-neutral-800 overflow-x-auto select-all">
                  {citations.bibtex}
                </pre>
              </div>

              {/* Markdown com WikiLinks */}
              <div className="p-3.5 rounded-xl bg-neutral-950/60 border border-neutral-800">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-amber-300 uppercase">Nota Markdown (Obsidian / Notion)</span>
                  <button
                    onClick={() => copyToClipboard(citations.markdown, 'markdown')}
                    className="px-2.5 py-1 rounded-md bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-medium flex items-center gap-1 transition-colors"
                  >
                    {copiedFormat === 'markdown' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedFormat === 'markdown' ? 'Copiado!' : 'Copiar Nota'}</span>
                  </button>
                </div>
                <pre className="text-[11px] text-neutral-300 font-mono bg-neutral-900 p-2.5 rounded-lg border border-neutral-800 overflow-x-auto select-all">
                  {citations.markdown}
                </pre>
              </div>
            </div>
          )}

          {/* TAB 4: Mídias Relacionadas & Vínculo */}
          {activeTab === 'media' && associatedMedia && (
            <div className="p-4 rounded-xl bg-neutral-950/70 border border-neutral-800 space-y-3">
              <h5 className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
                Vincular Citação ao Asset Ativo no Nexus
              </h5>
              <div className="flex items-center gap-3 p-3 rounded-lg bg-neutral-900 border border-neutral-800">
                <div className="w-16 h-16 rounded-md overflow-hidden bg-neutral-950 shrink-0 border border-neutral-700">
                  <img src={associatedMedia.src} alt="" className="w-full h-full object-cover" />
                </div>
                <div>
                  <span className="text-xs font-bold text-white">{associatedMedia.title || 'Mídia da Página'}</span>
                  <p className="text-[11px] text-neutral-400 mt-0.5 truncate max-w-sm">
                    {associatedMedia.src}
                  </p>
                  <span className="text-[10px] text-amber-400 font-mono mt-1 inline-block">
                    ID do Asset: #{associatedMedia.id}
                  </span>
                </div>
              </div>

              <button
                onClick={() => {
                  if (onLinkQuoteToMedia) {
                    onLinkQuoteToMedia(currentQuote, associatedMedia.id);
                  }
                  alert('Citação e metadados associados à mídia com sucesso no manifesto!');
                }}
                className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 font-bold text-xs flex items-center justify-center gap-2 transition-colors shadow-md shadow-amber-500/20"
              >
                <Bookmark className="w-4 h-4" />
                <span>Salvar Associação no Manifesto JSON</span>
              </button>
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-neutral-950 border-t border-neutral-800 flex items-center justify-between text-xs text-neutral-400 shrink-0">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span>Motor Semântico Aberto Ativo (0% de Custo de Tokens)</span>
          </div>

          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-white hover:bg-neutral-200 text-neutral-950 font-semibold transition-colors"
          >
            Fechar
          </button>
        </div>

      </div>
    </div>
  );
};
