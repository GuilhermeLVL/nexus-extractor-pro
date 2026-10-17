/**
 * Busca semantica da midia capturada. O modelo roda num Web Worker (src/workers/embeddingWorker.ts),
 * nunca na thread do dock: no dock ele travava a interface ~2,5 s e segurava ~700 MB, e sob pouca
 * memoria o processo da extensao morria por OOM (crash 0xE0000008 em 2026-09-23). O worker e
 * encerrado apos WORKER_IDLE_MS sem uso, liberando toda a memoria do modelo.
 *
 * Modelo multilingue (PT-BR incluso). Medido em 2026-09-23 com 8 consultas em portugues sobre
 * 10 legendas: acerto do 1o resultado 7/8, contra 3/8 do antigo Xenova/all-MiniLM-L6-v2
 * (treinado so em ingles). A familia E5 exige os prefixos "query: " e "passage: ".
 */
export const SEMANTIC_MODEL_ID = 'Xenova/multilingual-e5-small';
const QUERY_PREFIX = 'query: ';
const PASSAGE_PREFIX = 'passage: ';
const WORKER_IDLE_MS = 60_000;
/** Abaixo disso (navigator.deviceMemory, em GB) nao carregamos o modelo: busca por texto com aviso. */
const MIN_DEVICE_MEMORY_GB = 4;

export class SemanticSearchUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SemanticSearchUnavailableError';
  }
}

let worker: Worker | null = null;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
let nextId = 0;
const pending = new Map<number, { resolve: (v: number[][]) => void; reject: (e: Error) => void }>();

function stopWorker(reason?: string) {
  worker?.terminate();
  worker = null;
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = null;
  for (const p of pending.values()) p.reject(new SemanticSearchUnavailableError(reason || 'Busca por conceito interrompida.'));
  pending.clear();
}

function scheduleIdleStop() {
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (pending.size === 0) stopWorker();
  }, WORKER_IDLE_MS);
}

function getWorker(): Worker {
  if (!worker) {
    const deviceMemory = (globalThis.navigator as any)?.deviceMemory;
    if (typeof deviceMemory === 'number' && deviceMemory < MIN_DEVICE_MEMORY_GB) {
      throw new SemanticSearchUnavailableError(`Busca por conceito desativada: este aparelho informa ${deviceMemory} GB de memória (mínimo ${MIN_DEVICE_MEMORY_GB} GB).`);
    }
    worker = new Worker(new URL('../../workers/embeddingWorker.ts', import.meta.url), { type: 'module' });
    worker.addEventListener('message', (e: MessageEvent) => {
      const { id, ok, vectors, error } = e.data || {};
      const p = pending.get(id);
      if (!p) return;
      pending.delete(id);
      if (ok) p.resolve(vectors);
      else p.reject(new SemanticSearchUnavailableError(`O modelo de busca por conceito falhou: ${error}`));
    });
    // Worker morto (ex.: sem memoria) nao derruba o dock: a busca cai para texto com aviso
    worker.addEventListener('error', (e) => stopWorker(`O modelo de busca por conceito parou (${(e as ErrorEvent).message || 'erro no worker'}).`));
  }
  scheduleIdleStop();
  return worker;
}

/** Embeddings normalizados, calculados no worker. Lanca SemanticSearchUnavailableError em falha. */
async function embedBatch(texts: string[]): Promise<number[][]> {
  if (!texts.length) return [];
  const w = getWorker();
  const id = ++nextId;
  const result = new Promise<number[][]>((resolve, reject) => pending.set(id, { resolve, reject }));
  w.postMessage({ id, texts });
  try {
    return await result;
  } finally {
    scheduleIdleStop();
  }
}

/** Libera o modelo imediatamente (ex.: ao desligar a IA semantica). */
export function releaseSemanticModel(): void {
  stopWorker();
}

/** Cosseno entre vetores ja normalizados (sem carregar transformers.js na thread do dock). */
export function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

/** Embedding de um texto de documento (legenda, alt, titulo). Devolve [] em caso de falha. */
export async function generateEmbeddings(text: string): Promise<number[]> {
  try {
    return (await embedBatch([PASSAGE_PREFIX + text]))[0] || [];
  } catch (error) {
    console.error('[Semantic Search] Falha ao gerar embeddings:', error);
    return [];
  }
}

