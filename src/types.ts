export type MediaType = 'img' | 'gif' | 'video' | 'svg' | 'audio';
export type ViewMode = 'gallery' | 'feed' | 'table';
export type WorkspaceProfile = 'user' | 'artist' | 'dev' | 'developer' | 'researcher';

export interface MediaItem {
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
}

export interface ExtractorConfig {
  maxMedia: number;
  deepMining: boolean;
  scrollSpeed: number;
  minSize: number;
  fileNamePattern: string; // e.g. "{domain}_{type}_{index}"
  zipExport: boolean;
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
// Cognitive Knowledge & Quotes Harvester Types
// ----------------------------------------------------

export type QuoteVerificationStatus = 'canonical' | 'attributed' | 'apocryphal' | 'unverified';

export interface QuoteItem {
  id: string;
  text: string;
  author: string;
  work?: string;
  yearOrEra?: string;
  schoolOrMovement?: string; // e.g. "Estoicismo", "Existencialismo", "Romantismo"
  status: QuoteVerificationStatus;
  sourceUrl?: string;
  tags?: string[];
  associatedMediaId?: number;
  extractedFromUrl?: string;
  extractedAt?: number;
}

export interface PhilosopherProfile {
  name: string;
  wikidataId?: string;
  era?: string;
  birthDeath?: string;
  school?: string;
  notableWorks: string[];
  keyIdeas: string[];
  imageUrl?: string;
  description?: string;
  contemporaryThinkers?: string[];
}

export interface ConceptParallel {
  concept: string; // e.g. "Amor Fati", "Ataraxia", "Imperativo Categórico"
  description: string;
  primaryAuthor: string;
  parallelAuthors: {
    author: string;
    school: string;
    relationType: 'contemporary' | 'influencer' | 'counterpoint' | 'lineage';
    context: string;
  }[];
  relatedQuotes: string[];
}

export interface CitationExport {
  abnt: string;
  apa: string;
  chicago: string;
  bibtex: string;
  markdown: string;
}

