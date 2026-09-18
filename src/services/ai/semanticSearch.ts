import { pipeline, cos_sim, env } from '@huggingface/transformers';

// Força o WASM do ONNX Runtime a rodar single-thread (sem worker de threads extra).
env.backends.onnx.wasm.numThreads = 1;
// Aponta explicitamente para os arquivos .wasm/.mjs já empacotados na extensão: sem isso, o
// ONNX Runtime tenta se autolocalizar criando um wrapper via URL blob: para importar seu próprio
// script, e o CSP de extensão (MV3) rejeita "blob:" em script-src como valor inseguro.
const chromeRuntime = (globalThis as any).chrome?.runtime;
if (typeof chromeRuntime?.getURL === 'function') {
  env.backends.onnx.wasm.wasmPaths = chromeRuntime.getURL('assets/');
}

let featureExtractionPipeline: any = null;

/**
 * Initializes the Feature Extraction pipeline if not already loaded.
 * Uses a lightweight sentence-transformer model.
 */
async function initExtractor() {
  if (!featureExtractionPipeline) {
    console.log('[Semantic Search] Inicializando modelo de embeddings (all-MiniLM-L6-v2)...');
    // q8 preserva a precisão do embedding melhor que q4 para modelos classe BERT/MiniLM,
    // com tamanho de download ainda pequeno.
    //
    // Testado como candidato de upgrade (relatorio 02 §5): Xenova/bge-small-en-v1.5 (mesma
    // dimensao 384, MIT). Resultado de um teste comparativo real (10 pares query/legenda,
    // rotulados manualmente relevante/irrelevante, mesmo cenario de uso desta funcao): os dois
    // modelos acertaram a ordenacao relevante > irrelevante em 5/5 casos, mas o BGE produziu
    // score MEDIO mais alto tanto para pares relevantes quanto irrelevantes (ex.: irrelevante
    // ~0.54 vs ~0.29 do MiniLM) — separacao (gap) MENOR que o MiniLM neste teste, e acima do
    // `minScore=0.2` hoje hardcoded em `searchMediaSemantically`, o que exigiria recalibrar o
    // limiar antes de trocar (peculiaridade conhecida da familia BGE: cosine-sim roda numa
    // escala mais alta). Sem ganho claro nesta amostra pequena: mantido o MiniLM por ora.
    featureExtractionPipeline = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', {
      dtype: 'q8'
    });
  }
  return featureExtractionPipeline;
}

/**
 * Generates semantic embeddings for a given text.
 * @param text The input text (e.g., image caption, user search query)
 * @returns An array representing the dense vector
 */
export async function generateEmbeddings(text: string): Promise<number[]> {
  try {
    const extractor = await initExtractor();
    // pooling: 'mean' and normalize: true are standard for sentence-transformers
    const output = await extractor(text, { pooling: 'mean', normalize: true });
    return Array.from(output.data);
  } catch (error) {
    console.error('[Semantic Search] Falha ao gerar embeddings:', error);
    return [];
  }
}

/**
 * Computes the semantic similarity between a query and a set of documents.
 * @param queryEmbedding The vector generated from the user's search query
 * @param documentEmbeddings Array of vectors from the stored assets
 * @returns Array of similarity scores (0 to 1, where 1 is identical)
 */
export function rankResults(queryEmbedding: number[], documentEmbeddings: number[][]): number[] {
  return documentEmbeddings.map(docVector => {
    // cos_sim is provided by Transformers.js mathematically
    return cos_sim(queryEmbedding, docVector);
  });
}

const EMBEDDING_CACHE_MAX = 500;
const embeddingCache = new Map<string, number[]>();

/**
 * Limpa o cache de embeddings. Sem argumento, limpa tudo (ex.: ao reiniciar a varredura
 * de página); com um id, remove só aquele item (ex.: ao remover uma mídia da lista).
 */
export function invalidateEmbeddingCache(id?: string | number): void {
  if (id === undefined) {
    embeddingCache.clear();
    return;
  }
  embeddingCache.delete(String(id));
}

function cacheEmbedding(key: string, vector: number[]): void {
  if (embeddingCache.size >= EMBEDDING_CACHE_MAX) {
    const oldestKey = embeddingCache.keys().next().value;
    if (oldestKey !== undefined) embeddingCache.delete(oldestKey);
  }
  embeddingCache.set(key, vector);
}

/**
 * Realiza busca semântica em lote sobre uma lista de mídias, usando cache de vetores.
 */
export async function searchMediaSemantically(
  query: string,
  items: Array<{ id: string | number; title?: string; alt?: string; aiAnalysis?: { caption?: string; tags?: string[] } | null }>,
  minScore = 0.2
): Promise<Array<{ id: string | number; score: number }>> {
  if (!query.trim()) return [];

  const queryVec = await generateEmbeddings(query.trim());
  if (!queryVec.length) return [];

  const scored: Array<{ id: string | number; score: number }> = [];

  for (const item of items) {
    const key = String(item.id);
    let docVec = embeddingCache.get(key);

    if (!docVec) {
      const textToEmbed = [
        item.aiAnalysis?.caption,
        item.aiAnalysis?.tags?.join(' '),
        item.alt,
        item.title
      ].filter(Boolean).join(' ');

      if (textToEmbed.trim()) {
        docVec = await generateEmbeddings(textToEmbed);
        cacheEmbedding(key, docVec);
      }
    }

    if (docVec && docVec.length) {
      const score = cos_sim(queryVec, docVec);
      if (score >= minScore) {
        scored.push({ id: item.id, score });
      }
    }
  }

  return scored.sort((a, b) => b.score - a.score);
}
