# 01 — Pesquisa validada (Fase 1) — Nexus Extractor Pro

- **Data:** 2026-09-14 (todas as fontes acessadas nesta data)
- **Método:** skill `research-validated` — cada claim tem trecho verbatim de fonte T0 (observação direta), T1 (doc oficial/spec/README oficial) ou T2. Blogs, issues e fóruns (T3/T4) aparecem só como pista e estão marcados assim.
- **Escopo:** somente pesquisa. Nenhum código do projeto foi lido ou alterado para produzir este documento.
- **Ambiente dos testes T0:** `curl` a partir de Windows 11 (Git Bash), UA de Chrome desktop, sem cookies e sem login. Os resultados valem para esse IP, nesta data e sem sessão; o CDN pode se comportar diferente com cookies ou outro `Referer`.

Legenda: ✅ confirmado · ⚠️ parcial ou com ressalva · ❌ falso ou não reproduzido · ❔ não verificado

---

## 1. Cobertura de captura em content scripts MV3

**Veredito:** Confirmado. A cobertura padrão de um content script estático é só o frame do topo e o DOM "leve" (light DOM). Iframes, shadow roots, frames `about:`/`blob:`/`data:` e mídia via MSE exigem mecanismo explícito.
**Confiança:** alta para as APIs de Chrome e MDN (T1). Média para as práticas de extensões OSS (README T1, código não inspecionado).

