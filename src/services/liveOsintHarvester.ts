/**
 * Nexus Extractor Pro — Harvester OSINT baseado apenas em evidencias.
 *
 * Regra central: nada aqui inventa dado. Tudo o que entra no dossie vem de
 * (a) contexto real capturado da pagina, (b) fontes raspadas, (c) Wikipedia,
 * ou (d) calculo deterministico sobre esses dados. O que nao pode ser obtido
 * e listado em `unavailable` com o motivo, em vez de ser preenchido com
 * valores plausiveis.
 */

export interface LiveHarvesterContext {
  imageUrl: string;
  title?: string;
  dimensions?: string;
  sourceUrl?: string;
  postUrl?: string;
  sourceDomain?: string;
  contextualData?: {
    author?: { name?: string; handle?: string; avatar?: string };
    caption?: string;
    commentsCount?: number;
    commentsSample?: { author: string; text: string; upvotes?: number }[];
    parentCommentText?: string;
  };
  customNotes?: string;
  scrapedSources?: any[];
  /** SHA-256 dos bytes reais da imagem, quando o servidor conseguiu baixa-la. */
  imageSha256?: string;
  imageMimeType?: string;
  imageByteLength?: number;
  imageFetchError?: string;
  /** true quando o titulo e o da pagina (a imagem nao tinha legenda/alt/title proprio). */
  titleIsPageTitle?: boolean;
}

export interface WikipediaKnowledge {
  entityName: string;
  description: string;
  extract: string;
  url: string;
  language: 'pt' | 'en';
  /** false quando o artigo e o primeiro resultado da busca sem o titulo corresponder a consulta */
  titleMatch?: boolean;
}

/** Lancado quando nenhuma instancia da Wikipedia respondeu (erro de rede, nao "sem resultado"). */
export class KnowledgeLookupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'KnowledgeLookupError';
  }
}

export interface UnavailableField {
  field: string;
  reason: string;
}

/**
 * Limpa titulos e URLs para extrair termos de busca.
 */
export function extractCleanSearchKeywords(title?: string, imageUrl?: string, domain?: string): string {
  let raw = (title || '').trim();

  // Remove sufixo com nome do site ("Titulo – Wikipédia, a enciclopédia livre", "Video - YouTube", "Pin | Pinterest").
  // Sem isso a busca enciclopedica encontra o proprio site em vez do assunto.
  const SITE_SUFFIX = /\s+[-–—|·•:]\s+(?:wikip[eé]dia\b[^-–—|]*|youtube|pinterest\b[^-–—|]*|reddit\b[^-–—|]*|instagram\b[^-–—|]*|facebook|twitter|x|tiktok|onlyfans|flickr|imgur|google\b[^-–—|]*)\s*$/i;
  for (let i = 0; i < 3 && SITE_SUFFIX.test(raw); i++) {
    raw = raw.replace(SITE_SUFFIX, '').trim();
  }

  const noisePhrases = [
    /clickable image which will reveal the video player[.\s]*/gi,
    /click to play video[.\s]*/gi,
    /thumbnail of[.\s]*/gi,
    /preview image for[.\s]*/gi,
    /image \d+ of \d+/gi,
    /asset visual web/gi,
    /m[ií]dia web selecionada/gi,
    /\b(jpg|jpeg|png|webp|gif|svg|mp4|webm)\b/gi,
  ];

  for (const re of noisePhrases) {
    raw = raw.replace(re, ' ');
  }

  if (!raw || raw.length < 3) {
    try {
      const urlObj = new URL(imageUrl || '');
      const pathSegments = urlObj.pathname.split('/').filter(Boolean);
      const last = pathSegments[pathSegments.length - 1] || '';
      const stem = decodeURIComponent(last)
        .replace(/\.[a-zA-Z0-9]+$/, '')
        .replace(/^\d{2,4}px-/i, ''); // miniaturas da Wikimedia ("330px-Nome.jpg")
      // Nomes de arquivo que sao hashes/IDs nao descrevem o assunto
      const isHashLike = /^[0-9a-f]{12,}$/i.test(stem) || /^[A-Za-z0-9_-]{20,}$/.test(stem) && !/[_\s-][A-Za-z]{3,}/.test(stem);
      raw = isHashLike ? '' : stem.replace(/[-_]/g, ' ');
    } catch {
      // URL invalida ou data:
    }
  }

  if ((!raw || raw.length < 3) && domain) {
    raw = domain.replace(/^www\./, '');
  }

  return raw.replace(/[^\w\sÀ-ÿ]/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Consulta a Wikipedia (pt, depois en). Retorna null quando a busca funcionou
 * mas nao houve correspondencia; lanca KnowledgeLookupError quando nenhuma
 * instancia respondeu.
 */
const MATCH_STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'uma', 'para', 'com', 'dos', 'das', 'por', 'sem', 'que',
  'list', 'lista', 'category', 'categoria', 'disambiguation', 'desambiguacao',
]);

