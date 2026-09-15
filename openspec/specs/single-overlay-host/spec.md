# single-overlay-host Specification

## Purpose
TBD - created by archiving change unify-overlays. Update Purpose after archive.
## Requirements
### Requirement: Uma instância por painel sobreposto

A aplicação SHALL renderizar no máximo uma instância de `NexusUnifiedDossierModal` e uma de `UnifiedInspectorSheet` por raiz React. O único ponto de montagem de cada uma SHALL ser o `OverlayProvider`.

#### Scenario: Dossiê aberto pelo dock com o Lightbox aberto

- **WHEN** o usuário abre o dossiê pelo dock enquanto o Lightbox está aberto e depois abre o dossiê pelo Lightbox
- **THEN** o sistema SHALL manter uma única instância do dossiê, exibindo a mídia do pedido mais recente

#### Scenario: Verificação estática dos pontos de montagem

- **WHEN** o teste varre `src/` em busca de `<NexusUnifiedDossierModal` e `<UnifiedInspectorSheet`
- **THEN** cada componente SHALL aparecer como elemento JSX apenas em `src/components/overlays/OverlayProvider.tsx`

### Requirement: Abertura por API

Os componentes SHALL abrir o dossiê e o inspector por `useOverlays()`:
- `openDossier({ item | croppedImageUrl, initialTab, dimensions, contextTitle })`;
- `openInspector({ item, workspace, handlers })`.

O fechamento SHALL restaurar o estado sem painel.

#### Scenario: Componente usado sem provider

- **WHEN** um componente chama `openDossier` fora de um `OverlayProvider`
- **THEN** o sistema SHALL NOT lançar exceção e SHALL registrar aviso no console indicando a ausência do provider

