/**
 * Visual e acessibilidade (openspec/changes/ux-phase4-visual-a11y).
 * a) componentes da extensao sem texto abaixo de 12 px (classes text-[Npx] e fontSize inline);
 * b) popup, styles.css e estilos do content.js sem font-size abaixo de 12 px;
 * c) interface injetada sem slate/ciano/azul decorativo, sem brilho colorido e sem degrade colorido;
 * d) sem Google Fonts nas paginas; e) index.html em pt-BR; f) tema claro por variaveis em src/index.css.
 * Comentarios de codigo sao ignorados.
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

const blank = (m: string) => m.replace(/[^\n]/g, ' ');
/** Remove comentarios (/* *\/, // e <!-- -->) preservando as quebras de linha para reportar a linha certa. */
function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, blank)
    .replace(/<!--[\s\S]*?-->/g, blank)
    .replace(/(^|[^:"'`\\])\/\/.*$/gm, (m, pre: string) => pre + blank(m.slice(pre.length)));
}

const read = (f: string) => stripComments(fs.readFileSync(f, 'utf8'));
const lineOf = (src: string, index: number) => src.slice(0, index).split('\n').length;
const report = (hits: string[]) => (hits.length ? `${hits.length} ocorrencia(s): ${hits.slice(0, 8).join(' | ')}${hits.length > 8 ? ' ...' : ''}` : '');

const walk = (dir: string, exts: string[]): string[] =>
  fs.existsSync(dir)
    ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
        const p = path.join(dir, d.name);
        if (d.isDirectory()) return d.name === 'node_modules' ? [] : walk(p, exts);
        return exts.some((e) => d.name.endsWith(e)) ? [p] : [];
      })
    : [];
const rel = (f: string) => path.relative(process.cwd(), f).split(path.sep).join('/');

// ---------------------------------------------------------------------------------------------
console.log('\n[ux-visual] a) componentes da extensao com texto de no minimo 12 px');
const EXTENSION_COMPONENTS = [
  'src/components/NexusExtractorDock.tsx',
  'src/components/CommandPaletteModal.tsx',
  'src/components/NexusUnifiedDossierModal.tsx',
  'src/components/UnifiedInspectorSheet.tsx',
  'src/components/LightboxModal.tsx',
  'src/components/UniversalVideoController.tsx',
  'src/components/DevToolsPanel.tsx',
  'src/components/ArtStudioModal.tsx',
  'src/components/ArtConverterModal.tsx',
  'src/components/AssetTreatmentsModal.tsx',
  'src/components/KnowledgeQuotesModal.tsx',
  'src/components/ThemeSetting.tsx',
  ...walk('src/components/editor', ['.tsx', '.ts']).map(rel),
  ...walk('src/components/dossier', ['.tsx', '.ts']).map(rel),
  ...walk('src/extension', ['.tsx', '.ts']).map(rel),
];

// Landing (openspec/changes/ux-phase5-landing-first-use): mesmo piso de 12 px, sem a classe
// inexistente border-neutral-850 e sem ancora interna (onScrollTo/href="#...") sem destino.
const LANDING_FILES = [
  'src/App.tsx',
  'src/components/Navbar.tsx',
  'src/components/Hero.tsx',
  'src/components/HowItWorksSection.tsx',
  'src/components/FeatureCardsCompact.tsx',
  'src/components/FAQSection.tsx',
  'src/components/FinalCTASection.tsx',
  'src/components/ExtensionDownloadCenter.tsx',
  'src/components/BookmarkletSection.tsx',
  'src/components/Footer.tsx',
  'src/components/ScrollNavigationDirector.tsx',
  'src/components/OnboardingModal.tsx',
  'src/components/LiveSimulator.tsx',
];

/** Tamanho em px de um valor com unidade px ou rem (rem = 16 px); null para unidades relativas. */
function toPx(value: string, unit: string | undefined): number | null {
  const n = Number(value);
  if (!unit || unit === 'px') return n;
  if (unit === 'rem') return n * 16;
  return null;
}

