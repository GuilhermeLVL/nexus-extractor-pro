# 02. Pesquisa de estado da arte — soluções para os achados do relatório 22

**Data:** 17 de setembro de 2026
**Origem:** Prompt 2 (pesquisa de estado da arte), aplicado sobre os achados do [relatório 22](../reports/22-auditoria-tecnica-atualizacao-ia-e-editor-2026-09-17.md).
**Método:** 4 pesquisas web paralelas (12 áreas no total), cada uma com instrução explícita de citar fonte verificável e declarar "não encontrado"/"não verificado" em vez de estimar. Este documento consolida e prioriza os quatro relatórios brutos; não repete tudo — cada solução aqui tem link direto para a fonte primária usada pela pesquisa original.
**Convenção:** ver [01-pesquisa-validada-2026-09-14.md](01-pesquisa-validada-2026-09-14.md) para o precedente de formato deste diretório.

---

## 1. Arquitetura MV3 e monólito do Dock

| Solução | Link | O que resolve | Licença/custo | Complexidade | Observação |
|---|---|---|---|---|---|
| **WXT** | [wxt.dev](https://wxt.dev/) | Framework sobre Vite (já usado pelo projeto) para reorganizar a extensão em módulos file-based; caminho de menor atrito para quebrar `NexusExtractorDock.tsx` (2.976 linhas) em partes. | Gratuito/MIT | Médio (migração de estrutura) | Ativo em 2026; único dos 3 frameworks pesquisados sem sinal de estagnação. |
| CRXJS | [github](https://github.com/crxjs/chrome-extension-tools) | Mesma categoria, abstração mais fina. | Gratuito/MIT | — | **Descartado** — sem release desde 19/06/2024. |
| Plasmo | — | Mesma categoria. | — | — | **Descartado** — sinais de manutenção fraca, core em alpha desde mai/2025 (não confirmado na doc oficial). |
| **CSS Top Layer + `<dialog>`/Popover API** | [Chrome: top layer](https://developer.chrome.com/blog/what-is-the-top-layer) · [MDN Popover](https://developer.mozilla.org/en-US/docs/Web/API/Popover_API/Using) | Resolve a guerra de z-index de raiz — elemento no "top layer" fica acima de qualquer stacking context, sem depender de valores arbitrários de z-index. Não é lib, é API nativa do browser. | Gratuito (nativo) | Baixo–médio (migrar os modais legados) | **Ataca diretamente o achado 4.1/FIND-02 do relatório 22** — os modais legados (`AssetTreatmentsModal`, `ArtStudioModal`) e o editor unificado podem migrar para essa API em vez de `z-index` manual. |
| `webext-bridge` (mensageria tipada) | [github](https://github.com/serversideup/webext-bridge) | Mensageria Promise-based com tipos entre background/content/UI. | Gratuito | Baixo | **Baixa prioridade** — múltiplos forks concorrentes sem fork canônico claro (`zikaari`, `serversideup`, `theluckystrike`); risco de adotar pacote morto. O ganho real vem antes de separar o Dock em módulos, não de trocar mensageria. |
| Bundling de ONNX sob CSP MV3 (padrão oficial) | [onnxruntime discussion #23063](https://github.com/microsoft/onnxruntime/discussions/23063) · [Chrome: improve extension security](https://developer.chrome.com/docs/extensions/develop/migrate/improve-security) | Confirma que o padrão já usado pelo projeto (bundlar `.wasm`, `web_accessible_resources`, `wasm-unsafe-eval`, sem CDN) **é o caminho oficialmente documentado** — não há alternativa válida em MV3. | — | — | Não é uma mudança a fazer — é validação de que a arquitetura atual está correta neste ponto. |
| `world: "ISOLATED"` explícito em `chrome.scripting.executeScript` | [MDN ExecutionWorld](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/scripting/ExecutionWorld) | Garantia oficial de isolamento entre content script e página hospedeira para qualquer injeção que manipule dado sensível. | Gratuito (nativo) | Baixo | Confirmar que nenhuma injeção do Nexus roda em `MAIN` world sem necessidade. |

---

## 2. Unificação de adapters por plataforma (achado 4.2.1 do relatório 22)

A pesquisa não encontrou uma ferramenta pronta de "escrever uma vez, usar em dois contextos" — a resposta é um **padrão de arquitetura**, confirmado em dois projetos de scraping ativos e citados como referência de mercado:

- **Schema declarativo interpretado por módulo único** (padrão do [Crawl4AI `JsonCssExtractionStrategy`](https://docs.crawl4ai.com/api/strategies/) e das "rule bundles" do [Metascraper](https://metascraper.js.org/)): em vez de duplicar lógica JS em `content.js` e `socialAndMediaPlatformAdapters.ts`, descrever "como extrair X" como JSON/TS puro (seletores + prioridade + fallback), interpretado por **um único módulo** que roda tanto no content script (DOM real) quanto no modo simulador (HTML capturado).
- **Cheerio** ([cheerio.js.org](https://cheerio.js.org/)) — camada de parsing isomórfica (API jQuery-like, roda em browser e Node) que viabiliza o item acima: o interpretador do schema usa Cheerio no simulador e pode usar a mesma API contra o DOM real via um adaptador fino no content script. Gratuito/MIT, complexidade baixa.
- **Postlight Parser** ([github](https://github.com/postlight/parser)) — não recomendado como dependência (atividade de manutenção não confirmada, focado em artigo/texto), mas é a referência de design do padrão "registry de extractor por domínio com fallback genérico" já usado como inspiração.

Descartado: **Firecrawl** — é serviço hospedado com IA (exige chamada de rede), incompatível com o requisito de produto do Nexus de IA embarcada sem chamada de rede em inferência.

---

## 3. Conformidade — robots.txt, rate-limit, identificação (achados 4.2.2 e 4.2.3)

| Solução | Link | Papel | Licença | Prioridade |
|---|---|---|---|---|
| **RFC 9309** (Robots Exclusion Protocol) | [rfc-editor.org](https://www.rfc-editor.org/rfc/rfc9309) | Referência normativa para formalizar a política de conformidade do produto em ADR próprio. | Padrão aberto | **1** (base, não dependência) |
| **`robots-parser`** (samclarke) | [github](https://github.com/samclarke/robots-parser) | Parser JS/TS mais adotado (213+ dependentes npm); checa `isAllowed()`/`getCrawlDelay()`. Não faz fetch nem cache — isso fica a cargo do chamador. | Gratuito | **2** — cobre a lacuna total hoje existente |
| `robotstxt-ts-port` | [github](https://github.com/trybyte-app/robotstxt-ts-port) | Port do parser oficial do Google, mais rígido/conforme RFC. Baixa adoção, instruções de instalação não confirmadas. | Gratuito | 3 — revisitar se `robots-parser` mostrar bug de edge case |
| **`p-retry`** + tratamento manual de `Retry-After` | [github](https://github.com/sindresorhus/p-retry) | Backoff exponencial + jitter para os 8 buscadores reversos e o scraper de páginas-fonte, seguindo o padrão de `AUTOTHROTTLE` do Scrapy ([doc](https://docs.scrapy.org/en/latest/topics/settings.html)) como referência de design. Nenhuma lib testada parseia `Retry-After` nativamente — precisa de código próprio. | Gratuito | **2** |

Sobre um "framework ético de scraping" formal e amplamente citado: **não encontrado**. O que existe é convergência de práticas (robots.txt, rate-limit, identificação honesta) em múltiplas fontes de fornecedores e um artigo acadêmico ([arXiv 2410.23432](https://arxiv.org/pdf/2410.23432)), não um documento normativo único — a recomendação é documentar a política do Nexus como ADR próprio citando RFC 9309 + o post técnico da Zyte, em vez de alegar conformidade com um "framework" que não existe. Isso também endereça diretamente o achado do relatório 22 sobre o User-Agent forjado em `forensicSourceScraper.ts:207` sem aviso de conformidade — a lacuna não é técnica, é de política documentada.

---

## 4. Verificação de idade / conteúdo adulto (achado 4.2.4) — decisão do operador, não tarefa técnica

Esta área é regulatória, não de engenharia, e por isso não entra nas listas de priorização técnica abaixo. Fatos verificados com fonte primária:

- **UK Online Safety Act 2023**, em vigor desde jul/2025: Ofcom exige "highly effective age assurance" para qualquer serviço com conteúdo pornográfico; **autodeclaração não é suficiente**; multa até £18M ou 10% da receita global. ([fonte](https://en.wikipedia.org/wiki/Online_age_verification_in_the_United_Kingdom))
- **UE — Digital Services Act, Art. 28** + blueprint técnico da Comissão Europeia (jul/2025): mesma direção — autodeclaração explicitamente insuficiente. ([fonte](https://digital-strategy.ec.europa.eu/en/news/commission-releases-enhanced-second-version-age-verification-blueprint))
- **EUA — *Free Speech Coalition, Inc. v. Paxton*, 606 U.S. ___ (2025)**: Suprema Corte confirmou (6-3, 27/06/2025) a lei do Texas exigindo verificação de idade; 21+ estados têm leis semelhantes, sem lei federal única. ([fonte](https://en.wikipedia.org/wiki/Free_Speech_Coalition_v._Paxton))
- Um modal de autodeclaração com `localStorage` (padrão comum, ex. [agegate.io](https://agegate.io/docs/v3/reference/cookies)) **não atenderia** o padrão dessas três jurisdições — serve só como aviso de UX, não como conformidade.
- **Não encontrado**: precedente específico que trate de "ferramenta de extração/scraping de terceiros" (em vez do "site operador") baixando conteúdo adulto — é uma zona cinzenta real, não um fato legal resolvido.

**Recomendação**: isto é uma decisão de escopo de produto que só Guilherme pode tomar (manter os adapters Pornhub/OnlyFans como estão e assumir o risco, adicionar um aviso não-vinculante, ou remover o escopo) — não uma tarefa de implementação a executar por conta própria.

---

## 5. IA embarcada — modelos, cache, WebGPU (achados 4.2.8 e §6)

### Remoção de fundo (alternativas ao BEN2)
Nenhum substituto encontrado é simultaneamente melhor em licença, qualidade comprovada e tamanho:

| Modelo | Licença | Tamanho | Veredito |
|---|---|---|---|
| BEN2 (atual) | — | — | Mantido — WASM é a escolha correta hoje; há [bug confirmado de máscara "fantasma" em WebGPU](https://github.com/huggingface/transformers.js/issues/1272), não é limitação arbitrária. |
| ISNet-ONNX | **AGPL-3.0** | quint8 ~44 MB | **Descartar** — copyleft forte, incompatível com produto proprietário fechado salvo confirmação contrária. |
| RMBG-1.4 (BRIA) | **Não comercial** | — | **Descartar** — exige acordo pago para uso comercial. |
| [MODNet](https://huggingface.co/Xenova/modnet) | Apache-2.0 | fp16 ~12 MB | Prioridade 3 — só bom para retrato de pessoa, não objeto genérico; não substitui BEN2 no caso geral. |

### Busca semântica (alternativas ao MiniLM)
- **[`bge-small-en-v1.5`](https://huggingface.co/Xenova/bge-small-en-v1.5)** (BAAI, MIT) — mesma dimensão (384) do MiniLM atual, troca direta na mesma API `pipeline('feature-extraction', ...)`, historicamente melhor ranqueado no MTEB para a classe "small". **Prioridade 2**, testar antes de comprometer — número MTEB atual não confirmado nesta pesquisa.
- **EmbeddingGemma** (Google, licença Gemma) — qualidade líder na categoria, mas ~10-15x maior que o MiniLM atual (22M parâmetros); desproporcional para um cache de 500 itens numa extensão leve. Avaliar com cautela, não priorizar.

### Bug novo encontrado — cache de modelo em extensão MV3
A [Cache API do navegador falha silenciosamente para origem `chrome-extension://`](https://github.com/huggingface/transformers.js/pull/1723) em alguns cenários — problema reconhecido pelo próprio time do Transformers.js. Se o Nexus não configurou `env.useCustomCache` com IndexedDB direto, é provável que BEN2/MiniLM estejam recarregando do zero a cada sessão em vez de cachear. **Isto não estava em nenhum relatório anterior — é um achado novo desta pesquisa, precisa de verificação direta no código.** Fonte oficial de referência: [blog da Hugging Face sobre Transformers.js em extensão Chrome](https://huggingface.co/blog/transformersjs-chrome-extension).

### WebGPU vs WASM
Suporte fragmentado em 2026 (Firefox atrás de flag, Safari experimental) — WASM continua sendo o fallback obrigatório. Ganho de WebGPU é relevante para modelos grandes, não para MiniLM/embeddings leves. Manter WASM como padrão, WebGPU só opcional com feature-detection — decisão atual do projeto já está correta.

---

## 6. Pipeline de áudio dedicado (lacuna do §6 do relatório 22)

- **Captura**: `chrome.tabCapture` + Offscreen Document é o único caminho oficial em MV3 (`chrome.tabCapture` não funciona dentro do offscreen document diretamente — o service worker precisa resolver o `MediaStreamId` e repassar). Para áudio puro sem vídeo, usar WebAudio API (`MediaElementAudioSourceNode`) sobre o elemento da página. **Armadilha confirmada**: sem CORS explícito (`crossOrigin` + `Access-Control-Allow-Origin`), o áudio capturado é **silêncio, não erro** — precisa virar erro nomeado explícito, na mesma filosofia já usada para o erro de HLS byterange. Fontes: [chrome.tabCapture](https://developer.chrome.com/docs/extensions/reference/api/tabCapture), [W3C Media Capture from DOM Elements](https://w3c.github.io/mediacapture-fromelement/).
- **Nota de prazo**: extensões MV2 saem da Chrome Web Store em 31/08/2026 — já vencido na data desta pesquisa; confirmar que o Nexus não depende de nenhum caminho MV2 remanescente.
- **Transcrição**: Whisper tiny/base via ONNX/Transformers.js tem precedente oficial documentado pela própria Hugging Face rodando **dentro de extensão MV3** (service worker + offscreen document) — [blog oficial](https://huggingface.co/blog/transformersjs-chrome-extension). Licença Apache-2.0. Tamanho exato do bundle quantizado em produção não confirmado nesta pesquisa — validar antes de comprometer orçamento de download.

---

## 7. Comentários estruturados fora do Reddit (lacuna do §6)

- **Schema.org `Comment`/`DiscussionForumPosting`** ([schema.org](https://schema.org/DiscussionForumPosting)) — quando o site publica JSON-LD com esse vocabulário (comum em fóruns Discourse/XenForo, alguns sites de notícia), dá autor/data/texto/thread **estruturado e confiável**, sem heurística de DOM. É mais confiável que o regex de classe CSS atual (`comment-body`/`comment-text`). Cobertura é parcial — as plataformas principais do Nexus (Reddit, X, Instagram, etc.) não publicam esse markup, então serve só para o caso "site genérico" que já é o fallback atual. **Prioridade 1** — barato, determinístico, checar antes do regex.
- Mozilla Readability.js e Trafilatura foram descartados para este fim: ambos **descartam** comentários como ruído (o oposto do que o Nexus precisa) ou tratam só como "zona separada do artigo", sem estrutura de thread/metadados.
- **Não encontrado**: classificador ML leve, publicado e mantido, dedicado a "isto é um bloco de comentário com thread aninhado" fora do escopo indireto dessas duas libs.

---

## 8. Testes E2E resilientes / contrato de UI (achado 4.2.7)

**[`toMatchAriaSnapshot`](https://playwright.dev/docs/aria-snapshots)** do Playwright — já disponível na stack atual do projeto (Playwright), captura a árvore de acessibilidade (roles, estados, nomes) em YAML versionável e compara contra um template. É a resposta direta ao "contrato de UI" que o relatório 22 identificou como ausente: detectaria exatamente a classe de bug recorrente (`role="button"` esperado vs `role="tab"` real) como diff de YAML, sem lib nova. Complexidade baixa, custo zero. **Prioridade 1.**

Para os outros dois padrões de bug (`<details>` fechado, aba errada): usar `innerText()` (texto renderizado) em vez de `textContent()`, clicar no `<summary>` antes de ler, e localizar o `tabpanel` ativo via `getByRole('tabpanel')` (resolve pelo ARIA real, não por índice/posição) — padrões de [locators](https://playwright.dev/docs/locators) e [actionability](https://playwright.dev/docs/actionability) já documentados oficialmente, sem ferramenta nova.

Visual regression (Percy/Chromatic/Argos) foi pesquisado e **descartado para este problema específico** — resolve regressão de pixel, não estrutural; não é o que causou os 3 bugs recentes.

---

## 9. HLS→MP4 com `EXT-X-BYTERANGE` (achado 4.2.6)

**Causa raiz confirmada, não é limitação vaga**: o parser de M3U8 do ffmpeg.wasm deduplica segmentos por nome de arquivo usando um `Set` — como playlists com BYTERANGE referenciam o mesmo arquivo várias vezes com offsets diferentes, a dedup descarta os segmentos e mantém só o primeiro ([issue aberta desde jan/2025, sem fix](https://github.com/ffmpegwasm/ffmpeg.wasm/issues/827)). Isso é quase certamente a mesma causa do erro que `hlsToMp4.ts:124-126` já reporta explicitamente.

**Correção cirúrgica recomendada** (não trocar o motor inteiro): usar [`m3u8-parser`](https://github.com/videojs/m3u8-parser) (videojs) — ou extrair a lógica equivalente do [`m3u8-parser.ts` do hls.js](https://github.com/video-dev/hls.js/blob/master/src/loader/m3u8-parser.ts), que já resolve BYTERANGE corretamente — para obter `{offset, length}` por segmento sem deduplicar por nome, buscar cada range manualmente com header `Range`, e só então alimentar os bytes corretos ao pipeline de remux existente. **Prioridade 1** — esforço baixo-médio, ataca a causa raiz confirmada.

---

## 10. Segurança — DNS rebinding (achado 4.2.5)

**Padrão via [`undici`](https://undici.nodejs.org/)**: fechar a janela TOCTOU documentada em `urlGuard.ts:7` com um hook de `connect` customizado no `Agent` do undici — resolver DNS, validar (bloquear IP privado/loopback/link-local), e conectar exatamente ao IP validado, sem segunda resolução no momento do connect. Confirmado como padrão real em PRs de projetos open source (ex. `unjs/ipx` [#336](https://github.com/unjs/ipx/pull/336)), não é biblioteca "pronta para instalar" — é um padrão de implementação. Complementar: `node:net.BlockList` (API nativa do Node) para validar ranges de IP. **Prioridade 1**, esforço médio (exige escrever o hook, não é import direto).

---

## 11. Otimização de bundle (lacuna do §6 — ~25,6 MB de `.wasm`)

- **Quantização INT8** via `onnxruntime.quantization.quantize_dynamic` — [doc oficial Microsoft](https://onnxruntime.ai/docs/performance/model-optimizations/quantization.html). Caminho oficial documentado, baixo risco. Percentual de redução citado por blogs de terceiro (~49%) **não é número oficial** — medir no próprio projeto antes de reportar como fato.
- **[`rollup-plugin-visualizer`](https://github.com/btd/rollup-plugin-visualizer)** — gera treemap do bundle final, aplicável ao build Vite do projeto; passo prévio necessário antes de decidir onde otimizar. Gratuito, complexidade baixa.
- **Chunks com hash + `emptyOutDir: true`**: análise técnica (não achado de fonte externa formal) — em extensão MV3 cada atualização é um pacote novo instalado localmente, então o argumento de "hash ajuda cache do browser" é fraco nesse contexto; o ganho real é permitir limpeza automática de artefatos obsoletos em vez do `emptyOutDir: false` atual, que acumula chunks entre builds.

---

## 12. Inovações disruptivas em extração/OSINT (2025-2026)

- **[C2PA / Content Credentials](https://c2pa.org)** — padrão aberto de proveniência de mídia (Adobe, Microsoft, Google, Meta, OpenAI, BBC, entre outros, >6.000 membros/afiliados em jan/2026). Manifesto assinado que registra origem/histórico de edição; qualquer alteração de pixel invalida o hash. Limitação documentada pela própria comunidade: ausência de manifesto não prova que o arquivo é falso. **Real e implementável hoje**, complementar (não substituto) à busca reversa e ao hashing perceptual já existentes no dossiê. Biblioteca JS oficial (`c2pa-js`) mencionada mas não testada nesta pesquisa — confirmar antes de integrar.
- **[browser-use](https://github.com/browser-use/browser-use)** — agente de navegação via LLM, alta adoção (~108k estrelas), mas é probabilístico por natureza. Não substitui a extração determinística por adapter do Nexus; candidato interessante só como **fallback quando um adapter de site quebra**, não para o caso geral. Vigiar, não priorizar.
- **Detecção de imagem gerada por IA** (serviços comerciais tipo Hive/SightEngine) — performance muito variável por gerador (98% em um modelo, 75% em outro, segundo uma fonte), cai bastante com compressão/screenshot. Usável só como sinal adicional com disclaimer de incerteza explícito, nunca como veredito — consistente com a regra já adotada no projeto de nunca fabricar certeza.
- Hashing perceptual mais robusto (ex. pesquisas tipo "DinoHash") — estágio de paper/protótipo, não pronto para produção. Descartar por ora.

---

## Priorização final

### Top 5 imediatas (1–2 semanas, baixo risco)
1. **Corrigir cache de modelo ONNX** (`env.useCustomCache` + IndexedDB) — bug documentado pelo próprio Transformers.js, afeta BEN2 e MiniLM hoje. Verificar primeiro se o Nexus já sofre disso.
2. **Corrigir `EXT-X-BYTERANGE`** com parsing correto (`m3u8-parser` ou lógica do hls.js) + fetch manual com `Range` — causa raiz confirmada no ffmpeg.wasm, não é ambiguidade.
3. **Adotar `toMatchAriaSnapshot`** como contrato de UI nos testes E2E — resolve a classe de bug recorrente (role errado, aba errada) sem dependência nova.
4. **Migrar modais legados para `<dialog>`/Popover API** (CSS Top Layer) e decidir o destino do `ArtStudioModal` legado em `ExtensionDockApp.tsx:428` — resolve FIND-02 do relatório 11/22 de raiz, sem lib nova.
5. **Adicionar `robots-parser` + rate-limit com backoff/jitter** para os 8 buscadores reversos e o scraper de páginas-fonte, fechando a lacuna total hoje existente.

### Top 5 estratégicas (1–3 meses)
1. **Padrão de schema declarativo + Cheerio** para unificar os adapters de plataforma entre `content.js` e `socialAndMediaPlatformAdapters.ts`, eliminando a duplicação manual.
2. **Testar `bge-small-en-v1.5`** como upgrade de MiniLM para busca semântica, com teste de regressão dedicado (hoje inexistente).
3. **Pipeline de áudio** via `chrome.tabCapture` + Offscreen Document + WebAudio, com erro nomeado explícito para falha silenciosa de CORS.
4. **Avaliar migração para WXT** para modularizar o monólito do Dock (2.976 linhas), medindo o bundle antes/depois com `rollup-plugin-visualizer`.
5. **Fechar a janela de DNS rebinding** em `urlGuard.ts` com hook de `connect` pinado via `undici` + `node:net.BlockList`.

### Top 5 disruptivas (6+ meses)
1. **Transcrição local via Whisper tiny/base ONNX**, seguindo o padrão oficial da Hugging Face para extensão MV3.
2. **C2PA/Content Credentials** no dossiê de proveniência, complementar ao hashing perceptual e à busca reversa.
3. **Schema.org JSON-LD (`Comment`/`DiscussionForumPosting`)** como primeira camada de extração de comentários em sites genéricos, antes do fallback regex.
4. **Avaliar `browser-use`** como fallback quando um adapter de plataforma quebra por mudança de DOM.
5. **Detecção de imagem gerada por IA** como sinal adicional no dossiê, sempre com disclaimer de incerteza.

### Decisão do operador (não é item técnico priorizável)
- **Adapters de conteúdo adulto sem verificação de idade** — risco de conformidade real e documentado (UK Online Safety Act 2025, DSA Art. 28, *Free Speech Coalition v. Paxton* 2025). Guilherme precisa decidir manter/avisar/remover escopo antes de qualquer implementação técnica de age-gate — um modal de autodeclaração não atenderia essas leis de qualquer forma.

---

## Descartados (com motivo)
- **Firecrawl** — serviço hospedado com IA, exige chamada de rede; incompatível com o requisito de IA embarcada sem rede do Nexus.
- **CRXJS** — sem release desde jun/2024.
- **Plasmo** — sinais de manutenção fraca, core em alpha (não confirmado oficialmente).
- **ISNet-ONNX** — licença AGPL-3.0, incompatível com produto proprietário fechado.
- **RMBG-1.4** — licença não comercial, exige acordo pago.
- **Mozilla Readability.js / Trafilatura** para extração de comentários — ambos descartam ou tratam comentário como ruído, não como dado a extrair com estrutura.
- **Percy/Chromatic/Argos (visual regression)** para o problema de contrato de UI — resolvem regressão de pixel, não estrutural; não endereçam os bugs relatados.

## Itens explicitamente não verificados nesta pesquisa
- Versão/data de publish atual do `wxt` no npm (fetch bloqueado por 403 durante a pesquisa).
- Fork canônico ativo de `webext-bridge` (múltiplos forks concorrentes).
- Alegação de "compaction" do onnxruntime-web para 1-2 MB (fonte não oficial, blog de terceiro).
- Sintaxe exata de instalação de `rollup-plugin-visualizer`, `web-ext lint` e assinatura de `node:net.BlockList` — confirmar via documentação oficial antes de implementar.
- Benchmark público formal comparando qualidade de segmentação BEN2 vs ISNet vs MODNet.
- Tamanho exato do bundle Whisper-tiny e do `bge-small-en-v1.5` quantizados individualmente (só estimados por analogia).
- Preços atuais exatos de Percy/Chromatic/Argos (vieram de fonte secundária).
- Se outras extensões públicas de download de HLS já resolveram o bug #827 do ffmpeg.wasm de forma diferente da proposta aqui.
- Precedente regulatório específico para "ferramenta de extração de terceiros" (distinto do site operador) processando conteúdo adulto.
