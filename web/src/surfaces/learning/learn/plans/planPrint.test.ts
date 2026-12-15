import { describe, expect, it, vi } from 'vitest';
import type { Item } from '@/content';
import {
  buildPlanPrintHtml,
  escapePlanPrintHtml,
  preparePlanPrint,
  renderPlanPrintInPopup,
  type PrintablePlan,
} from './planPrint';

const item = {
  id: 'p1',
  kind: 'problem',
  pluginId: 'p1',
  title: 'Window <script>',
  summary: 'Practice safely.',
  difficulty: 'Medium',
  tags: ['sliding-window', 'strings'],
  status: 'todo',
  prereqs: [],
  courseId: 'strings',
  topicId: 'windows',
  curriculumRole: 'practice',
  requiredForCompletion: false,
  skillIds: [],
  learningObjectives: [],
  contentVersion: '1',
} as Item;

const plan: PrintablePlan = {
  title: 'Signal Sprint',
  notes: 'Do not peek <early>.',
  problems: [
    {
      item,
      brief: {
        statements: ['Find a <window>.', 'Keep the invariant true.'],
        points: [],
        pattern: 'Sliding window',
        recipe: 'Expand, then shrink.',
        pitfall: 'Do not forget the left pointer.',
        cases: [{ label: 'Example', input: '<input>', output: '<output>' }],
        runnerCases: [],
      },
      code: { lang: 'python', text: 'def solve():\n    return "<safe>"' },
      timeComplexity: 'O(n)',
      spaceComplexity: 'O(k)',
    },
  ],
};

describe('plan printing', () => {
  it('escapes dynamic content before placing it in a print document', () => {
    expect(escapePlanPrintHtml('<script>')).toBe('&lt;script&gt;');
    const html = buildPlanPrintHtml('cheat-sheet', plan);

    expect(html).toContain('Window &lt;script&gt;');
    expect(html).toContain('return &quot;&lt;safe&gt;&quot;');
    expect(html).not.toContain('Window <script>');
    const hostile = buildPlanPrintHtml('plan', {
      ...plan,
      problems: [
        {
          ...plan.problems[0]!,
          item: {
            ...item,
            difficulty: 'Easy" onclick="alert(1)' as unknown as NonNullable<Item['difficulty']>,
          },
        },
      ],
    });
    expect(hostile).toContain('difficulty--easyonclickalert1');
    expect(hostile).toContain('Easy&quot; onclick=&quot;alert(1)');
    expect(hostile).not.toContain('onclick="alert');
  });

  it('prints brief cues without their inline markdown', () => {
    const html = buildPlanPrintHtml('cheat-sheet', {
      ...plan,
      problems: [
        {
          ...plan.problems[0]!,
          brief: {
            ...plan.problems[0]!.brief,
            recipe: '**Serialize**: preorder DFS with markers.',
          },
        },
      ],
    });
    // The cheat sheet printed "**Serialize**:" with its asterisks.
    expect(html).toContain('Serialize: preorder DFS with markers.');
    expect(html).not.toContain('**');
  });

  it('keeps a no-answer practice booklet separate from the solution key', () => {
    const html = buildPlanPrintHtml('problems', plan);

    expect(html).toContain('Your approach');
    expect(html).toContain('60-minute study rhythm');
    expect(html).not.toContain('Reference implementation');
  });

  it('prints a weekly plan with a timed optional mock', () => {
    const html = buildPlanPrintHtml('plan', plan);

    expect(html).toContain('Week 1');
    expect(html).toContain('Optional timed mock');
    expect(html).toContain('70 minutes');
    expect(html).toContain('class="when"');
    expect(html).not.toContain('def solve');
  });

  it('keeps the reference solution on the answer key only', () => {
    expect(buildPlanPrintHtml('problems', plan)).not.toContain('def solve');
    expect(buildPlanPrintHtml('cheat-sheet', plan)).toContain('def solve');
    expect(buildPlanPrintHtml('plan', { ...plan, problems: [] })).toContain(
      'This plan has no printable problems yet.',
    );
  });

  it('prints a step the viewer may not read as a title-only page', async () => {
    const withheld = await preparePlanPrint({
      title: 'Signal Sprint',
      items: [item],
      withheldIds: new Set([item.id]),
    });
    // Built from the problem's own brief, a locked step's page carried its
    // statement, approach cues and complexity to a Free or guest print.
    const locked = {
      ...plan,
      problems: [{ ...plan.problems[0]!, withheld: true }],
    };
    expect(withheld.problems[0]).toMatchObject({ item, withheld: true });
    expect(withheld.problems[0]?.code).toBeUndefined();
    for (const kind of ['problems', 'cheat-sheet'] as const) {
      const html = buildPlanPrintHtml(kind, locked);
      expect(html).toContain('Window &lt;script&gt;');
      expect(html).toContain('This step is locked for your account.');
      expect(html).not.toContain('Find a &lt;window&gt;');
      expect(html).not.toContain('Expand, then shrink.');
      expect(html).not.toContain('Do not forget the left pointer.');
      expect(html).not.toContain('O(n)');
      expect(html).not.toContain('def solve');
    }
    expect(buildPlanPrintHtml('plan', locked)).toContain('Window &lt;script&gt;');
  });

  it('writes the loading document, then the pack, into the popup', async () => {
    const write = vi.fn();
    const popup = {
      closed: false,
      document: { open: vi.fn(), write, close: vi.fn() },
    } as unknown as Window;
    const onReady = vi.fn();
    const onError = vi.fn();

    renderPlanPrintInPopup(
      popup,
      'plan',
      { title: 'Signal Sprint', items: [] },
      { onReady, onError },
    );
    expect(write).toHaveBeenCalledTimes(1);
    expect(write.mock.calls[0]?.[0]).toContain('Preparing your study plan');

    await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce());
    expect(write).toHaveBeenCalledTimes(2);
    expect(write.mock.calls[1]?.[0]).toContain('Signal Sprint — Study plan');
    expect(onError).not.toHaveBeenCalled();
  });

  it('falls through to the error document when writing the pack throws', async () => {
    const write = vi.fn();
    const open = vi
      .fn()
      .mockImplementationOnce(() => undefined)
      .mockImplementationOnce(() => {
        throw new Error('document detached');
      });
    const popup = {
      closed: false,
      document: { open, write, close: vi.fn() },
    } as unknown as Window;
    const onReady = vi.fn();
    const onError = vi.fn();

    renderPlanPrintInPopup(
      popup,
      'plan',
      { title: 'Signal Sprint', items: [] },
      { onReady, onError },
    );

    await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce());
    expect(onReady).not.toHaveBeenCalled();
    expect(write.mock.calls.at(-1)?.[0]).toContain('could not prepare this print pack');
  });

  it('settles the host without writing when the popup was closed mid-prepare', async () => {
    const write = vi.fn();
    const popup = {
      closed: false,
      document: { open: vi.fn(), write, close: vi.fn() },
    } as unknown as Window & { closed: boolean };
    const onReady = vi.fn();

    renderPlanPrintInPopup(popup, 'problems', { title: 'Signal Sprint', items: [] }, { onReady });
    popup.closed = true;

    await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce());
    expect(write).toHaveBeenCalledTimes(1);
  });
});
