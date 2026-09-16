## Why

As fases 1 e 2 (`2026-09-16-unified-media-editor-phase1/2`) unificaram ajuste, corte, pintura e remoção de fundo — tudo operando sobre os pixels da imagem original. O plano (`audit/reports/21-editor-unificado-plano-2026-09-15.md`, seção "Fase 3 — Camadas de verdade") previa, como próximo passo, camadas de CONTEÚDO — texto, formas, uma segunda imagem sobreposta —, reordenáveis, agrupáveis e duplicáveis, com exportação preservando ou achatando a estrutura.

Isso é uma categoria diferente de ajuste/pintura: cada camada de conteúdo é um objeto posicionável (mover, redimensionar), não um efeito sobre os pixels. Hoje não existe nenhum objeto com posição própria no editor — só canvases inteiros (preview, pintura, indicador de máscara). A fase 3 introduz esse conceito.

## What Changes

**Modelo de dados** (`src/utils/contentLayers.ts`, novo)
- `ContentLayer`: `texto`, `forma` (retângulo ou elipse) ou `imagem` (uma segunda imagem sobreposta), cada uma com posição, tamanho, rotação simples (0/90/180/270 não é objetivo desta fase — só posição/tamanho) e opacidade.
- Funções puras testáveis em Node: criar camada, mover, redimensionar, duplicar (com deslocamento), excluir, reordenar (para cima/para baixo e por arrastar na lista), agrupar/desagrupar um conjunto de ids selecionados, calcular a caixa delimitadora de um grupo.
- Grupo simples: um `groupId` compartilhado; mover ou redimensionar qualquer membro do grupo aplica a mesma variação aos demais; duplicar ou excluir um membro age só nele (agrupar não implica exclusão/duplicação em cascata, para manter o modelo previsível).

**Nova seção "Camadas" no editor unificado**
- Nova aba, entre Pintar e Remover fundo. Lista de camadas de conteúdo (ícone por tipo, nome editável, olho para mostrar/ocultar, duplicar, excluir, subir/dessubir), com seleção múltipla (checkbox) para agrupar.
- No canvas: a camada selecionada mostra uma caixa com alça de redimensionar; arrastar o corpo move, arrastar a alça redimensiona. Mesmo padrão de captura de mouse já usado pela máscara de ajuste (fase 2) e pelo pincel de pintura (fase 1).
- Adicionar texto: caixa de texto editável (conteúdo, tamanho da fonte, cor, alinhamento, negrito).
- Adicionar forma: retângulo ou elipse, com cor de preenchimento e de borda.
- Adicionar imagem: escolher um arquivo local, lido como data URL (`FileReader`, não `createImageBitmap` como a imagem principal) para que a camada seja serializável no "Salvar projeto"; entra como uma nova camada posicionável.

**Composição e exportação**
- Ordem de composição (de baixo para cima): imagem ajustada (pipeline das fases 1/2) → camadas de conteúdo, na ordem da lista → traço do pincel livre (Pintar), que continua sempre por cima — nenhuma mudança na fase Pintar.
- "Baixar imagem editada" (achatar): continua gerando um único raster (PNG/JPEG/WebP) com tudo composto, como hoje — camadas de conteúdo entram nesse arquivo mas deixam de existir como objetos separados.
- Nova opção "Salvar projeto" (preservar): baixa um `.json` com a pilha de ajustes, corte/formato e as camadas de conteúdo (imagens de camada como data URL); "Abrir projeto" recarrega esse `.json` e reconstrói o estado editável. É a única forma de reabrir para editar depois — um PNG achatado nunca guarda estrutura de camadas.

**Fora de escopo, declarado**
- Formas de linha/seta e rotação livre (só posição/tamanho nesta fase).
- Grupos aninhados (grupo dentro de grupo).
- Preenchimento com gradiente ou texto com múltiplas fontes carregadas — usa a fonte do sistema já usada no resto da interface.

## Impact

- `src/utils/contentLayers.ts` (novo): tipos e funções puras, testadas em `tests/content-layers.test.ts` (novo, roda com `tsx`, sem DOM).
- `src/components/editor/UnifiedEditorModal.tsx`: nova seção "Camadas", novo `contentCanvasRef` entre o preview e o canvas de pintura, composição na exportação achatada, "Salvar projeto"/"Abrir projeto".
- `docs/GLOSSARIO-UX.md`: nomes e ícones da nova seção e dos controles (Camadas, Texto, Forma, Imagem, Agrupar, Desagrupar, Duplicar, Salvar projeto, Abrir projeto).
- `tests/e2e/unified-editor-fixture.mjs`: cenário de camada de conteúdo (adicionar texto ou forma, mover, confirmar no arquivo achatado final) e cenário de salvar/abrir projeto.
