export type MediaType = 'img' | 'gif' | 'video' | 'svg' | 'audio';
export type ViewMode = 'gallery' | 'feed' | 'table';
export type WorkspaceProfile = 'user' | 'artist' | 'dev' | 'developer' | 'researcher';

/**
 * De onde veio o link associado a uma midia (extension/content.js, resolveElementContext).
 * `self` e a ancora que envolve a propria midia (a imagem que e, na verdade, um link);
 * `post` e o permalink da publicacao; `profile` e o perfil de quem publicou;
 * `card` sao os demais links do mesmo cartao. "Externo" nao e um kind: e derivavel
 * comparando o hostname do link com `item.sourceDomain`.
 */
export type MediaLinkKind = 'self' | 'post' | 'profile' | 'card';

export interface MediaLink {
  /** URL absoluta, http(s), sem fragmento. Ate 300 caracteres. */
  url: string;
  /** Texto da ancora; sem texto, o dominio. Ate 60 caracteres. */
  label: string;
  kind: MediaLinkKind;
}

/** Uma copia de uma imagem repetida (src/utils/repostClusters.ts). */
export interface RepostCopy {
  id: number;
  authorName?: string;
  profileUrl?: string;
  postUrl?: string;
  /** Data de publicacao em formato de maquina; ausente quando a pagina so mostrava texto ("3 h"). */
  publishedAtIso?: string;
  isEarliest: boolean;
}

/**
 * Copias visualmente iguais desta midia NA LISTA CAPTURADA. Derivado pela acao "Encontrar
 * repetidas" (pHash); nao e capturado nem prova autoria original na internet.
 */
export interface RepostGroup {
  size: number;
  distinctAuthors: number;
  /** Quantas copias tem data comparavel. Com menos de 2, nao da para dizer qual veio primeiro. */
  datedCount: number;
  earliestId: number | null;
  copies: RepostCopy[];
}

export interface MediaItem {
  /** Presente depois de "Encontrar repetidas", quando a midia tem copias na lista. */
  repostGroup?: RepostGroup;
  /** true quando `title` foi herdado do titulo da pagina (imagem sem legenda/alt/title). */
  titleFromPage?: boolean;
  id: number;
  src: string;
  type: MediaType;
  title?: string;
  alt?: string;
  width?: number;
  height?: number;
  sizeEstimate?: string;
  mimeType?: string;
  fileSizeBytes?: number;
  elementId?: string; // ID of the DOM element on the page for "Espiar"
  /** Midia encontrada em iframe (sem acesso ao elemento a partir do frame principal) */
  crossOriginFrame?: boolean;
  frameUrl?: string;
  /** Estilos computados reais do elemento na pagina (CSS->Tailwind) */
  computedStyles?: Record<string, string>;
  originTag?: string;
  videoUrl?: string; // Original video watch URL
  postUrl?: string; // Exact permalink to post/reel/video
  thumbSrc?: string; // Captured high-res thumbnail data URL or poster
  scrollOffset?: number; // Y scroll position when captured for deep scroll navigation
  isProtectedStream?: boolean; // YouTube or DRM protected video
  sourceDomain?: string; // Multitab origin (e.g. "pinterest.com", "instagram.com", "youtube.com")
  sourceUrl?: string; // Full URL of the tab where media was mined
  sourceTitle?: string; // Page title of the origin tab
  sourceTabId?: number; // Tab ID
  discoveredAt?: number;
  aiAnalysis?: {
    tags: string[];
    caption?: string;
    category?: string;
    palette?: string[];
    imageToPrompt?: {
      midjourney?: string;
      flux?: string;
    };
    detectedObjects?: string[];
  };
  contextualData?: {
    author?: {
      name: string;
      handle?: string;
      avatar?: string;
      /** Link do perfil de quem publicou (a ancora do autor dentro do cartao). */
      profileUrl?: string;
    };
    /** Links associados a esta midia, ja deduplicados e em ordem de prioridade. Ate 5. */
    links?: MediaLink[];
    publishedAt?: {
      raw?: string;
      isoDate?: string;
      timestampUtc?: number;
    };
    caption?: string;
    nearbyHeadings?: string[];
    surroundingText?: string;
    structuredSchema?: {
      headline?: string;
      datePublished?: string;
      publisher?: string;
      keywords?: string[];
    };
    commentsCount?: number;
    commentsSample?: {
      id: string;
      author: string;
      avatar?: string;
      text: string;
      timeAgo?: string;
      upvotes?: number;
      hasAttachment?: boolean;
    }[];
    isCommentAttachment?: boolean;
    parentCommentText?: string;
    parentPostUrl?: string;
  };
  osintIntelligence?: {
    exifData?: {
      make?: string;
      model?: string;
      dateTime?: string;
      software?: string;
      gps?: {
        lat: number;
        lng: number;
      };
    };
    generatedDorks?: {
      label: string;
      query: string;
      engine: 'google' | 'twitter' | 'reddit';
    }[];
    waybackSnapshot?: {
      available: boolean;
      url?: string;
      timestamp?: string;
    };
  };
}

