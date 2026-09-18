# 22. Auditoria técnica — atualização (IA embarcada, editor unificado, dossiê)

**Data:** 17 de setembro de 2026
**Branch:** `feat/dossier-automation-engine`
**Commit auditado (HEAD):** `b837840` — `feat(ia): remocao de fundo por IA (BEN2) e busca semantica no dock` (2026-09-17 12:22:51 -0300)
**Árvore de trabalho:** limpa no momento da auditoria (`git status --porcelain` vazio)
**Escopo:** esta é uma atualização, não uma auditoria do zero. O projeto já tem 21 relatórios em `audit/reports/` e uma matriz viva em `audit/traceability.md` (última atualização 2026-09-14/15). Este relatório (a) reverifica no código atual os achados P1 ainda abertos do [relatório 11](11-prioritized-findings.md), (b) audita o que mudou desde o [relatório 21](21-editor-unificado-plano-2026-09-15.md) e nunca foi coberto por nenhum relatório: a IA embarcada (remoção de fundo por ONNX, busca semântica) e a expansão do dossiê para 8 buscadores reversos. Para o inventário completo original e a arquitetura de captura, ver relatórios [01](01-repository-overview.md), [02](02-feature-inventory.md) e [04](04-functional-audit.md) — não repetidos aqui.

---

## 1. Resumo executivo

O Nexus Extractor Pro é uma extensão de navegador (Manifest V3) para extração universal de mídia de páginas web — vídeo, imagem, texto e, de forma limitada, comentários —, com um segundo eixo de produto voltado a investigação forense/OSINT (dossiê de proveniência, busca reversa de imagem, arquivo da Wayback). Desde o relatório 21 (15/09), dois blocos de trabalho relevantes entraram no projeto:

Primeiro, o editor de imagem foi de fato unificado como planejado: as três fases descritas no relatório 21 (ajustes com intensidade, máscara local por pincel, camadas de conteúdo) foram implementadas em `UnifiedEditorModal.tsx` (commits `29e9266`, `5c684a7`, `fa9e907`). A consolidação, porém, é parcial — ver §5.1.

Segundo, o projeto ganhou IA embarcada de verdade, rodando 100% no cliente: remoção de fundo por segmentação (modelo ONNX BEN2) via Web Worker, e busca semântica local sobre os itens capturados via embeddings MiniLM (`@huggingface/transformers`, `Xenova/all-MiniLM-L6-v2`). Isso cumpre o requisito do produto de "machine learning sem chamada de rede em inferência" citado no histórico do projeto, mas é código novo, ainda sem nenhuma linha de evidência de teste ou auditoria — ver §5.2.

O dossiê ganhou um único botão "Buscar em todos" que agora cobre 8 buscadores reversos de imagem (6 por link direto, 2 por upload assistido), ampliado de uma versão anterior com 4+3. Os padrões estruturais já documentados nos relatórios anteriores — monólito do Dock, ausência de robots.txt/rate-limit para scraping de terceiros, User-Agent forjado sem aviso de conformidade — continuam presentes e não foram escopo de nenhuma correção neste período.

---

## 2. Arquitetura atual (snapshot)

