# 17 — Auditoria de rebaseline: specs × entrega, métricas e prioridades

**Data:** 2026-09-14
**Commit auditado:** 07acb0c (branch `feat/dossier-automation-engine`)
**Escopo:** Fases 0–3 do plano de rebaseline: baseline, pesquisa validada, reconciliação de specs e auditorias. Nenhum código de produto foi alterado neste ciclo.

## 1. Resumo

1. **As specs não descrevem o produto.**
   - `openspec validate --all` passa em 12/12, mas a validação confere só o formato.
   - A change `dossier-intelligence-engine` estava 16/16 marcada e tinha 4 tasks sem entrega (4.2, 5.1, 6.1, 6.2). Elas foram reabertas.
2. **Os números de qualidade existentes não medem o produto.**
   - `benchmark:massive` ("2.500 casos, 100%") e `benchmark:sota` testam formatação de string e geração de URL.
   - `eval:*` citam padrões NIST sem ground truth.
   - Nada media cobertura de captura, precisão de busca ou honestidade de rótulos.
3. **Imagens do Reddit: a causa-raiz foi confirmada por teste direto (seção 4).**
   - O `content.js` gera `i.redd.it/<titulo>-v0-<id>`, que responde 403 em 4 de 4 casos.
   - `i.redd.it/<id>` responde 200 em 4 de 4.
   - A hipótese do relatório 16 (URL sem assinatura) estava incompleta.
4. **O dossiê v2 não inventa entidades, mas rotula errado.**
   - A página de captura aparece como correspondência exata.
   - A data de arquivo da página aparece como primeira ocorrência do ativo.
   - `Last-Modified` aparece como data de publicação.
   - Há autocertificação "zero alucinação".
   - Existe SSRF em `/api/dossier/track`.
5. **A interface não tem sistema visual.**
   - São 3 sistemas de cor, 0 tokens e 11 `aria-label` no app inteiro (0 nos 82 botões do dock).
   - O dossiê é montado em 4 lugares.
   - Controles primários ficam inalcançáveis na largura padrão de 640 px.
6. **Escopo cortado (decisão do usuário).**
   - Features prometidas e inexistentes vão para backlog explícito na change `rebaseline-product-scope`.
   - Exemplos: moodboard, transcrição, árvore de comentários, busca semântica, Langfuse, ZIP offscreen.

## 2. Ferramentas usadas e validadas

| Frente | Ferramenta | Evidência de acesso |
|---|---|---|
| Pesquisa | exa, tavily, searxng, firecrawl, fetch, deepwiki | chamadas reais; relatório `audit/research/01-pesquisa-validada-2026-09-14.md` |
| Specs | OpenSpec CLI 1.4.1 | `openspec validate --strict` |
| SAST/secrets | Semgrep CLI 1.176.1 (rulesets typescript, javascript, react, secrets, nodejs) | 153 arquivos, 111 regras |
| Dependências | `npm audit` | 2 moderadas |
| UI | Lighthouse (chrome-devtools MCP), detector do impeccable 3.9.1 | `audit/evidence/lighthouse/report.html` |
| E2E | Playwright (Chromium 1234) com a extensão carregada | `tests/e2e/analysis/` |

Não usadas:
- **CodeQL:** a licença proíbe uso em repositório sem remoto público.
- **Ollama:** o serviço estava parado.
- **Sentry:** exige autorização via `/mcp`.
- **APIs pagas de busca reversa:** sem chaves.

## 3. Baseline

Arquivo completo: `audit/metrics/baseline-2026-09-14.json`.

