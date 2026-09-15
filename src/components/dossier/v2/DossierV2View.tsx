/**
 * Visualizacao compartilhada do Dossie v2 (origem, linha do tempo, aparicoes e limitacoes).
 * Usada pela aba Busca Reversa e pela aba Dossie do modal e pelo painel lateral
 * (openspec/changes/dossier-v2-completion). A ordenacao roda no cliente com o mesmo
 * servico puro do servidor (dossierRankingService).
 * Busca manual e cota gratuita: openspec/changes/free-provenance-providers.
 * Agrupamento por site e filtro de outras fontes: openspec/changes/appearance-diversity-grouping.
 */
import React, { useMemo, useState } from 'react';
import { Archive, ArrowUpDown, ArrowUpRight, Calendar, ChevronDown, ChevronRight, Copy, Globe } from 'lucide-react';
import type { NexusDossierV2, SortCriteria, WebAppearance } from '../../../types/dossier';
import { sortWebAppearances } from '../../../services/dossier/dossierRankingService';
import {
  appearanceSourceLabel,
  dateConfidenceLabel,
  isExternalAppearance,
  limitationLabel,
  limitationReasonForUser,
  matchTypeLabel,
} from '../../../services/dossier/dossierLabels';
import { groupAppearancesBySite, isWikimediaFamily, siteKeyOf } from '../../../services/dossier/siteGrouping';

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

const AppearanceCard: React.FC<{ app: WebAppearance; compact: boolean }> = ({ app, compact }) => (
  <li className="p-3 rounded-xl bg-zinc-900 border border-zinc-800 space-y-1">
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
);

