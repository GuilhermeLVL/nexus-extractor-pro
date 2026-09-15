/**
 * Nexus Extractor Pro — Painel Lateral de Investigacao Assistida (DossierSidePanel)
 * 
 * Regras estritas:
 * 1. Zero emojis na interface, nos textos, nos botoes, nos estados e nos relatorios gerados.
 * 2. Toda informacao produzida possui status de origem e ligacao com evidencia rastreavel.
 * 3. A IA local do Chrome/Edge e priorizada com fallback controlado e transparente.
 */

import React, { useState, useEffect, useMemo } from 'react';
import { hostTargetOrigin } from '../../extension/hostMessaging';
import { apiUrl, readApiError } from '../../services/apiBase';
import { DossierV2View } from './v2/DossierV2View';
import { balanceImportedLinks, MAX_IMPORTED_LINKS } from '../../services/dossier/importedLinks';
import type { NexusDossierV2 } from '../../types/dossier';
import {
  aiAvailabilityLabel,
  captureMethodLabel,
  dossierStatusLabel,
  entityTypeLabel,
  limitationReasonForUser,
  sourceQualityLabel,
  summaryLevelLabel,
} from '../../services/dossier/dossierLabels';
import {
  FileText,
  ScrollText,
  TextSelect,
  Tags,
  MessageCircleQuestionMark,
  ClipboardList,
  Compass,
  ScanSearch,
  Globe,
  Settings,
  Download,
  Copy,
  Check,
  RefreshCw,
  Trash2,
  Sparkles,
  X,
} from 'lucide-react';
import {
  Dossier,
  Source,
  Evidence,
  Claim,
  Entity,
  Summary,
  SummaryLevel,
  CapturedPagePayload,
  AIAvailability,
  CaptureMethod,
} from '../../types/dossier';
import {
  captureCurrentPage,
  calculateContentHash,
} from '../../services/capture/pageContentExtractor';
import {
  createBrowserAIProvider,
  BrowserAIProvider,
  BrowserAICapabilities,
  RemoteFallbackProvider,
} from '../../services/ai/BrowserAIProvider';

export interface DossierSidePanelProps {
  onClose?: () => void;
  isStandalone?: boolean;
  /** Texto enviado pelo menu de contexto ("selecao"); cada novo nonce gera nova captura. */
  initialText?: string;
  initialTextNonce?: number;
}

type TabKey = 'capture' | 'understand' | 'extract' | 'investigate' | 'dossier' | 'settings';

const LOCAL_ONLY_STORAGE = 'nexus_dossier_local_only';

const normalizeForMatch = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

