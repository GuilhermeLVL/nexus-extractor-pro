// Workers dedicados (diferente da service worker da extensão) não recebem o global `chrome`
// automaticamente. O @huggingface/transformers usa `typeof chrome.runtime.id === 'string'`
// para decidir que está numa extensão e evitar um wrapper via URL blob: ao carregar o WASM do
// ONNX Runtime — sem isso, ele cria esse wrapper, e o CSP de extensão (MV3) rejeita "blob:" em
// script-src. Preenchemos o mínimo necessário com o valor real (o próprio ID da extensão, que o
// worker já conhece via self.location), antes do import, para a detecção funcionar de verdade.
if (typeof (self as any).chrome === 'undefined' && self.location.protocol === 'chrome-extension:') {
    const extensionId = self.location.hostname;
    (self as any).chrome = {
        runtime: {
            id: extensionId,
            getURL: (path: string) => new URL(path, `chrome-extension://${extensionId}/`).toString(),
        },
    };
}

// import() dinâmico (em vez de estático) para que o polyfill do `chrome` acima já esteja no lugar
// antes de @huggingface/transformers avaliar sua checagem de ambiente.
const transformersReady = import('@huggingface/transformers').then((mod) => {
    // Configura o ambiente para preferir execução local e habilitar WebGPU se disponível.
    mod.env.allowLocalModels = true;
    // Na web, os modelos podem ser baixados do hub da HuggingFace automaticamente, ou você
    // pode baixar os .onnx no projeto e setar env.localModelPath. Para o PoC, usamos o hub.

    // Força o WASM do ONNX Runtime a rodar single-thread (sem worker de threads extra).
    mod.env.backends.onnx.wasm.numThreads = 1;
    // Sem isso, o ONNX Runtime tenta baixar o .wasm/.mjs de um CDN remoto (cdn.jsdelivr.net),
    // que o CSP de extensão bloqueia; aponta para os arquivos já empacotados em extension/assets.
    const chromeRuntime = (self as any).chrome?.runtime;
    if (typeof chromeRuntime?.getURL === 'function') {
        mod.env.backends.onnx.wasm.wasmPaths = chromeRuntime.getURL('assets/');
    }
    return mod;
});

let segmentationPipeline: any = null;

/**
 * Singleton para garantir que o modelo gigante seja carregado apenas uma vez.
 */
async function loadPipeline() {
    if (!segmentationPipeline) {
        // Envia mensagem ao frontend avisando que o modelo está carregando
        self.postMessage({ status: 'loading', message: 'Baixando modelo de IA para remoção de fundo...' });

        const { pipeline } = await transformersReady;
        // onnx-community/BEN2-ONNX: MIT, propósito geral (não é específico para retratos),
        // ao contrário do RMBG-1.4 (licença não-comercial) e do modnet (só retrato humano).
        segmentationPipeline = await pipeline('background-removal', 'onnx-community/BEN2-ONNX');
    }
    return segmentationPipeline;
}

// O worker escuta mensagens da main thread (Frontend/React)
self.addEventListener('message', async (e: MessageEvent) => {
    const { id, imageUrl } = e.data;
    
    if (!imageUrl) {
        self.postMessage({ id, status: 'error', error: 'Imagem não fornecida' });
        return;
    }

    try {
        const pipe = await loadPipeline();
        const { RawImage } = await transformersReady;

        self.postMessage({ id, status: 'processing', message: 'Processando imagem...' });

        // 1. Carrega a imagem da URL ou do arquivo local
        const image = await RawImage.fromURL(imageUrl);

        // 2. O pipeline 'background-removal' já devolve a imagem RGBA final (fundo removido,
        // canal alfa transparente), não uma máscara separada para compor manualmente.
        const result = await pipe(image);

        // 3. Obtém a imagem processada
        const transparentImageObj = Array.isArray(result) ? result[0] : result;
        
        // 4. Cria representação serializável para a main thread
        let dataUrl = '';
        if (typeof OffscreenCanvas !== 'undefined' && transparentImageObj.width && transparentImageObj.height) {
          try {
            const oc = new OffscreenCanvas(transparentImageObj.width, transparentImageObj.height);
            const octx = oc.getContext('2d');
            if (octx && transparentImageObj.data) {
              const clamped = new Uint8ClampedArray(transparentImageObj.data.buffer || transparentImageObj.data);
              const imgData = new ImageData(clamped, transparentImageObj.width, transparentImageObj.height);
              octx.putImageData(imgData, 0, 0);
              const blob = await oc.convertToBlob({ type: 'image/png' });
              const arrayBuf = await blob.arrayBuffer();
              const bytes = new Uint8Array(arrayBuf);
              let binary = '';
              const chunkSize = 8192;
              for (let i = 0; i < bytes.length; i += chunkSize) {
                binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunkSize)));
              }
              dataUrl = `data:image/png;base64,${btoa(binary)}`;
            }
          } catch (e) {
            console.warn('[Vision Worker] Falha ao converter OffscreenCanvas:', e);
          }
        }

        self.postMessage({
            id,
            status: 'complete',
            result: {
              dataUrl,
              width: transparentImageObj.width,
              height: transparentImageObj.height
            }
        });
    } catch (error: any) {
        self.postMessage({ id, status: 'error', error: toFriendlyErrorMessage(error) });
    }
});

/**
 * Traduz erros crus (fetch/rede/ONNX) para uma mensagem legível em PT-BR,
 * seguindo o padrão de falha honesta do BrowserAIProvider (nunca expor stack trace ao usuário).
 */
function toFriendlyErrorMessage(error: any): string {
    const raw = String(error?.message || error || '');
    const looksLikeNetworkFailure = /fetch|network|failed to fetch|ENOTFOUND|ECONNREFUSED|NetworkError|Load failed/i.test(raw);
    if (looksLikeNetworkFailure) {
        return 'Não foi possível baixar o modelo de IA. Verifique sua conexão com a internet e tente novamente.';
    }
    return raw || 'Falha desconhecida ao processar a imagem.';
}
