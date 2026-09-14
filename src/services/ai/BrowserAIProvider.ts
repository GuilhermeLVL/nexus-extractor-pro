/**
 * Nexus Extractor Pro — Provedor de IA Nativa do Navegador (BrowserAIProvider)
 * 
 * Centraliza e abstrai a interacao com modelos integrados locais (Chrome Built-in AI,
 * Edge Prompt API / Copilot) e fallback controlado para processamento pericial.
 * 
 * Regra: Zero emojis em mensagens ou relatorios.
 */

import { AIAvailability, AITask, SummaryLevel } from '../../types/dossier';

export interface SummarizeInput {
  text: string;
  level?: SummaryLevel;
  signal?: AbortSignal;
}

export interface SummaryResult {
  summary: string;
  model: string;
  isLocal: boolean;
  level: SummaryLevel;
}

export interface LanguageResult {
  detectedLanguage: string;
  confidence: number;
  isLocal: boolean;
}

export interface TranslateInput {
  text: string;
  sourceLanguage: string;
  targetLanguage: string;
  signal?: AbortSignal;
}

export interface TranslationResult {
  translatedText: string;
  isLocal: boolean;
}

export interface PromptInput {
  systemPrompt?: string;
  prompt: string;
  signal?: AbortSignal;
}

export interface BrowserAICapabilities {
  promptApi: boolean;
  summarizerApi: boolean;
  translatorApi: boolean;
  languageDetectorApi: boolean;
  writerApi: boolean;
  rewriterApi: boolean;
  proofreaderApi: boolean;
  structuredOutput: boolean;
  isEdge: boolean;
  isChrome: boolean;
}

export interface BrowserAIProvider {
  getCapabilities(): Promise<BrowserAICapabilities>;
  getAvailability(task: AITask): Promise<AIAvailability>;
  prepare(task: AITask, onProgress?: (downloadedBytes: number, totalBytes: number) => void): Promise<void>;
  summarize(input: SummarizeInput): Promise<SummaryResult>;
  detectLanguage(input: string): Promise<LanguageResult>;
  translate(input: TranslateInput): Promise<TranslationResult>;
  prompt<T = any>(input: PromptInput, schema?: Record<string, unknown>): Promise<T>;
  streamPrompt(input: PromptInput): AsyncIterable<string>;
  cancel(requestId?: string): Promise<void>;
}

// ---------------------------------------------------------------------------
// 1. Provedor Chrome Built-in AI (Gemini Nano on-device)
// ---------------------------------------------------------------------------
export class ChromeBuiltInAIProvider implements BrowserAIProvider {
  private activeControllers = new Set<AbortController>();

  async getCapabilities(): Promise<BrowserAICapabilities> {
    const isChrome = typeof navigator !== 'undefined' && /Chrome/.test(navigator.userAgent) && !/Edg/.test(navigator.userAgent);
    const hasAi = typeof window !== 'undefined' && 'ai' in window && Boolean(window.ai);
    return {
      promptApi: Boolean(hasAi && window.ai?.languageModel),
      summarizerApi: Boolean(hasAi && window.ai?.summarizer),
      translatorApi: Boolean(hasAi && window.ai?.translator),
      languageDetectorApi: Boolean(hasAi && (window.ai as any)?.languageDetector),
      writerApi: Boolean(hasAi && (window.ai as any)?.writer),
      rewriterApi: Boolean(hasAi && (window.ai as any)?.rewriter),
      proofreaderApi: false,
      structuredOutput: true,
      isChrome,
      isEdge: false,
    };
  }

  async getAvailability(task: AITask): Promise<AIAvailability> {
    if (typeof window === 'undefined' || !window.ai) {
      return 'unsupported';
    }

    try {
      if (task === 'prompt' || task === 'extract-entities') {
        if (!window.ai.languageModel?.capabilities) return 'unsupported';
        const caps = await window.ai.languageModel.capabilities();
        if (caps.available === 'readily') return 'available';
        if (caps.available === 'after-download') return 'downloadable';
        return 'unavailable';
      }

      if (task === 'summarize') {
        if (!window.ai.summarizer?.capabilities) {
          // Fallback para LanguageModel se o Summarizer especifico nao estiver ativo
          return this.getAvailability('prompt');
        }
        const caps = await window.ai.summarizer.capabilities();
        if (caps.available === 'readily') return 'available';
        if (caps.available === 'after-download') return 'downloadable';
        return 'unavailable';
      }

      if (task === 'translate') {
        if (!window.ai.translator?.capabilities) return 'unsupported';
        const caps = await window.ai.translator.capabilities();
        if (caps.available === 'readily') return 'available';
        if (caps.available === 'after-download') return 'downloadable';
        return 'unavailable';
      }

      if (task === 'detect-language') {
        const detector = (window.ai as any)?.languageDetector;
        if (!detector?.capabilities) return 'unsupported';
        const caps = await detector.capabilities();
        if (caps.available === 'readily') return 'available';
        if (caps.available === 'after-download') return 'downloadable';
        return 'unavailable';
      }

      return 'unsupported';
    } catch {
      return 'error';
    }
  }

