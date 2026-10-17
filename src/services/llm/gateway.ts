/**
 * Gateway de LLM do servidor (padrao "ports & adapters"): as rotas pedem uma TAREFA
 * (resumo, traducao, analise de imagem, dossie) e o gateway escolhe o modelo.
 *
 * - Roteamento por custo: tenta primeiro o modelo mais barato adequado (catalog.ts).
 * - Fallback: se um modelo falha (limite, erro, saida invalida), tenta o proximo.
 * - Circuit breaker: 429 abre o circuito do modelo pelo tempo do `retry-after`
 *   (padrao 60 s); 401 por 1 h; erro de rede/5xx por 15 s. Nao gasta chamada em
 *   modelo sabidamente indisponivel.
 * - Saida estruturada: Vercel AI SDK `generateObject` + schema Zod (validado no retorno).
 *   Validacao de negocio extra (`accept`) rejeita saida vazia/eco da instrucao e cai
 *   para o proximo modelo.
 * - Cache exato (SHA-256 de tarefa + prompt + imagem + schema), LRU com TTL: a mesma
 *   imagem analisada de novo nao gasta tokens.
 * - Telemetria: toda chamada do AI SDK vira trace no Langfuse (instrumentation.ts);
 *   aqui fica o log local com custo estimado em USD.
 */
import crypto from 'node:crypto';
import { APICallError, generateObject, generateText, jsonSchema, type LanguageModel } from 'ai';
import type { z } from 'zod';
import { propagateAttributes } from '@langfuse/tracing';
import { candidatesFor, costUsd, type LlmTask, type ModelEntry, type ProviderId } from './catalog';

export interface LlmImage {
  /** Bytes crus da imagem. */
  data: Buffer | Uint8Array;
  mimeType: string;
}

export interface LlmRequest<T> {
  task: LlmTask;
  system?: string;
  prompt: string;
  image?: LlmImage;
  /** Schema Zod (ou JSON Schema cru vindo do cliente em /api/ai/prompt). Sem schema = texto. */
  schema?: z.ZodType<T> | { jsonSchema: Record<string, unknown> };
  schemaName?: string;
  temperature?: number;
  /** Validacao de negocio: devolve o motivo da rejeicao, ou null se a saida serve. */
  accept?: (value: T) => string | null;
  /** Nome/versao do prompt, para rastrear regressao por versao no Langfuse. */
  promptId?: { name: string; version: number };
  /** Chave Gemini enviada pelo usuario (cabecalho x-gemini-api-key). */
  userGeminiKey?: string;
  cache?: boolean;
}

export interface LlmAttempt {
  model: string;
  ok: boolean;
  ms: number;
  reason?: string;
  skipped?: boolean;
}

export interface LlmResult<T> {
  text: string;
  object?: T;
  model: string;
  provider: ProviderId;
  usage: { inputTokens: number; outputTokens: number };
  costUsd: number | null;
  latencyMs: number;
  cached: boolean;
  attempts: LlmAttempt[];
}

export class LlmUnavailableError extends Error {
  constructor(message: string, readonly attempts: LlmAttempt[] = []) {
    super(message);
    this.name = 'LlmUnavailableError';
  }
}

export interface LlmGateway {
  /** Primeiro modelo que seria tentado para a tarefa (null = nenhuma IA configurada). */
  plan(task: LlmTask, opts?: { needsVision?: boolean; userGeminiKey?: string }): ModelEntry[];
  generate<T = unknown>(req: LlmRequest<T>): Promise<LlmResult<T>>;
  status(): { models: ModelEntry[]; openCircuits: Array<{ model: string; until: string; reason: string }> };
}

export interface GatewayConfig {
  /** Modelos disponiveis agora (chaves presentes, Ollama detectado, chave Gemini do usuario). */
  models: (opts?: { userGeminiKey?: string }) => ModelEntry[];
  /** Cria o LanguageModel do AI SDK para um modelo do catalogo. */
  languageModel: (entry: ModelEntry, opts: { userGeminiKey?: string }) => LanguageModel;
  preferProvider?: ProviderId;
  onlyProvider?: ProviderId;
  telemetry?: { enabled: boolean; recordInputs: boolean; recordOutputs: boolean };
  log?: (line: string) => void;
  now?: () => number;
  cacheSize?: number;
  cacheTtlMs?: number;
  timeoutMs?: number;
}

