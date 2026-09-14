# 18 — Resultado das correções: captura, busca, dossiê v2, segurança e interface

- **Data:** 2026-09-14
- **Commits:** ac27fc4 (captura, busca, dossiê, SSRF) e b73ca2c (interface).
- **Base de comparação:** `audit/reports/17-rebaseline-auditoria-2026-09-14.md` e `audit/metrics/baseline-2026-09-14.json`.
- **Métricas completas:** `audit/metrics/after-capture-search-2026-09-14.json` e `audit/metrics/final-2026-09-14.json`.

## 1. Resumo medido

| Métrica | Antes | Depois | Como foi medido |
|---|---|---|---|
| Testes unitários | 257 aprovados | 305 aprovados, 0 falhas | `npm test` |
| Erros de tipo | 0 | 0 | `tsc --noEmit` |
| Exibição no dock (miniaturas carregadas / tiles de imagem) | r/pics: 31 de 105 capturadas, 63 tiles "Não carregou" | 100% em 11 sites, 0 tiles de falha | `tests/e2e/analysis/coverage/dockgrid.mjs` |
| Captura: Mercado Livre | 79,3% | 100% | `coverage.mjs` |
| Captura: X | 87,5% | 100% | `coverage.mjs` |
| Captura: imgur | 80% | 85,7% | `coverage.mjs` |
| Captura: g1 | 22,6% | 27,6% | `coverage.mjs`; restante são iframes de anúncio de outra origem |
| Filtros e busca determinísticos | não medido (B2–B4 com defeito) | 16/16 na fixture | `tests/media-search.test.ts` |
| Rótulos enganosos no dossiê v2 | 7 | 0 | cenário 6 de `tests/dossier-v2-intelligence.test.ts` + teste ao vivo |
| Achados do Semgrep | 14 | 1 (falso positivo de CORS) | mesmos rulesets do baseline |
| Lighthouse da landing (desktop) | A11y 93, Best Practices não calculado, SEO 91 | A11y 98, Best Practices 100, SEO 92 | chrome-devtools MCP |
| Detector de UI (impeccable) | 32 | 22 | `detect.mjs` nos mesmos alvos |
| Sistemas de cor | 3 | 1 | `DESIGN.md`; 217 classes e 270 hex substituídos |
| Botões só com ícone sem nome acessível (codemod) | 43 encontrados | 0 desses 43 | `aria-label` a partir do `title` |

## 2. O que foi corrigido

### Captura (change `capture-coverage`)

| Defeito | Correção | Evidência |
|---|---|---|
| C1 — Reddit com 403 | ID extraído de `<slug>-v0-<id>`; a URL assinada original fica como reserva da miniatura | `extension/mediaUrlRules.js`, `tests/media-url-rules.test.ts`, `audit/evidence/analysis-coverage/reddit-url-probe-2026-09-14.md` |
| Cache não atualizava imagens lazy | miniatura atualizada quando a página carrega a imagem (`NEXUS_UPDATE_MEDIA_THUMB` com `thumbSrc`) | `extension/content.js`, `src/extension/ExtensionDockApp.tsx` |
| C2 — filtro silencioso | contador de mídias ocultas + "Mostrar todas" | `NexusExtractorDock.tsx` |
| C3 — shadow DOM | varredura de shadow roots abertos e fechados (`chrome.dom.openOrClosedShadowRoot`) | Mercado Livre 100% |
| C4 — iframes | iframes da mesma origem varridos pelo frame principal | iframes de outra origem: limitação declarada |
| C5 — vídeo como imagem | `.mp4` sem miniatura vira `<video>` | dockgrid imgur: 32 tiles de vídeo, 0 falhas |
| IDs duplicados | `id: idCounter++` em todos os scanners | — |
| `<image>` em SVG | novo scanner | X 100% |

### Busca (change `search-reliability`)

- **B1:** o modal de citações é renderizado pela paleta e pelo Inspector.
- **B2:** imagem sem alt não herda o título da página; a página continua em `sourceTitle`.
- **B3:** formato reconhecido por extensão, MIME e sinônimos ("jpg" = "jpeg", "imagem", "1080p").
- **B4:** abas GIFs e SVGs separadas.
- **B5:** o "Consultar" avisa quando o título do artigo não corresponde à consulta.
- **B6:** o resultado anterior é limpo antes de cada consulta, e há consulta direta do navegador quando o servidor está offline.
- **B7:** paleta, grade, feed e tabela visíveis a 640 px; Ctrl+K funciona com o foco na página.
- **B8:** o filtro de cor fica oculto sem análise de IA, com aviso.
- **B9:** HTTP 429 é informado como limite de consultas.
- **B10:** autor da Wikiquote "não identificado", com a página citada.

### Dossiê v2 (task 6.4 de `dossier-intelligence-engine`)

- **Página de captura:** agora é `source_page`, com relevância 0, e fica fora das aparições externas e da data de origem.
- **Wayback:** a captura da página é `archive_page_snapshot`. Só a captura da URL do próprio ativo vira `verified_archive`.
- **Datas da página:** Schema.org/`article:published_time` viram `declared_metadata`; Last-Modified/`og:updated_time` viram `server_reported_modified`.
- **Correspondência total do Vision:** vira `full_match` ("pode ser cópia redimensionada"). `exact_image` fica reservado a hash idêntico.
- **Origem na linha do tempo:** é o evento externo mais antigo por data.
- **Autocertificação removida:** `auditStatus` passa a ser `all_sources_queried` ou `partial_unverified`.
- **Rótulos na interface:** saem de `src/services/dossier/dossierLabels.ts`.
- **Teste ao vivo** com `Example.jpg` da Wikimedia, sem chaves:
  - página de origem com data declarada de 2010-03-14;
  - 0 aparições externas;
  - origem `indeterminate`.

