import './globalShim';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ContentState,
  EditorState,
  RichUtils,
  convertFromRaw,
  convertToRaw,
  getDefaultKeyBinding,
  type DraftHandleValue,
} from 'draft-js';
import Editor, { composeDecorators } from '@draft-js-plugins/editor';

import 'draft-js/dist/Draft.css';
import '@draft-js-plugins/static-toolbar/lib/plugin.css';
import '@draft-js-plugins/inline-toolbar/lib/plugin.css';
import '@draft-js-plugins/emoji/lib/plugin.css';
import '@draft-js-plugins/alignment/lib/plugin.css';
import '@draft-js-plugins/focus/lib/plugin.css';
import '@draft-js-plugins/hashtag/lib/plugin.css';
import '@draft-js-plugins/undo/lib/plugin.css';
import '@draft-js-plugins/divider/lib/plugin.css';
import '@draft-js-plugins/image/lib/plugin.css';
import '@draft-js-plugins/linkify/lib/plugin.css';
import './DraftNotesEditor.css';

import { compactDraftPlugins, coreDraftPlugins } from './plugins';
import { InlineFormatBar } from './InlineFormatBar';
import { continueChecklistOnReturn } from './checklistCommands';
import { LINK_COMMAND, applyFormatCommand, formatKeyCommand } from './formatCommands';
import type { CoreDraftPlugin, DraftPluginInstance, DraftUIComponent } from './types';
import { useOnPageHidden } from './internal/onPageHidden';

export interface DraftNotesEditorProps {
  value: string;
  onChange: (rawJson: string) => void;
  readOnly?: boolean;
  /**
   * `full` (default): the panel editor with its toolbar and plugins.
   * `inline`: a chromeless editor for a card body with a small formatting pill.
   */
  variant?: 'full' | 'inline' | undefined;
  /** Focus on mount with the caret at the end. */
  autoFocus?: boolean | undefined;
  placeholder?: string | undefined;
  /** Escape or ⌘/Ctrl+Enter: the host leaves edit mode. */
  onExit?: (() => void) | undefined;
  /**
   * Inline variant: render the formatting bar into this element (a host
   * toolbar) instead of above the words. Unset or null keeps the pill.
   */
  formatBarHost?: HTMLElement | null | undefined;
}

const EXIT_COMMAND = 'dfx-exit';

/**
 * `next` with `previous`'s caret where its blocks still exist (Draft keeps
 * block keys in the raw document), so replacing the text under a focused
 * editor does not throw the caret back to the start.
 */
function keepSelection(previous: EditorState, next: EditorState): EditorState {
  const selection = previous.getSelection();
  if (!selection.getHasFocus()) return next;
  const content = next.getCurrentContent();
  const anchor = content.getBlockForKey(selection.getAnchorKey());
  const focus = content.getBlockForKey(selection.getFocusKey());
  if (!anchor || !focus) return EditorState.moveFocusToEnd(next);
  return EditorState.forceSelection(
    next,
    selection.merge({
      anchorOffset: Math.min(selection.getAnchorOffset(), anchor.getLength()),
      focusOffset: Math.min(selection.getFocusOffset(), focus.getLength()),
    }),
  );
}

/**
 * Anything that is not a raw document (legacy plain text, a cut-off save) is
 * shown as its text: loading it empty let the first keystroke overwrite it.
 */
function contentFromRaw(rawJson: string): ContentState {
  if (!rawJson.trim()) return ContentState.createFromText('');
  try {
    return convertFromRaw(JSON.parse(rawJson));
  } catch {
    return ContentState.createFromText(rawJson);
  }
}

function stateFromRaw(rawJson: string): EditorState {
  return EditorState.createWithContent(contentFromRaw(rawJson));
}

/** Our own raws kept to tell a late echo of one from a teammate's edit. */
const EMITTED_HISTORY = 50;

/** Typing pause before the note is serialized and saved, as the block editor does. */
const CHANGE_DEBOUNCE_MS = 150;

function rawFromState(state: EditorState): string {
  return JSON.stringify(convertToRaw(state.getCurrentContent()));
}

