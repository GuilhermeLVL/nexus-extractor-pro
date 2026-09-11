## ADDED Requirements

### Requirement: Exportação de Referências Bibliográficas e Acadêmicas
O sistema SHALL formatar e copiar citações e referências nos principais padrões acadêmicos internacionais e nacionais com 1 clique.

#### Scenario: Cópia no padrão ABNT
- **WHEN** o usuário seleciona a aba ou botão "ABNT"
- **THEN** o sistema SHALL copiar a referência formatada conforme NBR 6023 (ex: "AUTOR, Prenome. *Título da Obra*. Local: Editora, Ano. Disponível em: <URL>. Acesso em: DD mmm. AAAA.").

#### Scenario: Cópia nos padrões APA, Chicago e BibTeX
- **WHEN** o usuário seleciona o formato APA, Chicago ou BibTeX
- **THEN** o sistema SHALL gerar a string sintaticamente válida correspondente com autores, ano, título, obra e URL canônica.

### Requirement: Nota Markdown com Metadados Canônicos
O sistema SHALL gerar notas prontas para Obsidian, Notion ou Logseq integrando a citação, autor, paralelos e link para a fonte original.

#### Scenario: Cópia de nota de citação em Markdown
- **WHEN** o usuário clica em "Copiar Nota Markdown"
- **THEN** o sistema SHALL preencher a área de transferência com um bloco de citação `>` formatado, metadados em tags YAML/links Wiki `[[Autor]]` e data de captura.
