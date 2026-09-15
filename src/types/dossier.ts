/**
 * Nexus Extractor Pro — Modelo de Dados do Dossie de Investigacao Assistida
 * 
 * Regras estritas:
 * 1. Zero emojis em textos, constantes ou enums.
 * 2. Toda informacao produzida pela IA possui um status de origem e verificacao.
 * 3. Toda afirmacao importante (Claim) aponta para evidencias literais (Evidence).
 */

export type DossierStatus = "draft" | "processing" | "ready" | "needs-review" | "error";

export type OriginType = "source" | "summary" | "inference" | "user";

export type VerificationStatus = "unverified" | "supported" | "contradicted" | "review-needed";

export type CaptureMethod = "selection" | "main-content" | "dom";

export type SummaryLevel = "one-sentence" | "key-points" | "executive" | "technical";

export type EntityType = "person" | "organization" | "location" | "date" | "technology" | "product" | "value";

export type AIAvailability =
  | "available"
  | "downloadable"
  | "downloading"
  | "unavailable"
  | "unsupported"
  | "error";

export type AITask =
  | "prompt"
  | "summarize"
  | "translate"
  | "detect-language"
  | "extract-entities";

export interface SourceLocator {
  selector?: string;
  startOffset?: number;
  endOffset?: number;
  paragraphIndex?: number;
}

export interface Source {
  id: string;
  url: string;
  title: string;
  domain: string;
  author?: string;
  publishedAt?: string;
  capturedAt: string;
  language?: string;
  captureMethod: CaptureMethod;
  rawHash?: string;
  contentHash: string;
  paragraphsCount: number;
  status: "captured" | "partial" | "blocked" | "failed";
}

export interface Evidence {
  id: string;
  sourceId: string;
  quote: string;
  context?: string;
  locator?: SourceLocator;
  evidenceType: "quote" | "table" | "metadata" | "selection";
  capturedAt: string;
}

export interface Claim {
  id: string;
  text: string;
  sourceIds: string[];
  evidenceIds: string[];
  origin: OriginType;
  confidence: number; // 0.0 a 1.0
  verificationStatus: VerificationStatus;
}

export interface Entity {
  id: string;
  name: string;
  type: EntityType;
  evidenceIds: string[];
  mentionsCount: number;
}

export interface Summary {
  id: string;
  level: SummaryLevel;
  content: string;
  sourceIds: string[];
  createdAt: string;
  isLocal: boolean;
  model: string;
}

export interface Analysis {
  id: string;
  question?: string;
  answer: string;
  claims: Claim[];
  uncertainties: string[];
  contradictions: string[];
  followUpQuestions: string[];
  createdAt: string;
}

export interface Note {
  id: string;
  content: string;
  author: string;
  createdAt: string;
  linkedEvidenceIds?: string[];
}

export interface InformationGap {
  id: string;
  description: string;
  importance: "low" | "medium" | "high";
}

export interface Contradiction {
  id: string;
  claimIdA: string;
  claimIdB: string;
  explanation: string;
}

export interface ProcessingRun {
  id: string;
  task: string;
  provider: "chrome-builtin" | "edge-builtin" | "remote-fallback" | "heuristic";
  modelName: string;
  startedAt: string;
  completedAt: string;
  durationMs: number;
  status: "success" | "partial" | "error" | "cancelled";
  errorMessage?: string;
}

export interface Dossier {
  id: string;
  title: string;
  description?: string;
  status: DossierStatus;
  createdAt: string;
  updatedAt: string;
  sources: Source[];
  evidence: Evidence[];
  claims: Claim[];
  entities: Entity[];
  summaries: Summary[];
  analyses: Analysis[];
  notes: Note[];
  contradictions: Contradiction[];
  gaps: InformationGap[];
  processingRuns: ProcessingRun[];
}

export interface CapturedPagePayload {
  title: string;
  author?: string;
  publishedAt?: string;
  domain: string;
  url: string;
  language?: string;
  content: string;
  cleanParagraphs: string[];
  headings: string[];
  links: Array<{ text: string; url: string }>;
  tables: Array<{ headers: string[]; rows: string[][] }>;
  images: Array<{ src: string; alt?: string }>;
  sourceQuality: "high" | "medium" | "low" | "unknown";
  captureMethod: CaptureMethod;
  capturedAt: string;
}

// ============================================================================
// Nexus Dossier v2 — Contrato de Inteligencia, Rastreabilidade e Zero Alucinacao
// ============================================================================

export type TargetMediaType = "image" | "text" | "video" | "profile" | "webpage";

export type DateConfidenceLevel =
  | "verified_archive"         // Captura do PROPRIO ativo no Internet Archive (o arquivo existia nesta data)
  | "archive_page_snapshot"    // Captura da PAGINA no Internet Archive (nao prova que o ativo ja estava nela)
  | "declared_metadata"        // Data de publicacao declarada pela pagina (Schema.org datePublished, article:published_time)
  | "server_reported_modified" // HTTP Last-Modified / og:updated_time: modificacao, nao publicacao
  | "verified_metadata"        // Legado: metadado de pagina sem distincao de origem
  | "serp_estimate"            // Snippet de buscador com data de indexacao
  | "commons_upload"           // Envio do arquivo identico ao Wikimedia Commons (nao prova a criacao da imagem)
  | "indeterminate";           // Nao verificada / privada / desconhecida

