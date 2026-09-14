# 16 — Análise: por que imagens "não são capturadas" e por que a busca "não funciona"

Data: 2026-09-14 · Branch `audit/baseline` · commit analisado `e4c3912` · **somente análise, nenhum código da aplicação alterado**.

Fontes: medição em 20 sites reais (`audit/evidence/analysis-coverage/`), testes interativos das buscas (`audit/evidence/analysis-search/`) e auditoria estática de `extension/content.js`, `background.js`, `ExtensionDockApp.tsx`, `NexusExtractorDock.tsx`.

População da medição: Chromium 1234 com a extensão, perfil novo **deslogado**, 1440x900, headless (headed quando o site bloqueou), 1 execução por site, esta máquina Windows. "Visível" = retângulo visível >= 64x64 no viewport.

---

## 1. Conclusão principal

**O problema percebido no Reddit não é, na maior parte, falta de captura: é exibição.** A extensão encontra quase tudo que está no DOM visível, mas o dock **esconde** uma parte e **não consegue mostrar** outra.

| Site | Capturadas | Escondidas pelo filtro minSize 80 | Tiles na grade | Carregaram | Tiles "Não carregou" |
|---|---|---|---|---|---|
| reddit.com/r/pics | 105 | 7 | 98 | 31 | **63** (HTTP 403) |
| reddit.com/r/brasil | 166 | **89** | 77 | 41 | **26** (403) |
| r/EarthPorn (top) | 76 | 9 | 67 | 42 | **25** (403) |
| x.com/NASA | 9 | 0 | 9 | 6 | 3 (404) |
| imgur | 57 | 0 | 57 | 30 | 14 (.mp4 desenhado como `<img>`) |

No r/pics, **só 31 de 105 imagens capturadas aparecem de fato** para o usuário. No r/brasil, **89 de 166 somem por um filtro ligado por padrão**.

## 2. Causas, ordenadas por impacto medido

### C1 — "Upgrade" de URL gera endereço inexistente e a miniatura fica sem alternativa (maior impacto no Reddit e X)
Cadeia confirmada por sonda (`analysis-coverage/dockgrid/probe-thumbs.json`):
1. No momento da varredura muitas `<img>` ainda estão em lazy (`naturalWidth === 0`), então `thumbSrc` (a imagem realmente carregada) fica **vazio** (`content.js` ~366 e ~411).
2. `src` é "melhorado": `preview.redd.it` → `i.redd.it` sem a query (assinatura `s=`), `pbs.twimg.com` → `name=orig`.
3. Essas URLs falham: **403 em 6 de 6** URLs `-v0-` do Reddit testadas; **404 em 6 de 6** `format=webp&name=orig` do X.
4. O item é gravado no cache com essa `src`; varreduras seguintes param em `mediaCache.has(src)` (`content.js:532`) e **a miniatura nunca é atualizada** depois que a imagem carrega.
5. O fallback pelo service worker recebe o mesmo 403/404.

Consequência adicional: mesmo quando a miniatura aparece, `src` (usada no download e no dossiê) aponta para a URL inválida. Download não foi medido.

> Correção proposta na sessão anterior (thumbSrc + fallback) só funciona quando a imagem já estava carregada na varredura — a medição mostra que no Reddit isso frequentemente não acontece. A premissa "o upgrade tem fallback" estava errada para imagens lazy.

### C2 — Filtro de tamanho mínimo de 80 px ligado por padrão
`minSize: 80` (`NexusExtractorDock.tsx` ~435, ~696) esconde itens com largura ou altura conhecida < 80, e as dimensões **não são atualizadas** após a primeira captura (imagens lazy registradas pequenas continuam escondidas). Medido: r/brasil 89 escondidos, ArtStation 110, Unsplash 43, Tumblr 32. Não há contador de "ocultos pelo filtro" na interface.

