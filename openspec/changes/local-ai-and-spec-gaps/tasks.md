## 1. Correções de base

- [x] 1.1 `npm run build` quebrado (`worker.format` iife) → `worker.format: 'es'` em `vite.config.ts`. Evidência: build ok.
- [x] 1.2 Handlers async do Express sem captura de rejeição (requisição pendurada) → wrapper em `createApp` + middleware de erro JSON `INTERNAL_ERROR`.
- [x] 1.3 Remover código morto:
  - `ArtConverterModal.tsx`;
  - `faceDetectionEngine.ts`, com "mesma pessoa" por pontuação inventada e recorte "para PimEyes";
  - `telemetryService.ts`, nunca importado;
  - `extension/assets/chunk-ArtStudioModal.js`.
- [x] 1.4 `package.json`:
  - nome `nexus-extractor-pro`;
  - remover `three`, `@types/three`, `motion` e `@types/jszip` (sem import);
  - plugins de build em devDependencies;
  - `clean` portátil.

## 2. IA local (Ollama)

- [x] 2.1 `ollamaClient.ts`: mesma interface de `generateContent`, JSON Schema em `format`, imagens em `images[]`, escolha de modelo por preferência, `OLLAMA_NUM_GPU`. Evidência: `tests/ollama-client.test.ts` 18/18.
- [x] 2.2 `resolveAi`: header Gemini > `GEMINI_API_KEY` > Ollama, com `AI_PROVIDER=ollama|gemini|auto`. `/api/health` expõe `aiProvider` e os modelos.
- [x] 2.3 Smoke real: `npm run smoke:ai`.
  - `qwen2.5:3b` e `moondream` na CPU: health, resumo e análise estruturada ok.
  - O `moondream` ecoou a instrução (`tags=["ate 8 tags"]`), o que motivou a tarefa 3.2.
- [x] 2.4 Dossiê em duas etapas (`aiMode: "skip"`): evidências na hora, IA em segundo plano. Evidência: `tests/dossier-endpoints.test.ts` (4 checks novos); `ui-contract.spec.ts` voltou a 3/3 (falhava por esperar o modelo local).

## 2b. Groq (pedido do usuário em 2026-09-23)

- [x] 2b.1 `groqClient.ts`, compatível com OpenAI:
  - texto `openai/gpt-oss-120b`, visão `qwen/qwen3.8-27b`, confirmados via `GET /models` e chamada real;
  - JSON Schema estrito;
  - `max_tokens` limitado na visão (cota de 1.000 tokens de saída por minuto);
  - erros 401/429 com o motivo;
  - refaz a chamada quando os acentos vêm como U+0000 (visto na prática).
  - Evidência: `tests/groq-client.test.ts` 13/13.
- [x] 2b.2 Ordem `auto`: Gemini > Groq > Ollama. `AI_PROVIDER=groq` fixa o provedor. A chave fica só em `.env.local`, ignorado pelo git.
- [x] 2b.3 Smoke real (`AI_PROVIDER=groq npm run smoke:ai`): 4/4, resumo em 643 ms, análise de imagem em 940 ms. Dossiê com `aiUsed: true` em cerca de 2 s. O modelo de visão descreveu "três quadrados" numa imagem com um só (alucinação registrada).

## 2c. Gateway de LLM com padrões da indústria (pedido do usuário em 2026-09-23: modelos mais baratos + LLMOps)

- [x] 2c.1 Pesquisa com fontes oficiais:
  - preços Groq: gpt-oss-20b US$ 0,075/0,30; 120b 0,15/0,60; qwen3.8-27b 0,80/4,00;
  - limites medidos nos cabeçalhos da conta: 1.000 requisições/dia e 8.000 tokens/min por modelo;
  - structured outputs estritos só nos gpt-oss;
  - Vercel AI SDK v7, Zod v4, Langfuse SDK v5 (OTel), promptfoo;
  - `instructor-js` descartado por estar abandonado.
- [x] 2c.2 `src/services/llm/`:
  - `catalog.ts`: modelos, preços e rota por tarefa, do mais barato ao mais caro;
  - `gateway.ts`: fallback, circuit breaker por `retry-after`, cache SHA-256 com LRU e TTL, custo em USD, validação de negócio, rejeição de U+0000;
  - `schemas.ts`: Zod;
  - `prompts.ts`: prompts versionados e guardrail de conteúdo não confiável;
  - `providers.ts`: `@ai-sdk/groq`, `@ai-sdk/google`, `ollama-ai-provider-v2`;
  - `instrumentation.ts`: `@langfuse/otel` + `@langfuse/vercel-ai-sdk`, mask de base64, entradas desligadas por padrão.
  - Evidência: `tests/llm-gateway.test.ts` 21/21 com `MockLanguageModelV4`.
