# Matriz de rastreabilidade — requisitos × entrega

Atualizado em 2026-09-14 (auditoria de rebaseline, commit 07acb0c); última atualização 2026-09-23 (relatório 25). As fontes são `SPEC.md`, `DOSSIE_INTELIGENCIA_PRODUTO.md`, `openspec/` e os relatórios 13–16.

Status:
- **V**: implementado e verificado com evidência;
- **U**: implementado, não verificado;
- **P**: parcial;
- **F**: falso ou placeholder apresentado como real;
- **M**: ausente;
- **FE**: fora de escopo (decisão de 2026-09-14, change `rebaseline-product-scope`).

## Atualização 2026-09-23 (change `local-ai-and-spec-gaps`, relatório 25)

| Requisito | Antes | Agora | Evidência |
|---|---|---|---|
| `npm run build` | quebrado | V | `worker.format: 'es'`; build ok |
| IA sem chave Gemini | 503 | V (Ollama local) | `tests/ollama-client.test.ts` 18/18; `npm run smoke:ai`; `test:e2e-ui` com dossiê gerado pela IA local |
| RNF-04 structured outputs | P | V (análise e dossiê) | `responseSchemas.ts`; `tests/analysis-validation.test.ts` 8/8 (eco da instrução → 502). Resumo e tradução seguem em texto livre por natureza |
| RNF-05 Langfuse | FE (código morto) | V (servidor, opcional) | `llmTracing.ts`; `tests/llm-tracing.test.ts` 10/10. Sem teste contra projeto real |
| Busca semântica em PT-BR | P (3/8) | V (7/8) | `multilingual-e5-small`; `tests/semantic-search.test.ts` 9/9; `test:e2e-semsearch` 4/4 |
| RF-SRC-03 árvore de comentários MD/JSON | FE | V (Reddit + Schema.org plano) | `tests/comment-tree.test.ts` 11/11 |
| RF-DEV-03 pares LoRA | P | V | `tests/lora-caption.test.ts` 5/5; `test:e2e-creator` 5/5 |
| RF-ART-02 presets | V (sem preset) | V (presets da SPEC) | Prompt de `/api/ai-analyze`. Qualidade não medida com VLM ≥ 7B |
| Dossiê bloqueado pela IA | — | V (duas etapas) | `tests/dossier-endpoints.test.ts` 53/53; `ui-contract` 3/3 |
| Código morto (`faceDetectionEngine`, `telemetryService`, `ArtConverterModal`) | presente | removido | `git rm` |

## Atualização pós-correção (2026-09-14, commits ac27fc4 e b73ca2c)

Status alterados em relação às tabelas abaixo, que preservam o estado auditado. Evidências:
- `audit/metrics/after-capture-search-2026-09-14.json`
- `audit/metrics/final-2026-09-14.json`
- `audit/reports/18-resultado-correcoes-2026-09-14.md`

| Requisito | Antes | Agora | Evidência |
|---|---|---|---|
| C1 imagens do Reddit exibidas | P | V | exibição 100% em 11 sites (`dockgrid.mjs`); `tests/media-url-rules.test.ts` |
| C2 filtro oculta sem aviso | P | V | contador "N mídias ocultas pelos filtros" (`data-testid="hidden-by-filters"`) |
| C3 shadow DOM | M | V | Mercado Livre 79,3% → 100% |
| C4 iframes | M | P | mesma origem varrida; iframes de anúncio de outra origem seguem como limitação declarada (g1, 9gag) |
| C5 vídeo como `<img>` | P | V | `.mp4` sem miniatura renderizado como `<video>` |
| `<image>` em SVG | M | V | X 87,5% → 100% |
| Busca textual (B2, B3) | P | V | `tests/media-search.test.ts` 16/16 |
| Filtros SVG/GIF (B4) | P | V | fixture 16/16 |
| Busca de citações (B1) | P | U | modal renderizado pela paleta e pelo Inspector; sem E2E |
| Autor da Wikiquote (B10) | P | V | autor "não identificado" + página citada |
| "Consultar" Wikipedia (B5, B6, B9) | P | V | aviso de título divergente, modo offline, 429 explícito (`tests/ai-honesty.test.ts`) |
| Controles a 640 px (B7) | P | V | paleta, grade, feed e tabela visíveis; Ctrl+K a partir da página |
| Filtro de cor sem IA (B8) | P | V | filtro oculto com aviso "requer análise de IA" |
| Rastreamento de aparições (v2) | F | V | cenário 6 + teste ao vivo com URL pública |
| RF-ART-02 prompts sem IA | F | V | "Indisponível: rode a análise de IA" |
| RF-DEV-03 legenda LoRA | F | P | legenda só com dados reais; sem pareamento em lote |
| Sistema visual único | M | P | 1 paleta (`DESIGN.md`), 43 `aria-label`; tokens `@theme` e inspector único ainda não |
| RNF-02 proxy aberto / bind 0.0.0.0 | real, alta | V | sondas ao vivo 400/415 e LAN recusada |
| Acessibilidade da landing | 93 | 98 | `audit/evidence/lighthouse-after/` |