export function rankResults(queryEmbedding: number[], documentEmbeddings: number[][]): number[] {
  return documentEmbeddings.map((docVector) => cosineSimilarity(queryEmbedding, docVector));
}

const EMBEDDING_CACHE_MAX = 500;
// Guarda o texto junto do vetor: quando a legenda da IA chega depois, o vetor antigo e refeito.
const embeddingCache = new Map<string, { text: string; vector: number[] }>();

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

function cacheEmbedding(key: string, text: string, vector: number[]): void {
  if (embeddingCache.size >= EMBEDDING_CACHE_MAX && !embeddingCache.has(key)) {
    const oldestKey = embeddingCache.keys().next().value;
    if (oldestKey !== undefined) embeddingCache.delete(oldestKey);
  }
  embeddingCache.set(key, { text, vector });
}

export type SearchableItem = {
  id: string | number;
  title?: string;
  alt?: string;
  aiAnalysis?: { caption?: string; tags?: string[] } | null;
};

export function documentTextOf(item: SearchableItem): string {
  return [item.aiAnalysis?.caption, item.aiAnalysis?.tags?.join(' '), item.alt, item.title]
    .filter(Boolean)
    .join(' ')
    .trim();
}

export type SemanticHit = { id: string | number; score: number; relevance: number };

/**
 * Seleciona os itens relevantes. Modelos E5 concentram o cosseno numa faixa estreita
 * (relevantes 0,78–0,90 e irrelevantes 0,70–0,86 na medicao acima), entao um limiar
 * absoluto nao separa nada: o corte e relativo a distribuicao da propria consulta
 * (media + k desvios). `relevance` (0–1) e a posicao entre a media e o melhor score —
 * o numero honesto para mostrar ao usuario, nao o cosseno cru.
 */
export function selectRelevant(scores: Array<{ id: string | number; score: number }>, k = 1): SemanticHit[] {
  if (!scores.length) return [];
  const top = Math.max(...scores.map((s) => s.score));
  if (scores.length < 4) {
    // Poucos itens: desvio-padrao instavel; mantem so os proximos do melhor.
    return scores
      .filter((s) => s.score >= top - 0.03)
      .map((s) => ({ ...s, relevance: 1 }))
      .sort((a, b) => b.score - a.score);
  }
  const mean = scores.reduce((acc, s) => acc + s.score, 0) / scores.length;
  const sd = Math.sqrt(scores.reduce((acc, s) => acc + (s.score - mean) ** 2, 0) / scores.length);
  const cut = mean + k * sd;
  const span = Math.max(top - mean, 1e-6);
  return scores
    .filter((s) => s.score >= cut)
    .map((s) => ({ ...s, relevance: Math.min(1, Math.max(0, (s.score - mean) / span)) }))
    .sort((a, b) => b.score - a.score);
}

/**
 * Busca semantica em lote sobre a midia capturada. Lanca erro se o modelo nao carregar
 * (sem rede, CSP), para a interface avisar e cair na busca por texto — nunca devolve
 * "nenhum resultado" quando na verdade o modelo falhou.
 */
export async function searchMediaSemantically(query: string, items: SearchableItem[], k = 1): Promise<SemanticHit[]> {
  const q = query.trim();
  if (!q) return [];

  const pending: Array<{ key: string; text: string }> = [];
  const docs: Array<{ id: string | number; key: string }> = [];
  for (const item of items) {
    const text = documentTextOf(item);
    if (!text) continue;
    const key = String(item.id);
    docs.push({ id: item.id, key });
    const cached = embeddingCache.get(key);
    if (!cached || cached.text !== text) pending.push({ key, text });
  }

  const [queryVec] = await embedBatch([QUERY_PREFIX + q]);
  const BATCH = 32;
  for (let i = 0; i < pending.length; i += BATCH) {
    const slice = pending.slice(i, i + BATCH);
    const vectors = await embedBatch(slice.map((p) => PASSAGE_PREFIX + p.text));
    slice.forEach((p, j) => cacheEmbedding(p.key, p.text, vectors[j]));
  }

  const scores: Array<{ id: string | number; score: number }> = [];
  for (const d of docs) {
    const vector = embeddingCache.get(d.key)?.vector;
    if (vector?.length) scores.push({ id: d.id, score: cosineSimilarity(queryVec, vector) });
  }
  return selectRelevant(scores, k);
}
