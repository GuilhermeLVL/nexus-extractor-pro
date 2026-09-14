/**
 * Nexus Extractor Pro — Motor de Busca Reversa e Rastreamento Web de Ativos
 * 
 * Orquestra adaptadores de busca reversa para localizar aparições de imagens, textos e vídeos na internet.
 * Garantia estrita: Sem dados fabricados. Se nenhum provedor encontrar resultados ou se chaves
 * não estiverem configuradas, relata ausência em unverifiedOrUnavailable.
 */

import crypto from "crypto";
import {
  WebAppearance,
  AppearanceMatchType,
  DateConfidenceLevel,
  UnverifiedLimitation,
} from "../../types/dossier";
import { queryEarliestArchiveSnapshot } from "./waybackArchiveService";
import { scrapeForensicSource, ForensicScrapedSource } from "./forensicSourceScraper";

export interface ReverseSearchTarget {
  type: "image" | "text" | "video";
  imageUrl?: string;
  imageBuffer?: Buffer;
  mimeType?: string;
  textQuery?: string;
  sourceContextUrl?: string;
}

export interface ReverseTrackingResult {
  appearances: WebAppearance[];
  unavailable: UnverifiedLimitation[];
  provenanceProof?: {
    earliestDate?: string;
    sourceUrl?: string;
    proofMethod: string;
  };
}

/**
 * Consulta a API do Google Cloud Vision Web Detection se configurada.
 */
