/**
 * Descoberta do Ollama local (https://ollama.com): lista os modelos instalados e escolhe o
 * melhor de texto e o melhor de visao por ordem de preferencia. As chamadas em si passam
 * pelo gateway de LLM (src/services/llm, provider ollama-ai-provider-v2 do AI SDK).
 * OLLAMA_MODEL / OLLAMA_VISION_MODEL sobrepoem a escolha.
 */

/** Preferencia de modelos (prefixo do nome no Ollama). Primeiro instalado vence. */
export const TEXT_MODEL_PREFERENCE = ["qwen3", "qwen2.5", "gemma3", "llama3.1", "llama3.2", "mistral", "llama3"];
export const VISION_MODEL_PREFERENCE = ["qwen3-vl", "qwen2.5vl", "gemma3", "minicpm-v", "llama3.2-vision", "llava", "moondream"];

/** Modelos que nunca devem ser usados para gerar texto (embeddings). */
const NON_GENERATIVE = /embed|bge|minilm|e5-/i;

export function pickModel(installed: string[], preference: string[]): string | null {
  const usable = installed.filter((m) => !NON_GENERATIVE.test(m));
  for (const prefix of preference) {
    const hit = usable.find((m) => m === prefix || m.startsWith(`${prefix}:`) || m.startsWith(`${prefix}-`));
    if (hit) return hit;
  }
  return null;
}

export interface OllamaModels {
  host: string;
  textModel: string | null;
  visionModel: string | null;
  installed: string[];
}

export interface OllamaOptions {
  host?: string;
  textModel?: string;
  visionModel?: string;
  fetchImpl?: typeof fetch;
}

const DEFAULT_HOST = "http://127.0.0.1:11434";

/** Lista os modelos instalados. Devolve null se o Ollama nao responder. */
export async function detectOllama(opts: OllamaOptions = {}): Promise<OllamaModels | null> {
  const host = (opts.host || DEFAULT_HOST).replace(/\/$/, "");
  const fetchImpl = opts.fetchImpl || fetch;
  try {
    const resp = await fetchImpl(`${host}/api/tags`, { signal: AbortSignal.timeout(1500) });
    if (!resp.ok) return null;
    const data: any = await resp.json();
    const installed: string[] = Array.isArray(data?.models) ? data.models.map((m: any) => String(m.name || m.model)) : [];
    return {
      host,
      installed,
      textModel: opts.textModel || pickModel(installed, TEXT_MODEL_PREFERENCE),
      visionModel: opts.visionModel || pickModel(installed, VISION_MODEL_PREFERENCE),
    };
  } catch {
    return null;
  }
}
