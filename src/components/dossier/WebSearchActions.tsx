/**
 * "Buscar em todos": componente unico usado pelo painel Investigar e pelo modal de investigacao
 * (openspec/changes/ux-phase3-task-navigation, tarefa 2.2; ampliado em
 * openspec/changes/reverse-search-emphasis).
 *
 * O servidor nunca consulta buscadores. "Buscar em todos" abre de uma vez seis buscadores por link
 * direto (Google Lens, TinEye, Yandex, Bing, SauceNAO, IQDB — a URL da imagem ja vai no link, sem
 * upload) e, na extensao, tambem os que só aceitam envio de arquivo (Baidu, Lenso — a extensao baixa
 * a imagem e preenche o campo de envio em cada aba). Cada buscador tambem pode ser aberto sozinho.
 * Os links so voltam para o Nexus quando o usuario clica em "Importar para o Nexus" na pagina de
 * resultados (useImportedResults).
 */
import React, { useId, useState } from 'react';
import { ExternalLink, Globe, Upload } from 'lucide-react';

export interface WebSearchDirectLinks {
  googleLens?: string;
  tineye?: string;
  yandex?: string;
  bingVisual?: string;
  sauceNao?: string;
  iqdb?: string;
}

export interface WebSearchUploadState {
  busy: boolean;
  message?: string;
  isError?: boolean;
}

export interface WebSearchActionsProps {
  /** Endereco da imagem. "Buscar na web" exige http(s). */
  imageUrl?: string;
  /** Motivo para desabilitar a busca, mostrado na tela. */
  disabledReason?: string;
  /** Total de links importados (useImportedResults().importedLinks.length). */
  importedCount: number;
  /** Resumo da ultima importacao (useImportedResults().importSummary). */
  importSummary: string;
  /** Links para abrir um buscador so. */
  directLinks?: WebSearchDirectLinks | null;
  /**
   * Envio do arquivo para TinEye, Baidu e Lenso; a secao so aparece quando vier. Passar uma lista
   * de chaves ('tineye' | 'baidu' | 'lenso') abre so esses; sem lista, abre os tres.
   */
  onUploadSearch?: (engines?: Array<'tineye' | 'baidu' | 'lenso'>) => void;
  uploadState?: WebSearchUploadState;
  canUploadSearch?: boolean;
  className?: string;
}

const isHttpUrl = (u?: string) => /^https?:\/\//i.test(u || '');

/** Nome legivel para os engines que o background.js devolve em tabs[].engine e failed[] */
export const ENGINE_LABELS: Record<string, string> = {
  google_lens: 'Google Lens',
  tineye: 'TinEye',
  yandex: 'Yandex',
  bing: 'Bing',
  saucenao: 'SauceNAO',
  iqdb: 'IQDB',
  baidu: 'Baidu',
  lenso: 'Lenso',
};

/** Buscadores que so funcionam por envio de arquivo (sem parametro de URL). */
const UPLOAD_ONLY_ENGINES: Array<{ key: 'baidu' | 'lenso'; label: string }> = [
  { key: 'baidu', label: 'Baidu' },
  { key: 'lenso', label: 'Lenso' },
];

