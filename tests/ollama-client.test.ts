/**
 * Descoberta do Ollama local (src/services/ai/ollamaClient.ts) com fetch falso: escolha do
 * melhor modelo de texto e de visao instalados.
 */
import { pickModel, detectOllama, TEXT_MODEL_PREFERENCE, VISION_MODEL_PREFERENCE } from '../src/services/ai/ollamaClient';

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean, detail = '') {
  if (cond) { passed++; console.log(`  [PASS] ${name}`); } else { failed++; console.log(`  [FAIL] ${name} ${detail}`); }
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

async function run() {
  console.log('\n[ollama-client] pickModel');
  const installed = ['nomic-embed-text:latest', 'llava:latest', 'qwen2.5:7b', 'moondream:latest', 'llama3.2:latest'];
  check('texto: qwen2.5 antes de llama3.2', pickModel(installed, TEXT_MODEL_PREFERENCE) === 'qwen2.5:7b');
  check('visao: llava antes de moondream', pickModel(installed, VISION_MODEL_PREFERENCE) === 'llava:latest');
  check('modelo de embedding nunca e escolhido', pickModel(['nomic-embed-text:latest'], ['nomic-embed-text']) === null);
  check('qwen2.5vl nao e confundido com qwen2.5 de texto', pickModel(['qwen2.5vl:7b'], ['qwen2.5']) === null);
  check('nada instalado -> null', pickModel([], TEXT_MODEL_PREFERENCE) === null);

  console.log('\n[ollama-client] detectOllama');
  check('Ollama desligado -> null', (await detectOllama({ fetchImpl: (async () => { throw new Error('ECONNREFUSED'); }) as any })) === null);
  const models = await detectOllama({ fetchImpl: (async () => json(200, { models: installed.map((name) => ({ name })) })) as any });
  check('detecta texto e visao', models?.textModel === 'qwen2.5:7b' && models?.visionModel === 'llava:latest', JSON.stringify(models));
  const forced = await detectOllama({ textModel: 'llama3.2:latest', fetchImpl: (async () => json(200, { models: [] })) as any });
  check('OLLAMA_MODEL sobrepoe a escolha', forced?.textModel === 'llama3.2:latest');
  check('HTTP 500 -> null', (await detectOllama({ fetchImpl: (async () => json(500, {})) as any })) === null);

  console.log(`RESULTADO: ${passed} passaram, ${failed} falharam`);
  if (failed > 0) process.exit(1);
}

run();
