/**
 * Recursos falsos fora da interface (openspec/changes/ux-phase1-honest-main-path).
 * Varre o codigo dos componentes e da extensao atras de textos e controles removidos.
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

const walk = (dir: string, exts: string[]): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) return d.name === 'node_modules' || d.name === 'assets' ? [] : walk(p, exts);
    return exts.some((e) => d.name.endsWith(e)) ? [p] : [];
  });

const files = [...walk(path.resolve('src/components'), ['.tsx', '.ts']), path.resolve('extension/content.js'), path.resolve('extension/popup.html'), path.resolve('extension/popup.js')];
const sources = files.map((f) => ({ file: path.relative(process.cwd(), f), text: fs.readFileSync(f, 'utf8') }));
const findAll = (needle: RegExp) => sources.filter((s) => needle.test(s.text)).map((s) => s.file);

console.log('\n[ux-honesty] textos e controles proibidos');
const FORBIDDEN: Array<[string, RegExp]> = [
  ['biometria facial', /Biometria Facial|biometria facial/],
  ['I-XRAY Engine', /I-XRAY/],
  ['Extrair Áudio (so renomeava o video)', /Extrair [ÁA]udio/],
  ['Transcrever (não implementado)', /Transcrever \(não implementado\)/],
  ['economia WebP fixa', /~60% a 75%/],
  ['selo NBR validado', /NBR 6023:2018 Validado/],
  ['Q-ID fixo Q2054', /'Q2054'/],
  ['webhook falso', /Sincronização com API \(Webhook\)/],
  ['velocidade de scroll sem efeito', /Velocidade de Scroll/],
  ['limite de mídias sem efeito', /Limite de Mídias \(RAM\)/],
  ['Deep Miner Inteligente sem efeito', /Deep Miner Inteligente/],
];
for (const [label, re] of FORBIDDEN) {
  const hits = findAll(re);
  check(`sem "${label}"`, hits.length === 0, JSON.stringify(hits));
}

console.log('\n[ux-honesty] feedback verdadeiro');
const dock = fs.readFileSync(path.resolve('src/components/NexusExtractorDock.tsx'), 'utf8');
check('dock sem alert() nativo', !/\balert\(/.test(dock));
check('ZIP nao grava .txt substituto', !/\.file\([^)]*\.txt/.test(dock) && !/link_\$\{item\.id\}\.txt/.test(dock));
check('ZIP com progresso e resumo de falhas', /setZipProgress/.test(dock) && /falharam/.test(dock));
const inspector = fs.readFileSync(path.resolve('src/components/UnifiedInspectorSheet.tsx'), 'utf8');
check('Inspector nao baixa o original escondido quando a conversao falha', !/catch \{\s*onDownload\(item\);/.test(inspector));
const popupJs = fs.readFileSync(path.resolve('extension/popup.js'), 'utf8');
check('popup tenta injetar em aba antiga', /ENSURE_CONTENT_SCRIPT/.test(popupJs));
check('popup nao diz "Pronto para extrair" sem resposta da aba', !/Pronto para extrair/.test(popupJs));
const content = fs.readFileSync(path.resolve('extension/content.js'), 'utf8');
check('content.js nao forca position no elemento do site', !/anchor\.style\.setProperty\('position'/.test(content));

console.log(`RESULTADO: ${passed} passaram, ${failed} falharam`);
if (failed > 0) process.exitCode = 1;