- [x] 2c.3 Rotas `/api/ai-analyze`, `/api/ai/*` e dossiê migradas para o gateway. Removidos o cliente Groq manual, o envio REST ao Langfuse e os JSON Schemas escritos à mão. Evidência: `tests/dossier-endpoints.test.ts` 53/53 com o gateway real e modelos falsos.
- [x] 2c.4 Os testes com IA falsa enviavam traces ao Langfuse real. Corrigido: a telemetria só liga em `startServer`, `smoke` e `eval`.
- [x] 2c.5 Langfuse real (projeto EU): generations do ambiente `smoke` com modelo e tokens, sem entradas gravadas.
- [x] 2c.6 Harness `npm run eval:llm` (promptfoo 0.123.1 como devDependency; o global quebrou no Node 24): 5 casos de ouro, 4/5 estáveis em 3 rodadas. A falha constante é real: o qwen3.8-27b descreve "três quadrados/retângulos" numa imagem com um só (fixture conferida visualmente). O juiz 20b dava veredito mal formado; trocado pelo 120b.
- [ ] 2c.7 Custo no Langfuse aparece vazio porque não há definição de preço para os modelos Groq. Registrar os preços no projeto depende da autorização do usuário.
- [ ] 2c.8 Chave Gemini gratuita para a rota de visão, e rodar `eval:llm` de novo para comparar alucinação e custo.

## 2d. Somente modelos gratuitos e leves (pedido do usuário em 2026-09-23)

- [x] 2d.1 Levantamento dos 20 modelos `:free` do OpenRouter e teste real de 5 candidatos, com resumo PT-BR e a imagem de referência com schema:
  - `lfm-2.5-2.6b` (texto) e `nex-n2.5-mini` (visão com JSON Schema) acertaram;
  - `gemma-4-26b-a4b` ignora o JSON Schema;
  - `nemotron-nano-omni` acertou, mas levou ~9 s.
- [x] 2d.2 Provedor `openrouter` via `@ai-sdk/openai-compatible`; marcações `free`/`light` no catálogo; `AI_MODEL_POLICY=free-light` exclui o Groq (pago por token). Evidência: `tests/llm-gateway.test.ts` 27/27.
- [x] 2d.3 Smoke real 5/5 com US$ 0. `eval:llm` 5/5 (antes 4/5 com os modelos pagos), com juiz gratuito `nemotron-3-super-120b:free`.

## 3. Saída estruturada e validação

- [x] 3.1 `responseSchemas.ts`: schemas de análise e dossiê usados pelos dois provedores.
- [x] 3.2 `analysisValidation.ts`: descarta eco da instrução e campos vazios; `502 AI_BAD_OUTPUT`. O prompt descreve os campos em prosa. Evidência: `tests/analysis-validation.test.ts` 8/8.

## 4. Observabilidade

- [x] 4.1 `llmTracing.ts`: mede toda chamada; Langfuse via `/api/public/ingestion` com Basic auth, só metadados. Falha do Langfuse não afeta a rota. Evidência: `tests/llm-tracing.test.ts` 10/10.
- [ ] 4.2 Validar contra um projeto Langfuse real (sem chaves nesta máquina).

## 5. Busca semântica

- [x] 5.1 Medição em 8 consultas PT-BR (top-1): MiniLM 3/8, `multilingual-e5-small` 7/8.
- [x] 5.2 Limiar relativo (média + 1 desvio), `relevance` 0–1 na tela, busca híbrida com texto exato, embeddings em lote, cache por id+texto, erro explícito quando o modelo não carrega. Evidência: `tests/semantic-search.test.ts` 9/9; `npm run test:e2e-semsearch` 4/4 na extensão real.

## 6. Requisitos da SPEC

- [x] 6.1 RF-SRC-03: `commentTree.ts` (servidor e `forensicSourceScraper`), exportação MD/JSON no dossiê. Evidência: `tests/comment-tree.test.ts` 11/11.
- [x] 6.2 RF-DEV-03: `.txt` pareado no ZIP em lote e regra única no Inspector. Evidência: `tests/lora-caption.test.ts` 5/5; `test:e2e-creator` 5/5.
- [x] 6.3 RF-ART-02: presets Midjourney/Flux no prompt de análise.
- [ ] 6.4 Validar a qualidade dos prompts com um VLM maior (`qwen2.5vl:7b`/`qwen3-vl:8b`). Bloqueado nesta máquina: o `dwm.exe` ocupava 14,7 GB de VRAM.

## 7. Verificação

- [x] 7.1 `npx tsc --noEmit` limpo.
- [x] 7.2 `npm test`: 35 arquivos, 877 verificações, 0 falhas.
- [x] 7.3 `npm run build` e `npm run build:extension` ok.
- [x] 7.4 E2E: `test:e2e-ui` 7/7, `test:e2e-creator` 5/5, `test:e2e-semsearch` 4/4, `ui-contract` + `dialog-stacking` 3/3.
