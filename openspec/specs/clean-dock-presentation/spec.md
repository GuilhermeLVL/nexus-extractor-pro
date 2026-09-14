# clean-dock-presentation Specification

## Purpose

Garantir uma interface minimalista e despoluída no Nexus Extractor Dock e feed simulado, unificando telas sobrepostas em um único modal consolidado e exibindo controles contextuais estritamente sob demanda via hover.

## Requirements
### Requirement: Consolidação de Modais e Unificação de Experiência
A aplicação SHALL unificar as telas concorrentes de busca reversa e dossiê em um único componente coeso (`NexusUnifiedDossierModal`), eliminando instâncias duplicadas de modais no DOM e impedindo conflitos de foco e z-index.

#### Scenario: Abertura do Dossiê Unificado com abas temáticas
- **WHEN** o usuário aciona a investigação a partir do Nexus Lens, do dock ou da galeria
- **THEN** o sistema SHALL renderizar uma única camada modal contendo abas integradas: "Dossiê Forense & Voz da Comunidade" e "Metabusca & Fontes Reversas", com transição fluida e sem renderizar modais secundários concorrentes.

### Requirement: Design Minimalista e Ações de Mídia Sem Poluição Visual
O sistema SHALL exibir botões e ações contextuais sobre mídias no feed simulado estritamente durante o evento de foco ou passagem do mouse (`hover`), com acabamento translúcido e animação suave, abolindo badges fixos que obstruam fotos ou avatares de forma persistente.

#### Scenario: Exibição limpa de ações no hover da mídia
- **WHEN** o usuário passa o cursor sobre uma imagem ou vídeo no feed
- **THEN** o sistema SHALL exibir com transição fluida a barra de ações rápidas translúcida com ícones vetoriais de Lens, Busca Reversa e Download, ocultando-a suavemente quando o cursor se afasta.

