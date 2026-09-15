# 19 — Entrega do núcleo: dossiê v2, iframes, ferramentas de criação, vídeo e tokens de UI

- **Data:** 2026-09-15
- **Commits:** 0673092 (dossiê v2), 88360aa (iframes, UX da extensão, ferramentas de criação), 041111e (vídeo), 00619b8 (tokens, Lens fechado, landing), 87f56e7 (E2E de fluxos e correção do Inspector), bdd4c29 (arquivamento OpenSpec) e o commit deste relatório (captura em pseudo-elementos).
- **Base de comparação:** `audit/reports/18-resultado-correcoes-2026-09-14.md` e `audit/metrics/final-2026-09-14.json`.
- **Método:** SDD com OpenSpec. Cada frente virou uma change validada com `openspec validate --strict` antes do código; tasks marcadas só com evidência; changes arquivadas em `openspec/changes/archive/2026-09-15-*`.
- **Escopo (decisão do usuário):** só o núcleo, sem `GEMINI_API_KEY`, com captura de iframes de outra origem.

## 1. Resumo medido

| Métrica | Relatório 18 | Agora | Como foi medido |
|---|---|---|---|
| Testes unitários e de integração | 305 aprovados | 407 aprovados, 0 falhas (17 suítes) | `npm test` |
| Erros de tipo | 0 | 0 | `tsc --noEmit` |
| `npm audit` | 2 moderadas (express, qs) | 0 vulnerabilidades | `npm audit` |
| Achados do Semgrep | 1 (falso positivo de CORS) | 1 (o mesmo, `server.ts:138`) | Semgrep 1.176.1, rulesets typescript, javascript, react, secrets, nodejs |
| Detector de UI (impeccable) | 22 abertos | 22, **0 reais** (triagem documentada) | `detect.mjs` nos mesmos alvos |
| Classes com hex arbitrário | 209 | 0 | `tests/design-tokens.test.ts` |
| Specs OpenSpec | — | 20/20 válidas | `openspec validate --all --strict` |
| E2E em sites reais | "Falhas: nenhuma" | "Falhas: nenhuma" | `npm run test:e2e` |
| Fixtures E2E com a extensão real | 1 (miniaturas 7/7) | 7 suítes, 39/39 checks | seção 3 |
| Captura em sites reais (mídias de conteúdo) | g1 27,6%, 9gag 50% | 100% nos 12 sites (g1 92,9% contando ícones `data:` de anúncio) | seção 4 |
| Exibição no dock | 100% em 11 sites | 100% em 11 sites | `dockgrid.mjs` |
| Lighthouse da landing | A11y 98, BP 100, SEO 92 | não remedido | ver seção 5 |

## 2. O que foi entregue

### Dossiê v2 (change `dossier-v2-completion`)
- `server.ts` exporta `createApp(deps)`: rotas testáveis com `fetch`, Wikipedia e IA injetáveis.
- `/api/dossier/generate` devolve `dossierV2` junto dos campos v1. Sem chave ou com erro do Gemini, a falha entra em `unverifiedOrUnavailable` (`field: "ai"`), sem dado inventado.
- `/api/dossier/track` responde 400 sem `imageUrl` nem `textQuery`.
- Painel lateral: seção "Proveniência" com origem, linha do tempo e aparições (componente `DossierV2View`, também usado pelo modal). Bloqueada, com motivo, no modo privacidade local.
- Lens: lista de limitações `{field, reason}` passa a aparecer (antes filtrava só strings).
- `tests/dossier-endpoints.test.ts` 22/22.

### Captura e UX da extensão (change `capture-frames-and-extension-ux`)
- `all_frames` com modo subframe: iframes de outra origem enviam mídias ao frame principal; dock, sniper, Lens e atalhos só no topo.
- Popup com estado real (ATIVA/DESATIVADA/PAUSADA); toggle Dock respeitado.
- CAPTURAR do sniper com handler (antes nunca anexado).
- Alt+X e Alt+S com foco no dock; tamanho mínimo 320×400 em todos os pontos.
- CSV com escape de fórmula (`tests/csv-export.test.ts` 11/11).
- Caminho de ZIP offscreen morto removido.

