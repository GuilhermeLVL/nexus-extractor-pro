/**
 * Catalogo de modelos e roteamento por tarefa: do mais barato adequado para o mais caro.
 *
 * Precos (USD por 1M tokens, entrada/saida) e limites conferidos em 2026-09-23:
 * - Groq (groq.com/pricing; limites medidos nos cabecalhos x-ratelimit da conta: 1.000
 *   requisicoes/dia e 8.000 tokens/min por modelo no plano gratuito):
 *   gpt-oss-20b 0,075/0,30 · gpt-oss-120b 0,15/0,60 · qwen3.8-27b 0,80/4,00 (preview,
 *   unico com visao; 1.000 tokens de saida/min).
 *   Structured outputs estritos so nos gpt-oss (console.groq.com/docs/structured-outputs).
 * - Gemini Flash-Lite: plano gratuito do AI Studio (limites por conta; no plano gratuito
 *   o Google pode usar os dados para melhorar produtos). Preco pago nao fixado aqui.
 * - Ollama: local, custo zero, nada sai da maquina.
 */

export type ProviderId = 'groq' | 'google' | 'ollama' | 'openrouter';
/** `free-light`: so modelos gratuitos e leves (AI_MODEL_POLICY). */
export type ModelPolicy = 'any' | 'free-light';
export type LlmTask = 'summarize' | 'translate' | 'prompt' | 'image-analysis' | 'dossier';

export interface ModelEntry {
  /** `provider:modelo`, usado em logs, traces e respostas. */
  id: string;
  provider: ProviderId;
  model: string;
  vision: boolean;
  /** Decodificacao restrita ao JSON Schema garantida pelo provedor. */
  strictJson: boolean;
  /** USD por 1M tokens; null = gratuito/desconhecido. */
  price: { input: number; output: number } | null;
  /** Teto de tokens de saida por chamada (limites por minuto do plano gratuito). */
  maxOutputTokens?: number;
  note?: string;
  /** Sem custo por token (plano gratuito do provedor ou modelo local). */
  free?: boolean;
  /** Modelo pequeno/rapido (poucos bilhoes de parametros ativos). */
  light?: boolean;
}

export function groqModels(env: Record<string, string | undefined>): ModelEntry[] {
  const text = env.GROQ_MODEL || 'openai/gpt-oss-20b';
  const textFallback = 'openai/gpt-oss-120b';
  const vision = env.GROQ_VISION_MODEL || 'qwen/qwen3.8-27b';
  const price: Record<string, { input: number; output: number }> = {
    'openai/gpt-oss-20b': { input: 0.075, output: 0.3 },
    'openai/gpt-oss-120b': { input: 0.15, output: 0.6 },
    'qwen/qwen3.8-27b': { input: 0.8, output: 4.0 },
  };
  const entry = (model: string, isVision: boolean): ModelEntry => ({
    id: `groq:${model}`,
    provider: 'groq',
    model,
    vision: isVision,
    strictJson: /gpt-oss/.test(model),
    price: price[model] ?? null,
    maxOutputTokens: isVision ? 900 : 2048,
    note: isVision ? 'preview; limite de 1.000 tokens de saida/min no plano gratuito' : undefined,
    free: false,
    light: model === 'openai/gpt-oss-20b',
  });
  const list = [entry(text, false)];
  if (textFallback !== text) list.push(entry(textFallback, false));
  list.push(entry(vision, true));
  return list;
}

export function googleModels(env: Record<string, string | undefined>): ModelEntry[] {
  const model = env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  return [{ id: `google:${model}`, provider: 'google', model, vision: true, strictJson: true, price: null, note: 'plano gratuito do AI Studio', free: true, light: /lite|flash/.test(model) }];
}

/**
 * OpenRouter: so modelos `:free` (custo zero; plano gratuito da chave = 50 requisicoes/dia sem
 * credito comprado). Escolhidos por teste real em 2026-09-23 com a imagem de referencia
 * (1 quadrado vermelho) e resumo em PT-BR:
 * - texto: liquid/lfm-2.5-2.6b (2,6B, JSON Schema) > google/gemma-4-26b-a4b-it (~4B ativos);
 * - visao: nex-agi/nex-n2.5-mini (JSON Schema, acertou a contagem, ~2,6 s) >
 *   nvidia/nemotron-3-nano-omni-30b-a3b-reasoning (~3B ativos, correto porem ~9 s).
 *   google/gemma-4-26b-a4b-it acertou a imagem mas ignora JSON Schema: fica fora da visao.
 * OPENROUTER_TEXT_MODELS / OPENROUTER_VISION_MODELS (lista separada por virgula) sobrepoem.
 */
