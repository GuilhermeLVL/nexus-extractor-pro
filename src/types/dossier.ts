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