| Métrica | Valor | Observação |
|---|---|---|
| `tsc --noEmit` | 0 erros | |
| `npm test` | 257 verificações, 0 falhas | funções puras e DOM/fetch simulados |
| CA-01 ZIP 300 | 774 ms | relatório 15 |
| CA-02 HLS→MP4 | 0 ms de dessincronização | 2 streams TS |
| CA-03 SVGO | mediana −33,7%, 0 inválidos | 221 SVGs |
| CA-05 pHash | precisão 100%, 0/4.360 FP | 872 imagens |
| Lighthouse landing (desktop) | A11y 93 · SEO 91 · Best Practices não calculado | falhas: `landmark-one-main`, `robots-txt`, `llms-txt` |
| Detector de UI | 32 achados | 20 texto cinza sobre cor, 5 borda de destaque em cantos arredondados, 2 fonte saturada, 2 easing com bounce, 1 imagem quebrada, 1 hierarquia tipográfica plana, 1 aba lateral |
| Cobertura de captura | ver seção 5 | medição em modo sem janela |
| CA-04, CA-06, precisão de busca, honestidade do dossiê | não medidos | sem chave Gemini, sem usuários e sem golden sets |

## 4. Achados de captura e busca

### C1 — Imagens do Reddit exibidas como falha (causa confirmada)

- **Onde:** `extension/content.js:403-405` troca `preview.redd.it` por `i.redd.it` e remove a query.
- **Teste Tier 0** (`audit/evidence/analysis-coverage/reddit-url-probe-2026-09-14.md`): o nome com slug `-v0-` dá 403 em 4 de 4 casos. O nome só com o ID dá 200 em 4 de 4. Referer e Origin não mudam o resultado.
- **Correção (change `capture-coverage`):**
  1. extrair o ID;
  2. validar o candidato (200 + `image/*`);
  3. se falhar, manter a URL assinada original;
  4. atualizar o cache ao revalidar.
- **X:** `name=orig` só dá 404 quando o `format` difere do original (pesquisa §2). Validar o candidato do mesmo jeito.

### C2 a C5 e B1 a B10

Continuam como no relatório 16. A pesquisa §1 dá a abordagem oficial para cada um:
- **C3:** `chrome.dom.openOrClosedShadowRoot` alcança shadow DOM fechado a partir do content script.
- **C4:** `all_frames` + `match_origin_as_fallback`.
- **C5:** classificar pelo `content-type`, não pela extensão.
- **C2:** tamanho desconhecido não pode ser tratado como pequeno.

## 5. Cobertura de captura (medição de 2026-09-14)

**Como foi medido**
- **Script:** `tests/e2e/analysis/coverage/coverage.mjs` + `aggregate.mjs`, Chromium sem janela com a extensão carregada.
- **Início:** 21:39. **Resumo:** `audit/evidence/analysis-coverage/summary.json`.
- **Métrica "match":** mídias visíveis na página (ground truth: `img`, `background`, `video`, `canvas`, `svg image`) encontradas na lista capturada pela extensão.
- **O que a métrica não mede:** se a miniatura carrega no dock (taxa de exibição, C1). Isso não foi medido nesta rodada.
- **Arquivos por site:** esta rodada sobrescreveu os JSON do relatório 16. As versões anteriores ficam no commit 07acb0c.

| Site | Visíveis | Capturadas (lista) | Match | Motivos das perdas |
|---|---|---|---|---|
| amazon-br | 86 | 212 | 100% | — (6 ocultas no dock pelo `minSize 80`) |
| artstation | 109 | 320 | 99,1% | 1 desconhecido |
| deviantart | 36 | 55 | 100% | — |
| pinterest-ideas | 13 | 18 | 100% | — |
| reddit-earthporn-top | 11 | 75 | 100% | — |
| tiktok-nasa | 5 | 25 | 100% | — |
| tumblr-trending | 13 | 56 | 100% | — (4 ocultas pelo `minSize 80`) |
| unsplash | 33 | 93 | 100% | — |
| wikipedia-brasil | 6 | 97 | 100% | — |
| youtube-watch | 19 | 79 | 100% | — |
| x-nasa | 8 | 9 | 87,5% | 1 `<image>` dentro de SVG |
| imgur | 35 | 57 | 80% | 6 iframe da mesma origem (anúncio), 1 background multicamada |
| mercadolivre | 29 | 122 | 79,3% | 6 em shadow DOM (C3) |
| instagram-nasa | 16 | 31 | 75% | 4 canvas |
| 9gag | 4 | 51 | 50% | 2 iframe de outra origem (anúncio) |
| reddit-brasil | 13 | 168 | 46,2% | 5 em shadow DOM + 2 vídeos em shadow DOM (C3) |
| g1 | 31 | 39 | 22,6% | 20 iframe de outra origem (anúncio), 2 iframe da mesma origem, 2 pseudo-elemento |
| reddit-pics | — | — | inválido | "You've been blocked" (sem janela) |
| oldreddit-pics | — | — | inválido | tela "Boas-vindas ao Reddit" |
| youtube-home | — | — | inválido | 0 mídias sem janela (com janela, no relatório 16: 66,7%) |

