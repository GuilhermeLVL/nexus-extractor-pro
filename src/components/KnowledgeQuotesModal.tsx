import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  X, Search, Quote, BookmarkCheck, Copy, Check, 
  Layers, ExternalLink, Sparkles, BookOpen, Share2, 
  User, RefreshCw, Feather, FileText, ArrowRight
} from 'lucide-react';
import { 
  QuoteItem, PhilosopherProfile, ConceptParallel, 
  CitationExport, MediaItem 
} from '../types';
import { searchQuotes, resolveQuoteFromText, CANON_DATABASE, QuoteSearchError } from '../services/quoteKnowledgeService';
import { getPhilosopherProfile } from '../services/wikidataService';
import { findConceptParallels, generateCitations } from '../utils/semanticSimilarity';

export interface KnowledgeQuotesModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialQuoteText?: string;
  associatedMedia?: MediaItem | null;
}

export const KnowledgeQuotesModal: React.FC<KnowledgeQuotesModalProps> = ({
  isOpen,
  onClose,
  initialQuoteText,
  associatedMedia
}) => {
  const [activeTab, setActiveTab] = useState<'discovery' | 'parallels' | 'citations' | 'media'>('discovery');
  const [searchQuery, setSearchQuery] = useState<string>(initialQuoteText || '');
  const [quotesList, setQuotesList] = useState<QuoteItem[]>(CANON_DATABASE);
  const [selectedQuote, setSelectedQuote] = useState<QuoteItem>(CANON_DATABASE[0]);
  const [authorProfile, setAuthorProfile] = useState<PhilosopherProfile | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchedTerm, setSearchedTerm] = useState<string>('');
  const searchRequestRef = useRef<number>(0);

  // Inicializa com texto inicial se fornecido
  useEffect(() => {
    if (initialQuoteText && initialQuoteText.trim().length > 0) {
      setSearchQuery(initialQuoteText);
      handleSearch(initialQuoteText);
    }
  }, [initialQuoteText, isOpen]);

  // Atualiza perfil e paralelos quando citação muda
  useEffect(() => {
    if (!selectedQuote) return;
    let isCurrent = true;
    getPhilosopherProfile(selectedQuote.author).then((profile) => {
      if (isCurrent) setAuthorProfile(profile);
    });
    return () => {
      isCurrent = false;
    };
  }, [selectedQuote]);

  const conceptParallels: ConceptParallel[] = useMemo(() => {
    if (!selectedQuote) return [];
    return findConceptParallels(selectedQuote);
  }, [selectedQuote]);

  const citations: CitationExport = useMemo(() => {
    if (!selectedQuote) {
      return { abnt: '', apa: '', chicago: '', bibtex: '', markdown: '' };
    }
    return generateCitations(
      selectedQuote, 
      associatedMedia?.sourceUrl || selectedQuote.wikiquoteUrl, 
      associatedMedia?.title || selectedQuote.work
    );
  }, [selectedQuote, associatedMedia]);

  const handleSearch = async (query: string) => {
    setSearchQuery(query);
    setSearchError(null);
    if (!query.trim()) {
      setQuotesList(CANON_DATABASE);
      setSearchedTerm('');
      return;
    }

    const requestId = ++searchRequestRef.current;
    setIsSearching(true);
    try {
      const results = await searchQuotes(query);
      if (requestId !== searchRequestRef.current) return;
      setSearchedTerm(query);
      setQuotesList(results);
      if (results.length > 0) {
        // Citação colada: tenta resolver o texto exato (aguardando a Promise).
        const resolved = await resolveQuoteFromText(query);
        if (requestId !== searchRequestRef.current) return;
        const inResults = results.find((r) => r.id === resolved.id);
        setSelectedQuote(inResults ? resolved : results[0]);
      }
    } catch (e) {
      if (requestId !== searchRequestRef.current) return;
      console.warn('Erro ao pesquisar citações:', e);
      const partial = e instanceof QuoteSearchError ? e.partialResults : [];
      setSearchedTerm(query);
      setQuotesList(partial);
      if (partial.length > 0) setSelectedQuote(partial[0]);
      setSearchError(
        e instanceof Error ? e.message : 'Falha ao consultar fontes remotas de citações.'
      );
    } finally {
      if (requestId === searchRequestRef.current) setIsSearching(false);
    }
  };

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div 
        className="relative w-full max-w-4xl bg-slate-950/95 border border-slate-800/80 rounded-2xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden text-slate-100 font-sans"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-800/80 bg-slate-900/50 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400">
              <Quote className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-white tracking-wide">
                  Conhecimento Semântico & Harvester de Citações
                </h3>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  Wikiquote / Wikidata
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Resolução ontológica de autores, paralelos conceituais e gerador de citações acadêmicas
              </p>
            </div>
          </div>

          <button aria-label="Fechar modal"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
            title="Fechar modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Abas Superiores */}
        <div className="px-5 py-2.5 bg-slate-950 border-b border-slate-800/80 flex items-center gap-2 overflow-x-auto">
          {[
            { id: 'discovery', label: 'Descoberta & Autor', icon: BookOpen },
            { id: 'parallels', label: 'Paralelos Conceituais', icon: Layers },
            { id: 'citations', label: 'Exportação Acadêmica (ABNT/BibTeX)', icon: BookmarkCheck },
            { id: 'media', label: 'Mídias Relacionadas', icon: Sparkles }
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                  isActive 
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm' 
                    : 'bg-slate-900/60 text-slate-400 hover:text-slate-200 hover:bg-slate-800/80 border border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Barra de Pesquisa Rápida */}
        <div className="p-4 bg-slate-900/30 border-b border-slate-800/60">
          <div className="flex items-center gap-2 p-2 rounded-xl bg-slate-950/80 border border-slate-800 focus-within:border-amber-500/50 transition-colors">
            <Search className="w-4 h-4 text-amber-400 ml-2 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearch(e.target.value)}
              placeholder="Digite uma citação, trecho ou autor (ex: Sêneca, Nietzsche, tempo, sorte, liberdade)..."
              className="flex-1 bg-transparent text-xs text-white placeholder-slate-500 outline-none"
            />
            {isSearching && (
              <div className="w-4 h-4 border-2 border-amber-400/30 border-t-amber-400 rounded-full animate-spin mr-2" />
            )}
          </div>
        </div>

        {/* Corpo Principal com Scroll */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* ABA 1: DESCOBERTA & AUTOR */}
          {activeTab === 'discovery' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Lista de Aforismos */}
              <div className="lg:col-span-5 space-y-2 max-h-[460px] overflow-y-auto pr-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5 mb-2">
                  <Feather className="w-3.5 h-3.5 text-amber-400" />
                  {searchedTerm ? 'Resultados' : 'Acervo Canônico'} ({quotesList.length})
                </span>

                {searchError && (
                  <div role="alert" className="p-2.5 rounded-lg bg-zinc-950/40 border border-zinc-800/60 text-[11px] text-zinc-200 leading-relaxed">
                    {searchError}
                    {quotesList.length > 0 && ' Exibindo apenas correspondências do acervo local.'}
                  </div>
                )}

                {!isSearching && searchedTerm && quotesList.length === 0 && (
                  <div className="p-4 rounded-xl bg-slate-900/40 border border-slate-800 text-center text-xs text-slate-400">
                    Nenhuma citação encontrada para "{searchedTerm}".
                  </div>
                )}

                <div className="space-y-2">
                  {quotesList.map((q) => {
                    const isSelected = selectedQuote?.id === q.id;
                    return (
                      <div
                        key={q.id}
                        onClick={() => setSelectedQuote(q)}
                        className={`p-3 rounded-xl border transition-all cursor-pointer space-y-1.5 ${
                          isSelected
                            ? 'bg-amber-950/30 border-amber-500/50 shadow-md shadow-amber-500/5'
                            : 'bg-slate-900/40 border-slate-800 hover:border-slate-700 hover:bg-slate-900/80'
                        }`}
                      >
                        <p className="text-xs text-slate-200 italic leading-relaxed line-clamp-3">
                          "{q.text}"
                        </p>
                        <div className="flex items-center justify-between text-[11px] pt-1">
                          <span className={`font-semibold ${isSelected ? 'text-amber-300' : 'text-slate-300'}`}>
                            {q.author}
                          </span>
                          <span className="text-[10px] text-slate-500 font-mono">
                            {q.year || q.context}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Detalhes do Autor e Citação Ativa */}
              <div className="lg:col-span-7 space-y-4">
                {/* Cartão de Citação em Destaque */}
                <div className="p-4 rounded-xl bg-gradient-to-br from-amber-950/20 via-slate-950 to-slate-900/60 border border-amber-500/30 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <Quote className="w-6 h-6 text-amber-400/40 shrink-0" />
                    <button
                      onClick={() => handleCopy(selectedQuote.text, 'quote-text')}
                      className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 flex items-center gap-1 transition-colors"
                    >
                      {copiedKey === 'quote-text' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3 text-amber-400" />}
                      <span>{copiedKey === 'quote-text' ? 'Copiado!' : 'Copiar Texto'}</span>
                    </button>
                  </div>
                  <blockquote className="text-sm font-serif italic text-amber-100/95 leading-relaxed">
                    "{selectedQuote.text}"
                  </blockquote>
                  <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between text-xs text-slate-400 gap-2">
                    <span className="font-semibold text-white">{selectedQuote.author}</span>
                    <span className="font-mono text-[11px]">{selectedQuote.work || 'Obra Canônica'} • {selectedQuote.year || 'Histórico'}</span>
                  </div>
                </div>

                {/* Perfil Biográfico e Ontológico do Autor */}
                {authorProfile ? (
                  <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 space-y-3">
                    <div className="flex items-start gap-3">
                      {authorProfile.image ? (
                        <img 
                          src={authorProfile.image} 
                          alt={authorProfile.name}
                          className="w-14 h-16 object-cover rounded-lg border border-slate-700 shadow-md shrink-0" 
                        />
                      ) : (
                        <div className="w-14 h-16 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 font-bold text-lg shrink-0">
                          {authorProfile.name[0]}
                        </div>
                      )}
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-xs font-bold text-white flex items-center gap-1.5 truncate">
                            {authorProfile.name}
                            {authorProfile.wikidataId && (
                              <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 font-mono">
                                {authorProfile.wikidataId}
                              </span>
                            )}
                          </h4>
                          <span className="text-[10px] text-slate-400 font-mono shrink-0">{authorProfile.era}</span>
                        </div>
                        <p className="text-[11px] text-slate-300 leading-relaxed line-clamp-3">
                          {authorProfile.description}
                        </p>
                      </div>
                    </div>

                    {/* Escolas e Obras Canônicas */}
                    <div className="space-y-2 pt-2 border-t border-slate-800/80 text-[11px]">
                      {authorProfile.movements && authorProfile.movements.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] text-slate-400 font-semibold">Correntes:</span>
                          {authorProfile.movements.map((mov, mIdx) => (
                            <span key={mIdx} className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-200 text-[10px] border border-slate-700">
                              {mov}
                            </span>
                          ))}
                        </div>
                      )}

                      {authorProfile.canonicalWorks && authorProfile.canonicalWorks.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] text-slate-400 font-semibold">Obras Magnas:</span>
                          {authorProfile.canonicalWorks.map((work, wIdx) => (
                            <span key={wIdx} className="px-2 py-0.5 rounded bg-slate-950 text-slate-300 text-[10px] border border-slate-800">
                              {work}
                            </span>
                          ))}
                        </div>
                      )}

                      {authorProfile.contemporaries && authorProfile.contemporaries.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span className="text-[10px] text-slate-400 font-semibold">Contemporâneos:</span>
                          <span className="text-slate-300 text-[10px]">{authorProfile.contemporaries.join(', ')}</span>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-slate-900/40 border border-slate-800 text-center py-6 text-slate-400 text-xs">
                    Perfil ontológico sendo sincronizado via Wikidata para "{selectedQuote.author}".
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ABA 2: PARALELOS CONCEITUAIS */}
          {activeTab === 'parallels' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-slate-900/50 border border-slate-800 space-y-1">
                <h4 className="text-xs font-bold text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-zinc-300" />
                  <span>Motor de Paralelos Filosóficos & Semântica Comparada</span>
                </h4>
                <p className="text-[11px] text-slate-400">
                  Algoritmo TF-IDF mapeia afinidades conceituais e contrastes dialéticos entre diferentes épocas e escolas de pensamento.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {conceptParallels.map((parallel, pIdx) => (
                  <div key={pIdx} className="p-4 rounded-xl bg-slate-900/70 border border-slate-800 space-y-2.5 hover:border-zinc-200/40 transition-colors">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-zinc-200 truncate">{parallel.concept}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-200/20 text-zinc-200 border border-zinc-200/30 font-mono font-bold shrink-0">
                        {parallel.similarityScore}% afinidade
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {parallel.summary}
                    </p>
                    <div className="pt-2 border-t border-slate-800/80 space-y-1 text-[11px]">
                      <div className="flex items-center justify-between text-slate-400">
                        <span className="text-[10px]">Corrente:</span>
                        <span className="text-slate-200 font-medium">{parallel.movement}</span>
                      </div>
                      <div className="flex items-center justify-between text-slate-400">
                        <span className="text-[10px]">Autores correlatos:</span>
                        <span className="text-amber-300 font-semibold truncate max-w-[200px]">{parallel.authors.join(', ')}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ABA 3: EXPORTAÇÃO ACADÊMICA & MARKDOWN */}
          {activeTab === 'citations' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-slate-900/50 border border-slate-800 flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold text-white flex items-center gap-2">
                    <BookmarkCheck className="w-4 h-4 text-amber-400" />
                    <span>Formatador Acadêmico com 1-Clique</span>
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    Citações normalizadas prontas para teses, artigos e bases de notas de segunda mente.
                  </p>
                </div>
                <button
                  onClick={() => handleCopy(citations.markdown, 'md-all')}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition-all shadow-md cursor-pointer"
                >
                  {copiedKey === 'md-all' ? <Check className="w-3.5 h-3.5" /> : <FileText className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'md-all' ? 'Nota Copiada!' : 'Copiar Nota Markdown (Obsidian)'}</span>
                </button>
              </div>

              <div className="space-y-3">
                {/* ABNT */}
                <div className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800 flex items-center justify-between gap-3">
                  <div className="space-y-1 flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider">Padrão ABNT (NBR 6023)</span>
                      <span className="text-[9px] text-slate-500">Brasil</span>
                    </div>
                    <p className="text-xs font-mono text-slate-200 truncate select-all">{citations.abnt}</p>
                  </div>
                  <button
                    onClick={() => handleCopy(citations.abnt, 'abnt')}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                  >
                    {copiedKey === 'abnt' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-amber-400" />}
                    <span>{copiedKey === 'abnt' ? 'Copiado' : 'Copiar ABNT'}</span>
                  </button>
                </div>

                {/* APA */}
                <div className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800 flex items-center justify-between gap-3">
                  <div className="space-y-1 flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider">Padrão APA (7ª Edição)</span>
                      <span className="text-[9px] text-slate-500">Internacional</span>
                    </div>
                    <p className="text-xs font-mono text-slate-200 truncate select-all">{citations.apa}</p>
                  </div>
                  <button
                    onClick={() => handleCopy(citations.apa, 'apa')}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                  >
                    {copiedKey === 'apa' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-amber-400" />}
                    <span>{copiedKey === 'apa' ? 'Copiado' : 'Copiar APA'}</span>
                  </button>
                </div>

                {/* Chicago */}
                <div className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800 flex items-center justify-between gap-3">
                  <div className="space-y-1 flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider">Chicago Manual of Style</span>
                      <span className="text-[9px] text-slate-500">Humanidades</span>
                    </div>
                    <p className="text-xs font-mono text-slate-200 truncate select-all">{citations.chicago}</p>
                  </div>
                  <button
                    onClick={() => handleCopy(citations.chicago, 'chicago')}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                  >
                    {copiedKey === 'chicago' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-amber-400" />}
                    <span>{copiedKey === 'chicago' ? 'Copiado' : 'Copiar Chicago'}</span>
                  </button>
                </div>

                {/* BibTeX */}
                <div className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800 flex items-center justify-between gap-3">
                  <div className="space-y-1 flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider">BibTeX (LaTeX)</span>
                      <span className="text-[9px] text-slate-500">Científico</span>
                    </div>
                    <pre className="text-[11px] font-mono text-slate-300 bg-black/50 p-2 rounded border border-slate-800/80 overflow-x-auto max-h-24">
                      {citations.bibtex}
                    </pre>
                  </div>
                  <button
                    onClick={() => handleCopy(citations.bibtex, 'bibtex')}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer self-start mt-2"
                  >
                    {copiedKey === 'bibtex' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-amber-400" />}
                    <span>{copiedKey === 'bibtex' ? 'Copiado' : 'Copiar BibTeX'}</span>
                  </button>
                </div>

                {/* CSL-JSON (Zotero / Mendeley / Pandoc) */}
                {citations.cslJson && (
                  <div className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800 flex items-center justify-between gap-3">
                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold text-zinc-300 uppercase tracking-wider">CSL-JSON (Zotero / Mendeley)</span>
                        <span className="text-[9px] text-slate-500">Interoperabilidade CSL</span>
                      </div>
                      <pre className="text-[11px] font-mono text-slate-300 bg-black/50 p-2 rounded border border-slate-800/80 overflow-x-auto max-h-24">
                        {citations.cslJson}
                      </pre>
                    </div>
                    <button
                      onClick={() => handleCopy(citations.cslJson || '', 'csl-json')}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer self-start mt-2"
                    >
                      {copiedKey === 'csl-json' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-zinc-300" />}
                      <span>{copiedKey === 'csl-json' ? 'Copiado' : 'Copiar CSL-JSON'}</span>
                    </button>
                  </div>
                )}

                {/* Prévia da Nota Markdown */}
                <div className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider">Nota Estruturada em Markdown (Obsidian / Notion / Logseq)</span>
                    <button
                      onClick={() => handleCopy(citations.markdown, 'md-box')}
                      className="text-[11px] text-amber-400 hover:underline flex items-center gap-1"
                    >
                      {copiedKey === 'md-box' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedKey === 'md-box' ? 'Copiado!' : 'Copiar'}</span>
                    </button>
                  </div>
                  <pre className="text-xs font-mono text-slate-300 bg-black/60 p-3 rounded-lg border border-slate-800/80 whitespace-pre-wrap leading-relaxed">
                    {citations.markdown}
                  </pre>
                </div>
              </div>
            </div>
          )}

          {/* ABA 4: MÍDIAS DO AUTOR */}
          {activeTab === 'media' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-slate-900/50 border border-slate-800 flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-white flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-400" />
                    <span>Conexão Multimodal & Retratos Canônicos</span>
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    Mídias visuais e retratos históricos atrelados ao pensador e suas obras.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {authorProfile?.image && (
                  <div className="rounded-xl overflow-hidden border border-slate-800 bg-black/50 space-y-2 p-2">
                    <div className="h-44 rounded-lg overflow-hidden">
                      <img src={authorProfile.image} alt={authorProfile.name} className="w-full h-full object-cover" />
                    </div>
                    <div className="p-1">
                      <span className="text-xs font-bold text-white block">{authorProfile.name}</span>
                      <span className="text-[10px] text-slate-400 block">{authorProfile.era}</span>
                    </div>
                  </div>
                )}

                {associatedMedia && (
                  <div className="rounded-xl overflow-hidden border border-amber-500/30 bg-amber-950/10 space-y-2 p-2">
                    <div className="h-44 rounded-lg overflow-hidden">
                      <img src={associatedMedia.src} alt={associatedMedia.title || 'Mídia ativa'} className="w-full h-full object-cover" />
                    </div>
                    <div className="p-1">
                      <span className="text-xs font-bold text-amber-300 block truncate">{associatedMedia.title || 'Mídia Capturada'}</span>
                      <span className="text-[10px] text-slate-400 block">Ativo do Nexus Extractor</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-slate-800 bg-slate-950/90 flex items-center justify-between text-xs text-slate-400 font-mono">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Ontologia Wikidata Q-ID: {authorProfile?.wikidataId || 'Q2054'}</span>
          </div>
          <span>Padrão NBR 6023:2018 Validado</span>
        </div>
      </div>
    </div>
  );
};