function smallTextInComponent(src: string): string[] {
  const hits: string[] = [];
  for (const m of src.matchAll(/text-\[(\d+(?:\.\d+)?)(px|rem)\]/g)) {
    const px = toPx(m[1], m[2]);
    if (px !== null && px < 12) hits.push(`L${lineOf(src, m.index!)} ${m[0]}`);
  }
  for (const m of src.matchAll(/fontSize\s*[:=]\s*['"`]?(\d+(?:\.\d+)?)(px|rem|em|%)?\b/g)) {
    const px = toPx(m[1], m[2]);
    if (px !== null && px < 12) hits.push(`L${lineOf(src, m.index!)} ${m[0]}`);
  }
  return hits;
}

for (const file of [...EXTENSION_COMPONENTS, ...LANDING_FILES]) {
  if (!fs.existsSync(file)) {
    console.log(`  [info] ${file} nao existe (ignorado)`);
    continue;
  }
  const hits = smallTextInComponent(read(file));
  check(`sem texto < 12 px em ${file}`, hits.length === 0, report(hits));
}

// ---------------------------------------------------------------------------------------------
console.log('\n[ux-visual] b) popup e interface injetada com font-size de no minimo 12 px');
function smallFontSizeInStyles(src: string): string[] {
  const hits: string[] = [];
  for (const m of src.matchAll(/font-size\s*:\s*(\d*\.?\d+)(px|rem|em|%|pt)?/gi)) {
    const px = m[2] === 'pt' ? Number(m[1]) * (4 / 3) : toPx(m[1], m[2]?.toLowerCase());
    if (px !== null && px < 12) hits.push(`L${lineOf(src, m.index!)} ${m[0]}`);
  }
  // Atalho "font: 600 11px ..." (em CSS e em cssText)
  for (const m of src.matchAll(/(?<![-\w])font\s*:\s*([^;'"`{}]*?)(\d*\.?\d+)px/gi)) {
    if (Number(m[2]) < 12) hits.push(`L${lineOf(src, m.index!)} ${m[0].trim()}`);
  }
  for (const m of src.matchAll(/fontSize\s*=\s*['"`](\d*\.?\d+)(px|rem)['"`]/g)) {
    const px = toPx(m[1], m[2]);
    if (px !== null && px < 12) hits.push(`L${lineOf(src, m.index!)} ${m[0]}`);
  }
  return hits;
}

const INJECTED = ['extension/content.js', 'extension/styles.css'];
for (const file of ['extension/popup.html', ...INJECTED]) {
  const hits = smallFontSizeInStyles(read(file));
  check(`sem font-size < 12 px em ${file}`, hits.length === 0, report(hits));
}

// ---------------------------------------------------------------------------------------------
console.log('\n[ux-visual] c) interface injetada na paleta neutra');
// Tailwind v3/v4 (hex) das familias slate, cyan e sky, mais o verde neon antigo
const BANNED_HEX = [
  // slate
  'f8fafc', 'f1f5f9', 'e2e8f0', 'cbd5e1', '94a3b8', '64748b', '475569', '334155', '1e293b', '0f172a', '020617',
  // cyan
  'ecfeff', 'cffafe', 'a5f3fc', '67e8f9', '22d3ee', '06b6d4', '0891b2', '0e7490', '155e75', '164e63', '083344',
  // sky
  'f0f9ff', 'e0f2fe', 'bae6fd', '7dd3fc', '38bdf8', '0ea5e9', '0284c7', '0369a1', '075985', '0c4a6e', '082f49',
  // neon
  '00ff88', '00ffff',
];
const hexToRgb = (hex: string): [number, number, number] => {
  const h = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex;
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
};
const BANNED_RGB = new Set(BANNED_HEX.map((h) => hexToRgb(h).join(',')));

const NAMED_NEUTRAL = new Set(['transparent', 'black', 'white', 'currentcolor', 'inherit', 'initial', 'none']);
const NAMED_COLORS = /\b(red|blue|cyan|aqua|lime|green|yellow|orange|purple|violet|magenta|fuchsia|pink|gold|teal|navy|indigo|skyblue|deepskyblue|turquoise|coral|crimson|orchid|salmon|tomato)\b/i;

/** Cores nao neutras de um valor CSS. rgb/rgba: canais iguais; hex: diferenca de ate 10 entre canais (escala zinc). */
function nonNeutralColors(value: string): string[] {
  const v = value.replace(/var\([^()]*\)/g, ' ');
  const out: string[] = [];
  for (const m of v.matchAll(/rgba?\(\s*(\d+)\s*,?\s*(\d+)\s*,?\s*(\d+)[^)]*\)/gi)) {
    if (!(m[1] === m[2] && m[2] === m[3])) out.push(m[0]);
  }
  for (const m of v.matchAll(/hsla?\([^)]*\)/gi)) {
    const sat = m[0].match(/^hsla?\(\s*[\d.]+(?:deg)?\s*[, ]\s*([\d.]+)%/i);
    if (!sat || Number(sat[1]) !== 0) out.push(m[0]);
  }
  for (const m of v.matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-f])/gi)) {
    const [r, g, b] = hexToRgb(m[1]);
    if (Math.max(r, g, b) - Math.min(r, g, b) > 10) out.push(m[0]);
  }
  const named = v.match(NAMED_COLORS);
  if (named && !NAMED_NEUTRAL.has(named[0].toLowerCase())) out.push(named[0]);
  return out;
}

/** Conteudo entre parenteses balanceados a partir de "(" em start. */
function balanced(src: string, start: number): string {
  let depth = 0;
  for (let i = start; i < src.length; i++) {
    if (src[i] === '(') depth++;
    else if (src[i] === ')' && --depth === 0) return src.slice(start + 1, i);
  }
  return src.slice(start + 1);
}

for (const file of INJECTED) {
  const src = read(file);

  const familyHits: string[] = [];
  for (const m of src.matchAll(/#([0-9a-f]{6})(?![0-9a-f])/gi)) {
    if (BANNED_HEX.includes(m[1].toLowerCase())) familyHits.push(`L${lineOf(src, m.index!)} ${m[0]}`);
  }
  for (const m of src.matchAll(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/gi)) {
    if (BANNED_RGB.has(`${Number(m[1])},${Number(m[2])},${Number(m[3])}`)) familyHits.push(`L${lineOf(src, m.index!)} ${m[0]})`);
  }
  for (const m of src.matchAll(/\b(slate|cyan|sky)-(50|[1-9]00|950)\b/g)) familyHits.push(`L${lineOf(src, m.index!)} ${m[0]}`);
  check(`sem slate/cyan/sky/#00ff88 em ${file}`, familyHits.length === 0, report(familyHits));

  const shadowHits: string[] = [];
  for (const m of src.matchAll(/(?:box-shadow|text-shadow)\s*:\s*([^;'"`{}]+)|(?:boxShadow|textShadow)\s*=\s*['"`]([^'"`]+)['"`]/gi)) {
    const bad = nonNeutralColors(m[1] ?? m[2] ?? '');
    if (bad.length) shadowHits.push(`L${lineOf(src, m.index!)} ${bad.join(', ')}`);
  }
  check(`sem sombra/brilho colorido em ${file}`, shadowHits.length === 0, report(shadowHits));

  const gradientHits: string[] = [];
  for (const m of src.matchAll(/(?:linear|radial|conic)-gradient\(/gi)) {
    const bad = nonNeutralColors(balanced(src, m.index! + m[0].length - 1));
    if (bad.length) gradientHits.push(`L${lineOf(src, m.index!)} ${bad.join(', ')}`);
  }
  check(`sem degrade colorido em ${file}`, gradientHits.length === 0, report(gradientHits));
}

const injectedCss = read('extension/styles.css');
check('styles.css nao declara variaveis em :root da pagina', !/(^|[\s,}]):root\b/.test(injectedCss));
check('styles.css declara a paleta --nx-inj-*', /--nx-inj-bg\s*:/.test(injectedCss) && /--nx-inj-text\s*:/.test(injectedCss));
check('recorte (shadow DOM) declara a paleta --nx-inj-* em :host', /:host\s*\{[^}]*--nx-inj-bg\s*:/.test(read('extension/content.js')));

// ---------------------------------------------------------------------------------------------
console.log('\n[ux-visual] d) sem Google Fonts');
for (const file of ['index.html', 'extension/dock.html', 'extension/popup.html']) {
  const src = read(file);
  check(`sem fonts.googleapis.com/fonts.gstatic.com em ${file}`, !/fonts\.(googleapis|gstatic)\.com/.test(src));
}

// ---------------------------------------------------------------------------------------------
console.log('\n[ux-visual] e) idioma da landing');
check('index.html com lang="pt-BR"', /<html[^>]*\blang=["']pt-BR["']/i.test(read('index.html')));

// ---------------------------------------------------------------------------------------------
console.log('\n[ux-visual] f) tema claro por variaveis');
const appCss = read('src/index.css');
const lightBlocks = [...appCss.matchAll(/\[data-nx-theme=["']light["']\][^{]*\{([^}]*)\}/g)].map((m) => m[1]).join('\n');
check('src/index.css tem bloco [data-nx-theme="light"]', lightBlocks.length > 0);
check('tema claro redefine --color-zinc-*', /--color-zinc-\d+\s*:/.test(lightBlocks));
check('tema claro redefine --color-white', /--color-white\s*:/.test(lightBlocks));

// ---------------------------------------------------------------------------------------------
console.log('\n[ux-visual] g) landing sem a classe inexistente border-neutral-850');
for (const file of LANDING_FILES) {
  if (!fs.existsSync(file)) continue;
  const src = read(file);
  const hits = [...src.matchAll(/border-neutral-850/g)].map((m) => `L${lineOf(src, m.index!)}`);
  check(`sem border-neutral-850 em ${file}`, hits.length === 0, report(hits));
}

// ---------------------------------------------------------------------------------------------
console.log('\n[ux-visual] h) ancoras internas da landing sem destino (onScrollTo / href="#...")');
{
  const ANCHOR_FILES = [...LANDING_FILES, 'src/components/LiveSimulator.tsx'];
  const definedIds = new Set<string>();
  const referencedTargets: { id: string; file: string; line: number }[] = [];
  for (const file of ANCHOR_FILES) {
    if (!fs.existsSync(file)) continue;
    const src = read(file);
    for (const m of src.matchAll(/\bid\s*=\s*['"{`]+\s*['"]?([a-z0-9-]+)['"]?/g)) definedIds.add(m[1]);
    for (const m of src.matchAll(/(?:onScrollTo|scrollTo|onNavigateToSection)\(\s*['"]([a-z0-9-]+)['"]/g)) {
      referencedTargets.push({ id: m[1], file, line: lineOf(src, m.index!) });
    }
    for (const m of src.matchAll(/targetSection:\s*['"]([a-z0-9-]+)['"]/g)) {
      referencedTargets.push({ id: m[1], file, line: lineOf(src, m.index!) });
    }
    for (const m of src.matchAll(/href=["']#([a-z0-9-]+)["']/g)) {
      referencedTargets.push({ id: m[1], file, line: lineOf(src, m.index!) });
    }
  }
  const dangling = referencedTargets.filter((t) => !definedIds.has(t.id));
  check(
    'toda ancora interna da landing aponta para um id existente',
    dangling.length === 0,
    report(dangling.map((d) => `L${d.line} ${d.file} -> #${d.id}`))
  );
}

console.log(`RESULTADO: ${passed} passaram, ${failed} falharam`);
if (failed > 0) process.exitCode = 1;
