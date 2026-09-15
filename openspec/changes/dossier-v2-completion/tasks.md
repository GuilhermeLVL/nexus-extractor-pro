## 1. Servidor

- [x] 1.1 `createApp(deps)` exportado em `server.ts`; autostart desativável por `NEXUS_NO_AUTOSTART=1` (evidência: `tests/dossier-endpoints.test.ts` sobe o app em porta efêmera)
- [x] 1.2 `/api/dossier/generate` com `dossierV2` e limitação `ai` estrita; Wikipedia via fetch injetado (evidência: 7 verificações de generate no teste)
- [x] 1.3 `/api/dossier/track` com 400 para entrada vazia (evidência: teste "corpo vazio -> 400 BAD_REQUEST")

## 2. Interface

- [x] 2.1 Componentes compartilhados em `src/components/dossier/v2/DossierV2View.tsx` (origem, linha do tempo, aparições com ordenação no cliente, limitações, cópia em Markdown)
- [x] 2.2 Modal usa o componente na aba Busca Reversa e exibe `dossierV2` da geração na aba Dossiê (`data-testid="dossier-tab-v2"`)
- [x] 2.3 Painel lateral: rastrear proveniência, linha do tempo e ordenação; bloqueio em privacidade local (E2E: `tests/e2e/ui-flows-fixture.mjs` checks 3 e 4)
- [x] 2.4 Lens exibe limitações `{field, reason}` (E2E: `tests/e2e/ui-flows-fixture.mjs` check 5, seção Informações não disponíveis com knowledge/comments/sentiment)

## 3. Verificação

- [x] 3.1 `tests/dossier-endpoints.test.ts`: 22 aprovados (track offline, 400, generate sem chave / erro / JSON do modelo, Lens sem v2)
- [x] 3.2 `tsc` (0 erros), `npm test` (todas as suítes aprovadas), `build:extension`
- [x] 3.3 Tasks 4.2 e 6.2 de `dossier-intelligence-engine` marcadas com evidência; 5.1 aguarda 2.3
