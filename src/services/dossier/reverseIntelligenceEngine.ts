/**
 * Nexus Extractor Pro — Motor de Busca Reversa e Rastreamento Web de Ativos
 *
 * Orquestra adaptadores de busca reversa para localizar aparições de imagens, textos e vídeos na internet.
 * Garantia estrita: Sem dados fabricados. Se nenhum provedor encontrar resultados ou se chaves
 * não estiverem configuradas, relata ausência em unverifiedOrUnavailable.
 *
 * Rotulos (audit/reports/17 §6, audit/research/01 §3-4):
 * - a pagina de captura e "source_page" (contexto), nunca aparicao encontrada;
 * - Vision fullMatchingImages inclui copias redimensionadas: "full_match", nao "exact_image";
 * - Wayback da PAGINA nao prova a data do ativo ("archive_page_snapshot"); so a captura da URL
 *   do proprio ativo vira "verified_archive".
 *
 * Provedores gratuitos (openspec/changes/free-provenance-providers):
 * - Wikimedia Commons (sem chave): arquivo com SHA-1 identico e artigos que o usam ("exact_image");
 * - SerpApi Free (250 buscas/mes): cota consultada na Account API antes do Lens, resultado em cache;
 * - URLs informadas pelo usuario (busca manual no TinEye/Lens/Yandex/Bing).
 * Sites cujo uso gratuito e restrito a pessoas (TinEye, Yandex, Bing) nao sao consultados automaticamente.
 */

import crypto from "crypto";
import {
  WebAppearance,
  AppearanceMatchType,
  AppearanceSource,
  DateConfidenceLevel,
  ProviderQuota,
  UnverifiedLimitation,
} from "../../types/dossier";
import { queryEarliestArchiveSnapshot } from "./waybackArchiveService";
import { scrapeForensicSource } from "./forensicSourceScraper";
import { commonsFileNameFromUploadUrl, lookupCommonsBySha1, lookupCommonsByUploadUrl } from "./wikimediaCommonsService";
import { diversifyBySite } from "./siteGrouping";
import { readableExcerpt } from "../../utils/textExcerpt";

const IMPORT_ENGINES = ["google_lens", "tineye", "yandex", "bing", "baidu", "lenso"] as const;
export type UserProvidedUrl = string | { url: string; engine?: string };

export interface ReverseSearchTarget {
  type: "image" | "text" | "video";
  imageUrl?: string;
  imageBuffer?: Buffer;
  mimeType?: string;
  textQuery?: string;
  sourceContextUrl?: string;
}

export interface ProvenanceProof {
  earliestDate?: string;
  sourceUrl?: string;
  proofMethod: string;
  confidence: DateConfidenceLevel;
}

export interface ReverseTrackingResult {
  appearances: WebAppearance[];
  unavailable: UnverifiedLimitation[];
  provenanceProof?: ProvenanceProof;
  providerQuota?: ProviderQuota;
}

type Candidate = {
  url: string;
  title: string;
  matchType: AppearanceMatchType;
  source: AppearanceSource;
  /** Data conhecida pela propria fonte (ex.: envio ao Commons), usada quando a raspagem nao traz data */
  knownDate?: string;
  knownDateConfidence?: DateConfidenceLevel;
};

export const MAX_USER_PROVIDED_URLS = 20;
/** Paginas enriquecidas com raspagem + Internet Archive por consulta (cada uma custa 2 requisicoes). */
export const MAX_ENRICHED_CANDIDATES = 15;
/** Paginas enriquecidas ao mesmo tempo (hosts diferentes; o Internet Archive recebe no maximo 4 consultas simultaneas). */
export const ENRICH_CONCURRENCY = 4;

const PROOF_METHOD: Partial<Record<DateConfidenceLevel, (source: string) => string>> = {
  verified_archive: (s) => `Captura do próprio arquivo no Internet Archive (${s})`,
  archive_page_snapshot: (s) => `Captura da página no Internet Archive (${s}); não prova que o ativo já estava na página`,
  declared_metadata: (s) => `Data de publicação declarada pela página (${s})`,
  server_reported_modified: (s) => `Última modificação informada pelo servidor (${s}); não é data de publicação`,
  commons_upload: (s) => `Envio do arquivo ao Wikimedia Commons (${s}); não prova a criação da imagem`,
};

const RELEVANCE_BY_MATCH: Partial<Record<AppearanceMatchType, number>> = {
  exact_image: 0.95,
  full_match: 0.9,
  partial_crop: 0.8,
  visually_similar: 0.65,
  mention: 0.5,
  source_page: 0,
};