function instantiate(contributions: readonly CoreDraftPlugin[]) {
  const sorted = [...contributions].sort((a, b) => a.order - b.order);
  const pluginList: unknown[] = [];
  const decorators: unknown[] = [];
  const ui: DraftUIComponent[] = [];

  for (const contribution of sorted) {
    if (!contribution.create) continue;
    const instance: DraftPluginInstance = contribution.create();
    pluginList.push(instance.plugin);
    if (instance.decorator) decorators.push(instance.decorator);
    if (instance.ui) ui.push(...instance.ui);
  }

  const composed = composeDecorators(...(decorators as never[]));
  for (const contribution of sorted) {
    if (!contribution.createWithDecorator) continue;
    const instance = contribution.createWithDecorator(composed);
    pluginList.push(instance.plugin);
    if (instance.ui) ui.push(...instance.ui);
  }

  const bySlot = (slot: DraftUIComponent['slot']) =>
    ui.filter((item) => item.slot === slot).sort((a, b) => a.order - b.order);

  return { plugins: pluginList, toolbarUI: bySlot('toolbar'), overlayUI: bySlot('overlay') };
}

export function DraftNotesEditor({
  value,
  onChange,
  readOnly = false,
  variant = 'full',
  autoFocus = false,
  placeholder,
  onExit,
  formatBarHost,
}: DraftNotesEditorProps) {
  const inline = variant === 'inline';
  // ⌘K reaches the format bar, which owns the URL field, as a counter bump.
  const [linkRequest, setLinkRequest] = useState(0);
  const [editorState, setEditorState] = useState(() => stateFromRaw(value));
  const editorRef = useRef<Editor | null>(null);
  const stateRef = useRef(editorState);
  stateRef.current = editorState;
  const getEditorState = useRef(() => stateRef.current).current;
  const emitted = useRef(value);
  const emittedHistory = useRef<string[]>([]);
  const exitRef = useRef(onExit);
  exitRef.current = onExit;
  // Kept from the last editable render: the edit flushed as readOnly turns on was
  // made then, and a host that ignores changes while read-only would drop it.
  const onChangeRef = useRef(onChange);
  if (!readOnly) onChangeRef.current = onChange;
  // The content last saved, pending or taken in: a state that still holds it is
  // a caret or focus change, with nothing to serialize.
  const contentRef = useRef(editorState.getCurrentContent());
  const pendingRef = useRef<EditorState | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // A value from the host that arrived while an edit was pending: looked at
  // again once that edit is flushed, or it would never show.
  const skippedValueRef = useRef(false);
  const [resyncTick, setResyncTick] = useState(0);
  const mountedRef = useRef(true);

  /** Saves an edit still inside the typing debounce now. */
  const flush = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    const pending = pendingRef.current;
    if (!pending) return;
    pendingRef.current = null;
    const raw = rawFromState(pending);
    if (raw !== emitted.current) {
      emitted.current = raw;
      emittedHistory.current.push(raw);
      if (emittedHistory.current.length > EMITTED_HISTORY) emittedHistory.current.shift();
      onChangeRef.current(raw);
    }
    if (skippedValueRef.current) {
      skippedValueRef.current = false;
      if (mountedRef.current) setResyncTick((tick) => tick + 1);
    }
  }, []);

  useEffect(() => {
    if (value === emitted.current) return;
    // A late echo of an earlier save of ours: the words typed since would go.
    if (emittedHistory.current.includes(value)) return;
    if (pendingRef.current) {
      skippedValueRef.current = true;
      return;
    }
    // Past a teammate's edit, the note may come back to one of ours for real.
    emittedHistory.current = [];
    emitted.current = value;
    const content = contentFromRaw(value);
    contentRef.current = content;
    // New text from outside (a teammate's edit): pushed as one undo step so the
    // local history survives, and the caret stays where it was.
    setEditorState((previous) =>
      keepSelection(previous, EditorState.push(previous, content, 'insert-fragment')),
    );
  }, [value, resyncTick]);

  // Turning read-only (a host save in flight) saves the last keystrokes, as do
  // unmounting and the page hiding (a reload or tab close never unmounts).
  useEffect(() => {
    if (readOnly) flush();
  }, [readOnly, flush]);
  const refocusRafRef = useRef<number | null>(null);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (refocusRafRef.current !== null) {
        cancelAnimationFrame(refocusRafRef.current);
        refocusRafRef.current = null;
      }
      flush();
    };
  }, [flush]);
  useOnPageHidden(flush);

  useEffect(() => {
    if (!autoFocus || readOnly) return;
    setEditorState((state) => EditorState.moveFocusToEnd(state));
    // Draft only moves the DOM selection once the editor has rendered with focus.
    const frame = requestAnimationFrame(() => editorRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [autoFocus, readOnly]);

  const { plugins, toolbarUI, overlayUI } = useMemo(
    () => instantiate(inline ? compactDraftPlugins : coreDraftPlugins),
    [inline],
  );

  const publish = (next: EditorState) => {
    setEditorState(next);
    if (readOnly) return;
    // Draft.js reports caret moves and focus through the same callback: the
    // content is the same object, so the note is neither serialized nor saved.
    const content = next.getCurrentContent();
    if (content === contentRef.current) return;
    contentRef.current = content;
    pendingRef.current = next;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(flush, CHANGE_DEBOUNCE_MS);
  };

  const handleKeyCommand = (command: string, state: EditorState): DraftHandleValue => {
    if (command === EXIT_COMMAND) {
      // The host saves as it leaves edit mode: hand it the last keystrokes first.
      flush();
      exitRef.current?.();
      return 'handled';
    }
    if (readOnly) return 'not-handled';
    if (inline && command === LINK_COMMAND) {
      setLinkRequest((count) => count + 1);
      return 'handled';
    }
    const next =
      (inline ? applyFormatCommand(state, command) : null) ??
      RichUtils.handleKeyCommand(state, command);
    if (next) {
      publish(next);
      return 'handled';
    }
    return 'not-handled';
  };

  const keyBindingFn = (event: React.KeyboardEvent): string | null | undefined => {
    if (inline && onExit) {
      if (event.key === 'Escape') return EXIT_COMMAND;
      if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) return EXIT_COMMAND;
    }
    return (inline ? formatKeyCommand(event) : null) ?? getDefaultKeyBinding(event);
  };

  const handleReturn = (event: React.KeyboardEvent, state: EditorState): DraftHandleValue => {
    if (!inline || readOnly || event.shiftKey || event.metaKey || event.ctrlKey)
      return 'not-handled';
    const next = continueChecklistOnReturn(state);
    if (!next) return 'not-handled';
    publish(next);
    return 'handled';
  };

  const onTab = (event: React.KeyboardEvent) => {
    if (!inline || readOnly) return;
    const next = RichUtils.onTab(event, stateRef.current, 4);
    if (next !== stateRef.current) publish(next);
  };

  const uiProps = { getEditorState, setEditorState: publish };
  const formatBar =
    inline && !readOnly ? (
      <InlineFormatBar
        getEditorState={getEditorState}
        setEditorState={publish}
        docked={!!formatBarHost}
        linkRequest={linkRequest}
        // Draft's focus() re-emits the state it last rendered: wait for the
        // link to render first, or focusing would drop it.
        onRefocus={() => {
          if (refocusRafRef.current !== null) cancelAnimationFrame(refocusRafRef.current);
          refocusRafRef.current = requestAnimationFrame(() => {
            refocusRafRef.current = null;
            editorRef.current?.focus();
          });
        }}
      />
    ) : null;

  return (
    <div
      className={`dfx-editor${inline ? ' dfx-editor--inline' : ''}`}
      role="group"
      aria-label="Rich text editor"
      aria-readonly={readOnly}
      // Runs before a host's own blur handler (it may save or leave edit mode).
      onBlur={flush}
    >
      {readOnly ? null : inline ? (
        formatBarHost ? (
          createPortal(formatBar, formatBarHost)
        ) : (
          formatBar
        )
      ) : (
        <div className="dfx-toolbar">
          {toolbarUI.map(({ id, render: Item }) => (
            <Item key={id} {...uiProps} />
          ))}
        </div>
      )}
      <div
        className="dfx-body"
        onClick={(event) => {
          if (event.target === event.currentTarget) editorRef.current?.focus();
        }}
      >
        <Editor
          editorState={editorState}
          onChange={publish}
          plugins={plugins as never}
          handleKeyCommand={handleKeyCommand}
          keyBindingFn={keyBindingFn as never}
          handleReturn={handleReturn as never}
          onTab={onTab as never}
          ref={editorRef}
          readOnly={readOnly}
          placeholder={placeholder ?? (inline ? 'Write…' : 'Shared notes…')}
        />
        {readOnly ? null : overlayUI.map(({ id, render: Item }) => <Item key={id} {...uiProps} />)}
      </div>
    </div>
  );
}
