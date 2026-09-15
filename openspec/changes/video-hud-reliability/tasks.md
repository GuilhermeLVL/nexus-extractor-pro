## 1. Lógica compartilhada

- [x] 1.1 `extension/videoControls.js` (fonte única, usada pelo `content.js` e pelo Lightbox): `stepTime`, `canBoostAudio`, `nextLoopTime`, `fpsFromSamples`; `tests/video-controls.test.ts` 20/20

## 2. HUD da página (`content.js`)

- [x] 2.1 Captura de quadro em resolução nativa com motivo quando bloqueada (E2E: PNG 640×360, status "Quadro 640x360 salvo")
- [x] 2.2 Boost só quando seguro; desabilitado com motivo nos demais casos (E2E: mesma origem habilitado; outra origem sem CORS desabilitado)
- [x] 2.3 Passo de quadro com fps medido (`requestVideoFrameCallback`) e duração inválida protegida; `aria-label` e status nos botões

## 3. Controlador do Lightbox

- [x] 3.1 Captura nativa com motivo; boost seguro; passo com fps medido
- [x] 3.2 Loop A-B com interface e aplicação no `timeupdate`; atalhos ←/→ com foco no controlador

## 4. Verificação

- [x] 4.1 `tests/video-controls.test.ts` (20 aprovados)
- [x] 4.2 `tests/e2e/video-hud-fixture.mjs` 7/7 — `audit/evidence/e2e/video-hud-fixture.json`
- [x] 4.3 `tsc` (0), `npm test` (todas as suítes), `build:extension`
