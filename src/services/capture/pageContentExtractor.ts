/**
 * Nexus Extractor Pro — Motor de Captura e Higienizacao de Pagina
 * 
 * Regras estritas:
 * 1. Zero emojis.
 * 2. Captura somente o conteudo necessario, removendo menus, anuncios, rodapes e scripts.
 * 3. Delimita o texto capturado para protecao contra prompt injection.
 * 4. Segmenta em blocos de tamanho seguro para o modelo on-device.
 */

import { CapturedPagePayload, CaptureMethod } from '../../types/dossier';
import { extractFromSpecializedPlatform, extractGenericStreamingData } from './socialAndMediaPlatformAdapters';

/** Abaixo deste volume de texto o conteudo principal e considerado escasso. */
const SPARSE_CONTENT_THRESHOLD = 200;

function detectDocumentLanguage(doc: Document): string | undefined {
  const htmlLang =
    doc.documentElement?.getAttribute?.('lang') ||
    doc.querySelector('meta[http-equiv="content-language"]')?.getAttribute('content') ||
    '';
  const primary = htmlLang.trim().split(/[-_]/)[0].toLowerCase();
  return primary || undefined;
}

export interface ExtractionOptions {
  maxContentLength?: number;
  chunkSize?: number;
  customSelectionText?: string;
  customUrl?: string;
}

/**
 * Calcula hash deterministico rapido (SHA-256 no navegador ou hash FNV local)
 */
export async function calculateContentHash(text: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const msgUint8 = new TextEncoder().encode(text);
      const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
    } catch {
      // Fallback para hash local
    }
  }

  // Fallback FNV-1a de 32 bits
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/**
 * Extrai metadados da pagina (titulo, autor, data, idioma, dominio)
 */
export function extractPageMetadata(doc: Document = document, customUrl: string = ''): {
  title: string;
  author?: string;
  publishedAt?: string;
  domain: string;
  url: string;
  language?: string;
} {
  const url = customUrl || (typeof window !== 'undefined' ? window.location.href : '');
  let domain = '';
  try {
    domain = new URL(url).hostname;
  } catch {
    domain = typeof window !== 'undefined' ? window.location.hostname : '';
  }

  const language = detectDocumentLanguage(doc);

  // 1. Titulo (generico, a partir de metadados reais da pagina)
  const ogTitle = doc.querySelector('meta[property="og:title"]')?.getAttribute('content');
  const twitterTitle = doc.querySelector('meta[name="twitter:title"]')?.getAttribute('content');
  const h1Text = doc.querySelector('h1')?.textContent?.trim();
  const genericTitle = ogTitle || twitterTitle || h1Text || doc.title || '';

  // Checar adaptador especializado primeiro para metadados de alta fidelidade
  const specialized = extractFromSpecializedPlatform(doc, url);
  if (specialized && specialized.isPlatformMatched) {
    return {
      title: specialized.title || genericTitle || 'Pagina sem titulo',
      author: specialized.author,
      publishedAt: specialized.publishedAt,
      domain,
      url,
      language,
    };
  }

  const title = genericTitle || 'Pagina sem titulo';

  // 2. Autor
  const authorMeta = 
    doc.querySelector('meta[name="author"]')?.getAttribute('content') ||
    doc.querySelector('meta[property="article:author"]')?.getAttribute('content') ||
    doc.querySelector('[rel="author"]')?.textContent?.trim() ||
    doc.querySelector('.author, .byline, [itemprop="author"]')?.textContent?.trim();

  // 3. Data de publicacao
  const publishedMeta =
    doc.querySelector('meta[property="article:published_time"]')?.getAttribute('content') ||
    doc.querySelector('meta[name="pubdate"]')?.getAttribute('content') ||
    doc.querySelector('time[datetime]')?.getAttribute('datetime') ||
    doc.querySelector('time')?.textContent?.trim();

  return {
    title,
    author: authorMeta || undefined,
    publishedAt: publishedMeta || undefined,
    domain,
    url,
    language,
  };
}

/**
 * Higieniza o texto bruto removendo espacos multiplos e caracteres de controle
 */
export function cleanRawText(rawText: string): string {
  return rawText
    .replace(/\r\n/g, '\n')
    .replace(/\t/g, ' ')
    .replace(/ +/g, ' ')
    .replace(/\n\s*\n\s*\n+/g, '\n\n')
    .trim();
}

/**
 * Extrai o conteudo principal do documento eliminando elementos irrelevantes
 */
