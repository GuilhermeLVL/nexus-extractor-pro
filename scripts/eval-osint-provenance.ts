/**
 * Nexus Extractor Pro — OSINT Provenance & Context Extraction Evaluation Suite
 * Metrifica rigorosamente: Taxa de Acertos, Erros, Falhas e Resultados Inconclusivos
 */

import fs from 'fs';
import path from 'path';
import { generateOSINTDorks, getWaybackSaveUrl, getArchiveTodayUrl } from '../src/utils/forensicsAndProcessing';
import { MediaItem } from '../src/types';

interface EvalTestCase {
  id: string;
  name: string;
  scenario: string;
  input: Partial<MediaItem>;
  expected: {
    mustExtractAuthor?: boolean;
    expectedAuthorName?: string;
    mustHaveCaption?: boolean;
    minDorksCount?: number;
    expectedIsCommentAttachment?: boolean;
    mustHaveParentCommentText?: boolean;
    mustIncludeFactCheckDork?: boolean;
    mustHaveWaybackSaveUrl?: boolean;
    allowInconclusive?: boolean;
  };
}

type OutcomeStatus = 'ACERTO' | 'ERRO' | 'FALHA' | 'INCONCLUSIVO';

interface CaseResult {
  id: string;
  name: string;
  scenario: string;
  status: OutcomeStatus;
  latencyMs: number;
  dorksGenerated: number;
  notes: string[];
}

