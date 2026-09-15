/**
 * Adaptador gratuito do Wikimedia Commons (openspec/changes/free-provenance-providers).
 *
 * 1. SHA-1 dos bytes -> list=allimages&aisha1= (arquivo byte a byte identico)
 * 2. Miniatura upload.wikimedia.org/.../thumb/... -> File:<nome> (openspec/changes/assisted-result-import)
 * 3. prop=imageinfo (envio mais antigo) + prop=globalusage (artigos, namespace 0, ate 50)
 *
 * Etiqueta da API (mediawiki.org/wiki/API:Etiquette, foundation.wikimedia.org User-Agent Policy):
 * requisicoes em serie, User-Agent descritivo com contato, nunca o UA de um navegador.
 */
import crypto from "crypto";

const COMMONS_API = "https://commons.wikimedia.org/w/api.php";
export const COMMONS_USAGE_LIMIT = 50;

export interface CommonsUsage {
  wiki: string;
  title: string;
  url: string;
}

export interface CommonsMatch {
  fileName: string;
  descriptionUrl: string;
  /** Envio mais antigo desta pagina de arquivo (prova o envio ao Commons, nao a criacao da imagem) */
  firstUploadedAt?: string;
  uploader?: string;
  usages: CommonsUsage[];
  moreUsagesAvailable: boolean;
  /** Como o arquivo foi identificado */
  matchedBy: "sha1" | "thumbnail_url";
}

export type CommonsLookupResult =
  | { status: "found"; sha1?: string; match: CommonsMatch }
  | { status: "not_found"; sha1?: string }
  | { status: "error"; sha1?: string; error: string };

/** User-Agent exigido pela politica da Wikimedia: nome/versao, contato e "bot". */
export function commonsUserAgent(contact?: string): string {
  const contactPart = contact && contact.trim() ? contact.trim() : "contato nao configurado: defina NEXUS_CONTACT";
  return `NexusExtractorPro/8.3 (provenance bot; ${contactPart})`;
}

export function sha1Hex(buffer: Buffer): string {
  return crypto.createHash("sha1").update(buffer).digest("hex");
}

/**
 * Nome do arquivo do Commons a partir de uma URL de upload.wikimedia.org.
 * Miniatura: /<projeto>/<wiki>/thumb/<a>/<ab>/<arquivo>/<N>px-<arquivo>
 * Original:  /wikipedia/commons/<a>/<ab>/<arquivo>
 * So aceita arquivos hospedados no Commons (wiki "commons"), cujo nome e unico no repositorio.
 */
export function commonsFileNameFromUploadUrl(imageUrl?: string): { fileName: string; isThumbnail: boolean } | null {
  if (!imageUrl) return null;
  let url: URL;
  try {
    url = new URL(imageUrl);
  } catch {
    return null;
  }
  // Miniaturas da Wikipedia sao servidas por upload.wikimedia.org e, desde 2026, tambem por thumb.wikimedia.org
  // (teste real de 2026-09-15: pt.wikipedia.org/wiki/Apollo_8)
  if (url.hostname !== "upload.wikimedia.org" && url.hostname !== "thumb.wikimedia.org") return null;
  const parts = url.pathname.split("/").filter(Boolean);
  // ["wikipedia","commons","thumb","a","a8","Nome.jpg","330px-Nome.jpg"] ou ["wikipedia","commons","a","a8","Nome.jpg"]
  if (parts.length < 5 || parts[1] !== "commons") return null;
  const isThumbnail = parts[2] === "thumb";
  const nameIndex = isThumbnail ? 5 : 4;
  const hashA = parts[isThumbnail ? 3 : 2];
  const hashAB = parts[isThumbnail ? 4 : 3];
  const rawName = parts[nameIndex];
  if (!rawName || !/^[0-9a-f]$/.test(hashA) || !/^[0-9a-f]{2}$/.test(hashAB) || !hashAB.startsWith(hashA)) return null;
  let fileName: string;
  try {
    fileName = decodeURIComponent(rawName);
  } catch {
    return null;
  }
  // O prefixo de 1 e 2 caracteres e o MD5 do nome com "_": confirma que a URL nao foi montada a esmo
  const md5 = crypto.createHash("md5").update(fileName.replace(/ /g, "_")).digest("hex");
  if (md5[0] !== hashA || md5.slice(0, 2) !== hashAB) return null;
  return { fileName, isThumbnail };
}

