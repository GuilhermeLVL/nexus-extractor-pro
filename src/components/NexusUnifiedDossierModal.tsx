import React, { useState, useEffect } from 'react';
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
import { DossierV2View } from './dossier/v2/DossierV2View';
import { limitationLabel, limitationReasonForUser } from '../services/dossier/dossierLabels';
import {
  buildEvidenceDossier,
  extractCleanSearchKeywords,
  queryWikipediaKnowledge,
  KnowledgeLookupError,
} from '../services/liveOsintHarvester';

type DossierTab = 'reverse-search' | 'dossier' | 'community';

export interface NexusUnifiedDossierModalProps {
  isOpen: boolean;
  onClose: () => void;
  imageUrl?: string | null;
  croppedImageUrl?: string | null;
  dimensions?: string;
  contextTitle?: string;
  /** 'reverse' e 'quotes' sao aceitos por compatibilidade e mapeados para abas existentes. */
  initialTab?: DossierTab | 'reverse' | 'quotes';
  mediaList?: any[];
  item?: MediaItem | null;
}

const normalizeTab = (tab?: string): DossierTab =>
  tab === 'reverse-search' || tab === 'reverse' ? 'reverse-search' : tab === 'community' ? 'community' : 'dossier';

const ORIGIN_LABEL: Record<string, string> = {
  'page-context': 'Página',
  'scraped-source': 'Página adicionada',
  wikipedia: 'Wikipedia',
  'ai-inference': 'Inferência da IA',
};

/** Detalhes tecnicos recolhidos (motivo original, codigos, comandos). */
const TechnicalDetails: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  <details className={`text-[10px] text-zinc-500 ${className}`}>
    <summary className="cursor-pointer hover:text-zinc-300">Detalhes técnicos</summary>
    <div className="mt-1 break-all space-y-0.5">{children}</div>
  </details>
);

const GEMINI_KEY_STORAGE = 'nexus_gemini_api_key';

const readStoredKey = (): string => {
  try {
    return (typeof window !== 'undefined' && localStorage.getItem(GEMINI_KEY_STORAGE)) || '';
  } catch {
    return '';
  }
};

