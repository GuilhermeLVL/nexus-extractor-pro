# Tasks: Image Reverse Intelligence & Deep Dossier Pipeline

## Phase 1: Backend Engineering (Scraping, Embeddings & Dossier Synthesis)
- [x] 1.1 Atualizar tipos e interfaces em `src/types.ts` (`DeepOriginDossier`, `ScrapedSourceData`, `CuratedComment`, `TopicCluster`, `AudienceProfile`, `ImageVectorData`).
- [x] 1.2 Implementar endpoint `POST /api/dossier/vectorize` para expor cálculo de pHash (64-bit), aspect ratio e paleta cromática (referência DISC21).
- [x] 1.3 Aprimorar endpoint `POST /api/dossier/scrape-sources` com suporte resiliente a Reddit JSON API, metadados OpenGraph/JSON-LD e sanitização HTML.
- [x] 1.4 Aprimorar endpoint `POST /api/dossier/generate` com ranqueamento ponderado de comentários (score 0-100), filtragem de ruído (M-MSR), linha do tempo cronológica (NIST MFC-Prov) e síntese em Markdown executivo.

## Phase 2: UX Consolidation & UI Duplication Clean-up
- [x] 2.1 Criar componente unificado `NexusUnifiedDossierModal.tsx` integrando Metabusca Reversa e Dossiê de Inteligência em abas limpas.
- [x] 2.2 Substituir `ReverseSearchModal` e `NexusOriginDossierPanel` pela nova solução unificada em `LiveSimulator.tsx`, `NexusExtractorDock.tsx` e `LightboxModal.tsx`.
- [x] 2.3 Eliminar modais duplicados e redundantes renderizados simultaneamente no DOM.
- [x] 2.4 Substituir badges fixos poluídos no feed simulado por barra flutuante minimalista ativada estritamente no hover da mídia.
- [x] 2.5 Ajustar layout e margens do dock para evitar colisão com a barra de navegação superior (`Navbar.tsx`).

## Phase 3: Scientific Validation & Statistical Benchmarks
- [x] 3.1 Desenvolver script de avaliação estatística `scripts/eval-dossier-statistical.ts` com bateria de testes sobre N=10 cenários representativos.
- [x] 3.2 Validar taxa de identificação de entidade (100%), geração de linha do tempo e rejeição de ruído (≥ 90%).
- [x] 3.3 Executar suíte de testes unitários existentes (`npm test`) e validação estrita do OpenSpec (`openspec validate --all`).
- [x] 3.4 Verificar no navegador a usabilidade, ausência de duplicidades e fluidez visual.