export type AppearanceMatchType =
  | "source_page"     // Pagina onde a midia foi capturada: contexto, nao aparicao externa
  | "full_match"      // Buscador reporta correspondencia total (pode ser copia redimensionada)
  | "exact_image"     // Reservado a hash identico confirmado
  | "partial_crop"
  | "visually_similar"
  | "exact_quote"
  | "keyframe_match"
  | "mention";

export type SortCriteria =
  | "chronological_asc"   // Mais antiga (origem) para mais recente
  | "chronological_desc"  // Mais recente para mais antiga
  | "relevance_desc";     // Maior similaridade/autoridade

export interface DossierV2Target {
  type: TargetMediaType;
  primaryUrl: string;
  sourcePageUrl?: string;
  contextTitle?: string;
  fingerprints: {
    sha256?: string;
    pHash?: string;
    dimensions?: { width: number; height: number };
    byteLength?: number;
    mimeType?: string;
  };
  textSnippet?: string;
}

export interface ProvenanceOrigin {
  earliestDetectedDate?: string;
  dateConfidenceLevel: DateConfidenceLevel;
  originalPublisher?: string;
  primarySourceUrl?: string;
  verificationProof: string;
}

export type ResultImportEngine = "google_lens" | "tineye" | "yandex" | "bing" | "baidu" | "lenso";

export type AppearanceSource =
  | "wikimedia_commons"
  | "google_lens"
  | "google_vision"
  | "user_provided"
  | "source_page"
  // Links importados pelo usuario da pagina de resultados de um buscador (openspec/changes/assisted-result-import)
  | `found_via_${ResultImportEngine}`;

/** Links para o usuario abrir a busca reversa no proprio navegador (uso manual permitido). */
export interface ManualSearchLinks {
  googleLens: string;
  tineye: string;
  yandex: string;
  bingVisual: string;
}

/** Cota do plano gratuito do SerpApi (Account API, nao consome busca). */
export interface ProviderQuota {
  provider: "serpapi";
  searchesLeft?: number;
  searchesPerMonth?: number;
  renewalDate?: string;
  checked: boolean;
  reason?: string;
}

export interface WebAppearance {
  id: string;
  order: number;
  url: string;
  title: string;
  domain: string;
  datePublished?: string;
  dateConfidence: DateConfidenceLevel;
  platform: string;
  matchType: AppearanceMatchType;
  relevanceScore: number; // 0.0 a 1.0
  summaryExcerpt: string;
  author?: string;
  verifiedStatus: "accessible_200" | "failed" | "unverified";
  httpStatus?: number;
  archiveSnapshotUrl?: string;
  /** Quem encontrou a aparicao (wikimedia_commons, google_lens, google_vision, user_provided, source_page) */
  source?: AppearanceSource;
}

export interface TimelineEvent {
  order: number;
  date: string;
  url?: string;
  platform: string;
  event: string;
  description: string;
  sourceType: "origin" | "archive" | "republication" | "discussion" | "current";
  verificationProof: string;
  origin: "verified-source" | "archive-cdx" | "metadata" | "ai-inference";
}

export interface KnowledgeGraphNode {
  id: string;
  label: string;
  type: "Target" | "Publisher" | "Entity" | "Platform" | "Author";
  metadata?: Record<string, any>;
}

export interface KnowledgeGraphEdge {
  from: string;
  to: string;
  relation: "published_at" | "cites" | "depicts" | "reposted_by" | "matches";
  confidence?: number;
}

export interface KnowledgeGraph {
  nodes: KnowledgeGraphNode[];
  edges: KnowledgeGraphEdge[];
}

export interface UnverifiedLimitation {
  field: string;
  reason: string;
}

export interface NexusDossierV2 {
  schemaVersion: "2.0";
  dossierId: string;
  timestampUtc: string;
  target: DossierV2Target;
  originProvenance: ProvenanceOrigin;
  timelineOfAppearances: TimelineEvent[];
  webAppearances: WebAppearance[];
  knowledgeGraph: KnowledgeGraph;
  unverifiedOrUnavailable: UnverifiedLimitation[];
  /** Busca manual no navegador do usuario (TinEye, Lens, Yandex, Bing) */
  manualSearchLinks?: ManualSearchLinks;
  providerQuota?: ProviderQuota;
  markdownExecutiveReport: string;
  stats: {
    totalAppearancesFound: number;
    /** Sites distintos entre as aparicoes externas (dominio registravel) */
    distinctSites?: number;
    earliestAppearanceYear?: number;
    highestRelevanceScore: number;
    // Diz so se todas as fontes configuradas responderam; nao certifica ausencia de erro
    auditStatus: "all_sources_queried" | "partial_unverified";
    durationMs: number;
  };
}