## Atualização da entrega do núcleo (2026-09-15, commits 0673092 a 87f56e7)

Evidências: `audit/reports/19-entrega-nucleo-completo-2026-09-15.md`, `audit/evidence/e2e/*.json`, changes `dossier-v2-completion`, `capture-frames-and-extension-ux`, `creator-and-dev-tools`, `video-hud-reliability`, `ui-tokens-and-honesty`.

| Requisito | Antes | Agora | Evidência |
|---|---|---|---|
| C4 iframes de outra origem | P | V | `test:e2e-frames` 8/8; injeção `all_frames` sem dock em subframes |
| Fundos em pseudo-elementos e com várias camadas | M | V | `test:e2e-pseudo` 3/3; g1 21/27 → 26/28 (restam ícones `data:` de anúncio) |
| Captura em sites reais | P (g1 27,6%) | V | 100% das mídias de conteúdo em 12 sites; `dockgrid.mjs` 100% em 11 sites |
| RF-USR-02 ZIP / RNF-01 offscreen | P | V (sem offscreen) | ZIP no dock verificado; caminho offscreen morto removido e declarado |
| RF-USR-03 WebP→PNG/JPG no lote | P | V | `test:e2e-creator` 5/5 (assinatura PNG, manifesto `image/png`) |
| Exportação CSV | U | V | `tests/csv-export.test.ts` 11/11 (escape de fórmula) |
| Dossiê v2 em `/api/dossier/generate` | P | V | `tests/dossier-endpoints.test.ts` 22/22 |
| Timeline v2 no painel lateral (5.1) | M | V | `test:e2e-ui` checks 3 e 4 |
| Limitações no Lens | P | V | `test:e2e-ui` check 5 |
| RF-DEV-02 CSS→Tailwind | P | V | estilos computados reais (`borderRadius 16px`) |
| RF-DEV-04 data URI / `<picture>` | P | V | dimensões medidas, sem proporção fixa |
| RF-ART-01 paleta + ASE/CSS vars | P | V | `tests/palette-export.test.ts` 25/25; HSL real |
| RF-ART-04 transparência | P | V | verificação de pixels no Inspector (`test:e2e-ui` check 2) |
| HUD de vídeo | U | V | `test:e2e-video` 7/7 |
| Arrastar/redimensionar 320x400 | P | V | `test:e2e-frames` check 4 |
| Alt+X com foco no dock | P | V | `test:e2e-frames` check 3 |
| Inspector único | M | V | `OverlayProvider` (change `unify-overlays`) |
| Sistema visual único (tokens) | P | V | `@theme` com 15 tokens; `tests/design-tokens.test.ts` 13/13 |
| RNF-03 shadow DOM fechado | M | V | `test:e2e-lens` 4/4 |
| Dependências (npm audit) | 2 moderadas | 0 | `npm audit` |
| CA-04 IA com chave, CA-06 SUS | não medido | não medido | sem `GEMINI_API_KEY`; sem usuários |

## Captura e extração

