/** Limite de links importados dividido entre buscadores (openspec/changes/assisted-import-quality). */
import { balanceImportedLinks, MAX_IMPORTED_LINKS } from '../src/services/dossier/importedLinks';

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

console.log('\n[imported-links]');
const tineye = Array.from({ length: 30 }, (_, i) => ({ url: `https://t${i}.exemplo.com/`, engine: 'tineye' }));
const yandex = Array.from({ length: 3 }, (_, i) => ({ url: `https://y${i}.exemplo.com/`, engine: 'yandex' }));

// Cenario do 2o teste real: 30 do TinEye primeiro, depois 3 do Yandex
const merged = balanceImportedLinks([...tineye, ...yandex]);
check(`limite de ${MAX_IMPORTED_LINKS}`, merged.length === 20, String(merged.length));
check('os 3 do Yandex entram mesmo depois de 30 do TinEye', merged.filter((l) => l.engine === 'yandex').length === 3);
check('TinEye fica com o restante (17)', merged.filter((l) => l.engine === 'tineye').length === 17);

// Reaplicar sobre o resultado anterior (o painel chama a cada importacao) nao perde nem duplica
const again = balanceImportedLinks([...merged, ...yandex]);
check('reimportar os mesmos links nao duplica', again.length === 20 && new Set(again.map((l) => l.url)).size === 20);

check('um buscador so, abaixo do limite: tudo entra', balanceImportedLinks(yandex).length === 3);
check('duplicata entre buscadores conta uma vez', balanceImportedLinks([{ url: 'https://a.com/', engine: 'tineye' }, { url: 'https://a.com/', engine: 'yandex' }]).length === 1);
check('entrada invalida ignorada', balanceImportedLinks([null as any, { url: 3 as any, engine: 'x' }]).length === 0);
check('limite customizado', balanceImportedLinks([...tineye, ...yandex], 4).map((l) => l.engine).join(',') === 'tineye,yandex,tineye,yandex');

console.log(`RESULTADO: ${passed} passaram, ${failed} falharam`);
if (failed > 0) process.exitCode = 1;
