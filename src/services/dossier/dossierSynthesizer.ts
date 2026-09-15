/**
 * Nexus Extractor Pro — Sintetizador Executivo de Dossie v2
 *
 * Gera o documento estruturado e o relatorio em Markdown com links canonicos e bullet points.
 * Cada data e correspondencia leva o rotulo da sua origem (src/services/dossier/dossierLabels.ts);
 * o dossie nao se autocertifica.
 */

import crypto from "crypto";
import {
  NexusDossierV2,
  DossierV2Target,
  ProvenanceOrigin,
  TimelineEvent,
  WebAppearance,
  KnowledgeGraph,
  KnowledgeGraphNode,
  KnowledgeGraphEdge,
  UnverifiedLimitation,
  SortCriteria,
  DateConfidenceLevel,
  ManualSearchLinks,
  ProviderQuota,
} from "../../types/dossier";
import { sortWebAppearances, sortTimelineEvents } from "./dossierRankingService";
import { dateConfidenceLabel, matchTypeLabel, isExternalAppearance } from "./dossierLabels";
import { countDistinctSites } from "./siteGrouping";

export interface SynthesizeDossierParams {
  target: DossierV2Target;
  appearances: WebAppearance[];
  unavailable: UnverifiedLimitation[];
  provenanceProof?: {
    earliestDate?: string;
    sourceUrl?: string;
    proofMethod: string;
    confidence?: DateConfidenceLevel;
  };
  sortCriteria?: SortCriteria;
  durationMs: number;
  manualSearchLinks?: ManualSearchLinks;
  providerQuota?: ProviderQuota;
}

const ARCHIVE_LEVELS: DateConfidenceLevel[] = ["verified_archive", "archive_page_snapshot"];

/**
 * Constrói o Grafo Relacional de Conexões a partir das aparições e do alvo.
 */
