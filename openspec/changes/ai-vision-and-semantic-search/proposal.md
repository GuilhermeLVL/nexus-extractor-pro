## Why

Uma exploração anterior de modelos de ML deixou trabalho não-commitado que, em auditoria, não se sustentou: um extrator de entidades nomeadas (NER) que não servia ao objetivo de leitura/extração de mídia, um roteador de IA de 3 camadas cuja terceira camada nunca era usada e que duplicava a orquestração já existente em `BrowserAIProvider.ts`, e um harness de avaliação com apenas 3 casos sintéticos hardcoded que reivindicava "100% de acurácia comprovada" em `tasks.md` sem nunca rodar em CI nem exercitar o código real do servidor. Essas três partes foram descartadas, não adiadas. Esta proposta cobre apenas o que sobreviveu à revisão — remoção de fundo por IA e busca semântica de mídia — agora corrigido: pacote atualizado (`@huggingface/transformers`, o `@xenova/transformers` usado antes está congelado desde 2024), modelo de remoção de fundo trocado por um de licença permissiva e uso geral, carregamento sob demanda (não no bundle principal) e cache com limite.

## What Changes

- Remoção de fundo assistida por IA no editor unificado usa `onnx-community/BEN2-ONNX` (MIT, propósito geral) via `@huggingface/transformers`, rodando no Web Worker dedicado já existente (`visionWorker.ts`), com falha declarada (nunca um recorte vazio silencioso).
- Busca semântica de mídia no dock da extensão usa embeddings `Xenova/all-MiniLM-L6-v2` via `@huggingface/transformers`, carregada só quando o usuário ativa a busca (import dinâmico, não no bundle principal), com cache de vetores limitado e invalidado conforme a lista de mídia muda, e retorno honesto à busca por texto simples quando a busca por conceito não encontra nada ou falha.

## Fora de escopo

- OCR (reconhecimento de texto em imagem, ex. `tesseract.js`): lacuna real identificada na auditoria, mas não solicitada nesta rodada.
- Qualquer pipeline formal de avaliação/observabilidade (Langfuse, DeepEval) além do que já existe em `telemetryService.ts`: não pedido nesta rodada.
- Extração de entidades nomeadas (NER), roteador de 3 camadas e harness de avaliação sintético: removidos por decisão do usuário, não ficam como pendência futura.

## Capabilities

### Modified Capabilities
- `unified-media-editor`: adiciona um modo de remoção de fundo por IA ao lado do modo por cor sólida já existente, reaproveitando o requisito de "nunca apresentar resultado incompleto sem avisar o motivo" (hoje coberto só para falha de CORS) para também cobrir modelo de IA indisponível ou sem rede.

### New Capabilities
- `semantic-media-search`: busca por conceito sobre a mídia capturada no dock, usando embeddings locais, com fallback honesto para busca de texto simples.

## Impact

- `src/workers/visionWorker.ts`, `src/services/ai/visionService.ts`, `src/components/editor/UnifiedEditorModal.tsx`
- `src/services/ai/semanticSearch.ts`, `src/components/NexusExtractorDock.tsx`
- `package.json` (troca de `@xenova/transformers` por `@huggingface/transformers`; remoção de `turndown`)
- `extension/manifest.json` (CSP com `wasm-unsafe-eval`, necessário para o WASM do ONNX Runtime Web)
