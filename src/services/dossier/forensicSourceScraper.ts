/**
 * Nexus Extractor Pro — Raspador Forense de Metadados e Fontes
 * 
 * Extrai metadados canônicos de publicação (Schema.org, OpenGraph, Last-Modified)
 * sem fabricar dados heurísticos.
 */

import { DateConfidenceLevel } from "../../types/dossier";
import { isScrapingAllowed } from "../security/robotsGuard";
import { politeFetch, ScrapeRateLimitedError } from "../security/politeScrapeFetch";
import { extractSchemaOrgComments } from "../../utils/schemaOrgComments";

/**
 * User-Agent de navegador desktop real, usado apenas no fallback HTML abaixo quando a fonte nao
 * tem API propria (como a do Reddit, chamada com "NexusExtractorOSINT/2.0" acima). Paginas de
 * noticia/blog frequentemente bloqueiam User-Agents de bot mesmo para leitura de metadados
 * publicos (Schema.org/OpenGraph) que este scraper extrai — nao ha coleta de conteudo pago ou
 * autenticado. Antes de cada requisicao, `isScrapingAllowed` confere o robots.txt do dominio.
 */
const FALLBACK_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

export interface ForensicScrapedSource {
  url: string;
  domain: string;
  title: string;
  author?: string;
  publishedAt?: string;
  dateConfidence: DateConfidenceLevel;
  dateSource?: string;
  httpStatus: number;
  lastModifiedHeader?: string;
  mainTextExcerpt: string;
  commentsCount: number;
  comments: Array<{
    id: string;
    author: string;
    text: string;
    platform: string;
    upvotes?: number;
  }>;
  status: "scraped" | "partial" | "failed";
  error?: string;
}

const cleanHtml = (raw: string): string =>
  raw
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, " ")
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, " ")
    .replace(/<nav\b[^<]*(?:(?!<\/nav>)<[^<]*)*<\/nav>/gi, " ")
    .replace(/<footer\b[^<]*(?:(?!<\/footer>)<[^<]*)*<\/footer>/gi, " ")
    .replace(/<header\b[^<]*(?:(?!<\/header>)<[^<]*)*<\/header>/gi, " ")
    .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Tenta normalizar uma string de data para ISO 8601 UTC.
 */
export function normalizeIsoDate(dateStr?: string): string | undefined {
  if (!dateStr) return undefined;
  const trimmed = dateStr.trim();
  const parsed = new Date(trimmed);
  if (isNaN(parsed.getTime())) return undefined;
  // Rejeita datas no futuro absurdo ou antes de 1990
  const year = parsed.getUTCFullYear();
  if (year < 1990 || year > new Date().getUTCFullYear() + 1) return undefined;
  return parsed.toISOString();
}

/**
 * Extrai data estruturada de JSON-LD Schema.org no HTML.
 */
function extractSchemaOrgDate(html: string): { date?: string; source?: string } {
  const jsonLdRegex = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = jsonLdRegex.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(match[1]);
      const items = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of items) {
        const candidate =
          item.datePublished ||
          item.dateCreated ||
          item.uploadDate ||
          item?.mainEntity?.datePublished;
        const normalized = normalizeIsoDate(candidate);
        if (normalized) {
          return { date: normalized, source: "Schema.org (JSON-LD)" };
        }
      }
    } catch {
      // Ignora JSON-LD mal formatado
    }
  }
  return {};
}

/**
 * Extrai data de meta tags padrão (OpenGraph, Dublin Core, etc.).
 */
