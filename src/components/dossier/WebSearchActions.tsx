/**
 * "Buscar na web": componente unico usado pelo painel Investigar e pelo modal de investigacao
 * (openspec/changes/ux-phase3-task-navigation, tarefa 2.2).
 *
 * O servidor nunca consulta buscadores: o botao principal pede ao background da extensao que abra
 * Google Lens, TinEye, Yandex e Bing em abas do proprio usuario. Os links so voltam para o Nexus
 * quando o usuario clica em "Importar para o Nexus" na pagina de resultados (useImportedResults).
 */
import React, { useId, useState } from 'react';
import { ExternalLink, Globe, Upload } from 'lucide-react';

export interface WebSearchDirectLinks {
  googleLens?: string;
  tineye?: string;
  yandex?: string;
  bingVisual?: string;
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
  /** Envio do arquivo para TinEye, Baidu e Lenso; a secao so aparece quando vier. */
  onUploadSearch?: () => void;
  uploadState?: WebSearchUploadState;
  canUploadSearch?: boolean;
  className?: string;
}

const isHttpUrl = (u?: string) => /^https?:\/\//i.test(u || '');

/** Nome legivel para os engines que o background.js devolve em tabs[].engine e failed[] */
const ENGINE_LABELS: Record<string, string> = {
  google_lens: 'Google Lens',
  tineye: 'TinEye',
  yandex: 'Yandex',
  bing: 'Bing',
};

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

  const handleAssistedSearch = () => {
    if (reason || !imageUrl) return;
    extensionApi.runtime.sendMessage({ action: 'OPEN_ASSISTED_SEARCH', imageUrl }, (res: any) => {
      const err = extensionApi.runtime.lastError?.message || (!res?.success ? res?.error || 'falha desconhecida' : '');
      if (err) {
        setAssistedSearchMessage({ text: `Não foi possível abrir as buscas: ${err}`, isError: true });
        return;
      }
      const opened = (res?.tabs || []).map((t: any) => ENGINE_LABELS[t.engine] || t.engine);
      const failed = (res?.failed || []).map((e: string) => ENGINE_LABELS[e] || e);
      setAssistedSearchMessage(
        failed.length > 0
          ? { text: `Abertas ${opened.length} de ${opened.length + failed.length} abas (${opened.join(', ')}). Não abriu: ${failed.join(', ')}. Em cada resultado, clique em "Importar para o Nexus".`, isError: false }
          : { text: 'Abertas 4 abas (Google Lens, TinEye, Yandex, Bing). Em cada resultado, clique em "Importar para o Nexus".', isError: false }
      );
    });
  };

  const links = directLinks
    ? ([
        ['Google Lens', directLinks.googleLens],
        ['TinEye', directLinks.tineye],
        ['Yandex', directLinks.yandex],
        ['Bing', directLinks.bingVisual],
      ] as const).filter(([, href]) => isHttpUrl(href))
    : [];

  return (
    <div className={`space-y-2 min-w-0 ${className}`} data-testid="web-search-actions">
      <div className="space-y-1" data-testid="provenance-assisted-search">
        <button
          type="button"
          onClick={handleAssistedSearch}
          disabled={Boolean(reason)}
          aria-describedby={reason ? reasonId : undefined}
          className="w-full py-1.5 px-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-100 border border-zinc-700 text-xs font-semibold rounded disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1 cursor-pointer"
        >
          <Globe className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>Buscar na web</span>
        </button>
        {reason ? (
          <p id={reasonId} className="text-xs text-zinc-400">{reason}</p>
        ) : (
          !assistedSearchMessage && (
            <p className="text-xs text-zinc-400">Abre a imagem no Google Lens, TinEye, Yandex e Bing, cada um em uma aba.</p>
          )
        )}
        {assistedSearchMessage && (
          <p className={`text-xs ${assistedSearchMessage.isError ? 'text-red-300' : 'text-zinc-400'}`} role={assistedSearchMessage.isError ? 'alert' : 'status'}>
            {assistedSearchMessage.text}
          </p>
        )}
        {importSummary && (
          <p className="text-xs text-emerald-300" data-testid="provenance-import-summary" role="status">
            {importSummary} ({importedCount} no total)
          </p>
        )}
      </div>

      {links.length > 0 && (
        <div className="space-y-1">
          <p className="text-xs text-zinc-400">Ou abra só um buscador:</p>
          <ul className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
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
          </ul>
        </div>
      )}

      {onUploadSearch && (
        <div className="pt-2 border-t border-zinc-800 space-y-1">
          <button
            type="button"
            onClick={onUploadSearch}
            disabled={!canUploadSearch || Boolean(uploadState?.busy)}
            className="w-full py-1.5 px-2 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-semibold disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1 cursor-pointer"
            title={canUploadSearch ? 'Abre TinEye, Baidu e Lenso e coloca o arquivo no campo de envio' : 'Disponível apenas na extensão'}
          >
            <Upload className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>{uploadState?.busy ? 'Preparando envio...' : 'Enviar arquivo para TinEye, Baidu e Lenso'}</span>
          </button>
          {!canUploadSearch && <p className="text-xs text-zinc-400">O envio de arquivo só funciona na extensão instalada.</p>}
          {uploadState?.message && !uploadState.busy && (
            <p className={`text-xs ${uploadState.isError ? 'text-red-300' : 'text-zinc-300'}`} role={uploadState.isError ? 'alert' : 'status'}>
              {uploadState.message}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