/**
 * Consulta a API do Google Cloud Vision Web Detection se configurada.
 */
async function queryGoogleVisionWebDetection(
  imageBuffer?: Buffer,
  apiKey?: string,
  fetchFn: typeof fetch = fetch
): Promise<{ appearances: Candidate[]; error?: string }> {
  if (!apiKey || !imageBuffer) {
    return { appearances: [], error: "Google Vision API Key nao configurada" };
  }

  const endpoint = `https://vision.googleapis.com/v1/images:annotate?key=${apiKey}`;
  const base64Image = imageBuffer.toString("base64");

  try {
    const resp = await fetchFn(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requests: [
          {
            image: { content: base64Image },
            features: [{ type: "WEB_DETECTION", maxResults: 15 }],
          },
        ],
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!resp.ok) {
      return { appearances: [], error: `Google Vision retornou HTTP ${resp.status}` };
    }

    const json: any = await resp.json();
    const webDetection = json?.responses?.[0]?.webDetection;
    if (!webDetection) return { appearances: [] };

    const list: Candidate[] = [];

    // Paginas que contem a imagem (total ou parcialmente)
    if (Array.isArray(webDetection.pagesWithMatchingImages)) {
      for (const page of webDetection.pagesWithMatchingImages) {
        if (page.url) {
          list.push({
            url: page.url,
            title: page.pageTitle || new URL(page.url).hostname,
            matchType: page.fullMatchingImages?.length ? "full_match" : "partial_crop",
            source: "google_vision",
          });
        }
      }
    }

    // Arquivos de imagem com correspondencia total (URL do arquivo, nao de pagina)
    if (Array.isArray(webDetection.fullMatchingImages)) {
      for (const item of webDetection.fullMatchingImages) {
        if (item.url && !list.some((x) => x.url === item.url)) {
          list.push({
            url: item.url,
            title: "Arquivo de imagem com correspondência total (Vision)",
            matchType: "full_match",
            source: "google_vision",
          });
        }
      }
    }

    return { appearances: list };
  } catch (err: any) {
    return { appearances: [], error: String(err?.message || err) };
  }
}

/**
 * Cota do SerpApi pela Account API, que "is free of charge, and using it will not be counted
 * toward your monthly quota" (serpapi.com/account-api, 2026-09-15).
 */
export async function querySerpApiQuota(apiKey: string, fetchFn: typeof fetch = fetch): Promise<ProviderQuota> {
  try {
    const resp = await fetchFn(`https://serpapi.com/account.json?api_key=${encodeURIComponent(apiKey)}`, {
      signal: AbortSignal.timeout(6000),
    });
    if (!resp.ok) return { provider: "serpapi", checked: false, reason: `Account API retornou HTTP ${resp.status}` };
    const json: any = await resp.json();
    const left = typeof json?.total_searches_left === "number" ? json.total_searches_left : json?.plan_searches_left;
    return {
      provider: "serpapi",
      checked: true,
      searchesLeft: typeof left === "number" ? left : undefined,
      searchesPerMonth: typeof json?.searches_per_month === "number" ? json.searches_per_month : undefined,
      renewalDate: typeof json?.plan_renewal_date === "string" ? json.plan_renewal_date : undefined,
    };
  } catch (err: any) {
    return { provider: "serpapi", checked: false, reason: String(err?.message || err) };
  }
}

// Resultado do Lens por URL da imagem durante a execucao do servidor (cada busca gasta cota gratuita)
const lensCache = new Map<string, Candidate[]>();
export const clearLensCache = () => lensCache.clear();

/**
 * Consulta SERP / Google Lens via API pública ou wrapper se configurado.
 */
async function querySerpLens(
  imageUrl?: string,
  apiKey?: string,
  fetchFn: typeof fetch = fetch
): Promise<{ appearances: Candidate[]; error?: string; fromCache?: boolean }> {
  if (!apiKey || !imageUrl || !/^https?:\/\//i.test(imageUrl)) {
    return { appearances: [], error: "SERP/Lens API Key ou URL pública ausente" };
  }
  const cached = lensCache.get(imageUrl);
  if (cached) return { appearances: cached, fromCache: true };

  const endpoint = `https://serpapi.com/search.json?engine=google_lens&url=${encodeURIComponent(imageUrl)}&api_key=${apiKey}`;

  try {
    const resp = await fetchFn(endpoint, { signal: AbortSignal.timeout(8000) });
    if (!resp.ok) return { appearances: [], error: `SERP retornou HTTP ${resp.status}` };

    const data: any = await resp.json();
    const visualMatches = data?.visual_matches || [];
    const list: Candidate[] = [];

    for (const item of visualMatches.slice(0, 10)) {
      if (item.link) {
        list.push({
          url: item.link,
          title: item.title || item.source || "Google Lens Visual Match",
          matchType: "visually_similar",
          source: "google_lens",
        });
      }
    }

    lensCache.set(imageUrl, list);
    return { appearances: list };
  } catch (err: any) {
    return { appearances: [], error: String(err?.message || err) };
  }
}

