/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { EditorPrefs } from '@/store/user-prefs';
import { RunEditorTools } from './RunEditorTools';

function renderTools(referenceLocked?: boolean) {
  const setReferenceOpen = vi.fn();
  render(
    <RunEditorTools
      editorViewRef={{ current: null }}
      editorPrefs={{ wrap: false, fontSize: 12, lineHeight: 'normal' } as EditorPrefs}
      setEditorPrefs={vi.fn()}
      vimEnabled={false}
      setVimEnabled={vi.fn()}
      lang="go"
      lineCount={3}
      autocompleteEnabled={false}
      setAutocompleteEnabled={vi.fn()}
      ghostEnabled={false}
      setGhostEnabled={vi.fn()}
      referenceOpen={false}
      setReferenceOpen={setReferenceOpen}
      alternativeMethodSelected={false}
      harnessOpen={false}
      setHarnessOpen={vi.fn()}
      onReset={vi.fn()}
      onCopy={vi.fn()}
      copied={false}
      {...(referenceLocked !== undefined ? { referenceLocked } : {})}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Editor settings' }));
  return { setReferenceOpen };
}

describe('RunEditorTools Reference chip lock', () => {
  it('keeps the Reference glyph on a locked problem, pins the lock and stays clickable', () => {
    const { setReferenceOpen } = renderTools(true);

    const chip = screen.getByRole('button', { name: 'Reference (locked)' });
    expect(chip.querySelector('svg.lucide-eye')).not.toBeNull();
    expect(chip.querySelector('[data-pro-lock="lock"]')).not.toBeNull();
    fireEvent.click(chip);
    expect(setReferenceOpen).toHaveBeenCalledWith(true);
  });

  it('shows no lock on an open problem', () => {
    renderTools();
    const chip = screen.getByRole('button', { name: 'Reference' });
    expect(chip.querySelector('[data-pro-lock]')).toBeNull();
    expect(screen.getByRole('button', { name: 'Harness' }).querySelector('[data-pro-lock]')).toBe(
      null,
    );
  });
});
