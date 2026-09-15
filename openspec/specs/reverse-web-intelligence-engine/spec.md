# reverse-web-intelligence-engine Specification

## Purpose
TBD - created by archiving change dossier-intelligence-engine. Update Purpose after archive.
## Requirements
### Requirement: Rastreamento de Aparições via Busca Reversa Multi-Fonte
O sistema SHALL integrar adapters de busca reversa e rastreamento web (Google Cloud Vision Web Detection, Google Lens / SERP, Wayback Machine CDX API e TinEye) para localizar páginas públicas indexadas onde uma imagem, recorte ou trecho de texto ocorre.

#### Scenario: Rastreamento de imagem com ocorrências na web
- **WHEN** o cliente submete os bytes ou URL de uma imagem para o endpoint `/api/dossier/track`
- **THEN** o sistema SHALL consultar as fontes configuradas e retornar uma lista unificada de URLs encontradas com seus respectivos tipos de casamento (`full_match`, `partial_match`, `similar`), sem duplicatas.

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

