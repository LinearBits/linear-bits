import { createSyncStore } from '@/store/createSyncStore';
import { readStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';

export interface StarStory {
  readonly id: string;
  readonly promptId: string;
  readonly title: string;
  readonly category: string;
  readonly situation: string;
  readonly task: string;
  readonly action: string;
  readonly result: string;
  readonly metric: string;
  readonly updatedAt: number;
}

export interface StarStoriesData {
  readonly stories: readonly StarStory[];
}

export interface StarStoryPrompt {
  readonly id: string;
  readonly title: string;
  readonly category: string;
  readonly prompt: string;
  readonly followUps: readonly string[];
}

export const STAR_STORY_PROMPTS: readonly StarStoryPrompt[] = [
  {
    id: 'hardest-bug',
    title: 'Hardest Production Bug or Outage',
    category: 'Debugging & Reliability',
    prompt: 'Tell me about the most difficult production incident or race condition you debugged.',
    followUps: [
      'How did you isolate root cause vs. symptoms?',
      'What systemic safeguard prevented it from recurring?',
    ],
  },
  {
    id: 'architecture-tradeoff',
    title: 'Architecture Trade-Off or Disagreement',
    category: 'System Design & Influence',
    prompt: 'Describe a technical decision where teammates disagreed on the design.',
    followUps: [
      'What evidence changed minds or aligned the team?',
      'What would you do differently knowing what you know now?',
    ],
  },
  {
    id: 'tight-deadline',
    title: 'Ambiguous Scope Under Tight Deadline',
    category: 'Execution & Ownership',
    prompt: 'Share a project with unclear requirements where you had to ship on a firm deadline.',
    followUps: [
      'What scope did you intentionally cut vs. protect?',
      'How did you communicate risk early to stakeholders?',
    ],
  },
  {
    id: 'performance-win',
    title: 'High-Impact Performance Optimization',
    category: 'Engineering Craft',
    prompt: 'Tell me about a time you dramatically improved latency, throughput, or cost.',
    followUps: [
      'How did you profile before optimizing?',
      'What exact metric moved and how was it verified?',
    ],
  },
  {
    id: 'cross-team',
    title: 'Cross-Team Alignment & Mentoring',
    category: 'Leadership & Collaboration',
    prompt: 'Describe a time you unblocked another team or leveled up a teammate.',
    followUps: [
      'How did you handle conflicting team priorities?',
      'What lasted after you stepped back?',
    ],
  },
  {
    id: 'mistake-recovery',
    title: 'Engineering Mistake & Ownership',
    category: 'Growth & Accountability',
    prompt: 'Tell me about a technical mistake you made that impacted users or teammates.',
    followUps: [
      'How quickly did you surface it?',
      'How did your workflow change permanently afterward?',
    ],
  },
];

const KEY = STORAGE_KEYS.STAR_STORIES;
const EMPTY: StarStoriesData = { stories: [] };

function isStarStoriesData(value: unknown): value is StarStoriesData {
  if (!value || typeof value !== 'object') return false;
  return Array.isArray((value as StarStoriesData).stories);
}

function load(): StarStoriesData {
  const raw = readStorageJson<StarStoriesData>(KEY, EMPTY, isStarStoriesData);
  const cleaned = raw.stories.filter((item): item is StarStory =>
    Boolean(
      item &&
      typeof item === 'object' &&
      typeof item.id === 'string' &&
      typeof item.title === 'string',
    ),
  );
  return { stories: cleaned };
}

const store = createSyncStore<StarStoriesData>(KEY, load);

export function useStarStories(): readonly StarStory[] {
  return store.use().stories;
}

export function upsertStarStory(story: Omit<StarStory, 'updatedAt'>): void {
  const next: StarStory = { ...story, updatedAt: Date.now() };
  store.update((prev) => {
    const idx = prev.stories.findIndex((item) => item.id === next.id);
    if (idx < 0) return { stories: [next, ...prev.stories] };
    const copy = [...prev.stories];
    copy[idx] = next;
    return { stories: copy };
  });
}

export function deleteStarStory(id: string): void {
  store.update((prev) => ({ stories: prev.stories.filter((item) => item.id !== id) }));
}

export function estimateSpeakingSeconds(
  story: Pick<StarStory, 'situation' | 'task' | 'action' | 'result'>,
): number {
  const text = `${story.situation} ${story.task} ${story.action} ${story.result}`.trim();
  if (!text) return 0;
  const words = text.split(/\s+/).filter(Boolean).length;
  // ~140 spoken words per minute is natural technical interview pacing.
  return Math.round((words / 140) * 60);
}

export function formatStarStoriesMarkdown(stories: readonly StarStory[]): string {
  if (stories.length === 0)
    return '# Behavioral & Technical STAR Story Bank\n\n_No stories drafted yet._';
  const sections = stories.map((story) =>
    [
      `## ${story.title} (${story.category})`,
      story.metric.trim() ? `**Headline Metric:** ${story.metric.trim()}` : '',
      `- **Situation:** ${story.situation.trim() || '—'}`,
      `- **Task:** ${story.task.trim() || '—'}`,
      `- **Action:** ${story.action.trim() || '—'}`,
      `- **Result:** ${story.result.trim() || '—'}`,
    ]
      .filter(Boolean)
      .join('\n'),
  );
  return ['# Behavioral & Technical STAR Story Bank', '', ...sections].join('\n\n');
}
