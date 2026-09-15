# reverse-web-intelligence-engine Specification

## Purpose
TBD - created by archiving change dossier-intelligence-engine. Update Purpose after archive.
## Requirements
### Requirement: Rastreamento de Aparições via Busca Reversa Multi-Fonte
O sistema SHALL integrar apenas adaptadores de uso automatizado permitido para localizar páginas públicas onde uma imagem ocorre: Wikimedia Commons (gratuito, sem chave), Google Lens via SerpApi (quando `SERPAPI_KEY` estiver configurada) e Google Cloud Vision Web Detection (quando `GOOGLE_VISION_API_KEY` estiver configurada). O sistema SHALL NOT consultar automaticamente sites de busca reversa cujo uso gratuito é restrito a pessoas (TinEye, Yandex, Bing); esses buscadores SHALL aparecer apenas como links para o usuário abrir no próprio navegador.

#### Scenario: Rastreamento de imagem com ocorrências na web
- **WHEN** o cliente submete a URL de uma imagem para o endpoint `/api/dossier/track`
- **THEN** o sistema SHALL consultar os adaptadores disponíveis e retornar uma lista unificada de URLs, sem duplicatas, cada uma com seu tipo de correspondência e a fonte que a encontrou

#### Scenario: Provedor sem chave ou indisponível
- **WHEN** um adaptador não tem chave configurada, esgotou a cota ou falhou
- **THEN** o sistema SHALL registrar o motivo em `unverifiedOrUnavailable` e SHALL NOT inventar aparições

### Requirement: Descoberta de Data de Origem e Histórico Arquivado
O sistema SHALL consultar a API CDX da Wayback Machine (`web.archive.org/cdx/search/cdx`) e os cabeçalhos das URLs de origem para determinar a data mais antiga em que o ativo esteve publicamente disponível na web.

#### Scenario: Consulta de primeira aparição na Wayback Machine
- **WHEN** uma URL de ativo ou página web é analisada para proveniência
- **THEN** o sistema SHALL consultar o índice CDX do Internet Archive e, havendo snapshots, registrar o timestamp mais antigo como marco temporal verificado de circulação.

### Requirement: Pipeline de Extração Multimodal (Imagem, Texto e Vídeo)
O sistema SHALL suportar a ingestão de múltiplos tipos de mídia, extraindo keyframes de vídeos e sentenças canônicas de textos para alimentar o motor de busca reversa.

#### Scenario: Rastreamento a partir de vídeo ou trecho textual
- **WHEN** o usuário submete um arquivo ou link de vídeo
- **THEN** o sistema SHALL extrair quadros-chave significativos do vídeo e submeter os frames ao rastreador reverso de imagens para identificar publicações originais e republicações.

### Requirement: Arquivo idêntico no Wikimedia Commons
O sistema SHALL calcular o SHA-1 dos bytes da imagem baixada e consultar a API do Wikimedia Commons (`list=allimages&aisha1=`). Havendo arquivo idêntico, SHALL registrar a página do arquivo e a data de envio ao Commons com o nível `commons_upload`, e SHALL listar como `exact_image` os artigos (namespace 0) de wikis que usam o arquivo, limitado a 50 por consulta. As requisições SHALL ser feitas em série, com User-Agent descritivo que identifica a aplicação e um contato, e SHALL NOT copiar o User-Agent de um navegador.

#### Scenario: Imagem idêntica a um arquivo do Commons
- **WHEN** os bytes da imagem têm o mesmo SHA-1 de um arquivo do Wikimedia Commons
- **THEN** o dossiê SHALL mostrar a página do arquivo com a data de envio rotulada "Enviado ao Wikimedia Commons (prova o envio deste arquivo, não a criação da imagem)" e os artigos que usam o arquivo como aparições `exact_image`

#### Scenario: Imagem sem correspondência no Commons
- **WHEN** nenhum arquivo do Commons tem o mesmo SHA-1
- **THEN** o sistema SHALL NOT registrar aparições do Commons e SHALL NOT tratar a ausência como erro

### Requirement: Cota gratuita do SerpApi
Com `SERPAPI_KEY` configurada, o sistema SHALL consultar a Account API do SerpApi (que não consome busca) antes de chamar o Google Lens, SHALL NOT chamar o Lens quando `total_searches_left` for 0 e SHALL informar as buscas restantes no dossiê. O sistema SHALL reutilizar o resultado do Lens para a mesma URL de imagem durante a execução do servidor, sem gastar nova busca.

#### Scenario: Cota esgotada
- **WHEN** a Account API informa `total_searches_left` igual a 0
- **THEN** o sistema SHALL registrar "cota gratuita do SerpApi esgotada" em `unverifiedOrUnavailable` e SHALL NOT chamar a busca do Lens

