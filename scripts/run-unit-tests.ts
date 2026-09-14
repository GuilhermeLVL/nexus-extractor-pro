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
import React from 'react';
import { renderToString } from 'react-dom/server';
import { UnifiedInspectorSheet } from '../src/components/UnifiedInspectorSheet';
import { NexusUnifiedDossierModal } from '../src/components/NexusUnifiedDossierModal';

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

  // TEST 9: Gerador de Dorks Forenses OSINT (Google, Twitter, Reddit)
  console.log('\n[9/10] Testando Gerador de Dorks de Investigação OSINT...');
  const { generateOSINTDorks } = await import('../src/utils/forensicsAndProcessing');
  const mockMediaItem = {
    id: 1,
    src: 'https://images.unsplash.com/photo-test-forensic.jpg',
    type: 'img' as const,
    title: 'Fotografia Conceitual Minimalista',
    alt: 'Retrato de arquitetura contemporânea',
    sourceDomain: 'unsplash.com',
    contextualData: {
      author: {
        name: 'Elena Rostova',
        handle: '@erostova',
      },
      caption: 'Estruturas de concreto aparente e sombras alongadas na cidade',
    },
  };
  const dorks = generateOSINTDorks(mockMediaItem);
  assert(Array.isArray(dorks) && dorks.length >= 3, `Gerou ${dorks.length} dorks de investigação OSINT`);
  assert(dorks.some(d => d.engine === 'google'), 'Contém dorks específicos para o Google');
  assert(dorks.some(d => d.engine === 'twitter'), 'Contém dorks específicos para o Twitter / X');
  assert(dorks.some(d => d.query.includes('Elena Rostova')), 'Dorks indexam nome do autor');

  // TEST 10: Extração Cromática Avançada & Resiliência SVG
  console.log('\n[10/11] Testando Otimização e Conversão de SVG para Componente React JSX...');
  const advancedSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/></svg>`;
  const optResult = sanitizeAndOptimizeSvg(advancedSvg);
  assert(optResult.reactComponent.includes('strokeWidth='), 'Converteu stroke-width para strokeWidth');
  assert(optResult.reactComponent.includes('strokeLinecap='), 'Converteu stroke-linecap para strokeLinecap');
  assert(optResult.reactComponent.includes('strokeLinejoin='), 'Converteu stroke-linejoin para strokeLinejoin');
  assert(optResult.cleanSvg.includes('viewBox="0 0 24 24"'), 'Preservou viewBox correta');

  // TEST 11: Renderização Sem Crash dos Componentes React Unificados
  console.log('\n[11/11] Testando Renderização dos Componentes React Unificados (Smoke Test)...');
  const mockMedia = {
    id: 'test-smoke-1',
    type: 'img' as const,
    src: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe',
    width: 1920,
    height: 1080,
    title: 'Asset Teste de Estabilidade',
    alt: 'Cyberpunk Asset',
    sourceDomain: 'unsplash.com'
  };

  const wsList: Array<'user' | 'artist' | 'dev' | 'researcher'> = ['user', 'artist', 'dev', 'researcher'];
  for (const ws of wsList) {
    const htmlSheet = renderToString(
      React.createElement(UnifiedInspectorSheet, {
        item: mockMedia,
        isOpen: true,
        onClose: () => {},
        workspace: ws,
        onWorkspaceChange: () => {},
        onDownload: () => {}
      })
    );
    assert(htmlSheet.length > 500, `UnifiedInspectorSheet renderizou no modo '${ws}' (${htmlSheet.length} bytes)`);
  }

  const htmlDossier = renderToString(
    React.createElement(NexusUnifiedDossierModal, {
      isOpen: true,
      onClose: () => {},
      item: mockMedia,
      initialTab: 'dossier'
    })
  );
  assert(htmlDossier.length > 1000, `NexusUnifiedDossierModal renderizou o laudo com sucesso (${htmlDossier.length} bytes)`);

  console.log('\n========================================================');
  console.log(`📊 RESULTADO FINAL: ${passed} PASSOU | ${failed} FALHOU`);
  console.log('========================================================\n');

  if (failed > 0) process.exit(1);
}

runAllTests().catch(err => {
  console.error(err);
  process.exit(1);
});