### C3 — Shadow DOM não é percorrido (principal causa de conteúdo real realmente não capturado)
O scanner usa só `document.querySelectorAll`; nenhuma travessia de `shadowRoot`. Medido: **10 itens** perdidos (7 imagens/fundos, 3 vídeos) no Reddit e Mercado Livre — no r/brasil, 5 cards de destaque e os vídeos (`shreddit-player`), dos quais só o poster entra como imagem. Na rolagem de 20 telas do r/brasil, 8 vídeos em shadow DOM ficaram de fora (83% de cobertura).

### C4 — Iframes não são varridos
`manifest.json` não tem `all_frames`. Medido: **35 itens** (19 cross-origin, 16 same-origin) — todos anúncios em g1, imgur, 9gag. Baixo valor hoje, mas embeds legítimos (YouTube, X, Instagram em sites de notícia) cairiam na mesma regra.

### C5 — Vídeos mostrados de forma equivocada
- imgur: 14 tiles "Não carregou" porque URLs `.mp4` são renderizadas com `<img>`.
- YouTube: `<video>` de prévia não é varrido (2 perdidos na home).
- Streams HLS sem miniatura aparecem só como "STREAM HLS".

### C6 — Causas menores medidas
canvas decorativo 4 (Instagram), miniaturas de anúncio filtradas como rastreamento 2 (YouTube), `::before/::after` 2 (g1), `<image>` em SVG 1 (X), `background-image` que não começa com `url(` 1.

### Não confirmado em runtime (hipóteses da auditoria estática que a medição NÃO sustentou)
- **Perda por feeds virtualizados com o dock aberto: 0 casos.** O MutationObserver acompanhou a rolagem (r/pics 98,1%, Unsplash 100% de 239, Tumblr 100%).
- **Colisão de deduplicação, lazy não capturado, limite de tamanho no scanner, srcset: 0 casos** nesta amostra.
- Continuam como riscos plausíveis, não medidos: nada é capturado **antes** de abrir o dock (feed rolado antes fica perdido); o observer não vê troca de `src`/`srcset`; ids duplicados entre tipos de item (`id: idCounter` sem incremento em `content.js` ~551/604/900/926) podem colidir chaves React e atualizações de miniatura; deduplicação por `origin+pathname` pode fundir imagens de resizers `?url=` (Next.js).

## 3. Cobertura visível x capturada (3 primeiras telas, varredura forçada)

100% em: r/EarthPorn, YouTube watch, Pinterest, Unsplash, Tumblr, DeviantArt, TikTok, Wikipedia. Com perdas: r/pics 90%, r/brasil 46,2%, X 88,9%, YouTube home 66,7% (headed), imgur 71,8%, 9gag 25%, Instagram 75%, Mercado Livre 92,3%, g1 25%, ArtStation 99,1%. Nas perdas de g1/9gag/imgur, a maioria é anúncio em iframe.

Não medidos: old.reddit (redireciona para login), Amazon (interceptado pelo Kaspersky Safe Money desta máquina), feed logado do Reddit. Pinterest só 1 tela (não rola em automação).

## 4. Busca e funções relacionadas

**A caixa de busca funciona** (61 consultas, contagem sempre igual à regra do código). O que falha é **o que ela compara** e **o acesso às funções**:

