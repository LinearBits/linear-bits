/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { LessonEncyclopediaChips } from './LessonEncyclopediaChips';

const navigateToAppUrl = vi.hoisted(() => vi.fn());
vi.mock('@/lib/navigation/appRoute', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/navigation/appRoute')>()),
  navigateToAppUrl,
}));

describe('LessonEncyclopediaChips', () => {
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
});
