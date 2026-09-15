## 1. Captura em iframes

- [ ] 1.1 `manifest.json`: `all_frames`, `match_about_blank`, `match_origin_as_fallback`
- [ ] 1.2 `content.js`: `IS_TOP` com modo somente-varredura em subframes
- [ ] 1.3 `background.js`: repassar `FRAME_MEDIA_ITEMS` ao frame 0; difundir pedido de varredura
- [ ] 1.4 Topo mescla itens de frames no cache e no dock (`crossOriginFrame: true`)

## 2. Controles

- [ ] 2.1 Popup com estado real; toggle Dock respeitado em todas as aberturas; contagem rápida pela varredura do dock
- [ ] 2.2 Sniper: handler do CAPTURAR anexado após a criação do cartão
- [ ] 2.3 Alt+X e Alt+S com foco no dock
- [ ] 2.4 Tamanho mínimo 320×400 (CSS, alças, `NEXUS_RESIZE_MOVE`, resize do dock)
- [ ] 2.5 CSV seguro em `src/utils/csvExport.ts` com teste

## 3. Verificação

- [ ] 3.1 `tests/csv-export.test.ts`
- [ ] 3.2 `tests/e2e/frames-fixture.mjs`: página local com iframe de outra origem, dock único, imagem do iframe listada, Alt+X no dock, mínimo 320×400
- [ ] 3.3 Cobertura em g1 e 9gag (`coverage.mjs`) antes/depois
- [ ] 3.4 `tsc`, `npm test`, `build:extension`, `test:e2e` sem regressão