export interface ExtractorConfig {
  maxMedia: number;
  deepMining: boolean;
  scrollSpeed: number;
  minSize: number;
  fileNamePattern: string; // e.g. "{domain}_{type}_{index}"
  zipExport: boolean;
  /** Conversao de WebP/AVIF no ZIP em lote (RF-USR-03); 'original' mantem os bytes */
  convertModernFormats?: 'original' | 'png' | 'jpeg';
  autoPlayInFeed: boolean;
  isExtensionPaused?: boolean;
}

export interface SimulatedWebsite {
  id: string;
  name: string;
  category: string;
  iconName: string;
  description: string;
  posts: SimulatedPost[];
}

export interface SimulatedPost {
  id: string;
  author: {
    name: string;
    handle: string;
    avatar: string;
  };
  timeAgo: string;
  caption: string;
  media: {
    type: MediaType;
    src: string;
    alt: string;
    width: number;
    height: number;
  }[];
  likes: number;
  commentsCount: number;
  commentsHidden?: boolean;
  hiddenComments?: {
    author: string;
    avatar: string;
    text: string;
    gifUrl?: string;
  }[];
}

// ----------------------------------------------------
// Filtros Avançados & Tratativas de Mídia
// ----------------------------------------------------

export type ResolutionTier = 'all' | '4k' | 'fhd' | 'hd' | 'standard' | 'icon';
export type AspectCategory = 'all' | 'landscape' | 'portrait' | 'square';
export type ChromaticHue = 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'purple' | 'light' | 'dark';
export type MediaSortOrder = 'default' | 'pixels-desc' | 'pixels-asc' | 'title-asc';

export interface AdvancedFilterOptions {
  resolutionTier: ResolutionTier;
  aspectRatio: AspectCategory;
  onlyTransparent: boolean;
  dominantColorHue: ChromaticHue | null;
  sortBy: MediaSortOrder;
}

export interface FaviconExportItem {
  name: string;
  size: number;
  dataUrl: string;
}

export interface RawScrapedComment {
  id: string;
  author: string;
  avatar?: string;
  text: string;
  timestamp?: string;
  upvotes?: number;
  platform?: string;
  /** Comentario ao qual este responde (arvore, RF-SRC-03); ausente = primeiro nivel. */
  parentId?: string;
  /** Profundidade na discussao (0 = primeiro nivel). */
  depth?: number;
}

export interface ScrapedSourceData {
  url: string;
  domain: string;
  title: string;
  author?: string;
  publishedAt?: string;
  mainTextExcerpt: string;
  commentsCount: number;
  comments: RawScrapedComment[];
  status: 'scraped' | 'failed' | 'cached';
  error?: string;
}

export interface AnalyzedComment {
  id: string;
  author: string;
  text: string;
  platform: string;
  sentiment: 'positive' | 'neutral' | 'negative' | 'critical' | 'technical';
  relevanceScore: number; // 0 a 100
  topicCategory: string;
  highlightReason?: string;
}

export interface CommentTopicCluster {
  topicName: string;
  percentage: number;
  description: string;
  representativeQuote: string;
}

export interface AudienceProfile {
  name: string;
  percentage: number;
  keyInterests: string[];
  engagementType: string;
  demographicContext: string;
}

