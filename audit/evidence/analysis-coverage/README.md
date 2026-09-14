# Cobertura de captura de mídia — Nexus Extractor Pro (análise, 2026-09-14)

Relato investigado: "a extensão não captura boa parte das imagens/conteúdo visível no Reddit e em outros sites".
Somente análise: nenhum arquivo de `src/`, `extension/`, `server.ts`, `scripts/` ou `tests/` foi alterado.

## Ambiente e população

- Extensão carregada de `extension/` (manifest 8.2.0) no Chromium do Playwright `chromium-1234`, perfil novo, **deslogado**, viewport 1440x900, locale pt-BR, UA Chrome 140. Headless, exceto onde marcado "headed".
- Máquina Windows 11 do operador, com Kaspersky (interceptou amazon.com.br com "Safe Money").
- **Uma execução por site** (n=1). Os números valem para esse momento e para o conteúdo servido a um visitante deslogado; feeds mudam a cada carga.
- Scripts (fora do repo): `%TEMP%/claude/.../scratchpad/coverage/` — `coverage.mjs` (medição estática e `DEEP=1`), `dockgrid.mjs`, `probe-thumbs.mjs`, `aggregate.mjs`.

## Método

1. **Verdade de campo** (mundo principal da página): elementos com retângulo **visível** (intersecção com o viewport e com ancestrais de `overflow` ≠ `visible`) de pelo menos 64x64, passando em `checkVisibility` (display, visibility, opacity). Tipos: `<img>`, `<video>`, `<canvas>`, `background-image: url()` computado em qualquer elemento, `::before/::after` com url (só quando a largura e a altura computadas do pseudo são ≥ 64 px), `<image>` em SVG, `<svg>` inline (só contado). Percorre shadow roots abertos recursivamente. Iframes: coletados via Playwright em cada frame visível, marcados como mesma origem ou cross-origin. Shadow roots fechados: censo via CDP `DOM.getDocument(pierce)`; nenhum foi encontrado nos sites medidos. O dock da extensão fica oculto (`visibility:hidden`) durante a coleta.
2. **Capturado**: listener no iframe do dock que guarda `NEXUS_SYNC_MEDIA` e `NEXUS_APPEND_MEDIA`. O "scan forçado" é `NEXUS_SCAN_REQUEST`.
3. **Casamento**, em ordem: `data-nexus-id` do elemento = `elementId` do item; URL exata; origem+pathname; pathname normalizado sem tokens de tamanho (Pinterest `/236x/`, `-700x540`, Amazon `._AC_`, thumbs da Wikimedia, `yt:ID`); URLs de `srcset`/`data-*`. Um `<video>` casado apenas porque o **poster** virou item `<img>` conta como **não capturado**.
4. **Estático**: carrega, espera 6 s, rola 8x450 px e volta ao topo. Abre o dock (t0), espera até 15 s, rola 3 telas (passivo), volta ao topo e mede nas posições 0, 900 e 1800 px. Em cada posição: lista passiva, depois scan forçado. Os não casados são checados de novo após 10 s.
5. **Deep scroll** (cenário do usuário): abre o dock logo após a carga e rola 20 telas (900 px cada) **sem** scan forçado. A cada tela mede o viewport contra a lista passiva; no fim faz um scan forçado.
6. **Grid do dock**: depois de abrir e rolar, rola o grid do dock e conta tiles, imagens carregadas e tiles "Não carregou". Compara com a simulação de `deduplicateMediaList` (ExtensionDockApp.tsx) mais o filtro `minSize` 80 (padrão em NexusExtractorDock.tsx:435).
7. **Probe de miniaturas**: para cada item capturado, testa `thumbSrc` e `src` como `<img>` na página, no iframe do dock (com e sem `no-referrer`) e com `fetch` no service worker.

## 1. Estático: mídia visível x capturada (3 telas iniciais, com scan forçado)

"Visível" = itens únicos nas 3 posições. "Capturado" = tamanho da lista da extensão na página inteira, não só no viewport.