export function openRouterModels(env: Record<string, string | undefined>): ModelEntry[] {
  const list = (v: string | undefined, fallback: string[]) =>
    (v ? v.split(',').map((x) => x.trim()).filter(Boolean) : fallback);
  const text = list(env.OPENROUTER_TEXT_MODELS, ['liquid/lfm-2.5-2.6b:free', 'google/gemma-4-26b-a4b-it:free']);
  const vision = list(env.OPENROUTER_VISION_MODELS, ['nex-agi/nex-n2.5-mini:free', 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free']);
  const entry = (model: string, isVision: boolean): ModelEntry => ({
    id: `openrouter:${model}`,
    provider: 'openrouter',
    model,
    vision: isVision,
    strictJson: !/gemma/.test(model),
    price: model.endsWith(':free') ? { input: 0, output: 0 } : null,
    maxOutputTokens: 1500,
    note: 'gratuito (OpenRouter :free, 50 req/dia sem credito)',
    free: model.endsWith(':free'),
    light: true,
  });
  return [...text.map((m) => entry(m, false)), ...vision.map((m) => entry(m, true))];
}

export function ollamaModels(textModel: string | null, visionModel: string | null): ModelEntry[] {
  const list: ModelEntry[] = [];
  if (textModel) list.push({ id: `ollama:${textModel}`, provider: 'ollama', model: textModel, vision: false, strictJson: false, price: { input: 0, output: 0 }, free: true, light: true });
  if (visionModel) list.push({ id: `ollama:${visionModel}`, provider: 'ollama', model: visionModel, vision: true, strictJson: false, price: { input: 0, output: 0 }, free: true, light: true });
  return list;
}

const byPrice = (a: ModelEntry, b: ModelEntry) => (a.price?.output ?? 0) - (b.price?.output ?? 0);

/**
 * Cadeia de candidatos para uma tarefa, na ordem de tentativa.
 * - Texto: Groq gpt-oss (mais barato primeiro) > Gemini > Ollama.
 * - Imagem: Gemini Flash-Lite (gratuito) > Groq qwen (caro, preview) > Ollama.
 * `preferProvider` (AI_PROVIDER ou chave Gemini do usuario) sobe esse provedor para o topo;
 * `onlyProvider` restringe a ele.
 */
export function candidatesFor(
  task: LlmTask,
  opts: { needsVision: boolean; available: ModelEntry[]; preferProvider?: ProviderId; onlyProvider?: ProviderId; policy?: ModelPolicy }
): ModelEntry[] {
  let pool = opts.available.filter((m) => (opts.needsVision ? m.vision : !m.vision));
  if (opts.policy === 'free-light') pool = pool.filter((m) => m.free && m.light);
  if (opts.onlyProvider) pool = pool.filter((m) => m.provider === opts.onlyProvider);
  // Gratuitos primeiro: OpenRouter :free e Gemini (plano gratuito), depois Groq (pago por token), Ollama por ultimo
  const rank: Record<ProviderId, number> = opts.needsVision
    ? { openrouter: 0, google: 1, groq: 2, ollama: 3 }
    : { openrouter: 0, groq: 1, google: 2, ollama: 3 };
  // sort estavel: dentro do mesmo provedor e preco, vale a ordem do catalogo (preferencia testada)
  const sorted = [...pool].sort((a, b) => rank[a.provider] - rank[b.provider] || byPrice(a, b));
  if (opts.preferProvider) {
    return [...sorted.filter((m) => m.provider === opts.preferProvider), ...sorted.filter((m) => m.provider !== opts.preferProvider)];
  }
  void task;
  return sorted;
}

export function costUsd(entry: ModelEntry, inputTokens = 0, outputTokens = 0): number | null {
  if (!entry.price) return null;
  return (inputTokens * entry.price.input + outputTokens * entry.price.output) / 1_000_000;
}
