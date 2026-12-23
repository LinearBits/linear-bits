import './globalShim';
import React, { useRef, useState } from 'react';
import { EditorState, RichUtils, type ContentBlock, type ContentState } from 'draft-js';
import {
  BoldButton,
  ItalicButton,
  UnderlineButton,
  CodeButton,
  HeadlineOneButton,
  HeadlineTwoButton,
  BlockquoteButton,
  UnorderedListButton,
  OrderedListButton,
} from '@draft-js-plugins/buttons';
import type { ToolbarChildrenProps } from '@draft-js-plugins/static-toolbar/lib/components/Toolbar';
import type { DraftUIProps } from './types';
import { pushAppToast } from './toast';
import { toLinkUrl } from './internal/url';

/** Same ceiling as block-note uploads: the data: URL is saved in shared localStorage. */
const MAX_INLINE_IMAGE_BYTES = 1024 * 1024;

/* ═══════════════════════════════════════════════════════════════════
   ToolbarButtons.tsx — Formatting controls for the static + inline
   toolbars, a real LINK button (with entity + clickable decorator), and
   an image-insert button factory.

   Previously both toolbars rendered with NO children, so they were
   completely empty — the editor had no Bold/Italic/heading/list/link
   controls at all. These supply them.
   ═══════════════════════════════════════════════════════════════════ */

const Separator: React.FC = () => <span className="dfx-toolbar-separator" aria-hidden="true" />;

/* ── LINK entity: decorator + button ──────────────────────────────── */

/** Decorator strategy: find ranges backed by a LINK entity. */
export function findLinkEntities(
  block: ContentBlock,
  callback: (start: number, end: number) => void,
  contentState: ContentState,
): void {
  block.findEntityRanges((character) => {
    const key = character.getEntity();
    return key !== null && contentState.getEntity(key).getType() === 'LINK';
  }, callback);
}

/** Renders a LINK entity as a safe, clickable anchor. */
export const LinkSpan: React.FC<{
  contentState: ContentState;
  entityKey: string;
  children: React.ReactNode;
}> = ({ contentState, entityKey, children }) => {
  const { url } = contentState.getEntity(entityKey).getData();
  // Same rule as DraftRawView: a `javascript:` URL in a shared note must not run.
  const trimmed = typeof url === 'string' ? url.trim() : '';
  const href = /^(https?:|mailto:)/i.test(trimmed) ? trimmed : null;
  if (!href) return <span className="dfx-link">{children}</span>;
  return (
    <a className="dfx-link" href={href} target="_blank" rel="noopener noreferrer" title={href}>
      {children}
    </a>
  );
};

/** Wrap the current selection in a LINK entity pointing at `url`. */
function applyLink(
  getEditorState: () => EditorState,
  setEditorState: (s: EditorState) => void,
  url: string,
): void {
  const editorState = getEditorState();
  const content = editorState.getCurrentContent();
  const withEntity = content.createEntity('LINK', 'MUTABLE', { url });
  const entityKey = withEntity.getLastCreatedEntityKey();
  const withContent = EditorState.set(editorState, { currentContent: withEntity });
  setEditorState(RichUtils.toggleLink(withContent, withContent.getSelection(), entityKey));
}

/** Whether the caret (or selection start) sits on a LINK entity. */
export function selectionHasLink(getEditorState: (() => EditorState) | undefined): boolean {
  if (typeof getEditorState !== 'function') return false;
  const editorState = getEditorState();
  const selection = editorState.getSelection();
  const content = editorState.getCurrentContent();
  const block = content.getBlockForKey(selection.getStartKey());
  // An empty block has no characters, so getEntityAt() would read an
  // out-of-range character and throw. Only probe when the block has content.
  if (!block || block.getLength() === 0) return false;
  const probe = Math.min(selection.getStartOffset(), block.getLength() - 1);
  const entityKey = block.getEntityAt(probe);
  return entityKey !== null && content.getEntity(entityKey).getType() === 'LINK';
}

/** The little URL editor that takes over the toolbar when adding a link. */
export const LinkInput: React.FC<{
  getEditorState: () => EditorState;
  setEditorState: (s: EditorState) => void;
  /**
   * Called once, when the link is applied or the field dismissed; `fromKeyboard`
   * is true for Enter / Escape (false when focus simply left the field).
   */
  onDone: (fromKeyboard: boolean) => void;
}> = ({ getEditorState, setEditorState, onDone }) => {
  const [value, setValue] = useState('');
  // Enter refocuses the editor, which blurs this field: that blur must not
  // apply the link a second time.
  const finished = useRef(false);

  const finish = (fromKeyboard: boolean, apply: boolean) => {
    if (finished.current) return;
    // A bare `example.com` gets https: saved as typed, the link drew as plain text.
    const typed = apply ? value.trim() : '';
    const url = typed ? toLinkUrl(typed) : null;
    if (typed && !url) {
      pushAppToast('Links must be web (http/https) or mailto: addresses.', 'bad');
      // Enter keeps the field open to fix the link; leaving it drops the link.
      if (fromKeyboard) return;
    }
    finished.current = true;
    if (url) applyLink(getEditorState, setEditorState, url);
    onDone(fromKeyboard);
  };
  const confirm = () => finish(false, true);

  return (
    <div className="dfx-link-input">
      <input
        autoFocus
        type="url"
        placeholder="Paste a link and press Enter"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') {
            e.preventDefault();
            finish(true, true);
          } else if (e.key === 'Escape') {
            e.preventDefault();
            finish(true, false);
          }
        }}
        onBlur={confirm}
      />
    </div>
  );
};

