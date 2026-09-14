# deep-intelligence-dossier Specification

## Purpose

Sintetizar relatórios executivos forenses e dossiês de proveniência visual através de hash perceptual (pHash DISC21), linha do tempo de circulação (NIST MFC-Prov), ranqueamento de sentimento e metadados estruturados de custódia via endpoint `/api/dossier/generate`.

## Requirements
### Requirement: Síntese de Dossiê Executivo Estruturado
O endpoint `/api/dossier/generate` SHALL sintetizar todas as evidências coletadas (vetores visuais, fontes raspadas e comentários ranqueados) gerando um dossiê executivo completo contendo estrutura JSON estrita e relatório formatado em Markdown com bullet points legíveis.

#### Scenario: Geração de dossiê completo a partir de imagem e fontes
- **WHEN** o cliente envia uma imagem com contexto e URLs de fontes para o endpoint `/api/dossier/generate`
- **THEN** o sistema SHALL retornar um objeto JSON contendo:
  1. `entityName` canônico e `category` precisa
  2. `earliestDateEstimate` e `primarySourceEstimate`
  3. `provenanceTimeline` com pelo menos 3 marcos cronológicos (origem, viralização, circulação recente) alinhados aos critérios do NIST MFC-Prov
  4. `publicSentimentSummary` e `audienceProfiles` detalhando interesses e contexto demográfico
  5. `curatedComments` contendo citações literais com autor, plataforma e score de relevância
  6. `markdownDossier` com cabeçalhos executivos, seções analíticas e lista de bullet points.

### Requirement: Impressão Digital Vetorial e Hash Perceptual de Imagem
O endpoint `/api/dossier/vectorize` SHALL calcular a impressão digital da imagem composta pelo hash perceptual pHash de 64 bits, paleta cromática dominante e dimensões, permitindo comparação de similaridade segundo o benchmark DISC21 (distância de Hamming ≤ 5).

#### Scenario: Cálculo de vetor e pHash para imagem recortada
- **WHEN** o usuário seleciona uma região da tela com o Nexus Lens ou envia uma URL de imagem
- **THEN** o sistema SHALL gerar a assinatura pHash em formato hexadecimal e expor o vetor de características para comparação com bases de imagens.

