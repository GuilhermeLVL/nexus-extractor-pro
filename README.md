# Nexus Extractor Pro

Web app (React/Vite) + extensao Chrome MV3 (`extension/`) + servidor Express (`server.ts`, porta 3008).

## Executar localmente

Pre-requisito: Node.js.

1. `npm install`
2. Copie `.env.example` para `.env.local` e defina `GEMINI_API_KEY`.
3. `npm run dev` — servidor + app em http://localhost:3008
4. Verifique: `http://localhost:3008/api/health` deve mostrar `"aiEnabled": true`.

### IA: modelos baratos, fallback e observabilidade

As rotas de IA passam por um gateway (`src/services/llm/`), montado no padrão da indústria: Vercel AI SDK v7 + Zod + Langfuse via OpenTelemetry.

- **Custo zero por padrão:** `AI_MODEL_POLICY=free-light` mantém só modelos gratuitos e leves.
  - Texto: OpenRouter `liquid/lfm-2.5-2.6b:free` → `google/gemma-4-26b-a4b-it:free` → Ollama local.
  - Imagem: OpenRouter `nex-agi/nex-n2.5-mini:free` → `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free` → Ollama local.
  - Sem essa política, a rota continua do mais barato ao mais caro e inclui o Groq, que é pago por token.
  - A rota ativa aparece em `/api/health` (`routes`).
- **Fallback e circuit breaker:** erro 429 tira o modelo da rota pelo tempo do `retry-after`, e o próximo assume.
- **Cache:** pedido idêntico, com a mesma imagem, prompt e schema, não gasta tokens.
- **Saída estruturada:** schemas Zod (`src/services/llm/schemas.ts`) geram o JSON Schema e validam a resposta. Saída vazia, que copia a instrução ou com acentos corrompidos cai para o próximo modelo.
- **Prompts versionados:** ficam em `src/services/llm/prompts.ts`, e a versão vai para o trace. O conteúdo das páginas é marcado como não confiável (OWASP LLM01).
- **Observabilidade:** com `LANGFUSE_PUBLIC_KEY` e `LANGFUSE_SECRET_KEY`, cada chamada vira um trace no Langfuse com modelo, tokens e latência. O log local traz o custo estimado em USD. Entradas não são gravadas por padrão.
- **Avaliação:** `npm run eval:llm` roda o golden set de `evals/promptfooconfig.yaml` contra o servidor real. Mede fidelidade do resumo, resistência a prompt injection, tradução, análise de imagem e ausência de dados inventados no dossiê. Os asserts são determinísticos, mais um juiz `gpt-oss-120b`.
- **Teste rápido:** `npm run smoke:ai`.

Medições de 23/09/2026 (`npm run smoke:ai` e `npm run eval:llm`):

| Tarefa | Modelo | Tempo | Custo | Eval |
|---|---|---|---|---|
| Resumo e tradução | `lfm-2.5-2.6b:free` | ~1,7 s | US$ 0 | passa (fidelidade, injection) |
| Análise de imagem | `nex-n2.5-mini:free` | ~2,9 s | US$ 0 | passa (acerta 1 quadrado) |
| Análise de imagem (antes) | Groq `qwen3.8-27b` | ~1,1 s | ~US$ 0,002 | falhava (via "três quadrados") |

Limite: a chave gratuita do OpenRouter, sem crédito comprado, permite 50 requisições por dia. No erro 429, o gateway pausa o modelo e passa para o próximo.

Sem nenhum provedor (Groq, Gemini ou Ollama), o app continua funcionando, mas:
- `/api/ai-analyze` e `/api/ai/*` respondem **503 `AI_UNAVAILABLE`** (a UI mostra o motivo);
- o dossie traz somente evidencias reais (Wikipedia, pagina de origem, fontes raspadas) e lista em `unavailable` o que nao foi possivel obter.

Nenhuma rota devolve dados simulados quando a IA falha.

### Aparicoes da imagem em outros sites (gratuito)

