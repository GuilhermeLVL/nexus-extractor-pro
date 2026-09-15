/**
 * Visualizacao compartilhada do Dossie v2 (origem, linha do tempo, aparicoes e limitacoes).
 * Usada pela aba Busca Reversa e pela aba Dossie do modal e pelo painel lateral
 * (openspec/changes/dossier-v2-completion). A ordenacao roda no cliente com o mesmo
 * servico puro do servidor (dossierRankingService).
 * Busca manual e cota gratuita: openspec/changes/free-provenance-providers.
 */
import React, { useMemo, useState } from 'react';
import { Archive, ArrowUpDown, ArrowUpRight, Calendar, Copy, Search } from 'lucide-react';
import type { NexusDossierV2, SortCriteria } from '../../../types/dossier';
import { sortWebAppearances } from '../../../services/dossier/dossierRankingService';
import { appearanceSourceLabel, dateConfidenceLabel, isExternalAppearance, matchTypeLabel } from '../../../services/dossier/dossierLabels';

const SORT_LABELS: Record<SortCriteria, string> = {
  chronological_asc: 'Mais antiga',
  chronological_desc: 'Mais recente',
  relevance_desc: 'Relevância',
};

const MANUAL_SEARCH_LABELS: Record<string, string> = {
  googleLens: 'Google Lens',
  tineye: 'TinEye',
  yandex: 'Yandex',
  bingVisual: 'Bing',
};

const formatDate = (iso?: string) => (iso ? new Date(iso).toISOString().split('T')[0] : '');

export interface DossierV2ViewProps {
  dossier: NexusDossierV2;
  /** Chamado apos copiar o relatorio Markdown (ok=false quando a area de transferencia falha) */
  onCopied?: (ok: boolean) => void;
  compact?: boolean;
}

