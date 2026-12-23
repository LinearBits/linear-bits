/**
 * @vitest-environment happy-dom
 */
import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Item } from '@/content/types';
import type { MemorizeCard, ProblemBlock } from './deckModel';

const loads = vi.hoisted(() => new Map<string, (entry: unknown) => void>());
vi.mock('@/surfaces/learning/learn/scenes/sceneRecallLoader', () => ({
  loadSceneBookEntry: (id: string) => new Promise((resolve) => loads.set(id, resolve)),
}));
vi.mock('@/surfaces/learning/learn/scenes/sceneLock', () => ({
  readableScenes: () => [{}],
  openingScene: (entry: { title: string }) => ({
    title: entry.title,
    trigger: 't',
    art: { kind: 'image', src: '/x.png' },
  }),
}));
vi.mock('@/store/user-prefs/sceneChoicePrefs', () => ({ useSceneChoice: () => undefined }));
vi.mock('@/surfaces/learning/learn/marks/useProblemMarksAccount', () => ({
  usePersonalizationAccess: () => ({ canMark: false }),
}));
vi.mock('./deckCardChrome', () => ({
  DeckCardHeader: () => null,
  DeckCta: () => null,
  OpenStudioLink: () => null,
}));

import { MemorizeCardView } from './MemorizeCardView';

const block = (id: string) =>
  ({
    item: { id, title: id, kind: 'problem', courseId: 'arrays', tags: [] } as unknown as Item,
    tags: [],
    cards: [],
    quizCount: 0,
  }) as unknown as ProblemBlock;
const card = (id: string) =>
  ({ kind: 'memorize', key: `${id}:m`, sceneEntryId: id }) as MemorizeCard;
const entry = (id: string) => ({
  title: `Scene ${id}`,
  problem: {
    id,
    mnemonic: `M ${id}`,
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
    steps: [],
    pitfall: '',
  },
});

describe('MemorizeCardView', () => {
  it('never shows the previous problem scene while the next one loads', async () => {
    const props = { problemIndex: 0, problemCount: 2, onContinue: vi.fn() };
    const view = render(<MemorizeCardView card={card('a')} block={block('a')} {...props} />);
    await act(async () => loads.get('a')?.(entry('a')));
    expect(await screen.findByText('Scene a')).toBeTruthy();

    view.rerender(<MemorizeCardView card={card('b')} block={block('b')} {...props} />);
    expect(screen.queryByText('Scene a')).toBeNull();
    expect(screen.getByRole('status', { name: 'Loading memory scene' })).toBeTruthy();

    await act(async () => loads.get('b')?.(entry('b')));
    expect(await screen.findByText('Scene b')).toBeTruthy();
  });

  it('falls back to the problem glyph when the scene does not exist', async () => {
    const props = { problemIndex: 0, problemCount: 1, onContinue: vi.fn() };
    render(<MemorizeCardView card={card('gone')} block={block('gone')} {...props} />);
    await act(async () => loads.get('gone')?.(null));

    expect(await screen.findByText('Picture the approach, then prove it below.')).toBeTruthy();
    expect(screen.queryByRole('status', { name: 'Loading memory scene' })).toBeNull();
  });
});
