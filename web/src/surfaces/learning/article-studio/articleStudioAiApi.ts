import { apiUrl } from '@linearbits/shared/api/request';
import type {
  StudioAIAction,
  YouTubeStudioAIGenerateRequest,
  YouTubeStudioAIGenerateResponse,
  YouTubeStudioAIStatus,
} from './articleStudioApiTypes';
import { canSyncOverNetwork, studioRequest } from './articleStudioHttp';

const STUDIO_AI_KEY_STORAGE = 'linear-youtube-studio:openai-config:v1';
const studioAIStorageKey = (memberAccountId?: string | null) =>
  memberAccountId ? `${STUDIO_AI_KEY_STORAGE}:${memberAccountId}` : STUDIO_AI_KEY_STORAGE;
const studioAIPath = (suffix: string, memberAccountId?: string | null) =>
  memberAccountId ? `/api/studio/youtube/ai/${suffix}` : `/api/admin/youtube/ai/${suffix}`;
const studioAIHeaders = (memberAccountId?: string | null): Record<string, string> =>
  memberAccountId ? { 'X-LinearBits-Studio-Account': memberAccountId } : {};

interface StoredOpenAIConfig {
  apiKey?: string;
  model: string;
}

function maskAIKeyHint(key: string): string {
  const chars = Array.from(key.trim());
  if (chars.length === 0) return '';
  if (chars.length <= 8) return 'sk-•••';
  return `${chars.slice(0, 4).join('')}•••${chars.slice(-4).join('')}`;
}

function writeLocalAIConfig(model: string, memberAccountId?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(studioAIStorageKey(memberAccountId), JSON.stringify({ model }));
  } catch {
    // Ignore storage quota errors
  }
}

function readLocalAIConfig(memberAccountId?: string | null): StoredOpenAIConfig {
  if (typeof window === 'undefined') return { model: 'gpt-4o' };
  try {
    const raw = window.localStorage.getItem(studioAIStorageKey(memberAccountId));
    if (!raw) return { model: 'gpt-4o' };
    const parsed = JSON.parse(raw) as Partial<StoredOpenAIConfig>;
    return {
      ...(parsed.apiKey ? { apiKey: parsed.apiKey } : {}),
      model: parsed.model || 'gpt-4o',
    };
  } catch {
    return { model: 'gpt-4o' };
  }
}

export async function fetchStudioAIStatus(
  memberAccountId?: string | null,
): Promise<YouTubeStudioAIStatus> {
  const localCfg = readLocalAIConfig(memberAccountId);
  const fallback: YouTubeStudioAIStatus = {
    configured: Boolean(localCfg.apiKey),
    serverConfigured: false,
    profileConfigured: false,
    sessionConfigured: Boolean(localCfg.apiKey),
    provider: 'openai',
    activeModel: localCfg.model || 'gpt-4o',
    availableModels: ['gpt-4o', 'gpt-4o-mini', 'o3-mini'],
    ...(localCfg.apiKey ? { keyHint: `${localCfg.apiKey.slice(0, 4)}•••` } : {}),
  };

  if (!canSyncOverNetwork()) return fallback;
  try {
    const res = await window.fetch(apiUrl(studioAIPath('status', memberAccountId)), {
      method: 'GET',
      credentials: 'include',
      headers: studioAIHeaders(memberAccountId),
    });
    if (!res.ok) return fallback;
    const data = (await res.json()) as YouTubeStudioAIStatus;
    if (
      localCfg.apiKey &&
      data.profileConfigured &&
      data.keyHint === maskAIKeyHint(localCfg.apiKey)
    ) {
      writeLocalAIConfig(localCfg.model, memberAccountId);
    }
    return {
      ...data,
      configured: data.configured || Boolean(localCfg.apiKey),
      activeModel: data.activeModel || localCfg.model || 'gpt-4o',
    };
  } catch {
    return fallback;
  }
}

