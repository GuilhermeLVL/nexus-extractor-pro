/**
 * Gateway de LLM (src/services/llm/gateway.ts) com modelos falsos do proprio AI SDK
 * (MockLanguageModelV4): roteamento pelo mais barato, fallback, circuit breaker em 429,
 * cache por hash, validacao Zod + regra de negocio e custo estimado. Sem rede.
 */
import { MockLanguageModelV4 } from 'ai/test';
import { APICallError } from 'ai';
import { z } from 'zod';
import { createLlmGateway, LlmUnavailableError } from '../src/services/llm/gateway';
import { candidatesFor, groqModels, googleModels, ollamaModels, openRouterModels, costUsd, type ModelEntry } from '../src/services/llm/catalog';

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean, detail = '') {
  if (cond) { passed++; console.log(`  [PASS] ${name}`); } else { failed++; console.log(`  [FAIL] ${name} ${detail}`); }
}

const ok = (text: string, input = 100, output = 50) => async () => ({
  content: [{ type: 'text' as const, text }],
  finishReason: { unified: 'stop' as const, raw: 'stop' },
  usage: {
    inputTokens: { total: input, noCache: input, cacheRead: 0, cacheWrite: 0 },
    outputTokens: { total: output, text: output, reasoning: 0 },
  },
  warnings: [],
});
const http = (status: number, headers: Record<string, string> = {}) => async () => {
  throw new APICallError({ message: `HTTP ${status}`, url: 'https://x', requestBodyValues: {}, statusCode: status, responseHeaders: headers, isRetryable: false });
};

const env = { GROQ_API_KEY: 'x'.repeat(40) };
const GROQ = groqModels(env);

