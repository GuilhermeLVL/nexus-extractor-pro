/**
 * Nexus Extractor Pro — Automated Unit & Integration Test Suite
 * Valida: SHA-256 forense, pHash Hamming distance, SVGO cleaning, CSS->Tailwind v4 e Golden Dataset
 */

import { 
  calculateSHA256, 
  calculateHammingDistance, 
  sanitizeAndOptimizeSvg, 
  convertComputedCssToTailwind 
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

  // TEST 5: Integridade do Golden Dataset
  console.log('\n[5/5] Testando Integridade Estrutural do Golden Dataset...');
  const datasetPath = path.join(process.cwd(), 'tests', 'datasets', 'multimodal_golden_dataset.json');
  const dataset = JSON.parse(fs.readFileSync(datasetPath, 'utf-8'));
  assert(Array.isArray(dataset) && dataset.length >= 5, `Dataset contém ${dataset.length} cenários estruturados`);
  const allHaveCriteria = dataset.every(c => c.evalCriteria && c.evalCriteria.mustContainTags && c.evalCriteria.paletteMinColors);
  assert(allHaveCriteria, 'Todos os cenários contêm critérios avaliativos estritos');

  console.log('\n========================================================');
  console.log(`📊 RESULTADO FINAL: ${passed} PASSOU | ${failed} FALHOU`);
  console.log('========================================================\n');

  if (failed > 0) process.exit(1);
}

runAllTests().catch(err => {
  console.error(err);
  process.exit(1);
});