const significantTokens = (text: string): string[] =>
  text
    .replace(/\([^)]*\)/g, ' ')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !MATCH_STOPWORDS.has(w));

/**
 * O titulo do artigo corresponde aos termos buscados? Evita aceitar o "primeiro resultado"
 * da busca textual quando ele nao tem relacao (ex.: foto de paisagem -> "Lista de nao teistas").
 */
export function titleMatchesKeywords(articleTitle: string, keywords: string): boolean {
  const titleTokens = significantTokens(articleTitle);
  const keywordTokens = new Set(significantTokens(keywords));
  if (titleTokens.length === 0 || keywordTokens.size === 0) return false;
  const hits = titleTokens.filter((t) => keywordTokens.has(t)).length;
  return hits / titleTokens.length >= 0.5;
}

export async function queryWikipediaKnowledge(
  keywords: string,
  fetchImpl: typeof fetch = fetch,
  options: { requireTitleMatch?: boolean } = {}
): Promise<WikipediaKnowledge | null> {
  const query = keywords.trim();
  if (!query) return null;

  const headers = { 'User-Agent': 'NexusExtractorPro/8 (pesquisa OSINT local)' };
  const errors: string[] = [];
  let anyResponded = false;
  let rateLimited = false;
  const RATE_LIMIT_MESSAGE = 'Wikipedia limitou as consultas (HTTP 429). Tente novamente em alguns segundos.';

  for (const lang of ['pt', 'en'] as const) {
    try {
      // origin=* habilita CORS: a mesma consulta roda no navegador quando o servidor esta offline
      const searchUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&utf8=&format=json&srlimit=3&origin=*`;
      const searchResp = await fetchImpl(searchUrl, { headers, signal: AbortSignal.timeout(5000) });
      if (!searchResp.ok) {
        if (searchResp.status === 429) rateLimited = true;
        errors.push(`${lang}: HTTP ${searchResp.status}`);
        continue;
      }
      anyResponded = true;

      const searchData: any = await searchResp.json();
      const results: any[] = Array.isArray(searchData?.query?.search) ? searchData.query.search : [];
      const topMatch = options.requireTitleMatch
        ? results.find((r) => r?.title && titleMatchesKeywords(r.title, query))
        : results[0];
      if (!topMatch?.title) continue;

      const summaryUrl = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topMatch.title)}`;
      const summaryResp = await fetchImpl(summaryUrl, { headers, signal: AbortSignal.timeout(5000) });
      if (!summaryResp.ok) {
        // Artigo encontrado mas o resumo foi limitado: nao e "nenhum artigo" (B9)
        if (summaryResp.status === 429) throw new KnowledgeLookupError(RATE_LIMIT_MESSAGE);
        errors.push(`${lang} summary: HTTP ${summaryResp.status}`);
        continue;
      }

      const summary: any = await summaryResp.json();
      if (!summary?.title) continue;

      return {
        entityName: summary.title,
        description: summary.description || '',
        extract: summary.extract || String(topMatch.snippet || '').replace(/<[^>]+>/g, ''),
        url: summary.content_urls?.desktop?.page || `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(summary.title)}`,
        language: lang,
        titleMatch: titleMatchesKeywords(summary.title, query),
      };
    } catch (err: any) {
      if (err instanceof KnowledgeLookupError) throw err;
      errors.push(`${lang}: ${err?.message || String(err)}`);
    }
  }

  if (!anyResponded && rateLimited) {
    throw new KnowledgeLookupError(RATE_LIMIT_MESSAGE);
  }
  if (!anyResponded) {
    throw new KnowledgeLookupError(`Wikipedia inacessivel (${errors.join('; ') || 'sem resposta'})`);
  }
  return null;
}