- **Extensão MV3** (`extension/manifest.json`): `host_permissions: ["<all_urls>"]`, content script (`content.js`, `mediaUrlRules.js`, `videoControls.js`, `searchResultLinks.js`) injetado em `<all_urls>` com `all_frames: true`; `background.js` como service worker; `side_panel.default_path: "dock.html"`. CSP inclui `'wasm-unsafe-eval'` — necessário para o runtime ONNX rodar dentro da extensão.
- **Mensageria**: `background.js` despacha para os content scripts via `chrome.tabs.sendMessage` (toggle do dock, Nexus Lens); o Dock (`NexusExtractorDock.tsx`, injetado como iframe/side panel) fala com a página hospedeira por `window.postMessage`, não por `chrome.runtime` direto, porque roda em contexto de iframe.
- **Build**: `vite.extension.config.ts` gera chunks com nome estável (`assets/chunk-[name].js`, sem hash) e `emptyOutDir: false`, então `extension/assets/` acumula artefatos entre builds. Os modelos ONNX (Transformers.js + `ort-wasm-simd-threaded.*.wasm`, ~25,6 MB no maior arquivo) são empacotados dentro da extensão, não carregados de CDN — exigido pela CSP de uma extensão MV3, mas com custo direto de tamanho do pacote (ver §6, FIND-08 do relatório 11 sobre bundle).
- **IA embarcada**: `src/services/ai/visionService.ts` delega para `src/workers/visionWorker.ts` (Web Worker ES module) que roda `pipeline('background-removal', 'onnx-community/BEN2-ONNX')`; `src/services/ai/semanticSearch.ts` roda `pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', {dtype:'q8'})` com cache de embeddings em memória (limite de 500 itens) e ranking por similaridade de cosseno. Ambos forçam `numThreads=1` e resolvem os `.wasm` via `chrome.runtime.getURL('assets/')`.
- **Dossiê**: `src/services/dossier/` (motor de "inteligência reversa", scraper forense, integração Wayback/Wikimedia) + `src/components/dossier/` (painel lateral, `WebSearchActions.tsx` para os 8 buscadores).

---

## 3. Inventário de funcionalidades — o que mudou desde `traceability.md` (14–15/09)

| Funcionalidade | Status em 14–15/09 | Status agora | Evidência |
|---|---|---|---|
| Remoção de fundo por IA | Não existia | **Novo, não auditado** | `visionWorker.ts:49` (modelo BEN2), sem teste E2E dedicado além de `tests/e2e/ai-background-removal-fixture.mjs` (verifica só o caminho feliz) |
| Busca semântica local | `traceability.md:125` listava "Busca semântica por vetores" como **FE** (fora de escopo) | **Implementada** — deixou de ser FE | `semanticSearch.ts:1-87` |
| "Buscar em todos" (dossiê) | 6 por link direto + 3 por upload (`traceability.md:97`, relatório 15 §1) | **6 por link direto + 2 por upload = 8**, Baidu/Lenso confirmados, TinEye migrou de upload para os dois modos conforme a URL ser http(s) | `WebSearchActions.tsx:6-9,52-69,141`; commits `c0b8a4f`, `5076ed9` |
| Editor de imagem (pintura/corte/ajustes/remover fundo) | 4 modais separados (relatório 21 §1) | **Consolidado em `UnifiedEditorModal.tsx`, mas parcialmente** — ver §5.1 | `UnifiedEditorModal.tsx:2-14` |
| E2E de sites reais — legendas, papel ARIA, `<details>`, aba certa | Falhas registradas (relatório 16, `traceability.md`) | 3 rodadas de correção aplicadas (`e56e5ad`, `034f950`) | `audit/evidence/e2e/results.json` atualizado em `9e75e52` |

As demais linhas da matriz (captura de imagem/vídeo, shadow DOM, iframes, HLS, dedupe pHash, dossiê v1, etc.) não têm evidência de mudança neste período e permanecem como documentado em `traceability.md`.

---

## 4. Diagnóstico de problemas

### 4.1 Reverificação dos achados P1 do relatório 11