export interface ImageVectorData {
  pHash: string;
  hammingBaseline?: number;
  aspectRatio: string;
  dimensions?: { width: number; height: number };
  colorPalette: string[];
  dominantHue?: string;
  featureVectorSummary?: string;
}

export interface AiAnalysisData {
  success: boolean;
  source: string;
  caption: string;
  category: string;
  tags: string[];
  palette: string[];
  detectedObjects: string[];
  detectedText?: string[];
  mediaFormat?: 'image' | 'video' | 'gif' | 'svg' | 'canvas';
  imageToPrompt: {
    midjourney: string;
    flux: string;
  };
  latencyMs?: number;
  trace?: any;
}

/** Origem de cada dado do dossie: evidencia coletada ou inferencia de modelo. */
export type DossierDataOrigin = 'page-context' | 'scraped-source' | 'wikipedia' | 'ai-inference';

export interface NexusOriginDossier {
  success?: boolean;
  /** true somente quando o modelo (Gemini ou Ollama) respondeu de fato. */
  aiUsed?: boolean;
  aiModel?: string;
  aiError?: string;
  /** Primeira etapa: so evidencias; a inferencia de IA vem numa segunda chamada. */
  aiPending?: boolean;
  aiPendingModel?: string;
  source?: string;
  latencyMs?: number;
  entityName: string;
  /** Como a entidade foi identificada (ex.: primeiro resultado da Wikipedia). */
  entityBasis?: string;
  contextSummary: string;
  category?: string;
  mediaFormat?: 'image' | 'video' | 'gif' | 'svg' | 'canvas';
  detectedText?: string[];
  earliestDateEstimate?: string;
  primarySourceEstimate?: string;
  provenanceTimeline: {
    period: string;
    event: string;
    description: string;
    sourceType?: 'original' | 'remaster' | 'viral' | 'current';
    origin?: DossierDataOrigin;
  }[];
  crossPlatformFootprint: {
    platform: string;
    relevance: 'high' | 'medium' | 'low';
    queryUrl: string;
    notes: string;
  }[];
  publicSentimentSummary?: {
    dominantSentiment: string;
    overallTone: string;
    summaryText: string;
    topicClusters: CommentTopicCluster[];
    origin?: DossierDataOrigin;
  };
  audienceProfiles?: AudienceProfile[];
  curatedComments?: AnalyzedComment[];
  scrapedSources?: ScrapedSourceData[];
  imageVector?: ImageVectorData;
  forensicMetadata?: {
    aspectRatio?: string;
    dimensions?: string;
    sha256?: string;
    mimeType?: string;
    byteLength?: number;
    pHashEstimate?: string;
    verdict?: string;
    colorPalette?: string[];
    paletteOrigin?: 'ai-vision';
  };
  knowledge?: { entityName: string; description: string; extract: string; url: string; language: 'pt' | 'en' };
  /** Campos que nao puderam ser obtidos, com o motivo. */
  unavailable?: { field: string; reason: string }[];
  markdownDossier: string;
  directSearchLinks?: {
    googleLens: string;
    tineye: string;
    yandex: string;
    bingVisual: string;
  };
}

export interface QuoteItem {
  id: string;
  text: string;
  author: string;
  work?: string;
  year?: string;
  context?: string;
  tags?: string[];
  language?: string;
  wikiquoteUrl?: string;
}

export interface PhilosopherProfile {
  id: string;
  name: string;
  era?: string;
  movements?: string[];
  description?: string;
  birthYear?: string;
  deathYear?: string;
  canonicalWorks?: string[];
  contemporaries?: string[];
  image?: string;
  wikidataId?: string;
}

export interface ConceptParallel {
  concept: string;
  authors: string[];
  summary: string;
  movement: string;
  similarityScore: number;
}

export interface CitationExport {
  abnt: string;
  apa: string;
  chicago: string;
  bibtex: string;
  markdown: string;
  cslJson?: string;
}


export interface TelemetryMetric {
  id: string;
  timestamp: number;
  endpoint: string;
  latencyMs: number;
  tokensInput?: number;
  tokensOutput?: number;
  success: boolean;
  error?: string;
  feedback?: 'positive' | 'negative';
}