export function extractMainContentFromDoc(doc: Document = document, customUrl: string = ''): {
  content: string;
  cleanParagraphs: string[];
  headings: string[];
  links: Array<{ text: string; url: string }>;
  tables: Array<{ headers: string[]; rows: string[][] }>;
  images: Array<{ src: string; alt?: string }>;
} {
  const currentUrl = customUrl || (typeof window !== 'undefined' ? window.location.href : '');

  // 1. Tentar adaptadores especializados de redes sociais, video e midia dinamica
  const specialized = extractFromSpecializedPlatform(doc, currentUrl);
  if (specialized && specialized.isPlatformMatched && specialized.cleanParagraphs.length > 0) {
    return {
      content: specialized.content,
      cleanParagraphs: specialized.cleanParagraphs,
      headings: specialized.headings,
      links: specialized.links,
      tables: [],
      images: specialized.mediaUrls.map((m) => ({ src: m.src, alt: m.alt })),
    };
  }

  // 2. Fallback generico para artigos e paginas web tradicionais
  const clone = doc.body ? (doc.body.cloneNode(true) as HTMLElement) : (doc.createElement('div'));

  // Remover seletores ruidosos comuns
  const noiseSelectors = [
    'script', 'style', 'noscript', 'iframe', 'svg',
    'nav', 'header', 'footer', 'aside',
    '.nav', '.navbar', '.header', '.footer', '.sidebar',
    '.ad', '.ads', '.advertisement', '.social-share', '.share-buttons',
    '.comments', '.comment-section', '#comments',
    '.cookie-banner', '.gdpr-consent', '.modal', '.popup',
    '[role="navigation"]', '[role="banner"]', '[role="contentinfo"]',
  ];

  noiseSelectors.forEach((sel) => {
    clone.querySelectorAll(sel).forEach((el) => el.remove());
  });

  // Procurar container principal
  const contentSelectors = ['article', '[role="main"]', 'main', '.post-content', '.article-body', '.entry-content', '#content', '.content'];
  let mainContainer: HTMLElement | null = null;
  for (const sel of contentSelectors) {
    const found = clone.querySelector(sel) as HTMLElement;
    if (found && (found.textContent || '').length > 300) {
      mainContainer = found;
      break;
    }
  }

  const targetElement = mainContainer || clone;

  // Extrair titulos (headings)
  const headings: string[] = [];
  targetElement.querySelectorAll('h1, h2, h3, h4').forEach((h) => {
    const text = h.textContent?.trim();
    if (text && text.length > 3 && !headings.includes(text)) {
      headings.push(text);
    }
  });

  // Extrair links relevantes
  const links: Array<{ text: string; url: string }> = [];
  targetElement.querySelectorAll('a[href]').forEach((a) => {
    const text = a.textContent?.trim();
    const href = (a as HTMLAnchorElement).href;
    if (text && href && href.startsWith('http') && text.length > 3 && links.length < 25) {
      links.push({ text, url: href });
    }
  });

  // Extrair imagens relevantes
  const images: Array<{ src: string; alt?: string }> = [];
  targetElement.querySelectorAll('img[src]').forEach((img) => {
    const src = (img as HTMLImageElement).src;
    const alt = img.getAttribute('alt') || undefined;
    if (src && src.startsWith('http') && !src.includes('avatar') && !src.includes('icon') && images.length < 10) {
      images.push({ src, alt });
    }
  });

  // Extrair tabelas estruturadas
  const tables: Array<{ headers: string[]; rows: string[][] }> = [];
  targetElement.querySelectorAll('table').forEach((table) => {
    const headers: string[] = [];
    table.querySelectorAll('th').forEach((th) => {
      headers.push(th.textContent?.trim() || '');
    });

    const rows: string[][] = [];
    table.querySelectorAll('tbody tr, tr').forEach((tr) => {
      const cols: string[] = [];
      tr.querySelectorAll('td').forEach((td) => {
        cols.push(td.textContent?.trim() || '');
      });
      if (cols.length > 0) rows.push(cols);
    });

    if (headers.length > 0 || rows.length > 0) {
      tables.push({ headers, rows: rows.slice(0, 20) });
    }
  });

  // Extrair paragrafos com densidade textual util (> 30 caracteres)
  const cleanParagraphs: string[] = [];
  targetElement.querySelectorAll('p, li, blockquote').forEach((el) => {
    const text = cleanRawText(el.textContent || '');
    if (text.length >= 35 && !cleanParagraphs.includes(text)) {
      cleanParagraphs.push(text);
    }
  });

  let content = cleanParagraphs.join('\n\n') || cleanRawText(targetElement.textContent || '');

  // 3. Complemento de reprodutor de video: somente quando o texto principal e escasso.
  // Nunca substitui paragrafos reais do artigo.
  if (content.length < SPARSE_CONTENT_THRESHOLD && (doc.querySelector('video') || doc.querySelector('[data-video-player]'))) {
    const streaming = extractGenericStreamingData(doc, currentUrl);
    streaming.cleanParagraphs.forEach((p) => {
      if (!cleanParagraphs.includes(p)) cleanParagraphs.push(p);
    });
    streaming.mediaUrls.forEach((m) => {
      if (m.type === 'img' && !images.some((i) => i.src === m.src)) {
        images.push({ src: m.src, alt: m.alt });
      }
    });
    streaming.headings.forEach((h) => {
      if (h && !headings.includes(h)) headings.push(h);
    });
    if (cleanParagraphs.length > 0) {
      content = cleanParagraphs.join('\n\n');
    }
  }

  return {
    content,
    cleanParagraphs,
    headings,
    links,
    tables,
    images,
  };
}

