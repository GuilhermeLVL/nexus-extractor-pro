import React, { useState, useEffect, useRef } from 'react';
import {
  Compass, X, RefreshCw, Calendar, Globe, Shield,
  Copy, Check, Layers, ScanSearch, BookOpen, Fingerprint,
  Palette, ArrowUpRight, MessageSquare, ClipboardList,
  Users, BarChart3, Plus, Link2, Download,
  CheckCircle2, AlertCircle, AlertTriangle, Key, Quote,
  Clock
} from 'lucide-react';
import { MediaItem, NexusOriginDossier } from '../types';
import { NexusDossierV2, SortCriteria } from '../types/dossier';
import { apiUrl, readApiError } from '../services/apiBase';
import { fingerprintImage, ImageFingerprint } from '../utils/imageFingerprint';
import { verifyC2paManifest, C2paSummary } from '../services/dossier/c2paVerification';
import { DossierV2View } from './dossier/v2/DossierV2View';
import { WebSearchActions, ENGINE_LABELS } from './dossier/WebSearchActions';
import { useImportedResults } from '../hooks/useImportedResults';
import { MAX_IMPORTED_LINKS } from '../services/dossier/importedLinks';
import { dateConfidenceLabel, limitationLabel, limitationReasonForUser } from '../services/dossier/dossierLabels';
import {
  buildEvidenceDossier,
  extractCleanSearchKeywords,
  queryWikipediaKnowledge,
  KnowledgeLookupError,
} from '../services/liveOsintHarvester';

import { commentsToJson, commentsToMarkdown } from '../utils/commentTree';
import type { ScrapedSourceData } from '../types';

type DossierTab = 'reverse-search' | 'dossier' | 'community';