export const DossierV2View: React.FC<DossierV2ViewProps> = ({ dossier, onCopied, compact = false }) => {
  const [sortCriteria, setSortCriteria] = useState<SortCriteria>('chronological_asc');
  const appearances = useMemo(
    () => sortWebAppearances(dossier.webAppearances, sortCriteria),
    [dossier.webAppearances, sortCriteria]
  );
  const externalCount = dossier.webAppearances.filter(isExternalAppearance).length;
  const hasSourcePage = dossier.webAppearances.some((a) => !isExternalAppearance(a));
  const origin = dossier.originProvenance;
  const quota = dossier.providerQuota;

  const copyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(dossier.markdownExecutiveReport);
      onCopied?.(true);
    } catch {
      onCopied?.(false);
    }
  };

  return (
    <div className="space-y-3 text-xs" data-testid="dossier-v2-view">
      {/* Data mais antiga comprovada */}
      <section className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2" aria-label="Data mais antiga comprovada">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold text-zinc-50 flex items-center gap-1.5">
            <Archive className="w-3.5 h-3.5 text-zinc-300" aria-hidden="true" /> Data mais antiga comprovada
          </span>
          <span className="text-[10px] px-2 py-0.5 rounded bg-zinc-900 text-zinc-200 border border-zinc-800" data-testid="v2-origin-confidence">
            {dateConfidenceLabel(origin.dateConfidenceLevel)}
          </span>
        </div>
        <p className="font-semibold text-zinc-50">{origin.earliestDetectedDate ? formatDate(origin.earliestDetectedDate) : 'Nenhuma data comprovável'}</p>
        <p className="text-[11px] text-zinc-400">{origin.verificationProof}</p>
        {origin.primarySourceUrl && (
          <a
            href={origin.primarySourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[11px] text-zinc-300 hover:underline inline-flex items-center gap-1 break-all"
          >
            Fonte da data: {origin.primarySourceUrl} <ArrowUpRight className="w-3 h-3 shrink-0" aria-hidden="true" />
          </a>
        )}
      </section>

      {/* Linha do tempo cronologica */}
      <section className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2" aria-label="Linha do tempo">
        <span className="font-bold text-zinc-50 flex items-center gap-1.5">
          <Calendar className="w-3.5 h-3.5 text-zinc-300" aria-hidden="true" /> Linha do tempo ({dossier.timelineOfAppearances.length})
        </span>
        {dossier.timelineOfAppearances.length === 0 ? (
          <p className="text-[11px] text-zinc-400">Nenhuma fonte com data comprovável nas consultas feitas.</p>
        ) : (
          <ol className="space-y-2" data-testid="v2-timeline">
            {dossier.timelineOfAppearances.map((event) => (
              <li key={`${event.order}-${event.url}`} className="flex gap-2">
                <span className="font-mono text-[10px] text-zinc-400 shrink-0 w-20">{formatDate(event.date)}</span>
                <div className="min-w-0">
                  <a href={event.url} target="_blank" rel="noopener noreferrer" className="text-zinc-100 hover:underline break-all">
                    {event.event}
                  </a>
                  <p className="text-[10px] text-zinc-500">
                    {event.sourceType === 'origin' ? 'Aparição externa mais antiga' : event.sourceType === 'current' ? 'Página de origem da captura' : 'Republicação'}
                    {' · '}
                    {event.verificationProof}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* Aparicoes com ordenacao */}
      <section className="space-y-2" aria-label="Aparições">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-zinc-400">
            Aparições externas ({externalCount}){hasSourcePage ? ' + página de origem da captura' : ''}
          </span>
          <div className="flex items-center gap-1" role="group" aria-label="Ordenar aparições">
            <ArrowUpDown className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
            {(Object.keys(SORT_LABELS) as SortCriteria[]).map((criteria) => (
              <button
                key={criteria}
                type="button"
                onClick={() => setSortCriteria(criteria)}
                aria-pressed={sortCriteria === criteria}
                className={`px-2 py-1 rounded text-[10px] font-semibold border ${
                  sortCriteria === criteria ? 'bg-zinc-50 text-zinc-950 border-zinc-50' : 'bg-zinc-900 text-zinc-300 border-zinc-700 hover:text-zinc-50'
                }`}
              >
                {SORT_LABELS[criteria]}
              </button>
            ))}
          </div>
        </div>

        {appearances.length === 0 ? (
          <p className="text-[11px] text-zinc-400 py-3 text-center border border-dashed border-zinc-800 rounded-lg">
            Nenhuma aparição encontrada nos provedores disponíveis.
          </p>
        ) : (
          <ul className="space-y-2" data-testid="v2-appearances">
            {appearances.map((app) => (
              <li key={app.id} className="p-3 rounded-xl bg-zinc-900 border border-zinc-800 space-y-1">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <a href={app.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-zinc-50 hover:underline break-all">
                    {app.title}
                  </a>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300" data-testid="v2-match-type" data-match-type={app.matchType}>
                    {matchTypeLabel(app.matchType)}
                  </span>
                </div>
                <ul className="list-disc pl-4 text-[11px] text-zinc-400 space-y-0.5">
                  {app.source && app.source !== 'source_page' && (
                    <li data-testid="v2-appearance-source" data-source={app.source}>
                      Encontrada por: {appearanceSourceLabel(app.source)}
                    </li>
                  )}
                  <li>Domínio: {app.domain}</li>
                  {app.datePublished && (
                    <li>
                      Data: {formatDate(app.datePublished)} ({dateConfidenceLabel(app.dateConfidence)})
                    </li>
                  )}
                  {app.author && <li>Autor declarado: {app.author}</li>}
                  {isExternalAppearance(app) && <li>Relevância: {Math.round(app.relevanceScore * 100)}%</li>}
                  {app.archiveSnapshotUrl && (
                    <li>
                      <a href={app.archiveSnapshotUrl} target="_blank" rel="noopener noreferrer" className="text-zinc-300 hover:underline">
                        Cópia no Internet Archive
                      </a>
                    </li>
                  )}
                </ul>
                {!compact && app.summaryExcerpt && <p className="text-[11px] text-zinc-300 line-clamp-2">{app.summaryExcerpt}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Busca manual no navegador do usuario (uso gratuito permitido a pessoas) */}
      {dossier.manualSearchLinks && (
        <section className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 space-y-2" aria-label="Busca manual" data-testid="v2-manual-search">
          <span className="font-bold text-zinc-50 flex items-center gap-1.5">
            <Search className="w-3.5 h-3.5 text-zinc-300" aria-hidden="true" /> Buscar em outros buscadores
          </span>
          <p className="text-[11px] text-zinc-400">
            Abre a busca reversa no seu navegador. O Nexus não lê esses resultados; cole as páginas encontradas no campo "Páginas que você encontrou" para incluí-las no dossiê.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(dossier.manualSearchLinks).map(([key, href]) => (
              <a
                key={key}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2 py-1 rounded bg-zinc-900 border border-zinc-700 text-[11px] text-zinc-100 hover:bg-zinc-800 inline-flex items-center gap-1"
              >
                {MANUAL_SEARCH_LABELS[key] || key} <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
              </a>
            ))}
          </div>
        </section>
      )}

      {quota && (
        <p className="text-[11px] text-zinc-400" data-testid="v2-provider-quota">
          {quota.checked && typeof quota.searchesLeft === 'number'
            ? `SerpApi (Google Lens): ${quota.searchesLeft} busca(s) gratuita(s) restante(s) neste mês${quota.renewalDate ? `, renova em ${quota.renewalDate}` : ''}.`
            : `Cota do SerpApi não verificada${quota.reason ? `: ${quota.reason}` : ''}.`}
        </p>
      )}

      {dossier.unverifiedOrUnavailable.length > 0 && (
        <section className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 space-y-1" aria-label="Fontes indisponíveis">
          <span className="text-[10px] font-bold text-amber-300 block">Fontes indisponíveis nesta consulta</span>
          <ul className="list-disc pl-4 text-[11px] text-zinc-400 space-y-0.5">
            {dossier.unverifiedOrUnavailable.map((lim, idx) => (
              <li key={idx}>
                <strong className="text-zinc-300">{lim.field}:</strong> {lim.reason}
              </li>
            ))}
          </ul>
        </section>
      )}

      <button
        type="button"
        onClick={copyMarkdown}
        className="w-full py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-[11px] font-semibold flex items-center justify-center gap-1 border border-zinc-700"
      >
        <Copy className="w-3 h-3" aria-hidden="true" /> Copiar relatório (Markdown)
      </button>
    </div>
  );
};