| Achado | Status no relatório 11 (13/09) | Status verificado agora (17/09) |
|---|---|---|
| **FIND-01** Monólito `NexusExtractorDock.tsx` (2.711 linhas) | Aberto | **Ainda aberto — piorou.** Hoje tem **2.976 linhas** (medido com `wc -l`); nenhuma extração para subcomponentes ocorreu neste período. |
| **FIND-02** Guerra de z-index / modais duplicados | Aberto | **Parcialmente resolvido, com regressão nova.** Dentro de `LightboxModal.tsx`, `ArtStudioModal` e `ArtConverterModal` foram de fato removidos e substituídos pelo editor unificado (comentário no próprio código, `LightboxModal.tsx:15`: "ArtStudioModal e ArtConverterModal foram absorvidos pelo UnifiedEditorModal"). **Mas** `AssetTreatmentsModal` continua montado dentro de `LightboxModal.tsx:1230` **e** sua funcionalidade de remover fundo foi duplicada dentro do `UnifiedEditorModal` (comentário `UnifiedEditorModal.tsx:2-3`) — ou seja, remover fundo hoje existe em dois lugares com implementações potencialmente divergentes. Além disso, `src/extension/ExtensionDockApp.tsx:428` monta `<ArtStudioModal>` **diretamente na raiz do app**, fora do `LightboxModal` — a consolidação não cobriu esse caminho, então o `ArtStudioModal` legado continua vivo e acessível em paralelo ao editor novo. |
| **FIND-03** Escape não fecha o modal do dossiê | Aberto | **Não verificado nesta rodada** (exigiria teste interativo no navegador, fora do escopo desta leitura de código). Não encontrada evidência no código de um listener corrigido especificamente para esse caso; tratar como ainda aberto até confirmação com teste. |
| **FIND-04** `/api/dossier/vectorize` com pseudo-hash simulado (`server.ts:1098-1118`) | Aberto | **Não verificado nesta rodada** — fora do escopo da leitura feita (frontend/extensão); recomenda-se conferência direta em `server.ts` antes de fechar. |
| **FIND-07** Desvio de escopo (módulo de citações/ABNT) | Aberto | **Não verificado nesta rodada.** |

### 4.2 Achados novos desta auditoria

1. **Duplicação manual da lógica de adapters por site.** A extração especializada por plataforma (Twitter/X, YouTube, Reddit, Instagram, Facebook, Pinterest, Pornhub, OnlyFans) existe em dois lugares que precisam ser mantidos manualmente em sincronia: `socialAndMediaPlatformAdapters.ts:48-98` e `content.js:1936-2111` (comentário no próprio código chama isso de "espelhado"). Risco: uma correção feita num lugar e esquecida no outro gera comportamento divergente entre o modo extensão e o modo simulador web.

2. **Sem robots.txt e sem rate-limit para os buscadores reversos.** Nenhuma checagem de `robots.txt` existe no projeto (confirmado por busca no código). Rate-limit com tratamento explícito de HTTP 429 só existe para a Wikipedia (`liveOsintHarvester.ts:152-201`); os 8 buscadores de imagem reversa e o scraping de páginas-fonte não têm proteção equivalente.

3. **User-Agent forjado sem aviso de conformidade.** `forensicSourceScraper.ts:207` envia um User-Agent de navegador desktop real ao raspar páginas-fonte arbitrárias no fallback HTML (a chamada primária à API JSON do Reddit se identifica honestamente como `NexusExtractorOSINT/2.0`, `forensicSourceScraper.ts:159`). É uma técnica deliberada de evasão de bloqueio anti-bot sem nenhum comentário de conformidade com termos de uso associado.

4. **Adapters de conteúdo adulto sem controle de idade.** Os adapters para Pornhub e OnlyFans não têm nenhuma verificação de idade ou aviso no código. O único guardrail ético explícito encontrado no repositório é a exclusão deliberada de mecanismos de reconhecimento facial (PimEyes/FaceCheck), citada na mensagem do commit `c0b8a4f`.

5. **Janela residual de DNS rebinding, já documentada e aceita como limitação conhecida.** `urlGuard.ts:7`: "a resolução DNS é feita antes da conexão (janela de DNS rebinding)". Não é um achado novo escondido — está comentado no próprio código —, mas segue sem mitigação (ex.: pinning do IP resolvido na conexão real).

6. **`EXT-X-BYTERANGE` não suportado na conversão HLS→MP4.** `hlsToMp4.ts:124-126` lança erro explícito e nomeado (`HlsConversionError('BYTERANGE', ...)`) em vez de falhar silenciosamente — comportamento correto de honestidade de erro, mas é uma lacuna de cobertura real para streams que usam esse recurso (comum em CDNs que otimizam segmentação).

7. **Padrão recorrente de fragilidade no contrato de UI dos testes E2E.** As três correções mais recentes (`e56e5ad`, `034f950`) resolveram, em sequência: papel ARIA incorreto assumido pelo teste (`role="button"` vs `role="tab"` real, com timeout engolido por um `.catch(() => {})` silencioso), leitura de conteúdo dentro de um `<details>` fechado (texto vazio até clicar no `<summary>`), e leitura da aba errada. Os três são sintomas do mesmo problema: não há um contrato de UI documentado (nomes de role, estrutura de disclosure, mapeamento aba→conteúdo) que testes e implementação possam checar contra uma fonte única — cada correção foi reativa, descoberta rodando o teste contra o site real.