| Site | Visível (por tipo) | Capturado (página) | Casado | Não capturado: categorias |
|---|---|---|---|---|
| reddit.com/r/pics | 10 (img 8, bg 1, video 1) | 97 | 9 (90%) | video em shadow DOM, só poster como img: 1 |
| reddit.com/r/brasil | 13 (bg 6, img 5, video 2) | 167 | 6 (46,2%) | in-shadow-dom (bg de `community-highlight-card`): 5; video em shadow, só poster: 2 |
| reddit.com/r/EarthPorn/top | 13 (img 12, bg 1) | 80 | 13 (100%) | — |
| old.reddit.com/r/pics | 0 | 0 | — | redireciona para `/login/?reason=lor2` (headless e headed) |
| x.com/NASA | 9 (img 8, svg-image 1) | 9 | 8 (88,9%) | `<image>` dentro de SVG: 1 |
| youtube.com (home), headless | 0 | 0 | — | feed vazio para visitante novo (docH 900) |
| youtube.com (home), headed | 12 (img 10, video 2) | 47 | 8 (66,7%) | miniatura de anúncio googlesyndication (filtro de rastreamento): 2; `<video>` blob da prévia inline (YouTube não varre `<video>`): 2 |
| youtube.com/watch | 19 (img 18, bg 1) | 78 | 19 (100%) | — |
| br.pinterest.com/ideas | 13 img | 18 | 13 (100%) | página não rola (scrollY 0, headless e headed): só 1 tela medida |
| unsplash.com | 35 (img 18, bg 17) | 93 | 35 (100%) | — |
| tumblr.com/explore/trending | 14 img | 72 | 14 (100%) | (4 casados ficam ocultos no grid pelo minSize 80) |
| imgur.com | 39 (img 15, bg 15, video 9) | 69 | 28 (71,8%) | iframe mesma origem, anúncio: 10; background multicamada: 1 |
| 9gag.com | 8 img | 55 | 2 (25%) | iframe mesma origem, anúncio: 4; iframe cross-origin, anúncio: 2 (1ª tentativa derrubou o navegador) |
| deviantart.com | 36 (img 29, bg 7) | 55 | 36 (100%) | — |
| instagram.com/nasa | 16 (img 10, canvas 6) | 31 | 12 (75%) | canvas (anel dos destaques, 92x92): 4 |
| tiktok.com/@nasa | 3 img | 4 | 3 (100%) | — |
| amazon.com.br | 0 | 0 | — | interceptado pelo Kaspersky Safe Money da máquina; em headed o navegador foi fechado |
| mercadolivre.com.br | 26 (img 25, video 1) | 210 | 24 (92,3%) | in-shadow-dom (`video-simple-banner`: img + video blob): 2 |
| g1.globo.com | 28 (img 23, bg 3, pseudo 2) | 31 | 7 (25%) | iframe cross-origin, anúncio: 17; iframe mesma origem, anúncio: 2; `::before/::after` com foto de manchete: 2 |
| pt.wikipedia.org/wiki/Brasil | 6 img | 97 | 6 (100%) | (1 oculto no grid pelo dedup origem+path) |
| artstation.com | 109 (img 56, bg 53) | 394 | 108 (99,1%) | unknown: 1 (img carregada, sem `data-nexus-id`) |

Ranking entre sites (itens não capturados, estático, soma dos sites acima):

| Causa | Itens | Sites | Observação |
|---|---|---|---|
| Iframe (content script só no top frame; manifest sem `all_frames`) | 35 (19 cross-origin, 16 mesma origem) | g1, imgur, 9gag | todos classificados como anúncio (googlesyndication, 2mdn, 00px) |
| Shadow DOM aberto (`scanPageDOM` usa só `document.querySelectorAll`) | 10 (7 img/bg + 3 video com poster) | reddit (2 subs), mercadolivre | é a principal causa em **conteúdo** (sem anúncio) |
| Canvas não capturado | 4 | instagram | canvas decorativo |
| Pseudo-elemento `::before/::after` | 2 | g1 | fotos de manchete |
| `<video>` no YouTube (só cards e player por URL) | 2 | youtube home | prévia inline |
| Filtro de rastreamento | 2 | youtube home | eram anúncios |
| `<image>` em SVG | 1 | x | ilustração |
| background com camada antes de `url(` | 1 | imgur | `bg.startsWith('url(')` falha |
| Desconhecida | 1 | artstation | — |

Sem ocorrência na amostra: lazy-not-loaded-at-scan, below-size-threshold, dedup-collision, picture/srcset-only, blob-url-video sem poster fora do YouTube, captured-after-delay. `matchedOnlyAfterForcedRescan` = 0 em todos os sites.

