/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ReferencePeek } from './ReferencePeek';
import type { LineDiffResult } from './lineDiff';

const identical: LineDiffResult = {
  rows: [{ mark: 'same', text: 'for i:=0;i<n{', line: 1 }],
  addedLines: 0,
  removedLines: 0,
  draftChanged: new Set(),
  identical: true,
};

function renderPeek(ignoreSpaces: boolean, setIgnoreSpaces = vi.fn()) {
  return render(
    <ReferencePeek
      reference="for i := 0; i < n {"
      methodLabel="Two pointers"
      alternativeMethodSelected
      primaryMethodSource="for i:=0;i<n{"
      lang="go"
      tab="diff"
      setTab={vi.fn()}
      diff={identical}
      ignoreSpaces={ignoreSpaces}
      setIgnoreSpaces={setIgnoreSpaces}
      ignoreNewlines
      setIgnoreNewlines={vi.fn()}
      onClose={vi.fn()}
    />,
  );
}

describe('ReferencePeek ignore spaces', () => {
  it('starts pressed on the diff tab', () => {
    renderPeek(true);
    const toggle = screen.getByRole('button', { name: 'Ignore spaces' });
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(
      screen.getByRole('button', { name: 'Ignore newlines' }).getAttribute('aria-pressed'),
    ).toBe('true');
    expect(screen.getByText(/line for line, ignoring spaces and newlines/)).toBeTruthy();
  });

  it('turns the option off', () => {
    const setIgnoreSpaces = vi.fn();
    renderPeek(true, setIgnoreSpaces);
    fireEvent.click(screen.getByRole('button', { name: 'Ignore spaces' }));
    expect(setIgnoreSpaces).toHaveBeenCalledWith(false);
  });

  it('hides a space-only compare and shows it again when spaces count', () => {
    const { rerender } = render(
      <ReferencePeek
        reference="for i := 0; i < n {"
        methodLabel="Two pointers"
        alternativeMethodSelected
        primaryMethodSource="for i:=0;i<n{"
        lang="go"
        tab="compare"
        setTab={vi.fn()}
        diff={null}
        ignoreSpaces
        setIgnoreSpaces={vi.fn()}
        ignoreNewlines
        setIgnoreNewlines={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(
      screen.getByText(/matches the reference method line for line, ignoring spaces and newlines/),
    ).toBeTruthy();

    rerender(
      <ReferencePeek
        reference="for i := 0; i < n {"
        methodLabel="Two pointers"
        alternativeMethodSelected
        primaryMethodSource="for i:=0;i<n{"
        lang="go"
        tab="compare"
        setTab={vi.fn()}
        diff={null}
        ignoreSpaces={false}
        setIgnoreSpaces={vi.fn()}
        ignoreNewlines
        setIgnoreNewlines={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(
      screen.queryByText(
        /matches the reference method line for line, ignoring spaces and newlines/,
      ),
    ).toBeNull();
    expect(screen.getByText('for i := 0; i < n {')).toBeTruthy();
    expect(screen.getByText('for i:=0;i<n{')).toBeTruthy();
  });
});
