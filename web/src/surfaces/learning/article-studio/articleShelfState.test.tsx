/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Library } from './ArticleLibrary';
import { ArticleScene } from './ArticleScene';
import { shelfHref } from './shared';

const TOPIC = 'Practice & method';

afterEach(cleanup);
beforeEach(() => {
  window.history.replaceState(null, '', '/learn/articles');
  window.localStorage.clear();
});

describe('article shelf state', () => {
  it('keeps the search box as typed when a topic is chosen mid-query', () => {
    render(<Library />);
    const box = screen.getByRole('searchbox', { name: 'Search articles' }) as HTMLInputElement;
    fireEvent.change(box, { target: { value: 'memory ' } });
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${TOPIC}`) }));
    expect(box.value).toBe('memory ');
  });

  it('keeps the topic and order on the way back to the shelf', () => {
    window.history.replaceState(
      null,
      '',
      '/learn/articles/why-you-remember-the-road?topic=AI%20history&sort=newest',
    );
    expect(shelfHref()).toBe('/learn/articles/library?topic=AI+history&sort=newest');
  });

  it('does not fetch the full-size room art until the inspect dialog opens', () => {
    const scene = {
      kind: 'scene',
      stop: 1,
      room: 'Hall',
      beat: 'Arrival',
      setting: 'Front hall',
      locus: 'hall',
      sectionId: 'hall',
      cast: 'tya',
      action: 'opens the door',
      art: '/art/hall.webp',
      probe: 'What changed?',
      meaning: 'Meaning',
      connection: 'Connection',
    } as unknown as Parameters<typeof ArticleScene>[0]['scene'];
    render(<ArticleScene scene={scene} recallMode={false} />);
    const images = document.querySelectorAll('img');
    expect(images).toHaveLength(2);
    for (const image of images) expect(image.getAttribute('loading')).toBe('lazy');
  });
});
