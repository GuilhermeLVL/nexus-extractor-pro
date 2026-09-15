/**
 * Links importados das paginas de resultado dos buscadores (openspec/changes/assisted-import-quality,
 * openspec/changes/appearance-diversity-grouping).
 * Regra pura, usada pelo painel de proveniencia e testada em tests/imported-links.test.ts.
 */
import { diversifyBySite } from "./siteGrouping";

export interface ImportedLink {
  url: string;
  engine: string;
}

export const MAX_IMPORTED_LINKS = 20;

/**
 * Sem duplicatas e com o limite dividido entre buscadores e, dentro de cada buscador, entre sites:
 * pega um link de cada buscador por vez, e cada buscador entrega um site diferente por vez.
 * Antes os 30 links do TinEye ocupavam o limite de 20 e os 3 do Yandex ficavam de fora, e o mesmo site
 * podia ocupar varias vagas.
 */
export function balanceImportedLinks(links: ImportedLink[], max = MAX_IMPORTED_LINKS): ImportedLink[] {
  const byEngine = new Map<string, ImportedLink[]>();
  const seen = new Set<string>();
  for (const link of links) {
    if (!link || typeof link.url !== "string" || seen.has(link.url)) continue;
    seen.add(link.url);
    if (!byEngine.has(link.engine)) byEngine.set(link.engine, []);
    byEngine.get(link.engine)!.push(link);
  }
  const queues = Array.from(byEngine.values()).map((list) => diversifyBySite(list, (l) => l.url));
  const out: ImportedLink[] = [];
  while (out.length < max && queues.some((q) => q.length > 0)) {
    for (const q of queues) {
      const next = q.shift();
      if (next && out.length < max) out.push(next);
    }
  }
  return out;
}
