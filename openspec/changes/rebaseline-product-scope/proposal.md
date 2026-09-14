## Why

As changes anteriores foram marcadas como concluídas sem evidência. As 12 specs passam em `openspec validate`, mas o mapeamento de 2026-09-14 (relatórios 13–16 e auditoria de rebaseline) encontrou:
- tasks marcadas falsamente como feitas;
- rótulos enganosos no dossiê v2;
- captura que exibe menos da metade das mídias em sites como Reddit;
- busca com filtros quebrados;
- features prometidas que não existem ou mostram modelo como se fosse resultado.

Os benchmarks de "2.500 casos, 100%" medem formatação de string, não o produto. Falta um contrato de escopo com métricas verificáveis.

## What Changes

- **Escopo explícito**: núcleo do produto = captura, exibição, busca, download e dossiê de evidências. Tudo o mais prometido em `SPEC.md` e `DOSSIE_INTELIGENCIA_PRODUTO.md` sem implementação real vai para backlog declarado (decisão do usuário, 2026-09-14).
- **Critérios de aceite numéricos** para cobertura de captura, taxa de exibição, busca, honestidade do dossiê, acessibilidade e regressões (CA-01/02/03/05).
- **Regra de verificação**: nenhuma task é marcada concluída sem evidência reproduzível no repositório (script + saída em `audit/evidence/` ou teste em `npm test`).
- **Ordem das changes seguintes**: `capture-coverage` → `search-reliability` → `dossier-v2-honest-labels` (task 6.4 de `dossier-intelligence-engine`) → `ui-design-system` → `feature-honesty`.

## Capabilities

### New Capabilities

- `product-scope-and-acceptance`: escopo do núcleo, fora de escopo declarado, métricas de aceite e regra de evidência para concluir tasks.

### Modified Capabilities

- Nenhuma nesta change. As specs existentes serão revisadas nas changes de cada frente.

## Impact

- **Specs**: nova capability; tasks falsas de `dossier-intelligence-engine` reabertas (4.2, 5.1, 6.1, 6.2) e task 6.4 adicionada.
- **Testes**: scripts de medição do relatório 16 passam a viver em `tests/e2e/analysis/`.
- **Documentação**: `audit/reports/17-rebaseline-auditoria-2026-09-14.md` e `audit/traceability.md`.