/** Toolbar button that opens the link editor (or removes an existing link). */
const LinkButton: React.FC<ToolbarChildrenProps> = (props) => {
  const { getEditorState, setEditorState, onOverrideContent, theme } = props;

  // The toolbar's plugin store wires getEditorState on the host Editor's
  // mount, so it can be undefined on the very first render; probe guarded.
  const hasLink = selectionHasLink(getEditorState);

  const onClick = () => {
    if (typeof getEditorState !== 'function') return;
    if (hasLink) {
      // Toggle off: remove the link from the current selection.
      const editorState = getEditorState();
      setEditorState(RichUtils.toggleLink(editorState, editorState.getSelection(), null));
      return;
    }
    // Render the URL editor in place of the toolbar.
    onOverrideContent(() => (
      <LinkInput
        getEditorState={getEditorState}
        setEditorState={setEditorState}
        onDone={() => onOverrideContent(undefined)}
      />
    ));
  };

  return (
    <div className={theme.buttonWrapper}>
      <button
        tabIndex={0}
        type="button"
        className={`${theme.button}${hasLink ? ` ${theme.active}` : ''}`}
        // mouseDown-preventDefault keeps the editor selection while clicking.
        onMouseDown={(e) => e.preventDefault()}
        onClick={onClick}
        aria-label={hasLink ? 'Remove link' : 'Add link'}
        title={hasLink ? 'Remove link' : 'Add link'}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M3.9 12a3.1 3.1 0 0 1 3.1-3.1h4V7H7a5 5 0 0 0 0 10h4v-1.9H7A3.1 3.1 0 0 1 3.9 12Zm4.1 1h8v-2H8v2Zm9-6h-4v1.9h4a3.1 3.1 0 1 1 0 6.2h-4V17h4a5 5 0 0 0 0-10Z" />
        </svg>
      </button>
    </div>
  );
};

/**
 * The shared toolbar content used by BOTH the static and the inline
 * (floating) toolbars. `externalProps` carries the live theme +
 * getEditorState/setEditorState/onOverrideContent.
 */
export const FormatButtons: React.FC<ToolbarChildrenProps> = (externalProps) => (
  <>
    <BoldButton {...externalProps} />
    <ItalicButton {...externalProps} />
    <UnderlineButton {...externalProps} />
    <CodeButton {...externalProps} />
    <Separator />
    <HeadlineOneButton {...externalProps} />
    <HeadlineTwoButton {...externalProps} />
    <BlockquoteButton {...externalProps} />
    <Separator />
    <UnorderedListButton {...externalProps} />
    <OrderedListButton {...externalProps} />
    <Separator />
    <LinkButton {...externalProps} />
  </>
);

/* ── Image insert button ──────────────────────────────────────────── */

type AddImage = (
  editorState: EditorState,
  url: string,
  extraData: Record<string, unknown>,
) => EditorState;

/** Builds an "Insert image" toolbar button bound to the image plugin's addImage. */
export function makeImageButton(addImage: AddImage): React.FC<DraftUIProps> {
  return function ImageButton({ getEditorState, setEditorState }) {
    const inputRef = React.useRef<HTMLInputElement>(null);

    const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = ''; // allow re-selecting the same file
      if (!file) return;
      // "All files" in the picker lets anything through; SVGs are refused by
      // DraftRawView so reject them up front alongside non-images.
      if (!file.type.startsWith('image/')) {
        pushAppToast('That file is not an image.', 'bad');
        return;
      }
      if (file.type.toLowerCase() === 'image/svg+xml') {
        pushAppToast(
          'SVG images are not supported. Choose a PNG, JPEG, WebP, GIF, or AVIF image.',
          'bad',
        );
        return;
      }
      if (file.size > MAX_INLINE_IMAGE_BYTES) {
        pushAppToast('That image is over 1 MB, too large to keep in a note.', 'bad');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const src = reader.result;
        if (typeof src === 'string') {
          setEditorState(addImage(getEditorState(), src, {}));
        }
      };
      reader.onerror = () => {
        pushAppToast('That image could not be read. Try choosing it again.', 'bad');
      };
      reader.readAsDataURL(file);
    };

    return (
      <div className="dfx-btn-wrap">
        <button
          tabIndex={0}
          type="button"
          className="dfx-btn"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => inputRef.current?.click()}
          aria-label="Insert image"
          title="Insert image"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm0 2v9.6l3.5-3.5 4 4L16 14l3 3V5H5Zm3.5 2.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Z" />
          </svg>
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
          hidden
          onChange={onFile}
        />
      </div>
    );
  };
}
