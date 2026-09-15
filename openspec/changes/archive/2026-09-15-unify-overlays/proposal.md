## Why

A SPEC §7.1 e a spec `clean-dock-presentation` pedem um inspector único e nenhum modal duplicado. A auditoria de 2026-09-14 (`audit/reports/17` §8, UI-2) mediu o contrário:
- `NexusUnifiedDossierModal` é montado em 4 lugares: `ExtensionDockApp`, `NexusExtractorDock`, `LightboxModal` e `LiveSimulator`;
- `UnifiedInspectorSheet` é montado em 2: `NexusExtractorDock` e `LightboxModal`.

Com dock e Lightbox abertos ao mesmo tempo, duas instâncias do dossiê ou do inspector podem coexistir, com estados, handlers de Escape e camadas diferentes.

## What Changes

- Novo `OverlayProvider` (`src/components/overlays/OverlayProvider.tsx`): dono único do estado e da renderização do dossiê e do inspector.
- Os componentes pedem a abertura por `useOverlays().openDossier(...)` e `openInspector(...)` em vez de montar a própria cópia.
- O provider envolve as duas raízes que usam esses painéis: a extensão (`dockRoot.tsx`) e a landing (`main.tsx`).
- Sem provider (uso isolado ou testes), os componentes seguem funcionando: o hook devolve um fallback que avisa no console, sem quebrar.
- Fora do escopo desta change: ArtConverter, DevTools, AssetTreatments e ArtStudio, que só o Lightbox abre (uma instância cada).

## Capabilities

### New Capabilities

- `single-overlay-host`: uma instância por tipo de painel sobreposto, aberta por API e medida por teste.

### Modified Capabilities

- Nenhuma (implementa o requisito já existente em `clean-dock-presentation`).

## Impact

- **Arquivos:** `ExtensionDockApp.tsx`, `NexusExtractorDock.tsx`, `LightboxModal.tsx`, `LiveSimulator.tsx`, `main.tsx`, `extension/dockRoot.tsx`.
- **Testes:** `tests/single-overlay-host.test.ts` conta pontos de montagem no código-fonte e renderiza o provider em SSR.