async function getJson(url: string, fetchFn: typeof fetch, userAgent: string, timeoutMs: number): Promise<any> {
  const resp = await fetchFn(url, {
    headers: { "User-Agent": userAgent, "Api-User-Agent": userAgent, Accept: "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!resp.ok) throw new Error(`Wikimedia Commons retornou HTTP ${resp.status}`);
  const json: any = await resp.json();
  if (json?.error) throw new Error(`Wikimedia Commons: ${json.error.code || "erro"} ${json.error.info || ""}`.trim());
  return json;
}

/** Detalhes da pagina File:<nome>: envio original e artigos que usam o arquivo. Null se o arquivo nao existir. */
async function fetchFileDetails(
  fileName: string,
  fetchFn: typeof fetch,
  userAgent: string,
  timeoutMs: number,
  matchedBy: CommonsMatch["matchedBy"],
  fallbackTimestamp?: string,
  fallbackDescriptionUrl?: string
): Promise<CommonsMatch | null> {
  const title = encodeURIComponent(`File:${fileName}`);
  const details = await getJson(
    `${COMMONS_API}?action=query&titles=${title}&prop=globalusage|imageinfo&iiprop=timestamp|user|url&iilimit=50` +
      `&gunamespace=0&gulimit=${COMMONS_USAGE_LIMIT}&format=json&formatversion=2`,
    fetchFn,
    userAgent,
    timeoutMs
  );
  const page = details?.query?.pages?.[0] || {};
  if (page.missing || page.invalid) return null;
  // imageinfo vem da revisao mais nova para a mais antiga: o ultimo item e o envio original
  const revisions: any[] = Array.isArray(page.imageinfo) ? page.imageinfo : [];
  if (revisions.length === 0 && !fallbackTimestamp) return null;
  const original = revisions[revisions.length - 1];
  const usages: CommonsUsage[] = (Array.isArray(page.globalusage) ? page.globalusage : [])
    .filter((u: any) => typeof u?.url === "string" && /^https:\/\//.test(u.url))
    .slice(0, COMMONS_USAGE_LIMIT)
    .map((u: any) => ({ wiki: String(u.wiki || ""), title: String(u.title || "").replace(/_/g, " "), url: u.url }));

  return {
    fileName,
    descriptionUrl:
      fallbackDescriptionUrl ||
      revisions[0]?.descriptionurl ||
      `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(fileName.replace(/ /g, "_"))}`,
    firstUploadedAt: original?.timestamp || fallbackTimestamp,
    uploader: original?.user,
    usages,
    moreUsagesAvailable: Boolean(details?.continue?.gucontinue),
    matchedBy,
  };
}

/**
 * Procura no Commons o arquivo com o mesmo SHA-1 dos bytes da imagem.
 * As duas chamadas sao feitas em serie (etiqueta da API).
 */
export async function lookupCommonsBySha1(
  buffer: Buffer,
  options: { fetchFn?: typeof fetch; contact?: string; timeoutMs?: number } = {}
): Promise<CommonsLookupResult> {
  const fetchFn = options.fetchFn || fetch;
  const userAgent = commonsUserAgent(options.contact);
  const timeoutMs = options.timeoutMs ?? 8000;
  const sha1 = sha1Hex(buffer);

  try {
    const found = await getJson(
      `${COMMONS_API}?action=query&list=allimages&aisha1=${sha1}&ailimit=1&format=json&formatversion=2`,
      fetchFn,
      userAgent,
      timeoutMs
    );
    const file = found?.query?.allimages?.[0];
    if (!file?.name) return { status: "not_found", sha1 };
    const match = await fetchFileDetails(file.name, fetchFn, userAgent, timeoutMs, "sha1", file.timestamp, file.descriptionurl);
    return match ? { status: "found", sha1, match } : { status: "not_found", sha1 };
  } catch (err: any) {
    return { status: "error", sha1, error: String(err?.message || err) };
  }
}

/**
 * Arquivo do Commons pelo nome extraido de uma URL de upload.wikimedia.org (miniatura ou original).
 * A miniatura e gerada pelo Wikimedia a partir desse arquivo, entao a identificacao nao depende do SHA-1.
 */
export async function lookupCommonsByUploadUrl(
  imageUrl: string,
  options: { fetchFn?: typeof fetch; contact?: string; timeoutMs?: number } = {}
): Promise<CommonsLookupResult> {
  const parsed = commonsFileNameFromUploadUrl(imageUrl);
  if (!parsed) return { status: "not_found" };
  const fetchFn = options.fetchFn || fetch;
  const userAgent = commonsUserAgent(options.contact);
  try {
    const match = await fetchFileDetails(parsed.fileName, fetchFn, userAgent, options.timeoutMs ?? 8000, "thumbnail_url");
    return match ? { status: "found", match } : { status: "not_found" };
  } catch (err: any) {
    return { status: "error", error: String(err?.message || err) };
  }
}