export async function saveStudioAIConfig(
  input: {
    apiKey?: string;
    model?: string;
    clear?: boolean;
  },
  memberAccountId?: string | null,
): Promise<YouTubeStudioAIStatus> {
  const current = readLocalAIConfig(memberAccountId);
  const nextModel = input.model || current.model || 'gpt-4o';
  const nextKey = input.clear ? undefined : input.apiKey?.trim() || current.apiKey;

  if (!canSyncOverNetwork()) {
    writeLocalAIConfig(nextModel, memberAccountId);
    return {
      configured: false,
      serverConfigured: false,
      profileConfigured: false,
      sessionConfigured: false,
      provider: 'openai',
      activeModel: nextModel,
      availableModels: ['gpt-4o', 'gpt-4o-mini', 'o3-mini'],
    };
  }
  const status = await studioRequest<YouTubeStudioAIStatus>(
    studioAIPath('config', memberAccountId),
    {
      method: 'POST',
      headers: studioAIHeaders(memberAccountId),
      body: JSON.stringify({
        apiKey: nextKey ?? '',
        model: nextModel,
        clear: Boolean(input.clear),
      }),
    },
  );
  writeLocalAIConfig(nextModel, memberAccountId);
  return status;
}

function buildClientSideAIFallback(
  req: YouTubeStudioAIGenerateRequest,
): YouTubeStudioAIGenerateResponse {
  const action: StudioAIAction = req.action || 'article_copilot';
  const title = req.title?.trim() || 'Algorithmic Invariant Walkthrough';
  const pattern = req.pattern?.trim() || 'Arrays & Hashing';
  const difficulty = req.difficulty?.trim() || 'Medium';
  const concept =
    req.keyConcept?.trim() ||
    `Check the ${pattern} invariant before mutating state so every scan stays single-pass.`;
  const baseBody = (req.transcript || req.articleMarkdown || '').trim();

  const articleBody = `# ${title}

> **Core Invariant:** ${concept}

## 1. Why Recognition Fails Under Interview Pressure

When solving **${title}** (${pattern} · ${difficulty}), memorizing code templates breaks down the moment a constraint changes. Anchor on the physical invariant instead.

## 2. Step-by-Step Invariant Trace

${baseBody || `Walk through the input once and verify the ${pattern} invariant before mutating state.`}

\`\`\`java
// Invariant-first implementation for ${title}
// 1. Query existing state for the invariant match
// 2. Commit current element and advance
\`\`\`

## 3. The #1 Candidate Trap

> **Watch Out:** Always check the lookup invariant before inserting or mutating the current state so an index never matches itself.`;

  return {
    action,
    source: 'studio-engine',
    provider: 'studio-template',
    model: 'offline template',
    title,
    subtitle: `How the ${pattern} invariant turns brute-force guesswork into a single-pass proof.`,
    transcript: '',
    articleBody,
    summary: `Synthesized ${action} for ${title} (${pattern}).`,
    keyConcept: concept,
    youtubeDesc: '',
    thumbnailIdea: '',
    hooks: [],
    titles: [],
    shorts: [],
    tags: [pattern.toLowerCase().replace(/\s+/g, '-'), difficulty.toLowerCase(), 'openai-copilot'],
    reviewNotes: [],
    generatedAt: new Date().toISOString(),
  };
}

export async function generateWithStudioAI(
  req: YouTubeStudioAIGenerateRequest,
  memberAccountId?: string | null,
): Promise<YouTubeStudioAIGenerateResponse> {
  const localCfg = readLocalAIConfig(memberAccountId);
  const payload: YouTubeStudioAIGenerateRequest = {
    ...req,
    model: req.model || localCfg.model || 'gpt-4o',
    ...(req.apiKey || localCfg.apiKey ? { apiKey: req.apiKey || localCfg.apiKey } : {}),
  };

  if (!canSyncOverNetwork()) return buildClientSideAIFallback(payload);
  return studioRequest<YouTubeStudioAIGenerateResponse>(studioAIPath('generate', memberAccountId), {
    method: 'POST',
    headers: studioAIHeaders(memberAccountId),
    body: JSON.stringify(payload),
  });
}