| Requisito | Fonte | Status | Evidência |
|---|---|---|---|
| Varredura do light DOM | SPEC §2, rel. 16 | V | rel. 16 §3: 100% em 8 sites; r/pics 90%, r/brasil 46%, 9gag/g1 25% |
| Exibir as imagens que Reddit/X mostram (C1) | rel. 16 | P | upgrade de URL → 403/404 (`content.js` ~366/411); cache não atualiza (`content.js:532`); r/pics 31/105 exibidas |
| Filtro de tamanho oculta sem aviso (C2) | rel. 16 | P | `NexusExtractorDock.tsx:435,696` `minSize:80`; 89/166 ocultas em r/brasil |
| Shadow DOM (C3) | rel. 16, DOSSIE §1 | M | 10 itens perdidos; 8 vídeos no Reddit |
| Iframes (C4) | rel. 16 | M | `manifest.json` sem `all_frames`; 35 itens |
| Vídeo exibido corretamente (C5) | rel. 16 | P | `.mp4` do imgur renderizado como `<img>` |
| Texto da página para o dossiê | rel. 13/14 | V | `audit/evidence/e2e/results.json`; `emptyReason` |

## Lote e download

| Requisito | Fonte | Status | Evidência |
|---|---|---|---|
| RF-USR-01 dedup pHash / CA-05 | SPEC | V | `src/utils/imageFingerprint.ts`; rel. 15 §9: precisão 100%, 0/4.360 FP; recorte de 5% com recall de 5% |
| RF-USR-02 ZIP sem bloquear / CA-01 | SPEC | P | 774 ms com STORE no dock (rel. 15 §7); offscreen nunca é chamado (RNF-01) |
| RF-USR-03 WebP→PNG/JPG | SPEC | P | `UnifiedInspectorSheet.tsx:174-188`, `ArtConverterModal.tsx`; não existe no lote |
| RF-USR-04 HLS→MP4 / CA-02 | SPEC | V (limitado) | `src/utils/hlsToMp4.ts`; rel. 15 §8: 0 ms em 2 streams TS; áudio separado, DRM e ao vivo recusados |
| Exportação CSV/JSON | rel. 02 | U | `NexusExtractorDock.tsx:1032` |

## Busca, OSINT e busca reversa

| Requisito | Fonte | Status | Evidência |
|---|---|---|---|
| RF-SRC-01 SHA-256 | SPEC | V | calculado sobre os bytes (`tests/image-fingerprint.test.ts`) |
| RF-SRC-02 busca reversa | SPEC | P | links TinEye/Bing; upload TinEye/Baidu/Lenso verificado com navegador visível (rel. 15 §1); Lens/Yandex param em captcha; tabela inalcançável (B7) |
| RF-SRC-03 árvore de comentários MD/JSON | SPEC, DOSSIE | FE | não existe |
| RF-SRC-04 coletor Schema.org/OG | SPEC | P | JSON-LD/OG usados só para datas (`forensicSourceScraper.ts`) |
| Busca textual no dock | rel. 16 | P | B2 alt herda título (`content.js:556`); B3 formato só pela URL; B4 filtro SVG = GIF; B8 filtro de cor vazio sem IA |
| Busca de citações | openspec quote-semantic-discovery | P | B1 inalcançável; B10 autor = título da página (`quoteKnowledgeService.ts:171`) |
| "Consultar" na Wikipedia | rel. 16 | P | B5 sem checagem de título (`server.ts:692`); B6 sem modo offline; B9 429 reportado como "inacessível" |

## Dossiê

| Requisito | Fonte | Status | Evidência |
|---|---|---|---|
| Dossiê de evidências v1 sem IA | deep-intelligence-dossier | V | rel. 13 §3, rel. 14 §3 |
| Dossiê com chave Gemini | rel. 13 §4 | U | nenhuma chave disponível |
| Dossiê offline no navegador | commit 033bf73 | V | `audit/evidence/e2e/results-offline.json` |
| Rastreamento de aparições (v2) | dossier-intelligence-engine | F (rótulos) | página de captura rotulada `exact_image` (`reverseIntelligenceEngine.ts:165-170`); data Wayback da página como primeira ocorrência (`:232-246`); `verified_archive` fixo (`dossierSynthesizer.ts:213-219`); SSRF em `/api/dossier/track` |
| Timeline v2 no painel lateral | tasks 5.1 | M | arquivo não alterado; task reaberta |

## Serviços de IA

