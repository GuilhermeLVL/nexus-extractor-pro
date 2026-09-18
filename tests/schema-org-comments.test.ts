/**
 * Extração de comentários via Schema.org JSON-LD (relatório 02 §7, item disruptivo 3).
 */
import { extractSchemaOrgComments } from '../src/utils/schemaOrgComments';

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

function html(jsonLd: unknown): string {
  return `<html><head><script type="application/ld+json">${JSON.stringify(jsonLd)}</script></head><body></body></html>`;
}

function run() {
  console.log('\n[schema-org-comments] DiscussionForumPosting com comment[]');
  const doc1 = {
    '@context': 'https://schema.org',
    '@type': 'DiscussionForumPosting',
    comment: [
      { '@type': 'Comment', author: { '@type': 'Person', name: 'Fulano' }, text: 'Ótimo artigo, obrigado por compartilhar.', dateCreated: '2026-01-01T10:00:00Z', upvoteCount: 5 },
      { '@type': 'Comment', author: 'Sicrano', text: 'Discordo, acho que faltou contexto histórico.' },
    ],
  };
  const comments1 = extractSchemaOrgComments(html(doc1));
  check('encontra os 2 comentarios', comments1.length === 2, JSON.stringify(comments1));
  check('autor de objeto Person extraido', comments1[0]?.author === 'Fulano');
  check('autor como string simples extraido', comments1[1]?.author === 'Sicrano');
  check('texto do primeiro comentario correto', comments1[0]?.text === 'Ótimo artigo, obrigado por compartilhar.');
  check('upvoteCount extraido', comments1[0]?.upvotes === 5);
  check('timestamp extraido', comments1[0]?.timestamp === '2026-01-01T10:00:00Z');
  check('comentario sem upvoteCount fica undefined (nao inventa 0)', comments1[1]?.upvotes === undefined);

  console.log('\n[schema-org-comments] Article.comments (nome alternativo da propriedade)');
  const doc2 = {
    '@type': 'Article',
    comments: { '@type': 'Comment', author: 'Autor Unico', text: 'Comentario unico, nao em lista.' },
  };
  const comments2 = extractSchemaOrgComments(html(doc2));
  check('aceita "comments" (singular/objeto) alem de "comment" (array)', comments2.length === 1, JSON.stringify(comments2));

  console.log('\n[schema-org-comments] @graph aninhado');
  const doc3 = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebPage', name: 'pagina sem comentarios' },
      { '@type': 'DiscussionForumPosting', comment: [{ '@type': 'Comment', author: 'X', text: 'Comentario dentro de @graph' }] },
    ],
  };
  const comments3 = extractSchemaOrgComments(html(doc3));
  check('encontra comentario dentro de @graph', comments3.length === 1 && comments3[0].text === 'Comentario dentro de @graph', JSON.stringify(comments3));

  console.log('\n[schema-org-comments] Casos negativos e de robustez');
  check('sem JSON-LD: lista vazia, nao lanca', extractSchemaOrgComments('<html><body>sem nada</body></html>').length === 0);
  check('JSON-LD invalido: lista vazia, nao lanca', extractSchemaOrgComments('<script type="application/ld+json">{ invalido </script>').length === 0);
  check(
    'sem "comment"/"comments": lista vazia',
    extractSchemaOrgComments(html({ '@type': 'Article', headline: 'sem comentarios aqui' })).length === 0
  );
  check(
    'Comment sem "text": ignorado, nao vira comentario vazio',
    extractSchemaOrgComments(html({ '@type': 'Article', comment: [{ '@type': 'Comment', author: 'Y' }] })).length === 0
  );

  const manyComments = { '@type': 'Article', comment: Array.from({ length: 20 }, (_, i) => ({ '@type': 'Comment', author: `A${i}`, text: `Comentario ${i}` })) };
  const limited = extractSchemaOrgComments(html(manyComments), 10);
  check('respeita o limite passado', limited.length === 10, `len=${limited.length}`);

  console.log(`\nRESULTADO: ${passed} passaram, ${failed} falharam`);
  if (failed > 0) process.exit(1);
}

run();
