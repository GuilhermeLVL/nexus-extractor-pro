/** Copias da mesma imagem e a mais antiga entre as capturadas (src/utils/repostClusters.ts). */
import { clusterByPHash, publishedTimestampOf, buildRepostGroups } from '../src/utils/repostClusters';
import type { MediaItem } from '../src/types';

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

// Hashes de 64 bits em hex: A e A1 diferem em 1 bit; B e totalmente diferente.
const A = 'ffffffff00000000';
const A1 = 'fffffffe00000000';
const A2 = 'fffffffc00000000'; // 1 bit de A1, 2 bits de A
const B = '0f0f0f0f0f0f0f0f';

function media(id: number, author: string | null, iso?: string, raw?: string): MediaItem {
  return {
    id,
    src: `https://cdn.exemplo.com/${id}.jpg`,
    type: 'img',
    sourceUrl: 'https://x.com/home',
    postUrl: `https://x.com/p/${id}`,
    contextualData: {
      author: author ? { name: author, profileUrl: `https://x.com/${author.toLowerCase()}` } : undefined,
      publishedAt: iso || raw ? { isoDate: iso || '', raw: raw || '' } : undefined,
    },
  };
}

console.log('\n[repost-clusters] clusterByPHash');
const clusters = clusterByPHash([
  { id: 1, pHash: A },
  { id: 2, pHash: B },
  { id: 3, pHash: A1 },
  { id: 4, pHash: A2 },
]);
check('um conjunto so com as parecidas', clusters.length === 1, JSON.stringify(clusters));
check('ligacao simples junta A, A1 e A2 na ordem de entrada', clusters[0]?.join() === '1,3,4', JSON.stringify(clusters));
check('imagem sem copia nao forma conjunto', !clusters.some((c) => c.includes(2)));
check('nada parecido -> nenhum conjunto', clusterByPHash([{ id: 1, pHash: A }, { id: 2, pHash: B }]).length === 0);

console.log('\n[repost-clusters] publishedTimestampOf');
check('ISO 8601 e comparavel', publishedTimestampOf(media(1, 'F', '2026-09-01T10:00:00Z')) === Date.parse('2026-09-01T10:00:00Z'));
check('texto "3 h" nao e comparavel', publishedTimestampOf(media(2, 'F', undefined, '3 h')) === null);
check('texto "1 set" no campo iso nao e comparavel', publishedTimestampOf(media(3, 'F', '1 set')) === null);
check('sem data -> nulo', publishedTimestampOf(media(4, 'F')) === null);

console.log('\n[repost-clusters] buildRepostGroups');
const itens = [
  media(10, 'Beltrana', '2026-09-03T12:00:00Z'),
  media(11, 'Fulano', '2026-09-01T08:00:00Z'),
  media(12, 'Sicrano', undefined, '5 h'),
  media(13, 'Outra', '2026-01-01T00:00:00Z'),
];
const hashes = [
  { id: 10, pHash: A },
  { id: 11, pHash: A1 },
  { id: 12, pHash: A2 },
  { id: 13, pHash: B },
];
const grupos = buildRepostGroups(itens, hashes);
const g = grupos.get(10);
check('as tres copias compartilham o grupo', grupos.get(11) === g && grupos.get(12) === g);
check('imagem unica nao recebe grupo', !grupos.has(13));
check('tamanho e autores distintos', g?.size === 3 && g?.distinctAuthors === 3, JSON.stringify(g));
check('so 2 copias tem data comparavel', g?.datedCount === 2);
check('mais antiga e a de Fulano (1/set)', g?.earliestId === 11, String(g?.earliestId));
check('copia marcada como mais antiga', g?.copies.find((c) => c.id === 11)?.isEarliest === true && g?.copies.filter((c) => c.isEarliest).length === 1);
check('copia sem data comparavel fica sem data', g?.copies.find((c) => c.id === 12)?.publishedAtIso === undefined);

const soUmaData = buildRepostGroups([media(20, 'A', '2026-09-01T00:00:00Z'), media(21, 'B', undefined, 'ontem')], [{ id: 20, pHash: A }, { id: 21, pHash: A1 }]);
check('com uma so data nao aponta a mais antiga', soUmaData.get(20)?.earliestId === null);

const empate = buildRepostGroups([media(30, 'A', '2026-09-01T00:00:00Z'), media(31, 'B', '2026-09-01T00:00:00Z')], [{ id: 30, pHash: A }, { id: 31, pHash: A1 }]);
check('empate na data mais antiga nao aponta ninguem', empate.get(30)?.earliestId === null);

const mesmoAutor = buildRepostGroups([media(40, 'Fulano'), media(41, 'Fulano')], [{ id: 40, pHash: A }, { id: 41, pHash: A1 }]);
check('mesma pessoa duas vezes conta 1 autor', mesmoAutor.get(40)?.distinctAuthors === 1);

console.log(`RESULTADO: ${passed} passaram, ${failed} falharam`);
if (failed > 0) process.exitCode = 1;