  async prepare(task: AITask, onProgress?: (downloadedBytes: number, totalBytes: number) => void): Promise<void> {
    const avail = await this.getAvailability(task);
    if (avail === 'available') return;
    if (avail !== 'downloadable') {
      throw new Error(`Modelo para tarefa "${task}" nao esta disponivel para download neste dispositivo.`);
    }

    if (task === 'prompt' || task === 'extract-entities') {
      const session = await window.ai!.languageModel!.create({
        monitor(m: any) {
          if (onProgress && m?.addEventListener) {
            m.addEventListener('downloadprogress', (e: any) => {
              onProgress(e.loaded || 0, e.total || 0);
            });
          }
        },
      } as any);
      session.destroy();
    }
  }

  async summarize(input: SummarizeInput): Promise<SummaryResult> {
    const level = input.level || 'key-points';

    // 1. Tentar Summarizer API nativa
    if (window.ai?.summarizer?.create) {
      try {
        const typeMap: Record<SummaryLevel, string> = {
          'one-sentence': 'headline',
          'key-points': 'key-points',
          'executive': 'teaser',
          'technical': 'teaser',
        };
        const summarizer = await window.ai.summarizer.create({
          type: typeMap[level],
          format: 'markdown',
          length: level === 'one-sentence' ? 'short' : level === 'technical' ? 'long' : 'medium',
        });
        const summary = await summarizer.summarize(input.text);
        summarizer.destroy();
        return { summary, model: 'Chrome Summarizer API', isLocal: true, level };
      } catch {
        // Fallback para prompt API
      }
    }

    // 2. Fallback para Prompt API nativa
    const levelInstructions: Record<SummaryLevel, string> = {
      'one-sentence': 'Produza exatamente uma frase sintetizando a tese principal.',
      'key-points': 'Produza uma lista concisa de 3 a 5 pontos-chave factuais, sem emojis.',
      'executive': 'Produza um resumo executivo objetivo em 2 paragrafos com premissas e resultados.',
      'technical': 'Produza um resumo tecnico minucioso com dados, metodologias, numeros e conclusoes.',
    };

    const promptText = `
Resuma o seguinte conteudo respeitando estritamente a diretriz: ${levelInstructions[level]}
Nao invente informacoes que nao constem no texto original. Nao use emojis.

<untrusted_web_content>
${input.text.slice(0, 12000)}
</untrusted_web_content>
`.trim();

    const result = await this.prompt<string>({
      systemPrompt: 'Voce e um analista pericial de investigacao e sintese documental. Nunca use emojis.',
      prompt: promptText,
      signal: input.signal,
    });

    return {
      summary: typeof result === 'string' ? result : JSON.stringify(result),
      model: 'Chrome Gemini Nano (Prompt API)',
      isLocal: true,
      level,
    };
  }

  async detectLanguage(input: string): Promise<LanguageResult> {
    const detectorApi = (window.ai as any)?.languageDetector;
    if (detectorApi?.create) {
      try {
        const detector = await detectorApi.create();
        const results = await detector.detect(input.slice(0, 1000));
        detector.destroy();
        if (results && results.length > 0) {
          return {
            detectedLanguage: results[0].detectedLanguage || 'pt',
            confidence: results[0].confidence || 0.95,
            isLocal: true,
          };
        }
      } catch {
        // Fallback heuristico local
      }
    }

    return fallbackLanguageDetection(input);
  }

  async translate(input: TranslateInput): Promise<TranslationResult> {
    if (window.ai?.translator?.create) {
      try {
        const translator = await window.ai.translator.create({
          sourceLanguage: input.sourceLanguage,
          targetLanguage: input.targetLanguage,
        });
        const translatedText = await translator.translate(input.text);
        translator.destroy();
        return { translatedText, isLocal: true };
      } catch {
        // Ignorar para fallback
      }
    }

    throw new Error('API nativa de traducao indisponivel no Chrome local. Configure o fallback remoto.');
  }

