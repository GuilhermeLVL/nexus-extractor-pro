/**
 * Paridade entre o adaptador compartilhado e a copia de reserva em extension/content.js.
 *
 * content.js tenta primeiro o modulo compartilhado (import dinamico do chunk do Vite) e, se falhar,
 * usa uma copia local dos mesmos adaptadores. Quando um campo novo entra so num dos dois lados,
 * o dossie perde o dado em silencio justamente no caminho de reserva. Este teste pega isso.
 */
import fs from 'fs';
import path from 'path';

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

const root = process.cwd();
const shared = fs.readFileSync(path.join(root, 'src/services/capture/socialAndMediaPlatformAdapters.ts'), 'utf8');
const content = fs.readFileSync(path.join(root, 'extension/content.js'), 'utf8');

/** Recorta o corpo de uma funcao do adaptador compartilhado pelo nome. */
function sharedBody(fnName: string): string {
  const start = shared.indexOf(`function ${fnName}(`);
  if (start < 0) return '';
  const next = shared.indexOf('\nfunction ', start + 10);
  return shared.slice(start, next < 0 ? undefined : next);
}

/** Recorta o ramo da copia local em content.js a partir do teste de host. */
function fallbackBranch(hostTest: string): string {
  const start = content.indexOf(hostTest);
  if (start < 0) return '';
  const next = content.indexOf('} else if (', start + hostTest.length);
  return content.slice(start, next < 0 ? start + 4000 : next);
}

console.log('\n[adapter-parity] link do perfil nos dois lados');
const PLATAFORMAS: Array<{ nome: string; fn: string; host: string }> = [
  { nome: 'X (Twitter)', fn: 'extractTwitterData', host: "matchesHost(hostname, 'twitter.com')" },
  { nome: 'YouTube', fn: 'extractYouTubeData', host: "matchesHost(hostname, 'youtube.com')" },
  { nome: 'Reddit', fn: 'extractRedditData', host: "matchesHost(hostname, 'reddit.com')" },
  { nome: 'Facebook', fn: 'extractFacebookData', host: "matchesHost(hostname, 'facebook.com')" },
  { nome: 'Instagram', fn: 'extractInstagramData', host: "matchesHost(hostname, 'instagram.com')" },
];

for (const p of PLATAFORMAS) {
  const lado = sharedBody(p.fn);
  const reserva = fallbackBranch(p.host);
  check(`${p.nome}: adaptador compartilhado encontrado`, lado.length > 0);
  check(`${p.nome}: ramo de reserva encontrado em content.js`, reserva.length > 0);
  check(`${p.nome}: compartilhado le authorProfileUrl`, /authorProfileUrl/.test(lado));
  check(`${p.nome}: reserva le authorProfileUrl`, /authorProfileUrl/.test(reserva));
}

console.log('\n[adapter-parity] o payload carrega o perfil');
check('caminho compartilhado copia authorProfileUrl', /authorProfileUrl = shared\.authorProfileUrl/.test(content));
check('caminho compartilhado preserva a autoria por midia', /authorProfileUrl: m\.authorProfileUrl/.test(content));
check('payload final expoe authorProfileUrl', /authorProfileUrl: authorProfileUrl \|\| undefined/.test(content));

console.log(`RESULTADO: ${passed} passaram, ${failed} falharam`);
if (failed > 0) process.exitCode = 1;
