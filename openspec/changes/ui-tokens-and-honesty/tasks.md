## 1. Tokens

- [x] 1.1 `@theme` em `src/index.css` com os tokens do `DESIGN.md` (15 tokens `--color-nx-*`)
- [x] 1.2 Painel lateral e shell da extensão sem hex arbitrário (194 + 15 classes migradas; 0 restantes)
- [x] 1.3 Cores injetadas pelo `content.js` dentro da paleta (9 cores fora da paleta trocadas; 0 restantes)

## 2. Lens e honestidade

- [x] 2.1 Shadow root `closed` com gancho de teste por flag; E2E atualizados (`extension-real-sites.mjs`, `analysis/search/lib.mjs`; `tests/e2e/lens-shadow-fixture.mjs` 4/4)
- [x] 2.2 Landing: simulador rotulado como demonstração; FAQ e cards corrigidos (`LiveSimulator.tsx`, `FeatureCardsCompact.tsx`, `FAQSection.tsx`)

## 3. Verificação

- [x] 3.1 `tests/design-tokens.test.ts` (zero `-[#` em componentes) 13/13, incluído no `npm test`
- [x] 3.2 Detector de UI: achados reais corrigidos, falsos positivos documentados (`detector-triage.md`: 22 achados, 0 reais)
- [x] 3.3 `tsc` 0 erros, `npm test` todas as suítes passando, `build:extension` OK, E2E do Lens 4/4
