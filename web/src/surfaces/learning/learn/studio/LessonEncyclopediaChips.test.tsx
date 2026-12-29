/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { setLiveTechSkills } from '@/content/techSkillsLive';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { LessonEncyclopediaChips } from './LessonEncyclopediaChips';

const navigateToAppUrl = vi.hoisted(() => vi.fn());
vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>()),
  useFeatureGate: () => () => true,
}));
vi.mock('@/lib/navigation/appRoute', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/navigation/appRoute')>()),
  navigateToAppUrl,
}));

describe('LessonEncyclopediaChips', () => {
  afterEach(() => {
    setLiveTechSkills(null);
    navigateToAppUrl.mockReset();
  });

  it('opens the dynamic array question with the answer hidden and links the same bank entry', async () => {
    const lesson = <LessonEncyclopediaChips lessonId="arrays-dynamic-arrays-amortized" />;
    const page = render(lesson);
    fireEvent.click(await screen.findByText('Interview Questions'));
    expect(screen.getByText(/Explain amortized O/)).toBeTruthy();
    expect(screen.queryByText(/Amortized O\(1\) averages/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Reveal answer/ }));
    fireEvent.click(screen.getByRole('button', { name: /Open in Interview Bank/ }));
    expect(navigateToAppUrl).toHaveBeenCalledWith(
      '/learn/tech?mode=questions&skills=big-o&question=big-o-amortized-analysis-core',
    );
    page.unmount();
    render(lesson);
    const summary = await screen.findByText('Interview Questions');
    expect(summary.closest('details')?.open).toBe(true);
    expect(screen.getByRole('button', { name: 'Hide answer' })).toBeTruthy();
  });

  it('links a lesson to the Tech Encyclopedia entries that cite it', async () => {
    render(<LessonEncyclopediaChips lessonId="database-joins-and-anti-joins" />);
    const sql = await screen.findByRole('link', { name: 'SQL' });
    expect(sql.getAttribute('href')).toBe('/learn/tech/sql');
    expect(screen.getByRole('link', { name: 'PostgreSQL' }).getAttribute('href')).toBe(
      '/learn/tech/postgresql',
    );
    fireEvent.click(sql);
    expect(navigateToAppUrl).toHaveBeenCalledWith('/learn/tech/sql');
  });

  it('renders nothing for a lesson no entry cites', async () => {
    const { container } = render(<LessonEncyclopediaChips lessonId="arrays-intro" />);
    await act(async () => {
      await import('@/content/encyclopediaLessonLinks');
    });
    expect(container.innerHTML).toBe('');
  });

  it('drops the previous lesson’s entries as soon as the lesson changes', async () => {
    const { container, rerender } = render(
      <LessonEncyclopediaChips lessonId="database-joins-and-anti-joins" />,
    );
    expect(await screen.findByRole('link', { name: 'SQL' })).toBeTruthy();

    rerender(<LessonEncyclopediaChips lessonId="go-tiny-program-shape-output" />);
    expect(screen.queryByRole('link', { name: 'SQL' })).toBeNull();
    expect(await screen.findByRole('link', { name: 'Go' })).toBeTruthy();

    rerender(<LessonEncyclopediaChips lessonId="arrays-intro" />);
    expect(container.innerHTML).toBe('');
    await act(async () => {
      await import('@/content/encyclopediaLessonLinks');
    });
    expect(container.innerHTML).toBe('');
  });

  it('shows the inline Encyclopedia hover card when live skill data is loaded', async () => {
    const runtime = createTestRuntime();
    setLiveTechSkills(
      {
        skills: [
          {
            id: 'sql',
            name: 'SQL',
            kind: 'language',
            categoryIds: ['database'],
            summary: 'Structured query language for relational data.',
            resumeSignals: {
              canonicalCategory: 'Databases',
              typicalRoles: ['Backend Engineer'],
              expertiseLevels: [],
              strongBulletPatterns: ['Cut reporting query time 6x with covering indexes'],
              weakBulletFlags: [],
              verificationHints: [],
              atsAliases: [],
            },
          },
        ],
        categories: [],
      },
      runtime,
    );
    render(
      <RuntimeProvider runtime={runtime}>
        <LessonEncyclopediaChips lessonId="database-joins-and-anti-joins" />
      </RuntimeProvider>,
    );
    const sql = await screen.findByRole('link', { name: 'SQL' });
    fireEvent.mouseEnter(sql);
    expect(screen.getByRole('tooltip').textContent).toContain(
      'Cut reporting query time 6x with covering indexes',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Practice Qs' }));
    expect(navigateToAppUrl).toHaveBeenCalledWith('/learn/tech/sql?tab=theory');
  });
});
