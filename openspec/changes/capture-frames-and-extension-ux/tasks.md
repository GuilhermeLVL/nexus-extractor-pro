## 1. Captura em iframes

- [x] 1.1 `manifest.json`: `all_frames`, `match_about_blank`, `match_origin_as_fallback` (e `jszip.min.js` removido do content script, que não o usa)
- [x] 1.2 `content.js`: `IS_TOP` com modo somente-varredura em subframes (sem dock, sniper, Lens, badges, atalhos, popup)
- [x] 1.3 `background.js`: `FRAME_MEDIA_ITEMS` repassado ao frame 0; `REQUEST_FRAME_SCAN` difundido aos frames da aba
- [x] 1.4 Topo mescla itens de frames no cache e no dock (`crossOriginFrame: true`, IDs do topo)

## 2. Controles

- [x] 2.1 Popup com estado real; toggle Dock respeitado em todas as aberturas; contagem rápida pela varredura do dock
- [x] 2.2 Sniper: handler do CAPTURAR anexado após a criação do cartão (E2E: `tests/e2e/ui-flows-fixture.mjs` check 1, botão vira SALVO)
- [x] 2.3 Alt+X e Alt+S com foco no dock (`ExtensionDockApp` repassa `NEXUS_CLOSE_DOCK`/`NEXUS_TOGGLE_LENS`)
- [x] 2.4 Tamanho mínimo 320×400 (CSS, alças, `NEXUS_RESIZE_MOVE`, resize do dock)
- [x] 2.5 CSV seguro em `src/utils/csvExport.ts`

## 3. Verificação

- [x] 3.1 `tests/csv-export.test.ts` (11 aprovados)
- [x] 3.2 `tests/e2e/frames-fixture.mjs`: 8/8 (imagem de iframe de outra origem no dock, dock único, iframe sem interface, Alt+X no dock, 320×400, toggle Dock, contagem rápida) — `audit/evidence/e2e/frames-fixture.json`
- [x] 3.3 Cobertura em g1 e 9gag (`coverage.mjs`, 2026-09-15): 9gag 50% → 100%; g1 27,6% → 73,1% (iframes de anúncio de outra origem perdidos: 17 → 3); imgur 85,7% → 76,3% com 8 perdas em iframes de anúncio da mesma origem (conjunto de anúncios varia entre rodadas) — `audit/evidence/analysis-coverage/{g1,9gag,imgur}.json`
- [x] 3.4 `tsc`, `npm test`, `build:extension`, `test:e2e` sem regressão (`test:e2e` em 2026-09-15: "Falhas: nenhuma"; reddit caiu em js_challenge anti-robô, limite declarado)