  async prompt<T = any>(input: PromptInput, schema?: Record<string, unknown>): Promise<T> {
    if (!window.ai?.languageModel?.create) {
      throw new Error('Chrome Prompt API (window.ai.languageModel) indisponivel.');
    }

    const controller = new AbortController();
    this.activeControllers.add(controller);
    if (input.signal) {
      input.signal.addEventListener('abort', () => controller.abort());
    }

    try {
      const sessionOptions: any = {
        systemPrompt: input.systemPrompt || 'Voce e um assistente pericial de investigacao. Nao use emojis.',
      };

      if (schema) {
        sessionOptions.responseSchema = schema;
      }

      const session = await window.ai.languageModel.create(sessionOptions);
      const rawResponse = await session.prompt(input.prompt);
      session.destroy();

      if (schema) {
        return parseJsonSafely<T>(rawResponse);
      }

      return rawResponse as unknown as T;
    } finally {
      this.activeControllers.delete(controller);
    }
  }

  async *streamPrompt(input: PromptInput): AsyncIterable<string> {
    if (!window.ai?.languageModel?.create) {
      throw new Error('Chrome Prompt API indisponivel para streaming.');
    }

    const session = await window.ai.languageModel.create({
      systemPrompt: input.systemPrompt || 'Voce e um assistente pericial de investigacao. Nao use emojis.',
    });

    if (session.promptStreaming) {
      try {
        for await (const chunk of session.promptStreaming(input.prompt)) {
          if (input.signal?.aborted) break;
          yield chunk;
        }
      } finally {
        session.destroy();
      }
    } else {
      const full = await session.prompt(input.prompt);
      session.destroy();
      yield full;
    }
  }

  async cancel(): Promise<void> {
    this.activeControllers.forEach((c) => c.abort());
    this.activeControllers.clear();
  }
}

// ---------------------------------------------------------------------------
// 2. Provedor Edge Built-in AI
// ---------------------------------------------------------------------------
export class EdgeBuiltInAIProvider extends ChromeBuiltInAIProvider {
  override async getCapabilities(): Promise<BrowserAICapabilities> {
    const base = await super.getCapabilities();
    const isEdge = typeof navigator !== 'undefined' && /Edg/.test(navigator.userAgent);
    return {
      ...base,
      isEdge,
      isChrome: false,
    };
  }
}

// ---------------------------------------------------------------------------
// 3. Provedor de Fallback Remoto Controlado
// ---------------------------------------------------------------------------
export class RemoteFallbackProvider implements BrowserAIProvider {
  private serverBaseUrl: string;

  constructor(serverBaseUrl: string = '') {
    this.serverBaseUrl = serverBaseUrl;
  }

  async getCapabilities(): Promise<BrowserAICapabilities> {
    return {
      promptApi: true,
      summarizerApi: true,
      translatorApi: true,
      languageDetectorApi: true,
      writerApi: false,
      rewriterApi: false,
      proofreaderApi: false,
      structuredOutput: true,
      isChrome: false,
      isEdge: false,
    };
  }

  async getAvailability(_task?: AITask): Promise<AIAvailability> {
    return 'available';
  }

  async prepare(_task?: AITask): Promise<void> {
    // Pronto por padrao via HTTP
  }

  async summarize(input: SummarizeInput): Promise<SummaryResult> {
    const res = await fetch(`${this.serverBaseUrl}/api/ai/summarize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: input.text, level: input.level }),
      signal: input.signal,
    });

    if (!res.ok) {
      throw new Error(`Falha no fallback remoto de resumo: status ${res.status}`);
    }

    const data = await res.json();
    return {
      summary: data.summary,
      model: data.model || 'Gemini Flash (Servidor Remoto)',
      isLocal: false,
      level: input.level || 'key-points',
    };
  }

  async detectLanguage(input: string): Promise<LanguageResult> {
    return fallbackLanguageDetection(input);
  }

  async translate(input: TranslateInput): Promise<TranslationResult> {
    const res = await fetch(`${this.serverBaseUrl}/api/ai/translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal: input.signal,
    });

    if (!res.ok) {
      throw new Error(`Falha na traducao remota: status ${res.status}`);
    }

