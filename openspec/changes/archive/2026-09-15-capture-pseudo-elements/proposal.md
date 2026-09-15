## Why

A medição final de cobertura (`coverage.mjs`, 2026-09-15) mostrou que o g1 perde 2 fotos de manchete desenhadas como `background-image` em pseudo-elementos (`div.bstn-hl::before`). A varredura de fundos só lê o estilo do próprio elemento, e o valor só é aceito quando começa por `url(`. Por isso também escapam fundos com várias camadas (`linear-gradient(...), url(...)`), como o botão com imagem do imgur. São imagens de conteúdo, não limitações de iframe.

## What Changes

- A varredura de fundos passa a ler `::before` e `::after` além do próprio elemento.
- Todas as camadas `url(...)` de um `background-image` são extraídas, inclusive depois de gradientes e dentro de `image-set(...)`.
- Continuam ignorados: `data:` (ícones embutidos), `spacer.gif` e hosts menores que 30×30 px.
- Fixture `tests/e2e/pseudo-background-fixture.mjs` com a extensão real.

## Impact

- `extension/content.js` (bloco D da varredura).
- Sem mudança de API, de mensagens nem de interface.
