# 21 — Editor de mídia unificado: pesquisa e plano estruturado (2026-09-15)

Pedido do usuário: agrupar pintura, corte, conversão/compressão, rotação e ajustes/filtros numa única tela, com opção de salvar; pesquisar referências e trazer ideias (camadas, filtros, edição de imagem); melhorar os filtros atuais (saturação, blur, preto e branco) com controle de intensidade e localização (aplicar só numa parte da imagem).

Decisões já confirmadas com o usuário (2026-09-15): construir do zero em cima do canvas que já existe (não integrar Filerobot/Konva); entregar em fases; a tela une só as ferramentas criativas — "Detalhes da mídia" e o gerador de ícone/favicon continuam separados.

## 1. Estado atual (levantado no código)

Hoje a edição está espalhada em 4 lugares que não se comunicam — o usuário não consegue cortar, pintar e ajustar a saturação antes de um único salvamento:

| Tela | Arquivo | Faz | Não faz |
|---|---|---|---|
| Editar imagem | `ArtStudioModal.tsx` (296 linhas) | Canvas 2D: pincel livre, cor, espessura; um filtro CSS global só na exportação | Sem corte, sem ajustes com slider, sem camadas |
| Converter e recortar | `ArtConverterModal.tsx` (416 linhas) | Formato (PNG/JPEG/WebP), corte por proporção, escala 1x/2x/3x, paleta | Sem pintura, sem filtros |
| Remover fundo | `AssetTreatmentsModal.tsx` (489 linhas) | Remoção de fundo por tolerância, ícones/favicon, logo branco | Isolado das outras ferramentas |
| Lupa (tela cheia) | `LightboxModal.tsx` (1267 linhas) | Espelhar, Negativo, Realce, Preto e branco | Tudo liga/desliga inteiro na imagem (`filter: invert(1)` etc.), sem intensidade, sem área |

`DevToolsPanel.tsx` (código/CSS) e `UnifiedInspectorSheet.tsx` ("Detalhes da mídia": hash, paleta, EXIF) ficam de fora — são inspeção e exportação técnica, não edição criativa.

## 2. Pesquisa (2026-09-15)

