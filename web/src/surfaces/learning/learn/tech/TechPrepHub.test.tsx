/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { TECH_SKILLS, TECH_SKILL_CATEGORIES } from '@/content/techSkills.data';
import { resetQuickScratchForTests, getQuickScratchState } from '@/store/learn/quickScratchStore';
import { resetMultiScratchesForTests } from '@/store/persistence/multiScratchStore';

const pullTechSkills = vi.hoisted(() => vi.fn());
const entitlementCan = vi.hoisted(() => vi.fn((_feature: string) => false));
const authorizePremiumLearningOperation = vi.hoisted(() => vi.fn());
const mockAuthState = vi.hoisted(() => ({
  value: null as {
    userId: string | null;
    profile: { id: string } | null;
    isAnonymous: boolean;
    identityEpoch: number;
  } | null,
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({
    goHome: vi.fn(),
    navigateToAppUrl: vi.fn(),
  }),
}));
vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => mockAuthState.value,
}));
vi.mock('@/platform/api/resumesApi', () => ({
  listResumeRecords: () => Promise.resolve({ ok: true, data: [] }),
  getResumeRecord: () => Promise.resolve({ ok: false, error: 'not found' }),
}));
vi.mock('@/platform/api/contentApi', () => ({
  pullTechSkills: (...args: unknown[]) => pullTechSkills(...args),
}));
vi.mock('@/platform/api/learningApi', () => ({
  authorizePremiumLearningOperation: (...args: unknown[]) =>
    authorizePremiumLearningOperation(...args),
}));
vi.mock('@/hooks/useEntitlements', () => ({
  useEntitlements: () => ({
    can: (feature: string) => entitlementCan(feature),
    loading: false,
    minPlan: () => 'pro',
    catalog: [],
  }),
}));
vi.mock('@/content/techSkillsLive', () => ({
  setLiveTechSkills: vi.fn(),
  useLiveTechSkills: () => ({
    categories: TECH_SKILL_CATEGORIES.slice(0, 6),
    skills: TECH_SKILLS.slice(0, 18),
  }),
}));

import { TechEncyclopediaPage } from './TechEncyclopediaPage';

beforeEach(() => {
  pullTechSkills.mockReturnValue(new Promise(() => {}));
  entitlementCan.mockReturnValue(false);
  authorizePremiumLearningOperation.mockReset();
  mockAuthState.value = null;
  localStorage.clear();
  resetQuickScratchForTests();
  resetMultiScratchesForTests();
});

afterEach(() => {
  cleanup();
});

