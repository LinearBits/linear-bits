/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { pushAppUrl } from '@/lib/navigation/appRoute';
import { setLiveTechSkills } from '@/content/techSkillsLive';

const pullTechSkills = vi.hoisted(() => vi.fn());

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ goHome: vi.fn() }),
}));
vi.mock('@/platform/api/contentApi', () => ({
  pullTechSkills: (...args: unknown[]) => pullTechSkills(...args),
}));
vi.mock('@/content/techSkillsLive', () => ({
  setLiveTechSkills: vi.fn(),
  useLiveTechSkills: () => ({
    categories: [
      { id: 'platform', title: 'Platform', summary: '', icon: '' },
      { id: 'mobile', title: 'Mobile', summary: '', icon: '' },
      { id: 'concept', title: 'Concepts', summary: '', icon: '' },
    ],
    skills: [
      {
        id: 'alpha',
        name: 'Alpha',
        lexiconName: '',
        kind: 'language',
        categoryIds: ['platform', 'mobile'],
        aliases: [],
        summary: 'Alpha summary',
        description: 'Alpha description for the encyclopedia detail pane.',
        whenToUse: ['Building UIs', 'Typing large apps'],
        whenNot: ['Tiny one-off scripts'],
        pitfalls: [
          { title: 'any escape hatch', detail: 'Prefer unknown.' },
          { title: 'Over-typing', detail: 'Keep types useful.' },
        ],
        interviewAngles: [
          { prompt: 'Structural vs nominal typing?', notes: 'Shape compatibility.' },
          { prompt: 'any vs unknown?', notes: 'unknown forces narrowing.' },
        ],
        cheatSheet: [
          { term: 'interface', meaning: 'Object shape contract' },
          { term: 'generic', meaning: 'Parameterized type' },
        ],
        docsUrl: 'https://example.com/alpha',
        usageExamples: [{ title: 'Hello', lang: 'ts', code: 'const x: number = 1;' }],
        reviewPoints: [
          { point: 'Types erase', detail: 'At runtime it is JS.' },
          { point: 'Generics', detail: 'Reusable type parameters.' },
          { point: 'Narrowing', detail: 'Control-flow analysis.' },
        ],
        productionChecklist: [
          'Enable strict compiler checks before deploy.',
          'Validate external payloads at API boundaries.',
          'Prefer discriminated unions over optional flags.',
        ],
        related: [
          { toId: 'beta', kind: 'related' },
          // Points at an entry the catalog does not publish.
          { toId: 'ghost', kind: 'related' },
        ],
        icon: 'FileCode',
      },
      {
        id: 'beta',
        name: 'Beta',
        lexiconName: '',
        kind: 'concept',
        categoryIds: ['concept'],
        aliases: [],
        summary: 'Beta summary',
        description: 'Beta description covering cross-cutting ideas.',
        whenToUse: ['Design reviews', 'Interview prep'],
        whenNot: ['Pixel-level CSS work'],
        pitfalls: [
          { title: 'Buzzword soup', detail: 'Be concrete.' },
          { title: 'No tradeoffs', detail: 'Always name costs.' },
        ],
        interviewAngles: [
          { prompt: 'How would you explain Beta?', notes: 'Start from a use case.' },
          { prompt: 'Tradeoffs?', notes: 'Latency vs complexity.' },
        ],
        cheatSheet: [
          { term: 'SLA', meaning: 'Service level agreement' },
          { term: 'SLO', meaning: 'Service level objective' },
        ],
        usageExamples: [],
        reviewPoints: [
          { point: 'Define goals', detail: 'Measure what matters.' },
          { point: 'Iterate', detail: 'Ship, learn, refine.' },
          { point: 'Document', detail: 'Write decisions down.' },
        ],
        related: [],
        icon: 'Lightbulb',
      },
    ],
  }),
}));

import { TechEncyclopediaPage, readTechSearchQuery, readTechSkillId } from './TechEncyclopediaPage';

beforeEach(() => {
  pullTechSkills.mockReset();
  vi.mocked(setLiveTechSkills).mockClear();
  pullTechSkills.mockReturnValue(new Promise(() => {}));
});

afterEach(() => {
  cleanup();
  // The tree persists collapse state — don't let one case seed the next.
  localStorage.clear();
});

