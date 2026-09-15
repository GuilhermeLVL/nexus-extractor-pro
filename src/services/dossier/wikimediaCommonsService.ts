/**
 * Adaptador gratuito do Wikimedia Commons (openspec/changes/free-provenance-providers).
 *
 * 1. SHA-1 dos bytes -> list=allimages&aisha1= (arquivo byte a byte identico)
 * 2. prop=imageinfo (envio mais antigo) + prop=globalusage (artigos, namespace 0, ate 50)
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
}

export type CommonsLookupResult =
  | { status: "found"; sha1: string; match: CommonsMatch }
  | { status: "not_found"; sha1: string }
  | { status: "error"; sha1: string; error: string };

/** User-Agent exigido pela politica da Wikimedia: nome/versao, contato e "bot". */
export function commonsUserAgent(contact?: string): string {
  const contactPart = contact && contact.trim() ? contact.trim() : "contato nao configurado: defina NEXUS_CONTACT";
  return `NexusExtractorPro/8.3 (provenance bot; ${contactPart})`;
}

export function sha1Hex(buffer: Buffer): string {
  return crypto.createHash("sha1").update(buffer).digest("hex");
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

    const title = encodeURIComponent(`File:${file.name}`);
    const details = await getJson(
      `${COMMONS_API}?action=query&titles=${title}&prop=globalusage|imageinfo&iiprop=timestamp|user&iilimit=50` +
        `&gunamespace=0&gulimit=${COMMONS_USAGE_LIMIT}&format=json&formatversion=2`,
      fetchFn,
      userAgent,
      timeoutMs
    );
    const page = details?.query?.pages?.[0] || {};
    // imageinfo vem da revisao mais nova para a mais antiga: o ultimo item e o envio original
    const revisions: any[] = Array.isArray(page.imageinfo) ? page.imageinfo : [];
    const original = revisions[revisions.length - 1];
    const usages: CommonsUsage[] = (Array.isArray(page.globalusage) ? page.globalusage : [])
      .filter((u: any) => typeof u?.url === "string" && /^https:\/\//.test(u.url))
      .slice(0, COMMONS_USAGE_LIMIT)
      .map((u: any) => ({ wiki: String(u.wiki || ""), title: String(u.title || "").replace(/_/g, " "), url: u.url }));

    return {
      status: "found",
      sha1,
      match: {
        fileName: file.name,
        descriptionUrl: file.descriptionurl || `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.name)}`,
        firstUploadedAt: original?.timestamp || file.timestamp,
        uploader: original?.user,
        usages,
        moreUsagesAvailable: Boolean(details?.continue?.gucontinue),
      },
    };
  } catch (err: any) {
    return { status: "error", sha1, error: String(err?.message || err) };
  }
}
