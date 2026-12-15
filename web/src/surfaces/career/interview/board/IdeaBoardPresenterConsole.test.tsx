/** @vitest-environment happy-dom */
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { IdeaBoardPresenterConsole } from './IdeaBoardPresenterConsole';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  document.documentElement.classList.remove('dark');
});

describe('IdeaBoardPresenterConsole', () => {
  it('keeps the pop-up in step with stylesheets and theme added after it opened', async () => {
    const popupDoc = document.implementation.createHTMLDocument('popup');
    const popup = {
      document: popupDoc,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      close: vi.fn(),
    };
    vi.spyOn(window, 'open').mockReturnValue(popup as unknown as Window);
    render(
      <IdeaBoardPresenterConsole
        slides={[]}
        index={0}
        startedAt={0}
        onGo={vi.fn()}
        onClose={vi.fn()}
        onKey={vi.fn()}
      />,
    );
    const late = document.createElement('style');
    late.textContent = '.late-chunk { color: red; }';
    await act(async () => {
      document.head.append(late);
      document.documentElement.classList.add('dark');
      await Promise.resolve();
    });
    expect(popupDoc.head.textContent).toContain('.late-chunk');
    expect(popupDoc.documentElement.classList.contains('dark')).toBe(true);
    await act(async () => {
      document.documentElement.classList.remove('dark');
      await Promise.resolve();
    });
    expect(popupDoc.documentElement.classList.contains('dark')).toBe(false);
    late.remove();
  });
});