- **Wikimedia Commons** (sempre ativo, sem chave): acha o arquivo identico pelo SHA-1, a data de envio ao Commons e os artigos das wikis que usam a imagem. Defina `NEXUS_CONTACT` (site ou e-mail) para o User-Agent exigido pela Wikimedia.
- **Google Lens via SerpApi** (opcional): crie uma conta gratuita em serpapi.com (250 buscas/mes, sem cartao) e defina `SERPAPI_KEY`. O Nexus consulta a cota antes de buscar e reaproveita o resultado da mesma imagem.
- **Miniaturas da Wikipedia:** fotos de artigos (`upload.wikimedia.org/.../thumb/...`) sao ligadas ao arquivo original do Commons pelo nome, sem depender do SHA-1.
- **Busca assistida:** no painel de proveniencia, "Buscar esta imagem nos buscadores" abre Google Lens, TinEye, Yandex e Bing em abas do seu navegador. Na pagina de resultados, clique em "Nexus: importar resultados": os links de sites externos visiveis vao para o painel e entram no dossie como "Encontrada no <buscador> pelo usuario". Nada e consultado automaticamente pelo servidor; se o buscador mudar a pagina e nao houver links, o botao avisa.
- **Busca manual:** tambem da para colar paginas no campo "Paginas que voce encontrou"; elas entram marcadas como "Informada pelo usuario".
- **Google Cloud Vision** (`GOOGLE_VISION_API_KEY`) continua opcional: 1.000 unidades/mes gratis, mas exige conta de faturamento com cartao.

## Extensao

1. `npm run build:extension`
2. `chrome://extensions` → Modo do desenvolvedor → Carregar sem compactacao → pasta `extension/`
3. Mantenha `npm run dev` rodando: a extensao chama `http://localhost:3008`.

IA local do navegador (Chrome/Edge Built-in AI: `LanguageModel`, `Summarizer`, `Translator`, `LanguageDetector`) e usada quando disponivel; caso contrario o painel usa o servidor, se o modo "Local-First" estiver desligado.

## Testes

- `npm run lint` — TypeScript
- `npm test` — suites unitarias e de integracao sem rede (inclui os endpoints do dossie via `createApp`, CSV, paleta `.ase`, controles de video e tokens de design)
- `npm run test:e2e` — extensao real no Chromium do Playwright em sites publicos (requer `npm run build:extension` e `npm run dev`)
  - `E2E_SITES=pinterest,x` repete sites especificos; `E2E_ONLY=upload HEADED=1` testa so a busca reversa por upload com janela
- Fixtures com a extensao real e paginas ficticias (sem rede externa; requerem `npm run build:extension`):

| Comando | O que verifica |
|---|---|
| `npm run test:e2e-thumbs` | miniaturas do dock (srcset, hi-res, HLS, pixel de rastreamento) |
| `npm run test:e2e-frames` | midias em iframes de outra origem, Alt+X com foco no dock, tamanho minimo, toggle do Dock |
| `npm run test:e2e-creator` | ZIP com conversao WebP→PNG, `mimeType` no manifesto, estilos computados |
| `npm run test:e2e-video` | HUD de video: quadro nativo, passo de quadro, boost seguro |
| `npm run test:e2e-import` | busca assistida: abas dos buscadores, botao de importar resultados e origem no dossie (requer `npm run dev`) |
| `npm run test:e2e-pseudo` | fundos em `::before`/`::after` e com várias camadas `url(...)` |
| `npm run test:e2e-lens` | Lens com shadow DOM fechado (aberto so com a flag de teste `nexus_e2e`) |
| `npm run test:e2e-ui` | Sniper, transparencia no Inspector, proveniencia no painel lateral, limitacoes do Lens (requer `npm run dev`) |

Depois de alterar `src/` ou `extension/`, rode `npm run build:extension` e clique em "Recarregar" na extensao em `chrome://extensions`.

Especificacoes e mudancas: `openspec/` (`openspec validate --all --strict`).

## Benchmarks (criterios de aceitacao do SPEC)

Requerem `npm run dev` rodando (exceto `bench:zip`). Resultados em `audit/evidence/`.

| Comando | Criterio | O que mede |
|---|---|---|
| `npm run bench:zip` | CA-01 | ZIP de 300 imagens reais (STORE x DEFLATE, Node e Chromium) |
| `npm run bench:hls` | CA-02 | HLS → MP4: duracao, reproducao, seek, audio e desfasagem A/V |
| `npm run bench:svg` / `npm run bench:svg-integrity` | CA-03 | SVGs reais: validade XML, viewBox, reducao e integridade visual (raster) |
| `npm run bench:phash` | CA-05 | pHash DCT em ~1000 imagens reais com transformacoes |

Relatorios de auditoria: `audit/reports/13` a `15`.