**Resultado contra a meta da spec (≥ 95%)**
- **Atingem:** 10 de 17 sites válidos.
- **Não atingem:** 7.
- **Sem anúncios:** se as perdas em iframes de anúncio de outra origem forem excluídas como limitação declarada, o g1 ainda fica abaixo, porque 2 perdas continuam sendo iframe da mesma origem e 2 são pseudo-elemento.

**Perdas somadas nos sites válidos**

| Motivo | Itens perdidos | Sites | Change |
|---|---|---|---|
| iframe de outra origem (anúncio) | 22 | 2 | declarar como limitação ou `all_frames` (C4) |
| shadow DOM | 11 + 2 vídeos | 2 | `capture-coverage` (C3) |
| iframe da mesma origem | 8 | 2 | `all_frames` + `match_origin_as_fallback` (C4) |
| canvas | 4 | 1 | fora do núcleo; declarar |
| pseudo-elemento, background multicamada, `<image>` em SVG | 4 | 3 | `capture-coverage` |

**Conclusão**
- **Fora dos iframes, a lista capturada perde pouco.** As perdas relevantes estão concentradas em shadow DOM e iframes.
- **O problema de "imagens que não aparecem" está na exibição (C1 e C2), não na coleta.** A lista tem muito mais itens que o visível (Reddit Brasil: 168 capturadas contra 13 visíveis por tela).
- **Próxima medição:** a taxa de exibição (`dockgrid.mjs`) deve ser medida antes e depois da change `capture-coverage`.

## 6. Dossiê v2 — rótulos e segurança

| # | Defeito | Onde | Correção baseada na pesquisa |
|---|---|---|---|
| D2-1 | Página de captura rotulada `exact_image` 0,95 | `src/services/dossier/reverseIntelligenceEngine.ts:165-170,249-254` | rótulo "página de origem da captura", sem contar como aparição |
| D2-2 | Data Wayback da página exibida como primeira ocorrência do ativo | `reverseIntelligenceEngine.ts:232-246,283-286` | consultar o CDX pela URL do ativo; rotular data de página como "arquivo da página" |
| D2-3 | `verified_archive` sempre que há prova | `src/services/dossier/dossierSynthesizer.ts:213-219` | confiança pela origem da data |
| D2-4 | "Origem" = primeiro item da ordenação | `dossierSynthesizer.ts:199` | calcular pela data mais antiga comprovada |
| D2-5 | `Last-Modified`/`og:updated_time` como publicação | `src/services/dossier/forensicSourceScraper.ts:247-249` | rótulo "modificação informada pelo servidor" (RFC 9110) |
| D2-6 | `fullMatchingImages` rotulado como "Imagem Original" | `reverseIntelligenceEngine.ts:92-100` | o Vision inclui cópias redimensionadas; "idêntica" só com hash próprio |
| D2-7 | Autocertificação `clean_zero_hallucination` | `dossierSynthesizer.ts:266` | remover |
| D2-8 | SSRF: servidor busca qualquer `imageUrl`/`knownUrls` | `server.ts:689-775` | bloquear IPs privados/loopback, limite de tamanho e tempo, esquema http(s) |

## 7. Segurança

