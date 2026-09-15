## ADDED Requirements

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
