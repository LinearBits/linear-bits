/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { IdeaInterviewPanel } from './ideaInterviewPanelLoader';

const chunk = vi.hoisted(() => ({ offline: true }));
vi.mock('./ideaInterviewPanelBodies', () => ({
  // Read once the chunk "arrives": throwing here fails the load like a dropped chunk.
  get IDEA_INTERVIEW_BODIES() {
    if (chunk.offline) throw new Error('chunk failed');
    return { 'prep-brief': () => <p>Brief form</p> };
  },
}));

describe('IdeaInterviewPanel', () => {
  afterEach(cleanup);

  it('offers a retry after a failed load instead of loading forever', async () => {
    render(<IdeaInterviewPanel kind="prep-brief" fallback={<p>Loading brief…</p>} />);
    expect(screen.getByText('Loading brief…')).toBeTruthy();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('This tool could not load.');
    expect(screen.queryByText('Loading brief…')).toBeNull();

    chunk.offline = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('Loading brief…')).toBeTruthy();
    expect(await screen.findByText('Brief form')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('tries again when a panel mounts after a failed background preload', async () => {
    vi.resetModules();
    chunk.offline = true;
    const loader = await import('./ideaInterviewPanelLoader');
    await expect(loader.loadIdeaInterviewBodies()).rejects.toThrow('chunk failed');
    chunk.offline = false;
    render(<loader.IdeaInterviewPanel kind="prep-brief" fallback={<p>Loading brief…</p>} />);
    expect(await screen.findByText('Brief form')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
