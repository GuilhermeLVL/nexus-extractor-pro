/**
 * Nexus Extractor Pro — Multimodal AI Pipeline Evaluation Suite
 * Padrão Industrial: Validação contra Golden Datasets, Checagem Estrutural de Esquema e Métricas de Confiabilidade
 */

import fs from 'fs';
import path from 'path';

interface EvalCase {
  id: string;
  title: string;
  imageUrl: string;
  expectedCategory: string;
  profileTarget: string;
  evalCriteria: {
    mustContainTags: string[];
    paletteMinColors: number;
    promptMustInclude: string[];
  };
}

interface AnalysisResult {
  caption: string;
  category: string;
  tags: string[];
  palette: string[];
  detectedObjects: string[];
  imageToPrompt: {
    midjourney: string;
    flux: string;
  };
}

interface EvalMetric {
  caseId: string;
  latencyMs: number;
  schemaValid: boolean;
  paletteCheck: boolean;
  promptCheck: boolean;
  score: number; // 0 to 100
  notes: string[];
}

// Validation Schema Rule Check
function validateSchema(data: any): data is AnalysisResult {
  if (!data || typeof data !== 'object') return false;
  if (typeof data.caption !== 'string' || data.caption.length === 0) return false;
  if (typeof data.category !== 'string' || data.category.length === 0) return false;
  if (!Array.isArray(data.tags) || data.tags.length < 3) return false;
  if (!Array.isArray(data.palette) || data.palette.length < 3) return false;
  if (!data.imageToPrompt || typeof data.imageToPrompt !== 'object') return false;
  if (typeof data.imageToPrompt.midjourney !== 'string' || typeof data.imageToPrompt.flux !== 'string') return false;
  
  // Validate HEX colors
  const hexRegex = /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/;
  const validHexes = data.palette.every((c: string) => hexRegex.test(c));
  if (!validHexes) return false;

  return true;
}

export async function runDatasetEvaluation(serverBaseUrl = 'http://localhost:3000') {
  const datasetPath = path.join(process.cwd(), 'tests', 'datasets', 'multimodal_golden_dataset.json');
  if (!fs.existsSync(datasetPath)) {
    throw new Error(`Golden dataset not found at: ${datasetPath}`);
  }

  const dataset: EvalCase[] = JSON.parse(fs.readFileSync(datasetPath, 'utf-8'));
  console.log(`\n======================================================`);
  console.log(`🚀 INICIANDO AVALIAÇÃO DA PIPELINE MULTIMODAL DE IA`);
  console.log(`Dataset: ${dataset.length} casos de teste padrão ouro`);
  console.log(`Endpoint Alvo: ${serverBaseUrl}/api/ai-analyze`);
  console.log(`======================================================\n`);

  const metrics: EvalMetric[] = [];

  for (const testCase of dataset) {
    const startTime = Date.now();
    const notes: string[] = [];
    let score = 100;

    try {
      const response = await fetch(`${serverBaseUrl}/api/ai-analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageUrl: testCase.imageUrl,
          title: testCase.title,
        }),
      });

      const latencyMs = Date.now() - startTime;

      if (!response.ok) {
        metrics.push({
          caseId: testCase.id,
          latencyMs,
          schemaValid: false,
          paletteCheck: false,
          promptCheck: false,
          score: 0,
          notes: [`Falha HTTP: ${response.status} ${response.statusText}`],
        });
        continue;
      }

      const jsonResult = await response.json();
      const isValid = validateSchema(jsonResult);

      if (!isValid) {
        score -= 50;
        notes.push('Esquema inválido ou campos ausentes/malformados');
      }

      // Check palette count
      const paletteValid = Array.isArray(jsonResult.palette) && jsonResult.palette.length >= testCase.evalCriteria.paletteMinColors;
      if (!paletteValid) {
        score -= 20;
        notes.push(`Paleta abaixo do mínimo esperado (${testCase.evalCriteria.paletteMinColors})`);
      }

      // Check prompt keywords
      const promptCombined = `${jsonResult.imageToPrompt?.midjourney || ''} ${jsonResult.imageToPrompt?.flux || ''}`.toLowerCase();
      let promptMatch = true;
      for (const reqKw of testCase.evalCriteria.promptMustInclude) {
        if (!promptCombined.includes(reqKw.toLowerCase())) {
          promptMatch = false;
          score -= 15;
          notes.push(`Prompt não contém a palavra-chave mandatória: "${reqKw}"`);
        }
      }

      metrics.push({
        caseId: testCase.id,
        latencyMs,
        schemaValid: isValid,
        paletteCheck: paletteValid,
        promptCheck: promptMatch,
        score: Math.max(0, score),
        notes: notes.length > 0 ? notes : ['Aprovado com precisão total (100%)'],
      });

      console.log(`✅ [${testCase.id}] Latência: ${latencyMs}ms | Score: ${score}/100 | Status: ${isValid ? 'PASS' : 'WARN'}`);
    } catch (err: any) {
      metrics.push({
        caseId: testCase.id,
        latencyMs: Date.now() - startTime,
        schemaValid: false,
        paletteCheck: false,
        promptCheck: false,
        score: 0,
        notes: [`Exceção de rede ou execução: ${err.message}`],
      });
      console.log(`❌ [${testCase.id}] Erro: ${err.message}`);
    }
  }

  // Summary Reporting
  const avgScore = metrics.reduce((acc, m) => acc + m.score, 0) / metrics.length;
  const avgLatency = metrics.reduce((acc, m) => acc + m.latencyMs, 0) / metrics.length;
  const passedCount = metrics.filter(m => m.score >= 80).length;

  console.log(`\n======================================================`);
  console.log(`📊 RELATÓRIO CONSOLIDADO DE QUALIDADE DA IA`);
  console.log(`Score Médio: ${avgScore.toFixed(1)} / 100`);
  console.log(`Latência Média: ${avgLatency.toFixed(0)} ms`);
  console.log(`Taxa de Sucesso (Score ≥ 80): ${passedCount}/${dataset.length} (${((passedCount / dataset.length) * 100).toFixed(0)}%)`);
  console.log(`======================================================\n`);

  return { avgScore, avgLatency, metrics };
}

// Permite execução direta via CLI
if (process.argv[1]?.endsWith('eval-ai-pipeline.ts')) {
  runDatasetEvaluation().catch(console.error);
}