| Requisito | Fonte | Status | Evidência |
|---|---|---|---|
| Rotas `/api/ai/*` honestas | rel. 13 | V sem chave / U com chave | 503 `AI_UNAVAILABLE` verificado |
| CA-04 p95 < 2 s | SPEC | não medido | sem `GEMINI_API_KEY` |
| IA embutida do Chrome | rel. 15 §2 | P | Translator verificado; LanguageModel/Summarizer indisponíveis |
| RF-ART-02 prompts Midjourney/Flux | SPEC | F | `UnifiedInspectorSheet.tsx:190-194` mostra template sem rótulo quando não há IA |
| RF-DEV-03 pares LoRA `.txt` | SPEC | F | tags padrão "photograph, high quality, 8k" (`UnifiedInspectorSheet.tsx:520`) |
| RNF-04 structured outputs | SPEC | P | só em `/api/ai/prompt` com schema |
| RNF-06 transcrição Whisper | SPEC | FE | `webGpuEngine.ts:61-73` lança erro |
| Busca semântica por vetores | DOSSIE | FE | não existe |

## Ferramentas de desenvolvedor e artista

| Requisito | Fonte | Status | Evidência |
|---|---|---|---|
| RF-DEV-01 SVGO + JSX / CA-03 | SPEC | V | rel. 15 §6: mediana 33,7%, 0 inválidos, 98,2% visualmente íntegros |
| RF-DEV-02 CSS→Tailwind | SPEC | P | nenhum código preenche `computedStyles`; exibe "Indisponível" |
| RF-DEV-04 data URI / `<picture>` | SPEC | P | `DevToolsPanel.tsx`; proporção fixa `'1.78'` quando o tamanho é desconhecido |
| RF-ART-01 paleta + ASE/CSS vars | SPEC | P | sem exportação ASE/CSS; conta-gotas grava `hsl` = hex (`UnifiedInspectorSheet.tsx:76`) |
| RF-ART-03 moodboard | SPEC | FE | `ArtStudioModal` edita uma imagem só |
| RF-ART-04 filtro de proporção/transparência | SPEC | P | transparência inferida pelo tipo; `mimeType` nunca preenchido |

## Vídeo

| Requisito | Fonte | Status | Evidência |
|---|---|---|---|
| HUD ±1 quadro, boost 300%, captura, PiP | SPEC §7.4 | U | `UniversalVideoController.tsx`, `content.js:1321-1470`; sem E2E |
| MP3/WAV, clipes/GIF, SRT | DOSSIE | FE | não existe |

## Interface

| Requisito | Fonte | Status | Evidência |
|---|---|---|---|
| Dock fechado por padrão, Alt+X | SPEC §7.3 | V (na página) | `content.js:18,68,2103`; Alt+X provavelmente não funciona com foco no iframe |
| Arrastar/redimensionar, mínimo 320x400 | SPEC §7.2 | P | duas implementações; mínimo de 380x420 |
| Paleta ⌘K | SPEC §7.1 | P | botão oculto a 640 px; só funciona com foco no dock |
| Inspector único | SPEC §7.1 | M | dossiê montado em 4 lugares, inspector em 2, Lightbox monta 4 modais legados |
| Sistema visual único | rel. 06, pedido do usuário | M | 3 sistemas de cor; 0 tokens; roxo/rosa/índigo residual |
| Acessibilidade | rel. 07/11 | P | 11 `aria-label` no app (dock: 0 em 82 botões); Lighthouse da landing 93, sem landmark `main` |
| Shadow DOM fechado (RNF-03) | SPEC | M | Lens usa `mode:'open'` (`content.js:2461`) |

## Não funcionais

| Requisito | Status | Evidência |
|---|---|---|
| RNF-01 processamento offscreen | P | `background.js:518-540` existe e não é usado |
| RNF-02 privacidade | P | CORS restrito; chave Gemini em `localStorage`; `/api/proxy-media` é proxy aberto com `Access-Control-Allow-Origin: *` e servidor em `0.0.0.0` |
| RNF-05 Langfuse | FE | `telemetryService.ts` sem chamadas |
| CA-06 SUS ≥ 85 | não medido | depende de usuários |
| Métricas de produto | M | `benchmark:massive/sota` só testam formatação de string/URL |
