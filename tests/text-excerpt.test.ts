/**
 * Trechos legiveis no dossie (src/utils/textExcerpt.ts). Caso real: pagina Parsoid da
 * pt.wikipedia com JSON em `data-mw` vazando wikitext na tela (2026-09-23).
 */
import { htmlToText, readableExcerpt, looksLikeMarkup } from '../src/utils/textExcerpt';

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean, detail = '') {
  if (cond) { passed++; console.log(`  [PASS] ${name}`); } else { failed++; console.log(`  [FAIL] ${name} ${detail}`); }
}

console.log('\n[text-excerpt]');
const parsoid = `<p>O gato doméstico é um mamífero carnívoro.</p><table data-mw='{"parts":[{"template":{"params":{"periodo":{"wt":"[[Holoceno]] − Presente<br />{{período fóssil|0.0095|0}}"},"image":{"wt":"{{multiple image"}}}}]}'><tr><td>x</td></tr></table><p>Hoje existem cerca de 250 raças reconhecidas.</p>`;
const text = htmlToText(parsoid);
check('atributo com ">" dentro do JSON nao vaza', !text.includes('"wt"') && !text.includes('{{') && !text.includes('[[Holoceno'), text);
check('texto real preservado', text.includes('mamífero carnívoro') && text.includes('250 raças'));
check('entidades decodificadas', htmlToText('<p>Caf&eacute; &amp; p&#227;o &lt;3</p>') === 'Caf&eacute; & pão <3');
check('script e style removidos', htmlToText('<script>var a="<p>x</p>"</script><style>p{}</style><p>ok</p>') === 'ok');

const excerpt = readableExcerpt('Frase boa sobre o gato siamês. [[Holoceno]] − Presente {{período fóssil|0.0095|0}}. Outra frase boa e completa.');
check('frases com wikitext sao descartadas', excerpt === 'Frase boa sobre o gato siamês. Outra frase boa e completa.', excerpt);
check('trecho so de marcacao vira vazio', readableExcerpt('{"wt":"{{multiple image"}}') === '');
check('limite de tamanho com reticencias', readableExcerpt('Palavra '.repeat(80), 50).length <= 50 && readableExcerpt('Palavra '.repeat(80), 50).endsWith('…'));
check('texto comum nao e marcacao', !looksLikeMarkup('O gato (Felis catus) vive 15 anos.') && looksLikeMarkup('{{infobox}}'));

console.log(`RESULTADO: ${passed} passaram, ${failed} falharam`);
if (failed > 0) process.exit(1);