## 2. Deep scroll com o dock aberto (20 telas, só observer, sem re-scan)

| Site | Mídia visível única | Capturada passivamente | % | Capturados na abertura → fim | Motivos |
|---|---|---|---|---|---|
| reddit r/pics | 54 | 53 | 98,1 | 20 → 198 | video em shadow, só poster: 1 |
| reddit r/brasil | 47 | 39 | 83,0 | 102 → 229 | video em shadow, só poster: 8 |
| reddit r/EarthPorn/top | 55 | 52 | 94,5 | 73 → 141 | video em shadow, só poster: 3 |
| imgur | 152 | 144 | 94,7 | 26 → 242 | iframes (anúncio): 8 |
| 9gag | 50 | 17 | 34,0 | 31 → 97 | iframes (anúncio): 29; background `data:` svg (banner de cadastro): 4 |
| unsplash | 239 | 239 | 100 | 52 → 242 | — |
| tumblr trending | 26 | 26 | 100 | 72 → 112 | — (rolou só até 6300 px) |
| x.com/NASA | 8 | 7 | 87,5 | 9 → 9 | svg `<image>`: 1 (sem feed além de 3462 px deslogado) |
| instagram /nasa | 16 | 12 | 75 | 31 → 31 | canvas: 4 (página não rola deslogado) |

Nenhum item visível ficou de fora por "observer atrasado" nem por "virtualizado antes do scan". `mediaCache` (content.js:29) nunca é limpo, então itens removidos do DOM continuam na lista.

## 3. O que o usuário VÊ no grid do dock (achado principal)

Contagem após abrir o dock, rolar 6x450 px e percorrer o grid do dock inteiro.

| Site | Capturado | Após dedup | Oculto por minSize 80 | Tiles no grid | Miniatura carregou | Tile "Não carregou" |
|---|---|---|---|---|---|---|
| reddit r/pics | 105 | 105 | 7 | 98 | 31 | **63** (i.redd.it, "bloqueada: HTTP 403") |
| reddit r/brasil | 166 | 166 | **89** | 77 | 41 | **26** (i.redd.it, 403) |
| reddit r/EarthPorn/top | 76 | 76 | 9 | 67 | 42 | **25** (i.redd.it, 403) |
| x.com/NASA | 9 | 9 | 0 | 9 | 6 | 3 (pbs.twimg.com, "HTTP 404") |
| imgur | 57 | 57 | 0 | 57 | 30 | 14 (tiles de vídeo `_lq.mp4` usados como `<img>`) |
| unsplash | 92 | 92 | 43 | 49 | 49 | 0 |
| tumblr | 72 | 72 | 32 | 40 | 40 | 0 |
| artstation | 318 | 318 | 110 | 208 | 208 | 0 |
| 9gag / instagram / mercadolivre / youtube watch | 36 / 31 / 201 / 65 | igual | 2 / 0 / 5 / 8 | 34 / 31 / 196 / 57 | todas as `<img>` | 0 |

Os tiles do grid batem exatamente com a simulação (dedup + minSize) em todos os sites. O dedup não removeu nenhum item nesta rodada.

### Causa do "Não carregou" no Reddit e no X (confirmada por probe)

Cadeia no código (content.js `resolveImageSources`, linhas 363-411, e scan de `<img>`, 530-572):

1. Se o `<img>` ainda não carregou (`naturalWidth === 0`, lazy) quando o scan roda, `thumbSrc` fica vazio (só é preenchido quando `el.complete && naturalWidth > 0`).
2. `src` recebe o "upgrade": `preview.redd.it` → `i.redd.it` sem query; `pbs.twimg.com/media` → `name=orig`.
3. O item entra no `mediaCache` com a chave `src`. Scans seguintes param em `mediaCache.has(src)` (linha 532), então **a miniatura nunca é preenchida depois** que a imagem carrega.
4. O grid usa `thumbSrc || src`. A URL "melhorada" falha, e `handleThumbError` tenta o `fetch` via service worker (background.js:312), que também falha.