describe('TechEncyclopediaPage routing', () => {
  it('accepts an empty API catalog without restoring bundled skills', async () => {
    pullTechSkills.mockResolvedValue({
      ok: true,
      status: 200,
      data: { categories: [], skills: [] },
    });
    window.history.replaceState(null, '', '/learn/tech');
    render(<TechEncyclopediaPage />);

    await act(async () => {});
    expect(setLiveTechSkills).toHaveBeenLastCalledWith(
      { categories: [], skills: [] },
      expect.anything(),
    );
  });

  it('drops a docs link from the API that is not http(s)', async () => {
    const skill = (id: string, docsUrl: string) => ({ id, name: id, summary: '', docsUrl });
    pullTechSkills.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        categories: [],
        skills: [skill('evil', 'javascript:alert(1)'), skill('go', 'https://go.dev/doc/')],
      },
    });
    window.history.replaceState(null, '', '/learn/tech');
    render(<TechEncyclopediaPage />);

    await act(async () => {});
    const payload = vi.mocked(setLiveTechSkills).mock.lastCall![0]!;
    expect(payload.skills.map((s) => s.docsUrl)).toEqual(['', 'https://go.dev/doc/']);
  });

  it('keeps the last live catalog on mount and clears it only on a failed revalidation', async () => {
    pullTechSkills.mockResolvedValue({ ok: false, status: 0, error: 'offline' });
    window.history.replaceState(null, '', '/learn/tech');
    render(<TechEncyclopediaPage />);

    expect(setLiveTechSkills).not.toHaveBeenCalled();
    await act(async () => {});
    expect(setLiveTechSkills).toHaveBeenLastCalledWith(null, expect.anything());
  });

  it('pre-fills the search from ?q= so Companion skill-gap links land filtered', async () => {
    window.history.replaceState(null, '', '/learn/tech?q=%20Alpha%20');
    expect(readTechSearchQuery()).toBe('Alpha');
    render(<TechEncyclopediaPage />);
    await act(async () => {});
    expect((screen.getByPlaceholderText('Search skills…') as HTMLInputElement).value).toBe('Alpha');
    window.history.replaceState(null, '', '/learn/tech');
    expect(readTechSearchQuery()).toBe('');
  });

  it('reads canonical and malformed skill paths safely', () => {
    window.history.replaceState(null, '', '/learn/tech/alpha');
    expect(readTechSkillId()).toBe('alpha');
    window.history.replaceState(null, '', '/learn/tech/%E0%A4%A');
    expect(readTechSkillId()).toBe('%E0%A4%A');
  });

  it.each(['/learn/tech/alpha/extra', '/learn/tech//alpha'])(
    'renders not found for malformed skill path %s',
    async (pathname) => {
      window.history.replaceState(null, '', pathname);
      render(<TechEncyclopediaPage />);

      expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeTruthy();
      expect(screen.queryByRole('heading', { name: 'Alpha' })).toBeNull();
    },
  );

  it('updates the selected skill on programmatic URL writes and popstate', () => {
    window.history.replaceState(null, '', '/learn/tech/alpha');
    render(<TechEncyclopediaPage />);
    expect(screen.getByRole('heading', { name: 'Alpha' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Alpha, language' }).length).toBeGreaterThan(0);

    act(() => pushAppUrl('/learn/tech/beta'));
    expect(screen.getByRole('heading', { name: 'Beta' })).toBeTruthy();

    act(() => {
      window.history.replaceState(null, '', '/learn/tech/alpha');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.getByRole('heading', { name: 'Alpha' })).toBeTruthy();
  });

  it('holds the not-found verdict until the live catalog settles', async () => {
    let settle: (result: unknown) => void = () => {};
    pullTechSkills.mockReturnValue(
      new Promise((resolve) => {
        settle = resolve;
      }),
    );
    window.history.replaceState(null, '', '/learn/tech/db-only-entry');
    render(<TechEncyclopediaPage />);

    expect(screen.getByRole('status', { name: 'Loading encyclopedia entry' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Page not found' })).toBeNull();
    expect(document.title).toBe('Tech encyclopedia · LinearBits');

    await act(async () => {
      settle({ ok: true, status: 200, data: { categories: [], skills: [] } });
    });
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeTruthy();
    expect(document.title).toBe('Page not found · LinearBits');
  });

  it('renders the not-found surface for an unknown skill id', async () => {
    pullTechSkills.mockResolvedValue({
      ok: true,
      status: 200,
      data: { categories: [], skills: [] },
    });
    window.history.replaceState(null, '', '/learn/tech/invalid-sentinel');
    render(<TechEncyclopediaPage />);

    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeTruthy();
    expect(screen.getByText('This encyclopedia entry does not exist.')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Browse topics' })).toBeNull();
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe(
      'noindex,nofollow',
    );
    expect(document.head.querySelector('link[rel="canonical"]')).toBeNull();
    expect(document.head.querySelector('meta[property="og:url"]')).toBeNull();
  });
});

describe('TechEncyclopediaPage layout and accessibility', () => {
  it('applies index search and practice needs together in the topic grid', () => {
    window.history.replaceState(null, '', '/learn/tech?q=alpha');
    render(<TechEncyclopediaPage />);
    fireEvent.click(screen.getByRole('button', { name: 'All domains' }));
    const filter = screen.getByLabelText('Filter by study needs');
    fireEvent.change(filter, { target: { value: 'fresh' } });
    expect(screen.getByText('1 topic shown')).toBeTruthy();
    fireEvent.change(filter, { target: { value: 'due' } });
    expect(screen.getByText('0 topics shown')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reset view' }));
    expect(screen.getByText('1 topic shown')).toBeTruthy();
  });
  it('labels the search input for assistive tech', () => {
    window.history.replaceState(null, '', '/learn/tech');
    render(<TechEncyclopediaPage />);
    expect(screen.getByRole('textbox', { name: 'Search skills, tools, concepts' })).toBeTruthy();
  });

  it('sets the document title', () => {
    window.history.replaceState(null, '', '/learn/tech');
    render(<TechEncyclopediaPage />);
    expect(document.title).toBe('Tech encyclopedia · LinearBits');
  });

  it('shows a mobile back affordance only while a skill is selected, and it clears the selection', () => {
    window.history.replaceState(null, '', '/learn/tech');
    const go = vi.spyOn(window.history, 'go').mockImplementation(() => {});
    render(<TechEncyclopediaPage />);
    expect(screen.queryByRole('button', { name: 'All skills' })).toBeNull();

    fireEvent.click(screen.getAllByRole('button', { name: 'Alpha, language' })[0]!);
    expect(screen.getByRole('heading', { name: 'Alpha' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'All skills' }));
    expect(screen.queryByRole('heading', { name: 'Alpha' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Browse topics' })).toBeTruthy();
    go.mockRestore();
  });

  it('unwinds history on drill-out instead of pushing a duplicate list entry', () => {
    window.history.replaceState(null, '', '/learn/tech');
    const go = vi.spyOn(window.history, 'go').mockImplementation(() => {});
    render(<TechEncyclopediaPage />);

    fireEvent.click(screen.getAllByRole('button', { name: 'Alpha, language' })[0]!);
    expect(window.location.pathname).toBe('/learn/tech/alpha');

    fireEvent.click(screen.getByRole('button', { name: 'All skills' }));
    expect(go).toHaveBeenCalledWith(-1);
    // No push/replace happened — the URL only changes once the browser applies
    // the traversal and fires popstate.
    expect(window.location.pathname).toBe('/learn/tech/alpha');
    act(() => {
      window.history.replaceState(null, '', '/learn/tech');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.getByRole('heading', { name: 'Browse topics' })).toBeTruthy();
    go.mockRestore();
  });

  it('unwinds the whole chain of details pushed in-session', () => {
    window.history.replaceState(null, '', '/learn/tech');
    const go = vi.spyOn(window.history, 'go').mockImplementation(() => {});
    render(<TechEncyclopediaPage />);

    fireEvent.click(screen.getAllByRole('button', { name: 'Alpha, language' })[0]!);
    fireEvent.click(screen.getByRole('button', { name: 'Beta, concept' }));
    fireEvent.click(screen.getByRole('button', { name: 'All skills' }));
    expect(go).toHaveBeenCalledWith(-2);
    go.mockRestore();
  });

  it('accounts for browser back taken mid-chain before drill-out', () => {
    window.history.replaceState(null, '', '/learn/tech');
    const go = vi.spyOn(window.history, 'go').mockImplementation(() => {});
    render(<TechEncyclopediaPage />);

    fireEvent.click(screen.getAllByRole('button', { name: 'Alpha, language' })[0]!);
    const alphaState = window.history.state;
    fireEvent.click(screen.getByRole('button', { name: 'Beta, concept' }));
    act(() => {
      window.history.replaceState(alphaState, '', '/learn/tech/alpha');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    fireEvent.click(screen.getByRole('button', { name: 'All skills' }));
    expect(go).toHaveBeenCalledWith(-1);
    go.mockRestore();
  });

  it('unwinds the entire chain after Back and Forward', () => {
    window.history.replaceState(null, '', '/learn/tech');
    const go = vi.spyOn(window.history, 'go').mockImplementation(() => {});
    render(<TechEncyclopediaPage />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Alpha, language' })[0]!);
    const alphaState = window.history.state;
    fireEvent.click(screen.getByRole('button', { name: 'Beta, concept' }));
    const betaState = window.history.state;
    act(() => {
      window.history.replaceState(alphaState, '', '/learn/tech/alpha');
      window.dispatchEvent(new PopStateEvent('popstate'));
      window.history.replaceState(betaState, '', '/learn/tech/beta');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    fireEvent.click(screen.getByRole('button', { name: 'All skills' }));
    expect(go).toHaveBeenCalledWith(-2);
    go.mockRestore();
  });

  it('keeps the search in the address and restores the term from the selected history entry', () => {
    window.history.replaceState(null, '', '/learn/tech?q=Alpha');
    render(<TechEncyclopediaPage />);
    const search = screen.getByRole<HTMLInputElement>('textbox', {
      name: 'Search skills, tools, concepts',
    });
    fireEvent.change(search, { target: { value: 'Alpha ' } });
    expect(search.value).toBe('Alpha ');
    fireEvent.change(search, { target: { value: 'Alpha tools' } });
    expect(new URLSearchParams(location.search).get('q')).toBe('Alpha tools');
    act(() => {
      window.history.replaceState(null, '', '/learn/tech?q=Beta');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(search.value).toBe('Beta');
  });

  it('scrolls to an "On this page" section without adding a history entry', () => {
    window.history.replaceState(null, '', '/learn/tech');
    const go = vi.spyOn(window.history, 'go').mockImplementation(() => {});
    const scrollIntoView = vi.fn();
    const original = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = scrollIntoView;
    render(<TechEncyclopediaPage />);

    fireEvent.click(screen.getAllByRole('button', { name: 'Alpha, language' })[0]!);
    const before = window.history.length;
    const toc = screen.getByRole('navigation', { name: 'On this page' });
    fireEvent.click(within(toc).getByRole('link', { name: 'Pitfalls' }));
    expect(scrollIntoView).toHaveBeenCalled();
    expect(window.history.length).toBe(before);
    expect(window.location.hash).toBe('');
    // Like the fragment jump it replaces, the next Tab starts inside the section.
    expect(document.activeElement?.id).toBe('tech-pitfalls');

    fireEvent.click(screen.getByRole('button', { name: 'All skills' }));
    expect(go).toHaveBeenCalledWith(-1);
    HTMLElement.prototype.scrollIntoView = original;
    go.mockRestore();
  });

  it('replaces the entry in place on drill-out from a detail deep link', () => {
    window.history.replaceState(null, '', '/learn/tech/alpha');
    const go = vi.spyOn(window.history, 'go').mockImplementation(() => {});
    const push = vi.spyOn(window.history, 'pushState');
    render(<TechEncyclopediaPage />);
    expect(screen.getByRole('heading', { name: 'Alpha' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'All skills' }));
    expect(go).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe('/learn/tech');
    expect(screen.getByRole('heading', { name: 'Browse topics' })).toBeTruthy();
    go.mockRestore();
    push.mockRestore();
  });

  it('hosts the responsive index controls directly in the static page toolbar', () => {
    window.history.replaceState(null, '', '/learn/tech');
    const { container } = render(<TechEncyclopediaPage />);
    const header = within(screen.getByRole('banner', { name: 'Tech Encyclopedia toolbar' }));
    expect(header.getByRole('heading', { name: 'Encyclopedia' })).toBeTruthy();
    expect(header.queryByRole('button', { name: 'Back to home' })).toBeNull();
    const panels = header.getByRole('group', { name: 'Encyclopedia panels' });
    expect(panels.querySelectorAll('button > svg[aria-hidden="true"]')).toHaveLength(2);
    expect(header.getByRole('button', { name: 'Wide view' }).getAttribute('aria-expanded')).toBe(
      'true',
    );
    const indexPane = container.querySelector('aside[aria-label="Skill index"]');
    expect(indexPane?.className).toContain('hidden');
    expect(indexPane?.className).toContain('lg:flex');
    fireEvent.click(within(panels).getByRole('button', { name: /Index/ }));
    expect(indexPane?.className).not.toContain('hidden');

    act(() => pushAppUrl('/learn/tech/alpha'));
    expect(header.getByRole('heading', { name: 'Encyclopedia' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Alpha' })).toBeTruthy();
    expect(indexPane?.className).toContain('hidden');
    expect(indexPane?.className).toContain('lg:flex');
    fireEvent.click(header.getByRole('button', { name: 'Wide view' }));
    expect(header.getByRole('button', { name: 'Show index' }).getAttribute('aria-expanded')).toBe(
      'false',
    );
    expect(indexPane?.className).toContain('lg:hidden');
  });

  it('opens on the overview on phones and preserves its filter when using the index', () => {
    window.history.replaceState(null, '', '/learn/tech');
    render(<TechEncyclopediaPage />);
    const panels = within(screen.getByRole('group', { name: 'Encyclopedia panels' }));
    const overview = panels.getByRole('button', { name: 'Overview' });
    const index = panels.getByRole('button', { name: /Index/ });
    expect(overview.getAttribute('aria-pressed')).toBe('true');
    const filter = screen.getByRole<HTMLInputElement>('searchbox', {
      name: 'Filter topics in command grid',
    });
    fireEvent.change(filter, { target: { value: 'Alpha' } });
    fireEvent.click(index);
    expect(index.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(overview);
    expect(filter.value).toBe('Alpha');
    fireEvent.click(screen.getByRole('button', { name: 'Clear topic filter' }));
    expect(document.activeElement).toBe(filter);
    expect(filter.value).toBe('');
    const starred = screen.getByRole('button', { name: /^Starred \(/ });
    fireEvent.click(starred);
    expect(starred.getAttribute('aria-pressed')).toBe('true');
  });

  it('moves focus out of a hidden phone index and back to search on return', () => {
    window.history.replaceState(null, '', '/learn/tech');
    const go = vi.spyOn(window.history, 'go').mockImplementation(() => {});
    render(
      <>
        <style>{'#tech-skill-index.hidden { display: none }'}</style>
        <TechEncyclopediaPage />
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Index/ }));
    const alpha = screen.getAllByRole('button', { name: 'Alpha, language' })[0]!;
    alpha.focus();
    fireEvent.click(alpha);
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Alpha reader' }));
    fireEvent.click(screen.getByRole('button', { name: 'All skills' }));
    expect(document.activeElement).toBe(
      screen.getByRole('textbox', { name: 'Search skills, tools, concepts' }),
    );
    go.mockRestore();
  });

  it('keeps keyboard focus in the Study Pack drawer and restores its toolbar button', () => {
    window.history.replaceState(null, '', '/learn/tech/alpha');
    render(<TechEncyclopediaPage />);
    const toolbar = screen.getByRole('group', { name: 'Reader controls' });
    const button = within(toolbar).getByRole('button', { name: /^(?:Study )?Pack/ });
    button.focus();
    fireEvent.click(button);

    const dialog = screen.getByRole('dialog', { name: 'Study Pack cart' });
    const close = within(dialog).getByRole('button', { name: 'Close Study Pack drawer' });
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(close, { key: 'Tab', shiftKey: true });
    expect(dialog.contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });

    expect(screen.queryByRole('dialog', { name: 'Study Pack cart' })).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it('keeps a visible index focused and lets Enter reach the first match without opening it', () => {
    window.history.replaceState(null, '', '/learn/tech');
    render(<TechEncyclopediaPage />);
    const input = screen.getByRole<HTMLInputElement>('textbox', {
      name: 'Search skills, tools, concepts',
    });
    input.focus();
    fireEvent.change(input, { target: { value: 'beta' } });
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    expect(document.activeElement).toBe(input);
    fireEvent.keyDown(input, { key: 'Enter' });
    const hit = screen.getByRole('button', { name: 'Beta, concept' });
    expect(document.activeElement).toBe(hit);
    expect(location.pathname).toBe('/learn/tech');
    fireEvent.click(hit);
    expect(document.activeElement).toBe(hit);
    fireEvent.keyDown(hit, { key: 'Escape' });
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe('beta');
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(input.value).toBe('');
    expect(new URLSearchParams(location.search).has('q')).toBe(false);
  });

  it('mirrors branch navigation in RTL and leaves shortcuts in dialogs alone', () => {
    window.history.replaceState(null, '', '/learn/tech');
    render(<TechEncyclopediaPage />);
    const index = screen.getByRole('complementary', { name: 'Skill index' });
    index.style.direction = 'rtl';
    const branch = screen.getByRole('button', { name: 'Platform' });
    branch.focus();
    expect(fireEvent.keyDown(branch, { key: 'ArrowRight', altKey: true })).toBe(true);
    expect(branch.getAttribute('aria-expanded')).toBe('true');
    fireEvent.keyDown(branch, { key: 'ArrowRight' });
    expect(branch.getAttribute('aria-expanded')).toBe('false');
    fireEvent.keyDown(branch, { key: 'ArrowLeft' });
    expect(branch.getAttribute('aria-expanded')).toBe('true');
    render(
      <div role="dialog">
        <button tabIndex={0} type="button">
          Dialog action
        </button>
      </div>,
    );
    expect(
      fireEvent.keyDown(screen.getByRole('button', { name: 'Dialog action' }), { key: '/' }),
    ).toBe(true);
  });

  it('keeps an open answer when checking the mobile index and returning to the same skill', () => {
    window.history.replaceState(null, '', '/learn/tech/alpha');
    render(<TechEncyclopediaPage />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Show answer' })[0]!);
    const point = screen.getAllByRole<HTMLInputElement>('checkbox')[0]!;
    fireEvent.click(point);
    const panels = within(screen.getByRole('group', { name: 'Encyclopedia panels' }));
    fireEvent.click(panels.getByRole('button', { name: /Index/ }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Alpha, language' })[0]!);
    expect(panels.getByRole('button', { name: 'Reader' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(point.checked).toBe(true);
    expect(document.contains(point)).toBe(true);
    expect(location.pathname).toBe('/learn/tech/alpha');
  });

  it('lists a multi-category skill under every category and filters by kind', () => {
    window.history.replaceState(null, '', '/learn/tech');
    render(<TechEncyclopediaPage />);
    expect(screen.getByRole('heading', { name: 'Mobile', level: 3 })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Concepts', level: 3 })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Alpha, language' }).length).toBe(2);

    fireEvent.click(screen.getByRole('button', { name: 'Show concepts' }));
    expect(screen.queryByRole('button', { name: 'Alpha, language' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Beta, concept' })).toBeTruthy();
  });

  it('collapses and re-expands a category node, hiding its rows', () => {
    window.history.replaceState(null, '', '/learn/tech');
    render(<TechEncyclopediaPage />);
    const platform = screen.getByRole('button', { name: 'Platform' });
    expect(platform.getAttribute('aria-expanded')).toBe('true');

    fireEvent.click(platform);
    expect(platform.getAttribute('aria-expanded')).toBe('false');
    // Alpha also lives under Mobile, so exactly one of its two rows survives.
    expect(screen.getAllByRole('button', { name: 'Alpha, language' }).length).toBe(1);
    expect(JSON.parse(localStorage.getItem('learn:tech-tree:collapsed') ?? '[]')).toContain(
      'platform',
    );

    fireEvent.click(platform);
    expect(screen.getAllByRole('button', { name: 'Alpha, language' }).length).toBe(2);
  });

  it('re-opens a collapsed node when its entry becomes the selection', () => {
    window.history.replaceState(null, '', '/learn/tech');
    localStorage.setItem('learn:tech-tree:collapsed', JSON.stringify(['concept']));
    render(<TechEncyclopediaPage />);
    expect(screen.queryByRole('button', { name: 'Beta, concept' })).toBeNull();

    act(() => pushAppUrl('/learn/tech/beta'));
    expect(screen.getByRole('button', { name: 'Concepts' }).getAttribute('aria-expanded')).toBe(
      'true',
    );
    expect(screen.getByRole('button', { name: 'Beta, concept' })).toBeTruthy();
  });

  it('shows every hit while searching, even inside collapsed nodes', () => {
    window.history.replaceState(null, '', '/learn/tech');
    localStorage.setItem('learn:tech-tree:collapsed', JSON.stringify(['concept']));
    render(<TechEncyclopediaPage />);
    expect(screen.queryByRole('button', { name: 'Beta, concept' })).toBeNull();

    fireEvent.change(screen.getByRole('textbox', { name: 'Search skills, tools, concepts' }), {
      target: { value: 'beta' },
    });
    expect(screen.getByRole('button', { name: 'Beta, concept' })).toBeTruthy();
  });

  it('moves focus through the tree with arrow keys and back to search on Escape', () => {
    window.history.replaceState(null, '', '/learn/tech');
    render(<TechEncyclopediaPage />);
    const search = screen.getByRole('textbox', { name: 'Search skills, tools, concepts' });
    const platform = screen.getByRole('button', { name: 'Platform' });
    const rows = screen.getAllByRole('button', { name: /, (language|concept)$/ });

    fireEvent.keyDown(search, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(platform);

    fireEvent.keyDown(platform, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(rows[0]);

    // ← climbs back to the owning branch, → walks into it again.
    fireEvent.keyDown(rows[0]!, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(platform);

    fireEvent.keyDown(platform, { key: 'ArrowLeft' });
    expect(platform.getAttribute('aria-expanded')).toBe('false');
    fireEvent.keyDown(platform, { key: 'ArrowRight' });
    expect(platform.getAttribute('aria-expanded')).toBe('true');

    fireEvent.keyDown(platform, { key: 'Escape' });
    expect(document.activeElement).toBe(search);
  });

  it('offers prev/next navigation between entries in reading order', () => {
    window.history.replaceState(null, '', '/learn/tech/alpha');
    render(<TechEncyclopediaPage />);
    expect(screen.queryByRole('button', { name: 'Previous: Alpha' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Next: Beta' }));
    expect(screen.getByRole('heading', { name: 'Beta' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Previous: Alpha' })).toBeTruthy();
  });

  it('keeps typed answers out of search shortcuts and hides answers again on topic navigation', async () => {
    window.history.replaceState(null, '', '/learn/tech/alpha');
    render(<TechEncyclopediaPage />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Show answer' })[0]!);
    expect(screen.getByRole('button', { name: 'Hide answer' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next: Beta' }));
    fireEvent.click(screen.getByRole('button', { name: 'Previous: Alpha' }));
    expect(screen.queryByRole('button', { name: 'Hide answer' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Practice for interviews' }));
    const answer = await screen.findByRole('textbox', { name: 'Your answer (optional)' });
    answer.focus();
    fireEvent.change(answer, { target: { value: 'My private answer with I/O details' } });
    fireEvent.keyDown(answer, { key: '/' });
    expect(document.activeElement).toBe(answer);
  });

  it('narrows the index to search hits', () => {
    window.history.replaceState(null, '', '/learn/tech');
    render(<TechEncyclopediaPage />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Search skills, tools, concepts' }), {
      target: { value: 'beta' },
    });
    expect(screen.queryByRole('button', { name: 'Alpha, language' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Beta, concept' })).toBeTruthy();
  });

  it('renders encyclopedia sections for a selected skill', () => {
    window.history.replaceState(null, '', '/learn/tech/alpha');
    render(<TechEncyclopediaPage />);
    expect(screen.getByRole('heading', { name: 'When to use' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Pitfalls' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Check yourself' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Cheat sheet' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Production readiness checklist' })).toBeTruthy();
    expect(screen.getByText('Validate external payloads at API boundaries.')).toBeTruthy();
    expect(screen.getByText('ts')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Docs/ }).getAttribute('href')).toBe(
      'https://example.com/alpha',
    );
  });

  it('drops related chips whose target is not in the catalog', () => {
    window.history.replaceState(null, '', '/learn/tech/alpha');
    const { container } = render(<TechEncyclopediaPage />);
    const related = container.querySelector('#tech-related');
    expect(related?.querySelectorAll('.tech-related-chip').length).toBe(1);
    expect(related?.textContent).toContain('Beta');
    expect(related?.textContent).not.toContain('ghost');
  });
});
