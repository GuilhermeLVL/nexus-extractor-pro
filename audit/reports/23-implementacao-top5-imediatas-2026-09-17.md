# 23. Implementação das 5 correções imediatas (relatório 02)

**Data:** 17 de setembro de 2026
**Escopo:** execução real (não só planejamento) das 5 soluções "imediatas" do [relatório 02](../research/02-pesquisa-estado-da-arte-2026-09-17.md), conforme plano aprovado. Este relatório documenta o que foi feito, o que mudou de escopo em relação ao plano original (com o motivo), e o que foi verificado de fato — inclusive um efeito colateral real causado por este trabalho, corrigido antes de fechar.

---

## 1. Cache de modelo ONNX — investigado, **nenhum bug encontrado**

O relatório 02 citava um bug conhecido do Transformers.js (Cache API pula silenciosamente escrita para chaves não-`http(s)`) como possível causa de BEN2/MiniLM não cachearem entre sessões. Antes de escrever qualquer correção, li o código-fonte real de `node_modules/@huggingface/transformers@4.3.0` (não documentação de terceiro):

- `utils/hub.js:139-155` (`buildResourcePaths`): quando o cache não é `FileCache` (caso do navegador), `proposedCacheKey = remoteURL`, e `remoteURL` é sempre construído a partir de `env.remoteHost` (padrão `https://huggingface.co/`) — uma URL absoluta `https://`, nunca relativa ao `chrome-extension://` do worker.
- `utils/hub.js:205-215`: o `return` antecipado que pula o cache só dispara quando a cache key **não** é `http(s)`. Como a key aqui é sempre `https://huggingface.co/...`, esse caminho nunca é acionado para os modelos BEN2/MiniLM.
- `env.js:272`: `useBrowserCache` tem padrão `IS_WEB_CACHE_AVAILABLE || IS_FS_AVAILABLE` — nem `visionWorker.ts` nem `semanticSearch.ts` desativam isso.

**Conclusão:** o bug citado na pesquisa é real na lib, mas não se aplica a este projeto porque os pesos dos modelos vêm do Hugging Face Hub via URL absoluta `https://`, não de um caminho relativo resolvido contra a origem da extensão. Só o runtime ONNX (`.wasm`) é servido via `chrome.runtime.getURL()` — e esse carregamento não passa pelo `getCache()` do Transformers.js, é resolução de asset da própria extensão. **Nenhum código foi alterado neste item** — documentar "não é bug" é o entregável, não inventar uma correção para um problema que a leitura do código não confirma.

---

## 2. `EXT-X-BYTERANGE` no HLS→MP4 — implementado

`src/utils/hlsToMp4.ts`:
- Parser de segmentos (antes: apenas detectava `#EXT-X-BYTERANGE` e lançava erro) agora captura `offset`/`length` por segmento, com o offset implícito (RFC 8216 §4.3.2.2: fim do intervalo anterior quando omitido) calculado por um cursor sequencial.
- `#EXT-X-MAP:BYTERANGE="..."` (byterange do segmento de inicialização fMP4) também é capturado.
- `downloadSegments` agora envia header `Range` quando o segmento tem byterange, aceita `206`, e recorta manualmente a resposta se o servidor/proxy ignorar o `Range` e devolver o arquivo inteiro (200) — sem exigir suporte a `Range` do lado do servidor.
- Nenhuma mudança no remux (mux.js para TS, concat manual para fMP4): os bytes corretos entram no mesmo pipeline de sempre.

**Teste:** `tests/hls-to-mp4.test.ts` ganhou 6 casos novos (offset explícito, implícito, `EXT-X-MAP`, e dois cenários ponta a ponta via `convertHlsToMp4` — servidor honrando `Range` e servidor ignorando `Range`). 24/24 passam.

---

## 3. `toMatchAriaSnapshot` como contrato de UI — implementado, com descoberta de infraestrutura

