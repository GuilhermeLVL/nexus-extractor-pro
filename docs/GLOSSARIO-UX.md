# Glossário e regras de escrita da interface

Fonte única dos nomes, textos e ícones da interface do Nexus (extensão, painéis e modais). Criado na fase 2 do redesenho de UX (`openspec/changes/ux-phase2-language-icons`), a partir da auditoria `audit/reports/20-auditoria-ux-2026-09-15.md`.

## Regras de escrita

1. **Português do Brasil com acentos.** "Dossiê", "Página", "Seleção", "Análise", nunca "Dossie", "Pagina", "Selecao".
2. **Caixa de frase.** Só a primeira letra maiúscula, sem CAIXA ALTA nem Title Case: "Baixar todas", não "BAIXAR TODAS" ou "Baixar Todas". Exceções: siglas (PNG, ZIP, URL) e nomes próprios (Google Lens, TinEye).
3. **Botões.** Verbo no imperativo, até 3 palavras: "Baixar", "Descobrir origem", "Copiar link".
4. **Sem jargão na tela principal.** Termos técnicos (SHA-256, pHash, DOM, CORS, OSINT, MV3, JSON, API, webhook) só em "Detalhes técnicos" ou dicas, e sempre com explicação.
5. **Sem marketing nem promessas.** Não usar "Pro", "Engine", "Forense", "Pericial", "Inteligente", "Ultra", "Magic", "SOTA", "Laudo", "Custódia" nem emojis.
6. **Mensagens de erro.** Dizer o que aconteceu e o que fazer: "Não foi possível baixar 2 imagens: o site bloqueou o acesso. Tente abrir a imagem em uma nova aba."
7. **Estados vazios.** Uma frase e uma ação: "Nenhuma mídia encontrada nesta página." + "Procurar de novo".
8. **Um nome por ação.** Nunca dois rótulos diferentes para a mesma coisa, nem o mesmo rótulo para coisas diferentes.
9. **Botão só com ícone.** Sempre com `aria-label` e `title` com o mesmo texto do glossário.
10. **Valores internos.** Nunca aparecem na tela (`key-points`, `DRAFT`, `google_vision`, `available`); mostrar a tradução.

## Glossário

