/**
 * @vitest-environment happy-dom
 */
import { catalogAssetUrl } from '@linearbits/shared/assets';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { registerSurfaceSlots } from '@/components/shared/surfaceSlotRegistry';
import { loadProblemMemoryRoomButton } from '@/shell/memoryLanguageChunks';
import { DataStructureCabinGalleryButton } from '@/surfaces/learning/learn/memory-scenes/DataStructureCabinGallery';
import { palaceMemorySceneAssetPath } from '@/lib/memory/palaceMemorySceneAssets';
import type { LessonDef } from '@/content/lessons';
import { packLessonById } from '@/plugins/authoringCatalog.testSupport';
import NotebookLessonView from './NotebookLessonView';
import { partitionMicroCodingLessonBlocks, type IndexedLessonBlock } from '../lessonPagePartition';
import type { LessonBookViewProps } from '../LessonBookView';

// The masthead's memory-room button now follows the problem's own access, so an
// open item would fetch its room on render. These tests are not about rooms —
// hold the payload idle, which is the state they were written against.
// The masthead carries the orbit trigger, whose first read is a network call
// this harness forbids. These tests are about the masthead, not reactions.
const enterMemoryRooms = vi.hoisted(() => vi.fn());

vi.mock('@/store/workspace', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/store/workspace')>()),
  useOptionalWorkspaceNavigation: () => ({
    openProblem: vi.fn(),
    enterMemoryRooms,
  }),
}));

vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/surfaces/learning/learn/premium/CatalogItemGate')>()),
  useCatalogItemAccess: () => ({ state: 'open' as const }),
}));

vi.mock('@/surfaces/learning/learn/orbit/OrbitButton', () => ({
  OrbitButton: () => null,
}));

vi.mock('@/surfaces/learning/learn/studio/chrome/ProblemPager', () => ({
  ProblemPager: () => <nav aria-label="Lesson pagination">1 / 40</nav>,
  ProblemPagerKeys: () => null,
  resolveStudioPagerNeighbors: () => null,
  useProblemPagerNavigation: () => ({ navigate: () => false }),
}));
vi.mock('@/hooks/useProblemPager', () => ({
  resolveStudioPagerNeighbors: () => null,
  useProblemPagerNavigation: () => ({ navigate: () => false }),
}));

vi.mock('./notebookLessonContent', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./notebookLessonContent')>();
  const { NOTEBOOK_LESSON_AUTHORING_CONTENT } =
    await import('./notebookLessonAuthoringContent.testSupport');
  return { ...actual, NOTEBOOK_LESSON_CONTENT: NOTEBOOK_LESSON_AUTHORING_CONTENT };
});

const LEFT: IndexedLessonBlock[] = [
  {
    index: 0,
    block: {
      kind: 'prose',
      text: 'Every runnable lesson uses the same outer shell. `package main` names it.',
    },
  },
  { index: 1, block: { kind: 'heading', level: 2, text: 'Syntax you will recognize' } },
  {
    index: 2,
    block: {
      kind: 'table',
      withHeadings: true,
      rows: [
        ['Go shape', 'Meaning'],
        ['package main', 'Declare an executable package.'],
      ],
    },
  },
];

const RIGHT: IndexedLessonBlock[] = [
  { index: 3, block: { kind: 'heading', level: 2, text: 'Run the smallest complete version' } },
  {
    index: 4,
    block: {
      kind: 'callout',
      tone: 'warn',
      title: 'Semantic trap',
      text: '`Println` inserts spaces; `Printf` follows its format string exactly.',
    },
  },
  { index: 5, block: { kind: 'keyPoints', points: ['Runnable Go needs package main.'] } },
];

function baseProps(bookId: string): LessonBookViewProps {
  return {
    bookId,
    titleId: 'lesson-title',
    title: 'A complete Go program has a small, fixed shape',
    isMicroCodingLesson: true,
    done: false,
    onToggleComplete: vi.fn(),
    left: LEFT,
    right: RIGHT,
    renderBlock: (entry) => (
      <div key={entry.index} data-testid={`std-block-${entry.index}`}>
        std
      </div>
    ),
    guide: <aside>guide</aside>,
    position: { current: 1, total: 40 },
  };
}

