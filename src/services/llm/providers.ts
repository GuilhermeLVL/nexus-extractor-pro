/**
 * Adaptadores de provedor (Vercel AI SDK v7) e descoberta do que esta disponivel agora:
 * Groq e Gemini pela chave no ambiente; Ollama pela deteccao em OLLAMA_HOST (a cada 30 s).
 */
import { createGroq } from '@ai-sdk/groq';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOllama } from 'ollama-ai-provider-v2';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import type { LanguageModel } from 'ai';
import { detectOllama, type OllamaModels } from '../ai/ollamaClient';
import { googleModels, groqModels, ollamaModels, openRouterModels, type ModelEntry, type ModelPolicy, type ProviderId } from './catalog';

type Env = Record<string, string | undefined>;

const validKey = (k?: string) => Boolean(k && k.trim().length > 10 && k.trim() !== 'MY_GEMINI_API_KEY');

export function createProviderRegistry(env: Env = process.env) {
  let ollama: { models: OllamaModels | null; checkedAt: number } = { models: null, checkedAt: 0 };
  const ollamaHost = (env.OLLAMA_HOST || 'http://127.0.0.1:11434').replace(/\/$/, '');
  const groq = validKey(env.GROQ_API_KEY) ? createGroq({ apiKey: env.GROQ_API_KEY!.trim() }) : null;
  const google = validKey(env.GEMINI_API_KEY) ? createGoogleGenerativeAI({ apiKey: env.GEMINI_API_KEY!.trim() }) : null;
  const ollamaProvider = createOllama({ baseURL: `${ollamaHost}/api` });
  const openrouter = validKey(env.OPENROUTER_API_KEY)
    ? createOpenAICompatible({
        name: 'openrouter',
        baseURL: 'https://openrouter.ai/api/v1',
        apiKey: env.OPENROUTER_API_KEY!.trim(),
        supportsStructuredOutputs: true,
        includeUsage: true,
        headers: { 'X-Title': 'Nexus Extractor Pro' },
      })
    : null;
  // AI_MODEL_POLICY=free-light: so modelos gratuitos e leves entram na rota
  const policy: ModelPolicy = (env.AI_MODEL_POLICY || '').toLowerCase() === 'free-light' ? 'free-light' : 'any';

  const aiProvider = (env.AI_PROVIDER || 'auto').toLowerCase();
  const onlyProvider: ProviderId | undefined =
    aiProvider === 'groq'
      ? 'groq'
      : aiProvider === 'ollama'
        ? 'ollama'
        : aiProvider === 'openrouter'
          ? 'openrouter'
          : aiProvider === 'gemini' || aiProvider === 'google'
            ? 'google'
            : undefined;

  async function refreshOllama(force = false) {
    if (onlyProvider && onlyProvider !== 'ollama') return;
    if (!force && Date.now() - ollama.checkedAt < 30_000) return;
    const models = await detectOllama({ host: ollamaHost, textModel: env.OLLAMA_MODEL || undefined, visionModel: env.OLLAMA_VISION_MODEL || undefined });
    ollama = { models, checkedAt: Date.now() };
  }

  function models(): ModelEntry[] {
    const all = [
      ...(openrouter ? openRouterModels(env) : []),
      ...(groq ? groqModels(env) : []),
      ...(google ? googleModels(env) : []),
      ...(ollama.models ? ollamaModels(ollama.models.textModel, ollama.models.visionModel) : []),
    ];
    return policy === 'free-light' ? all.filter((m) => m.free && m.light) : all;
  }

  function languageModel(entry: ModelEntry, opts: { userGeminiKey?: string }): LanguageModel {
    if (entry.provider === 'groq') {
      if (!groq) throw new Error('GROQ_API_KEY ausente');
      return groq(entry.model);
    }
    if (entry.provider === 'google') {
      const client = validKey(opts.userGeminiKey) ? createGoogleGenerativeAI({ apiKey: opts.userGeminiKey!.trim() }) : google;
      if (!client) throw new Error('GEMINI_API_KEY ausente');
      return client(entry.model);
    }
    if (entry.provider === 'openrouter') {
      if (!openrouter) throw new Error('OPENROUTER_API_KEY ausente');
      return openrouter(entry.model);
    }
    return ollamaProvider(entry.model);
  }

  /** Modelos disponiveis incluindo o Gemini do usuario (chave no cabecalho) quando nao ha chave no servidor. */
  function modelsFor(userGeminiKey?: string): ModelEntry[] {
    const base = models();
    if (validKey(userGeminiKey) && !base.some((m) => m.provider === 'google')) {
      const extra = googleModels(env);
      return [...base, ...(policy === 'free-light' ? extra.filter((m) => m.free && m.light) : extra)];
    }
    return base;
  }

  return { models, modelsFor, languageModel, refreshOllama, onlyProvider, policy, ollamaState: () => ollama.models };
}

export type ProviderRegistry = ReturnType<typeof createProviderRegistry>;
