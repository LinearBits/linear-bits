/** @vitest-environment happy-dom */
import { useState, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ImageIcon } from 'lucide-react';
import type { Item } from '@/content/types';
import type { ProblemStudioMemory } from '../problemStudioMemory';
import { buildAsideWidgets, languageKeyForSampleCode } from './builtins';
import { MEMORY_SCENE_WIDGET_ID, SAMPLE_CODE_WIDGET_ID } from './widgetIds';

const stageNav = vi.hoisted(() => ({ requestStudioStage: vi.fn(() => true) }));

vi.mock('@/surfaces/learning/learn/studio/studioStageNav', () => stageNav);

vi.mock('@/surfaces/learning/learn/studio/components/typealong/TypeAlongSnippet', () => ({
  TypeAlongSnippet: ({
    code,
    dock,
    fill,
    languageSelect,
    codeShape,
    onOpenRunPage,
  }: {
    code: string;
    dock?: ReactNode;
    fill?: boolean;
    languageSelect?: boolean;
    codeShape?: boolean;
    onOpenRunPage?: () => void;
  }) => (
    <div
      className="tal-snippet"
      data-fill={fill ? 'true' : 'false'}
      data-language-select={languageSelect ? 'true' : 'false'}
      data-code-shape={codeShape ? 'true' : 'false'}
    >
      <pre data-testid="snippet">{code}</pre>
      {dock ? <div className="tal-snippet__run-dock">{dock}</div> : null}
      {onOpenRunPage ? (
        <button tabIndex={0} type="button" onClick={onOpenRunPage}>
          Open Run workspace
        </button>
      ) : null}
    </div>
  ),
}));

vi.mock('../IllustrationPhotoGallery', () => ({
  IllustrationPhotoGallery: () => <div data-testid="illustrate" />,
}));

vi.mock('../LowestSetBitIoCanvas', () => ({
  LowestSetBitIoCanvas: () => <div data-testid="lowest-bit" />,
}));

vi.mock('./ProblemMemoryWidgets', () => ({
  buildProblemMemoryWidgets: (_item: unknown, memory: unknown, memoryLoading?: boolean) =>
    memory || memoryLoading
      ? [
          {
            id: 'memory-scene',
            title: 'Complement ledger',
            icon: ImageIcon,
            order: -40,
            description: 'Memory scene',
            body: <div data-testid="memory-scene" />,
            Preview: () => <div>scene preview</div>,
          },
        ]
      : [],
}));

vi.mock('@/surfaces/learning/learn/premium/premiumFeatures', () => ({
  EXTRA_SOLUTIONS: 'extra_solutions',
}));

vi.mock('@/surfaces/learning/learn/premium/PremiumFeatureUpsell', () => ({
  PremiumFeatureUpsell: ({
    title,
    lede,
    token,
  }: {
    title: string;
    lede: string;
    token?: { targetId: string };
  }) => (
    <div role="note" data-token-target={token?.targetId}>
      {title} {lede}
    </div>
  ),
}));

// The upsell spends against the PROBLEM, so the leaf has to resolve which one
// it is standing on. The real hook reads the live catalog, which no unit test
// populates.
vi.mock('@/surfaces/learning/learn/tokens/useProblemTokenAccess', () => ({
  useProblemTokenAccess: () => ({
    unlockedFor: () => false,
    targetIdFor: (itemId: string) => itemId,
  }),
}));

vi.mock('@/surfaces/learning/learn/premium/lockedAffordances', () => ({
  LockedSection: ({ title, description }: { title: string; description?: string }) => (
    <section data-testid="locked-section" data-title={title}>
      {title}
      {description ? <p>{description}</p> : null}
    </section>
  ),
}));

const item: Item = {
  id: 'two-sum',
  kind: 'problem',
  title: 'Two Sum',
  tags: [],
  difficulty: 'Easy',
  status: 'todo',
  prereqs: [],
  courseId: 'alg',
  topicId: 'arrays',
  curriculumRole: 'practice',
  requiredForCompletion: false,
  skillIds: [],
  learningObjectives: [],
  contentVersion: '1',
};

beforeEach(() => {
  stageNav.requestStudioStage.mockClear();
});

describe('languageKeyForSampleCode', () => {
  it('normalizes common language aliases', () => {
    expect(languageKeyForSampleCode('Go')).toBe('go');
    expect(languageKeyForSampleCode('golang')).toBe('go');
    expect(languageKeyForSampleCode('python3')).toBe('python');
  });
});

