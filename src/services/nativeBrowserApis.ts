/**
 * Nexus Extractor Pro — Native Browser APIs Adapter
 * 
 * Centraliza e abstrai recursos avançados nativos do Chromium / Web Platform:
 * 1. EyeDropper API (Conta-gotas pixel-a-pixel nativo com lente de aumento)
 * 2. Chrome Built-in AI (Prompt API / Gemini Nano on-device, Translator & Summarizer)
 * 3. Web Speech API (Transcrição de voz e áudio nativa a custo zero)
 * 4. File System Access API (Exportação em lote direta para diretório do sistema)
 */

// Tipagens estendidas para APIs experimentais do Chromium
declare global {
  interface Window {
    EyeDropper?: new () => {
      open: (options?: { signal?: AbortSignal }) => Promise<{ sRGBHex: string }>;
    };
    ai?: {
      languageModel?: {
        capabilities: () => Promise<{ available: 'readily' | 'after-download' | 'no' }>;
        create: (options?: Record<string, unknown>) => Promise<{
          prompt: (text: string) => Promise<string>;
          promptStreaming?: (text: string) => AsyncIterable<string>;
          destroy: () => void;
        }>;
      };
      summarizer?: {
        capabilities: () => Promise<{ available: 'readily' | 'after-download' | 'no' }>;
        create: (options?: Record<string, unknown>) => Promise<{
          summarize: (text: string) => Promise<string>;
          destroy: () => void;
        }>;
      };
      translator?: {
        capabilities: () => Promise<{ available: 'readily' | 'after-download' | 'no' }>;
        create: (options: { sourceLanguage: string; targetLanguage: string }) => Promise<{
          translate: (text: string) => Promise<string>;
          destroy: () => void;
        }>;
      };
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    SpeechRecognition?: any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    webkitSpeechRecognition?: any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    showDirectoryPicker?: () => Promise<any>;
  }
}

export interface NativeCapabilities {
  hasEyeDropper: boolean;
  hasGeminiNano: boolean;
  hasNativeSpeechRecognition: boolean;
  hasFileSystemAccess: boolean;
  hasWebGpu: boolean;
}

/**
 * Detecta as capacidades nativas disponíveis no navegador atual
 */
export async function detectNativeCapabilities(): Promise<NativeCapabilities> {
  const hasEyeDropper = typeof window !== 'undefined' && 'EyeDropper' in window;
  const hasNativeSpeechRecognition = typeof window !== 'undefined' && 
    ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);
  const hasFileSystemAccess = typeof window !== 'undefined' && 'showDirectoryPicker' in window;
  const hasWebGpu = typeof navigator !== 'undefined' && 'gpu' in navigator;

  let hasGeminiNano = false;
  if (typeof window !== 'undefined' && window.ai?.languageModel?.capabilities) {
    try {
      const caps = await window.ai.languageModel.capabilities();
      hasGeminiNano = caps.available === 'readily' || caps.available === 'after-download';
    } catch {
      hasGeminiNano = false;
    }
  }

  return {
    hasEyeDropper,
    hasGeminiNano,
    hasNativeSpeechRecognition,
    hasFileSystemAccess,
    hasWebGpu,
  };
}

/**
 * 1. EyeDropper Nativo
 * Abre a ferramenta de lupa e conta-gotas integrada do sistema operacional
 */
export async function pickScreenColor(): Promise<string | null> {
  if (typeof window === 'undefined' || !window.EyeDropper) {
    throw new Error('EyeDropper API não suportada neste navegador.');
  }

  try {
    const eyeDropper = new window.EyeDropper();
    const result = await eyeDropper.open();
    return result.sRGBHex.toLowerCase();
  } catch (err: unknown) {
    // Usuário cancelou com ESC
    if ((err as Error)?.name === 'AbortError') {
      return null;
    }
    console.warn('[NativeBrowserApis] Falha ou cancelamento no EyeDropper:', err);
    return null;
  }
}

/**
 * 2. Chrome Built-in AI (Gemini Nano on-device)
 * Executa tarefas de prompt e raciocínio localmente a custo zero de nuvem
 */
export async function promptOnDeviceAi(promptText: string, systemInstruction?: string): Promise<string | null> {
  if (typeof window === 'undefined' || !window.ai?.languageModel?.create) {
    return null;
  }

  try {
    const session = await window.ai.languageModel.create({
      systemPrompt: systemInstruction || 'Você é um assistente pericial de análise visual e extração de mídias.'
    });
    const result = await session.prompt(promptText);
    session.destroy();
    return result;
  } catch (err) {
    console.warn('[NativeBrowserApis] Gemini Nano local indisponível:', err);
    return null;
  }
}

/**
 * 3. Web Speech API
 * Executa transcrição de áudio nativa leve usando o motor do navegador
 */
export function startNativeTranscription(
  onResult: (transcript: string, isFinal: boolean) => void,
  onError: (error: string) => void,
  lang: string = 'pt-BR'
): { stop: () => void } | null {
  if (typeof window === 'undefined') return null;

  const SpeechRecognitionClass = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognitionClass) {
    onError('Reconhecimento de fala nativo não suportado.');
    return null;
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const recognition = new (SpeechRecognitionClass as any)();
    recognition.lang = lang;
    recognition.continuous = true;
    recognition.interimResults = true;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognition.onresult = (event: any) => {
      let interim = '';
      let final = '';

      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          final += event.results[i][0].transcript;
        } else {
          interim += event.results[i][0].transcript;
        }
      }

      onResult(final || interim, Boolean(final));
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognition.onerror = (event: any) => {
      onError(event.error || 'Erro no reconhecimento');
    };

    recognition.start();

    return {
      stop: () => {
        try {
          recognition.stop();
        } catch {}
      }
    };
  } catch (err: unknown) {
    onError((err as Error)?.message || 'Falha ao iniciar SpeechRecognition');
    return null;
  }
}

/**
 * 4. File System Access API
 * Salva múltiplos arquivos diretamente em uma pasta escolhida pelo usuário
 */
export async function saveMediaBatchToLocalDirectory(
  items: Array<{ filename: string; blob: Blob }>,
  onProgress?: (current: number, total: number) => void
): Promise<{ success: boolean; count: number }> {
  if (typeof window === 'undefined' || !window.showDirectoryPicker) {
    throw new Error('File System Access API não suportada.');
  }

  try {
    const dirHandle = await window.showDirectoryPicker();
    let savedCount = 0;

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      try {
        const fileHandle = await dirHandle.getFileHandle(item.filename, { create: true });
        const writable = await fileHandle.createWritable();
        await writable.write(item.blob);
        await writable.close();
        savedCount++;
        if (onProgress) onProgress(savedCount, items.length);
      } catch (fileErr) {
        console.warn(`Falha ao gravar arquivo ${item.filename}:`, fileErr);
      }
    }

    return { success: true, count: savedCount };
  } catch (err: unknown) {
    if ((err as Error)?.name === 'AbortError') {
      return { success: false, count: 0 };
    }
    throw err;
  }
}
