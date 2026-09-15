## ADDED Requirements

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
