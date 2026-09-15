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

console.log(`RESULTADO: ${passed} passaram, ${failed} falharam`);
if (failed > 0) process.exitCode = 1;
