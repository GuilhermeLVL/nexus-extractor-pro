## ADDED Requirements

### Requirement: Miniatura da Wikimedia resolvida para o arquivo do Commons
Quando a URL da imagem for uma miniatura do Wikimedia (`upload.wikimedia.org/<projeto>/<wiki>/thumb/<a>/<ab>/<arquivo>/<largura>px-<arquivo>`), o sistema SHALL identificar o arquivo `File:<arquivo>` do Wikimedia Commons pelo nome extraído da URL, registrar a página do arquivo, a data do envio original e os artigos que o usam, e SHALL rotular a correspondência como "miniatura gerada pelo Wikimedia a partir deste arquivo". O sistema SHALL NOT exigir SHA-1 idêntico nesse caso.

#### Scenario: Foto de artigo da Wikipédia
- **WHEN** o usuário rastreia `https://upload.wikimedia.org/wikipedia/commons/thumb/a/a8/NASA-Apollo8-Dec24-Earthrise.jpg/330px-NASA-Apollo8-Dec24-Earthrise.jpg`
- **THEN** o dossiê SHALL listar `https://commons.wikimedia.org/wiki/File:NASA-Apollo8-Dec24-Earthrise.jpg` com a data do envio original e os artigos que usam o arquivo

### Requirement: Importação assistida de resultados de buscadores
Em páginas de resultado do Google Lens, TinEye, Yandex e Bing abertas no navegador do usuário, a extensão SHALL oferecer o botão "Nexus: importar resultados" e SHALL coletar links somente quando o usuário clicar. A coleta SHALL incluir apenas links http/https para domínios diferentes do buscador e de seus serviços auxiliares, sem duplicatas, limitada a 30. A extensão SHALL NOT coletar automaticamente sem clique, SHALL NOT enviar consultas aos buscadores a partir do servidor e SHALL NOT tentar contornar verificações anti-robô.

#### Scenario: Usuário importa resultados do TinEye
- **WHEN** o usuário clica em "Nexus: importar resultados" numa página de resultados do TinEye com links para sites externos
- **THEN** a extensão SHALL gravar os links externos com o buscador `tineye` e o painel de proveniência SHALL acrescentá-los às páginas encontradas

#### Scenario: Página de resultados sem links externos
- **WHEN** o usuário clica em importar e nenhum link externo é encontrado
- **THEN** a extensão SHALL avisar "nenhum link externo encontrado nesta página" e SHALL NOT gravar importação vazia

### Requirement: Origem da aparição informada pelo buscador
O endpoint `/api/dossier/track` SHALL aceitar `userProvidedUrls` como strings ou objetos `{url, engine}` com `engine` em `google_lens`, `tineye`, `yandex`, `bing`, `baidu` ou `lenso`. Aparições vindas desses objetos SHALL ser marcadas com a fonte `found_via_<engine>` e rotuladas "Encontrada no <buscador> pelo usuário". Strings SHALL continuar marcadas como `user_provided`.

#### Scenario: Link importado do Google Lens
- **WHEN** o painel envia `{url: "https://site.exemplo/post", engine: "google_lens"}`
- **THEN** a aparição SHALL ter fonte `found_via_google_lens` e rótulo "Encontrada no Google Lens pelo usuário"
