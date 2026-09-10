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
  elementId?: string; // ID of the DOM element on the page for "Espiar"
  originTag?: string;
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
  fileNamePattern: string; // e.g. "nexus_{type}_{index}"
  zipExport: boolean;
  autoPlayInFeed: boolean;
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