| # | Defeito | Evidência |
|---|---|---|
| B1 | Busca de citações **inalcançável**: `KnowledgeQuotesModal` não é renderizado; "Descobrir Citações" (paleta) abre o inspector; "Abrir Harvester de Citações" não faz nada. O serviço funciona chamado direto (6 resultados para "Einstein imaginação") | `NexusExtractorDock.tsx:2827-2829`, `:2846-2849` |
| B2 | Imagem sem `alt` herda o **título da página**: busca, dorks e dossiê casam com a página. Wikipedia "Brasil": "brasil" → 57 resultados, 12 reais; dorks buscaram "Machado de Assis – Wikipédia, a enciclopédia livre" | `content.js:556` |
| B3 | Busca por formato só lê a extensão da URL; `mimeType` nunca é preenchido. Unsplash "jpg"/"png" → 0 de 26; Reddit "jpg" → 56 de 91 (`.jpeg` ignorado); "imagem"/"1080p" → 0 | `NexusExtractorDock.tsx:738-754` |
| B4 | Filtros SVG quebrados: aba "SVGs" filtra GIF; paleta filtra tipo `svg` que nunca existe e o select mostra "Todas" com 0 resultados | `NexusExtractorDock.tsx:1175,1204`; `CommandPaletteModal.tsx:110` |
| B5 | "Consultar" (Wikipedia) no servidor sem verificação de título: "Einstein imaginação" → "Física" | `server.ts:692` |
| B6 | "Consultar" depende do servidor, sem modo offline, e mantém o resultado anterior na tela quando falha | `NexusUnifiedDossierModal.tsx:137-151` |
| B7 | No dock de 640 px: botão ⌘K escondido, Ctrl+K só com foco no dock, vista de tabela (com botões de busca reversa por linha) **inalcançável** | `NexusExtractorDock.tsx:1243,1253,1262,467` |
| B8 | Filtro de cor sempre vazio sem IA e a mensagem manda clicar em "Scan" | `NexusExtractorDock.tsx:719-724,1514-1515` |
| B9 | 429 da Wikipedia (limite de taxa) aparece como "inacessível" ou "nenhum artigo" | `liveOsintHarvester.ts:170-173,191-194` |
| B10 | Wikiquote: campo autor recebe o título da página ("Malícia", "Deus") | `quoteKnowledgeService.ts:171` |

Funcionam: links TinEye e Bing; upload para Baidu (TinEye/Lenso pedem verificação Cloudflare em automação); aviso de ausência de IA no dossiê. Google Lens e Yandex pedem captcha em navegador automatizado — limitação do teste, não do formato do link.

Achado sobre os testes do projeto: o E2E existente clica em "Busca Reversa", mas no dock de 640 px o rótulo é "Busca", e o `.catch` engole a falha (`tests/e2e/extension-real-sites.mjs:152`) — a aba nunca foi realmente testada ali.

## 5. Metodologia: o que está errado

1. **Exibição baseada em URL "inferida" em vez da URL que o navegador carregou.** Deveria usar a URL efetivamente carregada (ou a Resource Timing da página) como fonte primária, e só oferecer a "alta resolução" depois de verificada.
2. **Cache por URL sem atualização.** Um item capturado cedo (lazy, sem dimensões, com URL errada) nunca é corrigido.
3. **Filtros padrão escondem conteúdo sem avisar** (minSize 80).
4. **Varredura restrita ao light DOM do frame principal**, sem shadow DOM, iframes nem troca de atributos.
5. **Busca sobre metadados que não existem** (mimeType, tags de IA, paleta) ou contaminados (título da página no lugar do alt).
6. **Funções implementadas mas não conectadas à interface** (citações, vista de tabela) e controles escondidos na largura real do dock.
7. **Testes que passam sem testar** (cliques com `.catch` silencioso; métricas de "tile carregado" sem verificar a URL usada em download).

## 6. Prioridade sugerida (para decisão, não implementada)

1. C1: não reescrever `src` sem verificação; atualizar miniatura/dimensões quando a imagem carregar; usar a URL carregada como padrão.
2. C2: `minSize` padrão 0 ou contador "N ocultos por filtro".
3. B1, B7: conectar citações e tornar controles alcançáveis no dock.
4. B2, B3, B4: não herdar título da página como texto da imagem; preencher tipo/formato real; corrigir filtros SVG.
5. C3: travessia de shadow DOM (Reddit, Mercado Livre).
6. B5, B6, B9: coerência da consulta Wikipedia (servidor x offline, 429).
7. C4/C5: iframes e vídeos com o elemento correto.