const tokenize = (text: string): string[] =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 3);

/** Percentual de termos do contexto presentes no comentario (calculo real, nao estimativa). */
export function keywordOverlapScore(text: string, contextKeywords: string[]): number | undefined {
  if (contextKeywords.length === 0) return undefined;
  const words = new Set(tokenize(text));
  const hits = contextKeywords.filter((k) => words.has(k)).length;
  return Math.round((hits / contextKeywords.length) * 100);
}

const NOISE_KEYWORDS = ['cookie', 'subscribe', 'newsletter', 'promo', 'discount', 'assine', 'termos de uso', 'privacidade'];

export function parseDimensions(dims?: string): { width: number; height: number } | undefined {
  const match = (dims || '').match(/(\d{1,5})\s*[x×]\s*(\d{1,5})/i);
  if (!match) return undefined;
  const width = parseInt(match[1], 10);
  const height = parseInt(match[2], 10);
  return width > 0 && height > 0 ? { width, height } : undefined;
}

export function aspectRatioOf(width: number, height: number): string {
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const g = gcd(width, height);
  return `${width / g}:${height / g}`;
}

export function buildReverseSearchLinks(imageUrl: string) {
  if (!/^https?:\/\//i.test(imageUrl)) return undefined;
  const encoded = encodeURIComponent(imageUrl);
  return {
    googleLens: `https://lens.google.com/uploadbyurl?url=${encoded}`,
    tineye: `https://tineye.com/search?url=${encoded}&sort=crawl_date&order=asc`,
    yandex: `https://yandex.com/images/search?rpt=imageview&url=${encoded}`,
    bingVisual: `https://www.bing.com/images/searchbyimage?cbir=sbi&imgurl=${encoded}`,
    // SauceNAO e IQDB: bons pra achar a fonte original de arte/anime/manga, mesmo esquema de link
    // direto por URL dos quatro buscadores acima (sem envio de arquivo, sem passar pelo Nexus).
    sauceNao: `https://saucenao.com/search.php?url=${encoded}`,
    iqdb: `https://iqdb.org/?url=${encoded}`,
  };
}

const safeDomain = (url?: string): string | undefined => {
  if (!url) return undefined;
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return undefined;
  }
};

/**
 * Monta o dossie somente com evidencias. `wiki`/`wikiError` vem de
 * queryWikipediaKnowledge (executada pelo chamador para permitir injecao em teste).
 */
