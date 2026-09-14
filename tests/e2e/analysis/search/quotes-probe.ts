/**
 * Sonda direta dos servicos de citacoes/conhecimento (sem UI, pois KnowledgeQuotesModal nao e renderizado).
 * Uso: npx tsx quotes-probe.ts <saida.json>
 */
import fs from 'fs';
import { searchQuotes, QuoteSearchError } from '../../../../src/services/quoteKnowledgeService';
import { getPhilosopherProfile } from '../../../../src/services/wikidataService';
import { queryWikipediaKnowledge } from '../../../../src/services/liveOsintHarvester';

const out: any = { runAt: new Date().toISOString(), quotes: [], wikidata: [], wikipedia: [] };

async function main(): Promise<void> {
  for (const q of ['Machado de Assis', 'Einstein imaginação', 'Clarice Lispector', 'liberdade', 'xyzzyqwerty']) {
    const t0 = Date.now();
    try {
      const r = await searchQuotes(q);
      out.quotes.push({
        query: q, ms: Date.now() - t0, count: r.length,
        results: r.slice(0, 6).map((x) => ({ id: x.id, author: x.author, text: x.text.slice(0, 120), url: x.wikiquoteUrl })),
      });
    } catch (e: any) {
      out.quotes.push({ query: q, ms: Date.now() - t0, error: e?.message, partial: e instanceof QuoteSearchError ? e.partialResults.length : undefined });
    }
  }
  for (const a of ['Machado de Assis', 'Albert Einstein', 'Clarice Lispector']) {
    try {
      const p = await getPhilosopherProfile(a);
      out.wikidata.push({ author: a, id: p?.id, name: p?.name, wikidataId: p?.wikidataId, description: p?.description });
    } catch (e: any) {
      out.wikidata.push({ author: a, error: e?.message });
    }
  }
  for (const k of ['Machado de Assis', 'Einstein imaginação', 'Brasil']) {
    for (const strict of [false, true]) {
      try {
        const w = await queryWikipediaKnowledge(k, fetch, { requireTitleMatch: strict });
        out.wikipedia.push({ query: k, requireTitleMatch: strict, entityName: w?.entityName ?? null, url: w?.url ?? null });
      } catch (e: any) {
        out.wikipedia.push({ query: k, requireTitleMatch: strict, error: e?.message });
      }
    }
  }
  fs.writeFileSync(process.argv[2], JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
}
main();