8. **IA embarcada nova sem evidência de auditoria.** Remoção de fundo (BEN2) e busca semântica (MiniLM) são funcionalidades inteiras, rodando modelo de rede neural local, sem nenhuma linha em `audit/traceability.md`, sem métrica de qualidade (precisão da segmentação, latência real por imagem, relevância do ranking semântico) e com cobertura de teste limitada a um fixture de caminho feliz (`ai-background-removal-fixture.mjs`). Não há teste equivalente para `semanticSearch.ts`.

---

## 5. Recomendações imediatas

Ordenadas por esforço estimado, não por severidade (a severidade already está clara acima):

1. **Decidir o destino do `ArtStudioModal` legado em `ExtensionDockApp.tsx:426-434`.** Ou ele é removido e o fluxo passa a abrir sempre o `UnifiedEditorModal`, ou fica documentado como caminho intencionalmente separado (e por quê). Hoje é ambiguidade não declarada — dois editores de "pintura" coexistindo.
2. **Escolher uma única implementação de "remover fundo".** Hoje existe em `AssetTreatmentsModal` (legado, ainda montado em `LightboxModal.tsx:1230`) e dentro do `UnifiedEditorModal`. Manter as duas é risco de comportamento divergente e trabalho de manutenção duplicado.
3. **Unificar os dois lugares que despacham adapters por site** (`socialAndMediaPlatformAdapters.ts` e `content.js`) num único módulo importado pelos dois modos de execução, ou documentar explicitamente o processo manual de sincronia entre eles.
4. **Adicionar ao menos um teste de regressão para `semanticSearch.ts`** (query conhecida → ranking esperado) antes que a funcionalidade acumule mais uso sem cobertura.
5. **Adicionar rate-limit/backoff para os buscadores reversos**, no mesmo padrão já usado para a Wikipedia (`liveOsintHarvester.ts`).

---

## 6. Lacunas identificadas (insumo para pesquisa de estado da arte)

Estas são lacunas estruturais, não bugs pontuais — ficam registradas aqui para orientar a próxima etapa (pesquisa de soluções de mercado/estado da arte), sem inventar solução nesta auditoria:

- **Sem pipeline de áudio dedicado.** Áudio é hoje um subproduto da captura de vídeo; não há extração/transcrição de áudio isolado.
- **Extração de comentários estruturados praticamente restrita ao Reddit.** Outros sites dependem de regex genérico sobre classes CSS comuns (`comment-body`/`comment-text`), sem estrutura garantida.
- **Nenhuma camada de consentimento/robots.txt** em nenhum ponto do pipeline de scraping (extração de página-fonte, dossiê, buscadores reversos).
- **Tamanho do pacote da extensão** cresceu com os modelos ONNX embutidos (maior arquivo `.wasm` ~25,6 MB) — não medido nesta auditoria o tamanho final do `.crx`/pasta de extensão publicada, mas é o tipo de crescimento que o FIND-08 do relatório 11 já sinalizava antes mesmo dessa adição.
- **Cobertura de teste da IA embarcada** (segmentação e busca semântica) é essencialmente zero além do caminho feliz.

---

## 7. O que não foi medido / não foi verificado nesta auditoria

Por integridade: esta auditoria foi feita por leitura de código e histórico de commits, sem rodar a extensão num navegador real. Não foram verificados nesta rodada:
- FIND-03 (Escape no modal do dossiê) e FIND-04 (pseudo-hash em `server.ts`) do relatório 11 — precisam de reteste direto, não apenas leitura de código.
- Tamanho real do pacote publicado da extensão.
- Qualidade real da segmentação BEN2 e da relevância dos resultados de busca semântica (nenhuma métrica quantitativa existe hoje para nenhuma das duas).
- Se o padrão de fragilidade nos testes E2E (item 7 de §4.2) tem outras ocorrências ainda não descobertas em sites não cobertos pelo fixture atual.