function extractMetaTagDate(html: string): { date?: string; source?: string } {
  const metaPatterns = [
    { prop: "article:published_time", label: "OpenGraph article:published_time" },
    { prop: "og:updated_time", label: "OpenGraph og:updated_time" },
    { prop: "publication_date", label: "meta publication_date" },
    { prop: "date", label: "meta date" },
    { prop: "DC.date.issued", label: "Dublin Core DC.date.issued" },
    { prop: "parsely-pub-date", label: "Parsely pub-date" },
    { prop: "sailthru.date", label: "Sailthru date" },
  ];

  for (const p of metaPatterns) {
    const re = new RegExp(`<meta[^>]+(?:property|name)=["']${p.prop}["'][^>]+content=["']([^"']+)["']`, "i");
    const m = html.match(re);
    if (m && m[1]) {
      const normalized = normalizeIsoDate(m[1]);
      if (normalized) return { date: normalized, source: p.label };
    }
  }

  // Tenta tag <time datetime="...">
  const timeMatch = html.match(/<time\b[^>]*datetime=["']([^"']+)["']/i);
  if (timeMatch && timeMatch[1]) {
    const normalized = normalizeIsoDate(timeMatch[1]);
    if (normalized) return { date: normalized, source: "HTML <time datetime>" };
  }

  return {};
}

/**
 * Raspa uma fonte externa com extração forense de metadados de publicação e integridade estrita.
 */
