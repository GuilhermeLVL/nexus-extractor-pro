/**
 * Suíte de Avaliação Massiva e Testes de Estresse em Escala Real (N = 2.500 Casos)
 * Analisa cada caso, gera perfil de latência (p50/p90/p95/p99/p99.9), throughput e matriz de diagnósticos.
 */

import { generateCitations, findConceptParallels, extractKeywords } from '../src/utils/semanticSimilarity';
import { generateReverseSearchUrls, getAspectRatioCategory } from '../src/utils/forensicsAndProcessing';
import { QuoteItem } from '../src/types';
import * as fs from 'fs';
import * as path from 'path';

interface MassiveTestItem {
  id: string;
  category: 'quote_academic' | 'media_forensic' | 'semantic_ontology' | 'adversarial_stress';
  source: string;
  input: any;
  expected: any;
}

interface MassiveCaseReport {
  id: string;
  category: string;
  source: string;
  durationMs: number;
  passed: boolean;
  errorDetail?: string;
}

function percentile(sortedArr: number[], p: number): number {
  if (sortedArr.length === 0) return 0;
  const index = (p / 100) * (sortedArr.length - 1);
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  const weight = index - lower;
  return Number((sortedArr[lower] * (1 - weight) + sortedArr[upper] * weight).toFixed(4));
}