#### Scenario: Mesma imagem consultada duas vezes
- **WHEN** a mesma URL de imagem é rastreada de novo com o servidor em execução
- **THEN** o sistema SHALL reutilizar o resultado anterior do Lens e SHALL NOT fazer nova chamada de busca ao SerpApi

### Requirement: Busca manual assistida
O dossiê SHALL oferecer links para o usuário abrir a busca reversa da imagem no Google Lens, TinEye, Yandex e Bing no próprio navegador. O endpoint `/api/dossier/track` SHALL aceitar `userProvidedUrls` (até 20 URLs http/https), enriquecê-las com raspagem e Internet Archive e marcá-las com a fonte "informada pelo usuário", sem tratá-las como resultado de busca automática.

#### Scenario: Usuário cola uma página encontrada no TinEye
- **WHEN** o usuário envia uma URL encontrada manualmente no campo de páginas informadas
- **THEN** o dossiê SHALL listar a URL com o rótulo "Informada pelo usuário", com a data e a captura do Internet Archive quando existirem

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

### Requirement: Links importados limpos e restritos a páginas
A importação de resultados SHALL remover parâmetros de rastreamento (`utm_*`, `yclid`, `fbclid`, `gclid`) das URLs, SHALL descartar URLs cujo caminho termina em extensão de arquivo de imagem (.jpg, .jpeg, .png, .gif, .webp, .avif, .svg, .bmp) e, quando o buscador tiver um contêiner conhecido de páginas que contêm a imagem (Yandex: `.CbirSitesList`), SHALL coletar somente dentro desse contêiner.

#### Scenario: Resultado do Yandex com seção Sites
- **WHEN** o usuário importa uma página de resultados do Yandex que tem a seção `.CbirSitesList`
- **THEN** a importação SHALL conter apenas páginas dessa seção, sem arquivos de imagem e sem `utm_*`

### Requirement: Espera pelos resultados após o clique
Se o clique em "Nexus: importar resultados" não encontrar links externos, a extensão SHALL tentar novamente por até 25 segundos, exibindo "Aguardando os resultados carregarem...", e SHALL avisar "Nenhum link externo encontrado nesta página" só ao fim da espera. A extensão SHALL NOT coletar links sem o clique do usuário.

#### Scenario: TinEye ainda carregando
- **WHEN** o usuário clica em importar enquanto o TinEye ainda carrega os resultados, e os links aparecem 18 segundos depois
- **THEN** a extensão SHALL importar os links assim que aparecerem, dentro da espera de 25 segundos

### Requirement: Página informada não define a origem
Aparições com correspondência `mention` (páginas coladas ou importadas pelo usuário) SHALL ser listadas com a data da própria página, mas SHALL NOT entrar na prova de data mais antiga comprovada nem ser marcadas como "Aparição externa mais antiga" na linha do tempo, porque não confirmam que contêm a mesma imagem.

#### Scenario: Página importada com data antiga
- **WHEN** uma página importada do Yandex declara `datePublished` anterior a qualquer outra fonte
- **THEN** a data mais antiga comprovada SHALL continuar vindo das fontes que identificam a imagem (Commons, Internet Archive do próprio arquivo, Vision, Lens) ou ficar "Sem data comprovável"

### Requirement: Miniaturas servidas por thumb.wikimedia.org
O sistema SHALL reconhecer miniaturas do Commons servidas tanto por `upload.wikimedia.org` quanto por `thumb.wikimedia.org`, ignorando parâmetros de consulta como `utm_source`, e SHALL resolvê-las para o arquivo `File:<arquivo>` do Commons.

#### Scenario: Emblema da Apollo 8 na Wikipédia em português
- **WHEN** o usuário rastreia `https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8b/Apollo-8-patch.png/500px-Apollo-8-patch.png?utm_source=pt.wikipedia.org`
- **THEN** o dossiê SHALL listar `File:Apollo-8-patch.png` do Wikimedia Commons com a data do envio original

### Requirement: Limite de importação dividido entre buscadores
O painel SHALL manter no máximo 20 links importados, sem duplicatas, pegando um link de cada buscador por vez, e SHALL informar quantos links de cada importação entraram no dossiê quando parte deles ficar de fora pelo limite.

#### Scenario: 30 links do TinEye e 3 do Yandex
- **WHEN** o usuário importa 30 links do TinEye e depois 3 do Yandex
- **THEN** os 3 links do Yandex SHALL entrar no dossiê e o painel SHALL informar quantos links do TinEye ficaram dentro do limite

