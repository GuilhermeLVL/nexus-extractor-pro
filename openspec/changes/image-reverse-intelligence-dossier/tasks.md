# Tasks: Image Reverse Intelligence & Deep Dossier Pipeline

## Phase 1: Backend Engineering (Scraping, Embeddings & Dossier Synthesis)
- [ ] 1.1 Criar tipos e interfaces em `src/types.ts` para o novo Dossiê Expandido (`DeepOriginDossier`, `ScrapedSourceData`, `CommentAnalysisCluster`, `AudienceProfile`).
- [ ] 1.2 Implementar motor de extração de páginas web e comentários em `server.ts` (suporte a artigos, metadados OpenGraph/JSON-LD, Reddit/fóruns, com sanitização e timeouts seguros).
- [ ] 1.3 Implementar endpoint `POST /api/dossier/scrape-sources` para ingestão e pré-processamento de URLs de fontes.
- [ ] 1.4 Implementar endpoint `POST /api/dossier/generate` atualizado com prompts enriquecidos no Gemini 2.5 Flash e fallback semântico robusto, processando textos e comentários reais raspados.

## Phase 2: UX Consolidation & UI Duplication Clean-up
- [ ] 2.1 Unificar o `NexusOriginDossierPanel.tsx` e o fluxo de busca reversa em uma interface coesa com duas visões (Metabusca & Fontes + Dossiê de Inteligência Profundo).
- [ ] 2.2 Permitir inserção direta de URLs encontradas e disparo de raspagem com barra de progresso e visualização dos comentários extraídos.
- [ ] 2.3 Remover modais duplicados em `LiveSimulator.tsx`, `NexusExtractorDock.tsx` e `LightboxModal.tsx` (manter apenas uma única instância controlada no nível raiz).
- [ ] 2.4 Limpar os ícones e badges inline redundantes sobrepostos nos posts e avatares do feed simulado, aplicando design minimalista e hover refinado.
- [ ] 2.5 Corrigir posicionamento do dock lateral flutuante para não cobrir a barra de navegação principal (`Navbar.tsx`).

## Phase 3: Testing & Verification
- [ ] 3.1 Testar a extração e raspagem de URLs simuladas e reais no backend.
- [ ] 3.2 Validar a resposta estruturada do Dossiê com timeline, comentários ranqueados e perfis de público.
- [ ] 3.3 Testar no navegador a fluidez da interface, a ausência de duplicidades e o novo visual limpo.
