# Auditoria e Arquitetura do Provedor de IA (BrowserAIProvider)

## 1. Contrato de Interface Unificada

Para evitar chamadas dispersas e despadronizadas a APIs experimentais, o modulo de IA deve ser regido pela interface TypeScript:

```ts
export type AIAvailability =
  | "available"
  | "downloadable"
  | "downloading"
  | "unavailable"
  | "unsupported"
  | "error";

export type AITask =
  | "prompt"
  | "summarize"
  | "translate"
  | "detect-language"
  | "extract-entities";

export interface SummarizeInput {
  text: string;
  type?: "tl;dr" | "key-points" | "teaser" | "headline";
  format?: "plain-text" | "markdown";
  length?: "short" | "medium" | "long";
  signal?: AbortSignal;
}

export interface SummaryResult {
  summary: string;
  model: string;
  isLocal: boolean;
}

export interface LanguageResult {
  detectedLanguage: string;
  confidence: number;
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

export interface BrowserAIProvider {
  getCapabilities(): Promise<Record<string, boolean>>;
  getAvailability(task: AITask): Promise<AIAvailability>;
  prepare(task: AITask, onProgress?: (downloadedBytes: number, totalBytes: number) => void): Promise<void>;
  summarize(input: SummarizeInput): Promise<SummaryResult>;
  detectLanguage(input: string): Promise<LanguageResult>;
  translate(input: TranslateInput): Promise<TranslationResult>;
  prompt<T>(input: PromptInput, schema?: Record<string, unknown>): Promise<T>;
  streamPrompt(input: PromptInput): AsyncIterable<string>;
  cancel(requestId: string): Promise<void>;
}
```

## 2. Especializacoes de Provedores

1. **ChromeBuiltInAIProvider:** Conecta com `window.ai.languageModel`, `window.ai.summarizer`, `window.ai.translator` e `window.ai.languageDetector`. Monitora eventos de progresso de download e sessao de modelo.
2. **EdgeBuiltInAIProvider:** Conecta com os subsistemas nativos do Microsoft Edge 148+ no Windows com integracao direta ao subsistema do sistema operacional.
3. **RemoteFallbackProvider:** Utilizado estritamente quando autorizado pelo usuario nas configuracoes. Envia o texto limpo para processamento em servidor com telemetria de latencia e custos.
4. **UnavailableProvider:** Implementacao segura que nao falha silenciosamente. Retorna informacoes descritivas e orienta o usuario sobre requisitos de sistema e passos para ativacao das flags.
