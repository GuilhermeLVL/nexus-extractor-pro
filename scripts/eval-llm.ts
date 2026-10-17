/**
 * Roda o harness de avaliacao (evals/promptfooconfig.yaml) contra o servidor real:
 * sobe createApp() na porta 3099 com a configuracao do .env.local, gera as fixtures,
 * executa o promptfoo e desliga. Traces vao para o Langfuse no ambiente "eval".
 *
 * Uso: `npm run eval:llm` (promptfoo vem como devDependency do projeto).
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import dotenv from 'dotenv';
import { redSquarePng } from './smoke-local-ai';

dotenv.config({ path: ['.env.local', '.env'], quiet: true } as any);
process.env.NEXUS_NO_AUTOSTART = '1';

async function main() {
  fs.mkdirSync('evals/fixtures', { recursive: true });
  fs.writeFileSync('evals/fixtures/red-square.png', redSquarePng());

  const { createApp } = await import('../server');
  const { startLlmTelemetry, stopLlmTelemetry } = await import('../src/services/llm/instrumentation');
  startLlmTelemetry(process.env, 'eval');
  const listener = createApp().listen(Number(process.env.NEXUS_EVAL_PORT || 3099), '127.0.0.1');
  await new Promise<void>((r) => listener.once('listening', () => r()));
  const port = (listener.address() as AddressInfo).port;

  // promptfoo fixado como devDependency (versao reprodutivel, igual no CI). spawn assincrono:
  // o servidor roda neste mesmo processo e precisa do event loop livre para responder.
  const status = await new Promise<number>((resolve) => {
    const child = spawn('npx promptfoo eval -c evals/promptfooconfig.yaml --no-cache -o evals/results.json --no-progress-bar', {
      stdio: 'inherit',
      shell: true,
      env: { ...process.env, NEXUS_EVAL_BASE_URL: `http://127.0.0.1:${port}`, PROMPTFOO_DISABLE_TELEMETRY: '1' },
    });
    child.on('exit', (code) => resolve(code ?? 1));
  });

  listener.closeAllConnections?.();
  listener.close();
  await stopLlmTelemetry();
  process.exit(status);
}

main();
