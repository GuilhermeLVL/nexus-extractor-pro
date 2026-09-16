## Why

Hoje editar uma mídia significa passar por até 4 modais que não se comunicam: `ArtStudioModal` (pintura), `ArtConverterModal` (corte/formato/escala), `AssetTreatmentsModal` (remover fundo) e os filtros binários do `LightboxModal` (Espelhar, Negativo, Realce, Preto e branco — todos liga/desliga na imagem inteira, sem intensidade). Não dá para cortar, pintar e ajustar a saturação antes de um único salvamento. A pesquisa e o plano completo estão em `audit/reports/21-editor-unificado-plano-2026-09-15.md`, com decisões já confirmadas pelo usuário em 2026-09-15: construir do zero em cima do canvas existente (não integrar bibliotecas de terceiro), entregar em fases, e unir só as ferramentas criativas — "Detalhes da mídia" e o gerador de ícone/favicon continuam separados.

Esta é a fase 1 de 3: uma tela só, com os ajustes atuais ganhando controle de intensidade. Ajuste local (máscara/pincel) fica para a fase 2; camadas de conteúdo (texto, formas) para a fase 3.

## What Changes

**Uma tela substitui quatro modais**
- Novo `UnifiedEditorModal` com quatro seções: **Ajustar**, **Cortar e converter**, **Pintar**, **Remover fundo**.
- `ArtStudioModal`, `ArtConverterModal` e a parte de remoção de fundo do `AssetTreatmentsModal` são absorvidos; os componentes antigos saem de uso (o código de conversão/corte/pintura/remoção de fundo é reaproveitado como funções puras, não descartado).
- Um único botão "Baixar imagem editada" aplica corte + pintura + remoção de fundo + pilha de ajustes na resolução final.

**Filtros com intensidade, não mais liga/desliga**
- Pilha de ajustes não destrutiva (`AdjustmentLayer[]`): cada ajuste tem tipo, intensidade 0–100, visibilidade e (nesta fase) máscara sempre `{ kind: 'global' }`.
- Tipos nesta fase: Brilho, Contraste, Saturação, Desfoque, Temperatura, Preto e branco (dessaturação gradual), Realce (nitidez), Negativo (mantém binário — inverter não tem intensidade com sentido visual), Espelhar (geométrico, binário, fora da pilha de ajustes).
- Lista de ajustes aplicados: nome, slider, olho (mostrar/ocultar sem perder o ajuste), remover. Reaplicada do zero sobre a imagem original a cada mudança — a fonte nunca é regravada até o download.

**Consistência com o resto do app**
- Segue `DESIGN.md` (paleta neutra, sem cor nova) e `docs/GLOSSARIO-UX.md` (nomes, texto mínimo 12px).
- Erros (ex.: imagem protegida por CORS ao remover fundo) mostram o motivo, nunca falham em silêncio.
- Nenhuma seleção automática por IA (assunto/céu/pessoa): fora de escopo, declarado no plano.

## Impact

- Novo `src/components/editor/UnifiedEditorModal.tsx` e `src/components/editor/` (painel de ajustes, seções de corte/pintura/remover fundo).
- Novo `src/utils/adjustmentPipeline.ts` (tipo `AdjustmentLayer`, aplicação da pilha sobre um canvas).
- `LightboxModal.tsx`: os botões "Editar imagem", "Converter e recortar" e "Remover fundo" do menu "Mais ações" passam a abrir `UnifiedEditorModal`; a lupa (loupe) do modo de inspeção visual continua separada (é uma ferramenta de análise rápida sobre a imagem exibida, não um editor).
- `ArtStudioModal.tsx`, `ArtConverterModal.tsx`: lógica de canvas/conversão movida para utilitários reaproveitados por `UnifiedEditorModal`; os componentes de modal em si saem de uso (podem ser removidos depois que os testes confirmarem paridade).
- `AssetTreatmentsModal.tsx`: só a aba "Remover fundo" migra; "Ícones e favicon" e "Logo branco" continuam como estão, hoje.
- Testes novos: `tests/adjustment-pipeline.test.ts` (pilha de ajustes, unitário) e `tests/e2e/unified-editor-fixture.mjs` (fluxo completo: abrir, ajustar, cortar, pintar, remover fundo, salvar).