async function runMassiveStressBenchmark() {
  console.log('🚀 Iniciando Suíte de Avaliação Massiva em Larga Escala (N=2.500)...');
  const datasetPath = path.resolve(process.cwd(), 'tests/datasets/massive_realworld_dataset.json');

  if (!fs.existsSync(datasetPath)) {
    throw new Error(`Dataset não encontrado em: ${datasetPath}`);
  }

  const rawDataset: MassiveTestItem[] = JSON.parse(fs.readFileSync(datasetPath, 'utf-8'));
  console.log(`📊 Carregados ${rawDataset.length} casos reais para avaliação.`);

  const durations: number[] = [];
  const reports: MassiveCaseReport[] = [];
  const categoryStats: Record<string, { total: number; passed: number; failed: number; durations: number[] }> = {
    quote_academic: { total: 0, passed: 0, failed: 0, durations: [] },
    media_forensic: { total: 0, passed: 0, failed: 0, durations: [] },
    semantic_ontology: { total: 0, passed: 0, failed: 0, durations: [] },
    adversarial_stress: { total: 0, passed: 0, failed: 0, durations: [] }
  };

  const benchmarkStart = performance.now();

  for (let i = 0; i < rawDataset.length; i++) {
    const test = rawDataset[i];
    const cat = test.category;
    categoryStats[cat].total++;

    const t0 = performance.now();
    let passed = true;
    let errorDetail: string | undefined;

    try {
      if (cat === 'quote_academic') {
        const q: QuoteItem = {
          id: test.id,
          author: test.input.author,
          text: test.input.text,
          work: test.input.work,
          year: test.input.year
        };
        const cit = generateCitations(q, 'https://pt.wikiquote.org/source', 'Arquivo Acadêmico');
        const hasAbnt = Boolean(cit.abnt && cit.abnt.length > 10);
        const hasApa = Boolean(cit.apa && cit.apa.length > 5);
        const hasBibtex = Boolean(cit.bibtex && cit.bibtex.includes('@misc'));
        const hasMarkdown = Boolean(cit.markdown && cit.markdown.includes('> '));

        passed = hasAbnt && hasApa && hasBibtex && hasMarkdown;
        if (!passed) {
          errorDetail = `Falha de formatação em citação: abnt=${hasAbnt}, apa=${hasApa}, bibtex=${hasBibtex}`;
        }
      } else if (cat === 'media_forensic') {
        const { width, height, url } = test.input;
        const aspectCat = getAspectRatioCategory(width, height);
        const reverseUrls = generateReverseSearchUrls(url);
        const hasEngines = Boolean(reverseUrls.googleLens && reverseUrls.tineye && reverseUrls.bing && reverseUrls.yandex);
        const isValidAspect = aspectCat !== 'Indefinido';

        passed = hasEngines && isValidAspect;
        if (!passed) {
          errorDetail = `Falha forense: aspect=${aspectCat}, engines=${hasEngines}`;
        }
      } else if (cat === 'semantic_ontology') {
        const { text, author } = test.input;
        const kw = extractKeywords(text);
        const parallels = findConceptParallels({
          id: test.id,
          author,
          text
        });

        passed = kw.length >= 2 && parallels.length >= 1 && parallels[0].similarityScore > 0;
        if (!passed) {
          errorDetail = `Falha ontológica: keywords=${kw.length}, parallels=${parallels.length}`;
        }
      } else if (cat === 'adversarial_stress') {
        const { author, text, stressType } = test.input;
        const kw = extractKeywords(text);
        const cit = generateCitations({
          id: test.id,
          author,
          text,
          work: `Teste de Estresse: ${stressType}`
        });

        // Deve higienizar XSS e não travar
        const noScriptExecution = !cit.markdown.includes('<script>');
        const validBibtexKey = Boolean(cit.bibtex && cit.bibtex.length > 20);

        passed = noScriptExecution && validBibtexKey;
        if (!passed) {
          errorDetail = `Falha em estresse (${stressType}): sanitizado=${noScriptExecution}, bibtex=${validBibtexKey}`;
        }
      }
    } catch (err: any) {
      passed = false;
      errorDetail = `Exceção não tratada: ${err?.message || err}`;
    }

    const elapsed = performance.now() - t0;
    durations.push(elapsed);
    categoryStats[cat].durations.push(elapsed);

    if (passed) {
      categoryStats[cat].passed++;
    } else {
      categoryStats[cat].failed++;
    }

    reports.push({
      id: test.id,
      category: cat,
      source: test.source,
      durationMs: Number(elapsed.toFixed(4)),
      passed,
      errorDetail
    });
  }

  const totalBenchmarkDuration = performance.now() - benchmarkStart;
  const sortedDurations = [...durations].sort((a, b) => a - b);
  const totalPassed = reports.filter(r => r.passed).length;
  const totalFailed = reports.length - totalPassed;
  const globalSuccessRate = Number(((totalPassed / reports.length) * 100).toFixed(2));
  const throughputPerSecond = Number(((reports.length / (totalBenchmarkDuration / 1000))).toFixed(0));

  const memory = process.memoryUsage();
  const reportSummary = {
    timestamp: new Date().toISOString(),
    scale: {
      totalCases: reports.length,
      passedCases: totalPassed,
      failedCases: totalFailed,
      successRatePct: globalSuccessRate,
      throughputCasesPerSecond: throughputPerSecond,
      totalExecutionTimeMs: Number(totalBenchmarkDuration.toFixed(2))
    },
    latencyDistributionMs: {
      min: Number(sortedDurations[0].toFixed(4)),
      max: Number(sortedDurations[sortedDurations.length - 1].toFixed(4)),
      mean: Number((sortedDurations.reduce((a, b) => a + b, 0) / sortedDurations.length).toFixed(4)),
      p50: percentile(sortedDurations, 50),
      p90: percentile(sortedDurations, 90),
      p95: percentile(sortedDurations, 95),
      p99: percentile(sortedDurations, 99),
      p99_9: percentile(sortedDurations, 99.9)
    },
    memoryProfileMb: {
      heapUsed: Number((memory.heapUsed / 1024 / 1024).toFixed(2)),
      heapTotal: Number((memory.heapTotal / 1024 / 1024).toFixed(2)),
      rss: Number((memory.rss / 1024 / 1024).toFixed(2))
    },
    categoryBreakdown: Object.entries(categoryStats).reduce((acc: any, [cat, stat]) => {
      const catSorted = [...stat.durations].sort((a, b) => a - b);
      acc[cat] = {
        total: stat.total,
        passed: stat.passed,
        failed: stat.failed,
        successRatePct: Number(((stat.passed / stat.total) * 100).toFixed(2)),
        meanLatencyMs: Number((catSorted.reduce((a, b) => a + b, 0) / (catSorted.length || 1)).toFixed(4)),
        p95LatencyMs: percentile(catSorted, 95)
      };
      return acc;
    }, {}),
    failuresSample: reports.filter(r => !r.passed).slice(0, 50)
  };

  const outputPath = path.resolve(process.cwd(), 'tests/datasets/massive_stress_report.json');
  fs.writeFileSync(outputPath, JSON.stringify(reportSummary, null, 2), 'utf-8');

  console.log('======================================================================');
  console.log(`🏁 AVALIAÇÃO MASSIVA CONCLUÍDA: ${reports.length} CASOS EM ${totalBenchmarkDuration.toFixed(2)}ms`);
  console.log(`📈 Taxa de Sucesso Global: ${globalSuccessRate}% (${totalPassed}/${reports.length})`);
  console.log(`⚡ Throughput: ${throughputPerSecond} casos/segundo`);
  console.log(`⏱️ Latência: Média ${reportSummary.latencyDistributionMs.mean}ms | p50 ${reportSummary.latencyDistributionMs.p50}ms | p95 ${reportSummary.latencyDistributionMs.p95}ms | p99 ${reportSummary.latencyDistributionMs.p99}ms | p99.9 ${reportSummary.latencyDistributionMs.p99_9}ms`);
  console.log(`💾 Memória Heap: ${reportSummary.memoryProfileMb.heapUsed} MB | RSS: ${reportSummary.memoryProfileMb.rss} MB`);
  console.log(`📄 Relatório gravado em: ${outputPath}`);
  console.log('======================================================================');

  if (totalFailed > 0) {
    console.warn(`⚠️ Foram registradas ${totalFailed} falhas diagnósticas.`);
  }
}

runMassiveStressBenchmark().catch(err => {
  console.error('Erro fatal no benchmark massivo:', err);
  process.exit(1);
});