| # | Claim | Veredito | Evidência (verbatim) | Fonte (tier, acesso) |
|---|---|---|---|---|
| 1.1 | `all_frames` é `false` por padrão, e aí só o frame do topo recebe o script | ✅ | "Optional. Defaults to false, meaning that only the top frame is matched. If set to true, it will inject into all frames, even if the frame is not the topmost frame in the tab. Each frame is checked independently for URL requirements" | [Manifest – content scripts](https://developer.chrome.com/docs/extensions/reference/manifest/content-scripts) — T1, 2026-09-14 |
| 1.2 | `match_about_blank` cobre só `about:blank` com pai que casa; `match_origin_as_fallback` cobre `about:`, `data:`, `blob:`, `filesystem:` e tem prioridade | ✅ | "To inject into these frames, extensions can specify the `"match_origin_as_fallback"` property … Chrome requires any content scripts specified with `"match_origin_as_fallback"` set to `true` to also specify a path of `*`. When both `"match_origin_as_fallback"` and `"match_about_blank"` are specified, `"match_origin_as_fallback"` takes priority." | [Content scripts](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts) — T1, 2026-09-14 |
| 1.3 | Injeção programática também aceita todos os frames (`allFrames`) | ✅ | "the `allFrames` parameter can be used to specify if the content script should be injected into all frames matching the specified URL requirements or only into the topmost frame in a tab" | idem 1.2 — T1 |
| 1.4 | `element.shadowRoot` retorna `null` para shadow root `closed` | ✅ | "A ShadowRoot object instance, or null if the associated shadow root was attached with its mode set to closed." | [MDN Element.shadowRoot](https://developer.mozilla.org/en-US/docs/Web/API/Element/shadowRoot) — T1, 2026-09-14 |
| 1.5 | Content scripts têm acesso direto a `chrome.dom`, e `openOrClosedShadowRoot` alcança roots abertos **e fechados** (Chrome 88+) | ✅ | "Content scripts can access the following extension APIs directly: `dom` …" / "Gets the open shadow root or the closed shadow root hosted by the specified element. If the element doesn't attach the shadow root, it will return null." / "Chrome 88+" | [Content scripts](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts); [chrome.dom](https://developer.chrome.com/docs/extensions/reference/api/dom) — T1, 2026-09-14 |
| 1.6 | `img.currentSrc` é a URL escolhida pelo navegador dentro de `srcset`/`<picture>`, mesmo que o carregamento falhe | ✅ | "If the image uses the srcset attribute, currentSrc lets you determine which image from the set of provided images was selected by the browser. The property's value is unrelated to whether the image has successfully loaded or not." | [MDN currentSrc](https://developer.mozilla.org/en-US/docs/Web/API/HTMLImageElement/currentSrc) — T1, 2026-09-14 |
| 1.7 | `loading="lazy"` adia o fetch até a imagem se aproximar do viewport | ✅ | "postponing loading the image until it's expected to be needed, rather than immediately during the initial page load" | [MDN HTMLImageElement.loading](https://developer.mozilla.org/en-US/docs/Web/API/HTMLImageElement/loading) — T1, 2026-09-14 |
| 1.8 | Lazy loading por `data-src`/`data-original` é convenção de bibliotecas, não padrão | ⚠️ | Nenhuma spec encontrada. Extensões OSS declaram tratar isso: PicPicker "`data-src`, `data-original`, and 16+ data-* patterns"; Batch-File-Downloader "18 lazy-load attributes" | [flesler/picpicker README](https://github.com/flesler/picpicker); [piggyy/Batch-File-Downloader](https://github.com/piggyy/Batch-File-Downloader) — README (autodeclaração, código não verificado), 2026-09-14 |
| 1.9 | Resource Timing registra imagens carregadas via `<img>` e via CSS `url()`, com `initiatorType` diferente | ✅ | "When loading images using background: url() in a CSS file, the initiatorType will be css and not img." | [MDN initiatorType](https://developer.mozilla.org/en-US/docs/Web/API/PerformanceResourceTiming/initiatorType) — T1, 2026-09-14 |
| 1.10 | Resource Timing não informa tamanho de recurso cross-origin sem `Timing-Allow-Origin` | ✅ | "0 if the resource is a cross-origin request and no Timing-Allow-Origin HTTP response header is used." | [MDN transferSize](https://developer.mozilla.org/en-US/docs/Web/API/PerformanceResourceTiming/transferSize) — T1, 2026-09-14 |
| 1.11 | `chrome.webRequest` observacional (não bloqueante) segue disponível no MV3; só o bloqueante é restrito | ✅ | "Use the chrome.webRequest API to observe and analyze traffic …" / sobre `webRequestBlocking`: "Required to register blocking event handlers. As of Manifest V3, this is only available to policy installed extensions." | [chrome.webRequest](https://developer.chrome.com/docs/extensions/reference/api/webRequest) — T1, 2026-09-14 |
| 1.12 | `<video>` com MSE usa um object URL (`blob:`) que aponta para um `MediaSource`, não para um arquivo baixável | ✅ | "object: A Blob (such as a File) or MediaSource object to create an object URL for." / "Using MSE, media streams can be created via JavaScript, and played using `<audio>` and `<video>` elements." | [MDN URL.createObjectURL](https://developer.mozilla.org/en-US/docs/Web/API/URL/createObjectURL_static); [MDN Media Source API](https://developer.mozilla.org/en-US/docs/Web/API/Media_Source_Extensions_API) — T1, 2026-09-14 |
| 1.13 | Extensões OSS de extração declaram varrer shadow DOM e iframes | ⚠️ | image-harvest: "Same-origin iframe content extraction", "Shadow DOM traversal", arquivo `content/shadow-iframe.ts`; pic-grabber: "Images in iframes", "Images in shadow DOM" | [zbw-zbw/image-harvest](https://github.com/zbw-zbw/image-harvest); [venopyX/pic-grabber](https://github.com/venopyx/pic-grabber) — README, 2026-09-14. **DeepWiki não tinha nenhum dos repositórios indexado**, então o código não foi inspecionado |

**Correções:**
- "`match_about_blank`/`match_origin_as_fallback` resolvem iframes" está impreciso. Os dois cobrem só frames **sem URL própria que case** (about:/data:/blob:). Iframes http(s) cross-origin comuns precisam de `all_frames: true` **e** de host permission que case a URL do próprio iframe (1.1: "Each frame is checked independently").
- `currentSrc` não garante que a imagem carregou (1.6). Para dimensão real, use `naturalWidth` depois de `complete`.

**Lacunas:**
- Não verifiquei, em T1, se Resource Timing de iframes cross-origin aparece no `performance` do topo. [Inferência] Cada documento tem sua própria timeline, então o content script precisa rodar em cada frame. Para verificar: página de teste com iframe cross-origin e `performance.getEntriesByType('resource')` nos dois contextos.
- Código de pic-grabber, PicPicker e image-harvest não inspecionado (DeepWiki: "Repository not found"). Para verificar: clonar em diretório temporário e ler `content.ts`/`shadow-iframe.ts`.

**[Recomendação]** Para a Nexus:
1. Manifest com `all_frames: true` + `match_origin_as_fallback: true` (com `matches` de path `*`).
2. Walker que, em cada elemento, tente `chrome.dom.openOrClosedShadowRoot(el)` e desça recursivamente, mais um `MutationObserver` por root.
3. Preferir `currentSrc`, mas guardar também `src` e o maior candidato do `srcset`.
4. `PerformanceObserver({type:'resource', buffered:true})` como fonte complementar para CSS/JS-loaded, filtrando por `initiatorType`.
5. `webRequest.onCompleted` (não bloqueante) no service worker como rede de segurança por `tabId`/`frameId`.
6. `<video src="blob:">` deve ser rotulado "stream MSE — não baixável direto" e remeter à captura do manifesto HLS/DASH via rede.

---

## 2. URLs de mídia do Reddit e do X/Twitter

**Veredito:** Parcialmente correto. No Reddit, o 403 vem de **alterar parâmetros assinados** de `preview.redd.it`. Reescrever para `i.redd.it/<id>.<ext>` **deu 200** em todos os 5 casos testados, inclusive imagens de galeria. No X, `name=orig` só dá 404 quando `format` difere do formato original.
**Confiança:** média. É T0 com amostra pequena (5 imagens do Reddit, 3 do X). Não há doc oficial do Reddit sobre `s=`, e `orig` não está documentado pelo X.

| # | Claim | Veredito | Evidência (verbatim) | Fonte (tier, acesso) |
|---|---|---|---|---|
| 2.1 | `preview.redd.it` com a query original (incluindo `s=`) responde 200 | ✅ | `200\|image/jpeg https://preview.redd.it/gqmq9s9awhph1.jpeg?width=640&crop=smart&auto=webp&s=e814cac2…` | T0 `curl`, URL tirada de `https://www.reddit.com/r/pics/.rss`, 2026-09-14 |
| 2.2 | Trocar o valor de `s`, removê-lo, remover toda a query ou mudar `width` mantendo `s` dá 403 | ✅ | `403\|text/html … ?width=640…&s=0000…` · `403 … ?width=640&crop=smart&auto=webp` (sem s) · `403 … /gqmq9s9awhph1.jpeg` (sem query) · `403 … ?width=1080…&s=e814cac2…` · corpo: "Error 403 Forbidden … Error 54113" | T0 `curl`, 2026-09-14 |
| 2.3 | [Inferência] `s=` é uma assinatura sobre o conjunto de parâmetros; qualquer mudança invalida | ⚠️ | Deduzido de 2.2 (mudar só `width` já dá 403). **Não há doc oficial do Reddit** sobre o algoritmo | T0 indireto |
| 2.4 | "Reescrever preview→i.redd.it dá 403" | ❌ não reproduzido | `200\|image/jpeg https://i.redd.it/gqmq9s9awhph1.jpeg`; `200 … i.redd.it/njq22qc7piph1.jpeg`; imagens de **galeria** (sem link i.redd.it no feed): `200 … i.redd.it/ymgc24vysjph1.jpg`, `200 … i.redd.it/veyn3c4m3jph1.jpg`, `200 … i.redd.it/kt8gk3aqxiph1.jpg` | T0 `curl`, 2026-09-14 |
| 2.5 | `i.redd.it` responde conforme o `Accept`: navegação HTML leva a redirect para o visualizador, e `Accept: image/*` entrega a imagem | ✅ | `Accept: text/html` → `307 → https://www.reddit.com/media?url=https%3A%2F%2Fi.redd.it%2Fgqmq9s9awhph1.jpeg`; `Accept: image/*` → `200\|image/jpeg` | T0 `curl`, 2026-09-14 |
| 2.6 | `i.redd.it` com ID inexistente responde 404 (PNG placeholder), não 403 | ✅ | `404\|image/png https://i.redd.it/zzzzzzzzzzzzz.jpeg` | T0 `curl`, 2026-09-14 |
| 2.7 | X documenta os tamanhos `thumb`, `small`, `medium`, `large` e o formato moderno `?format=&name=` | ✅ | "All Posts with native media … will include a set of 'thumb', 'small', 'medium', and 'large' sizes" / "Modern format … *\<base_url>?format=\<format>&name=\<name>*" / "The legacy format is deprecated" | [X Data dictionary (Enterprise)](https://docs.x.com/x-api/enterprise-gnip-2.0/fundamentals/data-dictionary) — T1, 2026-09-14 |
| 2.8 | `name=orig` e `name=4096x4096` **não** estão na doc oficial do X, mas funcionam | ⚠️ | Busca por `orig` no markdown da doc: nenhuma ocorrência como valor de `name`. T0: `200 … HJasaWRWgAQqT1M?format=jpg&name=orig` (2.158.729 bytes) · `200 … name=4096x4096` (2.023.202 bytes) · `200 … name=large` (342.945 bytes) | T1 (ausência) + T0 `curl`, 2026-09-14 |
| 2.9 | `orig` pode ser idêntico a `large` (sem ganho) | ✅ | GpOC7WQagAA3LSc: `large` 316283 = `orig` 316283 = `4096x4096` 316283; Go6lFkVWsAAQwOo: 252668 nos três | T0 `curl`, 2026-09-14 |
| 2.10 | `name=orig` com `format` diferente do original dá **404**; tamanhos redimensionados aceitam outro formato | ✅ | Nas 3 imagens: `404 … ?format=png&name=orig`, `404 … ?format=webp&name=orig`, mas `200\|image/png … ?format=png&name=large` | T0 `curl`, 2026-09-14 |
| 2.11 | ID inexistente dá 404; o formato legado `.jpg:orig` ainda responde | ✅ | `404 … AAAAAAAAAAAAAAA?format=jpg&name=orig`; `200 … HJasaWRWgAQqT1M.jpg:orig` | T0 `curl`, 2026-09-14 |

Pista (T3/T4, não usada como evidência): gist Colerar "orig … only available when `format` is origin format", confirmado por 2.10 (T0).

**Correções:**
- A hipótese "preview→i.redd.it gera 403" não se sustentou na amostra. O 403 aparece quando se **edita uma URL `preview.redd.it` assinada** (upgrade de `width`, remoção de `s` ou de toda a query). Um upgrade que só aumenta `width` quebra.
- `name=orig` não é "garantidamente maior" (2.9) e dá 404 por formato errado (2.10). Não é indicador de imagem inexistente.

**Lacunas:**
- Amostra de 5 imagens públicas de r/pics. Não testei NSFW, quarentena, posts removidos, `external-preview.redd.it`, imagens inline em self-post nem subreddits privados. Para verificar: repetir com URLs desses tipos.
- Não testei `i.redd.it` com `Referer` de terceiros nem com cookies.
- Para descobrir o formato original no X sem a API, só por tentativa (`jpg` e depois `png`) ou pelo `media_url_https` da API.

**[Recomendação]** Upgrade de URL em cascata e verificado:
1. **Reddit:** nunca editar a query de `preview.redd.it`. Derivar `https://i.redd.it/<id>.<ext>` do path, pedir com `Accept: image/*` (senão vem 307 para HTML) e, se não for 200 + `image/*`, **manter a URL original assinada**.
2. **X:** tentar `format=<ext original>&name=orig`; se 404, tentar `name=4096x4096`, depois `large`; em 404, voltar à URL capturada. Tratar `format` do upgrade = formato da URL original.
3. Validar `content-type` e bytes antes de substituir o item e invalidar a entrada de cache antiga (ver C1).

---

## 3. Busca reversa de imagem programática

**Veredito:** Confirmado. Só o Google Cloud Vision define semanticamente "full" vs "partial". O `exact_matches` do SerpApi é um tipo de raspagem do Google Lens, sem definição formal. A Bing Search API foi aposentada.
**Confiança:** alta para Vision, TinEye (bundles) e Bing (T1). Média para SerpApi (sem definição de `exact_matches`).

| # | Claim | Veredito | Evidência (verbatim) | Fonte (tier, acesso) |
|---|---|---|---|---|
| 3.1 | `fullMatchingImages` = cópias completas, **inclusive redimensionadas** | ✅ | "Fully matching images from the Internet. Can include resized copies of the query image." | [AnnotateImageResponse › WebDetection](https://cloud.google.com/vision/docs/reference/rest/v1/AnnotateImageResponse) — T1, 2026-09-14 |
| 3.2 | `partialMatchingImages` = compartilham key-points (ex.: recortes), não são a mesma imagem | ✅ | "Partial matching images from the Internet. Those images are similar enough to share some key-point features. For example an original image will likely have partial matching for its crops." | idem — T1 |
| 3.3 | `pagesWithMatchingImages` = **páginas** que contêm as imagens; cada `WebPage` traz seus próprios `fullMatchingImages`/`partialMatchingImages` | ✅ | "Web pages containing the matching images from the Internet." / (WebPage) "Fully matching images on the page. Can include resized copies of the query image." | idem — T1 |
| 3.4 | `visuallySimilarImages` são só visualmente parecidas (não são match) | ✅ | "The visually similar image results." | idem — T1 |
| 3.5 | Preço Web Detection: 1.000 unidades/mês grátis; US$ 3,50 por 1.000 entre 1.001 e 5M; acima disso, sob consulta | ✅ | "the first 1000 units used each month are free" / "Web Detection \| Free \| $3.50 \| Contact Google for more information" | [Cloud Vision pricing](https://cloud.google.com/vision/pricing) — T1, 2026-09-14 |
| 3.6 | SerpApi Google Lens tem `type` com `exact_matches` e `visual_matches` | ✅ | "type … Required … Available options: all - All, about_this_image - About This Image, products - Products, exact_matches - Exact Matches, visual_matches - Visual Matches." | [SerpApi Google Lens API](https://serpapi.com/google-lens-api) — T1, 2026-09-14 |
| 3.7 | SerpApi **não define** o critério de `exact_matches` (é o rótulo do Google Lens raspado) | ⚠️ | Página lida inteira: nenhuma definição do critério. O exemplo de `visual_matches` traz o campo booleano `"exact_matches": true` | idem — T1 (ausência) |
| 3.8 | SerpApi: Free US$ 0 com 250 buscas/mês; Starter US$ 25 com 1.000; Developer US$ 75 com 5.000; Production US$ 150 com 15.000; Big Data US$ 275 com 30.000 | ✅ | "Free $ 0 / month … 250 searches per month" / "Starter $25 / month … 1,000" / "Developer $75 … 5,000" / "Production $150 … 15,000" / "Big Data $275 … 30,000" | [serpapi.com](https://serpapi.com) + [serpapi.com/pricing](https://serpapi.com/pricing) — T1, 2026-09-14 |
| 3.9 | TinEye API: bundles pré-pagos de 5.000 / 10.000 / 50.000 / 1.000.000 buscas, válidos por 2 anos | ✅ | "TinEye API search bundles come in four sizes: 5,000 searches, 10,000 searches, 50,000 searches, 1,000,000 searches. Search bundles are valid for two years from the date of purchase." | [TinEye – Purchasing search bundles](https://help.tineye.com/article/169-purchasing-search-bundles) — T1, 2026-09-14 |
| 3.10 | TinEye: 5.000 buscas por US$ 200 | ⚠️ | "if you purchase a 5,000 search bundle for $200" (help center). Os demais preços (10k US$ 300; 50k US$ 1.000; 1M US$ 10.000) só constam em post de **2015** | [TinEye – Signing up](https://help.tineye.com/article/275-signing-up) (T1); [blog 2015](https://blog.tineye.com/new-image-search-pricing) (T1 datado) — 2026-09-14 |
| 3.11 | Bing Search APIs (incluindo Visual Search) aposentadas em 11/08/2025 | ✅ | "Bing Search APIs will be retired on August 11, 2025. Any existing instances of Bing Search APIs will be decommissioned completely, and the product will no longer be available to be used or new customer signup." | [Microsoft Lifecycle](https://learn.microsoft.com/en-us/lifecycle/announcements/bing-search-api-retirement) — T1, 2026-09-14 |

**Correções:**
- "Exact match" no Vision **não é igualdade de bytes**: `fullMatchingImages` inclui cópias redimensionadas (3.1).
- Uma entrada de `pagesWithMatchingImages` indica que a *página contém* uma imagem correspondente, não que a página é a imagem (3.3).
- Bing Visual Search não é opção (3.11).

**Lacunas:**
- Termos de uso do SerpApi sobre raspagem do Google Lens não lidos; o "U.S. Legal Shield" aparece na tabela, mas seu escopo não foi verificado.
- Preços atuais de 10k/50k/1M do TinEye não confirmados em página de 2026 (`services.tineye.com/TinEyeAPI` não retornou conteúdo no extract).
- Não testei chamadas reais (sem chaves).

**[Recomendação]** Rótulos honestos no dossiê:
- `fullMatchingImages` → "Cópia da mesma imagem (pode estar redimensionada)".
- `partialMatchingImages` → "Recorte ou versão editada (correspondência parcial)".
- `pagesWithMatchingImages` → "Página que contém a imagem" (mostrar se veio por full ou partial).
- `visuallySimilarImages` → "Visualmente parecida — não é a mesma imagem".
- SerpApi `exact_matches` → "Correspondência exata segundo o Google Lens (critério não publicado)".
- Nunca rotular "exact_image" sem hash próprio (pHash/SHA) comparado com o arquivo baixado.

---

## 4. Proveniência temporal

**Veredito:** Confirmado. O CDX retorna capturas da **URL exata** consultada, e a data mais antiga é só a primeira vez que o Internet Archive rastreou aquela URL. `Last-Modified` e `article:published_time` são declarações do servidor ou do autor, não prova de publicação.
**Confiança:** alta para a semântica (T1 + T0 parcial). A consulta CDX da URL de página falhou porque o Internet Archive estava instável.

| # | Claim | Veredito | Evidência (verbatim) | Fonte (tier, acesso) |
|---|---|---|---|---|
| 4.1 | CDX consulta por padrão a **URL exata**, então imagem e página são consultas distintas | ✅ | "The default behavior is to return matches for an exact url." / "matchType=exact (default if omitted)" | [wayback-cdx-server README](https://github.com/internetarchive/wayback/blob/master/wayback-cdx-server/README.md) — T1, 2026-09-14 |
| 4.2 | Cada linha é uma captura; campos `timestamp`, `original`, `mimetype`, `statuscode`, `digest`, `length` | ✅ | "return a portion of the index, one per row, for each 'capture' of the url" / `["urlkey","timestamp","original","mimetype","statuscode","digest","length"]` | idem — T1 |
| 4.3 | `from`/`to` são inclusivos em `yyyyMMddhhmmss`; `limit=N` traz os N primeiros e `limit=-N` os últimos | ✅ | "Results may be filtered by timestamp using from= and to= params. The ranges are inclusive" / "Set limit= N to return the first N results." / "Set limit= -N to return the last N results." | idem — T1 |
| 4.4 | Resultados vêm ordenados por data, então a primeira linha com `limit=1` é a captura mais antiga | ⚠️ | "contains various fields representing the capture, usually sorted by url and date." ("usually", não garantido). T0: `…/a9/Example.jpg` → primeira linha `"20051212093449" … "image/jpeg","200"`, seguinte `20051213021516` (crescente) | idem T1 + T0 `curl` CDX, 2026-09-14 |
| 4.5 | É possível consultar a URL de uma **imagem** diretamente | ✅ | T0: `url=upload.wikimedia.org/wikipedia/commons/a/a9/Example.jpg&output=json&limit=3` → `"image/jpeg","200"` | T0 `curl`, 2026-09-14 |
| 4.6 | Consulta CDX da URL da página (T0) | ❔ | 3 tentativas: `504 Gateway Time-out` e "Internet Archive services are temporarily offline." | T0 `curl`, 2026-09-14 |
| 4.7 | `Last-Modified` é o que o servidor **acredita** ser a última modificação da representação, com determinação dependente de implementação | ✅ | "provides a timestamp indicating the date and time at which the origin server believes the selected representation was last modified" / "How that value is determined for any given resource is an implementation detail beyond the scope of this specification." | [RFC 9110 §8.8.2](https://www.rfc-editor.org/rfc/rfc9110.html#section-8.8.2) — T1, 2026-09-14 |
| 4.8 | `Last-Modified` é modificação, não publicação, e pode ser substituído pela data da resposta | ✅ | "If the last modification time is derived from implementation-specific metadata that evaluates to some time in the future … the origin server MUST replace that value with the message origination date." | idem — T1 |
| 4.9 | `article:published_time` é metadado declarado pelo autor da página | ✅ | "article:published_time - datetime - When the article was first published." / "article:modified_time - datetime - When the article was last changed." | [The Open Graph protocol](https://ogp.me/) — T1, 2026-09-14 |
| 4.10 | O Google não confia em um único sinal de data | ✅ | "Google doesn't depend on a single date factor because all factors can be prone to issues. That's why our systems look at several factors to determine our best estimate of when a page was published or significantly updated." | [Google Search Central – byline dates](https://developers.google.com/search/docs/appearance/publication-dates) — T1, 2026-09-14 |
| 4.11 | `og:updated_time` | ❔ | Não consta na página ogp.me lida (só `article:modified_time`). [Inferência] É extensão não padronizada (usada pelo Facebook) | ogp.me — T1 (ausência) |

**[Inferência] O que a primeira captura prova e o que não prova:**
- **Prova:** que em `timestamp` a URL exata respondeu (`statuscode`) com aquele `digest` ao crawler do Internet Archive.
- **Não prova:** a data de criação ou publicação. Também não prova que a imagem é a mesma de hoje (compare `digest`/hash), que o asset apareceu na página naquela data (a captura da página não contém a imagem, e a imagem pode ter sido capturada antes, depois ou nunca), nem que não existia antes (ausência de captura não é ausência de existência).

**Correções:** a data da captura da página no Wayback não é a primeira ocorrência do asset, e `Last-Modified` não é data de publicação (4.7–4.8).

**Lacunas:** a documentação do README é "BETA" e de 2013; limites de taxa atuais do CDX público não verificados. Consulta da URL de página (4.6) pendente: repetir quando o IA estiver estável.

**[Recomendação]** O dossiê deve ter campos separados e rotulados:
- "Primeira captura desta imagem no Internet Archive" (CDX da URL do asset, com `digest` exibido).
- "Primeira captura da página" (CDX da URL da página, rótulo explícito: "não indica quando a imagem entrou na página").
- "Data declarada pela página (`article:published_time`/JSON-LD `datePublished`)".
- "Última modificação informada pelo servidor (`Last-Modified`)".
- Nenhum desses campos deve se chamar "data de publicação" sem qualificação.

---

## 5. Chrome Built-in AI (status em set/2026)

**Veredito:** Confirmado. Translator, Language Detector e Summarizer estão estáveis desde o Chrome 138 (web e extensões). A Prompt API está estável para **extensões desde o 138** e para web desde o 148. Os requisitos de hardware são altos.
**Confiança:** alta (T1 atualizado). Não verifiquei a versão estável atual do Chrome nem rodei `availability()` (T0).

| # | Claim | Veredito | Evidência (verbatim) | Fonte (tier, acesso) |
|---|---|---|---|---|
| 5.1 | Status por API | ✅ | Tabela: "Translator API … Chrome 138 \| Chrome 138" · "Language Detector API … Chrome 138 \| Chrome 138" · "Summarizer API … Chrome 138 \| Chrome 138" · "Writer API … Developer trial" · "Rewriter API … Developer trial" · "Prompt API \| GitHub \| Chrome 148 \| Chrome 138" (colunas Web \| Extensions) | [Built-in AI APIs](https://developer.chrome.com/docs/ai/built-in-apis) — T1, 2026-09-14 |
| 5.2 | Prompt API em extensões desde o 138 estável | ✅ | "The Prompt API is available from Chrome 138 stable, only for Chrome Extensions." (texto da mesma página; a tabela já mostra Web = 148) | idem — T1 |
| 5.3 | Proofreader em origin trial | ✅ | "The Proofreader API is available in an origin trial." | idem — T1 |
| 5.4 | Translator e Language Detector só em desktop | ✅ | "The Language Detector and Translator APIs work in Chrome on desktop. These APIs do not work on mobile devices." | [Get started](https://developer.chrome.com/docs/ai/get-started) — T1, 2026-09-14 |
| 5.5 | Requisitos para Prompt, Summarizer, Writer, Rewriter e Proofreader | ✅ | "Operating system: Windows 10 or 11; macOS 13+ (Ventura and onwards); Linux; or ChromeOS … on Chromebook Plus devices" · "Storage: At least 22 GB of free space on the volume that contains your Chrome profile." · "GPU: Strictly more than 4 GB of VRAM." · "CPU: 16 GB of RAM or more and 4 CPU cores or more." · "Network: Unlimited data or an unmetered connection." · "The Prompt API with audio input requires a GPU." | [Get started](https://developer.chrome.com/docs/ai/get-started); [Prompt API](https://developer.chrome.com/docs/ai/prompt-api) — T1, 2026-09-14 |
| 5.6 | Valores de `availability()` | ✅ | "`unavailable`" · "`downloadable`: Additional downloads are needed … User activation may be required to call create()." · "`downloading`" · "`available`: You can create a session immediately." | [Get started](https://developer.chrome.com/docs/ai/get-started) — T1 |
| 5.7 | Prompt API exige declarar idiomas e modalidades em `availability()` | ✅ | "Some APIs require additional options when calling availability. For example, the Prompt API requires declaring language support" (exemplo com `expectedInputs`/`expectedOutputs`) | idem — T1 |

**Correções:** a Prompt API não é "só EPP/origin trial". Em extensões ela é estável desde o 138.

**Lacunas:** não verifiquei (T0) em `chrome://on-device-internals` nem executei `availability()` na máquina do usuário. [Inferência] A RX 6800 de 16 GB atende "> 4 GB VRAM", mas o suporte depende de driver/backend. Versão estável corrente do Chrome não consultada.

**[Recomendação]** Tratar a IA local como opcional:
- Chamar `availability()` com as opções exatas antes de exibir o recurso.
- Mapear os 4 estados na UI ("indisponível neste dispositivo", "requer download ~(tamanho em chrome://on-device-internals)", "baixando x%", "pronto").
- Nunca simular saída quando `unavailable` (regra do projeto: sem dados fabricados).

---

## 6. UI densa em painéis ≤ 640 px (resumo)

| # | Claim | Veredito | Evidência (verbatim) | Fonte (tier, acesso) |
|---|---|---|---|---|
| 6.1 | WCAG 2.2 SC 2.5.8 (AA): alvo mínimo de 24×24 CSS px, com exceções (espaçamento, inline etc.) | ✅ | "The size of the target for pointer inputs is at least 24 by 24 CSS pixels, except when:" / "If the small target is smaller than 24 by 24 CSS pixels, the imaginary circle with a 24 CSS pixel diameter we draw over the small target will intersect the large target itself, failing the requirement." | [Understanding SC 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) — T1, 2026-09-14 |
| 6.2 | Material: alvos de toque de pelo menos 48×48 dp | ✅ | "For most platforms, consider making touch targets at least 48 x 48dp." | [Material 3 – Accessibility structure](https://m3.material.io/foundations/designing/structure) — T1, 2026-09-14 |
| 6.3 | Apple HIG: hit region de pelo menos 44×44 pt | ✅ | "As a general rule, a button needs a hit region of at least 44x44 pt — in visionOS, 60x60 pt" | [HIG – Buttons](https://developer.apple.com/design/human-interface-guidelines/buttons) — T1, 2026-09-14 |
| 6.4 | Diálogo modal: foco entra ao abrir, fica contido e volta ao invocador ao fechar | ✅ | "When a dialog opens, focus moves to an element inside the dialog." / "Tab and Shift + Tab do not move focus outside the dialog." / "When a dialog closes, focus returns to the element that invoked the dialog unless either: The invoking element no longer exists." | [APG Dialog (Modal)](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) — T1, 2026-09-14 |
| 6.5 | Existem "Chrome side panel UX guidelines" com largura ou densidade | ❔ | A página [Create a side panel](https://developer.chrome.com/docs/extensions/develop/ui/create-a-side-panel) só descreve a API ("The side panel remains open when navigating between tabs, if set to do so"). Nenhuma diretriz de largura ou densidade encontrada | T1 (ausência), 2026-09-14 |

**[Recomendação]** Para um dock ≤ 640 px operado por mouse:
- 24×24 px é o piso normativo (AA). 32–36 px de altura é um alvo prático em toolbars densas.
- Em diálogos, usar `<dialog>.showModal()` (inert + foco) e devolver foco ao botão invocador.
- Abas com rolagem horizontal ou menu "mais" em vez de quebrar em duas linhas.

---

## 7. Implicações para o plano

| Defeito | Achado relevante | Implicação |
|---|---|---|
| **C1** Upgrade de URL dá 403 e o cache não é atualizado | 2.2: editar query de `preview.redd.it` (ex.: `width`) → 403 · 2.4/2.5: `i.redd.it/<id>` → 200 com `Accept: image/*`, 307 para HTML · 2.10: X `name=orig` com `format` errado → 404 · 2.9: `orig` pode ser igual a `large` | O 403 provavelmente vem de **mexer na URL assinada**, não do domínio i.redd.it (a confirmar no código). O upgrade deve ser: gerar candidatos → HEAD/GET com `Accept: image/*` → aceitar só com 200 + `image/*` → substituir **e invalidar a entrada antiga do cache** → em falha, manter a original. Registrar status por candidato para diagnóstico |
| **C2** Filtro `minSize` esconde itens | 1.6: `currentSrc` não implica carregado · 1.7: lazy não baixa fora do viewport · 1.10: Resource Timing cross-origin dá tamanho 0 | Dimensão/bytes desconhecidos ≠ pequeno. [Recomendação] Estado "tamanho desconhecido" que **não** é filtrado por padrão; medir via `naturalWidth` após `decode()` ou fetch no SW |
| **C3** Shadow DOM não varrido | 1.4: `shadowRoot` = null em `closed` · 1.5: `chrome.dom.openOrClosedShadowRoot` (Chrome 88+) disponível em content script | Walker recursivo usando `chrome.dom.openOrClosedShadowRoot`, com `MutationObserver` em cada root |
| **C4** Iframes não varridos | 1.1: `all_frames` padrão `false` e cada frame checado pela própria URL · 1.2: `match_origin_as_fallback` para about:/blob:/data: · 1.11: `webRequest` observacional com `frameId` | `all_frames: true` + `match_origin_as_fallback: true` + host permissions amplas; agregar resultados por `frameId` no SW; `webRequest.onCompleted` como fallback |
| **C5** `.mp4` renderizado como `<img>` | 1.12: `<video>` MSE usa `blob:` de `MediaSource` | Classificar por `content-type` (HEAD) e extensão; renderizar `<video preload="metadata">` para vídeo; `blob:` MSE vira item "stream (não baixável direto)" |
| **Dossiê v2:** página de captura rotulada `exact_image` | 3.1–3.3: full inclui redimensionadas; `pagesWithMatchingImages` é página que *contém* | Página de origem da captura não é resultado de busca reversa. Rótulos conforme §3 [Recomendação]; `exact_image` só com hash próprio igual |
| **Dossiê v2:** data do Wayback da página exibida como primeira ocorrência do asset | 4.1: CDX é por URL exata · [Inferência] a captura da página não prova presença do asset | Consultar CDX **da URL do asset** para "primeira captura do asset"; exibir a da página separada com aviso |
| **Dossiê v2:** `Last-Modified` tratado como data de publicação | 4.7–4.8: "origin server believes … last modified", implementação livre · 4.10: Google não confia em sinal único | Renomear para "Última modificação informada pelo servidor"; publicação só de metadado declarado, rotulado como declarado |

---

## Registro de fontes indisponíveis

- DeepWiki: `venopyx/pic-grabber`, `flesler/picpicker`, `zbw-zbw/image-harvest` → "Repository not found".
- `api.reddit.com` e `www.reddit.com/*.json` → 403 para este cliente; `/.rss` → 200 (usado). Outros subreddits via RSS → 429.
- Internet Archive CDX → 504 / "Temporarily Offline" em 3 de 4 chamadas.
- `firecrawl` não suporta `docs.x.com` (usado Tavily + markdown da doc).