describe('sample-code sibling pager', () => {
  it('uses the canonical Scene Book identity with or without Hub memory', () => {
    const withoutMemory = buildAsideWidgets({
      item,
      illustrationInput: null,
      showLowestBit: false,
    });
    const withMemory = buildAsideWidgets({
      item,
      illustrationInput: null,
      showLowestBit: false,
      memory: { id: 'two-sum-sorted' } as ProblemStudioMemory,
    });

    for (const widgets of [withoutMemory, withMemory]) {
      expect(widgets.map(({ id, order }) => ({ id, order }))).toEqual([
        { id: MEMORY_SCENE_WIDGET_ID, order: -40 },
      ]);
    }
  });

  it('keeps a single illustration widget while memory is loading', () => {
    const widgets = buildAsideWidgets({
      item,
      illustrationInput: null,
      showLowestBit: false,
      memoryLoading: true,
    });

    expect(widgets.map((widget) => widget.id)).toEqual(['memory-scene']);
  });

  it('hides the pager when there is only one solution', () => {
    const widgets = buildAsideWidgets({
      item,
      illustrationInput: null,
      showLowestBit: false,
      sampleCode: {
        text: 'func one() {}',
        lang: 'go',
      },
    });
    const sample = widgets.find((widget) => widget.id === SAMPLE_CODE_WIDGET_ID);
    expect(sample).toBeTruthy();
    render(<>{sample!.body}</>);
    expect(screen.queryByRole('group', { name: /Solution methods/i })).toBeNull();
    expect(screen.getByTestId('snippet').textContent).toBe('func one() {}');
    expect(document.querySelector('.tal-snippet')?.getAttribute('data-language-select')).toBe(
      'true',
    );
    expect(document.querySelector('.tal-snippet')?.getAttribute('data-code-shape')).toBe('true');
  });

  it('omits the language dropdown for database problems', () => {
    const widgets = buildAsideWidgets({
      item: { ...item, tags: ['database'] },
      illustrationInput: null,
      showLowestBit: false,
      sampleCode: {
        text: 'SELECT 1;',
        lang: 'sql',
      },
    });
    render(<>{widgets.find((widget) => widget.id === SAMPLE_CODE_WIDGET_ID)!.body}</>);
    expect(document.querySelector('.tal-snippet')?.getAttribute('data-language-select')).toBe(
      'false',
    );
  });

  it('shows a prev/next pager for same-language solutions', () => {
    const onSelectSibling = vi.fn();
    const widgets = buildAsideWidgets({
      item,
      illustrationInput: null,
      showLowestBit: false,
      sampleCode: {
        text: 'func brute() {}',
        lang: 'go',
        approachLabel: 'Brute force',
        siblings: [
          { variantIndex: 0, approachLabel: 'Brute force' },
          { variantIndex: 1, approachLabel: 'Hash map' },
        ],
        siblingIndex: 0,
        onSelectSibling,
      },
    });
    const sample = widgets.find((widget) => widget.id === SAMPLE_CODE_WIDGET_ID);
    render(<>{sample!.body}</>);

    const pager = screen.getByRole('group', { name: /Solution methods/i });
    expect(pager.className).toContain('problem-aside-sample-code__pager');
    expect(pager.closest('.tal-snippet__run-dock')).toBeTruthy();
    expect(pager.querySelector('.problem-aside-sample-code__pager-label')?.textContent).toBe(
      'Brute force',
    );
    expect(pager.querySelector('.problem-aside-sample-code__pager-count')?.textContent).toBe('1/2');

    fireEvent.click(screen.getByRole('button', { name: 'Next solution' }));
    expect(onSelectSibling).toHaveBeenCalledWith(1);

    fireEvent.click(screen.getByRole('button', { name: 'Open Run workspace' }));
    expect(stageNav.requestStudioStage).toHaveBeenCalledWith(expect.anything(), 'run');
    expect(screen.getByRole('group', { name: /Solution methods/i })).toBe(pager);
  });

  it('selects the previous same-language solution via pager', () => {
    const onSelectSibling = vi.fn();
    const widgets = buildAsideWidgets({
      item,
      illustrationInput: null,
      showLowestBit: false,
      sampleCode: {
        text: 'func hash() {}',
        lang: 'go',
        approachLabel: 'Hash map',
        isAlternative: true,
        siblings: [
          { variantIndex: 0, approachLabel: 'Brute force' },
          { variantIndex: 2, approachLabel: 'Hash map' },
        ],
        siblingIndex: 1,
        onSelectSibling,
      },
    });
    render(<>{widgets.find((widget) => widget.id === SAMPLE_CODE_WIDGET_ID)!.body}</>);

    const pager = screen.getByRole('group', { name: /Solution methods/i });
    expect(pager.querySelector('.problem-aside-sample-code__pager-label')?.textContent).toBe(
      'Hash map',
    );
    expect(pager.querySelector('.problem-aside-sample-code__pager-count')?.textContent).toBe('2/2');
    expect(
      screen.getByText('The walkthrough and Scene Book describe the reference method.'),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Previous solution' }));
    expect(onSelectSibling).toHaveBeenCalledWith(0);
  });

  it('keeps keyboard focus in the solution pager at either boundary', () => {
    function PagerHarness() {
      const [active, setActive] = useState(0);
      const widgets = buildAsideWidgets({
        item,
        illustrationInput: null,
        showLowestBit: false,
        sampleCode: {
          text: active === 0 ? 'func first() {}' : 'func second() {}',
          lang: 'go',
          siblings: [
            { variantIndex: 0, approachLabel: 'First' },
            { variantIndex: 1, approachLabel: 'Second' },
          ],
          siblingIndex: active,
          onSelectSibling: setActive,
        },
      });
      return <>{widgets.find((widget) => widget.id === SAMPLE_CODE_WIDGET_ID)!.body}</>;
    }

    render(<PagerHarness />);
    const next = screen.getByRole('button', { name: 'Next solution' });
    const previous = screen.getByRole('button', { name: 'Previous solution' });
    next.focus();
    fireEvent.click(next);
    expect((next as HTMLButtonElement).disabled).toBe(true);
    expect(document.activeElement).toBe(previous);

    fireEvent.click(previous);
    expect((previous as HTMLButtonElement).disabled).toBe(true);
    expect(document.activeElement).toBe(next);
  });

  it('shows published sample code without a purchase prompt', () => {
    const widgets = buildAsideWidgets({
      item,
      illustrationInput: null,
      showLowestBit: false,
      sampleCode: { text: 'func one() {}', lang: 'go', isAlternative: true },
    });
    render(<>{widgets.find((widget) => widget.id === SAMPLE_CODE_WIDGET_ID)!.body}</>);
    expect(screen.queryByRole('note')).toBeNull();
    expect(
      screen.getByText(/walkthrough and Scene Book describe the reference method/i),
    ).toBeTruthy();
  });

  it('fills the type-along when sample-code is the sole aside widget', () => {
    const alone = buildAsideWidgets({
      item,
      illustrationInput: null,
      showLowestBit: false,
      sampleCode: { text: 'func one() {}', lang: 'go' },
    });
    render(<>{alone.find((widget) => widget.id === SAMPLE_CODE_WIDGET_ID)!.body}</>);
    expect(document.querySelector('.tal-snippet')?.getAttribute('data-fill')).toBe('true');
  });

  it('fills the type-along when a memory scene sits above sample-code', () => {
    const stacked = buildAsideWidgets({
      item,
      illustrationInput: null,
      showLowestBit: false,
      memory: { id: 'two-sum-sorted' } as ProblemStudioMemory,
      sampleCode: { text: 'func one() {}', lang: 'go' },
    });
    expect(stacked.some((widget) => widget.id === 'memory-scene')).toBe(true);
    render(<>{stacked.find((widget) => widget.id === SAMPLE_CODE_WIDGET_ID)!.body}</>);
    expect(document.querySelector('.tal-snippet')?.getAttribute('data-fill')).toBe('true');
  });

  it('keeps siblings without onSelectSibling from rendering a dead pager', () => {
    const widgets = buildAsideWidgets({
      item,
      illustrationInput: null,
      showLowestBit: false,
      sampleCode: {
        text: 'func one() {}',
        lang: 'go',
        siblings: [
          { variantIndex: 0, approachLabel: 'Solution' },
          { variantIndex: 1, approachLabel: 'Alt' },
        ],
        siblingIndex: 0,
      },
    });
    render(<>{widgets.find((widget) => widget.id === SAMPLE_CODE_WIDGET_ID)!.body}</>);
    expect(screen.queryByRole('group', { name: /Solution methods/i })).toBeNull();
  });

  it('keeps a named Solution code lock when practice is withheld and no text arrived', () => {
    const widgets = buildAsideWidgets({
      item,
      illustrationInput: null,
      showLowestBit: false,
      sampleCodeLocked: true,
    });
    const sample = widgets.find((widget) => widget.id === SAMPLE_CODE_WIDGET_ID);
    expect(sample).toBeTruthy();
    render(<>{sample!.body}</>);
    expect(screen.getByTestId('locked-section').getAttribute('data-title')).toBe('Solution code');
    expect(screen.getByText('The reference solution and type-along.')).toBeTruthy();
    const ghost = screen.getByTestId('locked-code-preview').querySelector('[aria-hidden="true"]');
    expect(ghost).toBeTruthy();
    expect(ghost?.textContent).toContain('func solve(xs []int, k int) int {');
  });

  it('does not invent a sample-code leaf when practice is open and no text arrived', () => {
    const widgets = buildAsideWidgets({
      item,
      illustrationInput: null,
      showLowestBit: false,
    });
    expect(widgets.some((widget) => widget.id === SAMPLE_CODE_WIDGET_ID)).toBe(false);
  });
});
