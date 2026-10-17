/**
 * Selecao de resultados da busca semantica (src/services/ai/semanticSearch.ts), sem baixar modelo.
 * Os scores simulam a faixa real medida com Xenova/multilingual-e5-small em 2026-09-23
 * (relevantes 0,78–0,90, irrelevantes 0,70–0,86): um limiar absoluto nao separaria nada.
 */
import { selectRelevant, documentTextOf } from '../src/services/ai/semanticSearch';

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean, detail = '') {
  if (cond) {
    passed++;
    console.log(`  [PASS] ${name}`);
  } else {
    failed++;
    console.log(`  [FAIL] ${name} ${detail}`);
  }
}

console.log('\n[semantic-search] selectRelevant');
{
  const scores = [
    { id: 'gato', score: 0.891 },
    { id: 'cat-en', score: 0.874 },
    { id: 'carro', score: 0.801 },
    { id: 'logo', score: 0.79 },
    { id: 'praia', score: 0.812 },
    { id: 'grafico', score: 0.785 },
    { id: 'cachorro', score: 0.83 },
    { id: 'macarrao', score: 0.805 },
  ];
  const hits = selectRelevant(scores);
  const ids = hits.map((h) => h.id);
  check('os dois relevantes entram', ids.includes('gato') && ids.includes('cat-en'), JSON.stringify(ids));
  check('irrelevantes na faixa 0,78–0,81 ficam de fora', !ids.includes('logo') && !ids.includes('grafico') && !ids.includes('carro'), JSON.stringify(ids));
  check('ordenado do maior para o menor', hits.every((h, i) => i === 0 || hits[i - 1].score >= h.score));
  check('melhor resultado tem relevancia 1', hits[0].relevance === 1, String(hits[0]?.relevance));
  check('relevancia sempre entre 0 e 1', hits.every((h) => h.relevance >= 0 && h.relevance <= 1));
}
{
  check('lista vazia -> vazio', selectRelevant([]).length === 0);
  const few = selectRelevant([
    { id: 1, score: 0.85 },
    { id: 2, score: 0.84 },
    { id: 3, score: 0.7 },
  ]);
  check('com poucos itens mantem so os proximos do melhor', few.length === 2 && few[0].id === 1, JSON.stringify(few));
}

console.log('\n[semantic-search] documentTextOf');
check(
  'combina legenda da IA, tags, alt e titulo',
  documentTextOf({ id: 1, title: 'T', alt: 'A', aiAnalysis: { caption: 'C', tags: ['x', 'y'] } }) === 'C x y A T'
);
check('item sem texto -> vazio (nao e vetorizado)', documentTextOf({ id: 2 }) === '');

console.log(`RESULTADO: ${passed} passaram, ${failed} falharam`);
if (failed > 0) process.exit(1);
