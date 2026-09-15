## 1. Host único

- [x] 1.1 Criar `src/components/overlays/OverlayProvider.tsx` com `useOverlays`, estado do dossiê e do inspector e renderização lazy única
- [x] 1.2 Envolver `src/extension/dockRoot.tsx` e `src/main.tsx` com o provider

## 2. Migração dos pontos de montagem

- [x] 2.1 `ExtensionDockApp`: menu de contexto abre o dossiê via `openDossier`
- [x] 2.2 `NexusExtractorDock`: busca reversa e inspector via API (`openInspectorFor`)
- [x] 2.3 `LightboxModal`: busca reversa/dossiê e inspector via API; Escape fecha pelo provider
- [x] 2.4 `LiveSimulator`: dossiê do recorte via API

## 3. Verificação

- [x] 3.1 `tests/single-overlay-host.test.ts`: um ponto de montagem por componente + SSR do provider + fallback sem provider (7/7)
- [x] 3.2 `tsc --noEmit` (0 erros), `npm test` (312 aprovados, 0 falhas), `npm run build:extension` (dock.js 353,5 kB)
- [x] 3.3 E2E real (`E2E_SITES=wikipedia,youtube,x npm run test:e2e`): dossiê pelo menu de contexto, pHash válido e Lens nos 3 sites, "Falhas: nenhuma" (`audit/evidence/e2e/results.json`)

## 4. Dependências (auditoria §7)

- [x] 4.1 `npm audit fix` sem mudança incompatível: express 4.22.2 → 4.22.3, qs 6.15.3 → 6.16.0; `npm audit` com 0 vulnerabilidades
