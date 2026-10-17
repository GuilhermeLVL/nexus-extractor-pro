# 25. Auditoria e correções: IA local gratuita, busca PT-BR e lacunas da SPEC

**Data:** 23 de setembro de 2026
**Branch:** `feat/dossier-automation-engine` (HEAD `c4bd8d8`, mudanças não commitadas)
**Change:** `openspec/changes/local-ai-and-spec-gaps` (validada com `--strict`)

## 1. Estado encontrado (linha de base)

| Verificação | Resultado |
|---|---|
| `tsc --noEmit` | 0 erros |
| `npm test` | 29 arquivos, 815 verificações, 0 falhas |
| `npm run build:extension` | ok |
| `npm run build` (web + servidor) | **quebrado**: `worker.format "iife"` não suporta code-splitting (`visionService.ts`) |
| IA do servidor sem `.env.local` | 503 em todas as rotas, embora o Ollama esteja instalado com `qwen2.5`, `llava` e `moondream` |

### Achados

| Achado | Evidência |
|---|---|
| Busca semântica com modelo só em inglês | `Xenova/all-MiniLM-L6-v2`. Medição com 8 consultas PT-BR sobre 10 legendas: acerto do 1º resultado 3/8 |
| Limiar e rótulo enganosos na busca | Cosseno cru ≥ 0,18 exibido como "%". Com modelos E5, irrelevantes pontuam até 0,86 |
| `telemetryService.ts` (Langfuse) | Nunca importado; enviaria a chave pública pelo navegador sem a secreta |
| `faceDetectionEngine.ts` | Não importado. `scanMediaListForSamePerson` rotulava "mesma pessoa" com pontuação inventada (+0,20 mesmo autor, +0,15 retrato) sem comparar pixels. Recorte "otimizado para PimEyes/FaceCheck", contra a decisão do projeto de excluir esses serviços |
| Requisições que podiam ficar penduradas | Express 4 sem captura de rejeição em handlers async, sem middleware de erro |
| RF-SRC-03 | Comentários planos, 8 no máximo, sem respostas e sem exportação |
| RF-DEV-03 | `.txt` só avulso; ZIP em lote sem pares |
| RNF-04 | JSON Schema só em `/api/ai/prompt` quando o cliente mandava |
| RF-ART-02 | Prompt pedia só "prompt em inglês", sem os presets da SPEC |
| Dependências | `three`, `@types/three` e `motion` sem uso; `@types/jszip` obsoleto; pacote chamado `react-example` |

## 2. Correções

Detalhe por tarefa e evidência em `openspec/changes/local-ai-and-spec-gaps/tasks.md`.

1. **Build:** `worker.format: 'es'`.
2. **IA local gratuita:** Ollama com a mesma interface do Gemini. Detecção do melhor modelo instalado a cada 30 s e JSON Schema no `format`. `AI_PROVIDER`, `OLLAMA_MODEL`, `OLLAMA_VISION_MODEL` e `OLLAMA_NUM_GPU`.
3. **Validação da saída:** JSON válido não basta. Eco da instrução ou análise vazia viram `502 AI_BAD_OUTPUT`.
4. **Dossiê em duas etapas:** evidências na hora, IA em segundo plano.
5. **Observabilidade no servidor:** medição de toda chamada; Langfuse opcional, só metadados.
6. **Busca semântica multilíngue** (`multilingual-e5-small`, 7/8), com limiar relativo, busca híbrida, lote e cache por texto.
7. **Árvore de comentários** (Reddit) e exportação MD/JSON.
8. **Pares LoRA** no ZIP.
9. **Presets Midjourney/Flux.**
10. **Limpeza:** código morto, dependências e metadados do pacote.

## 3. O que a verificação real revelou

- **Eco da instrução em modelo pequeno.** O `moondream` via Ollama devolveu JSON válido com `tags=["ate 8 tags"]`. O prompt passou a descrever os campos em prosa, e o servidor recusa essa saída.
- **Regressão causada pela própria mudança, encontrada e corrigida.** Com o Ollama detectado, o dossiê passou a esperar o modelo local antes de exibir qualquer coisa, e o `ui-contract.spec.ts` (contrato 3) falhou. A correção é o carregamento em duas etapas; o contrato voltou a 3/3.
- **Ambiente.** O `dwm.exe` ocupava 14,7 GB dos 16 GB de VRAM (medido pelo contador `GPU Process Memory`), e o Ollama falhava na GPU (`cudaMalloc failed: out of memory` no ROCm). Na CPU funcionou com `OLLAMA_NUM_GPU=0`. A validação da qualidade com um VLM de 7B ficou pendente (tarefa 6.4).

## 4. Verificação final

| Verificação | Resultado |
|---|---|
| `tsc --noEmit` | 0 erros |
| `npm test` | 35 arquivos, 877 verificações, 0 falhas |
| `npm run build` e `npm run build:extension` | ok |
| `test:e2e-ui` | 7/7 (o dossiê do Lens foi gerado pela IA local, em PT-BR) |
| `test:e2e-creator` | 5/5 |
| `test:e2e-semsearch` | 4/4, com o modelo multilíngue baixado e rodando na extensão |
| `ui-contract` + `dialog-stacking` | 3/3 |
| `npm run smoke:ai` (CPU, `qwen2.5:3b` + `moondream`) | health, resumo e análise estruturada ok |

## 5. Não feito / pendente

- Validar prompts e análise com `qwen2.5vl:7b` ou `qwen3-vl:8b`. Precisa liberar a VRAM (logoff ou atualização do driver AMD) e baixar o modelo (~6 GB).
- Langfuse contra um projeto real: não há chaves nesta máquina.
- VLM no navegador (Florence-2 ONNX, MIT) para legenda e OCR sem servidor. Recomendado como próxima etapa.
- RF-ART-03 (moodboard), divisão do `NexusExtractorDock.tsx` (~3.400 linhas), comandos "Copiar SVG" e "Gerar prompt Flux" na paleta ⌘K.
- Decisão do usuário sobre o módulo de citações/ABNT (`quoteKnowledgeService`), fora do núcleo.
- `nexus-world-expansion.html` e `standalone-3d-city.html` (raiz e `public/`): demo 3D sem relação com o produto, modificada por outra sessão. Não foi tocada. Como está em `public/`, vai para o `dist`.
- `bun.lock` não foi regenerado: só o `package-lock.json` reflete a remoção de dependências.