const hasNul = (v: unknown) => JSON.stringify(v ?? '').includes('\\u0000') || String(v ?? '').includes('\u0000');

/** Classifica o erro do provedor e define por quanto tempo o modelo fica fora da rota. */
export function classifyError(err: unknown, now: number): { reason: string; openUntil?: number } {
  if (APICallError.isInstance(err)) {
    const status = err.statusCode;
    const retry = Number(err.responseHeaders?.['retry-after']);
    if (status === 429) {
      const wait = Number.isFinite(retry) && retry > 0 ? retry * 1000 : 60_000;
      return { reason: `limite do plano atingido (HTTP 429, aguarde ${Math.ceil(wait / 1000)} s)`, openUntil: now + wait };
    }
    if (status === 401 || status === 403) return { reason: `chave rejeitada (HTTP ${status})`, openUntil: now + 3_600_000 };
    if (status && status >= 500) return { reason: `erro do provedor (HTTP ${status})`, openUntil: now + 15_000 };
    return { reason: `requisicao recusada (HTTP ${status ?? '?'}): ${String(err.message).slice(0, 160)}` };
  }
  const e = err as any;
  const msg = String(e?.message || e || 'erro desconhecido');
  if (e?.name === 'AI_NoObjectGeneratedError' || /No object generated|did not match schema|could not parse/i.test(msg)) {
    return { reason: 'saida fora do schema' };
  }
  if (/fetch failed|ECONNREFUSED|ENOTFOUND|timeout|aborted/i.test(msg)) {
    return { reason: `provedor inacessivel (${msg.slice(0, 120)})`, openUntil: now + 15_000 };
  }
  return { reason: msg.slice(0, 200) };
}

