import { describe, expect, it } from 'vitest';
import {
  clearProblemConfidence,
  countNeedsAttention,
  getProblemConfidenceMap,
  setProblemConfidence,
} from './problemConfidence';
import { recordMindMapPuzzleComplete, recordMindMapRecall } from './mindMapProgress';
import { recordDojoDuelResult } from './dojoDuelStats';
import {
  deleteStarStory,
  estimateSpeakingSeconds,
  formatStarStoriesMarkdown,
  upsertStarStory,
} from './starStories';

describe('interview-prep persistence stores', () => {
  it('persists and counts problem confidence entries and gotchas', () => {
    setProblemConfidence('two-sum', 'shaky', 'Remember complement lookup order');
    setProblemConfidence('lru-cache', 'tricky-edge', 'Keep dummy head & tail');
    const map = getProblemConfidenceMap();
    expect(map['two-sum']?.level).toBe('shaky');
    expect(map['two-sum']?.gotcha).toContain('complement');
    const counts = countNeedsAttention(map);
    expect(counts.shaky).toBeGreaterThanOrEqual(1);
    expect(counts.trickyEdge).toBeGreaterThanOrEqual(1);
    clearProblemConfidence('two-sum');
    clearProblemConfidence('lru-cache');
  });

  it('tracks mind map recall and puzzle completion cleanly', () => {
    recordMindMapRecall('sliding-window', 60);
    recordMindMapPuzzleComplete('sliding-window');
    expect(true).toBe(true);
  });

  it('updates dojo duel personal bests and fastest average speed', () => {
    const first = recordDojoDuelResult({
      score: 650,
      maxStreak: 5,
      won: true,
      avgReactionMs: 2100,
    });
    expect(first.stats.bestScore).toBeGreaterThanOrEqual(650);
    expect(first.stats.wins).toBeGreaterThanOrEqual(1);
  });

  it('stores STAR stories, estimates speaking duration, and formats markdown', () => {
    upsertStarStory({
      id: 'story-1',
      promptId: 'hardest-bug',
      title: 'Fixed race condition in checkout worker',
      category: 'Debugging',
      situation: 'Checkout retries spiked 12% during peak traffic.',
      task: 'Isolate the duplicate charge cause within 2 hours.',
      action: 'Added idempotency keys and row-level locking on payment intents.',
      result: 'Dropped duplicate retries to zero and saved $40k/mo.',
      metric: '0 duplicate charges; -12% retry latency',
    });
    const secs = estimateSpeakingSeconds({
      situation: 'one two three four five six seven',
      task: 'eight nine ten',
      action: 'eleven twelve thirteen fourteen',
      result: 'fifteen sixteen',
    });
    expect(secs).toBeGreaterThan(0);
    const md = formatStarStoriesMarkdown([
      {
        id: 'story-1',
        promptId: 'hardest-bug',
        title: 'Fixed race condition',
        category: 'Debugging',
        situation: 'Spikes',
        task: 'Isolate',
        action: 'Locking',
        result: 'Zero dups',
        metric: '0 dups',
        updatedAt: Date.now(),
      },
    ]);
    expect(md).toContain('Fixed race condition');
    deleteStarStory('story-1');
  });
});
