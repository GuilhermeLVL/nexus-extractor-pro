## ADDED Requirements

### Requirement: Árvore de comentários preservada
Ao ler uma discussão do Reddit, o sistema SHALL preservar o aninhamento das respostas, com `parentId`, `depth`, autor, timestamp UTC ISO e votos, em ordem de leitura. Comentários removidos SHALL NOT entrar, mas suas respostas visíveis SHALL entrar.

#### Scenario: Resposta de resposta
- **WHEN** a página tem um comentário A, uma resposta B a A e uma resposta C a B
- **THEN** C SHALL ter `parentId` de B e `depth` 2

### Requirement: Exportação em Markdown e JSON
Cada página lida no dossiê que tenha comentários SHALL oferecer exportação da discussão em Markdown indentado e em JSON com a árvore.

#### Scenario: Exportar JSON
- **WHEN** o usuário clica em "JSON" numa página com 5 comentários
- **THEN** o arquivo SHALL conter `source.url`, `commentCount: 5` e `comments` aninhados em `replies`

### Requirement: Legenda pareada para dataset
O ZIP em lote SHALL incluir, para cada imagem com análise de IA, um `.txt` de mesmo nome-base com a legenda e as tags reais. Imagens sem análise SHALL NOT receber legenda genérica.

#### Scenario: Imagem sem análise
- **WHEN** o lote contém uma imagem sem análise de IA
- **THEN** nenhum `.txt` SHALL ser criado para ela