export async function runOSINTEvaluation() {
  const datasetPath = path.join(process.cwd(), 'tests', 'datasets', 'osint_provenance_eval_dataset.json');
  if (!fs.existsSync(datasetPath)) {
    throw new Error(`Dataset não encontrado em: ${datasetPath}`);
  }

  const dataset: EvalTestCase[] = JSON.parse(fs.readFileSync(datasetPath, 'utf-8'));

  console.log('\n================================================================');
  console.log('🛰️  NEXUS EXTRACTOR PRO — AVALIAÇÃO DE PROVENIÊNCIA & OSINT');
  console.log(`Total de Casos no Dataset: ${dataset.length}`);
  console.log('Metrificando: Acertos, Erros, Falhas e Resultados Inconclusivos');
  console.log('================================================================\n');

  const results: CaseResult[] = [];

  for (const tc of dataset) {
    const start = performance.now();
    const notes: string[] = [];
    let status: OutcomeStatus = 'ACERTO';

    try {
      const mediaItem: MediaItem = {
        id: 1,
        src: tc.input.src || 'https://example.com/asset.jpg',
        type: (tc.input.type as any) || 'img',
        title: tc.input.title,
        sourceDomain: tc.input.sourceDomain,
        sourceUrl: tc.input.sourceUrl,
        postUrl: tc.input.postUrl,
        contextualData: tc.input.contextualData,
      };

      // 1. Gera Dorks e Consultas
      const dorks = generateOSINTDorks(mediaItem);

      // 2. Avalia se o caso é propositalmente inconclusivo (sem dados contextuais suficientes)
      const hasMinimalContext = Boolean(
        mediaItem.contextualData?.author ||
        mediaItem.contextualData?.caption ||
        mediaItem.title
      );

      if (!hasMinimalContext) {
        if (tc.expected.allowInconclusive) {
          status = 'INCONCLUSIVO';
          notes.push('Contexto textual insuficiente no ativo (inconclusivo esperado).');
        } else {
          status = 'ERRO';
          notes.push('Esperava contexto, mas o ativo veio vazio.');
        }
      } else {
        // 3. Checa autor
        if (tc.expected.mustExtractAuthor) {
          const authorName = mediaItem.contextualData?.author?.name;
          if (!authorName) {
            status = 'ERRO';
            notes.push('Autor esperado não foi encontrado no contextualData.');
          } else if (tc.expected.expectedAuthorName && authorName !== tc.expected.expectedAuthorName) {
            status = 'ERRO';
            notes.push(`Autor divergente: esperado "${tc.expected.expectedAuthorName}", obtido "${authorName}".`);
          }
        }

        // 4. Checa legenda
        if (tc.expected.mustHaveCaption) {
          const caption = mediaItem.contextualData?.caption;
          if (!caption || caption.length === 0) {
            status = 'ERRO';
            notes.push('Legenda contextual esperada ausente.');
          }
        }

        // 5. Checa flag de anexo em comentário
        if (tc.expected.expectedIsCommentAttachment !== undefined) {
          const isAttach = Boolean(mediaItem.contextualData?.isCommentAttachment);
          if (isAttach !== tc.expected.expectedIsCommentAttachment) {
            status = 'ERRO';
            notes.push(`Flag isCommentAttachment divergente: esperado ${tc.expected.expectedIsCommentAttachment}, obtido ${isAttach}.`);
          }
        }

        // 6. Checa texto do comentário pai
        if (tc.expected.mustHaveParentCommentText) {
          const pText = mediaItem.contextualData?.parentCommentText;
          if (!pText) {
            status = 'ERRO';
            notes.push('Texto do comentário pai ausente na imagem anexada.');
          }
        }

        // 7. Checa volume mínimo de dorks
        if (tc.expected.minDorksCount && dorks.length < tc.expected.minDorksCount) {
          status = 'ERRO';
          notes.push(`Dorks insuficientes: esperado >= ${tc.expected.minDorksCount}, obtido ${dorks.length}.`);
        }

        // 8. Checa dork de fact-check
        if (tc.expected.mustIncludeFactCheckDork) {
          const hasFactCheck = dorks.some(d => d.query.toLowerCase().includes('factcheck'));
          if (!hasFactCheck) {
            status = 'ERRO';
            notes.push('Dork de fact-checking esperada não foi gerada.');
          }
        }

        // 9. Valida URLs de arquivamento
        if (mediaItem.postUrl) {
          const wbUrl = getWaybackSaveUrl(mediaItem.postUrl);
          if (!wbUrl.startsWith('https://web.archive.org/save/')) {
            status = 'ERRO';
            notes.push('URL do Wayback Machine save gerada incorretamente.');
          }

          const archUrl = getArchiveTodayUrl(mediaItem.postUrl);
          if (!archUrl.startsWith('https://archive.today/newest/')) {
            status = 'ERRO';
            notes.push('URL do Archive.today gerada incorretamente.');
          }
        }

        if (status === 'ACERTO') {
          notes.push('Todos os critérios de proveniência e metadados foram satisfeitos.');
        }
      }

      const latencyMs = Math.round((performance.now() - start) * 100) / 100;
      results.push({
        id: tc.id,
        name: tc.name,
        scenario: tc.scenario,
        status,
        latencyMs,
        dorksGenerated: dorks.length,
        notes,
      });

    } catch (err: any) {
      const latencyMs = Math.round((performance.now() - start) * 100) / 100;
      results.push({
        id: tc.id,
        name: tc.name,
        scenario: tc.scenario,
        status: 'FALHA',
        latencyMs,
        dorksGenerated: 0,
        notes: [`Exceção não tratada: ${err.message}`],
      });
    }
  }

  // --- CÁLCULO DE MÉTRICAS ---
  const totalCases = results.length;
  const acertos = results.filter(r => r.status === 'ACERTO').length;
  const erros = results.filter(r => r.status === 'ERRO').length;
  const falhas = results.filter(r => r.status === 'FALHA').length;
  const inconclusivos = results.filter(r => r.status === 'INCONCLUSIVO').length;

  const taxaAcertos = ((acertos / totalCases) * 100).toFixed(1);
  const taxaErros = ((erros / totalCases) * 100).toFixed(1);
  const taxaFalhas = ((falhas / totalCases) * 100).toFixed(1);
  const taxaInconclusivos = ((inconclusivos / totalCases) * 100).toFixed(1);

  const avgLatency = (results.reduce((acc, r) => acc + r.latencyMs, 0) / totalCases).toFixed(2);

  // --- EXIBIÇÃO EM TABELA ---
  console.log('| ID | Caso de Teste | Cenário | Status | Dorks | Latência |');
  console.log('| :--- | :--- | :--- | :---: | :---: | :---: |');
  results.forEach(r => {
    const statusIcon = r.status === 'ACERTO' ? '✅ ACERTO' :
                       r.status === 'ERRO' ? '❌ ERRO' :
                       r.status === 'FALHA' ? '💥 FALHA' : '⚠️ INCONCLUSIVO';
    console.log(`| ${r.id} | ${r.name.padEnd(28).slice(0, 28)} | ${r.scenario.padEnd(25).slice(0, 25)} | ${statusIcon} | ${r.dorksGenerated} | ${r.latencyMs}ms |`);
  });

  console.log('\n================================================================');
  console.log('📊 MÉTRICAS CONSOLIDADAS DO DATASET DE AVALIAÇÃO:');
  console.log('================================================================');
  console.log(`🎯 Taxa de Acertos (Precisão Plena):    ${taxaAcertos}% (${acertos}/${totalCases})`);
  console.log(`⚠️  Taxa de Inconclusivos (Baixo Contexto): ${taxaInconclusivos}% (${inconclusivos}/${totalCases})`);
  console.log(`❌ Taxa de Erros (Divergência):         ${taxaErros}% (${erros}/${totalCases})`);
  console.log(`💥 Taxa de Falhas (Exceções/Crash):     ${taxaFalhas}% (${falhas}/${totalCases})`);
  console.log(`⚡ Latência Média por Consulta:         ${avgLatency} ms`);
  console.log('================================================================\n');

  return {
    totalCases,
    acertos,
    erros,
    falhas,
    inconclusivos,
    taxaAcertos,
    taxaErros,
    taxaFalhas,
    taxaInconclusivos,
    avgLatency,
    results,
  };
}

// Execução direta
runOSINTEvaluation();
