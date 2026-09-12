# Proposal: Image Reverse Intelligence & Deep Dossier Harvester

## Why

Atualmente, ferramentas de busca reversa e extratores de mídia limitam-se a abrir abas externas (Google Lens, TinEye) ou fornecer palpites estáticos superficiais. O usuário consegue encontrar onde a imagem aparece, mas enfrenta um abismo de trabalho manual para:
1. Navegar por dezenas de páginas, fóruns e matérias onde a imagem foi publicada.
2. Ler comentários espalhados em diferentes redes (Reddit, blogs, X/Twitter, fóruns de nicho).
3. Identificar o sentimento geral, os temas mais comentados e os perfis que consomem aquele conteúdo.
4. Mapear a proveniência real (quem criou, quando surgiu pela primeira vez, como se disseminou).
5. Estruturar essas descobertas em um dossiê legível, padronizado e executivo em bullet points.

Além disso, a interface atual do Nexus Extractor Pro acumulou sobreposições visuais, modais concorrentes duplicados em três níveis de componentes e elementos flutuantes poluídos que prejudicam a usabilidade.

Esta mudança introduz um pipeline real de **Inteligência Reversa, Web Scraping Semântico, Ranqueamento de Comentários e Geração Automatizada de Dossiês Visuais**, aliado a uma refatoração cirúrgica da interface para torná-la minimalista, limpa e coesa.

## What Changes

- **Pipeline Real de Web Scraping & Ingestão de Fontes**: Novo serviço e endpoints no backend (`/api/dossier/scrape-sources` e `/api/dossier/generate`) capazes de ler URLs de páginas onde a imagem foi encontrada, extrair o texto principal do artigo, capturar árvores de comentários e opiniões, e higienizar metadados.
- **Motor de Ranqueamento Semântico e Análise de Comentários**: Decomposição e classificação dos comentários por relevância, alinhamento temático, sentimento e temas predominantes (clusters de opinião).
- **Dossiê Unificado de Inteligência Visual**: Geração de dossiê completo contendo:
  - Identificação precisa da entidade e autoria original.
  - Linha do tempo de proveniência (da origem aos compartilhamentos virais e recentes).
  - Análise dos comentários e da voz da comunidade (principais reações, o que dizem, citações literais).
  - Mapeamento dos perfis e comunidades que consomem o conteúdo.
  - Relação de artigos e fontes com resumo por tópicos.
  - Exportação em Markdown limpo, cópia instantânea e download de relatório.
- **Limpeza de Interface & Eliminação de Duplicidades**:
  - Consolidação do `NexusOriginDossierPanel` e `ReverseSearchModal` em uma experiência única, integrada e elegante.
  - Eliminação de modais instanciados em duplicidade no `LiveSimulator.tsx`, `NexusExtractorDock.tsx` e `LightboxModal.tsx`.
  - Remoção de badges flutuantes redundantes sobre avatares e imagens nos feeds, tornando as ações contextuais acessíveis de forma limpa e no hover.
  - Ajuste ergonômico do dock flutuante para respeitar o layout da página sem invadir a barra de navegação principal.

## Capabilities

### New Capabilities
- `reverse-source-scraper`: Ingestão e extração de texto, artigos e comentários a partir de URLs onde a imagem foi localizada.
- `semantic-comment-ranker`: Ranqueamento por relevância, filtragem de ruído e agrupamento temático de opiniões de usuários.
- `deep-intelligence-dossier`: Síntese multimodal gerando dossiê estruturado com timeline, perfis de público, análise de comentários e fontes canônicas.

### Modified Capabilities
- `reverse-search-experience`: Unificação das telas de busca reversa e dossiê forense em uma interface minimalista e de alta densidade.
- `clean-dock-presentation`: Eliminação de redundâncias visuais, botões repetidos e sobreposição invasiva de componentes na tela.

## Impact

- **Código Afetado**: `server.ts`, `src/types.ts`, `src/components/NexusOriginDossierPanel.tsx`, `src/components/ReverseSearchModal.tsx`, `src/components/NexusExtractorDock.tsx`, `src/components/LiveSimulator.tsx`, `src/components/InlineMediaAccordion.tsx`.
- **Performance & Resiliência**: Processamento assíncrono com cache em memória e timeouts estritos para scraping de fontes externas; fallback inteligente caso serviços externos ou chaves de IA estejam indisponíveis.
