import type { MediaItem } from '../types';

/**
 * Filtros e busca do dock, isolados para teste com fixture (tests/media-search.test.ts).
 *
 * Correcoes do relatorio 16:
 * - B2: imagem sem alt/legenda nao herda o titulo da pagina como texto pesquisavel (titleFromPage);
 * - B3: formato tambem pelo MIME e com sinonimos (jpeg = jpg, "imagem", "1080p");
 * - B4: SVG e GIF sao tipos distintos (antes a aba "SVGs" filtrava GIFs).
 */

export type MediaKind = 'img' | 'gif' | 'svg' | 'video';

type SearchableMedia = Pick<MediaItem, 'type' | 'src' | 'mimeType' | 'alt' | 'title' | 'width' | 'height'> & {
  titleFromPage?: boolean;
  aiAnalysis?: { tags?: string[]; caption?: string } | null;
  contextualData?: MediaItem['contextualData'] | null;
};

const hostOf = (url = '') => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

const pathOf = (src = '') => src.split(/[?#]/)[0].toLowerCase();

const EXT_ALIASES: Record<string, string> = { jpeg: 'jpg', jpe: 'jpg', 'svg+xml': 'svg', tif: 'tiff', quicktime: 'mov' };

const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
  'image/avif': 'avif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'application/vnd.apple.mpegurl': 'm3u8',
};

const MIME_BY_EXT: Record<string, string> = Object.fromEntries(
  Object.entries(EXT_BY_MIME).map(([mime, ext]) => [ext, mime])
);

const KIND_WORDS: Record<string, MediaKind> = {
  imagem: 'img', imagens: 'img', foto: 'img', fotos: 'img', image: 'img', images: 'img', img: 'img',
  gif: 'gif', gifs: 'gif',
  svg: 'svg', svgs: 'svg', vetor: 'svg', vetores: 'svg',
  video: 'video', videos: 'video', 'vídeo': 'video', 'vídeos': 'video',
};

const TIER_WORDS: Record<string, string> = {
  '4k': '4k', '2160p': '4k', uhd: '4k',
  fhd: 'fhd', '1080p': 'fhd', 'full hd': 'fhd',
  hd: 'hd', '720p': 'hd',
  icon: 'icon', icone: 'icon', 'ícone': 'icon',
};

export function mediaKind(m: Pick<MediaItem, 'type' | 'src' | 'mimeType'>): MediaKind {
  const type = String(m.type || '').toLowerCase();
  if (type === 'video' || type === 'hls') return 'video';
  const p = pathOf(m.src);
  const mime = String(m.mimeType || '').toLowerCase();
  if (type === 'svg' || p.endsWith('.svg') || p.startsWith('data:image/svg') || mime.includes('svg')) return 'svg';
  if (type === 'gif' || p.endsWith('.gif') || p.startsWith('data:image/gif') || mime === 'image/gif') return 'gif';
  return 'img';
}

export function matchesTypeFilter(m: Pick<MediaItem, 'type' | 'src' | 'mimeType'>, filter: string): boolean {
  if (!filter || filter === 'all') return true;
  return mediaKind(m) === filter;
}

/** Extensao normalizada: pela URL, pelo data URI ou, sem extensao, pelo MIME informado. */
export function fileExtension(m: Pick<MediaItem, 'src' | 'mimeType'>): string {
  const p = pathOf(m.src);
  const match = p.startsWith('data:') ? p.match(/^data:[a-z]+\/([a-z0-9.+-]+)/) : p.match(/\.([a-z0-9]{2,5})$/);
  const raw = match ? match[1] : '';
  if (raw) return EXT_ALIASES[raw] || raw;
  const mime = String(m.mimeType || '').toLowerCase().split(';')[0].trim();
  return EXT_BY_MIME[mime] || '';
}

export function matchesMediaQuery(m: SearchableMedia, rawQuery: string, opts: { tier?: string } = {}): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;

  // "@fulano" busca a pessoa, nao o texto: e o atalho de rastreabilidade ("tudo deste autor").
  if (q.startsWith('@') && q.length > 1) {
    const needle = q.slice(1);
    const author = m.contextualData?.author;
    if (!author) return false;
    const handle = (author.handle || '').toLowerCase().replace(/^@+/, '');
    return handle.includes(needle) || (author.name || '').toLowerCase().includes(needle);
  }

  const kindWord = KIND_WORDS[q];
  if (kindWord) return mediaKind(m) === kindWord;

  const tierWord = TIER_WORDS[q];
  if (tierWord) return opts.tier === tierWord;

  const ext = fileExtension(m);
  const bareQuery = q.replace(/^\./, '');
  if (ext && ext === (EXT_ALIASES[bareQuery] || bareQuery)) return true;

  if (q.includes('/')) {
    const mime = String(m.mimeType || MIME_BY_EXT[ext] || '').toLowerCase();
    if (mime && mime.includes(q)) return true;
  }

  if (/^\d/.test(q) && m.width && m.height) {
    const dims = `${m.width}x${m.height}`;
    if (dims.includes(q.replace(/\s*[×x*]\s*/g, 'x'))) return true;
  }

  // surroundingText fica DE FORA de proposito: sao 300 caracteres do cartao inteiro por item,
  // entao quase toda busca casaria com quase tudo. Ele continua visivel nos Detalhes da midia.
  const text = [
    m.aiAnalysis?.tags?.join(' '),
    m.aiAnalysis?.caption,
    m.alt,
    m.titleFromPage ? '' : m.title,
    m.contextualData?.author?.name,
    m.contextualData?.author?.handle,
    m.contextualData?.caption,
    m.contextualData?.parentCommentText,
    m.contextualData?.commentsSample?.map((c) => `${c.author} ${c.text}`).join(' '),
    m.contextualData?.links?.map((l) => `${l.label} ${hostOf(l.url)}`).join(' '),
  ]
    .filter(Boolean)
    .join('\n')
    .toLowerCase();
  return text.includes(q);
}