### Requirement: Seletor de imagem sem ícones
O seletor "Alvo do rastreamento" do painel SHALL listar por último, marcadas como "(ícone/logo)", as imagens com cara de ícone ou logo (SVG, caminhos com `/static/`, `icon`, `logo`, `sprite` ou `favicon`) e SHALL pré-selecionar a primeira imagem que não é ícone nem logo. Ícones e logos SHALL continuar selecionáveis, pois rastrear o uso de um logo é um caso válido.

#### Scenario: Artigo da Wikipédia
- **WHEN** o usuário captura um artigo da Wikipédia e abre a aba Dossiê
- **THEN** o seletor SHALL começar numa foto do artigo e SHALL listar `/static/images/icons/wikipedia.png` depois das fotos, marcado como "(ícone/logo)"

### Requirement: Identificação do site de cada aparição
O sistema SHALL atribuir a cada aparição uma chave de site igual ao domínio registrável da URL, sem `www.` e `m.`, tratando sufixos compostos (`com.br`, `org.br`, `gov.br`, `edu.br`, `net.br`, `co.uk`, `org.uk`, `ac.uk`, `com.au`, `co.jp`, `com.mx`, `com.ar`, `co.in`) como parte do sufixo. Domínios da família Wikimedia (`wikipedia.org`, `wikimedia.org`, `wikidata.org`, `wikiquote.org`, `wikisource.org`, `wikibooks.org`, `wikinews.org`, `wikiversity.org`, `wikivoyage.org`, `wiktionary.org`) SHALL ser marcados como família Wikimedia.

#### Scenario: Subdomínios do mesmo site
- **WHEN** as aparições são `https://pt.wikipedia.org/wiki/A`, `https://en.m.wikipedia.org/wiki/B` e `https://blog.exemplo.com.br/post`
- **THEN** as chaves de site SHALL ser `wikipedia.org`, `wikipedia.org` e `exemplo.com.br`

### Requirement: Plataformas de hospedagem contam cada subdomínio como um site
Em plataformas de hospedagem onde cada subdomínio pertence a um autor diferente (`blogspot.com`, `wordpress.com`, `github.io`, `gitlab.io`, `tumblr.com`, `substack.com`, `medium.com`, `netlify.app`, `vercel.app`, `pages.dev`, `neocities.org`, `wixsite.com`, `weebly.com`), o sistema SHALL usar o subdomínio mais a plataforma como chave de site.

#### Scenario: Dois blogs do Blogspot
- **WHEN** as aparições são `https://attivissimo.blogspot.com/2018/` e `https://apollo8timeline.blogspot.com/2018/09/x.html`
- **THEN** o dossiê SHALL mostrar dois sites distintos, `attivissimo.blogspot.com` e `apollo8timeline.blogspot.com`

### Requirement: Diversificação entre sites nos limites
Sempre que o sistema limitar quantas páginas enriquece (data e Internet Archive) ou quantos links importados mantém, SHALL escolher alternando entre sites (uma página de cada site por vez, na ordem de chegada dentro de cada site), para que o limite cubra o maior número de sites distintos. A importação SHALL alternar primeiro entre buscadores e, dentro de cada buscador, entre sites.

#### Scenario: Muitas páginas do mesmo site
- **WHEN** há 20 candidatos de um mesmo site seguidos de 5 candidatos de 5 sites diferentes e o limite é 15
- **THEN** os 5 sites diferentes SHALL estar entre as 15 páginas enriquecidas

### Requirement: Aparições agrupadas por site no dossiê
O dossiê v2 SHALL exibir o contador "N aparições em M sites" e, por padrão, SHALL agrupar as aparições por site em grupos recolhíveis, com o nome do site, a quantidade de páginas e, para a família Wikimedia, a quantidade de idiomas. A ordenação escolhida (mais antiga, mais recente, relevância) SHALL valer dentro de cada grupo e SHALL ordenar os grupos pelo seu melhor item. O usuário SHALL poder alternar para a lista sem agrupamento.

#### Scenario: Emblema da Apollo 8
- **WHEN** o dossiê tem 50 artigos da Wikipédia em vários idiomas, 2 páginas de `alamy.com` e 1 de `attivissimo.blogspot.com`
- **THEN** o dossiê SHALL mostrar um grupo `wikipedia.org` com 50 páginas e a contagem de idiomas, um grupo `alamy.com` com 2 páginas e um grupo `attivissimo.blogspot.com` com 1 página

### Requirement: Filtro de outras fontes
O dossiê v2 SHALL oferecer o filtro "Somente outras fontes", que oculta aparições da família Wikimedia e do site da página capturada, mostrando quantas aparições ficaram ocultas.

#### Scenario: Usuário quer fontes fora da Wikipédia
- **WHEN** o usuário ativa "Somente outras fontes" num dossiê capturado em `pt.wikipedia.org`
- **THEN** o dossiê SHALL ocultar as aparições da família Wikimedia e SHALL informar quantas foram ocultadas

