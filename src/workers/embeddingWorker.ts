/**
 * Worker da busca semantica: gera embeddings (Xenova/multilingual-e5-small) fora da thread do
 * dock. Motivo (crash real em 2026-09-23): rodando no dock, o modelo travava a interface por
 * ~2,5 s e segurava ~700 MB para sempre; sob pouca memoria o processo da extensao morria com
 * OOM (0xE0000008) e o painel inteiro parava. Aqui o peso fica num worker que o dock encerra
 * apos inatividade (semanticSearch.ts), devolvendo toda a memoria.
 */

// Mesmo polyfill do visionWorker: workers dedicados nao recebem `chrome`, e sem ele o
// transformers.js tenta um wrapper blob: que o CSP da extensao (MV3) bloqueia.
if (typeof (self as any).chrome === 'undefined' && self.location.protocol === 'chrome-extension:') {
  const extensionId = self.location.hostname;
  (self as any).chrome = {
    runtime: {
      id: extensionId,
      getURL: (path: string) => new URL(path, `chrome-extension://${extensionId}/`).toString(),
    },
  };
}

const MODEL_ID = 'Xenova/multilingual-e5-small';

const transformersReady = import('@huggingface/transformers').then((mod) => {
  mod.env.backends.onnx.wasm.numThreads = 1;
  const chromeRuntime = (self as any).chrome?.runtime;
  if (typeof chromeRuntime?.getURL === 'function') {
    mod.env.backends.onnx.wasm.wasmPaths = chromeRuntime.getURL('assets/');
  }
  return mod;
});

let extractorPromise: Promise<any> | null = null;

function loadExtractor() {
  if (!extractorPromise) {
    extractorPromise = transformersReady.then(({ pipeline }) => pipeline('feature-extraction', MODEL_ID, { dtype: 'q8' }));
    extractorPromise.catch(() => {
      extractorPromise = null;
    });
  }
  return extractorPromise;
}

self.addEventListener('message', async (e: MessageEvent) => {
  const { id, texts } = e.data || {};
  if (!Array.isArray(texts)) {
    self.postMessage({ id, ok: false, error: 'Nenhum texto enviado' });
    return;
  }
  try {
    const extractor = await loadExtractor();
    const vectors: number[][] = [];
    // Lotes pequenos: limita o pico de memoria da inferencia
    for (let i = 0; i < texts.length; i += 16) {
      const out = await extractor(texts.slice(i, i + 16), { pooling: 'mean', normalize: true });
      vectors.push(...(out.tolist() as number[][]));
      out.dispose?.();
    }
    self.postMessage({ id, ok: true, vectors });
  } catch (err: any) {
    self.postMessage({ id, ok: false, error: String(err?.message || err) });
  }
});
