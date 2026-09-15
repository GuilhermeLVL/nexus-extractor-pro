## Why

A medição de 2026-09-14 (`audit/metrics/after-capture-search-2026-09-14.json`) mostra que as perdas restantes de captura são iframes: 19 de anúncio de outra origem e 6 da mesma origem sem acesso, concentradas em g1 e 9gag. O content script só roda no frame principal (`manifest.json` sem `all_frames`).

O mapeamento de 2026-09-15 também encontrou falhas de uso na extensão:
- rótulo "STANDBY" fixo no popup;
- toggle "Dock" ignorado ao abrir o dock;
- botão CAPTURAR do sniper sem handler, porque o elemento ainda não existe quando o listener é registrado;
- contagem rápida do popup divergente da contagem do dock;
- Alt+X e Alt+S sem efeito com o foco dentro do dock;
- tamanho mínimo 380×420 em vez dos 320×400 da SPEC;
- exportação CSV sem proteção contra injeção de fórmula.

## What Changes

- **Iframes:** o content script roda em todos os frames. Subframes só varrem mídias e enviam os itens ao frame principal pelo background. Dock, sniper, Lens, badges, atalhos e respostas ao popup continuam só no topo.
- **Popup:** estado real no lugar de "STANDBY". O toggle "Dock" passa a ser respeitado e a contagem rápida usa a mesma varredura do dock.
- **Sniper:** handler do botão CAPTURAR anexado depois da criação do cartão.
- **Atalhos:** Alt+X e Alt+S funcionam com foco no dock.
- **Tamanho mínimo:** 320×400 em todos os pontos de redimensionamento.
- **CSV:** células com `=`, `+`, `-` ou `@` no início ganham prefixo `'`; a URL do blob é liberada.

## Capabilities

### New Capabilities

- `frame-capture-and-extension-controls`: captura em iframes e controles da extensão consistentes.

### Modified Capabilities

- Nenhuma.

## Impact

`extension/manifest.json`, `extension/content.js`, `extension/background.js`, `extension/popup.html`, `extension/popup.js`, `src/components/NexusExtractorDock.tsx`, `src/utils/csvExport.ts` (novo), `tests/csv-export.test.ts`, `tests/e2e/frames-fixture.mjs`.
