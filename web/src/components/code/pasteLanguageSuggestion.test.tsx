// @vitest-environment happy-dom

import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  isSubstantialPaste,
  PASTE_DEBOUNCE_MS,
  PasteLanguageSuggestion,
  usePasteLanguageSuggestion,
  type CodeLanguageDetector,
} from './pasteLanguageSuggestion';

const LANGUAGES = [
  { id: 'java', label: 'Java' },
  { id: 'python', label: 'Python' },
  { id: 'javascript', label: 'JavaScript' },
];

const PY =
  'def two_sum(nums, target):\n    seen = {}\n    for i, n in enumerate(nums):\n        pass';

function Harness({
  lang,
  detect,
  onSwitch,
}: {
  lang: string;
  detect: CodeLanguageDetector | null;
  onSwitch: (id: string) => void;
}) {
  const paste = usePasteLanguageSuggestion({ lang, languages: LANGUAGES, detect, onSwitch });
  return (
    <div>
      <textarea aria-label="Code" onPaste={paste.onPaste} />
      <PasteLanguageSuggestion
        suggestion={paste.suggestion}
        onAccept={paste.accept}
        onDismiss={paste.dismiss}
      />
    </div>
  );
}

function pasteText(text: string) {
  fireEvent.paste(screen.getByLabelText('Code'), {
    clipboardData: { getData: (type: string) => (type === 'text/plain' ? text : '') },
  });
}

async function settle() {
  await act(async () => {
    vi.advanceTimersByTime(PASTE_DEBOUNCE_MS);
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe('usePasteLanguageSuggestion', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('offers a confident switch for a multi-line paste and never switches on its own', async () => {
    const detect = vi.fn<CodeLanguageDetector>().mockResolvedValue({
      lang: 'python',
      confidence: 0.93,
    });
    const onSwitch = vi.fn();
    render(<Harness lang="java" detect={detect} onSwitch={onSwitch} />);

    pasteText(PY);
    expect(detect).not.toHaveBeenCalled();
    await settle();

    expect(detect).toHaveBeenCalledTimes(1);
    expect(detect).toHaveBeenCalledWith(PY);
    expect(screen.getByRole('status').textContent).toBe('Looks like Python — switch?');
    expect(onSwitch).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Switch the language to Python' }));
    expect(onSwitch).toHaveBeenCalledWith('python');
    expect(screen.queryByRole('group', { name: 'Language suggestion' })).toBeNull();
  });

  it('asks once for back-to-back pastes, about the last one', async () => {
    const detect = vi.fn<CodeLanguageDetector>().mockResolvedValue({
      lang: 'python',
      confidence: 0.9,
    });
    render(<Harness lang="java" detect={detect} onSwitch={vi.fn()} />);

    pasteText(`${PY}\n# first`);
    pasteText(PY);
    await settle();
    expect(detect).toHaveBeenCalledTimes(1);
    expect(detect).toHaveBeenCalledWith(PY);
  });

  it('ignores small pastes, same-language answers, soft guesses and unlisted languages', async () => {
    const detect = vi.fn<CodeLanguageDetector>();
    const { rerender } = render(<Harness lang="java" detect={detect} onSwitch={vi.fn()} />);

    pasteText('x = 1');
    await settle();
    expect(detect).not.toHaveBeenCalled();

    detect.mockResolvedValueOnce({ lang: 'java', confidence: 0.99 });
    pasteText(PY);
    await settle();
    detect.mockResolvedValueOnce({ lang: 'python', confidence: 0.6 });
    pasteText(PY);
    await settle();
    detect.mockResolvedValueOnce({ lang: 'rust', confidence: 0.95 });
    pasteText(PY);
    await settle();
    expect(detect).toHaveBeenCalledTimes(3);
    expect(screen.queryByRole('group', { name: 'Language suggestion' })).toBeNull();

    // No detector (a guest, a closed tools route): nothing is asked at all.
    rerender(<Harness lang="java" detect={null} onSwitch={vi.fn()} />);
    pasteText(PY);
    await settle();
    expect(detect).toHaveBeenCalledTimes(3);
  });

  it('dismisses by button or Escape, and retires the offer when the language changes', async () => {
    const detect = vi.fn<CodeLanguageDetector>().mockResolvedValue({
      lang: 'javascript',
      confidence: 0.88,
    });
    const { rerender } = render(<Harness lang="java" detect={detect} onSwitch={vi.fn()} />);

    pasteText(PY);
    await settle();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss the language suggestion' }));
    expect(screen.queryByRole('group', { name: 'Language suggestion' })).toBeNull();

    pasteText(PY);
    await settle();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Switch the language to JavaScript' }), {
      key: 'Escape',
    });
    expect(screen.queryByRole('group', { name: 'Language suggestion' })).toBeNull();

    pasteText(PY);
    await settle();
    expect(screen.getByRole('group', { name: 'Language suggestion' })).toBeTruthy();
    rerender(<Harness lang="python" detect={detect} onSwitch={vi.fn()} />);
    expect(screen.queryByRole('group', { name: 'Language suggestion' })).toBeNull();
  });
});

describe('isSubstantialPaste', () => {
  it('needs three lines or eighty characters', () => {
    expect(isSubstantialPaste('a\nb')).toBe(false);
    expect(isSubstantialPaste('a\nb\nc')).toBe(true);
    expect(isSubstantialPaste('x'.repeat(80))).toBe(true);
    expect(isSubstantialPaste('   \n  \n ')).toBe(false);
  });
});
