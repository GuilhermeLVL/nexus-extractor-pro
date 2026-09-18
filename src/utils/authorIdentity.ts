/**
 * Identidade de autor e agrupamento de midias pela mesma fonte.
 *
 * Motivo: numa pagina de feed, a mesma pessoa costuma publicar varias vezes. Sem uma chave
 * estavel de autor, as midias aparecem soltas e o usuario perde a rastreabilidade ("estas 15
 * imagens sao da mesma pessoa"). A chave e derivada, nunca gravada no item: guarda-la dentro
 * de itens antigos (globalMediaPool, JSON exportado) congelaria a normalizacao.
 *
 * Reusa `siteKeyOf` de services/dossier/siteGrouping: ele ja resolve sufixo composto (com.br,
 * co.uk), remove www/m e trata plataformas de hospedagem em que cada subdominio e um autor
 * distinto. O agrupamento em si e um modulo irmao, nao um wrapper de `groupAppearancesBySite`:
 * aquele devolve `isWikimedia`/`languages` (sem sentido para autor) e nao tem a nocao de
 * "sem chave", que esta tela precisa.
 */

import type { MediaItem } from '../types';
import { siteKeyOf } from '../services/dossier/siteGrouping';

/** Mesmo autor, dominios diferentes. */
const SITE_ALIASES: Record<string, string> = {
  'twitter.com': 'x.com',
  'fb.com': 'facebook.com',
  'youtu.be': 'youtube.com',
  'm.me': 'facebook.com',
};

/** Prefixos de caminho que introduzem um identificador de perfil. */
const PROFILE_PREFIX_RE = /^\/(u|user|users|in|profile|people|channel|c)\/([^/]+)/;

/** `/u/fulano` e `/user/fulano` sao a mesma pessoa no Reddit. */
const PREFIX_ALIASES: Record<string, string> = { u: 'user', users: 'user', c: 'channel' };

/** Caminhos de primeiro nivel que sao secao do site, nunca perfil de alguem. */
const NOT_A_PROFILE = new Set([
  'home', 'explore', 'search', 'about', 'login', 'signup', 'settings', 'help', 'privacy',
  'terms', 'tag', 'tags', 'hashtag', 'topics', 'notifications', 'messages', 'watch', 'feed',
]);

/**
 * Reduz um link de perfil a uma chave estavel: "https://twitter.com/Fulano/status/1?s=20"
 * vira "x.com/fulano". Devolve '' quando o link nao identifica ninguem.
 */
export function normalizeProfileUrl(raw?: string): string {
  if (!raw) return '';
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return '';
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';

  const rawSite = siteKeyOf(parsed.href);
  if (!rawSite) return '';
  const site = SITE_ALIASES[rawSite] || rawSite;

  let path = '';
  try {
    path = decodeURIComponent(parsed.pathname);
  } catch {
    path = parsed.pathname;
  }
  path = path.replace(/\/+$/, '').toLowerCase();

  const prefixed = path.match(PROFILE_PREFIX_RE);
  if (prefixed) {
    const prefix = PREFIX_ALIASES[prefixed[1]] || prefixed[1];
    path = `/${prefix}/${prefixed[2]}`;
  } else if (/^\/@[^/]+/.test(path)) {
    path = path.match(/^\/@[^/]+/)![0];
  } else {
    path = path.split('/').slice(0, 2).join('/');
  }

  if (!path || path === '/') return '';
  const firstSegment = path.replace(/^\//, '').split('/')[0];
  if (NOT_A_PROFILE.has(firstSegment)) return '';
  return `${site}${path}`;
}

/** Tira arroba, espacos e caixa alta do handle. */
export function normalizeHandle(handle?: string): string {
  return (handle || '').trim().toLowerCase().replace(/^@+/, '').replace(/\s+/g, '');
}

/**
 * Texto de interface nao e nome de pessoa: velocidade ("2x"), duracao ("10:32"), contadores.
 * Espelha isPlausibleAuthorName de extension/content.js. Fica tambem aqui porque autores chegam
 * por outros caminhos (itens antigos do globalMediaPool, capturados antes da correcao do seletor)
 * e um autor falso vira grupo de rastreabilidade inventado.
 */
export function isPlausibleAuthorName(name?: string): boolean {
  const t = (name || '').trim().replace(/^@+/, '');
  if (t.length < 2 || t.length > 80) return false;
  if (/^\d+(\.\d+)?\s*[x×]$/i.test(t)) return false;
  if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(t)) return false;
  if (/^[\d\s.,:%+\-]+$/.test(t)) return false;
  return true;
}