### Ferramentas de criação e dev (change `creator-and-dev-tools`)
- ZIP com opção de converter WebP/AVIF para PNG/JPG a partir do blob baixado (sem canvas "tainted"); extensão e `mimeType` reais no manifesto.
- Inspector: estilos computados reais via `NEXUS_GET_COMPUTED_STYLES`; verificação de transparência nos pixels; HSL real no conta-gotas; exportação CSS variables e `.ase` (`tests/palette-export.test.ts` 25/25).
- DevTools: dimensões medidas (sem 1.78 e 800×600 fixos) e snippet fetch→data URI.
- Correção: Alt+D usava lista vazia (closure antiga).
- Correção (validação final): o botão "Inspector Artista" abria na aba Usuário.

### Vídeo (change `video-hud-reliability`)
- `extension/videoControls.js` como fonte única das regras.
- Quadro salvo na resolução nativa, com motivo quando bloqueado (antes 540 px com rótulo "4K").
- Boost de áudio só quando não silencia o vídeo; senão desabilitado com motivo.
- fps medido, passo de quadro protegido contra duração inválida, loop A-B funcional, atalhos ←/→ e `aria-label`.

### UI e honestidade (change `ui-tokens-and-honesty`)
- `@theme` com 15 tokens `--color-nx-*`; 209 hex migrados; 9 cores fora da paleta no `content.js` trocadas.
- Lens com shadow DOM `closed` (RNF-03); modo aberto só com a flag de teste `nexus_e2e`.
- Popup com escala tipográfica 10/13/20 px (único achado real do detector).
- Landing: simulador rotulado "Demonstração com páginas fictícias"; FAQ sem promessas falsas (leitura de rede, atalho D) e com limites declarados.

## 3. Validação ponta a ponta

**Ambiente:** build final, Chromium 1234 sem janela com a extensão carregada, servidor em 127.0.0.1:3008 sem `GEMINI_API_KEY`.

| Suíte | Resultado | O que prova |
|---|---|---|
| `npm run test:e2e` (5 sites + upload + ZIP) | "Falhas: nenhuma" | Reddit caiu em `js_challenge` anti-robô (limite declarado) |
| `test:e2e-thumbs` | 7/7 | miniaturas, HLS, pixel de rastreamento |
| `test:e2e-frames` | 8/8 | iframe de outra origem, dock único, Alt+X, 320×400, toggle, contagem |
| `test:e2e-creator` | 5/5 | ZIP WebP→PNG com assinatura válida, manifesto, estilos computados |
| `test:e2e-video` | 7/7 | quadro 640×360, passo de quadro, boost com e sem CORS |
| `test:e2e-lens` | 4/4 | shadow fechado para a página; aberto só com a flag |
| `test:e2e-ui` | 5/5 | sniper, transparência, proveniência, privacidade local, limitações do Lens |
| `test:e2e-pseudo` | 3/3 (1/3 antes da correção) | foto em `::before` com parênteses na URL, gradiente + imagem, ícone `data:` ignorado |

- **Regressão após a correção de pseudo-elementos:** frames 8/8, miniaturas 7/7, fluxos de UI 5/5, `npm test` sem falhas.
- **Timeout do frames:** uma rodada do frames, feita em paralelo com `npm test` e outras 2 fixtures, estourou o timeout de 30 s no Alt+X. Sozinha, passou 8/8. Foi carga da máquina, não defeito.

## 4. Cobertura de captura em sites reais

**Ambiente:** Chromium 1234 sem janela, extensão real, 3 posições de rolagem por site. "Capturados" compara os itens que o `coverage.mjs` encontra por conta própria na página (verdade de campo) com os que a extensão entregou.

