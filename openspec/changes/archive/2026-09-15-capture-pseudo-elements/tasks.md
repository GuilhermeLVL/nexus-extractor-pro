## 1. Captura

- [x] 1.1 Bloco D do `content.js` lê `::before` e `::after` e extrai todas as camadas `url(...)` (fixture checks 1 e 2; antes da correção 1/3)
- [x] 1.2 `data:`, `spacer.gif` e hosts < 30×30 continuam ignorados (fixture check 3)

## 2. Verificação

- [x] 2.1 `tests/e2e/pseudo-background-fixture.mjs` (foto em `::before`, gradiente + imagem, ícone `data:` ignorado): 3/3
- [x] 2.2 Regressão: `test:e2e-frames` 8/8 e `test:e2e-thumbs` 7/7
- [x] 2.3 `coverage.mjs` em g1 e imgur antes/depois: g1 21/27 (6 perdas, 2 fotos de manchete em `::before`) → 26/28 (2 perdas, ambas ícones `data:` de ~300 bytes em iframe de anúncio, excluídos pela spec); imgur 32/37 → 34/40 (botão com fundo capturado; restam anúncios do googlesyndication em iframes `about:blank` e ícones `data:`)
