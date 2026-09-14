# Tarefas de Implementação: Auditoria Estatística Multimodal em Larga Escala

- [x] 1. Tipagem & Interfaces Multimodais <!-- id: task-types -->
  - [x] Adicionar `detectedText?: string[]` e `mediaFormat` em `AiAnalysisData` e `NexusOriginDossier` em `src/types.ts`.
- [x] 2. Expansão dos Endpoints do Servidor (`server.ts`) <!-- id: task-server -->
  - [x] Integrar identificação de texto/OCR no prompt do Gemini e fallback heurístico em `/api/ai-analyze`.
  - [x] Adicionar suporte contextual e resiliência a vídeos e GIFs em `/api/dossier/generate` e `/api/dossier/vectorize`.
  - [x] Fortalecer degradação graciosa contra requisições 404, timeouts e erros de parsing.
- [x] 3. Criação do Dataset de Ground-Truth em Larga Escala (N=60) <!-- id: task-dataset -->
  - [x] Estruturar `tests/datasets/multimodal_large_scale_dataset.json` com 60 cenários em 12 categorias.
- [x] 4. Desenvolvimento do Runner de Avaliação Estatística <!-- id: task-eval-runner -->
  - [x] Criar `scripts/eval-comprehensive-audit.ts` calculando Recall, Precisão, F1, Taxa de Rejeição de Ruído e Percentis p50/p95/p99.
- [x] 5. Execução, Validação e Registro de Evidências <!-- id: task-validate -->
  - [x] Validar OpenSpec com `npx openspec validate --all`.
  - [x] Executar suíte de testes unitários (`npm test`).
  - [x] Executar benchmark estatístico N=60 (`npx tsx scripts/eval-comprehensive-audit.ts`).
  - [x] Validar integridade do TypeScript (`npm run lint`) e compilação da extensão (`npm run build:extension`).