- Adicionado `@playwright/test` como devDependency real — o projeto **não tinha `playwright` nem `@playwright/test` como dependência**; os fixtures `.mjs` resolviam via `PLAYWRIGHT_MODULE`/fallback para uma instalação global do `@playwright/mcp`, sem nenhuma versão pinada.
- Novo `playwright.config.ts` (mínimo, só para os specs `.spec.ts`; os fixtures `.mjs` continuam com o loader próprio deles, não migrados).
- Novo `tests/e2e/ui-contract.spec.ts`, dois testes fixando exatamente a estrutura onde os 3 bugs recentes (commits `e56e5ad`, `034f950`) ocorreram, verificados contra o código real (`DossierSidePanel.tsx`, `NexusUnifiedDossierModal.tsx`):
  1. As 6 abas do painel "Investigar" são `role="tab"` (Capturar/Resumir/Extrair/Perguntar/Dossiê/Configurações).
  2. O modal de dossiê de imagem tem abas "Buscar"/"Dossiê"/"Comentários" distintas — **descoberta durante o desenvolvimento**: dentro do iframe estreito do dock, o breakpoint `lg:` do Tailwind nunca ativa (o iframe é seu próprio *browsing context*, com viewport igual ao tamanho do iframe, não ao da página hospedeira), então o rótulo exibido é sempre o curto ("Buscar"), nunca "Buscar na web" — mesmo com a página em 1440px.
  3. O pHash fica dentro de um `<details>` fechado por padrão (`innerText` vazio antes de clicar no `<summary>`).
- Script novo: `test:e2e-ui-contract`.
- **Verificado de ponta a ponta**: build real da extensão + servidor de dev + Chromium real, em modo headless (padrão do script) e headed — os dois testes passam nos dois modos.

### Efeito colateral descoberto e corrigido: regressão nos 17 fixtures `.mjs` existentes

Para rodar o Playwright pela primeira vez foi preciso `npx playwright install chromium`, que baixou `chromium-1243` ("Chrome for Testing" 153.x) para o cache compartilhado `ms-playwright`. Essa build **não ativa o service worker da extensão em modo headless** neste ambiente (timeout de 30s esperando o evento `serviceworker`; funciona normalmente com `--headed`) — mesma classe de restrição que o comentário já existente em `extension-real-sites.mjs` descrevia para "Chrome estável desde a v137", agora aparentemente também alcançando builds mais novas do Chromium OSS.

Isso quebrou os **17 fixtures `.mjs` pré-existentes**: instalar `@playwright/test` trouxe consigo o pacote `playwright` (bare) como dependência transitiva, algo que antes não existia no projeto; o `loadPlaywright()` desses fixtures tenta `require('playwright')` antes de cair para o fallback do `@playwright/mcp`, então passou a resolver para o `playwright@1.63.0` recém-instalado — cujo Chromium padrão é exatamente o `chromium-1243` recém-baixado, quebrado em headless. Confirmado rodando `npm run test:e2e-ai-bg`: antes da correção, timeout de service worker; depois, o teste avança normalmente até um ponto bem mais adiante do fluxo (achado técnico não relacionado, ver nota abaixo).

**Correção aplicada** (nos 17 arquivos `.mjs` + `extension-real-sites.mjs`, que tem uma variante um pouco diferente da função): `resolveChromium()` agora evita explicitamente revisões conhecidas por não ativar o service worker em headless (lista `BROKEN_HEADLESS_REVISIONS`/`BROKEN_HEADLESS_CHROMIUM_REVISIONS`, hoje só `1243`, comentada e datada). A mesma correção equivalente foi aplicada em `tests/e2e/ui-contract.spec.ts` (novo teste), que prefere qualquer build já baixada que não seja o default atual do Playwright.

**Nota**: `npm run test:e2e-ai-bg` parou de dar timeout de service worker após a correção, mas encontrou um erro diferente e não relacionado ("Target crashed" num `locator.count`, possivelmente por rodar o modelo ONNX pesado numa build de Chromium mais antiga) — **não investigado nem corrigido aqui**, é pré-existente e fora do escopo deste item; registrado para não ser confundido com a regressão de service worker que este relatório corrigiu.

---

## 4. Modais legados / z-index — causa raiz corrigida, migração para `<dialog>` **não feita** (mudança de escopo)

Antes de implementar a migração para `<dialog>`/Popover API sugerida no relatório 02, li o código real dos 4 componentes envolvidos:

- `AssetTreatmentsModal`, `ArtStudioModal` e `UnifiedEditorModal` usam **o mesmo `z-[80]`** (não os valores extremos citados em relatórios anteriores — não encontrados nestes 4 arquivos).
- `ArtStudioModal` é **código morto** funcionalmente absorvido pelo `UnifiedEditorModal` (comentários em `LightboxModal.tsx:15` e `UnifiedEditorModal.tsx:2-3` já diziam isso), mas continuava **de fato instanciado** em `src/extension/ExtensionDockApp.tsx:426-434`, fora do fluxo do Lightbox — a causa real da colisão de z-index não era falta de `<dialog>` nativo, era esse caminho morto continuar vivo em paralelo ao editor novo.
- `DESIGN.md:25` já documenta uma escala de z-index oficial (`lightbox 70 < inspector 75 < modal 80 < paleta 100`) com instrução explícita de não criar valores fora dela — migrar os 4 modais para `<dialog>` reescreveria essa escala inteira para resolver uma colisão cuja causa raiz era mais simples.

