## 1. Baseline reproduzível

- [x] 1.1 Commitar o dossiê v2 e o relatório 16 antes de mudar comportamento (commit 07acb0c)
- [x] 1.2 Registrar baseline de `tsc --noEmit` (0 erros) e `npm test` (257 verificações, 0 falhas)
- [x] 1.3 Trazer os scripts de medição do relatório 16 para `tests/e2e/analysis/` com caminhos relativos
- [x] 1.4 Registrar `audit/metrics/baseline-2026-09-14.json` com as métricas da spec `product-scope-and-acceptance` (taxa de exibição e golden sets de busca/dossiê ainda não medidos)

## 2. Reconciliação de specs

- [x] 2.1 Reabrir tasks sem evidência em `dossier-intelligence-engine` (4.2, 5.1, 6.1, 6.2) e adicionar 6.4
- [x] 2.2 Publicar `audit/traceability.md` com status V/U/P/F/M por requisito
- [x] 2.3 Declarar que `benchmark:massive`, `benchmark:sota` e `eval:*` medem formatação de string/URL, não o produto (o README não os cita; declarado em `audit/traceability.md` e no relatório 17)

## 3. Auditorias

- [x] 3.1 Semgrep (SAST/secrets) + `npm audit` triados em real/falso positivo (relatório 17 §7)
- [x] 3.2 Lighthouse na landing e detector de UI (impeccable) com achados priorizados (`audit/evidence/lighthouse/`, relatório 17 §8)
- [x] 3.3 Relatório `audit/reports/17-rebaseline-auditoria-2026-09-14.md`
- [ ] 3.4 Revisão do usuário das specs e do relatório 17 antes da Fase 4
