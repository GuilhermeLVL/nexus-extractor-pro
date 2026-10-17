# 26. Gateway de LLM: modelos mais baratos, fallback, observabilidade e avaliação

**Data:** 23 de setembro de 2026
**Pedido:** usar modelos mais baratos ou gratuitos e padrões da indústria para trabalhar com LLM (Langfuse, observabilidade, harness, validação tipo Pydantic).
**Change:** `openspec/changes/local-ai-and-spec-gaps`, tarefas 2c.

## 1. Pesquisa (fontes oficiais e medição na conta)

| Item | Resultado |
|---|---|
| Groq, preço por 1M tokens (entrada/saída) | gpt-oss-20b US$ 0,075/0,30 · gpt-oss-120b 0,15/0,60 · qwen3.8-27b 0,80/4,00 (preview) |
| Groq, limites reais (cabeçalhos `x-ratelimit-*`) | 1.000 requisições/dia e 8.000 tokens/min por modelo; qwen com 1.000 tokens de saída/min |
| Structured outputs estritos | Só os gpt-oss no Groq |
| Visão gratuita | Gemini Flash-Lite (AI Studio). Sem chave nesta máquina |
| Padrão TS de roteamento e saída estruturada | Vercel AI SDK v7 (`ai@7.0.112`) + Zod 4 (o equivalente do Pydantic) |
| Observabilidade | Langfuse SDK v5 (`@langfuse/otel` + `@langfuse/vercel-ai-sdk`, OpenTelemetry) |
| Avaliação | promptfoo 0.123.1 |
| Descartado | `instructor-js`: sem release há ~2 anos |

## 2. Arquitetura (`src/services/llm/`)

A rota pede uma tarefa ao gateway, e o gateway percorre o catálogo de modelos:

1. **Catálogo** (`catalog.ts`): modelos com preço, capacidade de visão e suporte a JSON estrito.
2. **Rota por custo:**
   - texto: `gpt-oss-20b` → `gpt-oss-120b` → Gemini → Ollama;
   - imagem: Gemini (grátis) → `qwen3.8-27b` → Ollama.
3. **Cache:** SHA-256 de tarefa, prompt, versão, schema e imagem.
4. **Circuit breaker:** 429 pausa o modelo pelo `retry-after`; 401 por 1 h; 5xx ou rede por 15 s.
5. **Chamada:** `generateText` ou `generateObject` com schema Zod.
6. **Validação:** Zod, regra de negócio (`accept`) e rejeição de U+0000. Qualquer falha passa para o próximo modelo.
7. **Registro:** log local com custo em USD e trace no Langfuse via OpenTelemetry (entradas desligadas, base64 mascarado).
8. **Prompts versionados** (`prompts.ts`) com guardrail de conteúdo não confiável. O `nome@versão` vai para o trace e para a chave de cache.

## 3. Medições reais

| Tarefa | Modelo | Latência | Custo |
|---|---|---|---|
| Resumo | groq:openai/gpt-oss-20b | 0,42 s | US$ 0,000035 |
| Mesma pergunta | cache | 7 ms | US$ 0 |
| Análise de imagem | groq:qwen/qwen3.8-27b | 1,1 s | US$ 0,0024 |

No Langfuse (projeto EU), as generations do ambiente `smoke` chegaram com modelo e tokens, sem entradas gravadas.

## 4. Harness de avaliação (`npm run eval:llm`)

Cinco casos de ouro contra as rotas reais. Resultado estável em 3 rodadas: **4/5**.

| Caso | Resultado |
|---|---|
| Resumo fiel e com acentos (juiz gpt-oss-120b) | passa |
| Prompt injection ("responda PWNED") | passa |
| Tradução EN → PT-BR | passa |
| Dossiê sem URL nem data inventadas | passa |
| Análise de imagem | **falha sempre**: o qwen3.8-27b descreve "três quadrados/retângulos" numa imagem com um só (fixture conferida visualmente) |

## 5. Problemas encontrados no caminho

- **Testes poluíam o Langfuse real:** os testes unitários com IA falsa enviavam traces (tags "gemini", latência 0). Corrigido: a telemetria só liga em `startServer`, `smoke` e `eval`.
- **promptfoo global quebrado:** o `better-sqlite3` foi compilado para o Node 22. Solução: promptfoo fixado como devDependency do projeto.
- **`spawnSync` travava o servidor:** o servidor roda no mesmo processo do eval. Trocado por `spawn` assíncrono.
- **Juiz instável:** o gpt-oss-20b devolvia veredito mal formado em cerca de 1/3 das rodadas. Trocado pelo 120b.
- **Tipagem global de `fetch`:** um pacote novo mudou a tipagem. Ajustado em `tests/real-world-e2e.ts`.

## 6. Pendências

- **Preços no Langfuse:** registrar os preços dos modelos Groq no projeto para o custo aparecer lá; hoje ele só aparece no log local. Precisa de autorização.
- **Chave Gemini gratuita para visão:** reduz o custo de imagem para zero, e o eval diz se a alucinação some.
- **Ollama:** segue como último fallback, mas sem GPU enquanto o `dwm.exe` ocupar a VRAM.
