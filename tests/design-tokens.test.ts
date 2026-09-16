/**
 * Tokens de design e textos honestos (openspec/changes/ui-tokens-and-honesty).
 * - Nenhuma classe Tailwind com hex arbitrario (-[#...]) nos componentes.
 * - Tokens nx-* declarados em @theme.
 * - Landing identifica o simulador como demonstracao e o FAQ nao promete o que a pagina nao faz.
 */
import fs from 'node:fs';
import path from 'node:path';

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

const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? walk(p) : d.name.endsWith('.tsx') ? [p] : [];
  });

console.log('\n[design-tokens]');
const offenders = [...walk(path.resolve('src/components')), ...walk(path.resolve('src/extension'))]
  .map((f) => ({ file: path.relative(process.cwd(), f), count: (fs.readFileSync(f, 'utf8').match(/-\[#[0-9a-fA-F]{3,8}\]/g) || []).length }))
  .filter((o) => o.count > 0);
check('nenhuma classe com hex arbitrario nos componentes', offenders.length === 0, JSON.stringify(offenders));

const css = fs.readFileSync(path.resolve('src/index.css'), 'utf8');
for (const token of ['nx-bg', 'nx-surface', 'nx-border', 'nx-ink', 'nx-ink-muted', 'nx-danger', 'nx-warn', 'nx-ok']) {
  check(`token --color-${token} declarado em @theme`, css.includes(`--color-${token}:`));
}

const simulator = fs.readFileSync(path.resolve('src/components/LiveSimulator.tsx'), 'utf8');
check('simulador identificado como demonstracao com paginas ficticias', /páginas fictícias/.test(simulator));
const cards = fs.readFileSync(path.resolve('src/components/FeatureCardsCompact.tsx'), 'utf8');
check('card do laboratorio nao promete cenarios reais', !/cenários web reais/.test(cards));
const faq = fs.readFileSync(path.resolve('src/components/FAQSection.tsx'), 'utf8');
check('FAQ nao afirma leitura de historico de rede pela pagina', !/histórico de recursos de rede/.test(faq));
// A fase 5 do redesenho encurtou o FAQ para privacidade/limites/IA e moveu o atalho real do painel
// (Alt+X) para o Hero e para a pagina de boas-vindas (extension/welcome.html) - lugares mais visiveis
// que o item 7 do FAQ antigo, que ainda por cima citava um atalho errado (Alt+D).
const hero = fs.readFileSync(path.resolve('src/components/Hero.tsx'), 'utf8');
const welcome = fs.readFileSync(path.resolve('extension/welcome.html'), 'utf8');
check('atalho real do painel (Alt+X) citado no Hero ou nas boas-vindas', /Alt\+X/.test(hero) || /Alt\+X/.test(welcome));

console.log(`RESULTADO: ${passed} passaram, ${failed} falharam`);
if (failed > 0) process.exitCode = 1;