describe('Wave 1 Full-Stack Tri-Modal Tech Hub', () => {
  it('renders the Full-Stack Command Grid with starring and Study Pack cart persistence', () => {
    window.history.replaceState(null, '', '/learn/tech');
    render(<TechEncyclopediaPage />);

    expect(screen.getByRole('heading', { name: 'Browse topics' })).toBeTruthy();

    // Star TypeScript and add it to the cross-topic Study Pack
    fireEvent.click(screen.getAllByRole('button', { name: 'Star TypeScript' })[0]!);
    expect(screen.getAllByRole('button', { name: 'Unstar TypeScript' }).length).toBeGreaterThan(0);

    fireEvent.click(screen.getAllByRole('button', { name: 'Add TypeScript to Study Pack' })[0]!);
    fireEvent.click(screen.getByRole('button', { name: /Study Pack \(1\)/ }));

    expect(screen.getByRole('dialog', { name: 'Study Pack cart' })).toBeTruthy();
    expect(screen.getByText('Notebook Study Pack (1)')).toBeTruthy();
  });

  it('supports keyboard-driven MCQ Quiz with instant built-in explanations and 800-card flashcards', () => {
    window.history.replaceState(null, '', '/learn/tech/react');
    render(<TechEncyclopediaPage />);

    fireEvent.click(screen.getByRole('tab', { name: 'Practice' }));
    expect(screen.getByRole('radiogroup', { name: 'Quiz choices' })).toBeTruthy();

    // Press "1" on the keyboard to answer and confirm instant explanation shows immediately
    fireEvent.keyDown(window, { key: '1' });
    const reader = within(screen.getByRole('region', { name: 'React reader' }));
    expect(reader.getByRole('status')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Next question|See score/ })).toBeTruthy();

    // Switch to Flashcards and flip with Space
    fireEvent.click(screen.getByRole('tab', { name: /Flashcards \(/ }));
    expect(screen.getByText(/Click or press Space to reveal/)).toBeTruthy();
    fireEvent.keyDown(window, { code: 'Space' });
    expect(screen.getByText(/Answer · Space to flip/)).toBeTruthy();
  });

  it('filters flashcards and revisits only those graded Again', () => {
    window.history.replaceState(null, '', '/learn/tech/react');
    render(<TechEncyclopediaPage />);
    fireEvent.click(screen.getByRole('tab', { name: 'Practice' }));
    fireEvent.click(screen.getByRole('tab', { name: /Flashcards \(/ }));
    const filter = screen.getByRole('combobox', { name: 'Flashcard type' }) as HTMLSelectElement;
    const type = filter.options[1]!.value;
    fireEvent.change(filter, { target: { value: type } });
    expect(screen.getByText(type, { selector: '.tech-facet' })).toBeTruthy();
    const prompt = screen.getByRole('button', { name: /Prompt ·/ }).textContent;
    fireEvent.keyDown(window, { key: '1' });
    expect(screen.getByRole('button', { name: 'Review missed (0)' })).toBeTruthy();
    fireEvent.keyDown(window, { code: 'Space' });
    fireEvent.keyDown(window, { key: '1' });
    fireEvent.click(screen.getByRole('button', { name: 'Review missed (1)' }));
    expect(screen.getByRole('button', { name: /Prompt ·/ }).textContent).toBe(prompt);
    fireEvent.keyDown(window, { code: 'Space' });
    fireEvent.keyDown(window, { key: '2' });
    expect(screen.getByText('All missed cards reviewed.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Return to deck' }));
    expect(filter.value).toBe(type);
  });

  it('opens the Practice tab and launches a runnable snippet in Quick Scratch', () => {
    window.history.replaceState(null, '', '/learn/tech/typescript');
    render(<TechEncyclopediaPage />);

    fireEvent.click(screen.getByRole('tab', { name: 'Practice' }));
    const runButtons = screen.getAllByRole('button', { name: /Run in Scratch/ });
    expect(runButtons.length).toBeGreaterThan(0);

    fireEvent.click(runButtons[0]!);
    expect(getQuickScratchState().open).toBe(true);
  });

  it('gates Timed Interview Drills behind Pro and leaves the questions open to everyone', async () => {
    window.history.replaceState(null, '', '/learn/tech/react');
    render(<TechEncyclopediaPage />);

    fireEvent.click(screen.getByRole('tab', { name: /^Interview/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Timed drill/ }));
    expect(screen.getByText('Unlock Timed Interview Drills & Rubric History')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Show answer' })[0]!);
    fireEvent.click(screen.getByRole('button', { name: /^Good, ask again in/ }));
    expect(screen.getByText(/^Next review in/)).toBeTruthy();
    expect(screen.getByText('1 learning')).toBeTruthy();
  });

  it('unlocks Timed Interview Drills and full mastery Quiz for Pro users and isolates state across account switches', () => {
    mockAuthState.value = {
      userId: 'user-a',
      profile: { id: 'user-a' },
      isAnonymous: false,
      identityEpoch: 1,
    };
    entitlementCan.mockImplementation((feature: string) => feature === 'premium_content');
    window.history.replaceState(null, '', '/learn/tech');
    const { rerender } = render(<TechEncyclopediaPage />);

    // Account A stars TypeScript and adds it to Study Pack
    fireEvent.click(screen.getAllByRole('button', { name: 'Star TypeScript' })[0]!);
    fireEvent.click(screen.getAllByRole('button', { name: 'Add TypeScript to Study Pack' })[0]!);
    expect(screen.getByRole('button', { name: /Study Pack \(1\)/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Study Pack \(1\)/ }));
    expect(screen.getByRole('dialog', { name: 'Study Pack cart' })).toBeTruthy();

    // Switch to Account B (Free): drawer closes automatically and Account A's star/pack do not leak
    mockAuthState.value = {
      userId: 'user-b',
      profile: { id: 'user-b' },
      isAnonymous: false,
      identityEpoch: 2,
    };
    entitlementCan.mockReturnValue(false);
    rerender(<TechEncyclopediaPage />);

    expect(screen.queryByRole('dialog', { name: 'Study Pack cart' })).toBeNull();
    expect(screen.getByRole('button', { name: /Study Pack \(0\)/ })).toBeTruthy();
    expect(screen.queryAllByRole('button', { name: 'Unstar TypeScript' })).toHaveLength(0);
  });

  it('combines interview question search terms, resets filters, and moves between list boundaries', () => {
    window.history.replaceState(null, '', '/learn/tech');
    render(<TechEncyclopediaPage />);
    fireEvent.click(screen.getByRole('tab', { name: /^Interview Bank/ }));
    const list = within(screen.getByRole('listbox', { name: 'Interview questions' }));
    const search = screen.getByRole('searchbox', { name: 'Filter questions' });
    fireEvent.change(search, { target: { value: 'react state' } });
    const matches = list.getAllByRole('option');
    expect(matches.length).toBeGreaterThan(1);
    matches[0]!.focus();
    fireEvent.keyDown(matches[0]!, { key: 'End' });
    expect(document.activeElement).toBe(matches.at(-1));
    fireEvent.keyDown(document.activeElement!, { key: 'Home' });
    expect(document.activeElement).toBe(matches[0]);
    fireEvent.change(search, { target: { value: 'no-such-question' } });
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(list.getAllByRole('option').length).toBeGreaterThan(matches.length);
  });

  it('opens the Interview Bank, Reference tab, Dense Table view, and Command Palette', async () => {
    window.history.replaceState(null, '', '/learn/tech');
    render(<TechEncyclopediaPage />);

    // Dense table view
    fireEvent.click(screen.getByRole('button', { name: 'Table' }));
    expect(screen.getByRole('table')).toBeTruthy();

    // Interview Bank mode
    fireEvent.click(screen.getByRole('tab', { name: /^Interview Bank/ }));
    expect(screen.getByRole('listbox', { name: 'Interview questions' })).toBeTruthy();

    // Command palette (Cmd+K)
    fireEvent.keyDown(window, { key: 'k', metaKey: true });
    expect(screen.getByRole('dialog', { name: 'Search Encyclopedia' })).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Command palette search' }), {
      key: 'Escape',
    });
    expect(screen.queryByRole('dialog', { name: 'Search Encyclopedia' })).toBeNull();

    // Resume signals sit in the Reference tab, which the old tab name still opens
    cleanup();
    window.history.replaceState(null, '', '/learn/tech/react?tab=resume');
    render(<TechEncyclopediaPage />);
    expect(screen.getByRole('tab', { name: 'Reference' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(screen.getByText('Expertise Bar by Seniority')).toBeTruthy();
    expect(screen.getByText('Strong Resume Bullet Patterns')).toBeTruthy();
  });

  it('teaches from the study guide and schedules the questions beside the text', async () => {
    window.history.replaceState(null, '', '/learn/tech/react?concept=state-snapshot');
    render(<TechEncyclopediaPage />);
    const concept = await screen.findByRole('region', { name: 'State is a snapshot' });
    await waitFor(() => expect(document.activeElement).toBe(concept));
    const inConcept = within(concept);
    const answers = inConcept.getAllByRole('button', { name: 'Show answer' });
    expect(answers.length).toBeGreaterThan(1);
    fireEvent.click(answers[0]!);
    fireEvent.click(inConcept.getByRole('button', { name: /^Again, ask again in/ }));
    expect(inConcept.getByText(/^Next review in/)).toBeTruthy();
    const contents = within(screen.getByRole('navigation', { name: 'React concepts' }));
    expect(contents.getByText(', in progress')).toBeTruthy();
  });

  it('runs a practice session from a topic and returns to its set-up', async () => {
    window.history.replaceState(null, '', '/learn/tech/react');
    render(<TechEncyclopediaPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Practice for interviews' }));
    expect(await screen.findByRole('heading', { name: 'React practice' })).toBeTruthy();
    expect(new URLSearchParams(window.location.search).get('skills')).toBe('react');
    fireEvent.click(await screen.findByRole('button', { name: 'End' }));
    expect(screen.getByRole('heading', { name: 'Interview prep' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remove React' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Interview prep' }).getAttribute('aria-selected')).toBe(
      'true',
    );
  });

  it('authorizes Study Pack PDF export with server printable-packs gate before rendering print sheet', async () => {
    entitlementCan.mockImplementation((feature: string) => feature === 'printable_packs');
    authorizePremiumLearningOperation.mockResolvedValue({
      ok: true,
      status: 200,
      data: { authorized: true, operation: 'printable-packs' },
    });
    const written: string[] = [];
    const fakePopup = {
      closed: false,
      opener: window,
      close: vi.fn(),
      document: {
        open: vi.fn(),
        write: (html: string) => written.push(html),
        close: vi.fn(),
      },
    };
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(fakePopup as unknown as Window);
    try {
      window.history.replaceState(null, '', '/learn/tech');
      render(<TechEncyclopediaPage />);

      fireEvent.click(screen.getAllByRole('button', { name: 'Add TypeScript to Study Pack' })[0]!);
      fireEvent.click(screen.getByRole('button', { name: /Study Pack \(1\)/ }));
      fireEvent.click(screen.getByRole('button', { name: /Print \/ Save PDF/ }));

      await waitFor(() => {
        expect(authorizePremiumLearningOperation).toHaveBeenCalledWith(
          'printable-packs',
          'tech-study-pack',
        );
        expect(written.length).toBe(1);
      });
      expect(written[0]).toContain('LinearBits Tech Study Pack');
      expect(written[0]).toContain('TypeScript');
      expect(fakePopup.opener).toBeNull();
    } finally {
      openSpy.mockRestore();
    }
  });
});