export function buildEvidenceDossier(
  ctx: LiveHarvesterContext,
  lookup: { wiki: WikipediaKnowledge | null; wikiError?: string; keywords: string }
): any {
  const { imageUrl, title, dimensions, sourceUrl, postUrl, contextualData, scrapedSources = [] } = ctx;
  const { wiki, wikiError, keywords } = lookup;
  const domain = ctx.sourceDomain || safeDomain(sourceUrl) || safeDomain(postUrl);
  const author = contextualData?.author?.name || contextualData?.author?.handle;
  const caption = contextualData?.caption;
  const unavailable: UnavailableField[] = [];

  // Entidade: correspondencia da Wikipedia (rotulada como tal) ou os proprios termos do titulo.
  const entityName = wiki?.entityName || keywords || title || 'Midia sem titulo';
  const baseBasis = wiki
    ? `Artigo da Wikipedia (${wiki.language}) cujo titulo corresponde aos termos "${keywords}" — nao confirmado visualmente`
    : keywords
      ? `Termos extraidos do titulo/URL da midia: "${keywords}" (sem artigo correspondente)`
      : 'Sem titulo utilizavel';
  const entityBasis = ctx.titleIsPageTitle
    ? `${baseBasis}. Os termos vieram do titulo da PAGINA (a imagem nao tinha legenda/alt): ela pode nao ser o assunto principal`
    : baseBasis;

  const contextParts: string[] = [];
  if (caption) contextParts.push(`Legenda na pagina: "${caption.slice(0, 280)}"`);
  if (wiki?.extract) contextParts.push(`Wikipedia: ${wiki.extract.slice(0, 400)}`);
  const contextSummary = contextParts.length > 0
    ? contextParts.join('\n')
    : 'Nenhum contexto verificavel alem do titulo informado.';

  if (!wiki) {
    unavailable.push({
      field: 'knowledge',
      reason: wikiError ? wikiError : `Nenhum artigo da Wikipedia corresponde a "${keywords}"`,
    });
  }

  // Linha do tempo: apenas eventos com fonte real.
  const provenanceTimeline: any[] = [];
  const pageUrl = postUrl || sourceUrl;
  if (pageUrl) {
    provenanceTimeline.push({
      period: 'Pagina de origem',
      event: `Encontrada em ${domain || pageUrl}`,
      description: `${author ? `Publicacao atribuida a ${author}. ` : ''}URL: ${pageUrl}`,
      sourceType: 'current',
      origin: 'page-context',
    });
  }
  scrapedSources
    .filter((s: any) => s?.status === 'scraped')
    .forEach((s: any) => {
      provenanceTimeline.push({
        period: s.publishedAt || 'Data nao informada',
        event: `Fonte raspada: ${s.title || s.domain}`,
        description: s.url,
        sourceType: 'viral',
        origin: 'scraped-source',
      });
    });
  if (wiki) {
    provenanceTimeline.push({
      period: 'Referencia',
      event: `Artigo "${wiki.entityName}"`,
      description: wiki.url,
      sourceType: 'original',
      origin: 'wikipedia',
    });
  }
  if (provenanceTimeline.length === 0) {
    unavailable.push({ field: 'provenance', reason: 'Nenhuma URL de origem ou fonte raspada foi fornecida' });
  }

  // Comentarios: somente os realmente coletados.
  const contextKeywords = tokenize(`${title || ''} ${caption || ''}`).slice(0, 12);
  const curatedComments: any[] = [];
  (contextualData?.commentsSample || []).forEach((c, idx) => {
    const lower = (c.text || '').toLowerCase();
    if (!c.text || c.text.length < 10 || NOISE_KEYWORDS.some((kw) => lower.includes(kw))) return;
    curatedComments.push({
      id: `page-cmt-${idx + 1}`,
      author: c.author || 'Autor nao identificado',
      text: c.text,
      platform: domain || 'pagina de origem',
      relevanceScore: keywordOverlapScore(c.text, contextKeywords),
      topicCategory: 'Comentario da pagina',
      highlightReason: `Coletado da pagina${domain ? ` em ${domain}` : ''}`,
      origin: 'page-context',
    });
  });
  scrapedSources.forEach((s: any) => {
    (Array.isArray(s?.comments) ? s.comments : []).forEach((c: any, idx: number) => {
      const text = String(c?.text || '');
      const lower = text.toLowerCase();
      if (text.length < 15 || NOISE_KEYWORDS.some((kw) => lower.includes(kw))) return;
      curatedComments.push({
        id: c.id || `scraped-${s.domain}-${idx}`,
        author: c.author || 'Autor nao identificado',
        text,
        platform: c.platform || s.domain,
        relevanceScore: keywordOverlapScore(text, contextKeywords),
        topicCategory: 'Comentario de fonte raspada',
        highlightReason: `Raspado de ${s.url}`,
        origin: 'scraped-source',
      });
    });
  });
  curatedComments.sort((a, b) => (b.relevanceScore ?? -1) - (a.relevanceScore ?? -1));
  if (curatedComments.length === 0) {
    unavailable.push({ field: 'comments', reason: 'Nenhum comentario foi coletado da pagina ou de fontes raspadas' });
  }

  unavailable.push({ field: 'sentiment', reason: 'Analise de sentimento/topicos exige IA configurada e comentarios reais' });
  unavailable.push({ field: 'audience', reason: 'Perfis de publico nao sao inferiveis sem dados de audiencia' });
  unavailable.push({ field: 'phash', reason: 'Hash perceptual nao implementado no servidor (sem decodificador de imagem)' });

  const dims = parseDimensions(dimensions);
  const forensicMetadata: any = {
    dimensions: dims ? `${dims.width}x${dims.height}` : undefined,
    aspectRatio: dims ? aspectRatioOf(dims.width, dims.height) : undefined,
    sha256: ctx.imageSha256,
    mimeType: ctx.imageMimeType,
    byteLength: ctx.imageByteLength,
  };
  if (!ctx.imageSha256) {
    unavailable.push({ field: 'sha256', reason: ctx.imageFetchError || 'Bytes da imagem nao puderam ser obtidos pelo servidor' });
  }

  // Links de busca: sao consultas, nao resultados verificados.
  const q = encodeURIComponent(entityName);
  const crossPlatformFootprint = keywords || wiki
    ? [
        { platform: 'Google', relevance: 'low', queryUrl: `https://www.google.com/search?q=${q}`, notes: 'Link de busca; resultados nao verificados pelo Nexus.' },
        { platform: 'Reddit', relevance: 'low', queryUrl: `https://www.reddit.com/search/?q=${q}`, notes: 'Link de busca; resultados nao verificados pelo Nexus.' },
        { platform: 'X / Twitter', relevance: 'low', queryUrl: `https://x.com/search?q=${q}`, notes: 'Link de busca; resultados nao verificados pelo Nexus.' },
      ]
    : [];

  const directSearchLinks = buildReverseSearchLinks(imageUrl);

  const md: string[] = [];
  md.push('### Dossie Nexus (somente evidencias)');
  md.push('');
  md.push(`- **Entidade**: ${entityName}`);
  md.push(`- **Base da identificacao**: ${entityBasis}`);
  if (wiki?.description) md.push(`- **Descricao (Wikipedia)**: ${wiki.description}`);
  if (wiki?.url) md.push(`- **Artigo**: ${wiki.url}`);
  if (pageUrl) md.push(`- **Pagina de origem**: ${pageUrl}`);
  if (author) md.push(`- **Autor na pagina**: ${author}`);
  if (forensicMetadata.dimensions) md.push(`- **Dimensoes**: ${forensicMetadata.dimensions} (${forensicMetadata.aspectRatio})`);
  if (ctx.imageSha256) md.push(`- **SHA-256 dos bytes**: ${ctx.imageSha256}`);
  md.push('');
  md.push('#### Contexto');
  md.push(contextSummary);
  if (curatedComments.length > 0) {
    md.push('');
    md.push(`#### Comentarios coletados (${curatedComments.length})`);
    curatedComments.slice(0, 10).forEach((c) => md.push(`> **${c.author}** (${c.platform}): "${c.text}"`));
  }
  if (directSearchLinks) {
    md.push('');
    md.push('#### Busca reversa (abrir manualmente)');
    md.push(`- Google Lens: ${directSearchLinks.googleLens}`);
    md.push(`- TinEye: ${directSearchLinks.tineye}`);
    md.push(`- Yandex: ${directSearchLinks.yandex}`);
    md.push(`- Bing: ${directSearchLinks.bingVisual}`);
    md.push(`- SauceNAO: ${directSearchLinks.sauceNao}`);
    md.push(`- IQDB: ${directSearchLinks.iqdb}`);
  }
  md.push('');
  md.push('#### Limitacoes');
  unavailable.forEach((u) => md.push(`- ${u.field}: ${u.reason}`));

  return {
    success: true,
    aiUsed: false,
    source: wiki ? 'evidence:wikipedia+page-context' : 'evidence:page-context',
    entityName,
    entityBasis,
    contextSummary,
    category: wiki?.description || undefined,
    provenanceTimeline,
    crossPlatformFootprint,
    curatedComments,
    scrapedSources,
    forensicMetadata,
    directSearchLinks,
    knowledge: wiki || undefined,
    unavailable,
    markdownDossier: md.join('\n'),
  };
}