/** Exporta a discussao de uma pagina lida como arvore (RF-SRC-03). */
function downloadCommentsExport(source: ScrapedSourceData, format: 'md' | 'json') {
  const content = format === 'md' ? commentsToMarkdown(source) : commentsToJson(source);
  const blob = new Blob([content], { type: format === 'md' ? 'text/markdown' : 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `comentarios_${(source.domain || 'pagina').replace(/[^a-z0-9.-]+/gi, '_')}_${Date.now()}.${format}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface NexusUnifiedDossierModalProps {
  isOpen: boolean;
  onClose: () => void;
  imageUrl?: string | null;
  croppedImageUrl?: string | null;
  dimensions?: string;
  contextTitle?: string;
  /** Abre em Origem (resultado primeiro); 'community' abre Comentarios e 'details', Detalhes. Outros valores antigos caem em Origem. */
  initialTab?: DossierTab | 'reverse' | 'quotes' | 'details';
  mediaList?: any[];
  item?: MediaItem | null;
}

const normalizeTab = (tab?: string): DossierTab =>
  tab === 'community' ? 'community' : tab === 'details' ? 'dossier' : 'reverse-search';

const ORIGIN_LABEL: Record<string, string> = {
  'page-context': 'Página',
  'scraped-source': 'Página adicionada',
  wikipedia: 'Wikipedia',
  'ai-inference': 'Inferência da IA',
};

/** Detalhes tecnicos recolhidos (motivo original, codigos, comandos). */
const TechnicalDetails: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  <details className={`text-xs text-zinc-500 ${className}`}>
    <summary className="cursor-pointer hover:text-zinc-300">Detalhes técnicos</summary>
    <div className="mt-1 break-all space-y-0.5">{children}</div>
  </details>
);

export const NexusUnifiedDossierModal: React.FC<NexusUnifiedDossierModalProps> = ({
  isOpen,
  onClose,
  imageUrl: rawImageUrl,
  croppedImageUrl,
  dimensions,
  contextTitle,
  initialTab = 'reverse-search',
  item,
}) => {
  const imageUrl = rawImageUrl || croppedImageUrl || item?.src || item?.thumbSrc || null;
  const targetUrl = imageUrl || '';
  const effectiveDims = dimensions || (item?.width && item?.height ? `${item.width}x${item.height}` : undefined);
  const effectiveTitle = contextTitle || item?.alt || item?.title || '';

  const [activeTab, setActiveTab] = useState<DossierTab>(normalizeTab(initialTab));
  const [loading, setLoading] = useState<boolean>(true);
  // Segunda etapa: a IA (Gemini ou Ollama local) enriquece o dossie ja exibido.
  const [aiEnriching, setAiEnriching] = useState<string | null>(null);
  const [dossier, setDossier] = useState<NexusOriginDossier | null>(null);
  const [loadError, setLoadError] = useState<{ message: string; code?: string } | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [copiedMarkdown, setCopiedMarkdown] = useState<boolean>(false);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [newSourceUrl, setNewSourceUrl] = useState<string>('');
  const [scrapingSource, setScrapingSource] = useState<boolean>(false);
  const [toast, setToast] = useState<{ text: string; isError?: boolean } | null>(null);
  const [clientLatencyMs, setClientLatencyMs] = useState<number | null>(null);
  // Impressao digital calculada no navegador sobre os pixels/bytes reais
  const [fingerprint, setFingerprint] = useState<ImageFingerprint | null>(null);
  const [fingerprintError, setFingerprintError] = useState<string | null>(null);
  // Proveniencia C2PA (c2pa.org) do arquivo original, quando o site publica manifesto embutido
  const [c2paSummary, setC2paSummary] = useState<C2paSummary | null>(null);
  // Motivo quando o dossie foi montado no navegador por falta do servidor
  const [offlineReason, setOfflineReason] = useState<string | null>(null);
  // Busca reversa por upload (somente dentro da extensao, via background)
  const [uploadSearchState, setUploadSearchState] = useState<{ busy: boolean; message?: string; isError?: boolean }>({ busy: false });

  const [wikiSearchQuery, setWikiSearchQuery] = useState<string>('');
  const [wikiSearchResult, setWikiSearchResult] = useState<any>(null);
  const [searchingWiki, setSearchingWiki] = useState<boolean>(false);

  // Estados do Dossie v2 (Rastreabilidade Web, Timestamping e Zero Alucinacao)
  const [dossierV2, setDossierV2] = useState<NexusDossierV2 | null>(null);
  const [trackingWeb, setTrackingWeb] = useState<boolean>(false);
  const [sortCriteria, setSortCriteria] = useState<SortCriteria>('chronological_asc');
  // Links trazidos pelo usuario das paginas de resultado ("Importar para o Nexus"); entram no proximo "Descobrir origem"
  const { importedLinks, importSummary } = useImportedResults();

  // Tempo decorrido da busca de origem (feedback visivel: a busca leva de 5 a 30 s)
  const [elapsed, setElapsed] = useState(0);
  const resultsRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);

  const showToast = (text: string, isError = false) => {
    setToast({ text, isError });
    setTimeout(() => setToast(null), isError ? 5000 : 2500);
  };

  // Chaves de IA ficam no servidor (.env.local); o navegador nao guarda nem envia chave.
  const authHeaders = (): Record<string, string> => ({});

  const handleSearchKnowledge = async (customQuery?: string) => {
    const q = (customQuery || wikiSearchQuery || dossier?.entityName || effectiveTitle).trim();
    if (!q) return;
    setSearchingWiki(true);
    // Resultado anterior nao pode ficar na tela como se fosse desta consulta (B6)
    setWikiSearchResult(null);
    const report = (result: any, via: string) => {
      setWikiSearchResult(result ? { ...result, via } : null);
      if (!result) showToast(`Nenhum artigo da Wikipedia para "${q}".`);
      else if (result.titleMatch === false) showToast(`Primeiro resultado da busca: "${result.entityName}" (título não corresponde à consulta).`);
      else showToast(`Artigo encontrado: ${result.entityName}`);
    };
    try {
      let res: Response | null = null;
      try {
        res = await fetch(apiUrl('/api/osint/search-knowledge'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: q }),
        });
      } catch {
        res = null;
      }
      if (res && res.ok) {
        const data = await res.json();
        report(data.result, 'servidor');
        return;
      }
      if (res && res.status !== 502) {
        const err = await readApiError(res);
        showToast(`Consulta falhou: ${err.message}`, true);
        return;
      }
      // Servidor offline (ou sem acesso a Wikipedia): consulta direta do navegador (API com origin=*)
      const result = await queryWikipediaKnowledge(q);
      report(result, 'navegador');
    } catch (err: any) {
      const reason = err instanceof KnowledgeLookupError ? err.message : `falha de rede (${err?.message || 'desconhecida'})`;
      showToast(`Consulta falhou: ${reason}`, true);
    } finally {
      setSearchingWiki(false);
    }
  };

  const handleTrackAppearances = async (criteria: SortCriteria = sortCriteria) => {
    if (!targetUrl) return;
    setTrackingWeb(true);
    try {
      const knownUrls = [item?.sourceUrl, item?.postUrl].filter(Boolean) as string[];
      const res = await fetch(apiUrl('/api/dossier/track'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({
          imageUrl: targetUrl,
          title: effectiveTitle,
          sourceUrl: item?.sourceUrl,
          knownUrls,
          sortCriteria: criteria,
          // Mesmo formato do painel Investigar: { url, engine }, limite de 20
          userProvidedUrls: importedLinks.slice(0, MAX_IMPORTED_LINKS),
        }),
      });
      if (!res.ok) {
        const err = await readApiError(res);
        showToast(`Não foi possível descobrir a origem: ${limitationReasonForUser(err.message).text}`, true);
        return;
      }
      const data = await res.json();
      if (data.dossier) {
        setDossierV2(data.dossier);
        const found = data.dossier.stats.totalAppearancesFound;
        showToast(
          found > 0
            ? `Busca concluída: ${found} ${found === 1 ? 'aparição externa' : 'aparições externas'}.`
            : 'Busca concluída: nenhuma aparição externa encontrada nas fontes disponíveis.'
        );
      }
    } catch (err: any) {
      showToast(`Não foi possível descobrir a origem: o serviço do Nexus não respondeu (${err?.message || err}).`, true);
    } finally {
      setTrackingWeb(false);
    }
  };

  // Ordenacao e copia do relatorio v2 ficam no DossierV2View (compartilhado com o painel lateral)
  const handleV2Copied = (ok: boolean) =>
    showToast(ok ? 'Relatório copiado.' : 'Não foi possível copiar o relatório.', !ok);


  useEffect(() => {
    setActiveTab(normalizeTab(initialTab));
  }, [initialTab, isOpen]);

  // Cada aba comeca do topo (antes herdava a rolagem da aba anterior)
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [activeTab]);

  const isSearching = loading || trackingWeb;
  useEffect(() => {
    if (!isSearching) return;
    setElapsed(0);
    const started = Date.now();
    const timer = setInterval(() => setElapsed(Math.round((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [isSearching]);

  // Ao terminar um "Procurar de novo", leva o usuario ate a resposta (antes ficava abaixo da dobra)
  const wasTracking = useRef(false);
  useEffect(() => {
    if (wasTracking.current && !trackingWeb) resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    wasTracking.current = trackingWeb;
  }, [trackingWeb]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onClose]);

  const requestBody = (extra: Record<string, unknown> = {}) => ({
    imageUrl: targetUrl,
    title: effectiveTitle || undefined,
    dimensions: effectiveDims,
    sourceUrl: item?.sourceUrl,
    postUrl: item?.postUrl,
    sourceDomain: item?.sourceDomain,
    sourceTitle: item?.sourceTitle,
    contextualData: item?.contextualData,
    titleIsPageTitle: !contextTitle && item?.titleFromPage === true,
    ...extra,
  });

  useEffect(() => {
    if (!isOpen) return;
    if (!targetUrl) {
      setLoading(false);
      setDossier(null);
      setLoadError({ message: 'Nenhuma imagem selecionada para investigar.' });
      return;
    }

    let isMounted = true;
    setLoading(true);
    setLoadError(null);
    setOfflineReason(null);
    setCopiedMarkdown(false);

    const enrichWithAi = async (model: string) => {
      setAiEnriching(model);
      try {
        const res = await fetch(apiUrl('/api/dossier/generate'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders() },
          body: JSON.stringify(requestBody()),
        });
        if (!isMounted || !res.ok) return;
        const data: NexusOriginDossier = await res.json();
        if (!isMounted) return;
        setDossier(data);
        const v2 = (data as NexusOriginDossier & { dossierV2?: NexusDossierV2 }).dossierV2;
        if (v2) setDossierV2(v2);
        if (data.knowledge?.entityName || data.entityName) setWikiSearchQuery(data.knowledge?.entityName || data.entityName || '');
      } catch {
        // A primeira etapa (evidencias) continua valida; o motivo da IA aparece como indisponivel.
      } finally {
        if (isMounted) setAiEnriching(null);
      }
    };

    const fetchDossier = async () => {
      const started = performance.now();
      setAiEnriching(null);
      try {
        const res = await fetch(apiUrl('/api/dossier/generate'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders() },
          body: JSON.stringify(requestBody({ aiMode: 'skip' })),
        });
        if (!isMounted) return;
        setClientLatencyMs(Math.round(performance.now() - started));
        if (!res.ok) {
          const err = await readApiError(res);
          setDossier(null);
          setLoadError({ message: err.message, code: err.code });
          return;
        }
        const data: NexusOriginDossier = await res.json();
        setDossier(data);
        // /api/dossier/generate ja traz o v2 (proveniencia e aparicoes); rastrear depois atualiza
        const generatedV2 = (data as NexusOriginDossier & { dossierV2?: NexusDossierV2 }).dossierV2;
        if (generatedV2) setDossierV2(generatedV2);
        setWikiSearchQuery(data.knowledge?.entityName || data.entityName || '');
        if (data.aiPending) void enrichWithAi(data.aiPendingModel || 'IA');
      } catch (e: any) {
        if (!isMounted) return;
        // Servidor offline: monta o dossie de evidencias no proprio navegador (Wikipedia + contexto da pagina).
        // Raspagem de fontes e IA ficam indisponiveis e isso e declarado.
        const serverReason = `Servidor do Nexus inacessível em ${apiUrl('') || window.location.origin} (${e?.message || 'erro de rede'}). Para ler páginas adicionadas e usar a IA, rode "npm run dev" na pasta do projeto.`;
        try {
          const keywords = extractCleanSearchKeywords(effectiveTitle || item?.sourceTitle, targetUrl, item?.sourceDomain);
          let wiki = null;
          let wikiError: string | undefined;
          try {
            wiki = await queryWikipediaKnowledge(keywords, fetch, { requireTitleMatch: true });
          } catch (wikiErr: any) {
            wikiError = wikiErr instanceof KnowledgeLookupError ? wikiErr.message : String(wikiErr?.message || wikiErr);
          }
          if (!isMounted) return;
          const local = buildEvidenceDossier(
            {
              imageUrl: targetUrl,
              title: effectiveTitle || item?.sourceTitle,
              dimensions: effectiveDims,
              sourceUrl: item?.sourceUrl,
              postUrl: item?.postUrl,
              sourceDomain: item?.sourceDomain,
              contextualData: item?.contextualData,
              titleIsPageTitle: !contextTitle && item?.titleFromPage === true,
              imageFetchError: 'Calculado no navegador (veja a aba Buscar na web)',
            },
            { wiki, wikiError, keywords }
          );
          local.source = `browser-offline:${local.source}`;
          local.unavailable = [
            { field: 'server', reason: serverReason },
            ...local.unavailable.filter((u: { field: string }) => u.field !== 'sha256'),
          ];
          setDossier(local);
          setOfflineReason(serverReason);
          setWikiSearchQuery(local.knowledge?.entityName || local.entityName || '');
        } catch (localErr: any) {
          setDossier(null);
          setLoadError({ message: `${serverReason} O modo sem servidor também falhou: ${localErr?.message || localErr}`, code: 'SERVER_OFFLINE' });
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchDossier();
    return () => {
      isMounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, targetUrl, effectiveTitle, effectiveDims, reloadNonce]);

  useEffect(() => {
    if (!isOpen || !targetUrl) return;
    let active = true;
    setFingerprint(null);
    setFingerprintError(null);
    fingerprintImage(targetUrl)
      .then((fp) => active && setFingerprint(fp))
      .catch((err) => active && setFingerprintError(err?.message || 'Falha ao ler a imagem'));
    return () => {
      active = false;
    };
  }, [isOpen, targetUrl]);

  useEffect(() => {
    if (!isOpen || !targetUrl) return;
    let active = true;
    setC2paSummary(null);
    verifyC2paManifest(targetUrl).then((summary) => active && setC2paSummary(summary));
    return () => {
      active = false;
    };
  }, [isOpen, targetUrl]);

  const extensionRuntime = (globalThis as any).chrome?.runtime;
  const canUploadSearch = Boolean(extensionRuntime?.id && extensionRuntime?.sendMessage);

  const handleUploadSearch = (engines?: Array<'tineye' | 'baidu' | 'lenso'>) => {
    if (!canUploadSearch || !targetUrl) return;
    setUploadSearchState({ busy: true, message: 'Preparando envio...' });
    const payload = targetUrl.startsWith('data:') ? { dataUrl: targetUrl } : { imageUrl: targetUrl };
    extensionRuntime.sendMessage({ action: 'START_UPLOAD_REVERSE_SEARCH', ...payload, engines }, (res: any) => {
      const err = extensionRuntime.lastError?.message || (!res?.success ? res?.error || 'falha desconhecida' : '');
      setUploadSearchState(
        err
          ? { busy: false, isError: true, message: `Não foi possível enviar o arquivo: ${err}` }
          : { busy: false, message: `Abertas ${res.engines.length} abas (${res.engines.map((e: string) => ENGINE_LABELS[e] || e).join(', ')}). A imagem será colocada no campo de envio de cada site; confira cada aba. Alguns sites (ex.: Lenso) pedem que você aceite os termos antes de buscar — a extensão não aceita por você.` }
      );
    });
  };

  const handleAddSourceUrl = async () => {
    if (!newSourceUrl.trim() || !targetUrl) return;
    setScrapingSource(true);
    try {
      const existingUrls = (dossier?.scrapedSources || []).map((s) => s.url);
      const updatedUrls = [...new Set([...existingUrls, newSourceUrl.trim()])];
      const res = await fetch(apiUrl('/api/dossier/generate'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify(requestBody({ sources: updatedUrls })),
      });
      if (!res.ok) {
        const err = await readApiError(res);
        showToast(`Não foi possível adicionar a página: ${limitationReasonForUser(err.message).text}`, true);
        return;
      }
      const data: NexusOriginDossier = await res.json();
      setDossier(data);
      setNewSourceUrl('');
      const added = data.scrapedSources?.find((s) => s.url.includes(newSourceUrl.trim().replace(/^https?:\/\//, '')));
      if (added?.status === 'failed') {
        showToast(`Não foi possível ler a página: ${added.error || 'erro desconhecido'}`, true);
      } else {
        showToast(`Página adicionada (${added?.commentsCount ?? 0} comentário(s) encontrado(s)).`);
      }
    } catch (err: any) {
      showToast(`O serviço de investigação do Nexus não está disponível (${err?.message || 'rede'}).`, true);
    } finally {
      setScrapingSource(false);
    }
  };

  const fullMarkdown = (): string => {
    if (!dossier) return '';
    if (!fingerprint) return dossier.markdownDossier;
    const { pHash: perceptualHash, aHash: averageHash } = fingerprint;
    return [
      dossier.markdownDossier,
      '',
      '#### Impressão digital (calculada no navegador)',
      `- Impressão digital do arquivo (SHA-256): ${fingerprint.sha256}`,
      `- Impressão digital visual (hash perceptual DCT, 64 bits): ${perceptualHash}`,
      `- Impressão digital visual (hash médio 8x8): ${averageHash}`,
      `- Dimensões reais: ${fingerprint.width}x${fingerprint.height} (${fingerprint.mimeType}, ${fingerprint.byteLength} bytes)`,
      fingerprint.palette.length ? `- Paleta dos pixels: ${fingerprint.palette.join(' ')}` : '',
    ].filter(Boolean).join('\n');
  };

  const handleCopyMarkdown = () => {
    if (!dossier) return;
    navigator.clipboard.writeText(fullMarkdown());
    setCopiedMarkdown(true);
    showToast('Relatório copiado em Markdown.');
    setTimeout(() => setCopiedMarkdown(false), 2000);
  };

  const handleDownloadMarkdown = () => {
    if (!dossier) return;
    const blob = new Blob([fullMarkdown()], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dossie-${(dossier.entityName || 'nexus').toLowerCase().replace(/[^a-z0-9]/g, '-')}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopyHex = (hex: string) => {
    navigator.clipboard.writeText(hex);
    setCopiedHex(hex);
    setTimeout(() => setCopiedHex(null), 1500);
  };

  if (!isOpen) return null;

  const forensic = dossier?.forensicMetadata;
  const palette = fingerprint?.palette.length ? fingerprint.palette : forensic?.colorPalette || [];
  const paletteLabel = fingerprint?.palette.length
    ? '(calculada dos pixels)'
    : forensic?.paletteOrigin === 'ai-vision' ? '(estimada pela IA)' : '';
  const comments = dossier?.curatedComments || [];
  // Itens que o navegador conseguiu calcular deixam de constar como indisponiveis
  const unavailable = (dossier?.unavailable || []).filter(
    (u) => !(fingerprint && ['phash', 'palette', 'sha256'].includes(u.field))
  );
  const tokenCount = (dossier as any)?.tokenUsage?.totalTokenCount ?? (dossier as any)?.tokenUsage?.inputTokens;
  const latency = dossier?.latencyMs ?? clientLatencyMs;
  const searching = loading || trackingWeb;
  const externalFound = dossierV2 ? dossierV2.stats.totalAppearancesFound : 0;
  const earliest = dossierV2?.originProvenance.earliestDetectedDate;

  const originBadge = (origin?: string) =>
    origin ? (
      <span className={`text-xs px-1.5 py-0.5 rounded border font-mono ${
        origin === 'ai-inference' ? 'border-amber-500/40 text-amber-300 bg-amber-500/10' : 'border-white/15 text-zinc-300 bg-zinc-800'
      }`}>
        {ORIGIN_LABEL[origin] || origin}
      </span>
    ) : null;

  const statusText = !dossier
    ? loading ? 'Procurando…' : ''
    : dossier.aiUsed
      ? `Evidências + ${dossier.aiModel || 'IA'}`
      : aiEnriching
        ? 'Evidências prontas · IA analisando'
        : 'Somente evidências (sem IA)';

  const sectionTitle = (icon: React.ReactNode, text: string, extra?: React.ReactNode) => (
    <div className="flex items-center justify-between gap-2">
      <h3 className="text-sm font-semibold text-zinc-100 flex items-center gap-1.5">
        {icon}
        {text}
      </h3>
      {extra}
    </div>
  );

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-6 bg-black/80 animate-in fade-in duration-200"
    >
      {toast && (
        <div role={toast.isError ? 'alert' : 'status'} className={`absolute top-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-xs shadow-2xl max-w-[90vw] ${
          toast.isError ? 'bg-red-600 text-white' : 'bg-white text-black'
        }`}>
          {toast.isError ? <AlertCircle className="w-4 h-4" aria-hidden="true" /> : <CheckCircle2 className="w-4 h-4" aria-hidden="true" />}
          <span>{toast.text}</span>
        </div>
      )}

      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="nexus-investigate-title"
        className="relative w-full max-w-3xl max-h-[92vh] bg-zinc-950 border border-white/15 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-zinc-200 animate-in zoom-in-95 duration-200"
      >
        {/* Cabecalho: o que esta sendo investigado e o estado, numa linha so */}
        <header className="px-4 pt-4 pb-3 flex items-start gap-3 border-b border-white/10">
          {targetUrl ? (
            <img src={targetUrl} alt="Mídia investigada" className="w-12 h-12 rounded-lg object-cover border border-white/15 shrink-0 bg-zinc-900" />
          ) : (
            <div className="w-12 h-12 rounded-lg bg-zinc-900 border border-white/10 flex items-center justify-center text-zinc-500 shrink-0">
              <Layers className="w-5 h-5" aria-hidden="true" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h2 id="nexus-investigate-title" className="text-xs font-medium text-zinc-400">Investigar mídia</h2>
            <p className="text-sm font-semibold text-white truncate" title={effectiveTitle}>{effectiveTitle || 'Mídia sem título'}</p>
            <p className="text-xs text-zinc-400 flex items-center gap-1.5 mt-0.5 flex-wrap">
              {effectiveDims && <span className="font-mono text-zinc-300">{effectiveDims}</span>}
              {effectiveDims && statusText && <span aria-hidden="true">·</span>}
              {statusText && (
                <span className="inline-flex items-center gap-1" data-testid="dossier-status">
                  {aiEnriching ? <RefreshCw className="w-3 h-3 animate-spin" aria-hidden="true" /> : <Shield className="w-3 h-3" aria-hidden="true" />}
                  {statusText}
                </span>
              )}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
            title="Fechar (Esc)"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </header>

        <div className="px-4 py-2 border-b border-white/10">
          <div className="flex gap-1 text-xs" role="tablist" aria-label="Seções da investigação">
            {([
              ['reverse-search', 'Origem', ScanSearch],
              ['dossier', 'Detalhes', ClipboardList],
              ['community', 'Comentários', MessageSquare],
            ] as const).map(([key, label, Icon]) => (
              <button
                key={key}
                role="tab"
                aria-selected={activeTab === key}
                onClick={() => setActiveTab(key)}
                className={`py-1.5 px-3 rounded-lg font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                  activeTab === key ? 'bg-white text-black' : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{label}</span>
                {key === 'reverse-search' && dossierV2 && !searching && externalFound > 0 && (
                  <span className={`px-1.5 rounded-full font-mono ${activeTab === key ? 'bg-black text-white' : 'bg-zinc-800 text-zinc-300'}`}>{externalFound}</span>
                )}
                {key === 'community' && comments.length > 0 && (
                  <span className={`px-1.5 rounded-full font-mono ${activeTab === key ? 'bg-black text-white' : 'bg-zinc-800 text-zinc-300'}`}>{comments.length}</span>
                )}
              </button>
            ))}
          </div>
        </div>

        <div ref={bodyRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-6 custom-scrollbar">
          {offlineReason && (
            <div className="p-3 rounded-lg bg-amber-950/40 border border-amber-500/40 text-xs text-amber-100 flex items-start gap-2" data-testid="dossier-offline">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="flex-1">
                <div className="font-semibold">Sem o serviço do Nexus: resultados montados no navegador</div>
                <div className="text-amber-100/80 mt-0.5">{limitationReasonForUser(offlineReason).text}</div>
                <TechnicalDetails className="text-amber-100/60 mt-1">
                  <p>{offlineReason}</p>
                </TechnicalDetails>
              </div>
              <button onClick={() => setReloadNonce((n) => n + 1)} className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold shrink-0 cursor-pointer">
                Tentar de novo
              </button>
            </div>
          )}

          {!loading && loadError && (() => {
            const reason = limitationReasonForUser(loadError.message);
            return (
              <div className="p-4 rounded-xl bg-red-950/40 border border-red-500/40 space-y-3" role="alert">
                <div className="flex items-center gap-2 text-sm font-semibold text-red-200">
                  <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                  Não foi possível investigar esta mídia
                </div>
                <p className="text-xs text-red-100/90 leading-relaxed">{reason.text}</p>
                {(reason.technical || loadError.code) && (
                  <TechnicalDetails className="text-red-300/80">
                    {reason.technical && <p>{reason.technical}</p>}
                    {loadError.code && <p className="font-mono">Código: {loadError.code}</p>}
                  </TechnicalDetails>
                )}
                <button onClick={() => setReloadNonce((n) => n + 1)} className="px-3 py-1.5 rounded-lg bg-white text-black text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> Tentar de novo
                </button>
              </div>
            );
          })()}

          {/* ABA ORIGEM: a resposta primeiro (onde a imagem aparece e desde quando), depois as buscas manuais */}
          {activeTab === 'reverse-search' && targetUrl && (
            <>
              <section className="space-y-3" aria-label="Descobrir origem" aria-busy={searching}>
                {searching ? (
                  <div className="p-4 rounded-xl bg-zinc-900 border border-white/10 space-y-3" role="status" data-testid="origin-progress">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-white flex items-center gap-2">
                        <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                        Procurando onde esta imagem aparece…
                      </p>
                      <span className="text-xs font-mono text-zinc-400" aria-label={`${elapsed} segundos`}>{elapsed}s</span>
                    </div>
                    <p className="text-xs text-zinc-400">
                      Consultando a página de origem, o Wikimedia Commons (arquivo idêntico), o Internet Archive
                      {importedLinks.length > 0 ? ` e ${importedLinks.length} link(s) importado(s) dos buscadores` : ''}. Costuma levar de 5 a 30 segundos.
                    </p>
                    <div className="space-y-2" aria-hidden="true">
                      {[0, 1, 2].map((i) => (
                        <div key={i} className="h-14 rounded-lg bg-zinc-800/60 animate-pulse" />
                      ))}
                    </div>
                  </div>
                ) : dossierV2 ? (
                  <div className="flex flex-wrap items-start justify-between gap-3" data-testid="origin-summary">
                    <div className="min-w-0">
                      <p className="text-base font-semibold text-white">
                        {externalFound > 0
                          ? `Encontrada em ${externalFound} ${externalFound === 1 ? 'página externa' : 'páginas externas'}`
                          : 'Nenhuma aparição externa encontrada'}
                      </p>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        {earliest ? (
                          <>
                            Data mais antiga comprovada: <span className="text-zinc-100 font-medium">{new Date(earliest).toISOString().split('T')[0]}</span>
                            {' · '}
                            {dateConfidenceLabel(dossierV2.originProvenance.dateConfidenceLevel)}
                            {dossierV2.originProvenance.primarySourceUrl && (
                              <>
                                {' · '}
                                <a href={dossierV2.originProvenance.primarySourceUrl} target="_blank" rel="noopener noreferrer" className="text-zinc-200 hover:text-white underline underline-offset-2">
                                  ver fonte
                                </a>
                              </>
                            )}
                          </>
                        ) : (
                          'Nenhuma data comprovada nas fontes consultadas.'
                        )}
                        {externalFound === 0 && ' Tente os buscadores abaixo e importe os resultados.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleTrackAppearances()}
                      disabled={trackingWeb}
                      data-testid="modal-track-origin"
                      title={importedLinks.length > 0 ? `Inclui ${importedLinks.length} link(s) importado(s)` : 'Consultar as fontes de novo'}
                      className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-white/15 text-zinc-100 font-semibold text-xs flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      {importedLinks.length > 0 ? `Procurar de novo (+${importedLinks.length} importados)` : 'Procurar de novo'}
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-zinc-400">A busca automática não trouxe resultados.</p>
                    <button
                      type="button"
                      onClick={() => handleTrackAppearances()}
                      data-testid="modal-track-origin"
                      className="px-3 py-1.5 rounded-lg bg-white hover:bg-zinc-200 text-black font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <ScanSearch className="w-3.5 h-3.5" aria-hidden="true" /> Descobrir origem
                    </button>
                  </div>
                )}

                {dossierV2 && !searching && (
                  <div ref={resultsRef}>
                    <DossierV2View dossier={dossierV2} onCopied={handleV2Copied} linksFirst />
                  </div>
                )}
              </section>

              <section className="space-y-3 pt-5 border-t border-white/10" aria-label="Buscar na web">
                {sectionTitle(<Globe className="w-4 h-4 text-zinc-400" aria-hidden="true" />, 'Buscar em outros buscadores')}
                <p className="text-xs text-zinc-400 -mt-1">
                  Google Lens, TinEye, Yandex e outros acham cópias que as fontes automáticas não cobrem. Na página de resultados, clique em
                  “Importar para o Nexus” e depois em “Procurar de novo”.
                </p>
                <WebSearchActions
                  imageUrl={targetUrl}
                  directLinks={dossier?.directSearchLinks}
                  importedCount={importedLinks.length}
                  importSummary={importSummary}
                  onUploadSearch={handleUploadSearch}
                  uploadState={uploadSearchState}
                  canUploadSearch={canUploadSearch}
                />
              </section>

              <section className="space-y-3 pt-5 border-t border-white/10" aria-label="Adicionar página">
                {sectionTitle(<Link2 className="w-4 h-4 text-zinc-400" aria-hidden="true" />, 'Adicionar uma página que você encontrou')}
                <p className="text-xs text-zinc-400 -mt-1">
                  Cole o endereço de uma página onde a imagem aparece (Reddit, blog, fórum). O Nexus lê a página e os comentários, com a origem indicada.
                </p>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={newSourceUrl}
                    onChange={(e) => setNewSourceUrl(e.target.value)}
                    aria-label="Endereço da página"
                    placeholder="https://..."
                    disabled={!dossier}
                    className="flex-1 min-w-0 px-3 py-2 bg-zinc-900 border border-white/15 rounded-lg text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-white disabled:opacity-50"
                    onKeyDown={(e) => e.key === 'Enter' && handleAddSourceUrl()}
                  />
                  <button
                    onClick={handleAddSourceUrl}
                    disabled={scrapingSource || !newSourceUrl.trim() || !dossier}
                    className="px-3 py-2 rounded-lg bg-white hover:bg-zinc-200 text-black font-semibold text-xs flex items-center gap-1.5 disabled:opacity-50 shrink-0 cursor-pointer"
                  >
                    {scrapingSource ? <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Plus className="w-3.5 h-3.5" aria-hidden="true" />}
                    <span>{scrapingSource ? 'Lendo…' : 'Adicionar'}</span>
                  </button>
                </div>
                {(dossier?.scrapedSources || []).length > 0 && (
                  <ul className="divide-y divide-white/5 rounded-lg border border-white/10">
                    {dossier!.scrapedSources!.map((s) => (
                      <li key={s.url} className="text-xs flex items-center justify-between gap-2 px-3 py-2">
                        <a href={s.url} target="_blank" rel="noopener noreferrer" className="truncate text-zinc-200 hover:text-white hover:underline min-w-0">
                          {s.title || s.url}
                        </a>
                        <span className="flex items-center gap-2 shrink-0">
                          <span className={`font-mono ${s.status === 'failed' ? 'text-red-300' : 'text-zinc-400'}`}>
                            {s.status === 'failed' ? `não foi possível ler: ${s.error}` : `${s.commentsCount} comentário(s)`}
                          </span>
                          {s.status !== 'failed' && s.comments?.length > 0 && (
                            <span role="group" aria-label="Exportar comentários desta página" className="flex gap-1">
                              <button type="button" onClick={() => downloadCommentsExport(s, 'md')} className="px-1.5 py-0.5 rounded-lg border border-white/15 text-zinc-300 hover:text-white hover:border-white/40 cursor-pointer" aria-label={`Exportar comentários de ${s.title || s.url} em Markdown`}>
                                MD
                              </button>
                              <button type="button" onClick={() => downloadCommentsExport(s, 'json')} className="px-1.5 py-0.5 rounded-lg border border-white/15 text-zinc-300 hover:text-white hover:border-white/40 cursor-pointer" aria-label={`Exportar comentários de ${s.title || s.url} em JSON`}>
                                JSON
                              </button>
                            </span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          )}

          {activeTab !== 'reverse-search' && loading && (
            <div className="py-16 flex flex-col items-center justify-center text-center space-y-3" role="status">
              <div className="w-10 h-10 rounded-full border-2 border-white/20 border-t-white animate-spin" aria-hidden="true" />
              <p className="text-sm font-semibold text-zinc-200">Coletando evidências…</p>
              <p className="text-xs text-zinc-400">Baixando a imagem, consultando a Wikipédia e as fontes de origem</p>
            </div>
          )}

          {/* ABA DETALHES: o que se sabe sobre a imagem (IA rotulada), impressao digital e limitacoes */}
          {activeTab === 'dossier' && !loading && dossier && (
            <>
              {aiEnriching && (
                <p role="status" className="text-xs text-zinc-400 flex items-center gap-1.5" data-testid="dossier-ai-enriching">
                  <RefreshCw className="w-3 h-3 animate-spin" aria-hidden="true" />
                  A IA ({aiEnriching}) está analisando a imagem; os detalhes serão atualizados quando terminar.
                </p>
              )}
              {dossier.aiError && (() => {
                const reason = limitationReasonForUser(dossier.aiError);
                return (
                  <div className="p-3 rounded-lg bg-amber-950/40 border border-amber-500/40 text-xs text-amber-100 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="flex-1">
                      <span>IA não usada: {reason.text}</span>
                      {reason.technical && (
                        <TechnicalDetails className="text-amber-100/60 mt-1">
                          <p>{reason.technical}</p>
                        </TechnicalDetails>
                      )}
                    </div>
                  </div>
                );
              })()}

              <section className="space-y-2" aria-label="Entidade">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-semibold text-white leading-tight">{dossier.entityName}</h3>
                  {dossier.category && (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-300 border border-zinc-700 shrink-0">{dossier.category}</span>
                  )}
                </div>
                {dossier.entityBasis && <p className="text-xs text-zinc-400">{dossier.entityBasis}</p>}
                <p className="text-sm text-zinc-300 leading-relaxed whitespace-pre-line">{dossier.contextSummary}</p>
                {(dossier.primarySourceEstimate || dossier.earliestDateEstimate || (dossier.detectedText || []).length > 0) && (
                  <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs pt-1">
                    {dossier.primarySourceEstimate && (
                      <>
                        <dt className="text-zinc-400">Fonte estimada (IA)</dt>
                        <dd className="text-zinc-100">{dossier.primarySourceEstimate}</dd>
                      </>
                    )}
                    {dossier.earliestDateEstimate && (
                      <>
                        <dt className="text-zinc-400">Data estimada (IA)</dt>
                        <dd className="text-zinc-100">{dossier.earliestDateEstimate}</dd>
                      </>
                    )}
                    {(dossier.detectedText || []).length > 0 && (
                      <>
                        <dt className="text-zinc-400">Texto na imagem (IA)</dt>
                        <dd className="text-zinc-100">{dossier.detectedText!.join(' | ')}</dd>
                      </>
                    )}
                  </dl>
                )}
              </section>

              <section className="space-y-3 pt-5 border-t border-white/10" aria-label="Histórico da origem">
                {sectionTitle(<Calendar className="w-4 h-4 text-zinc-400" aria-hidden="true" />, 'Histórico')}
                {dossier.provenanceTimeline.length === 0 ? (
                  <p className="text-xs text-zinc-400">Sem eventos com fonte verificável. Adicione a página de origem na aba Origem.</p>
                ) : (
                  <ol className="relative pl-5 space-y-3 before:absolute before:left-[5px] before:top-1 before:bottom-1 before:w-px before:bg-zinc-800">
                    {dossier.provenanceTimeline.map((step, idx) => (
                      <li key={idx} className="relative">
                        <span className="absolute -left-5 top-1.5 w-2.5 h-2.5 rounded-full bg-zinc-400 ring-4 ring-zinc-950" aria-hidden="true" />
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs text-zinc-400 font-mono">{step.period}</span>
                          <span className="text-xs font-semibold text-zinc-100">{step.event}</span>
                          {originBadge(step.origin)}
                        </div>
                        <p className="text-xs text-zinc-400 mt-0.5 break-words">{step.description}</p>
                      </li>
                    ))}
                  </ol>
                )}
              </section>

              <section className="space-y-3 pt-5 border-t border-white/10" aria-label="Impressão digital">
                {sectionTitle(<Fingerprint className="w-4 h-4 text-zinc-400" aria-hidden="true" />, 'Impressão digital')}
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-xs">
                  <dt className="text-zinc-400">Arquivo (SHA-256)</dt>
                  <dd className="text-zinc-100 font-mono break-all">
                    {forensic?.sha256 || fingerprint?.sha256 || (fingerprintError ? `Indisponível: ${fingerprintError}` : 'Calculando…')}
                  </dd>
                  <dt className="text-zinc-400">Dimensões</dt>
                  <dd className="text-zinc-100 font-mono">
                    {forensic?.dimensions ? `${forensic.dimensions} (${forensic.aspectRatio})` : fingerprint ? `${fingerprint.width}x${fingerprint.height}` : 'Não informadas'}
                    {forensic?.mimeType ? ` · ${forensic.mimeType}${forensic.byteLength ? ` · ${(forensic.byteLength / 1024).toFixed(0)} KB` : ''}` : ''}
                  </dd>
                  <dt className="text-zinc-400">Visual</dt>
                  <dd className="text-zinc-100">
                    {fingerprint ? 'Calculada: reconhece a mesma imagem redimensionada ou recomprimida' : fingerprintError ? 'Indisponível' : 'Calculando…'}
                  </dd>
                </dl>
                <TechnicalDetails>
                  <p>
                    Hash perceptual (DCT, 64 bits, calculado no navegador):{' '}
                    <span className="text-white font-mono" data-testid="dossier-phash">
                      {fingerprint?.pHash || (fingerprintError ? 'Indisponível' : 'Calculando…')}
                    </span>
                  </p>
                  <p>
                    Hash médio (8x8): <span className="text-zinc-200 font-mono">{fingerprint?.aHash || (fingerprintError ? 'Indisponível' : 'Calculando…')}</span>
                  </p>
                  {fingerprint && (
                    <p>
                      Calculado sobre {fingerprint.width}x{fingerprint.height} px reais ({fingerprint.mimeType}, {(fingerprint.byteLength / 1024).toFixed(0)} KB, via{' '}
                      {fingerprint.fetchedVia === 'proxy' ? 'proxy do servidor' : fingerprint.fetchedVia === 'inline' ? 'dados locais' : 'download direto'}). Até 5 bits de
                      distância de Hamming indica a mesma imagem.
                    </p>
                  )}
                  {c2paSummary && !c2paSummary.hasManifest && (
                    <p>
                      Proveniência C2PA: {c2paSummary.error ? `não verificada (${c2paSummary.error})` : 'sem manifesto embutido (comum; não indica que a imagem é falsa).'}
                    </p>
                  )}
                </TechnicalDetails>

                {/* C2PA so ganha destaque quando ha manifesto de verdade */}
                {c2paSummary?.hasManifest && (
                  <div className="p-3 rounded-lg bg-zinc-900 border border-white/10 text-xs space-y-1">
                    <span className="font-semibold text-white flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5" aria-hidden="true" /> Manifesto C2PA encontrado
                      {c2paSummary.validationState ? ` · validação: ${c2paSummary.validationState}` : ''}
                    </span>
                    {c2paSummary.claimGenerator && <p className="text-zinc-400">Gerado por: {c2paSummary.claimGenerator}</p>}
                    {c2paSummary.actions.length > 0 && <p className="text-zinc-400">Ações declaradas: {c2paSummary.actions.join(', ')}</p>}
                    {c2paSummary.signatureIssuer && <p className="text-zinc-400">Assinado por: {c2paSummary.signatureIssuer}</p>}
                    {c2paSummary.signedAt && <p className="text-zinc-400">Data da assinatura: {c2paSummary.signedAt}</p>}
                  </div>
                )}

                {palette.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-zinc-400">
                      <span className="flex items-center gap-1">
                        <Palette className="w-3.5 h-3.5" aria-hidden="true" /> Paleta {paletteLabel}
                      </span>
                      <span className="font-mono" role="status">{copiedHex ? `Copiado: ${copiedHex}` : 'Clique para copiar'}</span>
                    </div>
                    <div className="flex gap-1.5">
                      {palette.map((hex, idx) => (
                        <button
                          key={idx}
                          onClick={() => handleCopyHex(hex)}
                          className="flex-1 h-7 rounded-lg border border-white/10 cursor-pointer"
                          style={{ backgroundColor: hex }}
                          title={`Copiar ${hex}`}
                          aria-label={`Copiar cor ${hex}`}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </section>

              <section className="space-y-3 pt-5 border-t border-white/10" aria-label="Consultar a Wikipedia">
                {sectionTitle(<BookOpen className="w-4 h-4 text-zinc-400" aria-hidden="true" />, 'Consultar a Wikipédia')}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={wikiSearchQuery}
                    onChange={(e) => setWikiSearchQuery(e.target.value)}
                    aria-label="Termo para consultar na Wikipedia"
                    placeholder="Pessoa, obra, produto ou lugar…"
                    className="flex-1 min-w-0 px-3 py-2 bg-zinc-900 border border-white/15 rounded-lg text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-white"
                    onKeyDown={(e) => e.key === 'Enter' && handleSearchKnowledge()}
                  />
                  <button
                    onClick={() => handleSearchKnowledge()}
                    disabled={searchingWiki || !wikiSearchQuery.trim()}
                    className="px-3 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-white/15 text-zinc-100 text-xs font-semibold disabled:opacity-50 flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    {searchingWiki ? <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />}
                    <span>Consultar</span>
                  </button>
                </div>
                {wikiSearchResult && (
                  <div className="p-3 rounded-lg bg-zinc-900 border border-white/10 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-semibold text-white">{wikiSearchResult.entityName}</h4>
                      <a href={wikiSearchResult.url} target="_blank" rel="noopener noreferrer" className="text-xs text-zinc-300 hover:text-white hover:underline flex items-center gap-1 shrink-0">
                        Abrir artigo <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                      </a>
                    </div>
                    {wikiSearchResult.titleMatch === false && (
                      <p className="text-xs text-amber-300" data-testid="wiki-title-mismatch">
                        Primeiro resultado da busca da Wikipédia; o título não corresponde aos termos consultados.
                      </p>
                    )}
                    <p className="text-xs text-zinc-300 leading-relaxed">{wikiSearchResult.extract || wikiSearchResult.description}</p>
                    {wikiSearchResult.via === 'navegador' && <p className="text-xs text-zinc-500">Consultado direto do navegador (serviço do Nexus indisponível).</p>}
                  </div>
                )}
              </section>

              {unavailable.length > 0 && (
                <section className="space-y-2 pt-5 border-t border-white/10" aria-label="Limitações desta análise">
                  {sectionTitle(<AlertCircle className="w-4 h-4 text-zinc-400" aria-hidden="true" />, 'Limitações desta análise')}
                  <ul className="space-y-1">
                    {unavailable.map((u, idx) => {
                      const reason = limitationReasonForUser(u.reason);
                      return (
                        <li key={idx} className="text-xs text-zinc-400">
                          <span className="text-zinc-200 font-semibold">{limitationLabel(u.field)}:</span> {reason.text}
                          {reason.technical && (
                            <TechnicalDetails>
                              <p>{reason.technical}</p>
                            </TechnicalDetails>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}
            </>
          )}

          {/* ABA COMENTARIOS */}
          {activeTab === 'community' && !loading && dossier && (
            <>
              {dossier.publicSentimentSummary && (
                <section className="space-y-3" aria-label="Resumo dos comentários">
                  {sectionTitle(<BarChart3 className="w-4 h-4 text-zinc-400" aria-hidden="true" />, 'Resumo dos comentários', originBadge(dossier.publicSentimentSummary.origin || 'ai-inference'))}
                  <p className="text-sm text-zinc-300 leading-relaxed">{dossier.publicSentimentSummary.summaryText}</p>
                  {dossier.publicSentimentSummary.overallTone && (
                    <p className="text-xs text-zinc-400 flex items-start gap-2">
                      <Quote className="w-3.5 h-3.5 text-zinc-400 shrink-0 mt-0.5" aria-hidden="true" />
                      <span><strong className="text-zinc-200">Tom:</strong> {dossier.publicSentimentSummary.overallTone}</span>
                    </p>
                  )}
                  {(dossier.publicSentimentSummary.topicClusters || []).map((tc, idx) => (
                    <div key={idx} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-zinc-200">{tc.topicName}</span>
                        <span className="text-white font-mono">~{tc.percentage}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                        <div className="h-full rounded-full bg-white" style={{ width: `${Math.max(0, Math.min(100, tc.percentage))}%` }} />
                      </div>
                      <p className="text-xs text-zinc-400">{tc.description}</p>
                    </div>
                  ))}
                </section>
              )}

              {comments.length > 0 ? (
                <section className="space-y-3" aria-label="Comentários coletados">
                  {sectionTitle(<MessageSquare className="w-4 h-4 text-zinc-400" aria-hidden="true" />, `Comentários coletados (${comments.length})`)}
                  <ul className="space-y-2">
                    {comments.map((cmt) => (
                      <li key={cmt.id} className="p-3 rounded-lg bg-zinc-900 border border-white/10 space-y-1.5">
                        <div className="flex items-center justify-between text-xs gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-semibold text-zinc-100 truncate">{cmt.author || 'Autor não identificado'}</span>
                            <span className="text-zinc-400 font-mono truncate">{cmt.platform}</span>
                          </div>
                          {typeof cmt.relevanceScore === 'number' && (
                            <span className="px-2 py-0.5 rounded text-xs bg-zinc-800 text-zinc-300 shrink-0" title="Percentual de termos do título ou legenda presentes no comentário">
                              Termos em comum {cmt.relevanceScore}%
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-200 leading-relaxed">“{cmt.text}”</p>
                        {cmt.highlightReason && <p className="text-xs text-zinc-500 break-words">{cmt.highlightReason}</p>}
                      </li>
                    ))}
                  </ul>
                </section>
              ) : (
                <div className="p-6 rounded-xl border border-dashed border-zinc-800 text-center space-y-2">
                  <p className="text-sm text-zinc-300">Nenhum comentário coletado ainda</p>
                  <p className="text-xs text-zinc-400">Adicione o endereço de uma discussão (Reddit, fórum, blog) e o Nexus lê os comentários com respostas e votos.</p>
                  <button type="button" onClick={() => setActiveTab('reverse-search')} className="text-xs text-zinc-100 underline underline-offset-2 hover:text-white cursor-pointer">
                    Adicionar uma página na aba Origem
                  </button>
                </div>
              )}

              {(dossier.audienceProfiles || []).length > 0 && (
                <section className="space-y-3 pt-5 border-t border-white/10" aria-label="Perfis de público">
                  {sectionTitle(<Users className="w-4 h-4 text-zinc-400" aria-hidden="true" />, 'Perfis de público')}
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {dossier.audienceProfiles!.map((aud, idx) => (
                      <li key={idx} className="p-3 rounded-lg bg-zinc-900 border border-white/10 text-xs space-y-1">
                        <span className="font-semibold text-zinc-200">{aud.name}</span>
                        <p className="text-zinc-400">{aud.demographicContext}</p>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}
        </div>

        {/* Rodape: exportar o relatorio completo */}
        <footer className="px-4 py-3 border-t border-white/10 flex items-center justify-between gap-3">
          <div className="text-xs text-zinc-400 min-w-0">
            {(latency != null || tokenCount != null || dossier?.source) && (
              <TechnicalDetails>
                {latency != null && <p className="font-mono">Tempo desta geração: {latency} ms</p>}
                {tokenCount != null && <p className="font-mono">Tokens informados pelo modelo: {tokenCount}</p>}
                {dossier?.source && <p className="font-mono">Origem dos dados: {dossier.source}</p>}
                {offlineReason && <p>Para ativar o serviço de investigação do Nexus, rode "npm run dev" na pasta do projeto.</p>}
              </TechnicalDetails>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleCopyMarkdown}
              disabled={loading || !dossier}
              className="flex items-center gap-1.5 py-1.5 px-3 rounded-lg bg-white hover:bg-zinc-200 text-xs font-semibold text-black disabled:opacity-50 cursor-pointer"
            >
              {copiedMarkdown ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
              <span>{copiedMarkdown ? 'Copiado' : 'Copiar relatório'}</span>
            </button>
            <button
              onClick={handleDownloadMarkdown}
              disabled={loading || !dossier}
              className="py-1.5 px-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-xs font-semibold text-zinc-200 border border-white/10 flex items-center gap-1 disabled:opacity-50 cursor-pointer"
              title="Baixar relatório (.md)"
              aria-label="Baixar relatório (.md)"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>.md</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