export const WebSearchActions: React.FC<WebSearchActionsProps> = ({
  imageUrl,
  disabledReason,
  importedCount,
  importSummary,
  directLinks,
  onUploadSearch,
  uploadState,
  canUploadSearch,
  className = '',
}) => {
  const reasonId = useId();
  const [assistedSearchMessage, setAssistedSearchMessage] = useState<{ text: string; isError: boolean } | null>(null);
  const extensionApi = (globalThis as any).chrome;
  const inExtension = Boolean(extensionApi?.runtime?.id && extensionApi?.runtime?.sendMessage);

  const reason =
    disabledReason ||
    (!imageUrl
      ? 'Nenhuma imagem escolhida para buscar na web.'
      : !isHttpUrl(imageUrl)
        ? `Esta imagem não tem um link público (é um recorte ou está embutida na página).${onUploadSearch ? ' Use o envio de arquivo abaixo.' : ''}`
        : !inExtension
          ? 'Abrir as buscas só funciona na extensão instalada.'
          : '');

  /**
   * Retorna uma Promise (nunca rejeita) que resolve quando a resposta chega ou o pedido e abortado.
   * "Buscar em todos" espera essa Promise antes de tambem acionar o envio de arquivo: descobri, ao
   * investigar "message port closed before a response was received" relatado pelo usuario, que
   * disparar OPEN_ASSISTED_SEARCH e START_UPLOAD_REVERSE_SEARCH ao mesmo tempo (duas chamadas de
   * chrome.runtime.sendMessage no mesmo clique) e o unico fator que muda entre "sempre funcionou"
   * (cada acao isolada, como antes) e "as vezes falha" (as duas juntas) — sequenciar remove essa
   * concorrencia sem custo perceptivel (a segunda comeca so ~50-100ms depois).
   */
  const handleAssistedSearch = (): Promise<void> => {
    return new Promise((resolve) => {
      if (reason || !imageUrl) { resolve(); return; }
      extensionApi.runtime.sendMessage({ action: 'OPEN_ASSISTED_SEARCH', imageUrl }, (res: any) => {
        const err = extensionApi.runtime.lastError?.message || (!res?.success ? res?.error || 'falha desconhecida' : '');
        if (err) {
          setAssistedSearchMessage({ text: `Não foi possível abrir as buscas: ${err}`, isError: true });
          resolve();
          return;
        }
        const opened = (res?.tabs || []).map((t: any) => ENGINE_LABELS[t.engine] || t.engine);
        const failed = (res?.failed || []).map((e: string) => ENGINE_LABELS[e] || e);
        setAssistedSearchMessage(
          failed.length > 0
            ? { text: `Abertas ${opened.length} de ${opened.length + failed.length} abas (${opened.join(', ')}). Não abriu: ${failed.join(', ')}. Em cada resultado, clique em "Importar para o Nexus".`, isError: false }
            : { text: `Abertas ${opened.length} abas (${opened.join(', ')}). Em cada resultado, clique em "Importar para o Nexus".`, isError: false }
        );
        resolve();
      });
    });
  };

  const links = directLinks
    ? ([
        ['Google Lens', directLinks.googleLens],
        ['TinEye', directLinks.tineye],
        ['Yandex', directLinks.yandex],
        ['Bing', directLinks.bingVisual],
        ['SauceNAO', directLinks.sauceNao],
        ['IQDB', directLinks.iqdb],
      ] as const).filter(([, href]) => isHttpUrl(href))
    : [];
  // TinEye tambem funciona por envio de arquivo; so entra aqui quando a imagem nao tem link publico
  // (o link direto acima nao existe nesse caso, entao o envio de arquivo e o unico caminho pra ela).
  const uploadEngines = isHttpUrl(imageUrl) ? UPLOAD_ONLY_ENGINES : [{ key: 'tineye' as const, label: 'TinEye' }, ...UPLOAD_ONLY_ENGINES];
  // A contagem do botao "Buscar em todos" usa um numero fixo pros 6 buscadores assistidos (Lens,
  // TinEye, Yandex, Bing, SauceNAO, IQDB): handleAssistedSearch pede esses 6 direto ao background.js
  // e nao depende de directLinks, que so alimenta a lista "abrir um buscador so" e as vezes ainda nao
  // chegou quando o botao renderiza (o dossie carrega em segundo plano) — usar links.length aqui fazia
  // a contagem mostrar menos do que o clique realmente abre.
  const ASSISTED_SEARCH_ENGINE_COUNT = 6;
  const totalEngineCount = (reason ? 0 : ASSISTED_SEARCH_ENGINE_COUNT) + (canUploadSearch ? uploadEngines.length : 0);

  const handleSearchAll = async () => {
    await handleAssistedSearch();
    if (canUploadSearch && onUploadSearch) {
      onUploadSearch(isHttpUrl(imageUrl) ? ['baidu', 'lenso'] : undefined);
    }
  };
  const searchAllDisabled = Boolean(reason) && !(canUploadSearch && onUploadSearch);

  return (
    <div className={`space-y-3 min-w-0 ${className}`} data-testid="web-search-actions">
      <div className="space-y-1.5" data-testid="provenance-assisted-search">
        <button
          type="button"
          onClick={handleSearchAll}
          disabled={searchAllDisabled || Boolean(uploadState?.busy)}
          aria-describedby={reason ? reasonId : undefined}
          className="w-full py-2.5 px-3 bg-zinc-200 hover:bg-zinc-300 text-black text-sm font-bold rounded-lg disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Globe className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Buscar em todos{totalEngineCount > 0 ? ` (${totalEngineCount})` : ''}</span>
        </button>
        {reason ? (
          <p id={reasonId} className="text-xs text-zinc-400">{reason}</p>
        ) : (
          !assistedSearchMessage && !uploadState?.message && (
            <p className="text-xs text-zinc-400">
              Abre todos os buscadores de uma vez, cada um já com esta imagem pronta pra buscar.
            </p>
          )
        )}
        {assistedSearchMessage && (
          <p className={`text-xs ${assistedSearchMessage.isError ? 'text-red-300' : 'text-zinc-400'}`} role={assistedSearchMessage.isError ? 'alert' : 'status'}>
            {assistedSearchMessage.text}
          </p>
        )}
        {uploadState?.message && !uploadState.busy && (
          <p className={`text-xs ${uploadState.isError ? 'text-red-300' : 'text-zinc-400'}`} role={uploadState.isError ? 'alert' : 'status'}>
            {uploadState.message}
          </p>
        )}
        {importSummary && (
          <p className="text-xs text-emerald-300" data-testid="provenance-import-summary" role="status">
            {importSummary} ({importedCount} no total)
          </p>
        )}
      </div>

      {(links.length > 0 || (canUploadSearch && uploadEngines.length > 0)) && (
        // Recolhido: o botao principal ja abre todos; a grade de 8 botoes competia com a acao principal
        <details className="group space-y-1" data-testid="web-search-single-engines">
          <summary className="cursor-pointer text-xs text-zinc-400 hover:text-zinc-100 list-none flex items-center gap-1 select-none">
            <span className="transition-transform group-open:rotate-90" aria-hidden="true">›</span>
            Escolher um buscador ({links.length + (canUploadSearch && onUploadSearch ? uploadEngines.length : 0)})
          </summary>
          <ul className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 pt-1.5">
            {links.map(([label, href]) => (
              <li key={label} className="min-w-0">
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-1 px-2 py-1.5 rounded bg-zinc-900/90 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-600 text-xs text-zinc-200 hover:text-white transition-colors"
                  title={`Abrir no ${label} em nova aba`}
                >
                  <span className="truncate">{label}</span>
                  <ExternalLink className="w-3 h-3 shrink-0 text-zinc-400" aria-hidden="true" />
                </a>
              </li>
            ))}
            {canUploadSearch && onUploadSearch && uploadEngines.map(({ key, label }) => (
              <li key={key} className="min-w-0">
                <button
                  type="button"
                  onClick={() => onUploadSearch([key])}
                  disabled={Boolean(uploadState?.busy)}
                  className="w-full flex items-center justify-between gap-1 px-2 py-1.5 rounded bg-zinc-900/90 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-600 text-xs text-zinc-200 hover:text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  title={`Enviar o arquivo para o ${label}`}
                >
                  <span className="truncate">{label}</span>
                  <Upload className="w-3 h-3 shrink-0 text-zinc-400" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          {!canUploadSearch && onUploadSearch && (
            <p className="text-xs text-zinc-500">Baidu e Lenso (envio de arquivo) só funcionam na extensão instalada.</p>
          )}
        </details>
      )}

    </div>
  );
};
