/**
 * Linguagem e icones da interface (openspec/changes/ux-phase2-language-icons, docs/GLOSSARIO-UX.md).
 * Varre textos visiveis (JSX, atributos aria-label/title/placeholder e strings de interface injetada)
 * atras de jargao proibido, palavras do glossario sem acento e caixa alta em titulos.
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

const EXTENSION_UI = [
  'src/extension/ExtensionDockApp.tsx',
  'src/components/NexusExtractorDock.tsx',
  'src/components/CommandPaletteModal.tsx',
  'src/components/dossier/DossierSidePanel.tsx',
  'src/components/dossier/WebSearchActions.tsx',
  'src/components/dossier/v2/DossierV2View.tsx',
  'src/components/NexusUnifiedDossierModal.tsx',
  'src/components/UnifiedInspectorSheet.tsx',
  'src/components/LightboxModal.tsx',
  'src/components/UniversalVideoController.tsx',
  'src/components/DevToolsPanel.tsx',
  'src/components/ArtStudioModal.tsx',
  'src/components/ArtConverterModal.tsx',
  'src/components/AssetTreatmentsModal.tsx',
  'src/components/KnowledgeQuotesModal.tsx',
  'src/components/editor/UnifiedEditorModal.tsx',
  'extension/popup.html',
  'extension/welcome.html',
  'src/components/Hero.tsx',
  'src/components/Navbar.tsx',
  'src/components/Footer.tsx',
  'src/components/FeatureCardsCompact.tsx',
  'src/components/HowItWorksSection.tsx',
  'src/components/FAQSection.tsx',
  'src/components/FinalCTASection.tsx',
  'src/components/ExtensionDownloadCenter.tsx',
  'src/components/BookmarkletSection.tsx',
  'src/components/OnboardingModal.tsx',
];

/** Texto que o usuario ve: conteudo JSX entre tags, atributos visiveis e strings entre aspas; sem comentarios. */
function visibleText(source: string): string {
  const noComments = source
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:"'`])\/\/.*$/gm, '$1')
    .replace(/<!--[\s\S]*?-->/g, ' ');
  const parts: string[] = [];
  for (const m of noComments.matchAll(/>([^<>{}]+)</g)) parts.push(m[1]);
  for (const m of noComments.matchAll(/(?:aria-label|title|placeholder|label)=["'{`]([^"'`}]+)["'`}]/g)) parts.push(m[1]);
  for (const m of noComments.matchAll(/(['"`])((?:(?!\1).){3,200})\1/g)) {
    const s = m[2];
    // strings com espaco ou acento parecem texto de interface; ignora classes CSS, caminhos e chaves
    if (/\s/.test(s) && !/^[a-z0-9:_\-\/\[\]\.#%()!&\s]+$/.test(s)) parts.push(s);
  }
  return parts.join('\n');
}

const texts = EXTENSION_UI.filter((f) => fs.existsSync(f)).map((f) => ({ file: f, text: visibleText(fs.readFileSync(f, 'utf8')) }));

console.log('\n[ux-language] jargao e nomes do "Nao usar" do glossario');
const FORBIDDEN: Array<[string, RegExp]> = [
  ['Sniper', /\bSniper\b/],
  ['Deep Miner / Auto-Miner', /Deep Miner|Auto-Miner|Minerador/],
  ['OSINT', /\bOSINT\b/],
  ['pHash', /\bpHash\b/],
  ['Inspector Unificado / Inspetor Unificado', /Insp(e|ec)tor Unificado/],
  ['Dossie de Investigacao', /Dossie de Investigacao/],
  ['Capturar Pagina / Selecao', /Capturar (Pagina|Selecao)/],
  ['Proveniencia sem acento', /Proveniencia/],
  ['Tratativas', /Tratativas/],
  ['Magic Cutout', /Magic Cutout/],
  ['Dev Inspector', /Dev Inspector/],
  ['Metabusca', /Metabusca/],
  ['Pericial / Perícia / Forense', /Pericial|Per[ií]cia|Forense/],
  ['Custódia / Laudo', /Cust[oó]dia|\bLaudo\b/],
  ['SOTA', /\bSOTA\b/],
  ['Dock / Dock Flutuante / Workbench', /\bDock Flutuante\b|\bWorkbench\b/],
  ['Lightbox / Cinema como rotulo', /\bLightbox\b|>\s*Cinema\s*</],
  ['Feed como rotulo', /Visualização em Feed|\bFeed Dinâmico\b/],
  ['PiP como rotulo', /\bPiP\b/],
  ['Content Script Bridge', /Content Script Bridge/],
  ['Nexus Intelligence Suite', /Intelligence Suite/],
];
for (const [label, re] of FORBIDDEN) {
  const hits = texts.filter((t) => re.test(t.text)).map((t) => t.file);
  check(`sem "${label}"`, hits.length === 0, JSON.stringify(hits));
}

console.log('\n[ux-language] acentos em palavras do glossario');
const UNACCENTED = /\b(Dossie|Midias|Pagina|Selecao|Analise|Sintese|Extracao|Evidencias|Afirmacoes|Politica|Diagnostico|Tecnico|Configuracoes|Nao|Voce)\b/;
for (const t of texts) {
  const m = t.text.match(UNACCENTED);
  check(`acentos em ${t.file}`, !m, m ? `encontrado "${m[0]}"` : '');
}

console.log('\n[ux-language] caixa alta e valores internos');
for (const t of texts) {
  const src = fs.readFileSync(t.file, 'utf8');
  const headingUpper = (src.match(/<h[1-6][^>]*className="[^"]*\buppercase\b/g) || []).length;
  check(`sem uppercase em titulos de ${t.file}`, headingUpper === 0, String(headingUpper));
}
const v2 = fs.readFileSync('src/components/dossier/v2/DossierV2View.tsx', 'utf8');
check('limitacoes do dossie usam rotulo legivel, nao o nome do campo', !/\{lim\.field\}:/.test(v2));
const panel = fs.readFileSync('src/components/dossier/DossierSidePanel.tsx', 'utf8');
check('nivel de resumo nao aparece cru ("key-points")', !/Nivel "?\$\{?selectedSummaryLevel/.test(panel) && !/Nivel: \{/.test(panel));

console.log(`RESULTADO: ${passed} passaram, ${failed} falharam`);
if (failed > 0) process.exitCode = 1;