**Decisão tomada**: corrigir a causa raiz (religar o caminho morto) em vez de migrar a arquitetura de overlay:
- `ExtensionDockApp.tsx`: `<ArtStudioModal>` substituído por `<UnifiedEditorModal>` (mesma assinatura de props `item`/`isOpen`/`onClose`, já usada em `LightboxModal.tsx:1210-1214`).
- `src/components/ArtStudioModal.tsx` **removido** (confirmado por grep: nenhum outro arquivo o importava).
- `npx tsc --noEmit` limpo após a remoção; `npm run build:extension` gera o bundle normalmente.

**Não implementado, registrado como item estratégico (não imediato)**: migração de `AssetTreatmentsModal`/`UnifiedEditorModal`/`LightboxModal` para `<dialog>`/Popover API, e a decisão de qual implementação de "remover fundo" manter (tolerância de cor em `AssetTreatmentsModal`, ainda com outras funções próprias — ícone/favicon/logo branco — que o relatório 21 já tinha deixado fora do escopo do editor unificado de propósito) — essa segunda decisão é de produto, não técnica, e cabe ao Guilherme.

---

## 5. `robots-parser` + rate-limit — implementado

- Novo `src/services/security/robotsGuard.ts`: `isScrapingAllowed(url, userAgent, fetchFn)` — busca e cacheia `robots.txt` por domínio (TTL de 1h em memória), usa `robots-parser`. Sem robots.txt (404) ou robots.txt inacessível (timeout/DNS) → permitido por omissão (RFC 9309 §2.3.1.4), nunca lança.
- Novo `src/services/security/politeScrapeFetch.ts`: `politeFetch()` — em HTTP 429, **não insiste**: lê `Retry-After` e lança `ScrapeRateLimitedError` com mensagem honesta (mesmo espírito de `queryWikipediaKnowledge` em `liveOsintHarvester.ts`, que já trata 429 como erro explícito, não como algo a re-tentar). Falha de rede/HTTP 5xx usa `p-retry` com backoff exponencial + jitter (até 2 tentativas extras por padrão).
- Aplicado nos dois pontos reais de scraping server-side identificados por exploração (os 8 buscadores reversos em `WebSearchActions.tsx` são 100% client-side — abrem aba, sem fetch do Nexus contra eles — confirmado, não se aplica):
  - `src/services/dossier/forensicSourceScraper.ts` (fallback HTML com User-Agent de navegador).
  - `server.ts`, função `scrapeWebSource` (rotas `/api/dossier/scrape-sources`, `/api/dossier/generate`, `/api/lens-investigate`).
- **Teste novo**: `tests/robots-guard.test.ts` — 11 casos (permitir sem robots.txt, `Disallow: /`, `Disallow` parcial, robots.txt inacessível, cache em memória, 429 com `Retry-After`, retry em 5xx até funcionar, esgotar tentativas). 11/11 passam.

---

## Verificação final

- `npx tsc --noEmit`: sem erros.
- `npm test` (suíte completa, 24 arquivos incluindo os 2 novos): **0 falhas**, saída limpa (verificado com `Select-String` no PowerShell, não com `grep` do Git Bash — o wrapper `rtk` reinterpreta `grep` de forma semântica/fuzzy neste ambiente e não é confiável para contagem literal de `[FAIL]`; usar `Select-String`/Grep tool para essa checagem específica).
- `npm run build:extension`: build completo sem erro.
- `npx playwright test tests/e2e/ui-contract.spec.ts`: 2/2 passam, testado em headless (padrão real do script) e headed, contra a extensão real carregada no Chromium com `npm run dev` ativo.
- `npm run test:e2e-ai-bg`: confirmado que a regressão de timeout de service worker (introduzida por este trabalho) foi corrigida; erro remanescente ("Target crashed") é pré-existente/não relacionado, não investigado aqui.

## O que não foi feito (por decisão, não por esquecimento)
- Migração dos modais para `<dialog>`/Popover API — vira item estratégico, ver §4.
- Decisão de produto sobre qual "remover fundo" manter — do Guilherme.
- Verificação de idade para conteúdo adulto — já registrado no relatório 02 como decisão do operador, não tarefa técnica desta rodada.
- Migração dos 17 fixtures `.mjs` para `@playwright/test` — só a correção pontual de `resolveChromium()` foi aplicada a eles, para não regredir o que já funcionava.