export const DossierV2View: React.FC<DossierV2ViewProps> = ({ dossier, onCopied, compact = false }) => {
  const [sortCriteria, setSortCriteria] = useState<SortCriteria>('chronological_asc');
  const [groupBySite, setGroupBySite] = useState<boolean>(true);
  const [otherSourcesOnly, setOtherSourcesOnly] = useState<boolean>(false);
  const [expandedSites, setExpandedSites] = useState<Record<string, boolean>>({});

  const captureSite = useMemo(() => siteKeyOf(dossier.target.sourcePageUrl || ''), [dossier.target.sourcePageUrl]);
  const sorted = useMemo(() => sortWebAppearances(dossier.webAppearances, sortCriteria), [dossier.webAppearances, sortCriteria]);
  const isOtherSource = (app: WebAppearance) => {
    const key = siteKeyOf(app.url);
    return isExternalAppearance(app) && !isWikimediaFamily(key) && key !== captureSite;
  };
  const appearances = otherSourcesOnly ? sorted.filter(isOtherSource) : sorted;
  const hiddenByFilter = sorted.length - appearances.length;
  const groups = useMemo(() => groupAppearancesBySite<WebAppearance>(appearances, (a) => a.url), [appearances]);

  const external = dossier.webAppearances.filter(isExternalAppearance);
  const externalCount = external.length;
  const distinctSites = new Set(external.map((a) => siteKeyOf(a.url) || a.url)).size;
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

  const toggleSite = (siteKey: string) => setExpandedSites((prev) => ({ ...prev, [siteKey]: !prev[siteKey] }));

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

      {/* Aparicoes: agrupadas por site (padrao) ou em lista, com ordenacao e filtro de outras fontes */}
      <section className="space-y-2" aria-label="Aparições">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-zinc-400" data-testid="v2-site-count">
            {externalCount} aparição(ões) externa(s) em {distinctSites} site(s){hasSourcePage ? ' + página de origem da captura' : ''}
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

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setGroupBySite((v) => !v)}
            aria-pressed={groupBySite}
            data-testid="v2-group-by-site"
            className={`px-2 py-1 rounded text-[10px] font-semibold border ${groupBySite ? 'bg-zinc-50 text-zinc-950 border-zinc-50' : 'bg-zinc-900 text-zinc-300 border-zinc-700 hover:text-zinc-50'}`}
          >
            Agrupar por site
          </button>
          <button
            type="button"
            onClick={() => setOtherSourcesOnly((v) => !v)}
            aria-pressed={otherSourcesOnly}
            data-testid="v2-other-sources"
            className={`px-2 py-1 rounded text-[10px] font-semibold border ${otherSourcesOnly ? 'bg-zinc-50 text-zinc-950 border-zinc-50' : 'bg-zinc-900 text-zinc-300 border-zinc-700 hover:text-zinc-50'}`}
          >
            Somente outras fontes
          </button>
          {otherSourcesOnly && hiddenByFilter > 0 && (
            <span className="text-[10px] text-zinc-500" data-testid="v2-hidden-count">
              {hiddenByFilter} ocultada(s): família Wikipédia/Wikimedia e site da captura
            </span>
          )}
        </div>

        {appearances.length === 0 ? (
          <p className="text-[11px] text-zinc-400 py-3 text-center border border-dashed border-zinc-800 rounded-lg">
            {otherSourcesOnly && sorted.length > 0 ? 'Nenhuma fonte fora da Wikipédia/Wikimedia e do site da captura.' : 'Nenhuma aparição encontrada nas fontes disponíveis.'}
          </p>
        ) : groupBySite ? (
          <ul className="space-y-2" data-testid="v2-site-groups">
            {groups.map((group) => {
              const expanded = Boolean(expandedSites[group.siteKey]);
              const [first, ...rest] = group.items;
              return (
                <li key={group.siteKey} className="rounded-xl border border-zinc-800 bg-zinc-950" data-testid="v2-site-group" data-site={group.siteKey} data-count={group.items.length}>
                  <button
                    type="button"
                    onClick={() => toggleSite(group.siteKey)}
                    aria-expanded={expanded}
                    disabled={rest.length === 0}
                    className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left disabled:cursor-default"
                  >
                    <span className="flex items-center gap-1.5 font-semibold text-zinc-100">
                      {rest.length > 0 ? (
                        expanded ? <ChevronDown className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" /> : <ChevronRight className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                      ) : (
                        <span className="w-3.5" aria-hidden="true" />
                      )}
                      {group.siteKey}
                    </span>
                    <span className="text-[10px] text-zinc-400">
                      {group.items.length} página(s){group.isWikimedia && group.languages > 1 ? ` em ${group.languages} idiomas` : ''}
                    </span>
                  </button>
                  <ul className="px-2 pb-2 space-y-2">
                    <AppearanceCard app={first} compact={compact} />
                    {expanded && rest.map((app) => <AppearanceCard key={app.id} app={app} compact={compact} />)}
                  </ul>
                  {!expanded && rest.length > 0 && (
                    <button type="button" onClick={() => toggleSite(group.siteKey)} className="px-3 pb-2 text-[10px] text-zinc-400 hover:text-zinc-100">
                      Ver mais {rest.length} página(s) de {group.siteKey}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <ul className="space-y-2" data-testid="v2-appearances">
            {appearances.map((app) => (
              <AppearanceCard key={app.id} app={app} compact={compact} />
            ))}
          </ul>
        )}
      </section>

      {/* Busca manual no navegador do usuario (uso gratuito permitido a pessoas) */}
      {dossier.manualSearchLinks && (
        <section className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 space-y-2" aria-label="Buscar na web" data-testid="v2-manual-search">
          <span className="font-bold text-zinc-50 flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5 text-zinc-300" aria-hidden="true" /> Buscar na web
          </span>
          <p className="text-[11px] text-zinc-400">
            Abre a busca por imagem no seu navegador. O Nexus não lê esses resultados; cole as páginas encontradas no campo "Páginas que você encontrou" para incluí-las no dossiê.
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
            ? `Google Lens (SerpApi): ${quota.searchesLeft} busca(s) gratuita(s) restante(s) neste mês${quota.renewalDate ? `, renova em ${quota.renewalDate}` : ''}.`
            : `Cota gratuita do Google Lens (SerpApi) não verificada${quota.reason ? `: ${limitationReasonForUser(quota.reason).text}` : ''}.`}
        </p>
      )}

      {dossier.unverifiedOrUnavailable.length > 0 && (
        <section className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 space-y-1" aria-label="Fontes indisponíveis">
          <span className="text-[10px] font-bold text-amber-300 block">Fontes indisponíveis nesta consulta</span>
          <ul className="list-disc pl-4 text-[11px] text-zinc-400 space-y-0.5">
            {dossier.unverifiedOrUnavailable.map((lim, idx) => {
              const reason = limitationReasonForUser(lim.reason);
              return (
                <li key={idx} data-field={lim.field}>
                  <strong className="text-zinc-300">{limitationLabel(lim.field)}:</strong> {reason.text}
                  {reason.technical && (
                    <details className="mt-0.5 text-[10px] text-zinc-500">
                      <summary className="cursor-pointer hover:text-zinc-300">Detalhes técnicos</summary>
                      <p className="break-all">{reason.technical}</p>
                    </details>
                  )}
                </li>
              );
            })}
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
