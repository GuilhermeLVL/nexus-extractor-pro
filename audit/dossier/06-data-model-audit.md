# Auditoria do Modelo de Dados do Dossie de Investigacao

## 1. Modelo de Dominio Estruturado

O dossie nao pode ser um bloco monolitico de texto. Ele deve ser uma entidade relacional em memoria e persistivel em `chrome.storage.local`:

```ts
export type DossierStatus = "draft" | "processing" | "ready" | "needs-review" | "error";

export type OriginType = "source" | "summary" | "inference" | "user";

export type VerificationStatus = "unverified" | "supported" | "contradicted" | "review-needed";

export interface Source {
  id: string;
  url: string;
  title: string;
  domain?: string;
  author?: string;
  publishedAt?: string;
  capturedAt: string;
  language?: string;
  captureMethod: "selection" | "main-content" | "dom";
  rawHash?: string;
  contentHash?: string;
  status: "captured" | "partial" | "blocked" | "failed";
}

export interface Evidence {
  id: string;
  sourceId: string;
  quote: string;
  context?: string;
  locator?: {
    selector?: string;
    startOffset?: number;
    endOffset?: number;
  };
  evidenceType: "quote" | "table" | "metadata" | "selection";
}

export interface Claim {
  id: string;
  text: string;
  sourceIds: string[];
  evidenceIds: string[];
  origin: OriginType;
  confidence?: number; // 0.0 a 1.0
  verificationStatus: VerificationStatus;
}

export interface Entity {
  id: string;
  name: string;
  type: "person" | "organization" | "location" | "date" | "technology" | "product" | "value";
  evidenceIds: string[];
  mentionsCount: number;
}

export interface Summary {
  id: string;
  level: "one-sentence" | "key-points" | "executive" | "technical";
  content: string;
  sourceIds: string[];
  createdAt: string;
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
```

## 2. Garantia de Imutabilidade e Integridade

- Toda afirmacao (`Claim`) e vinculada a um ou mais IDs de evidencia (`evidenceIds`).
- Se uma evidencia for apagada pelo usuario, a afirmacao associada tem seu status alterado para `review-needed`.
- Cada fonte (`Source`) possui um hash SHA-256 do conteudo textual limpo (`contentHash`), permitindo dedup e deteccao de versoes de pagina.