| Conceito | Nome na interface | Não usar |
|---|---|---|
| Painel da extensão sobre a página | Painel Nexus | Dock, Dock Flutuante, Workbench |
| Aba de mídias do painel | Mídias | Extrator de Mídias |
| Aba de investigação do painel | Investigar | Dossiê de Investigação, Nexus Intelligence Suite |
| Descobrir onde uma imagem aparece e desde quando | Descobrir origem | Proveniência, Metabusca Reversa, Dossiê Pericial, Rastrear Aparições, Busca Reversa (como título) |
| Abrir a imagem em todos os buscadores de uma vez (Google Lens, TinEye, Yandex, Bing, SauceNAO, IQDB, e Baidu/Lenso por envio de arquivo na extensão) — botão dentro da aba "Buscar na web" | Buscar em todos | Busca Web, Busca Reversa Direta, Lens (sozinho) |
| Trazer os links da página de resultados | Importar resultados | — |
| Tela de detalhes de uma mídia | Detalhes da mídia | Inspector Unificado, Inspetor, Inspector Artista |
| Perfis da tela de detalhes | Básico · Criação · Código · Pesquisa | Usuário · Artista · Desenvolvedor · Busca/OSINT |
| Ver a mídia grande | Ver em tela cheia | Lightbox, Cinema, Preview |
| Selecionar mídias na página com o mouse | Escolher na página | Modo Sniper, Sniper (Hover), Mira |
| Rolar a página automaticamente coletando mídias | Rolar e coletar | Deep Miner, Auto-Miner, Minerador, Mineração |
| Recortar uma área da tela | Recortar tela | Nexus Lens (como ação), Lupa |
| Varrer a página de novo | Procurar de novo | Scan Rápido, Escanear Página, Forçar Re-Scan, Varredura no DOM |
| Encontrar imagens repetidas (conta, não apaga) | Encontrar repetidas | pHash Deduplicação, Encontrar repetidas |
| Escolha única de agrupamento da lista (gaveta de filtros; não esconde nada) | Agrupar: Nada · Autor · Destino · Repetidas | Agrupar (sozinho — é das camadas do editor), Cluster, Clusterizar |
| Reunir as cópias da mesma imagem (depois de "Encontrar repetidas") | Repetidas (em "Agrupar") | Duplicatas, Reposts, pHash |
| Selo de uma mídia que tem cópias na lista | Repetida (N) | Duplicada, Repost |
| A cópia com a data de publicação mais cedo entre as capturadas (não prova origem na internet) | Mais antiga | Original, Primeira postagem, Fonte |
| Quando não há ao menos duas datas comparáveis, ou elas empatam | Não dá para saber quem postou primeiro | Desconhecido, Indefinido |
| Mídias sem nenhuma cópia na lista | Sem cópia nesta lista | Únicas, Originais |
| Reunir as mídias publicadas pela mesma pessoa | Autor (em "Agrupar") | Agrupar por usuário, Perfis |
| Reunir as mídias pelo site para onde levam quando clicadas | Destino (em "Agrupar") | Outbound, Links externos, Saídas |
| Mídias que levam a outra página do mesmo site | Dentro deste site | Links internos, Interno |
| Mídias que levam a um encurtador (bit.ly, t.co...) | Link encurtado | Shortener, URL curta |
| Mídias que não levam a lugar nenhum | Sem destino | Sem link, Nenhum |
| Parâmetro que identifica a origem do clique (utm, fbclid...) | Rastreamento | Tracking, Afiliado, Anúncio (não é prova disso) |
| Mídias cujo autor a página não informou | Sem autor identificado | Anônimo, Desconhecido, Autor |
| Links que a página mostrava junto da mídia | Links desta mídia | Links relacionados, Outbound, Âncoras |
| A âncora que envolve a própria mídia | Esta mídia leva a | Link próprio, Self |
| Link do perfil de quem publicou | Perfil de quem publicou | Profile URL, Perfil do usuário |
| Texto do cartão em volta da mídia | Texto ao redor | Contexto, Surrounding text |
| Baixar tudo que está visível | Baixar todas (N) | Baixar ZIP, Baixar Todos os Selecionados |
| Baixar só as marcadas | Baixar selecionadas (N) | Baixar (n) |
| Baixar uma mídia | Baixar | Baixar Alta Resolução, Salvar |
| Tela única de edição (ajustar, cortar, pintar, remover fundo) | Editar imagem | Estúdio Canvas & Filtros, Art Studio, Otimizar & Recortar |
| Seção de filtros com intensidade (Brilho, Contraste, Saturação, Desfoque, Temperatura, Realce, Preto e branco) | Ajustar | Filtros, Ajustes de cor |
| Seção de proporção, escala e formato de arquivo | Cortar e converter | Recorte automático (sozinho), Otimizar & Recortar |
| Seção de pincel livre | Pintar | Desenho, Ferramentas de Desenho |
| Seção de camadas de conteúdo posicionáveis (texto, forma, imagem) | Camadas | Layers, Objetos, Elementos |
| Unir duas ou mais camadas de conteúdo para mover/redimensionar juntas | Agrupar | Combinar, Unir camadas |
| Devolver as camadas de um grupo ao controle independente | Desagrupar | Separar, Dividir grupo |
| Baixar a estrutura de ajustes e camadas para reabrir depois (não é a imagem final) | Salvar projeto | Exportar projeto, Salvar sessão |
| Reabrir um projeto salvo para continuar editando | Abrir projeto | Importar projeto, Carregar sessão |
| Seção que apaga o fundo sólido da imagem | Remover fundo | Magic Cutout, Tratativas Pro, Tratativas de Ativos Pro |
| Aplicar um ajuste na imagem inteira | Toda a imagem | Global |
| Aplicar um ajuste só numa área pintada com o pincel | Só esta área | Local, Máscara, Região |
| Intensidade de cada passada do pincel de máscara (passadas repetidas se acumulam) | Fluxo | Opacidade, Força do pincel |
| Dureza da borda da área pintada com o pincel de máscara | Pluma | Suavização, Feather |
| Gerador de favicon/ícones/logo branco (tela separada da edição) | Ícones e logo | Tratativas de Ativos Pro |
| Código HTML/CSS/base64 da mídia | Código da mídia | Dev Tools, Dev Inspector & Code Generator |
| Cores principais da imagem | Paleta de cores | Paleta Cromática Dominante |
| Hash SHA-256 do arquivo | Impressão digital do arquivo | Custódia SHA-256, Hash Criptográfico |
| Quadro de vídeo | Quadro | Frame, Keyframe |
| Picture-in-picture | Janela flutuante | PiP |
| Visualização em lista grande | Lista | Feed |
| Filtros de busca | Filtros | Filtros Avançados, Sliders |
| Configurações | Configurações | Configurações do Robô, Ajustes do Extrator |
| Resumo de página com IA | Resumir página | Síntese Documental, Resumo Pericial |
| Mídia (imagem, vídeo, GIF) | mídia | asset, ativo |
| Fechar | Fechar | Concluir, Concluído (quando só fecha) |
| Diagnóstico técnico | Detalhes técnicos | Diagnóstico & Logs, Content Script Bridge |

## Ícones (lucide-react)

Um ícone por conceito, sempre o mesmo em todas as telas.

| Conceito | Ícone |
|---|---|
| Baixar | `Download` |
| Descobrir origem | `ScanSearch` |
| Buscar em todos | `Globe` |
| Importar resultados | `ArrowDownToLine` |
| Buscar texto e filtrar lista | `Search` |
| Filtros (lista de mídias) / Ajustar (editor de imagem) | `SlidersHorizontal` |
| Configurações | `Settings` |
| Mais ações | `Ellipsis` |
| Detalhes da mídia | `Info` |
| Ver em tela cheia | `Maximize2` |
| Selecionar | `SquareCheck` |
| Copiar | `Copy` |
| Abrir em nova aba | `ExternalLink` |
| Recortar tela (captura da página) / Cortar e converter (editor de imagem) | `Crop` |
| Escolher na página | `MousePointerClick` |
| Rolar e coletar | `ChevronsDown` |
| Procurar de novo | `RefreshCw` |
| Encontrar repetidas | `CopyMinus` |
| Remover fundo | `Eraser` |
| Pintar / Só esta área (pincel de máscara) | `Brush` |
| Toda a imagem (ajuste sem máscara) | `Image` |
| Camadas | `Layers` |
| Agrupar | `Group` |
| Desagrupar | `Ungroup` |
| Salvar projeto | `Save` |
| Abrir projeto | `FolderOpen` |
| Editar imagem | `Pencil` |
| Ícones e logo | `Package` |
| Código da mídia | `Code` |
| Paleta de cores | `Palette` |
| Quadro de vídeo | `Camera` |
| Janela flutuante | `PictureInPicture2` |
| Resumir página | `FileText` |
| IA | `Sparkles` (só IA) |
| Fechar | `X` |
| Grade · Lista · Tabela | `LayoutGrid` · `Rows3` · `Table` |