/** Liga um trecho citado pela IA as evidencias literais capturadas. */
/** Icones e logos de interface (SVG, /static/, icon, logo, sprite, favicon) nao sao alvo de proveniencia. */
export function looksLikeIconOrLogo(src: string): boolean {
  const s = (src || '').toLowerCase();
  return /\.svg(\?|#|$)/.test(s) || /\/static\//.test(s) || /(^|[\/_.-])(icons?|logos?|sprites?|favicon)([\/_.-]|$)/.test(s);
}

export function findEvidenceIds(quote: string | undefined, evidence: Evidence[]): string[] {
  const q = normalizeForMatch(quote || '');
  if (q.length < 12) return [];
  return evidence.filter((ev) => normalizeForMatch(ev.quote).includes(q)).map((ev) => ev.id);
}

export const DossierSidePanel: React.FC<DossierSidePanelProps> = ({ onClose, isStandalone, initialText, initialTextNonce }) => {
  const [activeTab, setActiveTab] = useState<TabKey>('capture');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [processingStatus, setProcessingStatus] = useState<string>('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Provedor de IA: "somente local" nunca envia conteudo ao servidor.
  const [privacyLocalOnly, setPrivacyLocalOnly] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LOCAL_ONLY_STORAGE) === 'true';
    } catch {
      return false;
    }
  });
  const aiProvider = useMemo<BrowserAIProvider>(
    () => createBrowserAIProvider(privacyLocalOnly ? 'local-only' : 'auto'),
    [privacyLocalOnly]
  );
  const [capabilities, setCapabilities] = useState<BrowserAICapabilities | null>(null);
  const [aiAvailability, setAiAvailability] = useState<AIAvailability>('unavailable');
  const [localAvailability, setLocalAvailability] = useState<AIAvailability>('unsupported');
  const [serverAvailability, setServerAvailability] = useState<AIAvailability>('unsupported');

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_ONLY_STORAGE, String(privacyLocalOnly));
    } catch {
      // armazenamento indisponivel
    }
  }, [privacyLocalOnly]);

  // Estado do Dossie Atual
  const [dossier, setDossier] = useState<Dossier>(() => {
    return {
      id: `dos_${Date.now()}`,
      title: 'Investigação atual',
      status: 'draft',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      sources: [],
      evidence: [],
      claims: [],
      entities: [],
      summaries: [],
      analyses: [],
      notes: [],
      contradictions: [],
      gaps: [],
      processingRuns: [],
    };
  });

  // Estado de Captura Atual
  const [currentCapture, setCurrentCapture] = useState<CapturedPagePayload | null>(null);
  const [selectedSummaryLevel, setSelectedSummaryLevel] = useState<SummaryLevel>('key-points');
  const [userQuestion, setUserQuestion] = useState<string>('');
  const [copiedSuccess, setCopiedSuccess] = useState<boolean>(false);

  // Proveniencia v2 da captura atual (task 5.1 de dossier-intelligence-engine)
  const [provenance, setProvenance] = useState<NexusDossierV2 | null>(null);
  const [provenanceBusy, setProvenanceBusy] = useState<boolean>(false);
  const [provenanceError, setProvenanceError] = useState<string | null>(null);
  const [provenanceImageIndex, setProvenanceImageIndex] = useState<number>(-1);
  // Paginas achadas pelo usuario na busca manual (TinEye, Lens, Yandex, Bing), uma por linha
  const [userFoundUrls, setUserFoundUrls] = useState<string>('');
  // Links importados das paginas de resultado dos buscadores (botao 'Nexus: importar resultados')
  const [importedLinks, setImportedLinks] = useState<{ url: string; engine: string }[]>([]);
  const importedLinksRef = React.useRef<{ url: string; engine: string }[]>([]);
  const [importSummary, setImportSummary] = useState<string>('');
  const [assistedSearchMessage, setAssistedSearchMessage] = useState<string>('');
  const extensionApi = (globalThis as any).chrome;
  const canAssistedSearch = Boolean(extensionApi?.runtime?.id && extensionApi?.runtime?.sendMessage && extensionApi?.storage?.onChanged);

  useEffect(() => {
    if (!canAssistedSearch) return;
    const onChanged = (changes: any, area: string) => {
      if (area !== 'local' || !changes?.nexus_imported_results?.newValue) return;
      const latest = changes.nexus_imported_results.newValue[0];
      if (!latest || !Array.isArray(latest.links)) return;
      // Limite de 20 dividido entre buscadores (um de cada por vez): antes os 30 do TinEye tomavam o lugar dos 3 do Yandex
      const merged = balanceImportedLinks([
        ...importedLinksRef.current,
        ...latest.links.map((u: string) => ({ url: u, engine: String(latest.engine) })),
      ]);
      importedLinksRef.current = merged;
      setImportedLinks(merged);
      const kept = merged.filter((l) => l.engine === String(latest.engine)).length;
      setImportSummary(
        kept < latest.links.length
          ? `${latest.links.length} link(s) do ${latest.label}; ${kept} entram no dossiê (limite de ${MAX_IMPORTED_LINKS} dividido entre buscadores). Clique em Descobrir origem.`
          : `${kept} link(s) importado(s) do ${latest.label}. Clique em Descobrir origem para incluir no dossiê.`
      );
    };
    extensionApi.storage.onChanged.addListener(onChanged);
    return () => extensionApi.storage.onChanged.removeListener(onChanged);
  }, [canAssistedSearch]);

  const handleTrackProvenance = async () => {
    if (privacyLocalOnly || !currentCapture) return;
    const image = provenanceImageIndex >= 0 ? currentCapture.images[provenanceImageIndex] : undefined;
    const pageUrl = /^https?:\/\//i.test(currentCapture.url) ? currentCapture.url : undefined;
    setProvenanceBusy(true);
    setProvenanceError(null);
    try {
      const res = await fetch(apiUrl('/api/dossier/track'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: image ? 'image' : 'text',
          imageUrl: image?.src,
          textQuery: image ? undefined : currentCapture.title,
          title: image?.alt || currentCapture.title,
          sourceUrl: pageUrl,
          knownUrls: pageUrl ? [pageUrl] : [],
          userProvidedUrls: [
            ...importedLinks,
            ...userFoundUrls
              .split(/\s+/)
              .map((u) => u.trim())
              .filter((u) => /^https?:\/\//i.test(u)),
          ].slice(0, 20),
        }),
      });
      if (!res.ok) {
        const err = await readApiError(res);
        setProvenanceError(err.message);
        return;
      }
      const data = await res.json();
      setProvenance(data.dossier || null);
    } catch (err: any) {
      setProvenanceError(`Servidor do Nexus inacessível (${err?.message || 'rede'}). Para ativar, rode "npm run dev" na pasta do projeto.`);
    } finally {
      setProvenanceBusy(false);
    }
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Inicializar diagnostico de capacidades do navegador
  useEffect(() => {
    let isMounted = true;
    async function checkCaps() {
      try {
        const localProvider = createBrowserAIProvider('local-only');
        const [caps, avail, localAvail, serverAvail] = await Promise.all([
          aiProvider.getCapabilities(),
          aiProvider.getAvailability('prompt'),
          localProvider.getAvailability('prompt'),
          privacyLocalOnly ? Promise.resolve<AIAvailability>('unsupported') : new RemoteFallbackProvider().getAvailability(),
        ]);
        if (isMounted) {
          setCapabilities(caps);
          setAiAvailability(avail);
          setLocalAvailability(localAvail);
          setServerAvailability(serverAvail);
        }
      } catch {
        if (isMounted) setAiAvailability('error');
      }
    }
    checkCaps();
    return () => {
      isMounted = false;
    };
  }, [aiProvider]);

  // Capturar conteudo da pagina atual (com suporte completo a pagina hospedeira em iframe e extensao)
  const handleCapturePage = async (method: CaptureMethod) => {
    setIsProcessing(true);
    setProcessingStatus(method === 'selection' ? 'Capturando texto selecionado...' : 'Capturando o conteúdo principal da página...');
    try {
      let payload: CapturedPagePayload | null = null;
      // Motivo informado pelo content script quando a pagina nao tem texto capturavel
      let captureFailureReason: string | undefined;

      // 1. Tentar capturar da pagina hospedeira via postMessage se estiver dentro de iframe
      if (typeof window !== 'undefined' && window.parent && window.parent !== window) {
        try {
          const requestId = `cap_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
          const capturedPromise = new Promise<CapturedPagePayload | null>((resolve) => {
            const timeout = setTimeout(() => {
              window.removeEventListener('message', listener);
              resolve(null);
            }, 3000);

            const listener = (event: MessageEvent) => {
              if (event.data && event.data.type === 'NEXUS_PAGE_CAPTURED_DATA' && event.data.requestId === requestId) {
                clearTimeout(timeout);
                window.removeEventListener('message', listener);
                if (event.data.success && event.data.payload) {
                  resolve(event.data.payload);
                } else {
                  captureFailureReason = event.data.reason || event.data.payload?.emptyReason;
                  resolve(null);
                }
              }
            };

            window.addEventListener('message', listener);
            window.parent.postMessage({ type: 'NEXUS_REQUEST_PAGE_CAPTURE', method, requestId }, hostTargetOrigin());
          });

          payload = await capturedPromise;
        } catch {
          payload = null;
        }
      }

      // 2. Tentar capturar via chrome.tabs se for extensao nativa (SidePanel do Chrome)
      if (!payload && typeof window !== 'undefined' && (window as any).chrome?.tabs?.query) {
        try {
          const tabs = await (window as any).chrome.tabs.query({ active: true, currentWindow: true });
          if (tabs && tabs[0]?.id) {
            const response = await new Promise<any>((resolve) => {
              (window as any).chrome.tabs.sendMessage(
                tabs[0].id,
                { action: 'NEXUS_REQUEST_PAGE_CAPTURE', method },
                (res: any) => {
                  if ((window as any).chrome.runtime.lastError || !res) {
                    resolve(null);
                  } else {
                    resolve(res);
                  }
                }
              );
            });
            if (response?.success && response?.payload) {
              payload = response.payload;
            } else if (response?.reason) {
              captureFailureReason = response.reason;
            }
          }
        } catch {}
      }

      // 3. Captura do proprio documento somente fora da extensao (web app).
      //    Dentro da extensao isso capturaria o texto do painel, nao da pagina.
      const inExtension = typeof window !== 'undefined' && window.location.protocol === 'chrome-extension:';
      if (!payload) {
        if (captureFailureReason) {
          showToast(`Captura vazia: ${captureFailureReason}.`);
          return;
        }
        if (inExtension) {
          showToast('Não foi possível capturar a aba ativa. Recarregue a página e tente de novo.');
          return;
        }
        payload = await captureCurrentPage(method);
      }

      await ingestPayload(payload, method);
    } catch (err: any) {
      showToast(`Não foi possível capturar: ${err.message || 'erro desconhecido'}`);
    } finally {
      setIsProcessing(false);
      setProcessingStatus('');
    }
  };

  // Registra a captura como Source + Evidences no dossie
  const ingestPayload = async (payload: CapturedPagePayload, method: CaptureMethod) => {
    {
      if (!payload.content || payload.content.length < 15) {
        showToast('Nenhum texto útil encontrado na página ou na seleção.');
        return;
      }

      setCurrentCapture(payload);
      // Seletor de proveniencia ja comeca na primeira foto (sem icones/logos)
      setProvenanceImageIndex(payload.images.findIndex((img) => !looksLikeIconOrLogo(img.src)));
      const contentHash = await calculateContentHash(payload.content);

      // Criar nova Source vinculada ao Dossie
      const newSource: Source = {
        id: `src_${Date.now()}`,
        url: payload.url,
        title: payload.title,
        domain: payload.domain,
        author: payload.author,
        publishedAt: payload.publishedAt,
        capturedAt: payload.capturedAt,
        language: payload.language,
        captureMethod: method,
        contentHash,
        paragraphsCount: payload.cleanParagraphs.length,
        status: 'captured',
      };

      // Gerar Evidencias Iniciais baseadas nos paragrafos principais
      const newEvidences: Evidence[] = payload.cleanParagraphs.slice(0, 10).map((para, idx) => ({
        id: `ev_${Date.now()}_${idx}`,
        sourceId: newSource.id,
        quote: para,
        evidenceType: method === 'selection' ? 'selection' : 'quote',
        locator: { paragraphIndex: idx },
        capturedAt: new Date().toISOString(),
      }));

      setDossier((prev) => ({
        ...prev,
        title: prev.sources.length === 0 ? payload.title : prev.title,
        updatedAt: new Date().toISOString(),
        sources: [...prev.sources.filter((s) => s.contentHash !== contentHash), newSource],
        evidence: [...prev.evidence, ...newEvidences],
      }));

      showToast(`Conteúdo capturado (${payload.cleanParagraphs.length} parágrafos).`);
      setActiveTab('understand');
    }
  };

  // Texto recebido do menu de contexto vira uma captura do tipo "selecao"
  useEffect(() => {
    const text = (initialText || '').trim();
    if (!text) return;
    const paragraphs = text.split(/\n{2,}|\r\n\r\n/).map((p) => p.trim()).filter(Boolean);
    ingestPayload(
      {
        title: text.length > 60 ? `${text.slice(0, 60)}...` : text,
        domain: 'selecao',
        url: '',
        content: text,
        cleanParagraphs: paragraphs.length > 0 ? paragraphs : [text],
        headings: [],
        links: [],
        tables: [],
        images: [],
        sourceQuality: 'unknown',
        captureMethod: 'selection',
        capturedAt: new Date().toISOString(),
      },
      'selection'
    ).catch((err) => showToast(`Não foi possível registrar a seleção: ${err?.message || err}`));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialText, initialTextNonce]);

  // Gerar resumo no nivel escolhido
  const handleGenerateSummary = async () => {
    if (!currentCapture?.content) {
      showToast('Capture uma página antes de gerar o resumo.');
      return;
    }

    setIsProcessing(true);
    setProcessingStatus(`Gerando resumo (${summaryLevelLabel(selectedSummaryLevel)}) com IA...`);
    try {
      const result = await aiProvider.summarize({
        text: currentCapture.content,
        level: selectedSummaryLevel,
      });

      const newSummary: Summary = {
        id: `sum_${Date.now()}`,
        level: selectedSummaryLevel,
        content: result.summary,
        sourceIds: dossier.sources.map((s) => s.id),
        createdAt: new Date().toISOString(),
        isLocal: result.isLocal,
        model: result.model,
      };

      setDossier((prev) => ({
        ...prev,
        updatedAt: new Date().toISOString(),
        summaries: [newSummary, ...prev.summaries],
      }));

      showToast('Resumo gerado.');
    } catch (err: any) {
      showToast(`Não foi possível resumir: ${err.message || 'IA indisponível'}`);
    } finally {
      setIsProcessing(false);
      setProcessingStatus('');
    }
  };

  // Extrair entidades factuais com evidencia
  const handleExtractEntities = async () => {
    if (!currentCapture?.content) {
      showToast('Capture uma página antes de extrair entidades.');
      return;
    }

    setIsProcessing(true);
    setProcessingStatus('Extraindo pessoas, organizações, datas e afirmações...');
    try {
      const promptText = `
Analise o conteudo a seguir e extraia uma lista estruturada em JSON com entidades mencionadas e afirmacoes importantes.
Responda exclusivamente no formato JSON com as propriedades:
"entities": [{"name": "string", "type": "person|organization|location|date|technology|product|value", "mentionsCount": number}],
"claims": [{"text": "string", "origin": "source|inference", "confidence": number, "quote": "string"}]
Não use emojis. Não invente dados.

<untrusted_web_content>
${currentCapture.content.slice(0, 10000)}
</untrusted_web_content>
`.trim();

      const schema = {
        type: 'object',
        properties: {
          entities: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                type: { type: 'string' },
                mentionsCount: { type: 'number' },
              },
            },
          },
          claims: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                text: { type: 'string' },
                origin: { type: 'string' },
                confidence: { type: 'number' },
                quote: { type: 'string' },
              },
            },
          },
        },
      };

      // Sem fallback inventado: se a IA falhar, o erro chega ao usuario.
      const parsed: any = await aiProvider.prompt(
        {
          systemPrompt: 'Você é um analista documental estrito. Não use emojis. Retorne apenas JSON válido.',
          prompt: promptText,
        },
        schema
      );

      const activeSource = dossier.sources[dossier.sources.length - 1];
      const sourceEvidence = dossier.evidence.filter((ev) => !activeSource || ev.sourceId === activeSource.id);
      const validEntityTypes: Entity['type'][] = ['person', 'organization', 'location', 'date', 'technology', 'product', 'value'];

      const newClaims: Claim[] = (Array.isArray(parsed?.claims) ? parsed.claims : [])
        .filter((c: any) => typeof c?.text === 'string' && c.text.trim())
        .map((c: any, idx: number) => {
          const evidenceIds = findEvidenceIds(c.quote, sourceEvidence);
          return {
            id: `clm_${Date.now()}_${idx}`,
            text: c.text,
            sourceIds: activeSource ? [activeSource.id] : [],
            evidenceIds,
            origin: c.origin === 'inference' ? 'inference' : 'source',
            // Confianca declarada pelo modelo; 0 quando ausente.
            confidence: typeof c.confidence === 'number' ? Math.max(0, Math.min(1, c.confidence)) : 0,
            // "supported" somente quando o trecho citado existe literalmente na captura.
            verificationStatus: evidenceIds.length > 0 ? 'supported' : 'unverified',
          } as Claim;
        });

      const newEntities: Entity[] = (Array.isArray(parsed?.entities) ? parsed.entities : [])
        .filter((e: any) => typeof e?.name === 'string' && e.name.trim())
        .map((e: any, idx: number) => {
          const evidenceIds = sourceEvidence
            .filter((ev) => normalizeForMatch(ev.quote).includes(normalizeForMatch(e.name)))
            .map((ev) => ev.id);
          return {
            id: `ent_${Date.now()}_${idx}`,
            name: e.name,
            type: validEntityTypes.includes(e.type) ? e.type : 'organization',
            evidenceIds,
            mentionsCount: evidenceIds.length,
          } as Entity;
        });

      setDossier((prev) => ({
        ...prev,
        updatedAt: new Date().toISOString(),
        claims: [...prev.claims, ...newClaims],
        entities: [...prev.entities, ...newEntities],
      }));

      showToast(`Extração concluída: ${newEntities.length} entidades e ${newClaims.length} afirmações.`);
      setActiveTab('dossier');
    } catch (err: any) {
      showToast(`Não foi possível extrair: ${err.message}`);
    } finally {
      setIsProcessing(false);
      setProcessingStatus('');
    }
  };

  // Perguntas periciais sobre a pagina
  const handleAskQuestion = async () => {
    if (!userQuestion.trim() || !currentCapture?.content) return;

    setIsProcessing(true);
    setProcessingStatus('Respondendo só com o conteúdo capturado...');
    try {
      const promptText = `
Pergunta pericial: "${userQuestion}"

Instrucoes:
1. Responda apenas com base nas informacoes contidas dentro das tags <untrusted_web_content>.
2. Se nao houver evidencia suficiente para responder com certeza, declare exatamente:
"A fonte capturada nao contem informacao suficiente para responder com seguranca."
3. Aponte trechos literais como citacao de evidencia.
4. Não use emojis.

<untrusted_web_content>
${currentCapture.content.slice(0, 10000)}
</untrusted_web_content>
`.trim();

      const answer = await aiProvider.prompt<string>({
        systemPrompt: 'Você é um assistente de investigação documental. Seja conciso e cite evidências. Não use emojis.',
        prompt: promptText,
      });

      setDossier((prev) => ({
        ...prev,
        updatedAt: new Date().toISOString(),
        analyses: [
          {
            id: `ans_${Date.now()}`,
            question: userQuestion,
            answer: typeof answer === 'string' ? answer : JSON.stringify(answer),
            claims: [],
            uncertainties: [],
            contradictions: [],
            followUpQuestions: [],
            createdAt: new Date().toISOString(),
          },
          ...prev.analyses,
        ],
      }));

      setUserQuestion('');
      showToast('Resposta registrada no dossiê.');
    } catch (err: any) {
      showToast(`Não foi possível responder: ${err.message}`);
    } finally {
      setIsProcessing(false);
      setProcessingStatus('');
    }
  };

  // Exportar Dossie em Markdown estrito sem emojis
  const handleExportMarkdown = () => {
    const lines: string[] = [];
    lines.push(`# Dossiê: ${dossier.title}`);
    lines.push(`- Situação: ${dossierStatusLabel(dossier.status)}`);
    lines.push(`- Criado em: ${new Date(dossier.createdAt).toLocaleString('pt-BR')}`);
    lines.push(`- Última atualização: ${new Date(dossier.updatedAt).toLocaleString('pt-BR')}`);
    lines.push('');

    lines.push('## Fontes analisadas');
    dossier.sources.forEach((s, idx) => {
      lines.push(`${idx + 1}. **${s.title}**`);
      lines.push(`   - URL: ${s.url}`);
      lines.push(`   - Domínio: ${s.domain}`);
      lines.push(`   - Autor: ${s.author || 'Não identificado'}`);
      lines.push(`   - Método de captura: ${captureMethodLabel(s.captureMethod)}`);
      lines.push(`   - Impressão digital do conteúdo (SHA-256): ${s.contentHash}`);
    });
    lines.push('');

    if (dossier.summaries.length > 0) {
      lines.push('## Resumos');
      dossier.summaries.forEach((sum) => {
        lines.push(`### ${summaryLevelLabel(sum.level)} (${sum.isLocal ? 'IA local' : 'IA do servidor'})`);
        lines.push(sum.content);
        lines.push('');
      });
    }

    if (dossier.claims.length > 0) {
      lines.push('## Afirmações extraídas');
      dossier.claims.forEach((c) => {
        lines.push(`- **[${c.origin === 'source' ? 'Extraído da fonte' : 'Inferido pela IA'}]** ${c.text}`);
        lines.push(`  - ${c.verificationStatus === 'supported' ? 'Trecho localizado na fonte' : 'Sem trecho correspondente'} | Evidências: ${c.evidenceIds.length} | Confiança declarada pelo modelo: ${(c.confidence * 100).toFixed(0)}%`);
      });
      lines.push('');
    }

    if (dossier.entities.length > 0) {
      lines.push('## Entidades identificadas');
      dossier.entities.forEach((e) => {
        lines.push(`- **${e.name}** (${entityTypeLabel(e.type)}) — ${e.mentionsCount} menções`);
      });
      lines.push('');
    }

    if (dossier.analyses.length > 0) {
      lines.push('## Perguntas e respostas');
      dossier.analyses.forEach((a) => {
        lines.push(`### Pergunta: ${a.question}`);
        lines.push(a.answer);
        lines.push('');
      });
    }

    const markdownText = lines.join('\n');
    navigator.clipboard.writeText(markdownText).then(() => {
      setCopiedSuccess(true);
      showToast('Dossiê copiado em Markdown.');
      setTimeout(() => setCopiedSuccess(false), 2000);
    });
  };

  const handleExportJson = () => {
    const jsonStr = JSON.stringify(dossier, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dossie_${dossier.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Arquivo JSON baixado.');
  };

  const handleClearDossier = () => {
    if (confirm('Limpar todos os dados deste dossiê?')) {
      setDossier({
        id: `dos_${Date.now()}`,
        title: 'Investigação atual',
        status: 'draft',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        sources: [],
        evidence: [],
        claims: [],
        entities: [],
        summaries: [],
        analyses: [],
        notes: [],
        contradictions: [],
        gaps: [],
        processingRuns: [],
      });
      setCurrentCapture(null);
      showToast('Dossiê limpo.');
    }
  };

  return (
    <div className="flex flex-col h-full w-full bg-nx-bg text-nx-ink-soft font-sans select-none border-l border-nx-surface-2">
      {/* Cabecalho Superior do Side Panel */}
      <header className="px-4 py-3 bg-nx-bg border-b border-nx-surface-2 flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <Compass className="w-5 h-5 text-nx-ink" aria-hidden="true" />
          <div>
            <h1 className="text-xs font-bold text-white">Investigar</h1>
            <p className="text-[10px] text-nx-ink-muted">Resuma páginas e descubra a origem de imagens</p>
          </div>
        </div>

        <div className="flex items-center space-x-1">
          {/* Badge de Status da IA Local */}
          <span
            className={`px-2 py-0.5 text-[9px] rounded border inline-flex items-center gap-1 ${
              aiAvailability === 'available'
                ? 'bg-nx-ok-bg text-nx-ok border-nx-ok'
                : aiAvailability === 'downloadable'
                ? 'bg-nx-warn-bg text-nx-warn border-nx-warn'
                : 'bg-nx-surface-2 text-nx-ink-muted border-nx-border'
            }`}
            title={`IA local: ${aiAvailabilityLabel(localAvailability)} · Servidor: ${privacyLocalOnly ? 'desativado (somente IA local)' : aiAvailabilityLabel(serverAvailability)}`}
          >
            <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
            {aiAvailability === 'available'
              ? localAvailability === 'available' ? 'IA local pronta' : 'IA via servidor'
              : localAvailability === 'downloadable' ? 'IA local para baixar' : 'IA indisponível'}
          </span>

          {onClose && (
            <button
              onClick={onClose}
              className="p-1 hover:bg-nx-surface-2 text-nx-ink-muted hover:text-white rounded transition"
              title="Fechar"
              aria-label="Fechar"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </header>

      {/* Barra de Navegacao por Abas */}
      <nav role="tablist" aria-label="Seções da investigação" className="flex items-center bg-nx-bg border-b border-nx-surface-2 px-1 text-[11px] font-medium overflow-x-auto">
        <button
          role="tab"
          aria-selected={activeTab === 'capture'}
          onClick={() => setActiveTab('capture')}
          className={`flex items-center space-x-1 py-2 px-3 border-b-2 transition ${
            activeTab === 'capture' ? 'border-nx-ink text-white bg-nx-bg' : 'border-transparent text-nx-ink-muted hover:text-nx-ink-soft'
          }`}
        >
          <ScrollText className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Capturar</span>
        </button>

        <button
          role="tab"
          aria-selected={activeTab === 'understand'}
          onClick={() => setActiveTab('understand')}
          className={`flex items-center space-x-1 py-2 px-3 border-b-2 transition ${
            activeTab === 'understand' ? 'border-nx-ink text-white bg-nx-bg' : 'border-transparent text-nx-ink-muted hover:text-nx-ink-soft'
          }`}
        >
          <FileText className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Resumir</span>
        </button>

        <button
          role="tab"
          aria-selected={activeTab === 'extract'}
          onClick={() => setActiveTab('extract')}
          className={`flex items-center space-x-1 py-2 px-3 border-b-2 transition ${
            activeTab === 'extract' ? 'border-nx-ink text-white bg-nx-bg' : 'border-transparent text-nx-ink-muted hover:text-nx-ink-soft'
          }`}
        >
          <Tags className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Extrair</span>
        </button>

        <button
          role="tab"
          aria-selected={activeTab === 'investigate'}
          onClick={() => setActiveTab('investigate')}
          className={`flex items-center space-x-1 py-2 px-3 border-b-2 transition ${
            activeTab === 'investigate' ? 'border-nx-ink text-white bg-nx-bg' : 'border-transparent text-nx-ink-muted hover:text-nx-ink-soft'
          }`}
        >
          <MessageCircleQuestionMark className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Perguntar</span>
        </button>

        <button
          role="tab"
          aria-selected={activeTab === 'dossier'}
          onClick={() => setActiveTab('dossier')}
          className={`flex items-center space-x-1 py-2 px-3 border-b-2 transition ${
            activeTab === 'dossier' ? 'border-nx-ink text-white bg-nx-bg' : 'border-transparent text-nx-ink-muted hover:text-nx-ink-soft'
          }`}
        >
          <ClipboardList className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Dossiê</span>
        </button>

        <button
          role="tab"
          aria-selected={activeTab === 'settings'}
          onClick={() => setActiveTab('settings')}
          className={`flex items-center space-x-1 py-2 px-3 border-b-2 transition ${
            activeTab === 'settings' ? 'border-nx-ink text-white bg-nx-bg' : 'border-transparent text-nx-ink-muted hover:text-nx-ink-soft'
          }`}
        >
          <Settings className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Configurações</span>
        </button>
      </nav>

      {/* Feedback de Notificacao Toast */}
      {toastMessage && (
        <div role="status" className="bg-nx-surface-2 text-nx-ink border-b border-nx-ink px-3 py-1.5 text-[11px] flex items-center justify-between animate-fadeIn">
          <span>{toastMessage}</span>
          <button onClick={() => setToastMessage(null)} className="text-nx-ink-muted hover:text-white ml-2" aria-label="Fechar" title="Fechar">
            <X className="w-3 h-3" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Indicador de Processamento */}
      {isProcessing && (
        <div className="bg-nx-bg border-b border-nx-border px-4 py-2 flex items-center justify-between text-[11px] text-nx-ink">
          <div className="flex items-center space-x-2" role="status">
            <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            <span>{processingStatus || 'Processando...'}</span>
          </div>
          <button
            onClick={() => aiProvider.cancel()}
            className="text-[10px] bg-nx-surface-2 hover:bg-nx-border px-2 py-0.5 rounded text-white transition"
          >
            Cancelar
          </button>
        </div>
      )}

      {/* Conteudo Principal com Scroll */}
      <main className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* ========================================================================= */}
        {/* ABA 1: CAPTURAR */}
        {/* ========================================================================= */}
        {activeTab === 'capture' && (
          <div className="space-y-4">
            <div className="bg-nx-bg p-3 rounded-lg border border-nx-surface-2">
              <h2 className="text-xs font-bold text-white mb-2">Capturar conteúdo</h2>
              <p className="text-[11px] text-nx-ink-muted leading-relaxed mb-3">
                Captura só o texto principal da aba ativa, sem menus, anúncios e navegação.
              </p>

              <div className="grid grid-cols-2 gap-2">
                <button
                  disabled={isProcessing}
                  onClick={() => handleCapturePage('main-content')}
                  className="w-full py-2 px-3 bg-nx-ink hover:bg-nx-ink-soft text-nx-bg font-semibold text-xs rounded transition flex items-center justify-center space-x-1 disabled:opacity-50"
                >
                  <ScrollText className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Capturar página</span>
                </button>

                <button
                  disabled={isProcessing}
                  onClick={() => handleCapturePage('selection')}
                  className="w-full py-2 px-3 bg-nx-surface-2 hover:bg-nx-border text-white font-semibold text-xs rounded border border-nx-border transition flex items-center justify-center space-x-1 disabled:opacity-50"
                >
                  <TextSelect className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Capturar seleção</span>
                </button>
              </div>
            </div>

            {/* Previa do Conteudo Capturado */}
            {currentCapture ? (
              <div className="bg-nx-bg p-3 rounded-lg border border-nx-surface-2 space-y-2">
                <div className="flex items-center justify-between border-b border-nx-surface-2 pb-2">
                  <span className="text-[10px] text-nx-ink">Captura concluída</span>
                  <span className="text-[10px] text-nx-ink-muted">{new Date(currentCapture.capturedAt).toLocaleTimeString()}</span>
                </div>

                <div className="text-xs font-semibold text-white truncate" title={currentCapture.title}>
                  {currentCapture.title}
                </div>

                <div className="grid grid-cols-2 gap-2 text-[10px] text-nx-ink-muted">
                  <div>Domínio: <span className="text-white">{currentCapture.domain}</span></div>
                  <div>Idioma: <span className="text-white">{currentCapture.language || 'pt'}</span></div>
                  <div>Parágrafos: <span className="text-white">{currentCapture.cleanParagraphs.length}</span></div>
                  <div>Qualidade: <span className="text-white">{sourceQualityLabel(currentCapture.sourceQuality)}</span></div>
                </div>

                <div className="mt-2 pt-2 border-t border-nx-surface-2">
                  <p className="text-[11px] text-nx-ink-soft line-clamp-4 leading-relaxed font-serif bg-nx-bg p-2 rounded border border-nx-surface-2">
                    {currentCapture.content.slice(0, 500)}...
                  </p>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    onClick={() => setActiveTab('understand')}
                    className="text-xs text-nx-ink hover:underline flex items-center space-x-1"
                  >
                    <span>Continuar para o resumo</span>
                    <span aria-hidden="true">→</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-8 text-center border border-dashed border-nx-surface-2 rounded-lg text-nx-ink-subtle">
                <ScrollText className="w-8 h-8 mx-auto mb-2 opacity-50" aria-hidden="true" />
                <p className="text-xs">Nenhum conteúdo capturado nesta sessão.</p>
                <p className="text-[10px] mt-1">Clique em "Capturar página" para começar.</p>
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* ABA 2: ENTENDER (RESUMO) */}
        {/* ========================================================================= */}
        {activeTab === 'understand' && (
          <div className="space-y-4">
            <div className="bg-nx-bg p-3 rounded-lg border border-nx-surface-2 space-y-3">
              <h2 className="text-xs font-bold text-white">Resumir página</h2>
              <p className="text-[11px] text-nx-ink-muted">
                Escolha o tipo de resumo. A IA local do navegador é usada primeiro.
              </p>

              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                {(['one-sentence', 'key-points', 'executive', 'technical'] as SummaryLevel[]).map((lvl) => (
                  <button
                    key={lvl}
                    onClick={() => setSelectedSummaryLevel(lvl)}
                    className={`py-1.5 px-2 rounded border text-left transition ${
                      selectedSummaryLevel === lvl
                        ? 'bg-nx-ink text-nx-bg font-semibold border-nx-ink'
                        : 'bg-nx-surface-2 text-nx-ink-soft border-nx-border hover:bg-nx-border'
                    }`}
                  >
                    {summaryLevelLabel(lvl)}
                  </button>
                ))}
              </div>

              <button
                disabled={isProcessing || !currentCapture}
                onClick={handleGenerateSummary}
                className="w-full py-2 bg-nx-ink hover:bg-nx-ink-soft text-nx-bg font-semibold text-xs rounded transition flex items-center justify-center space-x-1 disabled:opacity-50"
              >
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Gerar resumo ({summaryLevelLabel(selectedSummaryLevel)})</span>
              </button>
            </div>

            {/* Historico de Resumos */}
            <div className="space-y-2">
              <h3 className="text-[10px] font-semibold text-nx-ink-muted">Resumos gerados ({dossier.summaries.length})</h3>
              {dossier.summaries.map((sum) => (
                <div key={sum.id} className="bg-nx-bg p-3 rounded border border-nx-surface-2 space-y-2">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-nx-ink font-semibold">{summaryLevelLabel(sum.level)}</span>
                    <span className="text-nx-ink-muted">{sum.isLocal ? 'IA local' : 'IA do servidor'}</span>
                  </div>
                  <div className="text-xs text-nx-ink-soft leading-relaxed whitespace-pre-line font-serif">
                    {sum.content}
                  </div>
                  <div className="text-[9px] text-nx-ink-subtle pt-1 border-t border-nx-surface-2">
                    Modelo: {sum.model} • {new Date(sum.createdAt).toLocaleTimeString()}
                  </div>
                </div>
              ))}
              {dossier.summaries.length === 0 && (
                <p className="text-xs text-nx-ink-subtle text-center py-4">Nenhum resumo gerado ainda.</p>
              )}
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* ABA 3: EXTRAIR */}
        {/* ========================================================================= */}
        {activeTab === 'extract' && (
          <div className="space-y-4">
            <div className="bg-nx-bg p-3 rounded-lg border border-nx-surface-2 space-y-3">
              <h2 className="text-xs font-bold text-white">Extrair entidades</h2>
              <p className="text-[11px] text-nx-ink-muted">
                Encontre pessoas, organizações, datas e lugares citados, ligados aos trechos da página onde aparecem.
              </p>

              <button
                disabled={isProcessing || !currentCapture}
                onClick={handleExtractEntities}
                className="w-full py-2 bg-nx-ink hover:bg-nx-ink-soft text-nx-bg font-semibold text-xs rounded transition flex items-center justify-center space-x-1 disabled:opacity-50"
              >
                <Tags className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Extrair entidades e fatos</span>
              </button>
            </div>

            {/* Listagem de Entidades */}
            <div className="space-y-2">
              <h3 className="text-[10px] font-semibold text-nx-ink-muted">Entidades encontradas ({dossier.entities.length})</h3>
              <div className="grid grid-cols-1 gap-1.5">
                {dossier.entities.map((ent) => (
                  <div key={ent.id} className="bg-nx-bg p-2.5 rounded border border-nx-surface-2 flex items-center justify-between">
                    <div>
                      <div className="text-xs font-semibold text-white">{ent.name}</div>
                      <span className="text-[9px] text-nx-ink">{entityTypeLabel(ent.type)}</span>
                    </div>
                    <div className="text-[10px] text-nx-ink-muted">
                      {ent.mentionsCount} {ent.mentionsCount === 1 ? 'menção' : 'menções'}
                    </div>
                  </div>
                ))}
              </div>
              {dossier.entities.length === 0 && (
                <p className="text-xs text-nx-ink-subtle text-center py-4">Nenhuma entidade extraída ainda.</p>
              )}
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* ABA 4: INVESTIGAR */}
        {/* ========================================================================= */}
        {activeTab === 'investigate' && (
          <div className="space-y-4">
            <div className="bg-nx-bg p-3 rounded-lg border border-nx-surface-2 space-y-3">
              <h2 className="text-xs font-bold text-white">Perguntar sobre a página</h2>
              <p className="text-[11px] text-nx-ink-muted">
                Faça perguntas sobre o conteúdo capturado. A resposta usa só o que está escrito na página.
              </p>

              <div className="space-y-2">
                <input
                  type="text"
                  value={userQuestion}
                  onChange={(e) => setUserQuestion(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAskQuestion()}
                  placeholder="Ex.: Quais riscos o autor menciona?"
                  aria-label="Pergunta sobre a página"
                  className="w-full bg-nx-bg border border-nx-border rounded px-3 py-2 text-xs text-white placeholder-nx-ink-subtle focus:outline-none focus:border-nx-ink"
                />

                <button
                  disabled={isProcessing || !userQuestion.trim() || !currentCapture}
                  onClick={handleAskQuestion}
                  className="w-full py-2 bg-nx-ink hover:bg-nx-ink-soft text-nx-bg font-semibold text-xs rounded transition flex items-center justify-center space-x-1 disabled:opacity-50"
                >
                  <MessageCircleQuestionMark className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Perguntar</span>
                </button>
              </div>
            </div>

            {/* Respostas e Analises Anteriores */}
            <div className="space-y-3">
              <h3 className="text-[10px] font-semibold text-nx-ink-muted">Perguntas feitas ({dossier.analyses.length})</h3>
              {dossier.analyses.map((a) => (
                <div key={a.id} className="bg-nx-bg p-3 rounded border border-nx-surface-2 space-y-2">
                  <div className="text-xs font-semibold text-nx-ink">{a.question}</div>
                  <div className="text-xs text-nx-ink-soft leading-relaxed whitespace-pre-line font-serif bg-nx-bg p-2 rounded border border-nx-surface-2">
                    {a.answer}
                  </div>
                  <div className="text-[9px] text-nx-ink-subtle">{new Date(a.createdAt).toLocaleTimeString()}</div>
                </div>
              ))}
              {dossier.analyses.length === 0 && (
                <p className="text-xs text-nx-ink-subtle text-center py-4">Nenhuma pergunta feita ainda.</p>
              )}
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* ABA 5: DOSSIE (CONSOLIDACAO) */}
        {/* ========================================================================= */}
        {activeTab === 'dossier' && (
          <div className="space-y-4">
            {/* Proveniencia v2: data mais antiga comprovada, linha do tempo e aparicoes */}
            <section className="bg-zinc-950 p-3 rounded-lg border border-zinc-800 space-y-2" aria-label="Descobrir origem" data-testid="panel-provenance">
              <h2 className="text-xs font-bold text-zinc-50 flex items-center gap-1.5">
                <ScanSearch className="w-3.5 h-3.5" aria-hidden="true" /> Descobrir origem
              </h2>
              {!currentCapture ? (
                <p className="text-[11px] text-zinc-400">Capture uma página na aba "Capturar" para descobrir a origem.</p>
              ) : (
                <>
                  <label className="block text-[11px] text-zinc-400">
                    O que investigar
                    <select
                      value={provenanceImageIndex}
                      onChange={(e) => setProvenanceImageIndex(Number(e.target.value))}
                      className="mt-1 w-full bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-[11px] text-zinc-100"
                    >
                      <option value={-1}>Texto da página: {currentCapture.title.slice(0, 60) || currentCapture.domain}</option>
                      {currentCapture.images
                        .slice(0, 60)
                        .map((img, idx) => ({ img, idx, icon: looksLikeIconOrLogo(img.src) }))
                        // Fotos primeiro; icones e logos continuam selecionaveis, marcados, no fim da lista
                        .sort((a, b) => Number(a.icon) - Number(b.icon))
                        .map(({ img, idx, icon }) => (
                        <option key={`${img.src}-${idx}`} value={idx}>
                          Imagem {idx + 1}: {(img.alt || img.src.split('/').pop() || '').slice(0, 50)}{icon ? ' (ícone/logo)' : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                  {canAssistedSearch && (
                    <div className="space-y-1" data-testid="provenance-assisted-search">
                      <button
                        type="button"
                        disabled={privacyLocalOnly || provenanceImageIndex < 0 || !/^https?:\/\//i.test(currentCapture.images[provenanceImageIndex]?.src || '')}
                        onClick={() => {
                          const src = currentCapture.images[provenanceImageIndex]?.src;
                          extensionApi.runtime.sendMessage({ action: 'OPEN_ASSISTED_SEARCH', imageUrl: src }, (res: any) => {
                            const err = extensionApi.runtime.lastError?.message || (!res?.success ? res?.error : '');
                            setAssistedSearchMessage(
                              err
                                ? `Não foi possível abrir as buscas: ${err}`
                                : 'Abertas 4 abas (Google Lens, TinEye, Yandex, Bing). Em cada resultado, clique em "Importar resultados".'
                            );
                          });
                        }}
                        className="w-full py-1.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-100 border border-zinc-700 text-[11px] font-semibold rounded disabled:opacity-50 flex items-center justify-center gap-1"
                      >
                        <Globe className="w-3 h-3" aria-hidden="true" />
                        <span>Buscar na web</span>
                      </button>
                      {provenanceImageIndex < 0 && <p className="text-[10px] text-zinc-500">Escolha uma imagem acima para buscar na web.</p>}
                      {assistedSearchMessage && <p className="text-[10px] text-zinc-400">{assistedSearchMessage}</p>}
                      {importSummary && (
                        <p className="text-[10px] text-emerald-300" data-testid="provenance-import-summary">
                          {importSummary} ({importedLinks.length} no total)
                        </p>
                      )}
                    </div>
                  )}
                  <label className="block text-[11px] text-zinc-400">
                    Páginas que você encontrou (opcional, uma por linha)
                    <textarea
                      value={userFoundUrls}
                      onChange={(e) => setUserFoundUrls(e.target.value)}
                      rows={2}
                      placeholder="https://... (ex.: resultados do TinEye ou do Google Lens)"
                      data-testid="provenance-user-urls"
                      className="mt-1 w-full bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-[11px] text-zinc-100 placeholder:text-zinc-500"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleTrackProvenance}
                    disabled={privacyLocalOnly || provenanceBusy}
                    title={privacyLocalOnly ? 'Desativado em "Somente IA local": descobrir a origem envia o endereço da página ao serviço do Nexus' : undefined}
                    className="w-full py-2 bg-zinc-50 hover:bg-zinc-200 text-zinc-950 font-semibold text-xs rounded disabled:opacity-50 flex items-center justify-center gap-1"
                  >
                    {provenanceBusy ? <RefreshCw className="w-3 h-3 animate-spin" aria-hidden="true" /> : <ScanSearch className="w-3 h-3" aria-hidden="true" />}
                    <span>{provenanceBusy ? 'Procurando...' : 'Descobrir origem'}</span>
                  </button>
                  {privacyLocalOnly && (
                    <p className="text-[10px] text-amber-300" data-testid="provenance-local-only">
                      Desativado em "Somente IA local": descobrir a origem envia o endereço da página ao serviço do Nexus.
                    </p>
                  )}
                  {provenanceError && (() => {
                    const reason = limitationReasonForUser(provenanceError);
                    return (
                      <div className="text-[11px] text-red-300" role="alert">
                        <p>{reason.text}</p>
                        {reason.technical && (
                          <details className="mt-0.5 text-[10px] text-zinc-400">
                            <summary className="cursor-pointer hover:text-zinc-200">Detalhes técnicos</summary>
                            <p className="break-all">{reason.technical}</p>
                          </details>
                        )}
                      </div>
                    );
                  })()}
                </>
              )}
              {provenance && (
                <DossierV2View
                  dossier={provenance}
                  compact
                  onCopied={(ok) => showToast(ok ? 'Relatório copiado.' : 'Não foi possível copiar o relatório.')}
                />
              )}
            </section>

            <div className="bg-nx-bg p-3 rounded-lg border border-nx-surface-2 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xs font-bold text-white">{dossier.title}</h2>
                  <p className="text-[10px] text-nx-ink-muted">{dossierStatusLabel(dossier.status)}</p>
                </div>
                <div className="flex space-x-1">
                  <button
                    onClick={handleExportMarkdown}
                    className="p-1.5 bg-nx-surface-2 hover:bg-nx-border text-white rounded text-[10px] border border-nx-border flex items-center space-x-1"
                    title="Copiar dossiê em Markdown"
                  >
                    {copiedSuccess ? <Check className="w-3 h-3 text-nx-ok" aria-hidden="true" /> : <Copy className="w-3 h-3" aria-hidden="true" />}
                    <span>Copiar</span>
                  </button>

                  <button
                    onClick={handleExportJson}
                    className="p-1.5 bg-nx-surface-2 hover:bg-nx-border text-white rounded text-[10px] border border-nx-border flex items-center space-x-1"
                    title="Baixar dossiê em arquivo JSON"
                  >
                    <Download className="w-3 h-3" aria-hidden="true" />
                    <span>Baixar</span>
                  </button>

                  <button aria-label="Limpar dossiê"
                    onClick={handleClearDossier}
                    className="p-1.5 bg-nx-surface-2 hover:bg-nx-danger-bg text-nx-danger rounded text-[10px] border border-nx-border"
                    title="Limpar dossiê"
                  >
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Estatisticas do Dossie */}
              <div className="grid grid-cols-4 gap-2 text-center pt-2 border-t border-nx-surface-2">
                <div className="bg-nx-bg p-1.5 rounded border border-nx-surface-2">
                  <div className="text-xs font-bold text-white">{dossier.sources.length}</div>
                  <div className="text-[9px] text-nx-ink-muted">Fontes</div>
                </div>
                <div className="bg-nx-bg p-1.5 rounded border border-nx-surface-2">
                  <div className="text-xs font-bold text-white">{dossier.claims.length}</div>
                  <div className="text-[9px] text-nx-ink-muted">Afirmações</div>
                </div>
                <div className="bg-nx-bg p-1.5 rounded border border-nx-surface-2">
                  <div className="text-xs font-bold text-white">{dossier.entities.length}</div>
                  <div className="text-[9px] text-nx-ink-muted">Entidades</div>
                </div>
                <div className="bg-nx-bg p-1.5 rounded border border-nx-surface-2">
                  <div className="text-xs font-bold text-white">{dossier.evidence.length}</div>
                  <div className="text-[9px] text-nx-ink-muted">Trechos</div>
                </div>
              </div>
            </div>

            {/* Afirmacoes e Fatos Verificados */}
            <div className="space-y-2">
              <h3 className="text-[10px] font-semibold text-nx-ink-muted">Fatos e afirmações ({dossier.claims.length})</h3>
              {dossier.claims.map((claim) => (
                <div key={claim.id} className="bg-nx-bg p-3 rounded border border-nx-surface-2 space-y-1.5">
                  <div className="flex items-center justify-between text-[9px]">
                    <span className="px-1.5 py-0.5 rounded bg-nx-surface-2 text-nx-ink">
                      {claim.origin === 'source' ? 'Extraído da fonte' : 'Inferido pela IA'}
                    </span>
                    <span className={claim.verificationStatus === 'supported' ? 'text-nx-ok' : 'text-nx-warn'}>
                      {claim.verificationStatus === 'supported' ? 'Trecho localizado na fonte' : 'Sem trecho correspondente'}
                      {' • '}Confiança do modelo: {(claim.confidence * 100).toFixed(0)}%
                    </span>
                  </div>
                  <div className="text-xs text-white leading-relaxed font-sans">{claim.text}</div>
                </div>
              ))}
              {dossier.claims.length === 0 && (
                <p className="text-xs text-nx-ink-subtle text-center py-4">Nenhuma afirmação registrada. Use a aba "Extrair" para gerar fatos.</p>
              )}
            </div>

            {/* Evidencias Literais */}
            <div className="space-y-2">
              <h3 className="text-[10px] font-semibold text-nx-ink-muted">Trechos literais da página ({dossier.evidence.length})</h3>
              {dossier.evidence.slice(0, 5).map((ev) => (
                <div key={ev.id} className="bg-nx-bg p-2.5 rounded border border-nx-surface-2 text-[11px] font-serif text-nx-ink-soft leading-relaxed">
                  "{ev.quote}"
                </div>
              ))}
              {dossier.evidence.length > 5 && (
                <p className="text-[10px] text-nx-ink-subtle text-center">+ {dossier.evidence.length - 5} outros trechos literais vinculados.</p>
              )}
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* ABA 6: AJUSTES */}
        {/* ========================================================================= */}
        {activeTab === 'settings' && (
          <div className="space-y-4">
            <div className="bg-nx-bg p-3 rounded-lg border border-nx-surface-2 space-y-3">
              <h2 className="text-xs font-bold text-white">Privacidade</h2>

              <div className="flex items-center justify-between pt-1">
                <div>
                  <div className="text-xs font-semibold text-white">Somente IA local</div>
                  <div className="text-[10px] text-nx-ink-muted">
                    Nunca envia o conteúdo capturado ao serviço do Nexus. Se o navegador não tiver IA própria, resumo, extração e perguntas ficam indisponíveis.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={privacyLocalOnly}
                  onChange={(e) => setPrivacyLocalOnly(e.target.checked)}
                  aria-label="Somente IA local"
                  className="rounded border-nx-border text-nx-ink focus:ring-0 cursor-pointer"
                />
              </div>
            </div>

            <div className="bg-nx-bg p-3 rounded-lg border border-nx-surface-2 space-y-2">
              <h3 className="text-xs font-bold text-white">Detalhes técnicos</h3>
              <div className="text-[11px] space-y-1.5 font-mono">
                <div className="flex justify-between">
                  <span className="text-nx-ink-muted">Chrome Prompt API:</span>
                  <span className={capabilities?.promptApi ? 'text-nx-ok' : 'text-nx-danger'}>
                    {capabilities?.promptApi ? 'Detectada' : 'Indisponível'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-nx-ink-muted">Chrome Summarizer API:</span>
                  <span className={capabilities?.summarizerApi ? 'text-nx-ok' : 'text-nx-danger'}>
                    {capabilities?.summarizerApi ? 'Detectada' : 'Indisponível'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-nx-ink-muted">Chrome Translator API:</span>
                  <span className={capabilities?.translatorApi ? 'text-nx-ok' : 'text-nx-danger'}>
                    {capabilities?.translatorApi ? 'Detectada' : 'Indisponível'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-nx-ink-muted">Navegador Microsoft Edge:</span>
                  <span className={capabilities?.isEdge ? 'text-nx-ink' : 'text-nx-ink-muted'}>
                    {capabilities?.isEdge ? 'Sim (Edge)' : 'Não (Chromium/Chrome)'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-nx-ink-muted">Modelo local (LanguageModel):</span>
                  <span className={localAvailability === 'available' ? 'text-nx-ok' : 'text-nx-warn'}>{aiAvailabilityLabel(localAvailability)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-nx-ink-muted">Servidor do Nexus (Gemini):</span>
                  <span className={serverAvailability === 'available' ? 'text-nx-ok' : 'text-nx-warn'}>
                    {privacyLocalOnly
                      ? 'desativado'
                      : serverAvailability === 'unavailable'
                        ? 'sem GEMINI_API_KEY'
                        : serverAvailability === 'error'
                          ? 'inacessível'
                          : aiAvailabilityLabel(serverAvailability)}
                  </span>
                </div>
                <p className="text-[10px] text-nx-ink-muted font-sans pt-1 border-t border-nx-surface-2">
                  Para ativar o serviço de investigação do Nexus, rode "npm run dev" na pasta do projeto.
                </p>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