### Segurança do servidor

- **`createGuardedFetch`** (`src/services/security/urlGuard.ts`): bloqueia esquemas não-http(s), nomes locais, IPs privados, loopback, link-local e metadados de nuvem, validando cada redirecionamento. Cobre o download de imagens, `/api/proxy-media`, `/api/dossier/track` e a raspagem de `/api/dossier/generate`.
- **Proxy:** só aceita `image/*`, `video/*`, `audio/*` ou HLS, com limite de 50 MB, `nosniff` e sem `Access-Control-Allow-Origin: *`.
- **Bind:** o servidor escuta em `127.0.0.1` (variável `HOST` para mudar).
- **Sondas ao vivo:**
  - 169.254.169.254 → 400;
  - localhost → 400;
  - página HTML → 415;
  - imagem real → 200;
  - IP da rede local → conexão recusada.
- **`postMessage`:** o dock envia com `targetOrigin` da página (`src/extension/hostMessaging.ts`).

### Interface (change `ui-design-system`, parcial) e honestidade de features

- **`DESIGN.md`:** paleta neutra com branco como acento, cores só com significado, escala de camadas, regras de acessibilidade e honestidade.
- **Codemod:** 217 classes de matiz decorativa e 270 hex slate/cyan convertidos; 43 `aria-label`.
- **Inspector:** sem análise de IA, os prompts mostram "Indisponível" e a legenda LoRA usa só a descrição real.
- **Removidos:** 5 componentes órfãos (1.083 linhas), 404 linhas de CSS morto, botão "Minimizar" duplicado e animações com bounce.

## 3. Validação ponta a ponta

**Ambiente:** build final (b73ca2c), Chromium 1234 sem janela com a extensão carregada, servidor em 127.0.0.1:3008 sem `GEMINI_API_KEY`.

| Suíte | Resultado |
|---|---|
| `npm run test:e2e-thumbs` (fixture de miniaturas) | 7/7 |
| `npm run test:e2e` (5 sites públicos + upload + ZIP) | "Falhas: nenhuma" |
| `E2E_SITES=wikipedia,youtube,x` com o teste corrigido | 3/3 com pHash válido; aba de busca reversa clicada |

**Por site** (`npm run test:e2e`):

| Site | Captura de texto | Resumo sem IA | Dossiê de imagem | Marcador de dado fabricado | Lens |
|---|---|---|---|---|---|
| Wikipedia | 105 parágrafos | "Nenhuma IA disponível" (honesto) | entidade "Biblioteca Nacional do Brasil", sem IA | não encontrado | ok, sem IA |
| Reddit | vazia, com motivo explícito (verificação anti-robô) | — | sem imagem testável | — | — |
| YouTube | 5 parágrafos | honesto | entidade "Me at the zoo" | não encontrado | ok |
| X | 5 parágrafos | honesto | entidade "NASA" | não encontrado | ok |
| Pinterest | 1 parágrafo | honesto | aviso de título da página | não encontrado | ok |

**Busca reversa por upload:**
- Baidu recebeu a imagem (44.419 bytes).
- TinEye e Lenso pararam na verificação anti-robô ("Um momento…") no Chromium sem janela, como no relatório 15. Com janela visível, os três receberam a imagem naquela rodada.

**ZIP da extensão:** 45 arquivos, nenhum faltando.

**pHash no navegador:** a primeira rodada completa mostrou pHash vazio em todos os sites. Isso vinha do teste, não da extensão.
- **Causa:** o teste procurava a aba "Busca Reversa", mas a 640 px o rótulo é "Busca"; o clique falhava sem aviso (defeito já registrado no relatório 16).
- **Correção:** o teste aceita os dois rótulos e registra erro se não achar a aba.
- **Resultado:** a nova rodada deu pHash válido em Wikipedia (`94c8bcd34191cfe3`, idêntico à medição do commit 2ba6070), YouTube (`a5d627762b7138a4`) e X (`ded5103a2e907778`).

## 4. O que não foi feito ou continua limitado

| Item | Situação | Motivo / próximo passo |
|---|---|---|
| Iframes de anúncio de outra origem | não capturados | exige injeção por frame (`all_frames`) com cuidado para não abrir o dock em cada iframe |
| Canvas do Instagram | não capturado | fora do núcleo definido na spec |
| Reddit sem janela | bloqueado ("You've been blocked") em parte das rodadas | medir com janela visível |
| Tokens `@theme` e Inspector/Dossiê montados uma só vez | não feito | `DESIGN.md` define as regras; a unificação de modais é a próxima etapa da change `ui-design-system` |
| Lens com shadow DOM fechado (RNF-03) | mantido aberto | os testes E2E dependem de atravessar o shadow root; fechar exige outra estratégia de teste |
| `/api/dossier/generate` com schema v2 (task 4.2) e timeline no painel lateral (5.1) | abertos | fora deste ciclo |
| Teste de integração dos endpoints (6.2) | parcial | validado por sondas ao vivo, sem teste automatizado |
| Dependências `express`/`qs` (npm audit moderado) | não atualizadas | atualização de dependências fora deste ciclo |
| CA-04 (IA com chave) e CA-06 (SUS) | não medidos | exigem `GEMINI_API_KEY` e usuários |
| 22 achados restantes do detector de UI | abertos | vários são falsos positivos (classe condicional, comentário com `<img>`) |
| Leitor de tela | não testado | checagem manual pendente |
