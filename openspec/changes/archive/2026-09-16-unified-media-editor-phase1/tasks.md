## 1. Modelo de dados e pipeline

- [x] 1.1 `src/utils/adjustmentPipeline.ts`: tipo `AdjustmentLayer`/`AdjustmentMask` (`{kind:'global'}` nesta fase), função pura que aplica a pilha sobre um canvas a partir da imagem original
- [x] 1.2 `tests/adjustment-pipeline.test.ts`: intensidade 0/50/100 para cada tipo, ocultar/reexibir preserva o valor, ordem dos ajustes importa (ex.: desfoque antes de nitidez muda o resultado)

## 2. Tela unificada

- [x] 2.1 `src/components/editor/UnifiedEditorModal.tsx`: casca com as 4 seções (Ajustar, Cortar e converter, Pintar, Remover fundo), preview ao vivo, rodapé "Baixar imagem editada"
- [x] 2.2 Seção Ajustar: lista de `AdjustmentLayer` com slider, olho, remover; botões para adicionar cada tipo
- [x] 2.3 Seção Cortar e converter: reaproveita a lógica de corte/proporção/escala/formato do `ArtConverterModal`
- [x] 2.4 Seção Pintar: reaproveita o canvas de pincel do `ArtStudioModal`
- [x] 2.5 Seção Remover fundo: reaproveita a lógica de tolerância/cor de fundo do `AssetTreatmentsModal`; erro de CORS mostrado com o motivo
- [x] 2.6 Salvar: aplica corte + pintura + remoção de fundo + pilha de ajustes juntos, no formato escolhido

## 3. Integração

- [x] 3.1 `LightboxModal.tsx`: "Editar imagem", "Converter e recortar" e "Remover fundo" no menu "Mais ações" abrem `UnifiedEditorModal`
- [x] 3.2 Confirmar paridade com os modais antigos (mesmos formatos, mesma qualidade de export) antes de tirá-los de uso

## 4. Verificação

- [x] 4.1 `tsc`, `npm test` (incl. adjustment-pipeline), build
- [x] 4.2 `tests/e2e/unified-editor-fixture.mjs`: abrir, ajustar com intensidade, cortar, pintar, remover fundo, salvar — arquivo final confere os quatro efeitos
- [x] 4.3 axe sem violações na tela nova; textos seguem `docs/GLOSSARIO-UX.md`; capturas antes/depois