export async function scrapeForensicSource(
  targetUrl: string,
  fetchFn: typeof fetch = fetch,
  timeoutMs: number = 7000
): Promise<ForensicScrapedSource> {
  let cleanUrl = (targetUrl || "").trim();
  if (!/^https?:\/\//i.test(cleanUrl)) cleanUrl = `https://${cleanUrl}`;

  let domain = "web";
  try {
    domain = new URL(cleanUrl).hostname.replace(/^www\./, "");
  } catch {
    return {
      url: cleanUrl,
      domain: "invalid",
      title: "URL Invalida",
      dateConfidence: "indeterminate",
      httpStatus: 0,
      mainTextExcerpt: "",
      commentsCount: 0,
      comments: [],
      status: "failed",
      error: "URL invalida",
    };
  }

  const isReddit = domain === "reddit.com" || domain.endsWith(".reddit.com");
  if (isReddit) {
    try {
      const jsonUrl = cleanUrl.split("?")[0].replace(/\/$/, "") + ".json?limit=15";
      const resp = await fetchFn(jsonUrl, {
        headers: { "User-Agent": "NexusExtractorOSINT/2.0", Accept: "application/json" },
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (resp.ok) {
        const data: any = await resp.json();
        const post = data?.[0]?.data?.children?.[0]?.data;
        const commentsChildren = data?.[1]?.data?.children || [];
        const comments: any[] = [];
        for (const child of commentsChildren) {
          const c = child?.data;
          if (c?.body && c.body !== "[deleted]" && c.body !== "[removed]") {
            comments.push({
              id: `reddit-${c.id}`,
              author: c.author || "anonimo",
              text: c.body.slice(0, 400),
              upvotes: typeof c.score === "number" ? c.score : undefined,
              platform: `Reddit (r/${post?.subreddit || "?"})`,
            });
          }
          if (comments.length >= 10) break;
        }

        const utcDate = post?.created_utc ? new Date(post.created_utc * 1000).toISOString() : undefined;

        return {
          url: cleanUrl,
          domain,
          title: post?.title ? cleanHtml(post.title) : domain,
          author: post?.author,
          publishedAt: utcDate,
          dateConfidence: utcDate ? "verified_metadata" : "indeterminate",
          dateSource: utcDate ? "Reddit API created_utc" : undefined,
          httpStatus: resp.status,
          mainTextExcerpt: (post?.selftext || "").slice(0, 1000),
          commentsCount: comments.length,
          comments,
          status: "scraped",
        };
      }
    } catch {
      // Falha do endpoint JSON do Reddit, segue para raspagem HTML padrao
    }
  }

  try {
    const allowed = await isScrapingAllowed(cleanUrl, FALLBACK_USER_AGENT, fetchFn);
    if (!allowed) {
      return {
        url: cleanUrl,
        domain,
        title: domain,
        dateConfidence: "indeterminate",
        httpStatus: 0,
        mainTextExcerpt: "",
        commentsCount: 0,
        comments: [],
        status: "failed",
        error: "robots.txt do dominio desautoriza a raspagem deste caminho",
      };
    }

    const resp = await politeFetch(
      cleanUrl,
      {
        headers: {
          "User-Agent": FALLBACK_USER_AGENT,
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        },
        signal: AbortSignal.timeout(timeoutMs),
      },
      { fetchImpl: fetchFn }
    );

    const httpStatus = resp.status;
    const lastModHeader = resp.headers.get("last-modified") || undefined;
    const lastModIso = normalizeIsoDate(lastModHeader);

    if (!resp.ok) {
      return {
        url: cleanUrl,
        domain,
        title: domain,
        dateConfidence: "indeterminate",
        httpStatus,
        mainTextExcerpt: "",
        commentsCount: 0,
        comments: [],
        status: "failed",
        error: `HTTP ${httpStatus}`,
      };
    }

    const html = await resp.text();

    // 1. Titulo
    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    const ogTitleMatch = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i);
    const title = cleanHtml(ogTitleMatch?.[1] || titleMatch?.[1] || domain);

    // 2. Autor
    const authorMatch = html.match(/<meta[^>]+name=["'](?:author|byl)["'][^>]+content=["']([^"']+)["']/i);
    const author = authorMatch?.[1] ? cleanHtml(authorMatch[1]) : undefined;

    // 3. Resolucao forense de data
    const schemaDate = extractSchemaOrgDate(html);
    const metaDate = extractMetaTagDate(html);

    let publishedAt = schemaDate.date || metaDate.date || lastModIso;
    let dateSource = schemaDate.source || metaDate.source || (lastModIso ? "HTTP Last-Modified Header" : undefined);
    // Last-Modified e og:updated_time indicam modificacao (RFC 9110), nao publicacao
    const isModificationDate = !schemaDate.date && (!metaDate.date || /updated_time/i.test(metaDate.source || ""));
    let dateConfidence: DateConfidenceLevel = !publishedAt
      ? "indeterminate"
      : isModificationDate
        ? "server_reported_modified"
        : "declared_metadata";

    // 4. Paragrafos de conteudo
    const paragraphs: string[] = [];
    for (const p of html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
      const text = cleanHtml(p[1]);
      if (text.length > 40 && !/cookie|assine|newsletter|politica de privacidade|termos de uso/i.test(text)) {
        paragraphs.push(text);
      }
      if (paragraphs.length >= 8) break;
    }

    // 5. Comentarios: primeiro Schema.org JSON-LD (Comment/DiscussionForumPosting), mais confiavel
    // por nao depender de nome de classe CSS do site (relatorio 02 §7); regex de classe so entra
    // quando o JSON-LD nao tiver nada.
    let comments: any[] = [];
    const schemaComments = extractSchemaOrgComments(html, 6);
    if (schemaComments.length > 0) {
      comments = schemaComments.map((c, i) => ({
        id: `cmt-schema-${i + 1}`,
        author: c.author,
        text: c.text,
        platform: domain,
        upvotes: c.upvotes,
      }));
    } else {
      let cIdx = 1;
      const commentRegex = /<(?:blockquote|li|div)\b[^>]*(?:class|id)=["'][^"']*(?:comment-body|comment-text|user-review|reply-text)[^"']*["'][^>]*>([\s\S]*?)<\/(?:blockquote|li|div)>/gi;
      for (const q of html.matchAll(commentRegex)) {
        const cText = cleanHtml(q[1]);
        if (cText.length > 25 && cText.length < 500) {
          comments.push({ id: `cmt-${cIdx++}`, author: "usuario", text: cText, platform: domain });
        }
        if (comments.length >= 6) break;
      }
    }

    return {
      url: cleanUrl,
      domain,
      title,
      author,
      publishedAt,
      dateConfidence,
      dateSource,
      httpStatus,
      lastModifiedHeader: lastModHeader,
      mainTextExcerpt: paragraphs.join("\n\n").slice(0, 1500) || cleanHtml(html).slice(0, 600),
      commentsCount: comments.length,
      comments,
      status: "scraped",
    };
  } catch (err: any) {
    const isTimeout = err.name === "AbortError" || err.message?.includes("timeout");
    return {
      url: cleanUrl,
      domain,
      title: domain,
      dateConfidence: "indeterminate",
      httpStatus: 0,
      mainTextExcerpt: "",
      commentsCount: 0,
      comments: [],
      status: "failed",
      error: isTimeout ? "Timeout (>7s)" : String(err?.message || err),
    };
  }
}
