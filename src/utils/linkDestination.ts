/**
 * Para onde cada midia leva: o link "self" (a ancora que envolve a propria midia), agrupado por site.
 *
 * Responde "para onde esta pagina manda as pessoas": 12 imagens para o YouTube, 4 para uma loja.
 * Nao exige captura nova — usa `contextualData.links` (kind 'self'), preenchido em extension/content.js.
 * Reusa `siteKeyOf` para que m.youtube.com e www.youtube.com caiam no mesmo site.
 */

import type { MediaItem } from '../types';
import { siteKeyOf } from '../services/dossier/siteGrouping';

/** Mesmo destino, dominios diferentes (nao sao encurtadores: o destino continua visivel). */
const SITE_ALIASES: Record<string, string> = {
  'youtu.be': 'youtube.com',
  'twitter.com': 'x.com',
  'fb.com': 'facebook.com',
};

/** Encurtadores escondem o destino final: seguir o redirecionamento exigiria acessar a rede. */
const SHORTENERS = new Set([
  'bit.ly', 't.co', 'amzn.to', 'tinyurl.com', 'goo.gl', 'ow.ly', 'buff.ly', 'is.gd', 'lnkd.in',
  'rebrand.ly', 'cutt.ly', 'shorturl.at', 'tiny.cc', 's.id', 'rb.gy',
]);

/** Parametros de rastreamento conhecidos, em qualquer site. */
const TRACKING_PARAMS = new Set([
  'fbclid', 'gclid', 'dclid', 'msclkid', 'igshid', 'yclid', 'mc_eid', 'mc_cid',
  'aff', 'affiliate', 'aff_id', 'affid',
]);

/**
 * `tag` e `ref` so contam na Amazon: em outros sites sao usados para navegacao comum
 * ("?tag=receitas", "?ref=menu") e marcar isso como rastreamento seria falso.
 */
const AMAZON_ONLY_PARAMS = new Set(['tag', 'ref', 'ref_']);

function isAmazon(site: string): boolean {
  return /^amazon\./.test(site);
}

/** Parametros de rastreamento presentes no link, na ordem em que aparecem. */
export function trackingParamsOf(url: string): string[] {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return [];
  }
  const site = siteKeyOf(parsed.href);
  const found: string[] = [];
  for (const key of parsed.searchParams.keys()) {
    const k = key.toLowerCase();
    const tracked = k.startsWith('utm_') || TRACKING_PARAMS.has(k) || (AMAZON_ONLY_PARAMS.has(k) && isAmazon(site));
    if (tracked && !found.includes(k)) found.push(k);
  }
  return found;
}

export type DestinationKind = 'external' | 'internal' | 'shortener' | 'none';

export interface MediaDestination {
  kind: DestinationKind;
  /** Site do destino ("youtube.com"); vazio quando a midia nao leva a lugar nenhum. */
  site: string;
  url?: string;
  trackingParams: string[];
}

type DestinationSource = Pick<MediaItem, 'contextualData' | 'sourceUrl' | 'sourceDomain'>;

function pageSiteOf(item: DestinationSource): string {
  const raw = siteKeyOf(item.sourceUrl || `https://${item.sourceDomain || ''}`);
  return SITE_ALIASES[raw] || raw;
}

/** Destino da midia: o link que envolve a propria midia. Publicacao e perfil nao contam. */
export function destinationOf(item: DestinationSource): MediaDestination {
  const self = item.contextualData?.links?.find((l) => l.kind === 'self');
  if (!self?.url) return { kind: 'none', site: '', trackingParams: [] };

  const rawSite = siteKeyOf(self.url);
  if (!rawSite) return { kind: 'none', site: '', trackingParams: [] };
  const trackingParams = trackingParamsOf(self.url);

  let host = '';
  try {
    host = new URL(self.url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    host = rawSite;
  }
  if (SHORTENERS.has(host) || SHORTENERS.has(rawSite)) {
    return { kind: 'shortener', site: host, url: self.url, trackingParams };
  }

  const site = SITE_ALIASES[rawSite] || rawSite;
  const pageSite = pageSiteOf(item);
  if (pageSite && site === pageSite) {
    return { kind: 'internal', site, url: self.url, trackingParams };
  }
  return { kind: 'external', site, url: self.url, trackingParams };
}

export interface DestinationGroup {
  key: string;
  kind: DestinationKind;
  /** Site para 'external'; vazio nos grupos especiais (o rotulo vem de DESTINATION_GROUP_LABELS). */
  site: string;
  items: MediaItem[];
  /** Quantas midias do grupo tem parametro de rastreamento no link. */
  trackedCount: number;
}

/** Rotulos dos grupos especiais (glossario: docs/GLOSSARIO-UX.md). */
export const DESTINATION_GROUP_LABELS: Record<Exclude<DestinationKind, 'external'>, string> = {
  internal: 'Dentro deste site',
  shortener: 'Link encurtado',
  none: 'Sem destino',
};

/** Destinos externos no fim da lista seriam dificeis de achar: eles vem primeiro, na ordem da pagina. */
const KIND_ORDER: Record<DestinationKind, number> = { external: 0, shortener: 1, internal: 2, none: 3 };

/**
 * Agrupa por destino. Sites externos na ordem do primeiro item; depois encurtados, links internos
 * e "sem destino". Encurtadores ficam num grupo so: o destino real de cada um e desconhecido.
 * Invariante: a soma dos itens dos grupos = items.length.
 */
export function groupMediaByDestination(items: MediaItem[]): DestinationGroup[] {
  const byKey = new Map<string, DestinationGroup>();
  for (const item of items) {
    const dest = destinationOf(item);
    const key = dest.kind === 'external' ? `site:${dest.site}` : dest.kind;
    let group = byKey.get(key);
    if (!group) {
      group = { key, kind: dest.kind, site: dest.kind === 'external' ? dest.site : '', items: [], trackedCount: 0 };
      byKey.set(key, group);
    }
    group.items.push(item);
    if (dest.trackingParams.length > 0) group.trackedCount++;
  }
  return [...byKey.values()].sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);
}

/** Quantos grupos com destino existem (tudo menos "Sem destino"): habilita a opcao na interface. */
export function countDestinationGroups(groups: DestinationGroup[]): number {
  return groups.filter((g) => g.kind !== 'none').length;
}
