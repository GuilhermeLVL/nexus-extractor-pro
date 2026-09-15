## Why

A change `dossier-intelligence-engine` tem três tasks abertas desde a auditoria de 2026-09-14:
- **4.2:** `/api/dossier/generate` ainda responde só com o schema v1.
- **5.1:** o painel lateral não mostra proveniência nem aparições.
- **6.2:** não existe teste das rotas.

O Lens também nunca mostra a lista de limitações: `content.js` filtra `unavailable` só com strings, e o servidor envia objetos `{field, reason}`.

## What Changes

- **Seam de teste:** `server.ts` exporta `createApp(deps)` (fetch, busca da Wikipedia, IA e env injetáveis). O autostart só é pulado com `NEXUS_NO_AUTOSTART=1`.
- **`/api/dossier/generate`:** mantém os campos v1, usados pelo Lens, pelo modal e pelos scripts de eval, e acrescenta `dossierV2`, gerado por `trackAppearancesAcrossWeb` + `synthesizeNexusDossierV2`.
  - Falha ou ausência de IA também entra em `dossierV2.unverifiedOrUnavailable`.
  - A Wikipedia passa pelo `guardedFetch`.
- **`/api/dossier/track`:** responde 400 sem `imageUrl` e sem `textQuery`.
- **Componentes v2 compartilhados:** `src/components/dossier/v2/` (origem, linha do tempo, aparições), usados pela aba Dossiê do modal e pelo painel lateral.
- **Painel lateral:** botão "Rastrear proveniência", que respeita o modo privacidade local, com ordenação no cliente.
- **Lens:** exibe as limitações `{field, reason}`.
- **Testes:** `tests/dossier-endpoints.test.ts` sobe o app numa porta efêmera, sem rede.

## Capabilities

### New Capabilities

- `dossier-v2-delivery`: v2 entregue pelas rotas e pelas duas interfaces, com contrato testado.

### Modified Capabilities

- Nenhuma. Conclui as tasks 4.2, 5.1 e 6.2 de `dossier-intelligence-engine`.

## Impact

`server.ts`, `src/components/NexusUnifiedDossierModal.tsx`, `src/components/dossier/DossierSidePanel.tsx`, `src/components/dossier/v2/*`, `extension/content.js`, `tests/dossier-endpoints.test.ts`, `package.json`.
