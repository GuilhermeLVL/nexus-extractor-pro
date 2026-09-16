## 1. Pipeline: composição por camada

- [x] 1.1 `flowToAlpha(flow: number): number` e `featherToBlurPx(feather: number): number` — funções puras testáveis
- [x] 1.2 `BrushStroke.flow`; `buildMaskCanvas(mask, width, height)` (pincel com traços+fluxo+pluma; gradiente linear)
- [x] 1.3 `applyAdjustmentStack` reescrito: filtra o estado atual → recorta pela máscara (quando não global) → compõe; `{kind:'global'}` continua produzindo o mesmo resultado de antes
- [x] 1.4 `tests/adjustment-pipeline.test.ts`: funções puras (1.1), regressão da fase 1 (pilha só-global continua batendo com os testes existentes)

## 2. Interface

- [x] 2.1 Seletor "Aplicar em: toda a imagem / só esta área" por camada da lista de ajustes
- [x] 2.2 Controles Fluxo e Pluma quando "só esta área" está selecionado
- [x] 2.3 Captura do traço no canvas de preview (pontos, raio do pincel, fluxo) quando uma camada com máscara local está selecionada
- [x] 2.4 Sobreposição semi-transparente mostrando a área pintada enquanto a camada está selecionada
- [x] 2.5 Desfazer o último traço da máscara da camada selecionada

## 3. Verificação

- [x] 3.1 `tsc`, `npm test`, build
- [x] 3.2 `tests/e2e/unified-editor-fixture.mjs`: cenário de ajuste local — pixel dentro da área pintada reflete o ajuste, pixel fora não
- [x] 3.3 axe sem violações nos novos controles; textos seguem `docs/GLOSSARIO-UX.md`
