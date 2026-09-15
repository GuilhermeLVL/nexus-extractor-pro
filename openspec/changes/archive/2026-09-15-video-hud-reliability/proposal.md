## Why

O HUD de vídeo (SPEC §7.4: ±1 quadro, boost de áudio de 300%, captura de quadro, PiP) existe em dois lugares: o HUD injetado na página (`content.js`) e o `UniversalVideoController` do Lightbox. Nenhum dos dois tem teste. O mapeamento de 2026-09-15 encontrou:

- **Captura de quadro no HUD da página:** limitada a 540 px de largura, com a dica "4K", e sem aviso quando o canvas fica bloqueado por CORS.
- **Boost de áudio:** usa `createMediaElementSource` também em vídeo de outra origem sem CORS, o que silencia o áudio de forma irreversível.
- **Passo de quadro:** assume 30 fps e, com `duration` NaN, pula para 0.
- **Controlador do Lightbox:**
  - o loop A-B tem estado, mas não tem interface nem aplicação;
  - as dicas prometem atalhos ←/→ que não existem;
  - a captura usa 1920×1080 quando não sabe o tamanho.

## What Changes

- **Captura de quadro:** feita na resolução nativa do vídeo. Quando o canvas fica bloqueado, a interface mostra o motivo em vez de falhar em silêncio.
- **Boost de áudio:** só é aplicado quando o áudio pode passar pelo Web Audio (mesma origem ou CORS); nos demais casos, fica desabilitado com o motivo.
- **Passo de quadro:** usa a taxa medida por `requestVideoFrameCallback` quando disponível, com fallback de 30 fps declarado, e respeita `duration` inválida.
- **Loop A-B:** marcação de A e B, limpar e repetição aplicada no `timeupdate`.
- **Atalhos ←/→:** ativos no controlador do Lightbox com foco no player.
- **Acessibilidade:** `aria-label` nos botões do HUD da página.
- **Teste:** `tests/e2e/video-hud-fixture.mjs` com um vídeo gerado localmente, da mesma origem.

## Capabilities

### New Capabilities

- `video-hud-controls`: controles de vídeo confiáveis e honestos.

### Modified Capabilities

- Nenhuma.

## Impact

`extension/content.js`, `src/components/UniversalVideoController.tsx`, `src/utils/videoControls.ts` (novo), `tests/video-controls.test.ts`, `tests/e2e/video-hud-fixture.mjs`, `package.json`.
