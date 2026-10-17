## Why

Auditoria de 2026-09-23 (relatório 25) comparou `SPEC.md` com o código atual e encontrou:
- `npm run build` quebrado;
- toda a IA do servidor desligada sem chave Gemini (503), embora o usuário tenha Ollama local;
- busca semântica com modelo só em inglês num produto PT-BR (3/8 acertos em consultas em português);
- telemetria Langfuse falsa (arquivo nunca importado, chave no navegador);
- código morto e antiético (`faceDetectionEngine.ts` com "mesma pessoa" por pontuação inventada);
- requisitos da SPEC ainda parciais: RF-SRC-03, RF-DEV-03, RNF-04 e RNF-05.

## What Changes

- **IA local gratuita:** provedor Ollama no servidor, com a mesma interface do Gemini. Detecção automática do melhor modelo instalado, `AI_PROVIDER`/`OLLAMA_*`, erro honesto quando falta modelo.
- **Saída estruturada (RNF-04):** JSON Schema em `/api/ai-analyze` e no dossiê, nos dois provedores. Saída vazia ou que ecoa a instrução vira `502 AI_BAD_OUTPUT`.
- **Dossiê em duas etapas:** as evidências aparecem na hora; a IA enriquece em segundo plano (`aiMode: "skip"`).
- **Observabilidade (RNF-05):** medição de toda chamada de IA no servidor, com Langfuse opcional via API de ingestão. Só metadados.
- **Busca semântica multilíngue:** `Xenova/multilingual-e5-small` com prefixos E5, limiar relativo, busca híbrida com texto, lote e cache por texto.
- **RF-SRC-03:** árvore de comentários do Reddit (`parentId`/`depth`, UTC, votos) e exportação MD/JSON no dossiê.
- **RF-DEV-03:** pares `imagem + .txt` no ZIP em lote, só com legenda real da IA.
- **RF-ART-02:** presets Midjourney (parâmetros `--ar/--v 6.0/--style raw`) e Flux (linguagem natural).
- **Correções:** `worker.format: 'es'` (build), requisições async penduradas no Express, remoção de código morto, dependências não usadas e nome do pacote.

## Fora de escopo (backlog)

- VLM no navegador (Florence-2) para legenda/OCR sem servidor.
- Moodboard (RF-ART-03).
- Divisão do `NexusExtractorDock.tsx`.
- Comandos extras da paleta ⌘K.
- Decisão sobre o módulo de citações (`quoteKnowledgeService`).

## Impact

- `server.ts`
- `src/services/ai/{ollamaClient,responseSchemas,llmTracing,analysisValidation,semanticSearch}.ts`
- `src/utils/{commentTree,loraCaption}.ts`
- `NexusExtractorDock.tsx`, `NexusUnifiedDossierModal.tsx`, `UnifiedInspectorSheet.tsx`, `DossierSidePanel.tsx`
- `vite.config.ts`, `package.json`, `.env.example`, `README.md`