Probe (`dockgrid/probe-thumbs.json`, fetch no service worker, sem credenciais):
- `i.redd.it/<titulo>-v0-<id>.jpeg` gerado a partir de `preview.redd.it`: **403 `text/html`** em todas as 6 URLs desse formato testadas (r/pics 3, r/EarthPorn 3). Screenshot: `dockgrid/reddit-pics-dock.jpg` (tiles "NAO CARREGOU bloqueada: HTTP 403"; rodapé "98 mídias encontradas", cabeçalho "Nexus 105").
- `pbs.twimg.com/media/<id>?format=webp&name=orig`: **404** em 6 de 6.
- Itens com `thumbSrc` preenchido exibem a miniatura, mas o `src` (usado para download e dossiê) continua apontando para a URL 403/404. Download não foi medido.

Imgur: itens `video` com `thumbSrc` = `src` = `.mp4` são renderizados como `<img>` e dão erro. O fetch no service worker retorna 200 `video/mp4`, mas não é imagem.

### Filtro minSize 80

Oculta itens com `width` ou `height` < 80 (dimensões naturais). Amostras: avatares e ícones de comunidade do Reddit (32-64 px), ícones de canal do ArtStation (36-72 px), avatares 75x75 do Tumblr, módulo "download-all" do Unsplash (68x90). É um filtro de UI ajustável; ele explica a diferença entre o badge (tamanho do `mediaCache`) e o que aparece no grid.

## 4. Tempo e scroll

- **t0 / 15 s ocioso / após 3 telas** (lista passiva): reddit-pics 97/97/97, r/brasil 167/167/167, imgur 37/37/69, 9gag 40/43/49, mercadolivre 200/200/202, wikipedia 95/95/96, youtube home headed 0/13/46. Os demais ficaram iguais (o conteúdo das 3 primeiras telas já estava no DOM pelo pré-scroll).
- A captura **cresce com o scroll** via `MutationObserver` (childList, debounce de 400 ms, iniciado só quando o dock abre). No deep scroll: Reddit r/pics 3 mensagens APPEND com 178 itens; imgur 90 mensagens / 216 itens; unsplash 6 / 190.
- Sem o dock aberto não há observer (`ensureInitialized` roda só ao abrir, a menos que `nexus_auto_load` esteja ligado).
- Badge atrasado: em r/brasil (deep) o badge ficou em 170 enquanto a lista do dock chegava a 182 (steps 6-16). Só atualizou em 217 no step 17. A causa não foi investigada.

## 5. Bloqueios

| Site | Headless | Headed |
|---|---|---|
| old.reddit.com | redireciona para login (`reason=lor2`) | idem |
| amazon.com.br | página "Safe Money" (Kaspersky local) | navegador fechado durante o teste |
| youtube.com home | sem bloqueio, mas feed vazio | feed carregou (12 mídias visíveis) |
| br.pinterest.com/ideas | carrega, não rola | idem |
| reddit.com | passou pelo `js_challenge` (URL com `solution=`) | não precisou |
| x, instagram, tiktok (deslogado) | carregam com conteúdo reduzido; instagram e x rolam pouco | não testado |
| 9gag | 1ª tentativa: navegador fechou (3 navegadores em paralelo); 2ª: OK | não testado |

## Limitações

- n=1 por site, deslogado, 1440x900. O Reddit logado (feed home, layout diferente) não foi medido.
- Pseudo-elementos sem largura/altura computável foram ignorados (contador `pseudoUnknownSize`, 0 nos sites medidos).
- Um casamento por URL indica que a URL está na lista, não que o grid exiba a miniatura. A seção 3 mede isso separadamente.
- O deep scroll no Pinterest, no Instagram e no X foi limitado porque as páginas deslogadas não rolam ou não carregam mais conteúdo.

## Arquivos

- `<site>[-headed].json`: medição estática completa (itens por posição, categoria, caminho do elemento, item casado, timing, censo de shadow roots, iframes).
- `<site>-pos{0,1,2}.jpg`, `-0-load.jpg`, `-final-dock.jpg`: screenshots.
- `summary.json`: agregação (tabela, ranking, amostras por categoria, resumo do deep scroll).
- `deep/<site>-deep.json` e `deep/*.jpg`: deep scroll.
- `dockgrid/<site>.json`, `dockgrid/<site>-dock.jpg`, `dockgrid/probe-thumbs.json`: grid do dock e probe de miniaturas.
