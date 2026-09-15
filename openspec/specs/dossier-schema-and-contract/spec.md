# dossier-schema-and-contract Specification

## Purpose
TBD - created by archiving change dossier-intelligence-engine. Update Purpose after archive.
## Requirements
### Requirement: Esquema Tipado e Estruturado do Dossiê de Inteligência v2
O sistema SHALL estruturar todo dossiê gerado segundo o esquema de dados Nexus Dossier v2, composto por identificadores canônicos, impressões digitais verificadas (SHA-256 e pHash), linha do tempo de proveniência, lista de aparições na web, grafo de relacionamentos e relatório em Markdown legível.

#### Scenario: Validação estrutural de dossiê gerado
- **WHEN** um dossiê é gerado com sucesso pelo endpoint `/api/dossier/generate`
- **THEN** o objeto retornado SHALL conter obrigatoriamente os blocos `target`, `originProvenance`, `timelineOfAppearances`, `webAppearances`, `unverifiedOrUnavailable` e `markdownExecutiveReport`.

### Requirement: Garantia Estrita de Anti-Alucinação e Evidência Auditável
O sistema SHALL proibir estritamente a sintetização de dados fictícios em caso de indisponibilidade de fontes ou falhas de conexão. Informações não comprovadas por resposta HTTP 200, metadados canônicos ou registro de arquivo SHALL ser omitidas ou declaradas explicitamente no array `unverifiedOrUnavailable`.

#### Scenario: Ausência de comentários ou histórico arquivado
- **WHEN** uma imagem ou URL não possui comentários públicos indexados ou registro prévio no Internet Archive
- **THEN** o sistema SHALL registrar a limitação em `unverifiedOrUnavailable` com o motivo da ausência, e o array de comentários ou fontes correspondente SHALL retornar vazio (`[]`), sem inventar autores ou textos de exemplo.

### Requirement: Ordenação Flexível das Aparições (Cronológica e Relevância)
O sistema SHALL permitir ordenar a lista de aparições (`webAppearances` e `timelineOfAppearances`) tanto por ordem cronológica de primeira aparição detectada quanto por índice de relevância combinando similaridade e autoridade da fonte.

#### Scenario: Solicitação de ordenação cronológica da mais antiga para a mais recente
- **WHEN** a consulta ao dossiê requisita ordenação cronológica (`sort=chronological_asc`)
- **THEN** o sistema SHALL dispor as aparições ordenadas da menor data verificada (origem histórica) para a mais recente, posicionando itens com data indeterminada no final da lista.

