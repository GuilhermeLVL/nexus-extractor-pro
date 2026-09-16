## Why

A fase 1 (`2026-09-16-unified-media-editor-phase1`) uniu pintura, corte, conversão e ajustes com intensidade numa única tela, mas todo ajuste ainda vale para a imagem inteira. O plano (`audit/reports/21-editor-unificado-plano-2026-09-15.md`) previa, para a fase 2, ajuste local por pincel com Fluxo (intensidade por passada) e Pluma (dureza da borda), inspirado em Lightroom/Snapseed — pesquisa já feita na fase 1.

**Mudança de arquitetura necessária:** hoje `applyAdjustmentStack` combina todos os ajustes visíveis numa única string de filtro CSS (`ctx.filter`) e desenha a imagem original uma vez. Isso não tem como expressar "só nesta área": um filtro CSS vale para o desenho inteiro. A fase 2 troca para composição por camada — cada ajuste é desenhado sobre uma cópia do estado atual, recortado por uma máscara (pincel ou gradiente), e composto de volta —, o mesmo modelo do Photoshop/Lightroom. Ajustes com máscara `{ kind: 'global' }` continuam produzindo o mesmo resultado visual de antes; não há mudança de comportamento para quem não usar máscara.

## What Changes

**Composição por camada** (`src/utils/adjustmentPipeline.ts`)
- `applyAdjustmentStack` passa a compor ajuste por ajuste (filtra o estado atual → recorta pela máscara → compõe sobre o estado atual), em vez de uma string de filtro única.
- Nova `buildMaskCanvas(mask, width, height)`: pincel (traços com alfa por Fluxo, suavizado pela Pluma) ou gradiente linear.
- Funções puras testáveis em Node (sem `document`/canvas): mapear Fluxo (0-100) para alfa (0-1), mapear Pluma (0-100) para raio de desfoque em pixels, e a lista de pontos de um traço.

**Pincel de máscara na seção Ajustar**
- Cada `AdjustmentLayer` ganha um seletor "Aplicar em: toda a imagem / só esta área". Ao escolher "só esta área", aparecem os controles Fluxo e Pluma e o usuário pinta a região no canvas de preview (mesmo padrão de captura de traço já usado na seção Pintar, mas gravando pontos+raio+fluxo em vez de pixels).
- Prévia da máscara: a área pintada fica visível com uma sobreposição semi-transparente enquanto a camada está selecionada, para o usuário ver onde o ajuste vale.
- Desfazer o último traço da máscara (por camada).

**Sem seleção automática por IA** (repetido do plano): a máscara é sempre desenhada pelo usuário; nenhum "selecionar assunto/céu" automático.

## Impact

- `src/utils/adjustmentPipeline.ts`: `BrushStroke` ganha `flow`; `applyAdjustmentStack` reescrito para composição por camada; novas `buildMaskCanvas`, `flowToAlpha`, `featherToBlurPx`.
- `src/components/editor/UnifiedEditorModal.tsx`: seção Ajustar com o seletor de abrangência por camada, captura do traço da máscara, prévia da área pintada, desfazer traço.
- Testes novos: funções puras de `adjustmentPipeline.ts` em `tests/adjustment-pipeline.test.ts` (Node); `tests/e2e/unified-editor-fixture.mjs` ganha um cenário de ajuste local (compara um pixel dentro e um fora da área pintada).
