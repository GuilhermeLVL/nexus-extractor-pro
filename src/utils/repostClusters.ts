/**
 * Copias da mesma imagem na lista capturada e qual delas foi publicada primeiro.
 *
 * Entrada: o pHash de cada midia (acao "Encontrar repetidas"). Saida: para cada midia que tem copia,
 * quem mais a publicou e qual copia tem a data mais antiga. O escopo e so o que foi capturado: a copia
 * "mais antiga" daqui nao prova quem e o autor original na internet.
 */

import type { MediaItem, RepostCopy, RepostGroup } from '../types';
import { hammingDistanceHex } from './imageFingerprint';
import { authorKeyOf } from './authorIdentity';

export interface HashedMedia {
  id: number;
  pHash: string;
}

/** Mesmo limite que "Encontrar repetidas" ja usava: ate 5 de 64 bits diferentes. */
export const REPOST_MAX_DISTANCE = 5;

/**
 * Conjuntos de imagens parecidas (ligacao simples: se A ~ B e B ~ C, os tres ficam juntos).
 * Devolve so conjuntos com 2 ou mais, cada um na ordem de entrada.
 */
export function clusterByPHash(hashed: HashedMedia[], maxDistance = REPOST_MAX_DISTANCE): number[][] {
  const parent = hashed.map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  for (let i = 0; i < hashed.length; i++) {
    for (let j = i + 1; j < hashed.length; j++) {
      if (hammingDistanceHex(hashed[i].pHash, hashed[j].pHash) <= maxDistance) {
        const a = find(i);
        const b = find(j);
        if (a !== b) parent[Math.max(a, b)] = Math.min(a, b);
      }
    }
  }
  const byRoot = new Map<number, number[]>();
  hashed.forEach((h, i) => {
    const root = find(i);
    const list = byRoot.get(root) || [];
    list.push(h.id);
    byRoot.set(root, list);
  });
  return [...byRoot.values()].filter((ids) => ids.length >= 2);
}

/**
 * Data comparavel da publicacao, em ms. So aceita formato de maquina (timestamp ou ISO 8601):
 * textos como "3 h" ou "1 set" dependem de quando e onde foram lidos e nao sao comparaveis.
 */
export function publishedTimestampOf(item: Pick<MediaItem, 'contextualData'>): number | null {
  const p = item.contextualData?.publishedAt;
  if (!p) return null;
  if (typeof p.timestampUtc === 'number' && Number.isFinite(p.timestampUtc)) return p.timestampUtc;
  const iso = (p.isoDate || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}/.test(iso)) return null;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : null;
}

/**
 * Monta o grupo de copias de cada midia repetida, indexado pelo id.
 * `earliestId` fica nulo quando menos de duas copias tem data, ou quando as mais antigas empatam.
 */
export function buildRepostGroups(items: MediaItem[], hashed: HashedMedia[], maxDistance = REPOST_MAX_DISTANCE): Map<number, RepostGroup> {
  const byId = new Map(items.map((m) => [m.id, m]));
  const result = new Map<number, RepostGroup>();

  for (const ids of clusterByPHash(hashed, maxDistance)) {
    const members = ids.map((id) => byId.get(id)).filter((m): m is MediaItem => Boolean(m));
    if (members.length < 2) continue;

    const dated = members
      .map((m) => ({ id: m.id, t: publishedTimestampOf(m) }))
      .filter((d): d is { id: number; t: number } => d.t !== null);
    let earliestId: number | null = null;
    if (dated.length >= 2) {
      const min = Math.min(...dated.map((d) => d.t));
      const atMin = dated.filter((d) => d.t === min);
      if (atMin.length === 1) earliestId = atMin[0].id;
    }

    const authorKeys = new Set(members.map((m) => authorKeyOf(m)).filter(Boolean));
    const copies: RepostCopy[] = members.map((m) => {
      const author = m.contextualData?.author;
      const t = publishedTimestampOf(m);
      return {
        id: m.id,
        authorName: author?.name || author?.handle || undefined,
        profileUrl: author?.profileUrl || undefined,
        postUrl: m.postUrl || undefined,
        publishedAtIso: t !== null ? new Date(t).toISOString() : undefined,
        isEarliest: m.id === earliestId,
      };
    });

    const group: RepostGroup = {
      size: members.length,
      distinctAuthors: authorKeys.size,
      datedCount: dated.length,
      earliestId,
      copies,
    };
    for (const m of members) result.set(m.id, group);
  }
  return result;
}
