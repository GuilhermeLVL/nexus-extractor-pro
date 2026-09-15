/**
 * Links importados das paginas de resultado dos buscadores (botao "Importar para o Nexus" que o
 * content script coloca no TinEye, Lens, Yandex e Bing). Unico ouvinte, usado pelo painel Investigar
 * e pelo modal de investigacao (openspec/changes/ux-phase3-task-navigation, tarefa 2.2).
 *
 * Nada e importado sem o clique do usuario: o hook so escuta o que o content script grava em
 * chrome.storage.local depois desse clique. Fora da extensao, nao escuta nada e nao gera erro.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { balanceImportedLinks, MAX_IMPORTED_LINKS, type ImportedLink } from '../services/dossier/importedLinks';

export const IMPORTED_RESULTS_STORAGE_KEY = 'nexus_imported_results';

export interface ImportedResultsState {
  /** true quando roda dentro da extensao (abrir abas e receber importacoes). */
  canAssistedSearch: boolean;
  /** Links ja balanceados entre buscadores e sites, no maximo MAX_IMPORTED_LINKS. */
  importedLinks: ImportedLink[];
  /** Resumo da ultima importacao; vazio enquanto nada foi importado. */
  importSummary: string;
  clearImported: () => void;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Texto do resumo da ultima importacao (exportado para teste). */
export function buildImportSummary(received: number, kept: number, label: string): string {
  const source = label || 'buscador';
  if (kept < received) {
    return `${plural(received, 'link', 'links')} do ${source}; ${kept} ${kept === 1 ? 'entra' : 'entram'} no dossiê (limite de ${MAX_IMPORTED_LINKS} dividido entre buscadores). Clique em Descobrir origem.`;
  }
  return `${plural(kept, 'link importado', 'links importados')} do ${source}. Clique em Descobrir origem para incluir no dossiê.`;
}

export function useImportedResults(): ImportedResultsState {
  const extensionApi = (globalThis as any).chrome;
  const canAssistedSearch = Boolean(
    extensionApi?.runtime?.id && extensionApi?.runtime?.sendMessage && extensionApi?.storage?.onChanged
  );
  const [importedLinks, setImportedLinks] = useState<ImportedLink[]>([]);
  const importedLinksRef = useRef<ImportedLink[]>([]);
  const [importSummary, setImportSummary] = useState<string>('');

  useEffect(() => {
    if (!canAssistedSearch) return;
    const onChanged = (changes: any, area: string) => {
      if (area !== 'local' || !changes?.[IMPORTED_RESULTS_STORAGE_KEY]?.newValue) return;
      const latest = changes[IMPORTED_RESULTS_STORAGE_KEY].newValue[0];
      if (!latest || !Array.isArray(latest.links)) return;
      const engine = String(latest.engine);
      // Limite dividido entre buscadores (um de cada por vez): os 30 do TinEye nao tomam o lugar dos 3 do Yandex
      const merged = balanceImportedLinks([
        ...importedLinksRef.current,
        ...latest.links.filter((u: unknown) => typeof u === 'string').map((u: string) => ({ url: u, engine })),
      ]);
      importedLinksRef.current = merged;
      setImportedLinks(merged);
      const kept = merged.filter((l) => l.engine === engine).length;
      setImportSummary(buildImportSummary(latest.links.length, kept, String(latest.label || '')));
    };
    extensionApi.storage.onChanged.addListener(onChanged);
    return () => extensionApi.storage.onChanged.removeListener(onChanged);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canAssistedSearch]);

  const clearImported = useCallback(() => {
    importedLinksRef.current = [];
    setImportedLinks([]);
    setImportSummary('');
  }, []);

  return { canAssistedSearch, importedLinks, importSummary, clearImported };
}
