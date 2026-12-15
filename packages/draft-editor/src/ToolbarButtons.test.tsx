/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ContentState, EditorState, SelectionState } from 'draft-js';
import * as toastBridge from './toast';
import { LinkInput, makeImageButton } from './ToolbarButtons';
import { toLinkUrl } from './internal/url';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function selectedWord() {
  const content = ContentState.createFromText('example');
  const key = content.getFirstBlock().getKey();
  const selection = SelectionState.createEmpty(key).merge({ anchorOffset: 0, focusOffset: 7 });
  return EditorState.forceSelection(EditorState.createWithContent(content), selection);
}

function typeLink(value: string) {
  let state = selectedWord();
  const setEditorState = vi.fn((next: EditorState) => {
    state = next;
  });
  const onDone = vi.fn();
  render(
    <LinkInput getEditorState={() => state} setEditorState={setEditorState} onDone={onDone} />,
  );
  const input = screen.getByPlaceholderText('Paste a link and press Enter');
  fireEvent.change(input, { target: { value } });
  fireEvent.keyDown(input, { key: 'Enter' });
  const content = state.getCurrentContent();
  const entity = content.getFirstBlock().getEntityAt(0);
  return { url: entity ? content.getEntity(entity).getData().url : null, onDone, input };
}

describe('draft link input', () => {
  it('saves a bare domain as an https link the note can draw', () => {
    const { url, onDone } = typeLink('example.com');
    expect(url).toBe('https://example.com/');
    expect(onDone).toHaveBeenCalledWith(true);
  });

  it('refuses another scheme with a message and keeps the field open', () => {
    const toast = vi.spyOn(toastBridge, 'pushAppToast').mockImplementation(() => {});
    const { url, onDone } = typeLink('javascript:alert(1)');
    expect(url).toBeNull();
    expect(onDone).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith(expect.stringContaining('mailto'), 'bad');
  });
});

describe('draft image insert', () => {
  it('refuses a file that is not an image', () => {
    const toast = vi.spyOn(toastBridge, 'pushAppToast').mockImplementation(() => {});
    const addImage = vi.fn();
    const ImageButton = makeImageButton(addImage);
    const { container } = render(
      <ImageButton getEditorState={() => EditorState.createEmpty()} setEditorState={vi.fn()} />,
    );
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(input, 'files', {
      value: [new File(['notes'], 'notes.txt', { type: 'text/plain' })],
      configurable: true,
    });
    fireEvent.change(input);
    expect(toast).toHaveBeenCalledWith('That file is not an image.', 'bad');
    expect(addImage).not.toHaveBeenCalled();
  });
});

describe('toLinkUrl', () => {
  it('reads host:port as a host and a bare address as an email', () => {
    expect(toLinkUrl('localhost:5173/notes')).toBe('https://localhost:5173/notes');
    expect(toLinkUrl('user@example.com')).toBe('mailto:user@example.com');
    expect(toLinkUrl('javascript:alert(1)')).toBeNull();
  });
});