/**
 * Executa o rastreamento unificado de aparições na web.
 */
export async function trackAppearancesAcrossWeb(
  target: ReverseSearchTarget,
  options: {
    knownUrls?: string[];
    userProvidedUrls?: UserProvidedUrl[];
    googleVisionKey?: string;
    serpApiKey?: string;
    /** Contato enviado no User-Agent da Wikimedia (NEXUS_CONTACT) */
    contact?: string;
    fetchFn?: typeof fetch;
  } = {}
): Promise<ReverseTrackingResult> {
  const fetchFn = options.fetchFn || fetch;
  const unavailable: UnverifiedLimitation[] = [];
  const candidates = new Map<string, Candidate>();
  let providerQuota: ProviderQuota | undefined;
  const addCandidate = (c: Candidate) => {
    if (!candidates.has(c.url)) candidates.set(c.url, c);
  };

  // 1. Paginas de onde a midia foi capturada: contexto, nao aparicao encontrada
  if (Array.isArray(options.knownUrls)) {
    for (const u of options.knownUrls) {
      const url = typeof u === "string" ? u.trim() : "";
      if (url && /^https?:\/\//i.test(url)) {
        candidates.set(url, { url, title: "Página de origem da captura", matchType: "source_page", source: "source_page" });
      }
    }
  }

  // 2. Wikimedia Commons: arquivo com o mesmo SHA-1 (gratuito, sem chave) ou, para miniaturas do
  // upload.wikimedia.org (bytes diferentes do original), o arquivo pelo nome na URL
  if (target.type === "image" && (target.imageBuffer || target.imageUrl)) {
    let commons: Awaited<ReturnType<typeof lookupCommonsBySha1>> = { status: "not_found" };
    if (target.imageBuffer) {
      commons = await lookupCommonsBySha1(target.imageBuffer, { fetchFn, contact: options.contact });
    }
    if (commons.status !== "found" && target.imageUrl && commonsFileNameFromUploadUrl(target.imageUrl)) {
      const byUrl = await lookupCommonsByUploadUrl(target.imageUrl, { fetchFn, contact: options.contact });
      if (byUrl.status !== "not_found" || commons.status !== "error") commons = byUrl;
    }
    if (commons.status === "error") {
      unavailable.push({ field: "wikimedia_commons", reason: commons.error });
    } else if (commons.status === "found") {
      const { match } = commons;
      const how = match.matchedBy === "thumbnail_url" ? "miniatura gerada pelo Wikimedia a partir deste arquivo" : "arquivo idêntico, mesmo SHA-1";
      addCandidate({
        url: match.descriptionUrl,
        title: `Wikimedia Commons: ${match.fileName} (${how}${match.uploader ? `; enviado por ${match.uploader}` : ""})`,
        matchType: "exact_image",
        source: "wikimedia_commons",
        knownDate: match.firstUploadedAt,
        knownDateConfidence: match.firstUploadedAt ? "commons_upload" : undefined,
      });
      for (const usage of match.usages) {
        addCandidate({
          url: usage.url,
          title: `${usage.title} (${usage.wiki})`,
          matchType: "exact_image",
          source: "wikimedia_commons",
        });
      }
      if (match.moreUsagesAvailable) {
        unavailable.push({
          field: "wikimedia_commons_usage",
          reason: `O arquivo é usado em mais artigos do que os ${match.usages.length} listados; veja a página do arquivo no Commons`,
        });
      }
    }
  }

  // 3. Google Cloud Vision Web Detection
  if (target.type === "image" && target.imageBuffer) {
    if (options.googleVisionKey) {
      const visionResult = await queryGoogleVisionWebDetection(target.imageBuffer, options.googleVisionKey, fetchFn);
      if (visionResult.error) {
        unavailable.push({ field: "google_vision", reason: visionResult.error });
      } else {
        visionResult.appearances.forEach(addCandidate);
      }
    } else {
      unavailable.push({ field: "google_vision", reason: "GOOGLE_VISION_API_KEY nao configurada em .env.local (opcional; exige conta de faturamento)" });
    }
  }

  // 4. Google Lens via SerpApi (plano gratuito): cota antes da busca, cache por URL
  if (target.type === "image" && target.imageUrl) {
    if (options.serpApiKey) {
      const isCached = lensCache.has(target.imageUrl);
      if (!isCached) providerQuota = await querySerpApiQuota(options.serpApiKey, fetchFn);
      if (!isCached && providerQuota?.checked && providerQuota.searchesLeft === 0) {
        unavailable.push({
          field: "google_lens",
          reason: `Cota gratuita do SerpApi esgotada${providerQuota.renewalDate ? ` (renova em ${providerQuota.renewalDate})` : ""}`,
        });
      } else {
        const lensResult = await querySerpLens(target.imageUrl, options.serpApiKey, fetchFn);
        if (lensResult.error) {
          unavailable.push({ field: "google_lens", reason: lensResult.error });
        } else {
          lensResult.appearances.forEach(addCandidate);
        }
      }
    } else {
      unavailable.push({ field: "google_lens", reason: "SERPAPI_KEY nao configurada em .env.local (plano gratuito: 250 buscas/mes, sem cartao)" });
    }
  }

  // 5. Paginas que o usuario encontrou na busca manual (TinEye, Lens, Yandex, Bing): coladas (string)
  // ou importadas da pagina de resultados de um buscador ({url, engine})
  if (Array.isArray(options.userProvidedUrls)) {
    for (const u of options.userProvidedUrls.slice(0, MAX_USER_PROVIDED_URLS)) {
      const raw = typeof u === "string" ? u : u && typeof u === "object" ? u.url : "";
      const url = typeof raw === "string" ? raw.trim() : "";
      if (!url || !/^https?:\/\//i.test(url)) continue;
      const engine = typeof u === "object" && u ? String(u.engine || "") : "";
      const known = (IMPORT_ENGINES as readonly string[]).includes(engine);
      const source = (known ? `found_via_${engine}` : "user_provided") as AppearanceSource;
      addCandidate({
        url,
        title: known ? "Página encontrada pelo usuário num buscador" : "Página informada pelo usuário",
        matchType: "mention",
        source,
      });
    }
  }

  // Artigos que usam o arquivo do Commons: a data do artigo nao prova quando a imagem entrou nele
  // (audit/research/01 §4), entao entram sem data e sem raspagem/Internet Archive.
  const allCandidates = Array.from(candidates.values());
  const commonsUsages = allCandidates.filter((c) => c.source === "wikimedia_commons" && !c.knownDate);
  const enrichable = allCandidates.filter((c) => !(c.source === "wikimedia_commons" && !c.knownDate));
  // Limite gasto alternando entre sites: 15 vagas cobrem o maximo de sites distintos (appearance-diversity-grouping).
  // A pagina de captura (source_page) vem primeiro e sempre entra.
  const targets = diversifyBySite(
    [...enrichable.filter((c) => c.matchType === "source_page"), ...enrichable.filter((c) => c.matchType !== "source_page")],
    (c) => c.url,
    MAX_ENRICHED_CANDIDATES
  );
  if (enrichable.length > targets.length) {
    unavailable.push({
      field: "enrichment_limit",
      reason: `${enrichable.length - targets.length} página(s) encontrada(s) não foram enriquecidas com data e Internet Archive (limite de ${MAX_ENRICHED_CANDIDATES} por consulta)`,
    });
  }
  const appearances: WebAppearance[] = commonsUsages.map((c, idx) => {
    const domain = safeHostname(c.url) || "wikipedia";
    return {
      id: `app-${crypto.randomBytes(4).toString("hex")}`,
      order: idx + 1,
      url: c.url,
      title: c.title,
      domain,
      dateConfidence: "indeterminate",
      platform: domain,
      matchType: c.matchType,
      relevanceScore: RELEVANCE_BY_MATCH[c.matchType] ?? 0.5,
      summaryExcerpt: "Artigo que usa o arquivo idêntico do Wikimedia Commons (a data em que a imagem entrou no artigo não é verificada)",
      verifiedStatus: "unverified",
      source: c.source,
    };
  });
  let proof: ProvenanceProof | undefined;

  const considerProof = (date: string | undefined, sourceUrl: string, confidence: DateConfidenceLevel, source: string) => {
    if (!date) return;
    if (!proof?.earliestDate || new Date(date).getTime() < new Date(proof.earliestDate).getTime()) {
      const method = PROOF_METHOD[confidence];
      proof = {
        earliestDate: date,
        sourceUrl,
        confidence,
        proofMethod: method ? method(source) : source,
      };
    }
  };

  // 6. Captura do PROPRIO ativo no Internet Archive: unica data que prova existencia do arquivo
  if (target.imageUrl && /^https?:\/\//i.test(target.imageUrl)) {
    const assetArchive = await queryEarliestArchiveSnapshot(target.imageUrl, fetchFn, 5000);
    if (assetArchive.hasSnapshot && assetArchive.earliestRecord) {
      considerProof(
        assetArchive.earliestRecord.timestamp,
        target.imageUrl,
        "verified_archive",
        assetArchive.earliestRecord.archiveSnapshotUrl
      );
    } else if (assetArchive.error) {
      unavailable.push({ field: "wayback_asset", reason: `Internet Archive (URL do ativo): ${assetArchive.error}` });
    }
  }

  // 7. Enriquecimento forense de cada URL: ate 4 em paralelo (antes 1 por vez: 67 s com 14 paginas importadas)
  const enriched = new Array(targets.length);
  let nextIndex = 0;
  const enrichWorker = async () => {
    while (nextIndex < targets.length) {
      const i = nextIndex++;
      const candidate = targets[i];
      const [scraped, archiveResult] = await Promise.all([
        scrapeForensicSource(candidate.url, fetchFn, 6000),
        queryEarliestArchiveSnapshot(candidate.url, fetchFn, 5000),
      ]);
      enriched[i] = { scraped, archiveResult };
    }
  };
  await Promise.all(Array.from({ length: Math.min(ENRICH_CONCURRENCY, targets.length) }, enrichWorker));

  for (let i = 0; i < targets.length; i++) {
    const candidate = targets[i];
    const { scraped, archiveResult } = enriched[i];

    let effectiveDate = scraped.publishedAt;
    let effectiveConfidence: DateConfidenceLevel = scraped.dateConfidence;
    let dateSource = scraped.dateSource || candidate.url;
    let archiveSnapshotUrl: string | undefined;

    // Data conhecida pela propria fonte (envio ao Commons) vale mais que a raspagem da pagina do arquivo
    if (candidate.knownDate && candidate.knownDateConfidence) {
      effectiveDate = candidate.knownDate;
      effectiveConfidence = candidate.knownDateConfidence;
      dateSource = candidate.url;
    }

    if (archiveResult.hasSnapshot && archiveResult.earliestRecord) {
      archiveSnapshotUrl = archiveResult.earliestRecord.archiveSnapshotUrl;
      const archiveDate = archiveResult.earliestRecord.timestamp;
      // Sem data declarada, a captura da pagina e a unica data; rotulada como captura da PAGINA
      if (!effectiveDate || effectiveConfidence === "server_reported_modified") {
        if (!effectiveDate || new Date(archiveDate).getTime() < new Date(effectiveDate).getTime()) {
          effectiveDate = archiveDate;
          effectiveConfidence = "archive_page_snapshot";
          dateSource = archiveSnapshotUrl;
        }
      }
    }

    let relevanceScore = RELEVANCE_BY_MATCH[candidate.matchType] ?? 0.5;
    if (candidate.matchType !== "source_page" && scraped.status === "scraped") {
      relevanceScore = Math.min(1.0, relevanceScore + 0.05);
    }

    const domain = scraped.domain || safeHostname(candidate.url) || "web";
    appearances.push({
      id: `app-${crypto.randomBytes(4).toString("hex")}`,
      order: i + 1,
      url: candidate.url,
      title: candidate.source === "wikimedia_commons" ? candidate.title : scraped.title || candidate.title || domain,
      domain,
      datePublished: effectiveDate,
      dateConfidence: effectiveConfidence,
      platform: domain,
      matchType: candidate.matchType,
      relevanceScore: Math.round(relevanceScore * 100) / 100,
      summaryExcerpt: readableExcerpt(scraped.mainTextExcerpt || "", 300) || "Sem resumo disponivel",
      author: scraped.author,
      verifiedStatus: scraped.httpStatus === 200 ? "accessible_200" : scraped.status === "failed" ? "failed" : "unverified",
      httpStatus: scraped.httpStatus,
      archiveSnapshotUrl,
      source: candidate.source,
    });

    // A pagina de captura e as paginas informadas/importadas pelo usuario ("mention") nao entram no calculo de
    // "data mais antiga" do ativo: nao confirmam que contem a mesma imagem (openspec/changes/assisted-import-quality)
    if (candidate.matchType !== "source_page" && candidate.matchType !== "mention") {
      considerProof(effectiveDate, candidate.url, effectiveConfidence, dateSource);
    }
  }

  return { appearances, unavailable, provenanceProof: proof, providerQuota };
}

function safeHostname(url: string): string | undefined {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return undefined;
  }
}