### Captura (`tests/e2e/analysis/coverage/coverage.mjs`)

| Site | Relatório 18 | Agora | Perdas restantes |
|---|---|---|---|
| g1 | 27,6% | 26/28 (92,9%) | 2 ícones `data:` de ~300 bytes em iframe de anúncio (excluídos pela spec) |
| 9gag | 50% | 42/42 (100%) | — |
| imgur | 85,7% | 34/40 (85%) | 3 anúncios do googlesyndication em iframes `about:blank` e 3 ícones `data:` |
| Mercado Livre | 100% | 31/31 (100%) | — |
| X | 100% | 12/12 (100%) | — |
| Unsplash | — | 44/44 (100%) | — |
| Wikipedia | — | 6/6 (100%) | — |
| YouTube | — | 19/19 (100%) | — |
| Pinterest | — | 39/39 (100%) | — |
| Tumblr | — | 15/15 (100%) | — |
| DeviantArt | — | 40/40 (100%) | — |
| Amazon | — | 81/81 (100%) | — |

- **Excluindo os ícones `data:` e os anúncios:** 100% das mídias de conteúdo nos 12 sites.
- **Correção feita nesta medição** (change `capture-pseudo-elements`):
  - **Pseudo-elementos:** a primeira rodada mostrou o g1 perdendo 2 fotos de manchete desenhadas em `::before`. A varredura de fundos passou a ler `::before`/`::after` e todas as camadas `url(...)`.
  - **URL com parênteses:** a remedição revelou um segundo defeito, em que o regex cortava URLs como `max_age(3600)`. Também corrigido.
  - **Fixture:** `test:e2e-pseudo` passa 3/3; antes da correção passava 1/3.
- **Imgur:** o denominador subiu de 37 para 40 entre rodadas porque os anúncios mudam a cada carregamento.

### Exibição no dock (`dockgrid.mjs`, 11 sites)

| Site | Tiles | Imagens carregadas | Falhas |
|---|---|---|---|
| 9gag | 39 | 37/37 | 0 |
| imgur | 66 (32 de vídeo) | 34/34 | 0 |
| X | 9 | 9/9 | 0 |
| Unsplash | 49 | 49/49 | 0 |
| Tumblr | 18 | 17/17 | 0 |
| Mercado Livre | 209 | 174/174 | 0 |
| YouTube | 44 | 44/44 | 0 |
| ArtStation | 207 | 207/207 | 0 |
| Reddit r/brasil | 84 | 70/70 | 0 |
| Reddit r/EarthPorn | 41 | 41/41 | 0 |
| Reddit r/pics | 1 | 1/1 | 0 |

- **Exibição:** 100% das imagens carregadas, sem tile "Não carregou", nos 11 sites.
- **r/pics:** voltou com título vazio e 1 item, sinal de bloqueio anti-robô no Chromium sem janela (limite declarado).

## 5. O que continua limitado ou não foi medido

| Item | Situação | Motivo |
|---|---|---|
| CA-04 (IA com chave) | não medido | sem `GEMINI_API_KEY` (decisão do usuário) |
| CA-06 (SUS ≥ 85) | não medido | exige usuários |
| Lighthouse da landing | não remedido neste ciclo | navegador do chrome-devtools MCP preso por outro processo e CLI não instalado; a landing só teve textos alterados |
| Sites logados, DRM, streams ao vivo | fora de alcance | limite declarado |
| Páginas com verificação anti-robô (Reddit sem janela, TinEye/Lenso sem janela) | bloqueadas | limite declarado |
| `rebaseline-product-scope` 3.4 | aberta | aguarda revisão do usuário |
| Leitor de tela | não testado | checagem manual pendente |
| Semgrep `cors-misconfiguration` e `postMessage` do `content.js` | falsos positivos | origem refletida só após allowlist; listener checa origem da extensão |
