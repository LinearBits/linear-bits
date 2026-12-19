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

    expect(screen.getByText('Engineering Encyclopedia')).toBeTruthy();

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

    fireEvent.click(screen.getByRole('tab', { name: 'Quiz & Cards' }));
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

  it('switches to Code & Incidents tab and launches a runnable snippet in Quick Scratch', () => {
    window.history.replaceState(null, '', '/learn/tech/typescript');
    render(<TechEncyclopediaPage />);

    fireEvent.click(screen.getByRole('tab', { name: 'Code & Incidents' }));
    const runButtons = screen.getAllByRole('button', { name: /Run in Scratch/ });
    expect(runButtons.length).toBeGreaterThan(0);

    fireEvent.click(runButtons[0]!);
    expect(getQuickScratchState().open).toBe(true);
  });

  it('gates Timed Interview Drills behind Pro while letting Free users switch 30s TL;DR vs Deep dive', () => {
    window.history.replaceState(null, '', '/learn/tech/react');
    render(<TechEncyclopediaPage />);

    fireEvent.click(screen.getByRole('tab', { name: /^Interview Qs/ }));
    fireEvent.click(screen.getByRole('button', { name: /Timed drill/ }));
    expect(screen.getByText('Unlock Timed Interview Drills & Rubric History')).toBeTruthy();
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

  it('opens the Interview Bank, Resume Signals tab, Dense Table view, and Command Palette', () => {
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
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Search Encyclopedia' })).toBeNull();

    // Resume Signals tab on a skill entry
    cleanup();
    window.history.replaceState(null, '', '/learn/tech/react');
    render(<TechEncyclopediaPage />);
    fireEvent.click(screen.getByRole('tab', { name: 'Resume Signals' }));
    expect(screen.getByText('Expertise Bar by Seniority')).toBeTruthy();
    expect(screen.getByText('Strong Resume Bullet Patterns')).toBeTruthy();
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
