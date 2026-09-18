/**
 * Fixture deterministica dos filtros e da busca do dock (spec product-scope-and-acceptance:
 * filtros deterministicos com 100% dos itens esperados). Casos vem dos defeitos B2, B3 e B4
 * do relatorio 16.
 */
import { matchesMediaQuery, matchesTypeFilter, mediaKind, fileExtension } from '../src/utils/mediaSearch';

type Item = Parameters<typeof matchesMediaQuery>[0] & { id: number };

const FIXTURE: Item[] = [
  { id: 1, type: 'img', src: 'https://i.redd.it/abc123.jpeg', title: 'Brasil – Wikipédia, a enciclopédia livre', titleFromPage: true, alt: '' },
  { id: 2, type: 'img', src: 'https://images.unsplash.com/photo-1?w=800', mimeType: 'image/jpeg', title: '', alt: 'montanha ao entardecer', width: 1920, height: 1080 },
  { id: 3, type: 'gif', src: 'https://media.example.com/loop.gif', title: 'animacao', alt: '' },
  { id: 4, type: 'img', src: 'https://cdn.example.com/logo.svg', title: '', alt: 'logotipo' },
  { id: 5, type: 'img', src: 'data:image/svg+xml;base64,PHN2Zz4=', title: '', alt: '' },
  { id: 6, type: 'video', src: 'https://cdn.example.com/clip.mp4', title: 'clipe', alt: '' },
  { id: 7, type: 'img', src: 'https://cdn.example.com/mapa.png?v=2', title: 'Mapa do Brasil', alt: 'Brasil mapa', width: 800, height: 600 },
];

const tierOf = (m: Item) => (m.width && m.height && m.width >= 1920 ? 'fhd' : m.width ? 'standard' : '');

let passed = 0;
let failed = 0;
function expectIds(name: string, actual: number[], expected: number[]) {
  const ok = actual.length === expected.length && actual.every((id, i) => id === expected[i]);
  if (ok) {
    passed++;
    console.log(`  [PASS] ${name}`);
  } else {
    failed++;
    console.log(`  [FAIL] ${name}: esperado [${expected}], obtido [${actual}]`);
  }
}

const byFilter = (f: string) => FIXTURE.filter((m) => matchesTypeFilter(m, f)).map((m) => m.id);
const byQuery = (q: string) => FIXTURE.filter((m) => matchesMediaQuery(m, q, { tier: tierOf(m) })).map((m) => m.id);

console.log('\n[media-search] Filtros deterministicos (B4)');
expectIds('filtro SVG traz os 2 SVGs e nenhum GIF', byFilter('svg'), [4, 5]);
expectIds('filtro GIF traz so o GIF', byFilter('gif'), [3]);
expectIds('filtro Imagens exclui SVG, GIF e video', byFilter('img'), [1, 2, 7]);
expectIds('filtro Videos', byFilter('video'), [6]);
expectIds('filtro Todas', byFilter('all'), [1, 2, 3, 4, 5, 6, 7]);

console.log('\n[media-search] Formato (B3)');
expectIds('"jpg" casa .jpeg e MIME image/jpeg sem extensao', byQuery('jpg'), [1, 2]);
expectIds('".png" casa extensao com query string', byQuery('.png'), [7]);
expectIds('"image/png" casa MIME derivado da extensao', byQuery('image/png'), [7]);
expectIds('"imagem" casa o tipo imagem', byQuery('imagem'), [1, 2, 7]);
expectIds('"1080p" casa a faixa Full HD', byQuery('1080p'), [2]);
expectIds('"1920x1080" casa dimensoes exatas', byQuery('1920 x 1080'), [2]);
expectIds('"svg" casa SVG por extensao e data URI', byQuery('svg'), [4, 5]);

console.log('\n[media-search] Texto (B2)');
expectIds('"brasil" nao casa imagem sem alt que herdou o titulo da pagina', byQuery('brasil'), [7]);
expectIds('"montanha" casa o alt', byQuery('montanha'), [2]);

// Fixture propria: a de cima enumera ids exatos nos filtros, entao acrescentar itens la quebraria
// as assercoes existentes.
const CONTEXTO: Item[] = [
  {
    id: 10,
    type: 'img',
    src: 'https://cdn.exemplo.com/a.jpg',
    title: '',
    alt: '',
    contextualData: {
      author: { name: 'Fulano da Silva', handle: '@fulano', profileUrl: 'https://x.com/fulano' },
      caption: 'protesto na avenida central',
      links: [{ url: 'https://www.youtube.com/watch?v=abc', label: 'Assista aqui', kind: 'self' }],
      commentsSample: [{ id: 'c0', author: 'Beltrana', text: 'que foto incrivel' }],
    },
  },
  {
    id: 11,
    type: 'img',
    src: 'https://cdn.exemplo.com/b.jpg',
    title: 'reportagem sobre fulano',
    alt: '',
    contextualData: { author: { name: 'Sicrano', handle: '@sicrano' }, surroundingText: 'texto longo do cartao com protesto e muitas outras palavras' },
  },
  { id: 12, type: 'img', src: 'https://cdn.exemplo.com/c.jpg', title: '', alt: '' },
];
const byContexto = (q: string) => CONTEXTO.filter((m) => matchesMediaQuery(m, q, {})).map((m) => m.id);

console.log('\n[media-search] Contexto da publicacao');
expectIds('nome do autor e pesquisavel', byContexto('fulano da silva'), [10]);
expectIds('legenda da publicacao e pesquisavel', byContexto('avenida'), [10]);
expectIds('texto de comentario e pesquisavel', byContexto('incrivel'), [10]);
expectIds('rotulo do link e pesquisavel', byContexto('assista'), [10]);
expectIds('dominio do link e pesquisavel', byContexto('youtube.com'), [10]);
expectIds('"@fulano" casa so o autor, nao o titulo que contem "fulano"', byContexto('@fulano'), [10]);
expectIds('"@sicrano" casa pelo handle', byContexto('@sicrano'), [11]);
expectIds('"@" de autor inexistente nao casa nada', byContexto('@ninguem'), []);
expectIds('texto ao redor NAO entra no indice (evita casar tudo)', byContexto('muitas outras palavras'), []);

console.log('\n[media-search] Utilitarios');
expectIds('mediaKind de data URI SVG', [mediaKind(FIXTURE[4]) === 'svg' ? 5 : 0], [5]);
expectIds('fileExtension normaliza jpeg -> jpg', [fileExtension(FIXTURE[0]) === 'jpg' ? 1 : 0], [1]);

const total = passed + failed;
console.log(`Precisao dos filtros/busca na fixture: ${passed}/${total}`);
console.log(`RESULTADO: ${passed} passaram, ${failed} falharam`);
if (failed > 0) process.exit(1);
