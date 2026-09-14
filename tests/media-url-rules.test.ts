/**
 * Regras de upgrade de URL de imagem (extension/mediaUrlRules.js), executadas a partir do
 * mesmo arquivo carregado pela extensao. Casos reais do Reddit vem de
 * audit/evidence/analysis-coverage/reddit-url-probe-2026-09-14.md.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const code = fs.readFileSync(path.resolve('extension/mediaUrlRules.js'), 'utf8');
const sandbox: any = { URL };
sandbox.self = sandbox;
vm.runInNewContext(code, sandbox);
const { upgradeImageUrl } = sandbox.NexusMediaUrlRules as {
  upgradeImageUrl: (url: string) => { src: string; original: string };
};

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

console.log('\n[media-url-rules] Upgrade de URL com reserva da original');

const slug = 'https://preview.redd.it/exatamente-isso-v0-bg1h9nd7i4mh1.jpeg?width=640&crop=smart&auto=webp&s=abc123';
const r1 = upgradeImageUrl(slug);
check('Reddit com slug -v0-: usa so o ID em i.redd.it (200 no teste real)', r1.src === 'https://i.redd.it/bg1h9nd7i4mh1.jpeg', r1.src);
check('Reddit: URL assinada original preservada como reserva', r1.original === slug, r1.original);

const r2 = upgradeImageUrl('https://preview.redd.it/lcq1nnvmmclh1.jpeg?width=320&s=x');
check('Reddit sem slug: i.redd.it/<id>', r2.src === 'https://i.redd.it/lcq1nnvmmclh1.jpeg', r2.src);

const r3 = upgradeImageUrl('https://preview.redd.it/minha-esposa-acabou-de-receber-isso-no-local-de-trabalho-v0-mfbdmd2yhiph1.png?s=1');
check('Reddit PNG com slug longo', r3.src === 'https://i.redd.it/mfbdmd2yhiph1.png', r3.src);

const ext = 'https://external-preview.redd.it/abc.jpg?s=1';
const r4 = upgradeImageUrl(ext);
check('external-preview.redd.it nao e reescrito', r4.src === ext && r4.original === '', JSON.stringify(r4));

const noId = 'https://preview.redd.it/foo-bar.jpeg?s=1';
const r5 = upgradeImageUrl(noId);
check('Reddit sem -v0- e nome com hifen: nao inventa ID', r5.src === noId && r5.original === '', JSON.stringify(r5));

const tw = 'https://pbs.twimg.com/media/GabcDEF123?format=jpg&name=small';
const r6 = upgradeImageUrl(tw);
check('X: name=orig com a original como reserva', r6.src === 'https://pbs.twimg.com/media/GabcDEF123?format=jpg&name=orig' && r6.original === tw, JSON.stringify(r6));

const r7 = upgradeImageUrl('https://pbs.twimg.com/profile_images/1/a_normal.jpg');
check('X: avatar (fora de /media/) nao e reescrito', r7.original === '', JSON.stringify(r7));

const pin = 'https://i.pinimg.com/736x/aa/bb/cc/aabbcc.jpg';
const r8 = upgradeImageUrl(pin);
check('Pinterest: /originals/ com reserva', r8.src === 'https://i.pinimg.com/originals/aa/bb/cc/aabbcc.jpg' && r8.original === pin, JSON.stringify(r8));

const plain = 'https://upload.wikimedia.org/wikipedia/commons/a/a1/x.jpg';
const r9 = upgradeImageUrl(plain);
check('Host sem regra: URL inalterada e sem reserva', r9.src === plain && r9.original === '', JSON.stringify(r9));

const r10 = upgradeImageUrl('nao e url');
check('Entrada invalida nao lanca erro', r10.src === 'nao e url' && r10.original === '');

console.log(`RESULTADO: ${passed} passaram, ${failed} falharam`);
if (failed > 0) process.exit(1);