type AuthorSource = Pick<MediaItem, 'contextualData' | 'sourceUrl' | 'sourceDomain'>;

/**
 * Chave estavel de autor, '' quando a midia nao tem autor identificado.
 * Prioridade: perfil (ja e unico por site) > handle > nome. Handle e nome sao escopados pelo
 * site de origem, porque "@joao" no Reddit nao e "@joao" no X. Os prefixos p:/h:/n: impedem
 * que as tres origens colidam entre si.
 */
export function authorKeyOf(item: AuthorSource): string {
  const author = item.contextualData?.author;
  if (!author) return '';

  const profile = normalizeProfileUrl(author.profileUrl);
  if (profile) return `p:${profile}`;

  const site = siteKeyOf(item.sourceUrl || `https://${item.sourceDomain || ''}`) || '?';

  // Handle e nome vem de texto da pagina, sem link que os comprove: so agrupam se parecerem
  // mesmo um nome. O perfil acima ja e comprovado pela propria URL.
  const handle = normalizeHandle(author.handle);
  if (handle.length >= 2 && isPlausibleAuthorName(handle)) return `h:${site}|${handle}`;

  const name = (author.name || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (name.length >= 2 && isPlausibleAuthorName(name)) return `n:${site}|${name}`;

  return '';
}

export interface AuthorGroup {
  key: string;
  label: string;
  handle?: string;
  profileUrl?: string;
  avatar?: string;
  items: MediaItem[];
}

export interface AuthorGrouping {
  groups: AuthorGroup[];
  ungrouped: MediaItem[];
}

/**
 * Agrupa por autor preservando a ordem recebida: a posicao de cada grupo e a do seu primeiro
 * item. Midias sem autor identificado vao para `ungrouped` — nunca para um grupo generico,
 * que misturaria pessoas diferentes.
 */
export function groupMediaByAuthor(items: MediaItem[]): AuthorGrouping {
  const byKey = new Map<string, AuthorGroup>();
  const ungrouped: MediaItem[] = [];

  for (const item of items) {
    const key = authorKeyOf(item);
    if (!key) {
      ungrouped.push(item);
      continue;
    }
    const author = item.contextualData?.author;
    const existing = byKey.get(key);
    if (existing) {
      existing.items.push(item);
      // Nem toda publicacao repete avatar/perfil: fica o primeiro nao vazio do grupo.
      if (!existing.avatar && author?.avatar) existing.avatar = author.avatar;
      if (!existing.profileUrl && author?.profileUrl) existing.profileUrl = author.profileUrl;
      if (!existing.handle && author?.handle) existing.handle = author.handle;
      if (!existing.label && author?.name) existing.label = author.name;
      continue;
    }
    byKey.set(key, {
      key,
      label: labelFor(author, key),
      handle: author?.handle || undefined,
      profileUrl: author?.profileUrl || undefined,
      avatar: author?.avatar || undefined,
      items: [item],
    });
  }

  return { groups: [...byKey.values()], ungrouped };
}

type ContextAuthor = NonNullable<NonNullable<MediaItem['contextualData']>['author']>;

function labelFor(author: ContextAuthor | undefined, key: string): string {
  const name = (author?.name || '').trim();
  if (name) return name;
  const handle = (author?.handle || '').trim();
  if (handle) return handle.startsWith('@') ? handle : `@${handle}`;
  // Ultimo recurso: o caminho do perfil na chave ("p:x.com/fulano" -> "x.com/fulano").
  return key.replace(/^[phn]:/, '');
}

/** Quantos autores distintos existem na lista (habilita ou desabilita o controle na interface). */
export function countAuthors(items: MediaItem[]): number {
  const keys = new Set<string>();
  for (const item of items) {
    const key = authorKeyOf(item);
    if (key) keys.add(key);
  }
  return keys.size;
}
