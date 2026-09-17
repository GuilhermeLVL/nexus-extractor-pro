## 1. Remoção do trabalho descartado

- [x] 1.1 Remover `src/services/ai/aiRouter.ts`, `src/services/ai/localExtractor.ts`, `tests/ai-evals/`
- [x] 1.2 Reverter `server.ts` para heurística direta, sem orquestrador (`git checkout HEAD -- server.ts`)
- [x] 1.3 Remover `openspec/changes/ml-orchestration-and-evaluation/` (substituída por esta change)
- [x] 1.4 Remover dependências `@xenova/transformers`, `turndown`, `@types/turndown`

## 2. Migração de pacote

- [x] 2.1 Instalar `@huggingface/transformers` (versão corrente no momento da instalação)
- [x] 2.2 Verificar contra os tipos instalados os literais válidos de `dtype` e a assinatura de `pipeline`/`env`/`RawImage`/`cos_sim` antes de editar código

## 3. Remoção de fundo por IA (`visionWorker.ts` / `visionService.ts`)

- [x] 3.1 Migrar import para `@huggingface/transformers`
- [x] 3.2 Trocar `briaai/RMBG-1.4` (`image-segmentation`) por `onnx-community/BEN2-ONNX` (`background-removal`)
- [x] 3.3 Confirmar o formato de saída do pipeline `background-removal` (RGBA já composto) e simplificar a composição manual se aplicável
- [x] 3.4 Mensagens de progresso e erro sem jargão cru, com tradução de erro de rede/offline

## 4. Busca semântica (`semanticSearch.ts` / `NexusExtractorDock.tsx`)

- [x] 4.1 Migrar import para `@huggingface/transformers`, `dtype: 'q8'` em vez de `quantized: true`
- [x] 4.2 Cache de embeddings com limite (FIFO) e função de invalidação
- [x] 4.3 Import dinâmico de `semanticSearch.ts` no dock (remover import estático), mesmo padrão de `loadHls`/`loadJSZip`
- [x] 4.4 Invalidar cache quando itens saem da lista de mídia capturada
- [x] 4.5 Indicar na UI quando a busca cai para texto exato por falta de resultado semântico

## 5. UI e glossário (`UnifiedEditorModal.tsx`, `NexusExtractorDock.tsx`)

- [x] 5.1 Remover nomes de modelo crus da tela principal; mover detalhe técnico para "Detalhes técnicos"
- [x] 5.2 Corrigir caixa de frase ("Cor sólida", "IA semântica") e rótulos de botão dentro do limite de 3 palavras
- [x] 5.3 Reverter rótulo do checkbox para "Remover fundo" (termo já canônico no glossário)

## 6. Extensão

- [x] 6.1 CSP de `extension_pages` em `extension/manifest.json`: `"script-src 'self' 'wasm-unsafe-eval'; object-src 'self'"`. **Nota**: uma tentativa intermediária adicionou `blob:` a essa política para contornar o bug do item 8.2, mas o Chrome **rejeita esse valor por completo** ("Insecure CSP value 'blob:' in directive 'script-src'") e recusa carregar a extensão inteira — corrigido revertendo para só `wasm-unsafe-eval` e resolvendo a causa real nos itens 8.3/8.4.
- [x] 6.2 `scripts/sync-extension.ts` agora copia os arquivos `.mjs` do `onnxruntime-web` (glue code do WASM) para `extension/assets/` — o Vite não os detecta automaticamente porque o caminho é montado como string em runtime, não via `import()`/`new URL()` estático (ver item 8.4).

## 7. Verificação

- [x] 7.1 `npx tsc --noEmit` limpo
- [x] 7.2 `npm test` (suíte completa, 25 arquivos de teste) verde, 0 falhas
- [x] 7.3 `npm run build:extension` sem erro; `extension/assets/chunk-semanticSearch.js` confirmado como chunk separado de `dock.js`, provando que o import dinâmico funciona
- [x] 7.4a Verificação real em navegador (Playwright, extensão carregada, `tests/e2e/unified-editor-fixture.mjs`): 16/16 passaram, incluindo abrir o editor, cortar, pintar, ajustar e remover fundo (modo cor sólida)
- [x] 7.4b Verificação real em navegador (`tests/e2e/dock-thumbnails-fixture.mjs`): 7/7 passaram, sem regressão no dock
- [x] 7.4c Verificação real em navegador do recorte por IA (BEN2) produzindo pixels com alfa transparente (`tests/e2e/ai-background-removal-fixture.mjs`, criado nesta change, registrado como `npm run test:e2e-ai-bg`): **confirmado** — 4/4 passaram em duas execuções limpas consecutivas, com o modelo BEN2 real baixado do Hugging Face Hub e rodado via WASM dentro da extensão empacotada. `cornerAlphaAfterAiRemoval: 0` (canto que era fundo sólido na fixture ficou totalmente transparente). Chegar até aqui exigiu diagnosticar e corrigir 3 bugs reais em cadeia (itens 8.1–8.4) que impediam qualquer execução anterior de completar.
- [x] 7.5 Verificação real em navegador: busca semântica reordena resultados por conceito e a busca de texto simples continua funcionando (`tests/e2e/semantic-search-fixture.mjs`, registrado como `npm run test:e2e-semsearch`): **confirmado**, 4/4. Uma consulta em inglês ("small furry feline pet that purrs", nenhuma dessas palavras aparece no alt do item) trouxe corretamente o item cujo alt é "orange cat sleeping on the couch" — prova de similaridade de embedding, não substring. Alt text em inglês por escolha deliberada: `Xenova/all-MiniLM-L6-v2` é majoritariamente treinado em inglês, e testar em português mediria a qualidade multilingue do modelo, não o mecanismo de busca semântica em si (a primeira tentativa, com uma consulta em português, teve similaridade abaixo do limiar de 0,18 e não é evidência de bug).
- [x] 7.6 Verificação de erro de rede traduzido: confirmada organicamente durante a depuração do item 8.2/8.3 — um erro real do tipo "Failed to fetch" (bloqueio de CSP) foi corretamente traduzido pela `toFriendlyErrorMessage` de `visionWorker.ts` para a mensagem amigável esperada, sem vazar stack trace para a tela
- [x] 7.7 `npx openspec validate ai-vision-and-semantic-search --strict` (retornou "Change 'ai-vision-and-semantic-search' is valid")

