import type { StudioArticleStatus, StudioArticleVersionSummary } from './articleDrafts';

export type StudioAIAction =
  | 'script_polish'
  | 'script_hook'
  | 'script_merge_flagship'
  | 'script_shorts'
  | 'script_publish_pack'
  | 'script_to_article'
  | 'article_to_script'
  | 'article_copilot'
  | 'hook_generator'
  | 'shorts_repurpose'
  | 'seo_metadata';

export interface StudioArticleSummaryRecord {
  slug: string;
  title: string;
  subtitle: string;
  status: StudioArticleStatus;
  category: string;
  difficulty: string;
  pattern: string;
  readMinutes: number;
  featured: boolean;
  isBookmarked: boolean;
  isStaged: boolean;
  stagedNote: string;
  isArchived?: boolean;
  archivedAt?: string;
  summary: string;
  invariant: string;
  activeVersionNumber?: number;
  versions?: StudioArticleVersionSummary[];
  tags: string[];
  reviewNotes: string;
  updatedAt: string;
}

export interface YouTubeStudioAIStatus {
  configured: boolean;
  serverConfigured?: boolean;
  profileConfigured?: boolean;
  sessionConfigured?: boolean;
  provider: string;
  activeModel: string;
  availableModels: string[];
  keyHint?: string;
}

export interface YouTubeStudioAIGenerateRequest {
  action: StudioAIAction;
  model?: string;
  apiKey?: string;
  scriptId?: string;
  title?: string;
  pattern?: string;
  difficulty?: string;
  keyConcept?: string;
  transcript?: string;
  problemTranscript?: string;
  methodTranscript?: string;
  articleMarkdown?: string;
  customPrompt?: string;
}

export interface YouTubeStudioAIGenerateResponse {
  action: StudioAIAction;
  source: 'openai' | 'studio-engine';
  provider: string;
  model: string;
  title: string;
  subtitle: string;
  transcript: string;
  articleBody: string;
  summary: string;
  keyConcept: string;
  youtubeDesc: string;
  thumbnailIdea: string;
  hooks: string[];
  titles: string[];
  shorts: Array<{ title: string; script: string }>;
  tags: string[];
  reviewNotes: string[];
  generatedAt: string;
}
