## Why

No teste manual de 2026-09-15 o usuário avaliou que a busca de aparições "não ficou legal":
- **Miniaturas da Wikipédia:** as páginas usam miniaturas (`/thumb/.../330px-...`), então o SHA-1 não bate com o arquivo do Commons e nada é encontrado.
- **Resultados perdidos:** a extensão abre TinEye/Baidu/Lenso e insere a imagem no upload, mas nunca lê a página de resultados. Os resultados ficam na tela e não voltam para o dossiê.

Decisão do usuário (AskUserQuestion, 2026-09-15): "jeitinho com você no controle".
- **Quem busca:** o próprio usuário, no navegador dele, resolvendo captchas se aparecerem.
- **Papel da extensão:** só copia, no clique do usuário, os links que estão na página de resultados aberta.
- **O que não se faz:** servidor raspando buscadores e burla de captcha. Os termos de uso gratuito do TinEye e similares são para pessoas (help.tineye.com/article/239).

## What Changes

- **Miniatura da Wikimedia:** uma URL `upload.wikimedia.org/.../thumb/<a>/<ab>/<Arquivo>/<N>px-...` é resolvida para o arquivo `File:<Arquivo>` do Commons pelo nome. A imagem é derivada daquele arquivo por construção da URL. O rótulo é "miniatura gerada pelo Wikimedia a partir deste arquivo".
- **Busca assistida:** um botão do painel de proveniência abre, em abas, Google Lens, TinEye, Yandex e Bing com a URL pública da imagem. O pedido é registrado com um `requestId`, e a busca por upload existente (TinEye/Baidu/Lenso) continua disponível.
- **Importar resultados:**
  - em páginas de resultado desses buscadores, o content script mostra o botão "Nexus: importar resultados";
  - no clique, coleta os links para sites externos visíveis (sem domínios do próprio buscador, sem links de login/ajuda/anúncio, sem duplicatas, até 30);
  - grava no `chrome.storage.local` com o buscador e a URL da página de resultados.
- **Painel:** ouve a importação, acrescenta os links ao campo "Páginas que você encontrou" e mostra quantos vieram de cada buscador.
- **Servidor:**
  - `/api/dossier/track` aceita `userProvidedUrls` como objetos `{url, engine}`;
  - a aparição é marcada `found_via_<engine>` ("Encontrada no TinEye pelo usuário");
  - URLs em string continuam aceitas (`user_provided`).
- **Sem link encontrado:** se a página mudou e nenhum link externo foi encontrado, o botão avisa e nada é importado.

## Impact

- `extension/content.js`: botão de importação nas páginas de resultado.
- `extension/background.js`: pedido de busca assistida.
- `src/services/dossier/wikimediaCommonsService.ts`, `reverseIntelligenceEngine.ts`, `src/types/dossier.ts`, `dossierLabels.ts`, `server.ts`.
- `src/components/dossier/DossierSidePanel.tsx`.
- Testes: `tests/wikimedia-commons.test.ts`, `tests/dossier-endpoints.test.ts`, regras puras de extração de links em `extension/searchResultLinks.js` com teste Node, e fixture E2E `tests/e2e/result-import-fixture.mjs`.
