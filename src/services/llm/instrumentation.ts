/**
 * Observabilidade oficial do Langfuse (SDK v5 sobre OpenTelemetry) para as chamadas do
 * Vercel AI SDK: cada generateText/generateObject vira trace + generation com modelo,
 * tokens, latencia e erro, agrupado por `functionId` (nexus.<tarefa>).
 *
 * Ativa so com LANGFUSE_PUBLIC_KEY + LANGFUSE_SECRET_KEY (LANGFUSE_BASE_URL, padrao EU
 * https://cloud.langfuse.com). Chamado em startServer/smoke/eval — nunca nos testes
 * unitarios, que usam modelos falsos.
 *
 * Privacidade (RNF-02): entradas (texto de pagina nao confiavel, imagens) NAO sao gravadas
 * por padrao; LANGFUSE_RECORD_INPUTS=true liga, e mesmo assim imagens em base64 sao
 * substituidas por um marcador pelo `mask`.
 */
import { registerTelemetry } from 'ai';
import { LangfuseSpanProcessor } from '@langfuse/otel';
import { LangfuseVercelAiSdkIntegration } from '@langfuse/vercel-ai-sdk';
import { NodeSDK } from '@opentelemetry/sdk-node';

type Env = Record<string, string | undefined>;

export interface TelemetrySettings {
  enabled: boolean;
  recordInputs: boolean;
  recordOutputs: boolean;
}

const BASE64_BLOB = /(data:[a-z]+\/[a-z0-9.+-]+;base64,)?[A-Za-z0-9+/]{400,}={0,2}/g;

/** Remove blobs base64 (imagens) de qualquer valor antes de exportar ao Langfuse. */
export function maskBinary(data: unknown): unknown {
  if (typeof data === 'string') return data.replace(BASE64_BLOB, '[binario omitido]');
  if (Array.isArray(data)) return data.map(maskBinary);
  if (data && typeof data === 'object') {
    return Object.fromEntries(Object.entries(data as Record<string, unknown>).map(([k, v]) => [k, maskBinary(v)]));
  }
  return data;
}

export function telemetrySettingsFromEnv(env: Env = process.env): TelemetrySettings {
  const off = /^(0|false|off)$/i.test(env.LANGFUSE_TRACING_ENABLED || '');
  return {
    enabled: !off && Boolean(env.LANGFUSE_PUBLIC_KEY && env.LANGFUSE_SECRET_KEY),
    recordInputs: /^(1|true|on)$/i.test(env.LANGFUSE_RECORD_INPUTS || ''),
    recordOutputs: !/^(0|false|off)$/i.test(env.LANGFUSE_RECORD_OUTPUTS || ''),
  };
}

let sdk: NodeSDK | null = null;

/** Inicia o exportador (idempotente). Devolve as configuracoes efetivas. */
export function startLlmTelemetry(env: Env = process.env, environment = env.NEXUS_ENV || env.NODE_ENV || 'development'): TelemetrySettings {
  const settings = telemetrySettingsFromEnv(env);
  if (!settings.enabled || sdk) return settings;
  sdk = new NodeSDK({
    spanProcessors: [
      new LangfuseSpanProcessor({
        publicKey: env.LANGFUSE_PUBLIC_KEY,
        secretKey: env.LANGFUSE_SECRET_KEY,
        baseUrl: env.LANGFUSE_BASE_URL || env.LANGFUSE_HOST || 'https://cloud.langfuse.com',
        environment,
        release: env.npm_package_version,
        mask: ({ data }) => maskBinary(data),
      }),
    ],
  });
  sdk.start();
  registerTelemetry(new LangfuseVercelAiSdkIntegration());
  return settings;
}

/** Envia o que estiver pendente (scripts curtos precisam chamar antes de sair). */
export async function stopLlmTelemetry(): Promise<void> {
  if (!sdk) return;
  const s = sdk;
  sdk = null;
  await s.shutdown().catch(() => undefined);
}
