## 1. Contrato e Tipagem do Dossiê v2

- [x] 1.1 Definir o schema tipado do Dossiê v2 em `src/types/dossier.ts` (alvos, assinaturas SHA-256/pHash, timeline de proveniência, aparições web, grafo de conexões e array de limitações/indisponíveis)
- [x] 1.2 Implementar validadores de integridade e regras de anti-alucinação estritas (rejeitar dados sintéticos e campos com fallbacks artificiais)

## 2. Rastreamento Histórico e Provedores de Busca Reversa

- [x] 2.1 Implementar o serviço de consulta ao Internet Archive Wayback Machine CDX API (`src/services/dossier/waybackArchiveService.ts`) para resgate da primeira captura documentada
- [x] 2.2 Implementar o motor de rastreamento reverso de imagens e textos (`src/services/dossier/reverseIntelligenceEngine.ts`) integrando Google Cloud Vision Web Detection, Lens/SERP e Wayback
- [x] 2.3 Implementar raspador de metadados forenses de publicação (`src/services/dossier/forensicSourceScraper.ts`) extraindo Schema.org, OpenGraph `article:published_time` e HTTP `Last-Modified`

## 3. Algoritmo de Ordenação e Síntese Executiva

- [x] 3.1 Implementar módulo de ordenação configurável (`src/services/dossier/dossierRankingService.ts`): ordenação cronológica (origem mais antiga até recente) e ordenação por relevância (score de autoridade e similaridade)
- [x] 3.2 Implementar o sintetizador de relatório executivo em Markdown com links canônicos e bullet points auditáveis (`src/services/dossier/dossierSynthesizer.ts`)
- [x] 3.3 Integrar o grafo de conexões simples entre ativo, veículo/site de publicação e entidades extraídas

## 4. Endpoints de Servidor e Integração com Backend

- [x] 4.1 Implementar/atualizar rota `POST /api/dossier/track` no `server.ts` para rastreamento de aparições web
- [x] 4.2 Implementar/atualizar rota `POST /api/dossier/generate` no `server.ts` com o novo schema Dossiê v2 e integrando Gemini multimodal de forma estrita (sem fallbacks falsos) — _concluída em 2026-09-15 (change `dossier-v2-completion`): resposta v1 + `dossierV2`, limitação `ai` estrita; evidência `tests/dossier-endpoints.test.ts`_
- [x] 4.3 Garantir que o endpoint exponha `unverifiedOrUnavailable` detalhando ausência de comentários ou fontes sem inventar dados

## 5. Interface do Usuário (Extensão e Modal)

- [x] 5.1 Atualizar `src/components/dossier/DossierSidePanel.tsx` para exibir a linha do tempo cronológica de proveniência, links com bullet points e alternador de ordenação (Cronológica vs Relevância) — _entregue pela change dossier-v2-completion (seção Proveniência com DossierV2View); E2E em tests/e2e/ui-flows-fixture.mjs check 3_
- [x] 5.2 Atualizar `src/components/NexusUnifiedDossierModal.tsx` para apresentar o novo formato do Dossiê v2 com mapa de aparições e avisos de integridade

## 6. Validação e Testes

- [x] 6.1 Criar testes unitários para os serviços de timestamping forense, ordenação e raspador de metadados — _concluída em 2026-09-14: cenário 6 de `tests/dossier-v2-intelligence.test.ts` cobre `scrapeForensicSource` e `trackAppearancesAcrossWeb`_
- [x] 6.2 Criar teste de integração para os endpoints `/api/dossier/track` e `/api/dossier/generate` validando a ausência de alucinação e a correta montagem do dossiê — _concluída em 2026-09-15: `tests/dossier-endpoints.test.ts` (22 verificações, app real em porta efêmera, sem rede)_
- [x] 6.4 _(concluída em 2026-09-14, commit ac27fc4; evidência: `tests/dossier-v2-intelligence.test.ts` cenário 6, `tests/url-guard.test.ts`, `audit/metrics/final-2026-09-14.json`)_ Corrigir rótulos enganosos (página de captura como `exact_image`, data Wayback da página como primeira ocorrência do ativo, `verified_archive` fixo, Last-Modified como publicação, autocertificação `clean_zero_hallucination`) e SSRF em `/api/dossier/track` — _adicionada em 2026-09-14 (auditoria de rebaseline)_
- [x] 6.3 Executar bateria de testes do projeto (`npm test`) e verificação de tipos (`tsc --noEmit`)