| Achado | Classificação | Ação |
|---|---|---|
| `/api/proxy-media` é proxy aberto: devolve bytes remotos com `Content-Type` remoto e `Access-Control-Allow-Origin: *`; servidor escuta em `0.0.0.0` (`server.ts:138-156,810`) | **Real, alta** | escutar em `127.0.0.1`; bloquear destinos privados; aceitar só `image/*`/`video/*`; restringir CORS |
| SSRF em `/api/dossier/track` | **Real, alta** (revisão manual; nenhuma regra do Semgrep cobriu) | D2-8 |
| 12× `postMessage(..., '*')` no dock, painel e accordion | Baixa: payloads sem segredo (geometria, pedido de captura, URL de mídia) | fixar origem quando o destino é conhecido |
| CORS em `server.ts:117` | Falso positivo: a origem só é refletida após allowlist | registrar que qualquer extensão instalada é aceita |
| `express` e `qs` com CVEs moderadas | Real, moderada | atualizar |
| Chave Gemini em `localStorage` | Conhecido (rel. 13) | manter aviso ou mover para `chrome.storage.session` |

## 8. Interface

| # | Achado | Evidência |
|---|---|---|
| UI-1 | 3 sistemas visuais (zinc; slate/cyan em hex; roxo/rosa/índigo residual) e 0 tokens | `src/index.css` sem `@theme`; `DossierSidePanel.tsx` com ~194 hex; `ArtConverterModal.tsx:382` |
| UI-2 | Dossiê montado em 4 lugares, inspector em 2, Lightbox monta 4 modais legados | contra SPEC §7.1 |
| UI-3 | A 640 px (padrão) ficam ocultos o ⌘K e o seletor de visualização; a tabela não tem botão | `NexusExtractorDock.tsx:1243,1251,1751` |
| UI-4 | 0 `aria-label` em 82 botões do dock; 0 `focus-visible`; sem focus trap; 12 handlers de Escape | |
| UI-5 | View Dossiê empilha 3 barras (~120 px) antes do conteúdo | `ExtensionDockApp.tsx:340`, `DossierSidePanel.tsx:645,684` |
| UI-6 | Texto de 9–11 px em ~400 ocorrências; 20 casos de texto cinza sobre cor | detector |
| UI-7 | 1.742 linhas de componentes órfãos; `extension/styles.css:16-419` morto; dependência `motion` sem uso | |
| UI-8 | Lens usa shadow DOM `open`, contra o RNF-03 | `content.js:2461` |
| UI-9 | "Minimizar" e "Fechar" fazem a mesma coisa; aba "SVGs" filtra GIFs | `NexusExtractorDock.tsx:1175,1204,1283,1291` |
| UI-10 | Falta PRODUCT.md/DESIGN.md para crítica guiada pelo impeccable | `impeccable init` na change `ui-design-system` |

## 9. Features falsas e escopo

| Feature | Status | Destino |
|---|---|---|
| Prompts Midjourney/Flux sem IA | template exibido como resultado | `feature-honesty`: rotular ou ocultar |
| Tags LoRA padrão "photograph, high quality, 8k" | template | `feature-honesty` |
| CSS→Tailwind | nada preenche `computedStyles` | capturar estilos reais ou remover |
| Transcrição, moodboard, árvore de comentários, MP3/GIF/SRT, busca semântica, Langfuse, ZIP offscreen | inexistentes | **fora de escopo** |

## 10. Prioridades para a Fase 4

A ordem segue a decisão do usuário.

1. **`capture-coverage`**: C1 (causa confirmada), C2, C3, C4 e C5, com medição antes/depois.
2. **`search-reliability`**: B1–B10 e fixture determinístico para filtros.
3. **`dossier-v2-honest-labels`** e **segurança do servidor**: D2-1..8, proxy aberto e bind em loopback.
4. **`ui-design-system`**: UI-1..10.
5. **`feature-honesty`**.

Portão: revisão do usuário deste relatório e da spec `openspec/changes/rebaseline-product-scope/specs/product-scope-and-acceptance/spec.md` antes de alterar código.

## 11. Limites desta auditoria

- **Cobertura:** medida em modo sem janela. O Reddit bloqueou algumas páginas ("You've been blocked", tela de boas-vindas). Esses sites precisam de repetição com janela visível para comparar com o relatório 16.
- **Amostra de URLs do Reddit:** 4 imagens.
- **Não medidos:** qualidade de IA com chave (CA-04) e SUS (CA-06).
- **Não auditados:** a crítica heurística completa de UI (impeccable `critique`) depende do PRODUCT.md, e `/api/dossier/generate` com chave.