export const NexusUnifiedDossierModal: React.FC<NexusUnifiedDossierModalProps> = ({
  isOpen,
  onClose,
  imageUrl: rawImageUrl,
  croppedImageUrl,
  dimensions,
  contextTitle,
  initialTab = 'dossier',
  item,
}) => {
  const imageUrl = rawImageUrl || croppedImageUrl || item?.src || item?.thumbSrc || null;
  const targetUrl = imageUrl || '';
  const effectiveDims = dimensions || (item?.width && item?.height ? `${item.width}x${item.height}` : undefined);
  const effectiveTitle = contextTitle || item?.alt || item?.title || '';

  const [activeTab, setActiveTab] = useState<DossierTab>(normalizeTab(initialTab));
  const [loading, setLoading] = useState<boolean>(true);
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
  // Motivo quando o dossie foi montado no navegador por falta do servidor
  const [offlineReason, setOfflineReason] = useState<string | null>(null);
  // Busca reversa por upload (somente dentro da extensao, via background)
  const [uploadSearchState, setUploadSearchState] = useState<{ busy: boolean; message?: string; isError?: boolean }>({ busy: false });

  const [apiKey, setApiKey] = useState<string>(readStoredKey);
  const [showKeyModal, setShowKeyModal] = useState<boolean>(false);
  const [tempApiKey, setTempApiKey] = useState<string>('');
  const [wikiSearchQuery, setWikiSearchQuery] = useState<string>('');
  const [wikiSearchResult, setWikiSearchResult] = useState<any>(null);
  const [searchingWiki, setSearchingWiki] = useState<boolean>(false);

  // Estados do Dossie v2 (Rastreabilidade Web, Timestamping e Zero Alucinacao)
  const [dossierV2, setDossierV2] = useState<NexusDossierV2 | null>(null);
  const [trackingWeb, setTrackingWeb] = useState<boolean>(false);
  const [sortCriteria, setSortCriteria] = useState<SortCriteria>('chronological_asc');

  const showToast = (text: string, isError = false) => {
    setToast({ text, isError });
    setTimeout(() => setToast(null), isError ? 5000 : 2500);
  };

  const authHeaders = (): Record<string, string> => {
    const key = readStoredKey() || apiKey;
    return key ? { 'x-gemini-api-key': key } : {};
  };

  const handleSaveApiKey = (keyToSave: string) => {
    const trimmed = keyToSave.trim();
    setApiKey(trimmed);
    try {
      if (trimmed) localStorage.setItem(GEMINI_KEY_STORAGE, trimmed);
      else localStorage.removeItem(GEMINI_KEY_STORAGE);
    } catch {
      // armazenamento indisponivel
    }
    showToast(trimmed ? 'Chave salva neste navegador. Gerando o dossiê de novo.' : 'Chave removida deste navegador.');
    setShowKeyModal(false);
    setReloadNonce((n) => n + 1);
  };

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

    const fetchDossier = async () => {
      const started = performance.now();
      try {
        const res = await fetch(apiUrl('/api/dossier/generate'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders() },
          body: JSON.stringify(requestBody()),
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

  const extensionRuntime = (globalThis as any).chrome?.runtime;
  const canUploadSearch = Boolean(extensionRuntime?.id && extensionRuntime?.sendMessage);

  const handleUploadSearch = () => {
    if (!canUploadSearch || !targetUrl) return;
    setUploadSearchState({ busy: true, message: 'Preparando envio...' });
    const payload = targetUrl.startsWith('data:') ? { dataUrl: targetUrl } : { imageUrl: targetUrl };
    extensionRuntime.sendMessage({ action: 'START_UPLOAD_REVERSE_SEARCH', ...payload }, (res: any) => {
      const err = extensionRuntime.lastError?.message || (!res?.success ? res?.error || 'falha desconhecida' : '');
      setUploadSearchState(
        err
          ? { busy: false, isError: true, message: `Não foi possível enviar o arquivo: ${err}` }
          : { busy: false, message: `Abertas ${res.engines.length} abas (${res.engines.join(', ')}). A imagem será colocada no campo de envio de cada site; confira cada aba. Alguns sites (ex.: Lenso) pedem que você aceite os termos antes de buscar — a extensão não aceita por você.` }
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
  const tokenCount = (dossier as any)?.tokenUsage?.totalTokenCount as number | undefined;
  const latency = dossier?.latencyMs ?? clientLatencyMs;

  const originBadge = (origin?: string) =>
    origin ? (
      <span className={`text-[9px] px-1.5 py-0.5 rounded border font-mono ${
        origin === 'ai-inference' ? 'border-amber-500/40 text-amber-300 bg-amber-500/10' : 'border-white/15 text-zinc-300 bg-zinc-800'
      }`}>
        {ORIGIN_LABEL[origin] || origin}
      </span>
    ) : null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 sm:p-6 bg-black/80 backdrop-blur-md animate-in fade-in duration-200"
    >
      {toast && (
        <div role={toast.isError ? 'alert' : 'status'} className={`absolute top-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-2 rounded-lg font-bold text-xs shadow-2xl max-w-[90vw] ${
          toast.isError ? 'bg-red-600 text-white' : 'bg-white text-black'
        }`}>
          {toast.isError ? <AlertCircle className="w-4 h-4" aria-hidden="true" /> : <CheckCircle2 className="w-4 h-4" aria-hidden="true" />}
          <span>{toast.text}</span>
        </div>
      )}

      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-4xl max-h-[90vh] bg-zinc-950 border border-white/15 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-zinc-200 animate-in zoom-in-95 duration-200"
      >
        {/* Header */}
        <div className="p-4 border-b border-white/10 flex items-center justify-between bg-zinc-950">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white text-black flex items-center justify-center font-bold shadow-sm">
              <Compass className="w-5 h-5 stroke-[2.5]" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white tracking-tight">Investigar mídia</h2>
              <p className="text-xs text-zinc-400">Busque a imagem na web, descubra a origem e veja comentários</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setTempApiKey(apiKey);
                setShowKeyModal(true);
              }}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-white/15 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 hover:text-white transition-all cursor-pointer"
              title="Configurar chave do Gemini neste navegador"
              aria-label="Configurar chave do Gemini"
            >
              <Key className="w-3.5 h-3.5 text-zinc-300" aria-hidden="true" />
              <span className="hidden sm:inline">{apiKey ? 'Chave local definida' : 'Chave Gemini'}</span>
            </button>

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
              title="Fechar (Esc)"
              aria-label="Fechar"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {showKeyModal && (
          <div className="absolute inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-zinc-900 border border-white/15 rounded-xl p-5 max-w-md w-full shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  <Key className="w-4 h-4 text-white" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-white">Chave do Gemini (opcional)</h3>
                </div>
                <button onClick={() => setShowKeyModal(false)} className="text-zinc-400 hover:text-white cursor-pointer" aria-label="Fechar" title="Fechar">
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              <p className="text-xs text-zinc-300 leading-relaxed">
                Por padrão, o Nexus usa a chave configurada no servidor. Esta chave é uma alternativa, enviada a cada consulta.
                Sem nenhuma chave, o dossiê usa apenas evidências reais (página de origem, Wikipedia e páginas adicionadas).
              </p>
              <p className="text-[11px] text-amber-300/90">
                A chave fica salva sem criptografia neste navegador e pode ser lida por scripts deste site.
              </p>
              <TechnicalDetails>
                <p>Servidor: variável GEMINI_API_KEY em .env.local. Esta chave vai no cabeçalho x-gemini-api-key e fica no localStorage.</p>
              </TechnicalDetails>
              <input
                type="password"
                value={tempApiKey}
                onChange={(e) => setTempApiKey(e.target.value)}
                aria-label="Chave do Gemini"
                placeholder="AIzaSy..."
                className="w-full px-3 py-2 bg-black border border-white/20 rounded-lg text-xs text-white placeholder-zinc-600 focus:outline-none focus:border-white font-mono"
              />
              <div className="flex items-center justify-between pt-2">
                <button onClick={() => handleSaveApiKey('')} className="text-xs text-zinc-400 hover:text-white hover:underline cursor-pointer">
                  Remover chave
                </button>
                <div className="flex gap-2">
                  <button onClick={() => setShowKeyModal(false)} className="px-3 py-1.5 rounded-lg bg-zinc-800 text-zinc-300 hover:bg-zinc-700 text-xs font-semibold cursor-pointer">
                    Cancelar
                  </button>
                  <button onClick={() => handleSaveApiKey(tempApiKey)} className="px-4 py-1.5 rounded-lg bg-white hover:bg-zinc-200 text-black font-semibold text-xs cursor-pointer">
                    Salvar
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Sub-header */}
        <div className="p-4 bg-zinc-950/80 border-b border-white/10 flex flex-col sm:flex-row gap-4 items-center justify-between">
          <div className="flex items-center gap-3 w-full sm:w-auto">
            {targetUrl ? (
              <img src={targetUrl} alt="Mídia investigada" className="w-12 h-12 rounded-lg object-cover border border-white/15 shrink-0" />
            ) : (
              <div className="w-12 h-12 rounded-lg bg-zinc-900 border border-white/10 flex items-center justify-center text-zinc-500 shrink-0">
                <Layers className="w-5 h-5" aria-hidden="true" />
              </div>
            )}
            <div className="min-w-0 flex-1 sm:max-w-xs">
              <p className="text-xs font-semibold text-white truncate">{effectiveTitle || 'Mídia sem título'}</p>
              <div className="flex items-center gap-2 mt-0.5">
                {effectiveDims && (
                  <span className="text-[10px] font-mono px-1.5 rounded bg-zinc-900 text-zinc-300 border border-white/10">{effectiveDims}</span>
                )}
                {dossier && (
                  <span className="text-[10px] text-zinc-300 flex items-center gap-0.5 font-medium">
                    <Shield className="w-2.5 h-2.5 text-white" aria-hidden="true" />
                    {dossier.aiUsed ? `Evidências + ${dossier.aiModel || 'IA'}` : 'Somente evidências (sem IA)'}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* No dock da extensao (~640 px) os rotulos longos estouravam: rolagem horizontal e rotulo curto */}
          <div className="flex p-1 rounded-xl bg-zinc-900/90 border border-white/10 gap-1 text-xs w-full sm:w-auto max-w-full overflow-x-auto shrink-0" role="tablist" aria-label="Seções da investigação">
            {([
              ['reverse-search', 'Buscar na web', 'Buscar', Globe],
              ['dossier', 'Dossiê', 'Dossiê', ClipboardList],
              ['community', 'Comentários', 'Comentários', MessageSquare],
            ] as const).map(([key, label, shortLabel, Icon]) => (
              <button
                key={key}
                role="tab"
                aria-selected={activeTab === key}
                onClick={() => setActiveTab(key)}
                title={label}
                className={`flex-1 sm:flex-initial py-1.5 px-3 rounded-lg font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
                  activeTab === key ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden lg:inline">{label}</span>
                <span className="lg:hidden">{shortLabel}</span>
                {key === 'community' && comments.length > 0 && (
                  <span className={`text-[9px] px-1.5 rounded-full font-bold font-mono ${activeTab === key ? 'bg-black text-white' : 'bg-zinc-800 text-zinc-300'}`}>
                    {comments.length}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 custom-scrollbar">
          {loading && (
            <div className="py-16 flex flex-col items-center justify-center text-center space-y-3" role="status">
              <div className="w-12 h-12 rounded-full border-2 border-white/20 border-t-white animate-spin" aria-hidden="true" />
              <p className="text-sm font-semibold text-zinc-200">Coletando evidências...</p>
              <p className="text-xs text-zinc-400">Baixando a imagem, consultando a Wikipedia e, se configurada, a IA</p>
            </div>
          )}

          {!loading && loadError && (() => {
            const reason = limitationReasonForUser(loadError.message);
            return (
              <div className="p-5 rounded-xl bg-red-950/40 border border-red-500/40 space-y-3" role="alert">
                <div className="flex items-center gap-2 text-sm font-bold text-red-200">
                  <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                  Dossiê não gerado
                </div>
                <p className="text-xs text-red-100/90 leading-relaxed">{reason.text}</p>
                {(reason.technical || loadError.code) && (
                  <TechnicalDetails className="text-red-300/80">
                    {reason.technical && <p>{reason.technical}</p>}
                    {loadError.code && <p className="font-mono">Código: {loadError.code}</p>}
                  </TechnicalDetails>
                )}
                <button
                  onClick={() => setReloadNonce((n) => n + 1)}
                  className="px-3 py-1.5 rounded-lg bg-white text-black text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> Tentar de novo
                </button>
              </div>
            );
          })()}

          {!loading && dossier && (
            <>
              {offlineReason && (
                <div className="p-3 rounded-lg bg-amber-950/40 border border-amber-500/40 text-xs text-amber-100 flex items-start gap-2" data-testid="dossier-offline">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="flex-1">
                    <div className="font-semibold">Sem o serviço do Nexus: dossiê montado no navegador</div>
                    <div className="text-amber-100/80 mt-0.5">{limitationReasonForUser(offlineReason).text}</div>
                    <TechnicalDetails className="text-amber-100/60 mt-1">
                      <p>{offlineReason}</p>
                    </TechnicalDetails>
                  </div>
                  <button
                    onClick={() => setReloadNonce((n) => n + 1)}
                    className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-[11px] font-semibold shrink-0 cursor-pointer"
                  >
                    Tentar de novo
                  </button>
                </div>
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

              {/* ABA: BUSCAR NA WEB */}
              {activeTab === 'reverse-search' && (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-zinc-900/60 border border-white/10 space-y-3">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Globe className="w-4 h-4" aria-hidden="true" /> Buscar na web
                    </span>
                    {dossier.directSearchLinks ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
                        {([
                          ['Google Lens', dossier.directSearchLinks.googleLens, 'Reconhecimento geral'],
                          ['TinEye', dossier.directSearchLinks.tineye, 'Ordena pela data em que encontrou'],
                          ['Yandex', dossier.directSearchLinks.yandex, 'Imagens parecidas'],
                          ['Bing', dossier.directSearchLinks.bingVisual, 'Produtos e páginas'],
                        ] as const).map(([label, href, hint]) => (
                          <a
                            key={label}
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center justify-between p-3 rounded-xl bg-zinc-900/90 hover:bg-zinc-800 border border-white/10 hover:border-white/30 transition-all group"
                          >
                            <div className="space-y-0.5">
                              <span className="text-xs font-semibold text-zinc-200 group-hover:text-white block">{label}</span>
                              <span className="text-[10px] text-zinc-400">{hint}</span>
                            </div>
                            <ArrowUpRight className="w-4 h-4 text-zinc-500 group-hover:text-white" aria-hidden="true" />
                          </a>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-zinc-400">
                        Esta imagem não tem um endereço público (é um recorte ou está embutida na página). Use o envio de arquivo abaixo.
                      </p>
                    )}
                    <div className="pt-2 border-t border-white/10 space-y-2">
                      <button
                        onClick={handleUploadSearch}
                        disabled={!canUploadSearch || uploadSearchState.busy}
                        className="w-full px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                        title={canUploadSearch ? 'Abre TinEye, Baidu e Lenso e coloca o arquivo no campo de envio' : 'Disponível apenas na extensão'}
                      >
                        {uploadSearchState.busy ? 'Preparando envio...' : 'Enviar arquivo para TinEye, Baidu e Lenso'}
                      </button>
                      {!canUploadSearch && (
                        <p className="text-[10px] text-zinc-500">O envio de arquivo só funciona na extensão instalada.</p>
                      )}
                      {uploadSearchState.message && !uploadSearchState.busy && (
                        <p className={`text-[11px] ${uploadSearchState.isError ? 'text-red-300' : 'text-zinc-300'}`}>{uploadSearchState.message}</p>
                      )}
                    </div>
                  </div>

                  {/* MOTOR DE RASTREAMENTO E HISTORICO FORENSE (DOSSIE V2) */}
                  <div className="p-4 rounded-xl bg-gradient-to-b from-zinc-900/90 to-zinc-950 border border-white/20 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
                      <div>
                        <span className="text-xs font-bold text-white flex items-center gap-1.5">
                          <ScanSearch className="w-4 h-4 text-zinc-300" aria-hidden="true" /> Descobrir origem
                        </span>
                        <p className="text-[11px] text-zinc-400 mt-0.5">
                          Procura onde a imagem aparece na web e a data mais antiga comprovada, inclusive no Internet Archive.
                        </p>
                      </div>
                      <button
                        onClick={() => handleTrackAppearances()}
                        disabled={trackingWeb}
                        className="px-3 py-1.5 rounded-lg bg-zinc-200 hover:bg-zinc-300 text-black font-bold text-xs flex items-center gap-1.5 disabled:opacity-50 cursor-pointer self-start sm:self-auto transition-colors"
                      >
                        {trackingWeb ? <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <ScanSearch className="w-3.5 h-3.5" aria-hidden="true" />}
                        <span>{trackingWeb ? 'Procurando...' : 'Descobrir origem'}</span>
                      </button>
                    </div>

                    {dossierV2 ? (
                      <DossierV2View dossier={dossierV2} onCopied={handleV2Copied} />
                    ) : null}
                    {!dossierV2 && (
                      <div className="p-4 text-center border border-dashed border-zinc-800 rounded-xl space-y-2">
                        <Clock className="w-6 h-6 mx-auto text-zinc-600" aria-hidden="true" />
                        <p className="text-xs text-zinc-400">
                          Clique em "Descobrir origem" para ver onde esta imagem aparece na web, a primeira publicação comprovada e a linha do tempo.
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="p-4 rounded-xl bg-zinc-900/60 border border-white/10 space-y-3">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4" aria-hidden="true" /> Consultar a Wikipedia
                    </span>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={wikiSearchQuery}
                        onChange={(e) => setWikiSearchQuery(e.target.value)}
                        aria-label="Termo para consultar na Wikipedia"
                        placeholder="Nome de pessoa, obra, produto ou lugar..."
                        className="flex-1 px-3 py-2 bg-zinc-950 border border-white/15 rounded-lg text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-white"
                        onKeyDown={(e) => e.key === 'Enter' && handleSearchKnowledge()}
                      />
                      <button
                        onClick={() => handleSearchKnowledge()}
                        disabled={searchingWiki || !wikiSearchQuery.trim()}
                        className="px-4 py-2 rounded-lg bg-white hover:bg-zinc-200 text-black text-xs font-semibold disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                      >
                        {searchingWiki ? <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />}
                        <span>Consultar</span>
                      </button>
                    </div>
                    {wikiSearchResult && (
                      <div className="p-3.5 rounded-lg bg-zinc-900 border border-white/15 space-y-2">
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-bold text-white">{wikiSearchResult.entityName}</h4>
                          <a href={wikiSearchResult.url} target="_blank" rel="noopener noreferrer" className="text-[11px] text-zinc-300 hover:text-white hover:underline flex items-center gap-1">
                            Abrir artigo <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                          </a>
                        </div>
                        {wikiSearchResult.titleMatch === false && (
                          <p className="text-[11px] text-amber-300" data-testid="wiki-title-mismatch">
                            Primeiro resultado da busca da Wikipedia; o título não corresponde aos termos consultados.
                          </p>
                        )}
                        <p className="text-xs text-zinc-300 leading-relaxed">{wikiSearchResult.extract || wikiSearchResult.description}</p>
                        {wikiSearchResult.via === 'navegador' && (
                          <p className="text-[10px] text-zinc-500">Consultado direto do navegador (serviço do Nexus indisponível).</p>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="p-4 rounded-xl bg-zinc-900/60 border border-white/10 space-y-3">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Fingerprint className="w-4 h-4" aria-hidden="true" /> Impressão digital
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                      <div className="p-3 rounded-xl bg-zinc-900/80 border border-white/10 space-y-1 sm:col-span-2">
                        <span className="text-zinc-400 text-[10px] font-bold block">Impressão digital do arquivo</span>
                        <span className="text-white font-mono text-[11px] block break-all">
                          {forensic?.sha256 || fingerprint?.sha256 || (fingerprintError ? `Indisponível: ${fingerprintError}` : 'Calculando...')}
                        </span>
                        <span className="text-zinc-500 text-[10px] block">Muda se qualquer parte do arquivo mudar.</span>
                      </div>
                      <div className="p-3 rounded-xl bg-zinc-900/80 border border-white/10 space-y-1">
                        <span className="text-zinc-400 text-[10px] font-bold block">Dimensões</span>
                        <span className="text-zinc-200 font-mono text-xs block">
                          {forensic?.dimensions ? `${forensic.dimensions} (${forensic.aspectRatio})` : 'Não informadas'}
                        </span>
                        {forensic?.mimeType && (
                          <span className="text-zinc-400 font-mono text-[10px] block">
                            {forensic.mimeType}{forensic.byteLength ? ` • ${(forensic.byteLength / 1024).toFixed(0)} KB` : ''}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-zinc-900/80 border border-white/10 space-y-1 text-xs">
                      <span className="text-zinc-400 text-[10px] font-bold block">Impressão digital visual</span>
                      <span className="text-zinc-200 text-xs block">
                        {fingerprint ? 'Calculada' : fingerprintError ? 'Indisponível' : 'Calculando...'}
                      </span>
                      <span className="text-zinc-500 text-[10px] block">
                        Reconhece a mesma imagem mesmo redimensionada ou recomprimida.
                      </span>
                      <TechnicalDetails>
                        <p>
                          Hash perceptual (DCT, 64 bits, calculado no navegador):{' '}
                          <span className="text-white font-mono" data-testid="dossier-phash">
                            {fingerprint?.pHash || (fingerprintError ? 'Indisponível' : 'Calculando...')}
                          </span>
                        </p>
                        <p>
                          Hash médio (8x8):{' '}
                          <span className="text-zinc-200 font-mono">{fingerprint?.aHash || (fingerprintError ? 'Indisponível' : 'Calculando...')}</span>
                        </p>
                        {fingerprint && (
                          <p>
                            Calculado sobre {fingerprint.width}x{fingerprint.height} px reais ({fingerprint.mimeType},{' '}
                            {(fingerprint.byteLength / 1024).toFixed(0)} KB, via {fingerprint.fetchedVia === 'proxy' ? 'proxy do servidor' : fingerprint.fetchedVia === 'inline' ? 'dados locais' : 'download direto'}).
                            Compare duas imagens pela distância de Hamming: até 5 bits indica a mesma imagem.
                          </p>
                        )}
                        <p>Impressão digital do arquivo: SHA-256 dos bytes.</p>
                      </TechnicalDetails>
                    </div>
                    {fingerprintError && <p className="text-[10px] text-amber-300/90">Não foi possível calcular a impressão digital no navegador: {fingerprintError}</p>}

                    {palette.length > 0 && (
                      <div className="pt-2 border-t border-white/10 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] text-zinc-400">
                          <span className="flex items-center gap-1">
                            <Palette className="w-3.5 h-3.5" aria-hidden="true" /> Paleta de cores {paletteLabel}
                          </span>
                          <span className="text-[10px] font-mono">{copiedHex ? `Copiado: ${copiedHex}` : 'Clique para copiar'}</span>
                        </div>
                        <div className="flex gap-2">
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
                  </div>

                  <div className="p-4 rounded-xl bg-zinc-900/60 border border-white/10 space-y-2.5">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Link2 className="w-4 h-4" aria-hidden="true" /> Adicionar página
                    </span>
                    <p className="text-xs text-zinc-400">
                      Cole o endereço de uma página onde a imagem aparece (Reddit, blog, fórum). Os comentários encontrados entram no dossiê com a origem indicada.
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="url"
                        value={newSourceUrl}
                        onChange={(e) => setNewSourceUrl(e.target.value)}
                        aria-label="Endereço da página"
                        placeholder="https://..."
                        className="flex-1 px-3 py-2 bg-zinc-950 border border-white/15 rounded-lg text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-white"
                        onKeyDown={(e) => e.key === 'Enter' && handleAddSourceUrl()}
                      />
                      <button
                        onClick={handleAddSourceUrl}
                        disabled={scrapingSource || !newSourceUrl.trim()}
                        className="px-4 py-2 rounded-lg bg-white hover:bg-zinc-200 text-black font-semibold text-xs flex items-center gap-1.5 disabled:opacity-50 shrink-0 cursor-pointer"
                      >
                        {scrapingSource ? <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Plus className="w-3.5 h-3.5" aria-hidden="true" />}
                        <span>{scrapingSource ? 'Lendo página...' : 'Adicionar'}</span>
                      </button>
                    </div>
                    {(dossier.scrapedSources || []).length > 0 && (
                      <ul className="space-y-1 pt-1">
                        {dossier.scrapedSources!.map((s) => (
                          <li key={s.url} className="text-[11px] flex items-center justify-between gap-2">
                            <span className="truncate text-zinc-300">{s.title || s.url}</span>
                            <span className={`font-mono shrink-0 ${s.status === 'failed' ? 'text-red-300' : 'text-zinc-400'}`}>
                              {s.status === 'failed' ? `não foi possível ler: ${s.error}` : `${s.commentsCount} comentário(s)`}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}

              {/* ABA: DOSSIE */}
              {activeTab === 'dossier' && (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-zinc-900/80 border border-white/20 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold text-white">Entidade</span>
                      {dossier.category && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-300 border border-zinc-700">{dossier.category}</span>
                      )}
                    </div>
                    <h3 className="text-lg font-bold text-white leading-tight">{dossier.entityName}</h3>
                    {dossier.entityBasis && <p className="text-[11px] text-zinc-400 italic">{dossier.entityBasis}</p>}
                    <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-line">{dossier.contextSummary}</p>
                    {(dossier.primarySourceEstimate || dossier.earliestDateEstimate) && (
                      <div className="pt-2 border-t border-zinc-800 space-y-1 text-xs">
                        {dossier.primarySourceEstimate && (
                          <div className="flex justify-between gap-2">
                            <span className="text-zinc-400">Fonte estimada (IA):</span>
                            <span className="text-white font-semibold text-right">{dossier.primarySourceEstimate}</span>
                          </div>
                        )}
                        {dossier.earliestDateEstimate && (
                          <div className="flex justify-between gap-2">
                            <span className="text-zinc-400">Data estimada (IA):</span>
                            <span className="text-white font-semibold text-right">{dossier.earliestDateEstimate}</span>
                          </div>
                        )}
                      </div>
                    )}
                    {(dossier.detectedText || []).length > 0 && (
                      <p className="text-[11px] text-zinc-400">Texto na imagem (IA): {dossier.detectedText!.join(' | ')}</p>
                    )}
                  </div>

                  <div className="p-4 rounded-xl bg-zinc-950/70 border border-zinc-800 space-y-3.5">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-zinc-300" aria-hidden="true" /> Histórico da origem
                    </span>
                    {dossier.provenanceTimeline.length === 0 ? (
                      <p className="text-xs text-zinc-400">Sem eventos com fonte verificável. Adicione o endereço da página de origem na aba Buscar na web.</p>
                    ) : (
                      <div className="relative pl-5 space-y-4 before:absolute before:left-2 before:top-1 before:bottom-1 before:w-[1.5px] before:bg-zinc-800">
                        {dossier.provenanceTimeline.map((step, idx) => (
                          <div key={idx} className="relative">
                            <div className="absolute -left-5 top-1 w-2.5 h-2.5 rounded-full bg-zinc-400 ring-4 ring-zinc-950" />
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[10px] font-bold text-zinc-400 font-mono">{step.period}</span>
                              <span className="text-xs font-semibold text-zinc-200">{step.event}</span>
                              {originBadge(step.origin)}
                            </div>
                            <p className="text-[11px] text-zinc-400 mt-0.5 break-all">{step.description}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {dossier.crossPlatformFootprint.length > 0 && (
                    <div className="p-4 rounded-xl bg-zinc-950/70 border border-zinc-800 space-y-3">
                      <span className="text-xs font-bold text-white flex items-center gap-1.5">
                        <Globe className="w-4 h-4 text-zinc-300" aria-hidden="true" /> Buscar em outras plataformas
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {dossier.crossPlatformFootprint.map((fp, idx) => (
                          <a
                            key={idx}
                            href={fp.queryUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-3 rounded-xl bg-zinc-900/70 hover:bg-zinc-800 border border-zinc-800 hover:border-white/30 transition-all group"
                          >
                            <span className="font-semibold text-xs text-zinc-200 group-hover:text-white flex items-center justify-between">
                              {fp.platform} <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                            </span>
                            <p className="text-[11px] text-zinc-400 mt-1">{fp.notes}</p>
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {dossierV2 && (
                    <div className="p-4 rounded-xl bg-zinc-950/70 border border-zinc-800 space-y-2" data-testid="dossier-tab-v2">
                      <span className="text-xs font-bold text-white flex items-center gap-1.5">
                        <ScanSearch className="w-4 h-4 text-zinc-300" aria-hidden="true" /> Origem e aparições
                      </span>
                      <DossierV2View dossier={dossierV2} onCopied={handleV2Copied} compact />
                    </div>
                  )}

                  {unavailable.length > 0 && (
                    <div className="p-4 rounded-xl bg-zinc-950/70 border border-zinc-800 space-y-2">
                      <span className="text-xs font-bold text-white flex items-center gap-1.5">
                        <AlertCircle className="w-4 h-4 text-zinc-300" aria-hidden="true" /> Limitações desta análise
                      </span>
                      <ul className="space-y-1">
                        {unavailable.map((u, idx) => {
                          const reason = limitationReasonForUser(u.reason);
                          return (
                            <li key={idx} className="text-[11px] text-zinc-400">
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
                    </div>
                  )}
                </div>
              )}

              {/* ABA: COMENTARIOS */}
              {activeTab === 'community' && (
                <div className="space-y-4">
                  {dossier.publicSentimentSummary && (
                    <div className="p-4 rounded-xl bg-zinc-900/80 border border-zinc-800 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-white flex items-center gap-1.5">
                          <BarChart3 className="w-4 h-4 text-zinc-300" aria-hidden="true" /> Resumo dos comentários
                        </span>
                        {originBadge(dossier.publicSentimentSummary.origin || 'ai-inference')}
                      </div>
                      <p className="text-xs text-zinc-300 leading-relaxed">{dossier.publicSentimentSummary.summaryText}</p>
                      {dossier.publicSentimentSummary.overallTone && (
                        <div className="p-2.5 rounded-lg bg-zinc-950/70 border border-zinc-800 text-xs text-zinc-400 flex items-start gap-2">
                          <Quote className="w-3.5 h-3.5 text-zinc-300 shrink-0 mt-0.5" aria-hidden="true" />
                          <span><strong>Tom:</strong> {dossier.publicSentimentSummary.overallTone}</span>
                        </div>
                      )}
                      {(dossier.publicSentimentSummary.topicClusters || []).map((tc, idx) => (
                        <div key={idx} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-zinc-200">{tc.topicName}</span>
                            <span className="text-white font-mono text-[11px]">~{tc.percentage}%</span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                            <div className="h-full rounded-full bg-white" style={{ width: `${Math.max(0, Math.min(100, tc.percentage))}%` }} />
                          </div>
                          <p className="text-[11px] text-zinc-400">{tc.description}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  {comments.length > 0 ? (
                    <div className="p-4 rounded-xl bg-zinc-950/70 border border-zinc-800 space-y-3">
                      <span className="text-xs font-bold text-white flex items-center gap-1.5">
                        <MessageSquare className="w-4 h-4 text-zinc-300" aria-hidden="true" /> Comentários coletados ({comments.length})
                      </span>
                      <div className="space-y-2.5">
                        {comments.map((cmt) => (
                          <div key={cmt.id} className="p-3 rounded-lg bg-zinc-900/80 border border-zinc-800 space-y-1.5">
                            <div className="flex items-center justify-between text-xs gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-bold text-zinc-200 truncate">{cmt.author || 'Autor não identificado'}</span>
                                <span className="text-zinc-400 font-mono text-[11px] truncate">{cmt.platform}</span>
                              </div>
                              {typeof cmt.relevanceScore === 'number' && (
                                <span
                                  className="px-2 py-0.5 rounded text-[10px] font-semibold bg-zinc-800 text-zinc-300 border border-zinc-700 shrink-0"
                                  title="Percentual de termos do título ou legenda presentes no comentário"
                                >
                                  Termos em comum {cmt.relevanceScore}%
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-zinc-200 leading-relaxed">"{cmt.text}"</p>
                            {cmt.highlightReason && <p className="text-[10px] text-zinc-500 break-all">{cmt.highlightReason}</p>}
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="p-6 rounded-xl border border-dashed border-zinc-800 text-center text-xs text-zinc-400">
                      Nenhum comentário real foi coletado. Adicione o endereço de uma discussão na aba Buscar na web.
                    </div>
                  )}

                  {(dossier.audienceProfiles || []).length > 0 && (
                    <div className="p-4 rounded-xl bg-zinc-950/70 border border-zinc-800 space-y-3">
                      <span className="text-xs font-bold text-white flex items-center gap-1.5">
                        <Users className="w-4 h-4 text-zinc-300" aria-hidden="true" /> Perfis de público
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {dossier.audienceProfiles!.map((aud, idx) => (
                          <div key={idx} className="p-3 rounded-lg bg-zinc-900/70 border border-zinc-800 text-xs space-y-1">
                            <span className="font-bold text-zinc-200">{aud.name}</span>
                            <p className="text-[11px] text-zinc-400">{aud.demographicContext}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-zinc-800 bg-zinc-950/90 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs text-zinc-400">
            {(latency != null || tokenCount != null || dossier?.source) && (
              <TechnicalDetails>
                {latency != null && <p className="font-mono">Tempo desta geração: {latency} ms</p>}
                {tokenCount != null && <p className="font-mono">Tokens informados pelo Gemini: {tokenCount}</p>}
                {dossier?.source && <p className="font-mono">Origem dos dados: {dossier.source}</p>}
                {offlineReason && <p>Para ativar o serviço de investigação do Nexus, rode "npm run dev" na pasta do projeto.</p>}
              </TechnicalDetails>
            )}
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              onClick={handleCopyMarkdown}
              disabled={loading || !dossier}
              className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 py-1.5 px-3.5 rounded-lg bg-white hover:bg-zinc-200 text-xs font-bold text-black disabled:opacity-50 cursor-pointer"
            >
              {copiedMarkdown ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
              <span>{copiedMarkdown ? 'Copiado' : 'Copiar relatório'}</span>
            </button>
            <button
              onClick={handleDownloadMarkdown}
              disabled={loading || !dossier}
              className="py-1.5 px-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-xs font-semibold text-zinc-200 border border-zinc-800 flex items-center gap-1 disabled:opacity-50 cursor-pointer"
              title="Baixar relatório (.md)"
              aria-label="Baixar relatório (.md)"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>.md</span>
            </button>
            <button
              onClick={onClose}
              className="py-1.5 px-3 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-xs font-medium text-zinc-300 hover:text-white border border-zinc-800 cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