async function queryGoogleVisionWebDetection(
  imageBuffer?: Buffer,
  apiKey?: string,
  fetchFn: typeof fetch = fetch
): Promise<{ appearances: Array<{ url: string; title: string; matchType: AppearanceMatchType }>; error?: string }> {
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

    const list: Array<{ url: string; title: string; matchType: AppearanceMatchType }> = [];

    // Paginas que contem imagens correspondentes
    if (Array.isArray(webDetection.pagesWithMatchingImages)) {
      for (const page of webDetection.pagesWithMatchingImages) {
        if (page.url) {
          list.push({
            url: page.url,
            title: page.pageTitle || new URL(page.url).hostname,
            matchType: page.fullMatchingImages?.length ? "exact_image" : "partial_crop",
          });
        }
      }
    }

    // Imagens correspondentes completas com URL de pagina
    if (Array.isArray(webDetection.fullMatchingImages)) {
      for (const item of webDetection.fullMatchingImages) {
        if (item.url && !list.some((x) => x.url === item.url)) {
          list.push({
            url: item.url,
            title: "Imagem Original / Correspondência Total",
            matchType: "exact_image",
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
): Promise<{ appearances: Array<{ url: string; title: string; matchType: AppearanceMatchType }>; error?: string }> {
  if (!apiKey || !imageUrl || !/^https?:\/\//i.test(imageUrl)) {
    return { appearances: [], error: "SERP/Lens API Key ou URL pública ausente" };
  }

  const endpoint = `https://serpapi.com/search.json?engine=google_lens&url=${encodeURIComponent(imageUrl)}&api_key=${apiKey}`;

  try {
    const resp = await fetchFn(endpoint, { signal: AbortSignal.timeout(8000) });
    if (!resp.ok) return { appearances: [], error: `SERP retornou HTTP ${resp.status}` };

    const data: any = await resp.json();
    const visualMatches = data?.visual_matches || [];
    const list: Array<{ url: string; title: string; matchType: AppearanceMatchType }> = [];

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
  const candidateUrlMap = new Map<string, { title: string; matchType: AppearanceMatchType }>();

  // 1. URLs conhecidas fornecidas previamente (ex: página de onde foi extraído)
  if (Array.isArray(options.knownUrls)) {
    for (const u of options.knownUrls) {
      if (u && /^https?:\/\//i.test(u.trim())) {
        candidateUrlMap.set(u.trim(), { title: "Fonte primária informada", matchType: "exact_image" });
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
          if (!candidateUrlMap.has(app.url)) {
            candidateUrlMap.set(app.url, { title: app.title, matchType: app.matchType });
          }
        }
      }
    } else {
      unavailable.push({
        field: "google_vision",
        reason: "GOOGLE_VISION_API_KEY nao configurada em .env.local",
      });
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
          if (!candidateUrlMap.has(app.url)) {
            candidateUrlMap.set(app.url, { title: app.title, matchType: app.matchType });
          }
        }
      }
    } else {
      unavailable.push({
        field: "google_lens",
        reason: "SERPAPI_KEY nao configurada em .env.local",
      });
    }
  }

  // 4. Se nenhuma busca externa retornou (ou chaves nao configuradas), usamos as URLs conhecidas
  const targetUrls = Array.from(candidateUrlMap.keys()).slice(0, 10);

  // 5. Enriquecimento Forense de cada URL encontrada
  const appearances: WebAppearance[] = [];
  let earliestDate: string | undefined = undefined;
  let earliestSourceUrl: string | undefined = undefined;
  let earliestProofMethod = "Nenhuma fonte histórica confirmada";

  for (let i = 0; i < targetUrls.length; i++) {
    const url = targetUrls[i];
    const initialMeta = candidateUrlMap.get(url)!;

    // A) Raspagem forense de metadados reais
    const scraped = await scrapeForensicSource(url, fetchFn, 6000);

    // B) Consulta ao Internet Archive para verificação histórica
    const archiveResult = await queryEarliestArchiveSnapshot(url, fetchFn, 5000);

    let effectiveDate = scraped.publishedAt;
    let effectiveConfidence: DateConfidenceLevel = scraped.dateConfidence;
    let archiveSnapshotUrl: string | undefined = undefined;

    if (archiveResult.hasSnapshot && archiveResult.earliestRecord) {
      archiveSnapshotUrl = archiveResult.earliestRecord.archiveSnapshotUrl;
      const archiveDate = archiveResult.earliestRecord.timestamp;
      // Se a data do arquivo for anterior à data extraída ou se a página não tiver data, o arquivo prevalece
      if (!effectiveDate || new Date(archiveDate).getTime() < new Date(effectiveDate).getTime()) {
        effectiveDate = archiveDate;
        effectiveConfidence = "verified_archive";
      }
    }

    // Calcula relevância inicial baseada no tipo de correspondência e integridade da página
    let relevanceScore = 0.5;
    if (initialMeta.matchType === "exact_image") relevanceScore = 0.95;
    else if (initialMeta.matchType === "partial_crop") relevanceScore = 0.8;
    else if (initialMeta.matchType === "visually_similar") relevanceScore = 0.65;

    if (scraped.status === "scraped") relevanceScore = Math.min(1.0, relevanceScore + 0.05);

    const domain = scraped.domain || "web";

    const appearance: WebAppearance = {
      id: `app-${crypto.randomBytes(4).toString("hex")}`,
      order: i + 1,
      url,
      title: scraped.title || initialMeta.title || domain,
      domain,
      datePublished: effectiveDate,
      dateConfidence: effectiveConfidence,
      platform: domain,
      matchType: initialMeta.matchType,
      relevanceScore: Math.round(relevanceScore * 100) / 100,
      summaryExcerpt: scraped.mainTextExcerpt ? scraped.mainTextExcerpt.slice(0, 300) : "Sem resumo disponivel",
      author: scraped.author,
      verifiedStatus: scraped.httpStatus === 200 ? "accessible_200" : scraped.status === "failed" ? "failed" : "unverified",
      httpStatus: scraped.httpStatus,
      archiveSnapshotUrl,
    };

    appearances.push(appearance);

    // Atualiza a primeira data detectada
    if (effectiveDate) {
      if (!earliestDate || new Date(effectiveDate).getTime() < new Date(earliestDate).getTime()) {
        earliestDate = effectiveDate;
        earliestSourceUrl = url;
        earliestProofMethod =
          effectiveConfidence === "verified_archive"
            ? `Registro imutável no Internet Archive (${archiveSnapshotUrl})`
            : `Metadados forenses verificados em ${scraped.dateSource || url}`;
      }
    }
  }

  return {
    appearances,
    unavailable,
    provenanceProof: earliestDate
      ? {
          earliestDate,
          sourceUrl: earliestSourceUrl,
          proofMethod: earliestProofMethod,
        }
      : undefined,
  };
}
