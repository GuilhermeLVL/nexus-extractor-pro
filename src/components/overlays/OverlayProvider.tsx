/**
 * Host unico dos paineis sobrepostos (change openspec/changes/unify-overlays).
 *
 * Antes, NexusUnifiedDossierModal era montado em 4 componentes e UnifiedInspectorSheet em 2;
 * com dock e Lightbox abertos, duas copias podiam coexistir com estados e camadas diferentes.
 * Agora cada painel tem um unico ponto de montagem (este arquivo) e os componentes pedem a
 * abertura por useOverlays().
 */
import React, { createContext, lazy, Suspense, useCallback, useContext, useMemo, useState } from 'react';
import type { MediaItem } from '../../types';
import type { NexusUnifiedDossierModalProps } from '../NexusUnifiedDossierModal';

const NexusUnifiedDossierModal = lazy(() =>
  import('../NexusUnifiedDossierModal').then((m) => ({ default: m.NexusUnifiedDossierModal }))
);
const UnifiedInspectorSheet = lazy(() =>
  import('../UnifiedInspectorSheet').then((m) => ({ default: m.UnifiedInspectorSheet }))
);

export type Workspace = 'user' | 'artist' | 'dev' | 'researcher';

export interface DossierRequest {
  item?: MediaItem | null;
  croppedImageUrl?: string | null;
  dimensions?: string;
  contextTitle?: string;
  initialTab?: NexusUnifiedDossierModalProps['initialTab'];
}

export interface InspectorRequest {
  item: MediaItem;
  workspace: Workspace;
  onWorkspaceChange?: (ws: Workspace) => void;
  onDownload: (item: MediaItem) => void;
  onAnalyzeAI?: (item: MediaItem) => void;
  onTriggerPiP?: (elementId?: string) => void;
  onOpenKnowledgeModal?: (quoteText?: string) => void;
}

export interface OverlayApi {
  openDossier: (request: DossierRequest) => void;
  closeDossier: () => void;
  openInspector: (request: InspectorRequest) => void;
  closeInspector: () => void;
  isDossierOpen: boolean;
  isInspectorOpen: boolean;
}

const warnMissingProvider = (action: string) => () => {
  console.warn(`[Nexus] ${action} chamado fora de um OverlayProvider: o painel nao sera aberto.`);
};

const FALLBACK_API: OverlayApi = {
  openDossier: warnMissingProvider('openDossier'),
  closeDossier: () => {},
  openInspector: warnMissingProvider('openInspector'),
  closeInspector: () => {},
  isDossierOpen: false,
  isInspectorOpen: false,
};

const OverlayContext = createContext<OverlayApi>(FALLBACK_API);

export const useOverlays = (): OverlayApi => useContext(OverlayContext);

const OverlayLoading: React.FC = () => (
  <div
    className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[10000] px-3 py-1.5 rounded-md bg-zinc-900/90 border border-zinc-800 text-[11px] text-zinc-400 pointer-events-none"
    role="status"
    aria-live="polite"
  >
    Carregando...
  </div>
);

export const OverlayProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // key muda a cada pedido: uma nova midia remonta o dossie com estado limpo
  const [dossier, setDossier] = useState<(DossierRequest & { key: number }) | null>(null);
  const [inspector, setInspector] = useState<InspectorRequest | null>(null);
  // O inspector fica montado depois da primeira abertura (preserva estado interno entre aberturas)
  const [inspectorMounted, setInspectorMounted] = useState(false);

  const openDossier = useCallback((request: DossierRequest) => {
    setDossier({ ...request, key: Date.now() });
  }, []);
  const closeDossier = useCallback(() => setDossier(null), []);

  const openInspector = useCallback((request: InspectorRequest) => {
    setInspector(request);
    setInspectorMounted(true);
  }, []);
  const closeInspector = useCallback(() => setInspector(null), []);

  const api = useMemo<OverlayApi>(
    () => ({
      openDossier,
      closeDossier,
      openInspector,
      closeInspector,
      isDossierOpen: dossier !== null,
      isInspectorOpen: inspector !== null,
    }),
    [openDossier, closeDossier, openInspector, closeInspector, dossier, inspector]
  );

  return (
    <OverlayContext.Provider value={api}>
      {children}

      {inspectorMounted && (
        <Suspense fallback={inspector ? <OverlayLoading /> : null}>
          <UnifiedInspectorSheet
            item={inspector?.item ?? null}
            isOpen={inspector !== null}
            onClose={closeInspector}
            workspace={inspector?.workspace || 'user'}
            onWorkspaceChange={(ws) => {
              setInspector((prev) => (prev ? { ...prev, workspace: ws } : prev));
              inspector?.onWorkspaceChange?.(ws);
            }}
            onDownload={(target) => inspector?.onDownload(target)}
            onAnalyzeAI={inspector?.onAnalyzeAI}
            onTriggerPiP={inspector?.onTriggerPiP}
            onOpenKnowledgeModal={inspector?.onOpenKnowledgeModal}
          />
        </Suspense>
      )}

      {dossier && (
        <Suspense fallback={<OverlayLoading />}>
          <NexusUnifiedDossierModal
            key={dossier.key}
            isOpen={true}
            item={dossier.item}
            croppedImageUrl={dossier.croppedImageUrl}
            dimensions={dossier.dimensions}
            contextTitle={dossier.contextTitle}
            initialTab={dossier.initialTab}
            onClose={closeDossier}
          />
        </Suspense>
      )}
    </OverlayContext.Provider>
  );
};
