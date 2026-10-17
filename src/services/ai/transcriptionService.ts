/**
 * Bridge de comunicação com o Worker de transcrição (Whisper tiny, ONNX, local no navegador).
 * Mesmo padrão de visionService.ts (removeBackground) — mantém a main thread livre.
 *
 * Relatório 02 §6/item disruptivo 1: hoje áudio só existe como subproduto da captura de vídeo;
 * isto cobre a lacuna de transcrição, sem nenhuma chamada de rede em inferência (padrão do
 * produto), rodando por cima do que já foi extraído (vídeo/áudio) ou capturado via tabCapture.
 *
 * A decodificação do áudio roda AQUI (main thread), não no worker: workers dedicados não têm
 * `AudioContext` (só existe em `Window`), e o `load_audio` do @huggingface/transformers precisa
 * dele — confirmado tentando rodar dentro do worker (erro real: "AudioContext is not available
 * in your environment"). O worker recebe só as amostras PCM já prontas (Float32Array, 16 kHz).
 */

let transcriptionWorker: Worker | null = null;
let currentId = 0;

export interface TranscriptionResult {
  text: string;
  chunks?: Array<{ text: string; timestamp: [number, number | null] }>;
}

export type TranscriptionProgress = {
  status: 'loading' | 'processing' | 'complete' | 'error';
  message?: string;
  result?: TranscriptionResult;
  error?: string;
};

const WHISPER_SAMPLE_RATE = 16000;

/** Baixa e decodifica `url` para PCM mono Float32Array a 16 kHz (o que o Whisper espera). */
async function decodeAudioToFloat32(url: string): Promise<Float32Array> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Não foi possível baixar o áudio (HTTP ${response.status}).`);
  const arrayBuffer = await response.arrayBuffer();

  const AudioContextCtor = (window as any).AudioContext || (window as any).webkitAudioContext;
  const decodingContext = new AudioContextCtor();
  let audioBuffer: AudioBuffer;
  try {
    audioBuffer = await decodingContext.decodeAudioData(arrayBuffer);
  } finally {
    await decodingContext.close().catch(() => {});
  }

  if (audioBuffer.sampleRate === WHISPER_SAMPLE_RATE && audioBuffer.numberOfChannels === 1) {
    return audioBuffer.getChannelData(0);
  }

  // Mixa para mono (media simples dos canais) antes de reamostrar.
  let monoData: Float32Array;
  if (audioBuffer.numberOfChannels === 1) {
    monoData = audioBuffer.getChannelData(0);
  } else {
    monoData = new Float32Array(audioBuffer.length);
    for (let ch = 0; ch < audioBuffer.numberOfChannels; ch++) {
      const chData = audioBuffer.getChannelData(ch);
      for (let i = 0; i < chData.length; i++) monoData[i] += chData[i] / audioBuffer.numberOfChannels;
    }
  }

  // OfflineAudioContext reamostra de verdade (nao e so interpolacao linear) ao renderizar
  // no sample rate alvo.
  const offlineCtx = new OfflineAudioContext(1, Math.ceil((monoData.length / audioBuffer.sampleRate) * WHISPER_SAMPLE_RATE), WHISPER_SAMPLE_RATE);
  const monoBuffer = offlineCtx.createBuffer(1, monoData.length, audioBuffer.sampleRate);
  monoBuffer.copyToChannel(monoData, 0);
  const source = offlineCtx.createBufferSource();
  source.buffer = monoBuffer;
  source.connect(offlineCtx.destination);
  source.start();
  const rendered = await offlineCtx.startRendering();
  return rendered.getChannelData(0);
}

// Whisper ocupa centenas de MB: encerra o worker apos inatividade para devolver a memoria
const TRANSCRIPTION_IDLE_MS = 60_000;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
let activeTasks = 0;

function scheduleIdleStop() {
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (activeTasks === 0 && transcriptionWorker) {
      transcriptionWorker.terminate();
      transcriptionWorker = null;
    }
  }, TRANSCRIPTION_IDLE_MS);
}

function getWorker(): Worker {
  if (!transcriptionWorker) {
    transcriptionWorker = new Worker(new URL('../../workers/transcriptionWorker.ts', import.meta.url), {
      type: 'module',
    });
  }
  return transcriptionWorker;
}

/**
 * Transcreve um áudio/vídeo (URL http(s), blob: ou data:) localmente, via Whisper tiny.
 * @param audioUrl URL do áudio/vídeo a transcrever.
 * @param onProgress Callback opcional para status de carregamento/processamento.
 * @param language Código de idioma opcional (ex.: "portuguese"); sem isso, detecta automaticamente.
 */
export async function transcribeAudio(
  audioUrl: string,
  onProgress?: (msg: string) => void,
  language?: string
): Promise<TranscriptionResult> {
  onProgress?.('Baixando e decodificando áudio...');
  const samples = await decodeAudioToFloat32(audioUrl);
  const buffer = samples.buffer.slice(samples.byteOffset, samples.byteOffset + samples.byteLength);

  return new Promise((resolve, reject) => {
    const worker = getWorker();
    const taskId = ++currentId;
    activeTasks++;
    const finish = () => {
      activeTasks = Math.max(0, activeTasks - 1);
      scheduleIdleStop();
    };

    const handleMessage = (e: MessageEvent) => {
      const data: TranscriptionProgress & { id: number } = e.data;
      if (data.id !== taskId) return;

      if (data.status === 'loading' || data.status === 'processing') {
        if (onProgress && data.message) onProgress(data.message);
      } else if (data.status === 'complete') {
        worker.removeEventListener('message', handleMessage);
        finish();
        resolve(data.result!);
      } else if (data.status === 'error') {
        worker.removeEventListener('message', handleMessage);
        finish();
        reject(new Error(data.error));
      }
    };

    worker.addEventListener('message', handleMessage);
    worker.postMessage({ id: taskId, audioSamples: buffer, language }, [buffer]);
  });
}
