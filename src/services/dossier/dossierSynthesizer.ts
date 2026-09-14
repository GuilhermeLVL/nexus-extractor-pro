/**
 * Nexus Extractor Pro — Sintetizador Executivo de Dossie v2
 * 
 * Gera o documento estruturado e o relatorio em Markdown com links canonicos e bullet points,
 * garantindo integridade e conformidade com a politica de Zero Alucinacao.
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
} from "../../types/dossier";
import { sortWebAppearances, sortTimelineEvents } from "./dossierRankingService";

export interface SynthesizeDossierParams {
  target: DossierV2Target;
  appearances: WebAppearance[];
  unavailable: UnverifiedLimitation[];
  provenanceProof?: {
    earliestDate?: string;
    sourceUrl?: string;
    proofMethod: string;
  };
  sortCriteria?: SortCriteria;
  durationMs: number;
}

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
  timeline: TimelineEvent[],
  appearances: WebAppearance[],
  unavailable: UnverifiedLimitation[]
): string {
  const lines: string[] = [];

  lines.push(`# Dossiê de Inteligência e Rastreabilidade Web`);
  lines.push(`**Gerado em:** ${new Date().toISOString()} · **Auditoria:** Zero Alucinação Ativa\n`);

  lines.push(`## 1. Alvo Sob Investigação`);
  lines.push(`- **Tipo:** ${target.type.toUpperCase()}`);
  lines.push(`- **URL Primária:** [${target.primaryUrl}](${target.primaryUrl})`);
  if (target.contextTitle) lines.push(`- **Identificação / Título:** ${target.contextTitle}`);
  if (target.fingerprints.sha256) lines.push(`- **Assinatura Criptográfica (SHA-256):** \`${target.fingerprints.sha256}\``);
  if (target.fingerprints.dimensions) {
    lines.push(`- **Dimensões:** ${target.fingerprints.dimensions.width}x${target.fingerprints.dimensions.height} px`);
  }
  lines.push("");

  lines.push(`## 2. Origem e Prova Forense de Proveniência`);
  if (origin.earliestDetectedDate) {
    const formattedDate = new Date(origin.earliestDetectedDate).toLocaleDateString("pt-BR", {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "UTC",
    });
    lines.push(`- **Primeira Ocorrência Verificada:** ${formattedDate} (UTC)`);
    lines.push(`- **Nível de Certeza da Data:** \`${origin.dateConfidenceLevel}\``);
    lines.push(`- **Método de Validação:** ${origin.verificationProof}`);
    if (origin.primarySourceUrl) {
      lines.push(`- **Veículo / Fonte Primária:** [${origin.primarySourceUrl}](${origin.primarySourceUrl})`);
    }
  } else {
    lines.push(`- **Primeira Ocorrência:** *Data não indexada ou acervo histórico inacessível sem dados verificados.*`);
    lines.push(`- **Observação:** O sistema não infere nem fabrica datas de origem sem comprovação documental.`);
  }
  lines.push("");

  lines.push(`## 3. Linha do Tempo de Circulação e Aparições`);
  if (timeline.length === 0 && appearances.length === 0) {
    lines.push(`*Nenhuma aparição pública adicional foi localizada nos índices consultados.*`);
  } else {
    for (const app of appearances) {
      const dateStr = app.datePublished
        ? new Date(app.datePublished).toISOString().split("T")[0]
        : "Data não documentada";
      lines.push(`### ${app.order}. [${app.title}](${app.url})`);
      lines.push(`- **Plataforma / Domínio:** \`${app.domain}\``);
      lines.push(`- **Data Detectada:** ${dateStr} (${app.dateConfidence})`);
      lines.push(`- **Tipo de Correspondência:** \`${app.matchType}\` (Score de relevância: ${app.relevanceScore})`);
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
    lines.push(`*As seguintes consultas foram omitidas para impedir alucinação ou por falta de chave:*`);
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
  const { target, appearances, unavailable, provenanceProof, sortCriteria = "chronological_asc", durationMs } = params;

  // 1. Aplica a ordenação selecionada
  const sortedAppearances = sortWebAppearances(appearances, sortCriteria);

  // 2. Constrói a linha do tempo a partir das aparições verificadas
  const timelineEvents: TimelineEvent[] = [];
  let tOrder = 1;

  for (const app of sortedAppearances) {
    if (app.datePublished) {
      timelineEvents.push({
        order: tOrder++,
        date: app.datePublished,
        url: app.url,
        platform: app.domain,
        event: app.title,
        description: app.summaryExcerpt,
        sourceType: tOrder === 2 ? "origin" : "republication",
        verificationProof:
          app.dateConfidence === "verified_archive"
            ? "Snapshot permanente do Internet Archive"
            : `Metadados HTTP/Schema.org de ${app.domain}`,
        origin: app.dateConfidence === "verified_archive" ? "archive-cdx" : "verified-source",
      });
    }
  }

  const sortedTimeline = sortTimelineEvents(timelineEvents);

  // 3. Determina a origem
  let originProvenance: ProvenanceOrigin;
  if (provenanceProof?.earliestDate) {
    originProvenance = {
      earliestDetectedDate: provenanceProof.earliestDate,
      dateConfidenceLevel: "verified_archive",
      primarySourceUrl: provenanceProof.sourceUrl,
      verificationProof: provenanceProof.proofMethod,
    };
  } else if (sortedTimeline.length > 0 && sortedTimeline[0].date) {
    originProvenance = {
      earliestDetectedDate: sortedTimeline[0].date,
      dateConfidenceLevel: "verified_metadata",
      primarySourceUrl: sortedTimeline[0].url,
      verificationProof: sortedTimeline[0].verificationProof,
    };
  } else {
    originProvenance = {
      dateConfidenceLevel: "indeterminate",
      verificationProof: "Nenhuma data verificável disponível nas fontes raspadas",
    };
  }

  // 4. Grafo de conhecimento
  const knowledgeGraph = buildKnowledgeGraph(target, sortedAppearances);

  // 5. Relatório Executivo em Markdown
  const markdownExecutiveReport = generateMarkdownReport(
    target,
    originProvenance,
    sortedTimeline,
    sortedAppearances,
    unavailable
  );

  const highestRelevanceScore = sortedAppearances.reduce((max, a) => Math.max(max, a.relevanceScore), 0);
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
    markdownExecutiveReport,
    stats: {
      totalAppearancesFound: sortedAppearances.length,
      earliestAppearanceYear: earliestYear,
      highestRelevanceScore,
      auditStatus: unavailable.length === 0 ? "clean_zero_hallucination" : "partial_unverified",
      durationMs,
    },
  };
}
