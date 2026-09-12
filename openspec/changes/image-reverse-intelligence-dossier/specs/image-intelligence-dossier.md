# Delta Spec: Image Intelligence Dossier & Clean UI

## ADDED Requirements

### REQ-DOSSIER-01: Ingestão de Fontes e Web Scraping de Artigos & Comentários
O sistema DEVE permitir informar ou descobrir URLs de páginas onde a imagem apareceu e realizar web scraping via backend (`/api/dossier/scrape-sources`). A raspagem DEVE extrair título, autor, data de publicação, corpo principal do artigo e árvore/lista de comentários de usuários (Reddit, fóruns, blogs ou seções de comentários).

### REQ-DOSSIER-02: Ranqueamento Semântico e Filtragem de Comentários
O backend DEVE filtrar ruídos e comentários vazios (spam, anúncios, saudações rasas) e ranquear as discussões por relevância temática em relação ao assunto da imagem.

### REQ-DOSSIER-03: Dossiê Multimodal Estruturado
O endpoint `/api/dossier/generate` DEVE sintetizar os dados raspados gerando um dossiê em formato estruturado (JSON) e executivo (Markdown), contendo:
1. Identificação da entidade, autor primário e data estimada mais antiga.
2. Linha do tempo de proveniência (origem, remaster/viralização, aparições recentes).
3. Voz da comunidade: análise de sentimentos, temas recorrentes e citações literais dos comentários mais relevantes.
4. Perfis de audiência: quem consome e debate esse tipo de imagem.
5. Lista de artigos e fontes analisadas com resumo em bullet points.

### REQ-CLEAN-UI-01: Remoção de Duplicidades e Modais Redundantes
A aplicação DEVE centralizar o controle de modais no componente raiz ou container principal, impedindo que múltiplos `<ReverseSearchModal>` e `<ArtStudioModal>` sejam instanciados e renderizados simultaneamente em camadas concorrentes do DOM.

### REQ-CLEAN-UI-02: Design Minimalista e Poluição Zero no Feed
Badges e botões de ação sobre mídias e avatares DEVEM ser discretos, evitando sobreposição invasiva ou ícones repetidos em todos os elementos visíveis sem intenção do usuário.
