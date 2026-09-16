## 1. Modelo de dados (funções puras)

- [x] 1.1 `src/utils/contentLayers.ts`: tipos `ContentLayer` (texto/forma/imagem), `createTextLayer`, `createShapeLayer`, `createImageLayer`
- [x] 1.2 `moveLayer`, `resizeLayer` (ambas já aplicam a variação a todos os membros do grupo da camada, não só a ela), `duplicateLayer` (com deslocamento), `deleteLayer`
- [x] 1.3 `reorderLayer` (subir/descer), `moveLayerToIndex` (mover-para-índice, para a lista arrastável), `groupLayers`, `ungroupLayers`, `groupBoundingBox`
- [x] 1.4 `tests/content-layers.test.ts` (Node, `tsx`, sem DOM): cobre 1.1-1.3, incluindo agrupar → mover afeta os dois → desagrupar preserva estado

## 2. Canvas: desenho e interação

- [x] 2.1 `contentCanvasRef`, entre o preview (ajustes) e o canvas de pintura; desenha as camadas de conteúdo na ordem da lista (texto com `fillText`/quebra de linha simples, forma com `fillRect`/`ellipse`, imagem com `drawImage` a partir de uma `HTMLImageElement` carregada por camada a partir do data URL)
- [x] 2.2 Seleção: caixa com alça de redimensionar sobre a camada ativa; arrastar o corpo move, arrastar a alça redimensiona (mesmo padrão de captura de mouse da máscara de ajuste)
- [x] 2.3 Camada dentro de um grupo: mover/redimensionar já aplica a variação aos demais membros (via `moveLayer`/`resizeLayer`)
- [x] 2.4 Composição final (`handleSave`): imagem ajustada → camadas de conteúdo → traço de pintura, nessa ordem, num único raster

## 3. Interface: seção "Camadas"

- [x] 3.1 Nova aba "Camadas" (entre Pintar e Remover fundo); botões "Adicionar texto", "Adicionar forma" (retângulo/elipse), "Adicionar imagem" (input de arquivo; carrega via `FileReader` para data URL, não `createImageBitmap`, para poder serializar no projeto)
- [x] 3.2 Lista de camadas: ícone por tipo, nome, olho (mostrar/ocultar), duplicar, excluir, subir/descer, arrastar para reordenar (`draggable`/`onDragStart`/`onDrop`), checkbox de seleção múltipla
- [x] 3.3 Painel de propriedades da camada selecionada: texto (conteúdo, tamanho, cor, alinhamento, negrito) ou forma (tipo, cor de preenchimento, cor de borda, espessura da borda), mais opacidade para qualquer tipo
- [x] 3.4 "Agrupar" (com 2+ selecionadas) e "Desagrupar" (com um grupo selecionado)

## 4. Exportação: achatar ou preservar

- [x] 4.1 "Baixar imagem editada" passa a compor as camadas de conteúdo (mantém o comportamento já existente de ajustes + pintura)
- [x] 4.2 "Salvar projeto": serializa ajustes, corte/formato e camadas de conteúdo (imagem de camada como data URL) num `.json` baixável
- [x] 4.3 "Abrir projeto": lê esse `.json` (input de arquivo), valida com try/catch (erro explícito se não for um projeto válido) e reconstrói o estado do editor; camadas de imagem reidratam sozinhas pelo efeito que já carrega qualquer `src` sem `HTMLImageElement` em cache

## 5. Verificação

- [x] 5.1 `tsc`, `npm test` (incluindo `content-layers.test.ts`), `npm run build:extension`
- [x] 5.2 `docs/GLOSSARIO-UX.md`: nomes e ícones da seção "Camadas" e dos novos controles
- [x] 5.3 `tests/e2e/unified-editor-fixture.mjs`: adicionar uma camada de texto ou forma, mover, confirmar que aparece no arquivo achatado final; salvar projeto e reabrir, confirmar que a camada volta com a mesma posição/conteúdo (16/16, incluindo o fechar+reabrir "de fábrica" sem camadas e o "Abrir projeto" restaurando a posição exata)
- [x] 5.4 axe sem violações nos novos controles (lista de camadas, painel de propriedades, alças de seleção) — 0 violações, inclusive com texto+forma adicionados e selecionados