export function createLlmGateway(cfg: GatewayConfig): LlmGateway {
  const now = cfg.now || (() => Date.now());
  const log = cfg.log || ((l: string) => console.log(l));
  const circuits = new Map<string, { until: number; reason: string }>();
  const cache = new Map<string, { at: number; value: LlmResult<unknown> }>();
  const cacheSize = cfg.cacheSize ?? 200;
  const cacheTtl = cfg.cacheTtlMs ?? 3_600_000;
  const telemetry = cfg.telemetry ?? { enabled: false, recordInputs: false, recordOutputs: false };

  const plan: LlmGateway['plan'] = (task, opts = {}) => {
    const needsVision = opts.needsVision ?? task === 'image-analysis';
    return candidatesFor(task, {
      needsVision,
      available: cfg.models({ userGeminiKey: opts.userGeminiKey }),
      preferProvider: opts.userGeminiKey ? 'google' : cfg.preferProvider,
      onlyProvider: cfg.onlyProvider,
    });
  };

  const cacheKey = (req: LlmRequest<unknown>) =>
    crypto
      .createHash('sha256')
      .update(
        JSON.stringify({
          t: req.task,
          s: req.system || '',
          p: req.prompt,
          n: req.schemaName || '',
          v: req.promptId ? `${req.promptId.name}@${req.promptId.version}` : '',
          i: req.image ? crypto.createHash('sha256').update(req.image.data).digest('hex') : '',
        })
      )
      .digest('hex');

  async function callModel<T>(entry: ModelEntry, req: LlmRequest<T>) {
    const model = cfg.languageModel(entry, { userGeminiKey: req.userGeminiKey });
    const content: any[] = [{ type: 'text', text: req.prompt }];
    if (req.image) content.push({ type: 'image', image: req.image.data, mediaType: req.image.mimeType });
    const common = {
      model,
      system: req.system,
      messages: [{ role: 'user' as const, content }],
      temperature: req.temperature ?? 0.2,
      maxOutputTokens: entry.maxOutputTokens,
      maxRetries: 0, // o fallback entre modelos substitui a repeticao no mesmo modelo
      abortSignal: AbortSignal.timeout(cfg.timeoutMs ?? 90_000),
      providerOptions: {
        groq: {
          structuredOutputs: true,
          strictJsonSchema: entry.strictJson,
          ...(/gpt-oss/.test(entry.model) ? { reasoningEffort: 'low' } : {}),
        },
        ollama: { think: false },
      },
      telemetry: {
        isEnabled: telemetry.enabled,
        functionId: `nexus.${req.task}`,
        recordInputs: telemetry.recordInputs,
        recordOutputs: telemetry.recordOutputs,
      },
    };
    if (!req.schema) {
      const r = await generateText(common as any);
      return { text: r.text, object: undefined as T | undefined, usage: r.usage, modelId: r.response?.modelId };
    }
    const schema = 'jsonSchema' in (req.schema as any) ? jsonSchema((req.schema as any).jsonSchema) : req.schema;
    const r = await generateObject({ ...(common as any), schema, schemaName: req.schemaName });
    return { text: JSON.stringify(r.object), object: r.object as T, usage: r.usage, modelId: r.response?.modelId };
  }

  const generate: LlmGateway['generate'] = async <T>(req: LlmRequest<T>) => {
    const started = now();
    const useCache = req.cache !== false;
    const key = useCache ? cacheKey(req as LlmRequest<unknown>) : '';
    const hit = useCache ? cache.get(key) : undefined;
    if (hit && now() - hit.at < cacheTtl) {
      log(`[LLM] ${JSON.stringify({ task: req.task, model: hit.value.model, cached: true })}`);
      return { ...(hit.value as LlmResult<T>), cached: true, latencyMs: now() - started };
    }

    const chain = plan(req.task, { needsVision: Boolean(req.image), userGeminiKey: req.userGeminiKey });
    if (chain.length === 0) {
      throw new LlmUnavailableError(
        req.image
          ? 'Nenhum modelo com visao configurado (defina GEMINI_API_KEY gratuita do AI Studio, GROQ_API_KEY ou instale um modelo de visao no Ollama).'
          : 'Nenhuma IA configurada (defina GROQ_API_KEY ou GEMINI_API_KEY em .env.local, ou abra o Ollama).'
      );
    }

    const attempts: LlmAttempt[] = [];
    for (const entry of chain) {
      const open = circuits.get(entry.id);
      if (open && open.until > now()) {
        attempts.push({ model: entry.id, ok: false, ms: 0, skipped: true, reason: `em pausa: ${open.reason}` });
        continue;
      }
      const t0 = now();
      try {
        const run = () => callModel(entry, req);
        const r = telemetry.enabled
          ? await propagateAttributes(
              {
                traceName: `nexus.${req.task}`,
                tags: ['nexus-extractor', req.task, entry.provider],
                metadata: {
                  model: entry.id,
                  ...(req.promptId ? { prompt: `${req.promptId.name}@${req.promptId.version}` } : {}),
                },
              },
              run
            )
          : await run();
        const value = r.object !== undefined ? r.object : r.text;
        if (hasNul(value)) throw new Error('saida corrompida (caracteres nulos no lugar de acentos)');
        const rejection = r.object !== undefined && req.accept ? req.accept(r.object) : null;
        if (rejection) throw new Error(`saida inutilizavel: ${rejection}`);

        const inputTokens = r.usage?.inputTokens ?? 0;
        const outputTokens = r.usage?.outputTokens ?? 0;
        const ms = now() - t0;
        attempts.push({ model: entry.id, ok: true, ms });
        const result: LlmResult<T> = {
          text: r.text,
          object: r.object,
          model: entry.id,
          provider: entry.provider,
          usage: { inputTokens, outputTokens },
          costUsd: costUsd(entry, inputTokens, outputTokens),
          latencyMs: now() - started,
          cached: false,
          attempts,
        };
        log(
          `[LLM] ${JSON.stringify({ task: req.task, model: entry.id, ms, inputTokens, outputTokens, costUsd: result.costUsd, fallbacks: attempts.length - 1 })}`
        );
        if (useCache) {
          if (cache.size >= cacheSize) cache.delete(cache.keys().next().value as string);
          cache.set(key, { at: now(), value: result as LlmResult<unknown> });
        }
        return result;
      } catch (err) {
        const { reason, openUntil } = classifyError(err, now());
        if (openUntil) circuits.set(entry.id, { until: openUntil, reason });
        attempts.push({ model: entry.id, ok: false, ms: now() - t0, reason });
        log(`[LLM] ${JSON.stringify({ task: req.task, model: entry.id, ok: false, reason })}`);
      }
    }
    const summary = attempts.map((a) => `${a.model}: ${a.reason}`).join('; ');
    throw new LlmUnavailableError(`Nenhum modelo respondeu (${summary}).`, attempts);
  };

  return {
    plan,
    generate,
    status: () => ({
      models: cfg.models(),
      openCircuits: [...circuits.entries()]
        .filter(([, c]) => c.until > now())
        .map(([model, c]) => ({ model, until: new Date(c.until).toISOString(), reason: c.reason })),
    }),
  };
}
