# academic-citation-export Specification

## Purpose
Fornecer formatação instantânea e padronizada de citações, aforismos e referências bibliográficas com 1-clique nos formatos ABNT (NBR 6023), APA (7ª edição), Chicago, BibTeX e notas ricas em Markdown com WikiLinks para ambientes como Obsidian, Notion e Logseq, com tratamento resiliente para metadados ausentes.

## Requirements

### Requirement: Exportação de Referências Bibliográficas e Acadêmicas
O sistema SHALL formatar e copiar citações e referências nos principais padrões acadêmicos internacionais e nacionais com 1 clique, oferecendo resiliência e tratamento padrão para metadados parciais ou ausentes.

#### Scenario: Cópia no padrão ABNT
- **WHEN** o usuário seleciona a aba ou botão "ABNT"
- **THEN** o sistema SHALL copiar a referência formatada conforme NBR 6023 (ex: "AUTOR, Prenome. *Título da Obra*. Local: Editora, Ano. Disponível em: <URL>. Acesso em: DD mmm. AAAA."), aplicando caixa alta integral para autores antigos ("PLATÃO." ou "HERÁCLITO DE ÉFESO.").

#### Scenario: Cópia nos padrões APA, Chicago e BibTeX
- **WHEN** o usuário seleciona o formato APA, Chicago ou BibTeX
- **THEN** o sistema SHALL gerar a string sintaticamente válida correspondente com autores em Title Case para APA ("Locke, J."), ano, título, obra e URL canônica, aplicando fallback seguro quando o ano não estiver preenchido.

### Requirement: Nota Markdown com Metadados Canônicos
O sistema SHALL gerar notas prontas para Obsidian, Notion ou Logseq integrando a citação, autor, paralelos e link para a fonte original.

#### Scenario: Cópia de nota de citação em Markdown
- **WHEN** o usuário clica em "Copiar Nota Markdown"
- **THEN** o sistema SHALL preencher a área de transferência com um bloco de citação `>` formatado, metadados em tags YAML/links Wiki `[[Autor]]` e data de captura.
