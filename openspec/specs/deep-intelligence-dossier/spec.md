# deep-intelligence-dossier Specification

## Purpose

Sintetizar relatórios executivos forenses e dossiês de proveniência visual através de hash perceptual (pHash DISC21), linha do tempo de circulação (NIST MFC-Prov), ranqueamento de sentimento e metadados estruturados de custódia via endpoint `/api/dossier/generate`.
## Requirements
### Requirement: Síntese de Dossiê Executivo Estruturado
O endpoint `/api/dossier/generate` SHALL sintetizar todas as evidências coletadas (vetores visuais, fontes raspadas reais e menções verificadas) gerando um dossiê executivo completo contendo estrutura JSON estrita e relatório formatado em Markdown com bullet points legíveis e links canônicos, sob estrita proibição de dados heurísticos fabricados.

#### Scenario: Geração de dossiê completo a partir de imagem e fontes
- **WHEN** o cliente envia uma imagem com contexto e URLs de fontes para o endpoint `/api/dossier/generate`
- **THEN** o sistema SHALL retornar um objeto JSON contendo:
  1. `entityName` canônico e `category` precisa
  2. `earliestDateEstimate` e `primarySourceEstimate` com nível de confiança documentado
  3. `provenanceTimeline` com marcos cronológicos verificados alinhados aos critérios do NIST MFC-Prov
  4. `publicSentimentSummary` e `audienceProfiles` baseados exclusivamente em evidências extraídas
  5. `curatedComments` contendo apenas comentários reais extraídos com autor e plataforma identificados
  6. `markdownDossier` com cabeçalhos executivos, links diretos e lista de bullet points.

### Requirement: Impressão Digital Vetorial e Hash Perceptual de Imagem
O endpoint `/api/dossier/vectorize` SHALL calcular a impressão digital da imagem composta pelo hash SHA-256 e hash perceptual pHash a partir dos bytes reais do arquivo, permitindo comparação de similaridade segundo o benchmark DISC21 (distância de Hamming ≤ 5) e rejeitando o uso de hashes estáticos ou fabricados.

#### Scenario: Cálculo de vetor e pHash para imagem recortada
- **WHEN** o usuário seleciona uma região da tela com o Nexus Lens ou envia uma URL de imagem
- **THEN** o sistema SHALL processar os pixels da imagem gerando a assinatura pHash e o hash criptográfico SHA-256 autênticos.