## 8. Bugs reais encontrados durante a verificação (não previstos no plano original)

- [x] 8.1 **Loop de renderização infinito quebrava o Lightbox/editor inteiro.** `baseFilteredList` (usado pelo novo efeito de busca semântica) nunca foi memoizado — era recalculado a cada render com uma referência nova, e o `useEffect` de busca semântica o tinha como dependência, disparando `setSemanticScores(new Map())` a cada render, causando um novo render, nova referência, e o ciclo se repetindo indefinidamente. Isso consumia a thread principal a ponto de nunca sobrar tempo para a resolução do `import()` dinâmico do `LightboxModal`, quebrando por completo o botão "Editar imagem" mesmo sem nenhum erro visível no console. Diagnosticado por bissecção (reversão de `NexusExtractorDock.tsx` para o HEAD confirmou que o bug estava ali). Corrigido envolvendo `baseFilteredList` em `useMemo` com as dependências corretas.
- [x] 8.2 **CSP bloqueava o carregador WASM do ONNX Runtime Web — mas a correção óbvia (`blob:` no CSP) é inválida.** Uma execução real do recorte por IA expôs: `Error: no available backend found. ERR: [wasm] TypeError: Failed to fetch dynamically imported module: blob:chrome-extension://...`. Adicionar `blob:` ao `script-src` "resolveria" isso, mas o Chrome recusa esse valor e a extensão para de carregar por completo (ver item 6.1) — o que, por acidente, produzia o MESMO sintoma externo (service worker nunca registra) que uma máquina sob contenção de recursos produziria, e consumiu boa parte da investigação até a causa real (item 8.3) ser isolada com um lançamento manual do Chromium fora do Playwright, com `--enable-logging=stderr`, que expôs a mensagem exata de rejeição do manifest.
- [x] 8.3 **`@huggingface/transformers` só evita o wrapper via `blob:` quando `chrome.runtime.id` é uma string real — e Workers dedicados não têm o global `chrome`.** A biblioteca verifica `typeof chrome !== 'undefined' && typeof chrome.runtime.id === 'string'` para decidir que está numa extensão e usar a URL original em vez de embrulhar o script num Blob. Diferente da service worker da extensão, um Worker dedicado (`new Worker(...)`, o caso de `visionWorker.ts`) não recebe `chrome` automaticamente — então essa checagem sempre falhava ali. Corrigido preenchendo manualmente `self.chrome = { runtime: { id, getURL } }` com o ID real da extensão (obtido de `self.location.hostname`, já verdadeiro, não inventado) antes do `import()` de `@huggingface/transformers`. Como isso exige que o polyfill exista antes da avaliação do módulo, a importação de `@huggingface/transformers` em `visionWorker.ts` deixou de ser estática e passou a ser um `import()` dinâmico (sem `top-level await`, que o target de build do Vite/esbuild não suporta) resolvido dentro de uma Promise (`transformersReady`), consumida por `loadPipeline()`.
- [x] 8.4 **Mesmo com o `chrome` disponível, o WASM tentava carregar de um CDN remoto — e o arquivo `.mjs` companheiro nunca era copiado para a extensão.** Corrigida a detecção de ambiente (item 8.3), o próximo erro real foi `Failed to fetch dynamically imported module: https://cdn.jsdelivr.net/npm/onnxruntime-web@.../ort-wasm-simd-threaded.asyncify.mjs` — sem `env.backends.onnx.wasm.wasmPaths` configurado, o ONNX Runtime usa um CDN público por padrão, bloqueado pelo CSP (`script-src 'self'`). Configurado `wasmPaths` para `chrome.runtime.getURL('assets/')` (aponta para os arquivos já empacotados na extensão). Isso revelou o último bug: o arquivo `.wasm` correspondente já ia para `extension/assets/` (o Vite o detecta via alguma referência estática), mas o `.mjs` "colante" nunca ia, porque `onnxruntime-web` monta esse caminho como string em runtime, não via uma referência que o Vite conseguisse enxergar em tempo de build. Corrigido em `scripts/sync-extension.ts`, copiando os 4 arquivos `ort-wasm-simd-threaded*.mjs` de `node_modules/onnxruntime-web/dist/` para `extension/assets/` a cada build.