async function run() {
  console.log('\n[llm-gateway] catalogo e roteamento');
  const all: ModelEntry[] = [...GROQ, ...googleModels({}), ...ollamaModels('qwen2.5:7b', 'llava:7b')];
  const text = candidatesFor('summarize', { needsVision: false, available: all });
  check('texto: gpt-oss-20b (mais barato) primeiro', text[0].id === 'groq:openai/gpt-oss-20b', text.map((m) => m.id).join(' > '));
  check('texto: 120b antes do Ollama local', text.map((m) => m.id).indexOf('groq:openai/gpt-oss-120b') < text.map((m) => m.id).indexOf('ollama:qwen2.5:7b'));
  const vision = candidatesFor('image-analysis', { needsVision: true, available: all });
  check('imagem: Gemini gratuito antes do qwen pago', vision[0].provider === 'google' && vision[1].id === 'groq:qwen/qwen3.8-27b', vision.map((m) => m.id).join(' > '));
  check('imagem: nunca oferece modelo so-texto', vision.every((m) => m.vision));
  check('AI_PROVIDER restringe o provedor', candidatesFor('summarize', { needsVision: false, available: all, onlyProvider: 'ollama' }).every((m) => m.provider === 'ollama'));
  console.log('\n[llm-gateway] politica free-light (OpenRouter :free)');
  const withOr: ModelEntry[] = [...openRouterModels({}), ...all];
  const freeText = candidatesFor('summarize', { needsVision: false, available: withOr, policy: 'free-light' });
  check('texto gratuito: lfm-2.5-2.6b primeiro', freeText[0].id === 'openrouter:liquid/lfm-2.5-2.6b:free', freeText.map((m) => m.id).join(' > '));
  check('free-light exclui Groq (pago por token)', freeText.every((m) => m.provider !== 'groq'));
  const freeVision = candidatesFor('image-analysis', { needsVision: true, available: withOr, policy: 'free-light' });
  check('visao gratuita: nex-n2.5-mini primeiro, so modelos com visao', freeVision[0].id === 'openrouter:nex-agi/nex-n2.5-mini:free' && freeVision.every((m) => m.vision), freeVision.map((m) => m.id).join(' > '));
  check('gemma (ignora JSON Schema) fora da rota de visao', !freeVision.some((m) => /gemma/.test(m.model)));
  check('todos os :free com custo zero', openRouterModels({}).every((m) => m.free && costUsd(m, 1e6, 1e6) === 0));
  check('OPENROUTER_VISION_MODELS sobrepoe a lista', openRouterModels({ OPENROUTER_VISION_MODELS: 'x/y:free' }).filter((m) => m.vision).map((m) => m.model).join() === 'x/y:free');
  check('custo: 1M in + 1M out no 20b = US$ 0,375', Math.abs((costUsd(GROQ[0], 1_000_000, 1_000_000) ?? 0) - 0.375) < 1e-9);

  console.log('\n[llm-gateway] chamadas');
  const models: Record<string, MockLanguageModelV4> = {};
  const logs: string[] = [];
  let clock = 1_000_000;
  const make = (behaviour: Record<string, any>) => {
    for (const [id, doGenerate] of Object.entries(behaviour)) models[id] = new MockLanguageModelV4({ modelId: id, doGenerate });
    return createLlmGateway({
      models: () => GROQ,
      languageModel: (e) => models[e.id],
      log: (l) => logs.push(l),
      now: () => clock,
    });
  };

  const g1 = make({ 'groq:openai/gpt-oss-20b': ok('Resumo curto.', 1000, 200), 'groq:openai/gpt-oss-120b': ok('nao deveria') });
  const r1 = await g1.generate({ task: 'summarize', prompt: 'texto' });
  check('texto simples no modelo mais barato', r1.text === 'Resumo curto.' && r1.model === 'groq:openai/gpt-oss-20b');
  check('uso e custo calculados', r1.usage.inputTokens === 1000 && r1.usage.outputTokens === 200 && Math.abs((r1.costUsd ?? 0) - (1000 * 0.075 + 200 * 0.3) / 1e6) < 1e-12);
  const r1b = await g1.generate({ task: 'summarize', prompt: 'texto' });
  check('cache: segunda chamada igual nao chama o modelo', r1b.cached && models['groq:openai/gpt-oss-20b'].doGenerateCalls.length === 1);

  const g2 = make({ 'groq:openai/gpt-oss-20b': http(429, { 'retry-after': '30' }), 'groq:openai/gpt-oss-120b': ok('do 120b') });
  const r2 = await g2.generate({ task: 'translate', prompt: 'a', cache: false });
  check('429 no barato: cai para o proximo', r2.model === 'groq:openai/gpt-oss-120b' && r2.attempts[0].reason?.includes('429') === true);
  await g2.generate({ task: 'translate', prompt: 'b', cache: false });
  check('circuit breaker: modelo em 429 nao e chamado de novo', models['groq:openai/gpt-oss-20b'].doGenerateCalls.length === 1);
  check('status mostra o circuito aberto', g2.status().openCircuits[0]?.model === 'groq:openai/gpt-oss-20b');
  clock += 31_000;
  await g2.generate({ task: 'translate', prompt: 'c', cache: false });
  check('apos o retry-after, o barato volta a ser tentado', models['groq:openai/gpt-oss-20b'].doGenerateCalls.length === 2);

  console.log('\n[llm-gateway] saida estruturada');
  const Schema = z.object({ caption: z.string(), tags: z.array(z.string()) });
  const g3 = make({ 'groq:qwen/qwen3.8-27b': ok('{"caption":"Quadrado vermelho","tags":["vermelho"]}') });
  const img = { data: Buffer.from([1, 2, 3]), mimeType: 'image/png' };
  const r3 = await g3.generate({ task: 'image-analysis', prompt: 'x', image: img, schema: Schema, schemaName: 'ImageAnalysis' });
  check('objeto validado pelo Zod', r3.object?.caption === 'Quadrado vermelho' && r3.model === 'groq:qwen/qwen3.8-27b');
  const sent = JSON.stringify(models['groq:qwen/qwen3.8-27b'].doGenerateCalls[0].prompt);
  check('imagem enviada como parte da mensagem', sent.includes('image/png'));
  check('JSON Schema enviado ao provedor', JSON.stringify(models['groq:qwen/qwen3.8-27b'].doGenerateCalls[0].responseFormat).includes('caption'));

  const g4 = make({ 'groq:qwen/qwen3.8-27b': ok('{"caption":"","tags":["ate 8 tags"]}') });
  let err: any = null;
  try {
    await g4.generate({ task: 'image-analysis', prompt: 'x', image: img, schema: Schema, accept: (v) => (v.caption ? null : 'legenda vazia') });
  } catch (e) { err = e; }
  check('regra de negocio rejeita saida vazia com motivo', err instanceof LlmUnavailableError && /legenda vazia/.test(err.message), String(err));

  const g5 = make({ 'groq:qwen/qwen3.8-27b': ok('{"caption":"tr\\u0000s","tags":[]}') });
  let err5: any = null;
  try { await g5.generate({ task: 'image-analysis', prompt: 'x', image: img, schema: Schema }); } catch (e) { err5 = e; }
  check('U+0000 no lugar de acento e rejeitado', /corrompida/.test(String(err5?.message)));

  const g6 = make({ 'groq:qwen/qwen3.8-27b': ok('{"nada":1}') });
  let err6: any = null;
  try { await g6.generate({ task: 'image-analysis', prompt: 'x', image: img, schema: Schema }); } catch (e) { err6 = e; }
  check('JSON fora do schema Zod vira falha explicada', /schema/.test(String(err6?.message)), String(err6?.message));

  const empty = createLlmGateway({ models: () => [], languageModel: () => { throw new Error('x'); }, log: () => {} });
  let err7: any = null;
  try { await empty.generate({ task: 'image-analysis', prompt: 'x', image: img }); } catch (e) { err7 = e; }
  check('sem modelo de visao: diz o que configurar', /GEMINI_API_KEY/.test(String(err7?.message)));

  check('log local com modelo e custo', logs.some((l) => /"costUsd"/.test(l) && /gpt-oss-20b/.test(l)));

  console.log(`RESULTADO: ${passed} passaram, ${failed} falharam`);
  if (failed > 0) process.exit(1);
}

run();