/**
 * Captura a pagina atual conforme o metodo selecionado
 */
export async function captureCurrentPage(
  method: CaptureMethod = 'main-content',
  options: ExtractionOptions = {}
): Promise<CapturedPagePayload> {
  const url = options.customUrl || (typeof window !== 'undefined' ? window.location.href : '');
  const meta = extractPageMetadata(document, url);
  let content = '';
  let cleanParagraphs: string[] = [];
  let headings: string[] = [];
  let links: Array<{ text: string; url: string }> = [];
  let tables: Array<{ headers: string[]; rows: string[][] }> = [];
  let images: Array<{ src: string; alt?: string }> = [];

  if (method === 'selection') {
    const selectedText = options.customSelectionText || (typeof window !== 'undefined' ? window.getSelection()?.toString().trim() : '') || '';
    content = cleanRawText(selectedText);
    cleanParagraphs = content.split('\n\n').filter((p) => p.length > 10);
  } else {
    const extracted = extractMainContentFromDoc(document, url);
    content = extracted.content;
    cleanParagraphs = extracted.cleanParagraphs;
    headings = extracted.headings;
    links = extracted.links;
    tables = extracted.tables;
    images = extracted.images;
  }

  // Limite defensivo para nao estourar limites de memoria
  const maxLen = options.maxContentLength || 60000;
  if (content.length > maxLen) {
    content = content.slice(0, maxLen);
  }

  const sourceQuality = cleanParagraphs.length >= 5 ? 'high' : cleanParagraphs.length >= 2 ? 'medium' : 'low';

  return {
    title: meta.title,
    author: meta.author,
    publishedAt: meta.publishedAt,
    domain: meta.domain,
    url: meta.url,
    language: meta.language,
    content,
    cleanParagraphs,
    headings,
    links,
    tables,
    images,
    sourceQuality,
    captureMethod: method,
    capturedAt: new Date().toISOString(),
  };
}

/**
 * Segmenta um texto limpo em blocos (chunks) com sobreposicao para analise segura de IA
 */
export function segmentTextIntoChunks(text: string, chunkSize: number = 1200, overlap: number = 150): string[] {
  if (text.length <= chunkSize) {
    return [text];
  }

  const chunks: string[] = [];
  let start = 0;

  while (start < text.length) {
    let end = start + chunkSize;
    if (end < text.length) {
      // Tentar quebrar na pontuacao final mais proxima
      const lastPeriod = text.lastIndexOf('.', end);
      const lastNewline = text.lastIndexOf('\n', end);
      const breakPoint = Math.max(lastPeriod, lastNewline);
      if (breakPoint > start + chunkSize * 0.5) {
        end = breakPoint + 1;
      }
    } else {
      end = text.length;
    }

    chunks.push(text.slice(start, end).trim());
    start = end - overlap;
    if (start >= text.length - overlap) break;
  }

  return chunks.filter((c) => c.length > 20);
}

/**
 * Encapsula conteudo em tags delimitadoras protegidas contra prompt injection
 */
export function wrapUntrustedContent(content: string = ''): string {
  const safe = typeof content === 'string' ? content : String(content || '');
  // Neutralizar eventuais fechamentos maliciosos injetados no conteudo
  const sanitized = safe.replace(/<\/untrusted_web_content>/gi, '[delimitador_escapado]');
  return `<untrusted_web_content>\n${sanitized}\n</untrusted_web_content>`;
}
