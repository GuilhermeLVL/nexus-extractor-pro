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
 */

import crypto from "crypto";
import {
  WebAppearance,
  AppearanceMatchType,
  DateConfidenceLevel,
  UnverifiedLimitation,
} from "../../types/dossier";
import { queryEarliestArchiveSnapshot } from "./waybackArchiveService";
import { scrapeForensicSource } from "./forensicSourceScraper";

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
}

type Candidate = { url: string; title: string; matchType: AppearanceMatchType };

const PROOF_METHOD: Partial<Record<DateConfidenceLevel, (source: string) => string>> = {
  verified_archive: (s) => `Captura do próprio arquivo no Internet Archive (${s})`,
  archive_page_snapshot: (s) => `Captura da página no Internet Archive (${s}); não prova que o ativo já estava na página`,
  declared_metadata: (s) => `Data de publicação declarada pela página (${s})`,
  server_reported_modified: (s) => `Última modificação informada pelo servidor (${s}); não é data de publicação`,
};

const RELEVANCE_BY_MATCH: Partial<Record<AppearanceMatchType, number>> = {
  exact_image: 0.95,
  full_match: 0.9,
  partial_crop: 0.8,
  visually_similar: 0.65,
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
 * Consulta SERP / Google Lens via API pública ou wrapper se configurado.
 */
async function querySerpLens(
  imageUrl?: string,
  apiKey?: string,
  fetchFn: typeof fetch = fetch
): Promise<{ appearances: Candidate[]; error?: string }> {
  if (!apiKey || !imageUrl || !/^https?:\/\//i.test(imageUrl)) {
    return { appearances: [], error: "SERP/Lens API Key ou URL pública ausente" };
  }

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
        });
      }
    }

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
    googleVisionKey?: string;
    serpApiKey?: string;
    fetchFn?: typeof fetch;
  } = {}
): Promise<ReverseTrackingResult> {
  const fetchFn = options.fetchFn || fetch;
  const unavailable: UnverifiedLimitation[] = [];
  const candidates = new Map<string, Candidate>();

  // 1. Paginas de onde a midia foi capturada: contexto, nao aparicao encontrada
  if (Array.isArray(options.knownUrls)) {
    for (const u of options.knownUrls) {
      const url = typeof u === "string" ? u.trim() : "";
      if (url && /^https?:\/\//i.test(url)) {
        candidates.set(url, { url, title: "Página de origem da captura", matchType: "source_page" });
      }
    }
  }

  // 2. Google Cloud Vision Web Detection
  if (target.type === "image" && target.imageBuffer) {
    if (options.googleVisionKey) {
      const visionResult = await queryGoogleVisionWebDetection(target.imageBuffer, options.googleVisionKey, fetchFn);
      if (visionResult.error) {
        unavailable.push({ field: "google_vision", reason: visionResult.error });
      } else {
        for (const app of visionResult.appearances) {
          if (!candidates.has(app.url)) candidates.set(app.url, app);
        }
      }
    } else {
      unavailable.push({ field: "google_vision", reason: "GOOGLE_VISION_API_KEY nao configurada em .env.local" });
    }
  }

  // 3. Google Lens via SERP API
  if (target.type === "image" && target.imageUrl) {
    if (options.serpApiKey) {
      const lensResult = await querySerpLens(target.imageUrl, options.serpApiKey, fetchFn);
      if (lensResult.error) {
        unavailable.push({ field: "google_lens", reason: lensResult.error });
      } else {
        for (const app of lensResult.appearances) {
          if (!candidates.has(app.url)) candidates.set(app.url, app);
        }
      }
    } else {
      unavailable.push({ field: "google_lens", reason: "SERPAPI_KEY nao configurada em .env.local" });
    }
  }

  const targets = Array.from(candidates.values()).slice(0, 10);
  const appearances: WebAppearance[] = [];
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

  // 4. Captura do PROPRIO ativo no Internet Archive: unica data que prova existencia do arquivo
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

  // 5. Enriquecimento forense de cada URL
  for (let i = 0; i < targets.length; i++) {
    const candidate = targets[i];
    const scraped = await scrapeForensicSource(candidate.url, fetchFn, 6000);
    const archiveResult = await queryEarliestArchiveSnapshot(candidate.url, fetchFn, 5000);

    let effectiveDate = scraped.publishedAt;
    let effectiveConfidence: DateConfidenceLevel = scraped.dateConfidence;
    let dateSource = scraped.dateSource || candidate.url;
    let archiveSnapshotUrl: string | undefined;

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

    const domain = scraped.domain || "web";
    appearances.push({
      id: `app-${crypto.randomBytes(4).toString("hex")}`,
      order: i + 1,
      url: candidate.url,
      title: scraped.title || candidate.title || domain,
      domain,
      datePublished: effectiveDate,
      dateConfidence: effectiveConfidence,
      platform: domain,
      matchType: candidate.matchType,
      relevanceScore: Math.round(relevanceScore * 100) / 100,
      summaryExcerpt: scraped.mainTextExcerpt ? scraped.mainTextExcerpt.slice(0, 300) : "Sem resumo disponivel",
      author: scraped.author,
      verifiedStatus: scraped.httpStatus === 200 ? "accessible_200" : scraped.status === "failed" ? "failed" : "unverified",
      httpStatus: scraped.httpStatus,
      archiveSnapshotUrl,
    });

    // A pagina de captura nao entra no calculo de "data mais antiga" do ativo
    if (candidate.matchType !== "source_page") {
      considerProof(effectiveDate, candidate.url, effectiveConfidence, dateSource);
    }
  }

  return { appearances, unavailable, provenanceProof: proof };
}
