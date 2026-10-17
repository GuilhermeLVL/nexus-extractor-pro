/**
 * Arvore de comentarios (RF-SRC-03, src/utils/commentTree.ts) com o formato real da API JSON
 * do Reddit (`t1` com `replies.data.children`, `kind: "more"` para respostas nao carregadas).
 */
import { flattenRedditComments, buildCommentTree, commentsToMarkdown, commentsToJson } from '../src/utils/commentTree';

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean, detail = '') {
  if (cond) { passed++; console.log(`  [PASS] ${name}`); } else { failed++; console.log(`  [FAIL] ${name} ${detail}`); }
}

const t1 = (id: string, author: string, body: string, score: number, replies: any[] = []) => ({
  kind: 't1',
  data: { id, author, body, score, created_utc: 1700000000, replies: replies.length ? { data: { children: replies } } : '' },
});

const listing = [
  t1('a', 'ana', 'Primeiro nivel', 10, [
    t1('b', 'bia', 'Resposta da Bia', 4, [t1('c', 'caio', 'Resposta\nda resposta', 1)]),
    { kind: 'more', data: { count: 12 } },
  ]),
  t1('d', '[deleted]', '[removed]', 0, [t1('e', 'edu', 'Filho de removido', 2)]),
  t1('f', 'fe', 'Outro topo', 7),
];

console.log('\n[comment-tree] flattenRedditComments');
const flat = flattenRedditComments(listing, { subreddit: 'pics' });
check('pre-ordem com respostas aninhadas', flat.map((c) => c.id).join(',') === 'reddit-a,reddit-b,reddit-c,reddit-e,reddit-f', flat.map((c) => c.id).join(','));
check('parentId e depth', flat[1].parentId === 'reddit-a' && flat[2].parentId === 'reddit-b' && flat[2].depth === 2);
check('removido nao entra, mas a resposta sobe para a raiz', flat.find((c) => c.id === 'reddit-e')?.parentId === undefined);
check('timestamp UTC ISO e votos', flat[0].timestamp === '2023-11-14T22:13:20.000Z' && flat[0].upvotes === 10);
check('plataforma com subreddit', flat[0].platform === 'Reddit (r/pics)');
check('limite de total respeitado', flattenRedditComments(listing, { maxTotal: 2 }).length === 2);
check('limite de profundidade respeitado', flattenRedditComments(listing, { maxDepth: 1 }).every((c) => (c.depth ?? 0) <= 1));

console.log('\n[comment-tree] export');
const tree = buildCommentTree(flat);
check('arvore com 3 raizes e neto aninhado', tree.length === 3 && tree[0].replies[0].replies[0].id === 'reddit-c');
const src = { url: 'https://reddit.com/r/pics/comments/x/y', title: 'Post', domain: 'reddit.com', comments: flat };
const md = commentsToMarkdown(src, new Date(0));
check('markdown indenta respostas', md.includes('- **ana** (2023-11-14T22:13:20.000Z · 10 votos): Primeiro nivel') && md.includes('    - **caio**'));
check('markdown sem quebra de linha dentro do item', md.includes('Resposta da resposta'));
const json = JSON.parse(commentsToJson(src, new Date(0)));
check('json com arvore e contagem', json.commentCount === 5 && json.comments[0].replies[0].author === 'bia' && json.source.url === src.url);

console.log(`RESULTADO: ${passed} passaram, ${failed} falharam`);
if (failed > 0) process.exit(1);