function buildKnowledgeGraph(target: DossierV2Target, appearances: WebAppearance[]): KnowledgeGraph {
  const nodes: KnowledgeGraphNode[] = [];
  const edges: KnowledgeGraphEdge[] = [];

  const targetNodeId = "node-target";
  nodes.push({
    id: targetNodeId,
    label: target.contextTitle || (target.type === "image" ? "Ativo Visual (Imagem)" : "Ativo Alvo"),
    type: "Target",
    metadata: {
      type: target.type,
      sha256: target.fingerprints.sha256,
      primaryUrl: target.primaryUrl,
    },
  });

  const seenDomains = new Set<string>();

  for (const app of appearances) {
    const domain = app.domain;
    const domainNodeId = `node-dom-${domain.replace(/[^a-zA-Z0-9_-]/g, "_")}`;

    if (!seenDomains.has(domain)) {
      seenDomains.add(domain);
      nodes.push({
        id: domainNodeId,
        label: domain,
        type: "Platform",
      });
    }

    edges.push({
      from: targetNodeId,
      to: domainNodeId,
      relation: "published_at",
      confidence: app.relevanceScore,
    });

    if (app.author) {
      const authorNodeId = `node-auth-${app.author.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
      if (!nodes.some((n) => n.id === authorNodeId)) {
        nodes.push({
          id: authorNodeId,
          label: app.author,
          type: "Author",
        });
      }
      edges.push({
        from: domainNodeId,
        to: authorNodeId,
        relation: "cites",
      });
    }
  }

  return { nodes, edges };
}

/**
 * Gera o relatório em Markdown formatado com bullet points, links e cabeçalhos executivos.
 */
function generateMarkdownReport(
  target: DossierV2Target,
  origin: ProvenanceOrigin,
  appearances: WebAppearance[],
  unavailable: UnverifiedLimitation[]
): string {
  const lines: string[] = [];
  const external = appearances.filter(isExternalAppearance);
  const sourcePages = appearances.filter((a) => !isExternalAppearance(a));

  lines.push(`# Dossiê de Inteligência e Rastreabilidade Web`);
  lines.push(`**Gerado em:** ${new Date().toISOString()} · **Fontes indisponíveis:** ${unavailable.length}\n`);

  lines.push(`## 1. Alvo Sob Investigação`);
  lines.push(`- **Tipo:** ${target.type.toUpperCase()}`);
  lines.push(`- **URL Primária:** [${target.primaryUrl}](${target.primaryUrl})`);
  if (target.contextTitle) lines.push(`- **Identificação / Título:** ${target.contextTitle}`);
  if (target.fingerprints.sha256) lines.push(`- **Assinatura Criptográfica (SHA-256):** \`${target.fingerprints.sha256}\``);
  if (target.fingerprints.dimensions) {
    lines.push(`- **Dimensões:** ${target.fingerprints.dimensions.width}x${target.fingerprints.dimensions.height} px`);
  }
  for (const page of sourcePages) {
    lines.push(`- **Página de origem da captura:** [${page.url}](${page.url})`);
  }
  lines.push("");

  lines.push(`## 2. Data mais antiga comprovada`);
  if (origin.earliestDetectedDate) {
    const formattedDate = new Date(origin.earliestDetectedDate).toLocaleDateString("pt-BR", {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "UTC",
    });
    lines.push(`- **Data:** ${formattedDate} (UTC)`);
    lines.push(`- **Tipo de evidência:** ${dateConfidenceLabel(origin.dateConfidenceLevel)}`);
    lines.push(`- **Como foi obtida:** ${origin.verificationProof}`);
    if (origin.primarySourceUrl) {
      lines.push(`- **Fonte da data:** [${origin.primarySourceUrl}](${origin.primarySourceUrl})`);
    }
  } else {
    lines.push(`- **Data:** nenhuma data comprovável nas fontes consultadas.`);
    lines.push(`- **Observação:** a página de captura não é usada como origem do ativo.`);
  }
  lines.push("");

  lines.push(`## 3. Aparições externas`);
  if (external.length > 0) {
    lines.push(`*${external.length} aparição(ões) em ${countDistinctSites(external.map((a) => a.url))} site(s) distinto(s).*\n`);
  }
  if (external.length === 0) {
    lines.push(`*Nenhuma aparição externa foi localizada nos provedores consultados.*`);
  } else {
    for (const app of external) {
      const dateStr = app.datePublished ? new Date(app.datePublished).toISOString().split("T")[0] : "Data não documentada";
      lines.push(`### ${app.order}. [${app.title}](${app.url})`);
      lines.push(`- **Plataforma / Domínio:** \`${app.domain}\``);
      lines.push(`- **Data:** ${dateStr} (${dateConfidenceLabel(app.dateConfidence)})`);
      lines.push(`- **Correspondência:** ${matchTypeLabel(app.matchType)} (relevância ${app.relevanceScore})`);
      if (app.author) lines.push(`- **Autor Declarado:** ${app.author}`);
      if (app.archiveSnapshotUrl) {
        lines.push(`- **Cópia Arquivada (Wayback):** [Snapshot Histórico](${app.archiveSnapshotUrl})`);
      }
      lines.push(`- **Resumo do Conteúdo:** ${app.summaryExcerpt}`);
      lines.push("");
    }
  }

  if (unavailable.length > 0) {
    lines.push(`## 4. Limitações e Ferramentas Indisponíveis`);
    for (const lim of unavailable) {
      lines.push(`- **${lim.field}:** ${lim.reason}`);
    }
    lines.push("");
  }

  return lines.join("\n");
}

/**
 * Sintetiza o dossiê final em conformidade estrita com o schema NexusDossierV2.
 */
export function synthesizeNexusDossierV2(params: SynthesizeDossierParams): NexusDossierV2 {
  const { target, appearances, unavailable, provenanceProof, sortCriteria = "chronological_asc", durationMs, manualSearchLinks, providerQuota } = params;

  // 1. Aplica a ordenação selecionada
  const sortedAppearances = sortWebAppearances(appearances, sortCriteria);

  // 2. Linha do tempo: a "origem" e o evento externo mais antigo por DATA, nao o primeiro da ordenacao
  const dated = sortedAppearances.filter((app) => app.datePublished);
  // Paginas informadas/importadas pelo usuario ("mention") nao confirmam a imagem: nunca viram a origem
  const earliestExternal = dated
    .filter((app) => isExternalAppearance(app) && app.matchType !== "mention")
    .reduce<WebAppearance | undefined>(
      (min, app) => (!min || new Date(app.datePublished!).getTime() < new Date(min.datePublished!).getTime() ? app : min),
      undefined
    );

  const timelineEvents: TimelineEvent[] = dated.map((app, idx) => ({
    order: idx + 1,
    date: app.datePublished!,
    url: app.url,
    platform: app.domain,
    event: app.title,
    description: app.summaryExcerpt,
    sourceType: !isExternalAppearance(app) ? "current" : app === earliestExternal ? "origin" : "republication",
    verificationProof: dateConfidenceLabel(app.dateConfidence),
    origin: ARCHIVE_LEVELS.includes(app.dateConfidence) ? "archive-cdx" : "metadata",
  }));

  const sortedTimeline = sortTimelineEvents(timelineEvents);

  // 3. Data mais antiga comprovada, com o nivel de evidencia real de onde ela veio
  let originProvenance: ProvenanceOrigin;
  if (provenanceProof?.earliestDate) {
    originProvenance = {
      earliestDetectedDate: provenanceProof.earliestDate,
      dateConfidenceLevel: provenanceProof.confidence || "indeterminate",
      primarySourceUrl: provenanceProof.sourceUrl,
      verificationProof: provenanceProof.proofMethod,
    };
  } else if (earliestExternal) {
    originProvenance = {
      earliestDetectedDate: earliestExternal.datePublished,
      dateConfidenceLevel: earliestExternal.dateConfidence,
      primarySourceUrl: earliestExternal.url,
      verificationProof: dateConfidenceLabel(earliestExternal.dateConfidence),
    };
  } else {
    originProvenance = {
      dateConfidenceLevel: "indeterminate",
      verificationProof: "Nenhuma data comprovável nas fontes consultadas",
    };
  }

  // 4. Grafo de conhecimento
  const knowledgeGraph = buildKnowledgeGraph(target, sortedAppearances);

  // 5. Relatório Executivo em Markdown
  const markdownExecutiveReport = generateMarkdownReport(target, originProvenance, sortedAppearances, unavailable);

  const external = sortedAppearances.filter(isExternalAppearance);
  const highestRelevanceScore = external.reduce((max, a) => Math.max(max, a.relevanceScore), 0);
  const earliestYear = originProvenance.earliestDetectedDate
    ? new Date(originProvenance.earliestDetectedDate).getUTCFullYear()
    : undefined;

  return {
    schemaVersion: "2.0",
    dossierId: `dos_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
    timestampUtc: new Date().toISOString(),
    target,
    originProvenance,
    timelineOfAppearances: sortedTimeline,
    webAppearances: sortedAppearances,
    knowledgeGraph,
    unverifiedOrUnavailable: unavailable,
    ...(manualSearchLinks ? { manualSearchLinks } : {}),
    ...(providerQuota ? { providerQuota } : {}),
    markdownExecutiveReport,
    stats: {
      totalAppearancesFound: external.length,
      distinctSites: countDistinctSites(external.map((a) => a.url)),
      earliestAppearanceYear: earliestYear,
      highestRelevanceScore,
      auditStatus: unavailable.length === 0 ? "all_sources_queried" : "partial_unverified",
      durationMs,
    },
  };
}
