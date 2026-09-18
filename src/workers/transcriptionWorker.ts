// Mesmo padrao de visionWorker.ts: workers dedicados nao recebem o global `chrome` automaticamente,
// e o @huggingface/transformers usa isso para decidir que esta numa extensao e evitar um wrapper
// via blob: ao carregar o WASM do ONNX Runtime (rejeitado pelo CSP de extensao MV3).
if (typeof (self as any).chrome === 'undefined' && self.location.protocol === 'chrome-extension:') {
    const extensionId = self.location.hostname;
    (self as any).chrome = {
        runtime: {
            id: extensionId,
            getURL: (path: string) => new URL(path, `chrome-extension://${extensionId}/`).toString(),
        },
    };
}

const transformersReady = import('@huggingface/transformers').then((mod) => {
    mod.env.allowLocalModels = true;
    mod.env.backends.onnx.wasm.numThreads = 1;
    const chromeRuntime = (self as any).chrome?.runtime;
    if (typeof chromeRuntime?.getURL === 'function') {
        mod.env.backends.onnx.wasm.wasmPaths = chromeRuntime.getURL('assets/');
    }
    return mod;
});

let transcriptionPipeline: any = null;

/**
 * Xenova/whisper-tiny (multilingue, MIT) em vez de whisper-tiny.en: a UI e o publico deste
 * projeto sao PT-BR, um modelo so-ingles transcreveria fala em portugues como ruido/lixo.
 */
async function loadPipeline() {
    if (!transcriptionPipeline) {
        self.postMessage({ status: 'loading', message: 'Baixando modelo de IA para transcrição (Whisper tiny)...' });
        const { pipeline } = await transformersReady;
        transcriptionPipeline = await pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny', { dtype: 'q8' });
    }
    return transcriptionPipeline;
}

self.addEventListener('message', async (e: MessageEvent) => {
    const { id, audioSamples, language } = e.data;

    if (!audioSamples) {
        self.postMessage({ id, status: 'error', error: 'Áudio não fornecido' });
        return;
    }

    try {
        const pipe = await loadPipeline();
        self.postMessage({ id, status: 'processing', message: 'Transcrevendo áudio...' });

        // Amostras PCM (Float32Array, 16 kHz mono) ja decodificadas na main thread — workers
        // dedicados nao tem AudioContext (so existe em Window), entao load_audio()/pipe(url)
        // nao funcionam aqui dentro; ver transcriptionService.ts (decodeAudioToFloat32).
        const samples = new Float32Array(audioSamples);
        // task:'transcribe' (nao 'translate') preserva o idioma original; language opcional
        // evita a deteccao automatica quando o chamador ja sabe o idioma (mais rapido e preciso).
        const output = await pipe(samples, {
            language: language || undefined,
            task: 'transcribe',
            chunk_length_s: 30,
            stride_length_s: 5,
        });

        const result = Array.isArray(output) ? output[0] : output;
        self.postMessage({
            id,
            status: 'complete',
            result: {
                text: result?.text?.trim() || '',
                chunks: result?.chunks || undefined,
            },
        });
    } catch (error: any) {
        self.postMessage({ id, status: 'error', error: toFriendlyErrorMessage(error) });
    }
});

function toFriendlyErrorMessage(error: any): string {
    const raw = String(error?.message || error || '');
    const looksLikeNetworkFailure = /fetch|network|failed to fetch|ENOTFOUND|ECONNREFUSED|NetworkError|Load failed/i.test(raw);
    if (looksLikeNetworkFailure) {
        return 'Não foi possível baixar o modelo de IA ou o áudio. Verifique sua conexão com a internet e tente novamente.';
    }
    return raw || 'Falha desconhecida ao transcrever o áudio.';
}
