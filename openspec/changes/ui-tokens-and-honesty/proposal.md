## Why

A paleta foi unificada em 2026-09-14 (`DESIGN.md`), mas as regras ainda não existem como tokens: `src/index.css` não tem `@theme`, e o painel lateral usa cerca de 194 cores hex fixas em classes arbitrárias. Outros pontos seguem abertos:
- **Detector de UI:** restam 22 achados.
- **Lens:** usa shadow DOM aberto, contra o RNF-03.
- **Landing:**
  - apresenta o simulador como "cenários web reais" sem dizer que as páginas são fictícias;
  - o FAQ afirma que a landing lê shadow roots fechados e o histórico de rede.

## What Changes

- **Tokens:** `@theme` em `src/index.css` com `nx-bg`, `nx-surface`, `nx-surface-2`, `nx-border`, `nx-ink`, `nx-ink-muted`, `nx-accent`, `nx-danger`, `nx-warn` e `nx-ok`. O painel lateral e o shell da extensão passam a usar classes de token.
- **Cores injetadas:** cores fora da paleta em `content.js` substituídas pelas cores semânticas do `DESIGN.md`.
- **Lens:** shadow DOM `closed`. Os testes acessam a raiz por um gancho que só existe com a flag `nexus_e2e` ligada no storage da extensão.
- **Landing:** simulador rotulado como demonstração com páginas fictícias; textos do FAQ e dos cards corrigidos.
- **Detector:** achados reais corrigidos e falsos positivos documentados.

## Capabilities

### New Capabilities

- `design-tokens-and-honest-copy`: tokens de design aplicados e textos da interface fiéis ao comportamento.

### Modified Capabilities

- Nenhuma.

## Impact

`src/index.css`, `src/components/dossier/DossierSidePanel.tsx`, `src/extension/ExtensionDockApp.tsx`, `extension/content.js`, `src/components/LiveSimulator.tsx`, `src/components/FAQSection.tsx`, `src/components/FeatureCardsCompact.tsx`, `tests/e2e/extension-real-sites.mjs`, `tests/e2e/analysis/search/t2-reverse.mjs`, `tests/design-tokens.test.ts`.