function realLessonProps(lesson: LessonDef): LessonBookViewProps {
  const { left, right } = partitionMicroCodingLessonBlocks(lesson.blocks);
  return { ...baseProps(lesson.id), title: lesson.title, left, right };
}

function expectFullNotebookDressing(container: HTMLElement) {
  expect(container.querySelector('.nb-defbox')).toBeTruthy();
  expect(container.querySelector('.lesson-block--nb-figures')).toBeTruthy();
  expect(container.querySelector('.lesson-block--nb-comic')).toBeTruthy();
  expect(container.querySelector('.nb-masthead__quiz')).toBeTruthy();
  expect(
    container.querySelector('.nb-verbflow') ?? container.querySelector('.nb-circles'),
  ).toBeTruthy();
}

describe('NotebookLessonView', () => {
  afterEach(() => {
    cleanup();
    enterMemoryRooms.mockReset();
    registerSurfaceSlots({
      ProblemMemoryRoomButton: null,
      DataStructureCabinGalleryButton: null,
    });
  });
  it('boxes the first paragraph after a heading and reads the rest of the block on below it', async () => {
    const left: IndexedLessonBlock[] = [
      { index: 0, block: { kind: 'heading', level: 2, text: 'What is a limit?' } },
      {
        index: 1,
        block: {
          kind: 'prose',
          text: 'A limit is where $f(x)$ heads.\n\n* Left side\n* Right side',
        },
      },
    ];
    const { container } = render(
      <NotebookLessonView
        {...baseProps('ext-demo-limits')}
        isMicroCodingLesson={false}
        courseTitle="Calculus"
        left={left}
        right={[]}
        renderBlock={(entry) => (
          <div key={entry.index} data-testid={`std-block-${entry.index}`}>
            {entry.block.kind === 'prose' ? entry.block.text : 'std'}
          </div>
        )}
        lessonBody={{
          notebookContent: { definition: { keyword: 'Limit', examples: ['x -> 1'] } },
        }}
      />,
    );
    const box = container.querySelector('.nb-defbox');
    expect(box?.textContent).toContain('A limit is where');
    expect(box?.textContent).not.toContain('Left side');
    expect(screen.getByTestId('std-block-1').textContent).toBe('* Left side\n* Right side');
    await waitFor(() => expect(box?.querySelector('.katex')).toBeTruthy());
    expect(container.querySelector('.nb-masthead__tab')?.textContent).toContain('Calculus');
  });

  it('draws the comic over the first warn callout only and names a course-less lesson plainly', () => {
    const warn = (index: number, title: string): IndexedLessonBlock => ({
      index,
      block: { kind: 'callout', tone: 'warn', title, text: 'Careful.' },
    });
    const { container } = render(
      <NotebookLessonView
        {...baseProps('ext-demo-comic')}
        isMicroCodingLesson={false}
        left={[{ index: 0, block: { kind: 'prose', text: 'Intro.' } }, warn(1, 'First trap')]}
        right={[warn(2, 'Second trap')]}
        lessonBody={{
          notebookComic: {
            title: 'Two friends',
            panels: [
              { speaker: 'a', mood: 'smug', code: 'print(1)', output: '1', bubble: 'One.' },
              { speaker: 'b', mood: 'worried', code: 'print(2)', output: '2', bubble: 'Two.' },
            ],
          },
        }}
      />,
    );
    expect(container.querySelectorAll('.lesson-block--nb-comic')).toHaveLength(1);
    expect(container.querySelector('.lesson-block--nb-comic')?.textContent).toContain('First trap');
    expect(container.querySelector('.nb-masthead__tab')?.textContent).toContain('Lesson');
    expect(container.querySelector('.nb-masthead__tab')?.textContent).not.toContain('Micro');
  });

  it('renders server-delivered figures, dialogue, and quiz for an unbundled lesson', () => {
    const notebookContent = {
      definition: { keyword: 'SERVER LESSON', examples: ['package main'] },
      anatomy: {
        title: 'Anatomy of the delivered lesson',
        lines: [{ code: 'package main', note: 'entry package', tone: 'blue' }],
        caption: 'The entry package names the program.',
      },
      nestedCircles: {
        title: 'Parts of the program',
        outer: 'program',
        chain: ['package main'],
        aside: 'entry shape',
        caption: 'One package starts the file.',
      },
      quiz: {
        questions: [
          {
            prompt: 'Which package starts an executable Go program?',
            choices: ['main', 'library'],
            answerIndex: 0,
            explanation: 'package main marks an executable program.',
          },
        ],
      },
    };
    const { container } = render(
      <NotebookLessonView
        {...baseProps('server-only-lesson')}
        lessonBody={{
          notebookContent,
          notebookComic: {
            title: 'A two-step lesson',
            panels: [
              { speaker: 'a', mood: 'smug', code: 'print(1)', output: '1', bubble: 'First.' },
              { speaker: 'b', mood: 'worried', code: 'print(2)', output: '2', bubble: 'Second.' },
            ],
          },
        }}
      />,
    );
    expectFullNotebookDressing(container);
    fireEvent.click(screen.getByRole('button', { name: /Quiz/ }));
    expect(screen.getByRole('dialog').textContent).toContain(
      'Which package starts an executable Go program?',
    );
  });

  it('renders the full notebook dressing for a real java-micro lesson', () => {
    const lesson = packLessonById.get('java-micro-program-shape-output') as unknown as
      LessonDef | undefined;
    expect(lesson).toBeTruthy();
    const { container } = render(<NotebookLessonView {...realLessonProps(lesson!)} />);
    expectFullNotebookDressing(container);
  });

  it('renders the full notebook dressing for a real python-micro lesson', () => {
    const lesson = packLessonById.get('python-micro-complete-script-output') as unknown as
      LessonDef | undefined;
    expect(lesson).toBeTruthy();
    const { container } = render(<NotebookLessonView {...realLessonProps(lesson!)} />);
    expectFullNotebookDressing(container);
  });

  it('names both speakers and their code output in the lesson dialogue', () => {
    render(<NotebookLessonView {...baseProps('go-tiny-program-shape-output')} />);
    const first = screen.getByRole('group', { name: 'Panel 1, speaker A' });
    const second = screen.getByRole('group', { name: 'Panel 2, speaker B' });
    for (const panel of [first, second]) {
      expect(panel.textContent).toContain('Code:');
      expect(panel.textContent).toContain('Output:');
    }
  });

  it('renders the dialogue supplied in the fetched lesson body', () => {
    const lessonBody = {
      notebookComic: {
        title: 'The server lesson exchange',
        panels: [
          { speaker: 'a', mood: 'smug', code: 'print(1)', output: '1', bubble: 'First idea.' },
          {
            speaker: 'b',
            mood: 'worried',
            code: 'print(2)',
            output: '2',
            bubble: 'Second idea fixes it.',
          },
        ],
      },
    };
    render(
      <NotebookLessonView {...baseProps('go-tiny-program-shape-output')} lessonBody={lessonBody} />,
    );
    expect(screen.getByText('The server lesson exchange')).toBeTruthy();
    expect(screen.getByText('First idea.')).toBeTruthy();
    expect(screen.getByText('Second idea fixes it.')).toBeTruthy();
  });

  it('replaces registry-matched blocks with notebook figures for the gated lesson', () => {
    const { container } = render(
      <NotebookLessonView {...baseProps('go-tiny-program-shape-output')} />,
    );

    expect(container.querySelector('.nb-defbox')).toBeTruthy();
    expect(container.querySelector('.nb-defbox__keyword')?.textContent).toContain('PROGRAM SHELL');
    expect(container.querySelector('.lesson-block--nb-figures')).toBeTruthy();
    expect(container.querySelector('.nb-cheatsheet')).toBeTruthy();
    expect(container.querySelector('.lesson-block--nb-comic')).toBeTruthy();
    expect(container.querySelector('.nb-masthead__quiz')).toBeTruthy();
    expect(container.querySelector('[data-testid="std-block-0"]')).toBeNull();
    expect(container.querySelector('[data-testid="std-block-1"]')).toBeTruthy();
  });

  it('renders the notebook masthead with the hand-lettered title and lesson badge', () => {
    const { container } = render(
      <NotebookLessonView {...baseProps('go-tiny-program-shape-output')} />,
    );
    expect(container.querySelector('.nb-masthead__title')?.textContent).toBe(
      'A complete Go program has a small, fixed shape',
    );
    expect(container.querySelector('.nb-masthead__badge')).toBeTruthy();
  });

  it('hosts the catalog pager on the masthead binding', () => {
    const { container } = render(
      <NotebookLessonView {...baseProps('go-tiny-program-shape-output')} />,
    );
    const pager = screen.getByLabelText('Lesson pagination');
    expect(pager).toBeTruthy();
    expect(pager.closest('.nb-masthead__binding')).toBeTruthy();
    expect(container.querySelector('.nb-masthead__pager, .nb-masthead__binding')).toBeTruthy();
  });

  it('keeps long lesson titles in a separate masthead leaf track from the binding pager', () => {
    const longTitle = 'Starred unpacking and slice assignment reshape sequences in place';
    const { container } = render(
      <NotebookLessonView
        {...baseProps('python-micro-slice-unpack-surgery')}
        title={longTitle}
        microLanguage="Python"
        topicTitle="Lists & Grids"
        position={{ current: 9, total: 50 }}
      />,
    );
    const grid = container.querySelector('.lesson-topbar__inner--book');
    const leftLeaf = grid?.querySelector(':scope > .lesson-book-masthead__leaf--left');
    const binding = grid?.querySelector(':scope > .lesson-book-masthead__binding');
    const rightLeaf = grid?.querySelector(':scope > .lesson-book-masthead__leaf--right');
    const heading = leftLeaf?.querySelector('h1.nb-masthead__title');

    expect(leftLeaf).toBeTruthy();
    expect(binding).toBeTruthy();
    expect(rightLeaf).toBeTruthy();
    expect(heading?.textContent).toBe(longTitle);
    expect(leftLeaf?.contains(binding as Node)).toBe(false);
    expect(binding?.querySelector('[aria-label="Lesson pagination"]')).toBeTruthy();
  });

  it('renders the masthead labels and controls as notebook chips', () => {
    const { container } = render(
      <NotebookLessonView
        {...baseProps('go-tiny-program-shape-output')}
        microLanguage="Go"
        topicTitle="Program shape"
        minutes={7}
      />,
    );

    expect(container.querySelector('.nb-masthead__tab.nb-chip')).toBeTruthy();
    expect(container.querySelector('.nb-masthead__language.nb-chip')?.textContent).toBe('Go');
    expect(container.querySelector('.nb-masthead__topic.nb-chip')?.textContent).toBe(
      'Program shape',
    );
    expect(container.querySelector('.nb-masthead__badge.nb-chip--index')).toBeTruthy();
    expect(container.querySelector('.nb-masthead__runtime.nb-chip')?.textContent).toContain(
      '7 min',
    );
    expect(container.querySelector('.nb-masthead__signals .nb-masthead__runtime')).toBeTruthy();
    expect(container.querySelector('.nb-masthead__signals .nb-masthead__quiz')).toBeTruthy();
    expect(container.querySelectorAll('.nb-masthead__meta .nb-chip--button')).toHaveLength(2);
  });

  it('opens and closes the check-your-knowledge sheet from the masthead quiz chip', () => {
    render(<NotebookLessonView {...baseProps('go-tiny-program-shape-output')} />);
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Quiz/ }));
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('knowledge');
    expect(dialog.querySelector('.nb-quiz-item')).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens the canonical memory scene from an Algorithm Patterns masthead', async () => {
    render(
      <NotebookLessonView
        {...baseProps('pattern-two-pointers')}
        title="Two pointers"
        isMicroCodingLesson={false}
      />,
    );

    fireEvent.click(
      await screen.findByRole('button', { name: 'Open memory scene for Two Pointers' }),
    );

    const dialog = await screen.findByRole('dialog', { name: 'Meet in the Middle' });
    expect(
      dialog
        .querySelector('img[data-pattern-scene-realistic="pattern-two-pointers"]')
        ?.getAttribute('src'),
    ).toBe(catalogAssetUrl('memory-scenes/algorithms-house/two-pointers.webp'));

    fireEvent.click(screen.getByRole('button', { name: 'Show original SVG scene' }));
    await waitFor(() => {
      expect(
        dialog.querySelector('svg[data-pattern-scene-art="pattern-two-pointers"]'),
      ).toBeTruthy();
    });
    expect(dialog.textContent).toContain('Array Motion');
    expect(dialog.textContent).toContain('Read the result, then move only the side');
    expect(screen.queryByRole('region', { name: 'Melody signature for Two Pointers' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Expand memory room' }));
    expect(screen.queryByRole('region', { name: 'Melody signature for Two Pointers' })).toBeNull();
    expect(screen.queryByText('104 BPM')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Return memory room to compact view' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Meet in the Middle' })).toBeNull();
  });

  it('opens the Binary Search Tree Cabin scene for Data Structures > Trees > Recursion instead of routing to Memory House', async () => {
    const { ProblemMemoryRoomButton } = await loadProblemMemoryRoomButton();
    registerSurfaceSlots({
      ProblemMemoryRoomButton,
      DataStructureCabinGalleryButton: DataStructureCabinGalleryButton as never,
    });

    render(
      <NotebookLessonView
        {...baseProps('trees-recursion-subtree')}
        title="Recursion on trees: a subtree is a smaller tree"
        topicTitle="Trees"
        courseTitle="Data Structures"
        isMicroCodingLesson={false}
      />,
    );

    // Must not render a broken problem Memory Room button that falls through to
    // Memory House door 1 (Two Sum II).
    expect(
      screen.queryByRole('button', {
        name: /Open memory room for Recursion on trees: a subtree is a smaller tree/i,
      }),
    ).toBeNull();
    expect(enterMemoryRooms).not.toHaveBeenCalled();

    // Must expose the lesson's designated Binary Search Tree Cabin scene.
    const sceneButton = await screen.findByRole('button', {
      name: 'Open memory scene for Binary Search Tree',
    });
    fireEvent.click(sceneButton);

    const dialog = await screen.findByRole('dialog', { name: 'Every Branch Chooses a Side' });
    expect(
      dialog
        .querySelector('img[data-data-structure-cabin-scene="binary-search-tree"]')
        ?.getAttribute('src'),
    ).toBe(palaceMemorySceneAssetPath('binary-search-tree'));
    expect(enterMemoryRooms).not.toHaveBeenCalled();
  });

  it('does not render a broken problem Memory Room button on Algorithm Patterns or roomless lessons', async () => {
    const { ProblemMemoryRoomButton } = await loadProblemMemoryRoomButton();
    registerSurfaceSlots({
      ProblemMemoryRoomButton,
      DataStructureCabinGalleryButton: DataStructureCabinGalleryButton as never,
    });

    const { rerender } = render(
      <NotebookLessonView
        {...baseProps('pattern-two-pointers')}
        title="Two pointers"
        isMicroCodingLesson={false}
      />,
    );
    expect(
      await screen.findByRole('button', { name: 'Open memory scene for Two Pointers' }),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Open memory room for Two pointers/i })).toBeNull();

    rerender(
      <NotebookLessonView
        {...baseProps('dp-longest-increasing-subsequence')}
        title="Longest increasing subsequence"
        isMicroCodingLesson={false}
      />,
    );
    expect(
      screen.queryByRole('button', {
        name: /Open memory room for Longest increasing subsequence/i,
      }),
    ).toBeNull();
  });

  it('falls through to the standard renderer when a lesson has no registry entry', () => {
    const { container } = render(<NotebookLessonView {...baseProps('some-other-lesson')} />);
    expect(container.querySelector('.nb-defbox')).toBeNull();
    expect(container.querySelector('.nb-masthead__quiz')).toBeNull();
    expect(container.querySelector('[data-testid="std-block-0"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="std-block-5"]')).toBeTruthy();
  });

  it('draws the verb-flow figure once, after the first code block only', () => {
    const code = (index: number): IndexedLessonBlock => ({
      index,
      block: { kind: 'code', lang: 'go', code: `fmt.Println(${index})` },
    });
    const props = baseProps('server-verbflow-lesson');
    const { container } = render(
      <NotebookLessonView
        {...props}
        left={[...LEFT, code(6)]}
        right={[code(7), ...RIGHT, code(8)]}
        lessonBody={{
          notebookContent: {
            verbFlow: {
              title: 'What Printf does',
              format: '%d apples',
              output: '3 apples',
              caption: 'Each verb renders one value.',
              verbs: [{ verb: '%d', value: '3', render: '3', tone: 'blue' }],
            },
          },
        }}
      />,
    );
    const figures = container.querySelectorAll('.nb-verbflow');
    expect(figures).toHaveLength(1);
    const firstScrap = container.querySelector('[data-testid="std-block-6"]')?.closest('.nb-scrap');
    expect(firstScrap?.nextElementSibling).toBe(figures[0]);
  });
});