**Bibliotecas de referência (não vamos usar, mas orientam o modelo de dados):**
- [Toast UI Image Editor](https://github.com/nhn/tui.image-editor) (NHN, código aberto): canvas único com corte, girar, espelhar, redimensionar, desenho livre e por forma, texto, filtros com máscara.
- [Filerobot Image Editor](https://www.blog.brightcoding.dev/2026/07/17/filerobot-image-editor-the-essential-tool-every-developer-needs) (React, MIT, usa Konva.js): corte, redimensionar, espelhar, ajuste fino, anotação, marca d'água, filtros.

**Edição não destrutiva (Photoshop/Lightroom):** ajustes vivem em camadas próprias, nunca "queimados" nos pixels — podem ser desligados, reajustados ou removidos a qualquer momento. Máscaras de camada controlam ONDE um ajuste vale. ([PRO EDU](https://proedu.com/blogs/photoshop-skills/the-power-of-adjustment-layers-in-photo-editing), [Photoshop Essentials](https://www.photoshopessentials.com/photo-editing/adjustment-layers/))

**Ajuste local/seletivo (Lightroom masking, Snapseed):** pincel com dois parâmetros — **Fluxo** (intensidade por passada; baixo = constrói o efeito aos poucos) e **Pluma/Feather** (borda dura ou suave); também máscara em gradiente (linear) e radial; máscaras por faixa de cor/luminância. ([Adobe: Masking](https://helpx.adobe.com/lightroom/desktop/edit-photos/masking.html), [Icon Photography School](https://photographyicon.com/lightroom-masking-selective-adjustments/))

**Comparação de editores de tela única:** Pixlr é citado como exemplo do que NÃO fazer — divide Editor e Express em dois apps separados, "que deveriam ser um só" ([PetaPixel](https://petapixel.com/best-free-online-photo-editor/)) — exatamente o problema atual do Nexus. Canva é citado como o mais integrado: um ajuste pode valer para a imagem toda, só o primeiro plano ou só o fundo — um meio-termo mais simples que máscara livre.

**Slider de intensidade:** um controle + valor numérico + pré-visualização em tempo real; comparação antes/depois lado a lado ou por sobreposição. ([Eleken: Slider UI](https://www.eleken.co/blog-posts/slider-ui))

## 3. Decisão de arquitetura

**Construir do zero, em cima do canvas do `ArtStudioModal`** (não Filerobot/Toast UI): mantém a paleta neutra do Nexus (`DESIGN.md`) sem reestilizar uma UI de terceiro, mantém o pacote da extensão pequeno (o build já avisa sobre chunks grandes) e segue o padrão deste projeto de construir e auditar o próprio código.

**Sem seleção automática por IA** ("Selecionar assunto/céu/pessoa" da Lightroom): exigiria um modelo de visão computacional que este projeto não tem hoje, e contrariaria a regra central de não fabricar capacidade — fica como ideia futura, declarada, não implementada.

**Modelo de dados — pilha de ajustes não destrutivos**, inspirado em Photoshop/Lightroom mas simplificado para o caso de uso (uma imagem por vez, sem múltiplas camadas de conteúdo na v1):

```ts
interface AdjustmentLayer {
  id: string;
  type: 'brightness' | 'contrast' | 'saturation' | 'blur' | 'grayscale' | 'invert' | 'sharpen' | 'temperature';
  intensity: number;       // 0–100, mapeado para o parametro real do filtro/algoritmo
  mask: AdjustmentMask;    // onde o ajuste vale
  visible: boolean;        // liga/desliga sem perder o ajuste
}
type AdjustmentMask =
  | { kind: 'global' }                                   // imagem toda (v1)
  | { kind: 'brush'; strokes: BrushStroke[]; feather: number } // pincel local (v2)
  | { kind: 'gradient'; from: Point; to: Point };          // gradiente linear (v2)
```
A pilha de `AdjustmentLayer[]` é reaplicada do zero sobre a imagem original a cada mudança (não destrutivo de verdade: a imagem-fonte nunca é regravada até o "Salvar"), e cada camada pode ser reordenada, desligada ou removida.

## 4. Direção de design

- **Paleta:** Restrita (`DESIGN.md` já define a paleta neutra do Nexus); nenhuma cor nova.
- **Cena:** o usuário já está investigando/extraindo mídias numa página, decide editar uma imagem antes de baixar — sessão curta (segundos a poucos minutos), foco na tarefa, tema escuro já usado em toda a extensão (consistente com o resto, sem mudar aqui).
- **Referências nomeadas:** Lightroom (painel de ajustes + máscara com Fluxo/Pluma) para o modelo de ajuste local da fase 2; Canva (ajuste "imagem toda / primeiro plano / fundo") como meio-termo mais simples que se poder considerar entre a fase 1 (só global) e a fase 2 (máscara livre); nenhuma influência visual de Photoshop/Canva na pele da UI — a interface usa só os componentes e tokens que já existem no Nexus (`DESIGN.md`, `src/index.css`).

## 5. Escopo por fase

### Fase 1 — Uma tela, ajustes com intensidade (este é o próximo change OpenSpec: `unified-media-editor-phase1`)
- Um único modal substitui `ArtStudioModal` + `ArtConverterModal` (as partes de corte/formato/escala) + o corpo de ajustes do `AssetTreatmentsModal` (remover fundo), com abas ou seções: **Ajustar** (filtros com slider), **Cortar e converter**, **Pintar**, **Remover fundo**.
- Os 4 filtros atuais do Lightbox (Espelhar continua binário, é geométrico) ganham slider de intensidade 0–100: Realce (contraste/nitidez), Preto e branco (dessaturação gradual, não binária), Negativo continua binário (inverter não tem "intensidade" com sentido visual), e ENTRAM: Saturação, Desfoque (blur), Brilho, Temperatura — pedidos explicitamente pelo usuário ("saturação, blur").
- Pilha de ajustes (`AdjustmentLayer[]`) já existe como modelo de dados, mas todo `mask` é `{ kind: 'global' }` nesta fase — sem pincel local ainda.
- Painel de camadas simples: lista vertical dos ajustes aplicados, cada um com nome, olho (visível/oculto), slider de intensidade e um "×" para remover; arrastar para reordenar fica para quando houver mais de um tipo de ajuste que dependa de ordem (ex.: desfoque antes de nitidez muda o resultado).
- Corte por proporção e escala (já existentes no ArtConverter) entram como uma aba/seção da mesma tela, não mais um modal à parte.
- Pintura (pincel, cor, espessura) do ArtStudio vira uma ferramenta dentro da mesma tela.
- Remover fundo (tolerância, cor de fundo) do AssetTreatments entra como mais uma seção.
- **Salvar:** um único botão no rodapé aplica a pilha de ajustes + corte + pintura + remoção de fundo na resolução final e baixa o arquivo (reaproveita `convertBlobToFormat`/`saveMediaBatchToLocalDirectory` já existentes).
- Ícones/favicon/logo branco e "Detalhes da mídia" **não entram** — continuam onde estão.

### Fase 2 — Ajuste local (máscara)
- Pincel com Fluxo (intensidade por passada) e Pluma (dureza da borda), aplicando um `AdjustmentLayer` só na área pintada.
- Opção simplificada "aplicar em: toda a imagem / só esta área" antes de entrar na máscara livre (o meio-termo do Canva), para quem não quer desenhar uma máscara.
- Desfazer/refazer por traço.

### Fase 3 — Camadas de verdade
- Múltiplas camadas de CONTEÚDO (não só ajuste): texto, formas, uma segunda imagem sobreposta.
- Reordenar por arrastar, agrupar, duplicar.
- Exportar preservando ou achatando as camadas.

## 6. Estados a cobrir (fase 1)

| Estado | O que mostrar |
|---|---|
| Padrão | Imagem original com a pilha de ajustes vazia; sliders no zero/neutro |
| Ajuste aplicado | Pré-visualização atualiza na hora (igual ao `ArtConverterModal` de hoje); item aparece na lista de ajustes |
| Muitos ajustes | Lista rola; sem limite artificial de quantos ajustes empilhar |
| Corte ativo | Guia de proporção sobre a imagem, preview do resultado |
| Remover fundo processando | Indicador de progresso (operação pode não ser instantânea em imagens grandes) |
| Erro ao processar (ex.: imagem protegida por CORS) | Mensagem com o motivo, como já é feito em todo o resto do app — nunca falha silenciosa |
| Salvando | Botão em carregamento; ao concluir, aviso com o nome do arquivo |
| Desfazer | Histórico dentro da sessão do editor (fechar sem salvar descarta) |

## 7. Conteúdo e rótulos (seguem `docs/GLOSSARIO-UX.md`)

- Título da tela: **"Editar imagem"**.
- Abas/seções: **Ajustar**, **Cortar e converter**, **Pintar**, **Remover fundo**.
- Cada ajuste na lista: nome (ex.: "Saturação"), slider com valor 0–100, olho para mostrar/ocultar, "×" para remover.
- Botão de salvar: **"Baixar imagem editada"**.
- Sem termo técnico de edição profissional sem explicação (ex.: não usar "clipping mask" cru; usar "aplicar só nesta área").

## 8. Referências recomendadas para a implementação
- `layout.md` (impeccable): arranjo do painel de ajustes + preview + abas numa tela sem virar polateia de controles.
- `interaction-design.md` (impeccable): slider com preview ao vivo, arrastar para reordenar.
- `onboard.md` (impeccable): primeira vez que o usuário abre a tela unificada (substituindo 4 modais conhecidos por 1) precisa de uma pista visual, não um tutorial forçado.
- `docs/GLOSSARIO-UX.md` e `DESIGN.md` (deste projeto): nomes, ícones, paleta, tamanho mínimo de texto.

## 9. Fora de escopo (declarado)
- Seleção automática por IA (assunto/céu/pessoa): precisaria de um modelo de visão computacional; não implementado, não prometido.
- Câmadas de conteúdo (texto, formas, múltiplas imagens): fase 3, não fase 1.
- Editor de vídeo: fora deste plano; `UniversalVideoController.tsx` já tem seus próprios controles, sem relação com este editor de imagem.
