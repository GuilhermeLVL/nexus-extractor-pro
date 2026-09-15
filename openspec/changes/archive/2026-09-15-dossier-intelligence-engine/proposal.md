## Why

A arquitetura anterior de dossiê dependia de heurísticas sintéticas que mascaravam falhas de raspagem e busca com dados inventados (nomes fictícios, comentários fabricados, datas arbitradas e pHash estático). Para atender à necessidade real do usuário de investigar mídias (imagens, textos e vídeos) encontradas na web durante o fluxo diário de trabalho, é necessário substituir esse mecanismo por uma engine real de inteligência e automação: busca reversa verídica (Google Cloud Vision / Lens / Wayback Machine), rastreamento de aparições públicas indexadas, ordenação cronológica e por relevância, e síntese de dossiê executivo sob o princípio estrito de **Zero Alucinação** (quando houver evidência, exibe com links e bullet points; quando não houver, declara indisponibilidade e nunca inventa).

## What Changes

- **Engine de Rastreamento de Aparições e Busca Reversa**: pipeline de busca de fontes indexadas públicas utilizando Google Cloud Vision (Web Detection), SERP/Lens e consulta histórica à Wayback Machine CDX API.
- **Timestamping e Ordenação Cronológica Forense**: ordenação das aparições desde a primeira ocorrência documentada na internet até as mais recentes, baseando-se em carimbos da Wayback Machine, metadados Schema.org/OpenGraph e cabeçalhos HTTP `Last-Modified`.
- **Ranqueamento por Relevância Multi-Critério**: cálculo de relevância ponderando similaridade visual (pHash / embeddings), autoridade do domínio e densidade de menções contextuais.
- **Novo Contrato e Schema do Dossiê**: JSON estrito e relatório executivo em Markdown contendo links canônicos, bullet points de fatos verificados, linha do tempo de propagação e lista explícita de itens não verificados/indisponíveis.
- **Grafo Relacional de Entidades e Fontes**: mapeamento de conexões entre a mídia analisada, veículos de publicação, autores e entidades identificadas, preparando a base para visualização gráfica.
- **Subserviço de Automação Especializada**: arquitetura modular para execução de automações assíncronas (Python com Playwright/Trafilatura/OpenCV e Node.js API), isolando as restrições de sandbox da extensão do navegador.

## Capabilities

### New Capabilities
- `dossier-schema-and-contract`: Define o schema rigoroso do Dossiê de Inteligência Forense v2, tipagem completa em TypeScript/JSON Schema, regras estritas de anti-alucinação e campos de auditoria de evidência.
- `reverse-web-intelligence-engine`: Define a especificação dos serviços e endpoints de automação para busca reversa de imagem/texto/vídeo, rastreamento de aparições na web indexada, consulta à Wayback Machine CDX e ordenação cronológica/relevância.

### Modified Capabilities
- `deep-intelligence-dossier`: Atualiza os requisitos para proibir geração de dados sintéticos sem evidência e formalizar a timeline de proveniência orientada a fontes rastreadas.
- `reverse-source-scraper`: Atualiza os requisitos de raspagem para extrair metadados forenses de publicação (`datePublished`, `Last-Modified`, Schema.org) e sanitização real de conteúdo.

## Impact

- **APIs do Servidor**: Novos endpoints e adaptação de rotas em `/api/dossier/*` (`/api/dossier/track`, `/api/dossier/generate`, `/api/dossier/timeline`).
- **Engine de Automação**: Suporte a módulo de automação de busca (Python / TypeScript microservice) para tarefas de web detection, timestamping e scraping.
- **Extensão do Navegador**: O menu de contexto e o painel Dock enviam o ativo (imagem/URL/texto) diretamente para a nova esteira de inteligência, recebendo progresso em tempo real e visualização estruturada.
- **Anti-Alucinação**: Eliminação definitiva de fallbacks com dados falsos em todo o fluxo de inteligência.
