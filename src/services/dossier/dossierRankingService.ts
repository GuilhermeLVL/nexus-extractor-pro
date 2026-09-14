/**
 * Nexus Extractor Pro — Servico de Ranqueamento e Ordenacao de Dossie
 * 
 * Permite ordenar as aparicoes por ordem cronologica (origem -> propagacao)
 * ou por relevancia (similaridade visual + autoridade).
 */

import { WebAppearance, TimelineEvent, SortCriteria } from "../../types/dossier";

/**
 * Ordena a lista de aparicoes na web segundo o criterio especificado.
 */
export function sortWebAppearances(
  appearances: WebAppearance[],
  criteria: SortCriteria = "chronological_asc"
): WebAppearance[] {
  const items = [...appearances];

  items.sort((a, b) => {
    if (criteria === "chronological_asc") {
      // Itens com data antes de itens sem data
      if (!a.datePublished && !b.datePublished) return b.relevanceScore - a.relevanceScore;
      if (!a.datePublished) return 1;
      if (!b.datePublished) return -1;
      return new Date(a.datePublished).getTime() - new Date(b.datePublished).getTime();
    }

    if (criteria === "chronological_desc") {
      if (!a.datePublished && !b.datePublished) return b.relevanceScore - a.relevanceScore;
      if (!a.datePublished) return 1;
      if (!b.datePublished) return -1;
      return new Date(b.datePublished).getTime() - new Date(a.datePublished).getTime();
    }

    // Default: relevance_desc
    return b.relevanceScore - a.relevanceScore;
  });

  // Re-atribui a ordem sequencial 1..N
  return items.map((item, idx) => ({
    ...item,
    order: idx + 1,
  }));
}

/**
 * Ordena eventos da linha do tempo cronologicamente.
 */
export function sortTimelineEvents(events: TimelineEvent[]): TimelineEvent[] {
  const sorted = [...events].sort((a, b) => {
    const timeA = new Date(a.date).getTime();
    const timeB = new Date(b.date).getTime();
    if (isNaN(timeA) && isNaN(timeB)) return 0;
    if (isNaN(timeA)) return 1;
    if (isNaN(timeB)) return -1;
    return timeA - timeB;
  });

  return sorted.map((evt, idx) => ({
    ...evt,
    order: idx + 1,
  }));
}
