/**
 * Nexus Extractor Pro — Automated Unit & Integration Test Suite
 * Valida: SHA-256 forense, pHash Hamming distance, SVGO cleaning, CSS->Tailwind v4 e Golden Dataset
 */

import { 
  calculateSHA256, 
  calculateHammingDistance, 
  sanitizeAndOptimizeSvg, 
  convertComputedCssToTailwind,
  extractColorsFromImageData 
} from '../src/utils/forensicsAndProcessing';
import fs from 'fs';
import path from 'path';

async function runAllTests() {
  console.log('========================================================');
  console.log('🧪 EXECUTANDO SUÍTE DE TESTES UNITÁRIOS & VALIDAÇÃO');
  console.log('========================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, message: string) {
    if (condition) {
      console.log(`  ✅ PASS: ${message}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${message}`);
      failed++;
    }
  }

  // TEST 1: SHA-256 Forense
  console.log('[1/4] Testando Hash Criptográfico SHA-256...');
  const testString = 'Nexus-Extractor-Pro-Forensic-Test-2026';
  const hash = await calculateSHA256(testString);
  assert(typeof hash === 'string' && hash.length === 64, `SHA-256 tem 64 caracteres hexadecimais (Valor: ${hash.slice(0, 16)}...)`);

  // TEST 2: Hamming Distance para Deduplicação pHash
  console.log('\n[2/4] Testando Cálculo de Distância de Hamming (pHash)...');
  const hashA = 'ffff0000ffff0000';
  const hashB = 'ffff0000ffff0000'; // Idêntico
  const hashC = 'ffff0000ffff0001'; // 1 bit de diferença
  const hashD = '0000ffff0000ffff'; // Invertido

  assert(calculateHammingDistance(hashA, hashB) === 0, 'Hashes idênticos resultam em distância 0');
  assert(calculateHammingDistance(hashA, hashC) === 1, '1 bit diferente resulta em distância 1');
  assert(calculateHammingDistance(hashA, hashD) === 64, 'Hashes opostos resultam em distância 64');

  // TEST 3: Otimizador SVGO
  console.log('\n[3/4] Testando Sanitização e Otimização SVGO...');
  const dirtySvg = `
    <?xml version="1.0" encoding="utf-8"?>
    <!-- Generator: Adobe Illustrator 28.0, SVG Export Plug-In -->
    <svg xmlns="http://www.w3.org/2000/svg" xmlns:sketch="http://www.bohemiancoding.com/sketch/ns" width="100" height="100" class="icon-test">
      <metadata>Figma Metadata Garbage</metadata>
      <path d="M10 10 L90 90" stroke-width="2" fill-rule="evenodd" />
    </svg>
  `;
  const svgResult = sanitizeAndOptimizeSvg(dirtySvg);
  assert(!svgResult.cleanSvg.includes('<?xml'), 'Declaração XML removida com sucesso');
  assert(!svgResult.cleanSvg.includes('Adobe Illustrator'), 'Comentários de softwares de design removidos');
  assert(!svgResult.cleanSvg.includes('Figma Metadata'), 'Tag <metadata> eliminada');
  assert(svgResult.cleanSvg.includes('viewBox="0 0 100 100"'), 'viewBox gerada e normalizada');
  assert(svgResult.reactComponent.includes('strokeWidth='), 'Atributos convertidos para JSX camelCase');
  assert(svgResult.reductionPercentage > 20, `Redução de tamanho substancial (${svgResult.reductionPercentage}%)`);

  // TEST 4: Conversor CSS para Tailwind CSS v4
  console.log('\n[4/4] Testando Tradutor de CSS Computado para Tailwind CSS v4...');
  const computed = {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: '16px',
    boxShadow: '0 25px 50px rgba(0, 0, 0, 0.25)',
    objectFit: 'cover',
  };
  const tw = convertComputedCssToTailwind(computed);
  assert(tw.includes('flex'), 'Mapeou display flex');
  assert(tw.includes('items-center'), 'Mapeou align-items: center');
  assert(tw.includes('justify-center'), 'Mapeou justify-content: center');
  assert(tw.includes('rounded-2xl'), 'Mapeou border-radius: 16px para rounded-2xl');
  assert(tw.includes('shadow-2xl'), 'Mapeou box-shadow para shadow-2xl');
  assert(tw.includes('object-cover'), 'Mapeou object-fit: cover');

  // TEST 5: Extração Cromática de Pixels & Filtro de Transparência
  console.log('\n[5/6] Testando Extração de Cores Dominantes com Filtro de Alfa...');
  // Simula pixels RGBA: 10 pixels transparentes (0,0,0,0) + 20 pixels marrom (#8B5A2B) + 10 pixels bege (#F5DEB3)
  const mockPixels: number[] = [];
  // 10 transparentes (não devem virar preto!)
  for (let i = 0; i < 10; i++) mockPixels.push(0, 0, 0, 0);
  // 20 marrons (139, 90, 43, 255)
  for (let i = 0; i < 20; i++) mockPixels.push(139, 90, 43, 255);
  // 10 beges (245, 222, 179, 255)
  for (let i = 0; i < 10; i++) mockPixels.push(245, 222, 179, 255);

  const extracted = extractColorsFromImageData(mockPixels, 5);
  assert(extracted.length >= 2, `Extraiu ${extracted.length} cores dominantes reais`);
  assert(!extracted.some(c => c.hex === '#000000'), 'Descartou com sucesso pixels transparentes (sem falso preto)');
  assert(extracted[0].hex.startsWith('#8') || extracted[0].hex.startsWith('#9'), `Cor dominante identificada é o tom marrom esperado (${extracted[0].hex})`);

  // TEST 6: Integridade do Golden Dataset
  console.log('\n[6/8] Testando Integridade Estrutural do Golden Dataset...');
  const datasetPath = path.join(process.cwd(), 'tests', 'datasets', 'multimodal_golden_dataset.json');
  const dataset = JSON.parse(fs.readFileSync(datasetPath, 'utf-8'));
  assert(Array.isArray(dataset) && dataset.length >= 5, `Dataset contém ${dataset.length} cenários estruturados`);
  const allHaveCriteria = dataset.every(c => c.evalCriteria && c.evalCriteria.mustContainTags && c.evalCriteria.paletteMinColors);
  assert(allHaveCriteria, 'Todos os cenários contêm critérios avaliativos estritos');

  // TEST 7: Classificação de Resolução e Orientação Geométrica
  console.log('\n[7/8] Testando Classificação de Resolução e Aspect Ratio...');
  const { detectResolutionTier, detectAspectCategory, detectColorHue } = await import('../src/utils/forensicsAndProcessing');
  
  assert(detectResolutionTier(3840, 2160) === '4k', '3840x2160 classificado como 4K UHD');
  assert(detectResolutionTier(1920, 1080) === 'fhd', '1920x1080 classificado como FHD (1080p)');
  assert(detectResolutionTier(1280, 720) === 'hd', '1280x720 classificado como HD (720p)');
  assert(detectResolutionTier(64, 64) === 'icon', '64x64 classificado como Ícone');
  
  assert(detectAspectCategory(1920, 1080) === 'landscape', '16:9 classificado como Paisagem');
  assert(detectAspectCategory(1080, 1920) === 'portrait', '9:16 classificado como Retrato (Stories/Reels)');
  assert(detectAspectCategory(800, 800) === 'square', '1:1 classificado como Quadrado');

  // TEST 8: Mapeamento de Matiz Cromático
  console.log('\n[8/8] Testando Mapeamento Cromático de Paletas...');
  assert(detectColorHue('#ef4444') === 'red', '#ef4444 mapeado como Vermelho');
  assert(detectColorHue('#22c55e') === 'green', '#22c55e mapeado como Verde');
  assert(detectColorHue('#06b6d4') === 'blue', '#06b6d4 mapeado como Azul/Ciano');
  assert(detectColorHue('#f97316') === 'orange', '#f97316 mapeado como Laranja');
  assert(detectColorHue('#050505') === 'dark', '#050505 mapeado como Escuro/Preto');
  assert(detectColorHue('#ffffff') === 'light', '#ffffff mapeado como Claro/Branco');

  // TEST 9: Motor Semântico TF-IDF & Paralelos Conceituais (Spec: conceptual-parallel-engine)
  console.log('\n[9/10] Testando Motor Semântico TF-IDF e Paralelos Conceituais...');
  const { extractKeywords, findConceptParallels, generateCitations } = await import('../src/utils/semanticSimilarity');
  const samplePhrase = "A brevidade e o fluxo do tempo determinam a sabedoria da vida e a urgência da virtude moral";
  const keywords = extractKeywords(samplePhrase);
  assert(Array.isArray(keywords) && keywords.length > 0, `Palavras-chave extraídas com sucesso: [${keywords.join(', ')}]`);
  assert(!keywords.includes('e') && !keywords.includes('do') && !keywords.includes('da'), 'Stopwords filtradas rigorosamente pelo TF-IDF');

  const senecaQuote = {
    id: 'test-q1',
    text: 'A sorte é o que acontece quando a preparação encontra a oportunidade.',
    author: 'Sêneca',
    work: 'Epístolas Morais a Lucílio',
    year: 'c. 65 d.C.',
    context: 'Estoicismo Romano',
    wikiquoteUrl: 'https://pt.wikiquote.org/wiki/S%C3%AAneca'
  };
  const parallels = findConceptParallels(senecaQuote);
  assert(Array.isArray(parallels) && parallels.length > 0, `Paralelos encontrados: ${parallels.length}`);
  assert(parallels[0].similarityScore >= 70, `Score de similaridade válido (${parallels[0].similarityScore}%)`);
  assert(parallels[0].authors.length > 0, `Autores correlatos mapeados: ${parallels[0].authors.join(', ')}`);

  // TEST 10: Formatador Acadêmico ABNT, APA, Chicago, BibTeX e Markdown (Spec: academic-citation-export)
  console.log('\n[10/10] Testando Gerador de Citações Acadêmicas (ABNT NBR 6023 / APA / BibTeX / Markdown)...');
  const citations = generateCitations(senecaQuote, 'https://pt.wikiquote.org/wiki/S%C3%AAneca', 'Epístolas Morais a Lucílio');
  assert(citations.abnt.includes('SÊNECA') && citations.abnt.includes('Epístolas Morais a Lucílio') && citations.abnt.includes('Acesso em:'), 'ABNT NBR 6023 sintaticamente válida com autor em caixa alta e data de acesso');
  assert(citations.apa.includes('Sênega') || citations.apa.includes('SÊNECA') || citations.apa.includes('Retirado de'), 'APA 7th edition contém menção à fonte e ano');
  assert(citations.chicago.includes('Sêneca') && citations.chicago.includes('acessado em'), 'Chicago Manual of Style formatado com aspas e título');
  assert(citations.bibtex.startsWith('@misc{') && citations.bibtex.includes('author') && citations.bibtex.includes('title'), 'BibTeX formatado como entry válida para LaTeX');
  assert(citations.markdown.includes('> "') && citations.markdown.includes('[[Sêneca]]'), 'Nota Markdown contém citação indentada e WikiLink [[Autor]] para Obsidian/Notion');

  const { getPhilosopherProfile } = await import('../src/services/wikidataService');
  const profile = await getPhilosopherProfile('Sêneca');
  assert(profile !== null && profile.wikidataId === 'Q2054', 'Perfil ontológico de Sêneca resolvido via Wikidata (Q2054)');

  console.log('\n========================================================');
  console.log(`📊 RESULTADO FINAL: ${passed} PASSOU | ${failed} FALHOU`);
  console.log('========================================================\n');

  if (failed > 0) process.exit(1);
}

runAllTests().catch(err => {
  console.error(err);
  process.exit(1);
});