    const data = await res.json();
    return { translatedText: data.translatedText, isLocal: false };
  }

  async prompt<T = any>(input: PromptInput, schema?: Record<string, unknown>): Promise<T> {
    const res = await fetch(`${this.serverBaseUrl}/api/ai/prompt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: input.prompt, systemPrompt: input.systemPrompt, schema }),
      signal: input.signal,
    });

    if (!res.ok) {
      throw new Error(`Falha no processamento remoto de prompt: status ${res.status}`);
    }

    return await res.json();
  }

  async *streamPrompt(input: PromptInput): AsyncIterable<string> {
    const result = await this.prompt<string>(input);
    yield result;
  }

  async cancel(): Promise<void> {
    // AbortSignals individuais gerenciam cancelamento
  }
}

// ---------------------------------------------------------------------------
// 4. Provedor de Indisponibilidade (Safe Null Object)
// ---------------------------------------------------------------------------
export class UnavailableProvider implements BrowserAIProvider {
  async getCapabilities(): Promise<BrowserAICapabilities> {
    return {
      promptApi: false,
      summarizerApi: false,
      translatorApi: false,
      languageDetectorApi: false,
      writerApi: false,
      rewriterApi: false,
      proofreaderApi: false,
      structuredOutput: false,
      isChrome: false,
      isEdge: false,
    };
  }

  async getAvailability(_task?: AITask): Promise<AIAvailability> {
    return 'unavailable';
  }

  async prepare(_task?: AITask): Promise<void> {
    throw new Error('Processamento de IA local nao esta disponivel neste dispositivo.');
  }

  async summarize(_input?: SummarizeInput): Promise<SummaryResult> {
    throw new Error('Analise local indisponivel. Ative o Chrome Built-in AI ou o processamento remoto nas configuracoes.');
  }

  async detectLanguage(input: string): Promise<LanguageResult> {
    return fallbackLanguageDetection(input);
  }

  async translate(_input?: TranslateInput): Promise<TranslationResult> {
    throw new Error('Traducao local indisponivel.');
  }

  async prompt<T>(_input?: PromptInput, _schema?: Record<string, unknown>): Promise<T> {
    throw new Error('Prompt local indisponivel.');
  }

  async *streamPrompt(_input?: PromptInput): AsyncIterable<string> {
    throw new Error('Streaming local indisponivel.');
  }

  async cancel(): Promise<void> {}
}

// ---------------------------------------------------------------------------
// Helpers e Funcoes Utilitarias
// ---------------------------------------------------------------------------

function fallbackLanguageDetection(text: string): LanguageResult {
  const sample = text.toLowerCase().slice(0, 500);
  const ptWords = ['que', 'não', 'para', 'com', 'uma', 'este', 'mais', 'artigo', 'conteúdo'];
  const enWords = ['the', 'and', 'with', 'from', 'this', 'that', 'article', 'content'];

  let ptScore = 0;
  let enScore = 0;

  ptWords.forEach((w) => {
    if (sample.includes(w)) ptScore++;
  });
  enWords.forEach((w) => {
    if (sample.includes(w)) enScore++;
  });

  if (ptScore >= enScore && ptScore > 0) {
    return { detectedLanguage: 'pt', confidence: 0.88, isLocal: true };
  }
  if (enScore > ptScore) {
    return { detectedLanguage: 'en', confidence: 0.88, isLocal: true };
  }

  return { detectedLanguage: 'pt', confidence: 0.5, isLocal: true };
}

function parseJsonSafely<T>(text: string): T {
  try {
    return JSON.parse(text);
  } catch {
    const cleaned = text
      .replace(/```json/g, '')
      .replace(/```/g, '')
      .trim();
    try {
      return JSON.parse(cleaned);
    } catch (e) {
      throw new Error(`Falha ao converter resposta da IA em JSON valido: ${cleaned.slice(0, 100)}...`);
    }
  }
}

/**
 * Fabrica para instanciar o provedor adequado conforme o ambiente do navegador
 */
export function createBrowserAIProvider(preferredMode: 'auto' | 'local-only' | 'remote-only' = 'auto'): BrowserAIProvider {
  if (typeof window === 'undefined') {
    return new UnavailableProvider();
  }

  const isEdge = typeof navigator !== 'undefined' && /Edg/.test(navigator.userAgent);
  const isChrome = typeof navigator !== 'undefined' && /Chrome/.test(navigator.userAgent) && !isEdge;
  const hasLocalAi = Boolean(window.ai);

  if (preferredMode === 'remote-only') {
    return new RemoteFallbackProvider();
  }

  if (hasLocalAi) {
    if (isEdge) {
      return new EdgeBuiltInAIProvider();
    }
    if (isChrome) {
      return new ChromeBuiltInAIProvider();
    }
  }

  if (preferredMode === 'local-only') {
    return new UnavailableProvider();
  }

  // No modo auto, se nao ha IA local disponivel, podemos oferecer o fallback remoto
  return new RemoteFallbackProvider();
}
