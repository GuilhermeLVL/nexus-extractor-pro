/** CSV seguro (openspec/changes/capture-frames-and-extension-ux, requisito "Exportacao CSV segura"). */
import { csvCell, toCsv } from '../src/utils/csvExport';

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

console.log('\n[csv-export]');
check('formula com = neutralizada', csvCell('=HYPERLINK("http://x")') === `"'=HYPERLINK(""http://x"")"`, csvCell('=HYPERLINK("http://x")'));
check('formula com + neutralizada', csvCell('+1+1') === `"'+1+1"`);
check('formula com - neutralizada', csvCell('-2+3') === `"'-2+3"`);
check('formula com @ neutralizada', csvCell('@SUM(A1)') === `"'@SUM(A1)"`);
check('tab inicial neutralizado', csvCell('\tcmd') === `"'\tcmd"`);
check('texto comum inalterado', csvCell('Foto do Brasil') === '"Foto do Brasil"');
check('aspas duplicadas (RFC 4180)', csvCell('diz "oi"') === '"diz ""oi"""');
check('null e undefined viram vazio', csvCell(null) === '""' && csvCell(undefined) === '""');
check('numero preservado', csvCell(1920) === '"1920"');
const csv = toCsv(['A', 'B'], [[1, 'x,y'], ['=1', null]]);
check('linhas com CRLF e virgula dentro de aspas', csv === '"A","B"\r\n"1","x,y"\r\n"\'=1",""\r\n', JSON.stringify(csv));
check('URL com = no meio nao e alterada', csvCell('https://a.com/?name=orig') === '"https://a.com/?name=orig"');

console.log('\n[csv-export] colunas de autor e links');
// A coluna Autor pode receber um handle: "@fulano" abriria como formula no Excel/Sheets.
check('handle do autor com @ e neutralizado', csvCell('@fulano') === `"'@fulano"`, csvCell('@fulano'));
// A coluna Links junta varios links: rotulo com aspas e virgula nao pode quebrar a linha.
const linksCell = ['Assista "aqui", agora: https://youtube.com/watch?v=a', 'Perfil: https://x.com/fulano'].join(' | ');
const linhaLinks = toCsv(['Autor', 'Links'], [['@fulano', linksCell]]);
check(
  'celula de links com aspas, virgula e | fica numa unica celula',
  linhaLinks === `"Autor","Links"\r\n"'@fulano","Assista ""aqui"", agora: https://youtube.com/watch?v=a | Perfil: https://x.com/fulano"\r\n`,
  JSON.stringify(linhaLinks)
);
check('nome sem @ nao ganha apostrofo', csvCell('Fulano da Silva') === '"Fulano da Silva"');

console.log(`RESULTADO: ${passed} passaram, ${failed} falharam`);
if (failed > 0) process.exitCode = 1;
