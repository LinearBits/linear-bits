import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { EditorContent, useEditor, type Editor, type JSONContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
  BoldIcon,
  CodeIcon,
  Heading1Icon,
  Heading2Icon,
  ItalicIcon,
  ListIcon,
  ListOrderedIcon,
  MinusIcon,
  QuoteIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { blocksFromJson, blocksToTiptapDoc, tiptapDocToBlocks } from './tiptapBlockCompat';
import {
  TIPTAP_BLOCK_COMMANDS,
  draftRawToTiptapDoc,
  tiptapDocToPlainText,
  type TiptapBlockCommand,
} from './tiptapDraftCompat';

export interface TiptapBlockEditorProps {
  /** Tiptap JSONContent, Draft.js raw JSON, or plain text seed. */
  initialContent?: JSONContent | string | undefined;
  /** External replacement document; ignored on initial mount unless object reference updates. */
  externalDoc?: JSONContent | undefined;
  variant?: 'full' | 'inline' | undefined;
  autoFocus?: boolean | undefined;
  readOnly?: boolean | undefined;
  placeholder?: string | undefined;
  className?: string | undefined;
  ariaLabel?: string | undefined;
  formatBarHost?: HTMLElement | null | undefined;
  onExit?: (() => void) | undefined;
  onChange?: ((doc: JSONContent, plainText: string) => void) | undefined;
}

interface SlashState {
  from: number;
  to: number;
  query: string;
}

function detectSlashQuery(editor: Editor): SlashState | null {
  const { selection } = editor.state;
  if (!selection.empty) return null;
  const { $from } = selection;
  const textBefore = $from.parent.textBetween(0, $from.parentOffset, '\n', '\0');
  const match = /(?:^|\s)\/([a-z0-9]*)$/i.exec(textBefore);
  if (!match) return null;
  const query = match[1] ?? '';
  const from = $from.pos - query.length - 1;
  return { from, to: $from.pos, query };
}

function applyBlockCommand(editor: Editor, commandId: string, slash: SlashState | null): void {
  const chain = editor.chain().focus();
  if (slash) chain.deleteRange({ from: slash.from, to: slash.to });
  switch (commandId) {
    case 'paragraph':
      chain.setParagraph().run();
      break;
    case 'heading1':
      chain.toggleHeading({ level: 1 }).run();
      break;
    case 'heading2':
      chain.toggleHeading({ level: 2 }).run();
      break;
    case 'heading3':
      chain.toggleHeading({ level: 3 }).run();
      break;
    case 'bulletList':
      chain.toggleBulletList().run();
      break;
    case 'orderedList':
      chain.toggleOrderedList().run();
      break;
    case 'codeBlock':
      chain.toggleCodeBlock().run();
      break;
    case 'blockquote':
      chain.toggleBlockquote().run();
      break;
    case 'horizontalRule':
      chain.setHorizontalRule().run();
      break;
    default:
      chain.run();
      break;
  }
}

/**
 * MIT-licensed Tiptap (ProseMirror) block editor following `@linearbits/block-editor`'s
 * Notion-style slash-menu UX. Ready to replace legacy `draft-js` surfaces cleanly.
 */
export function TiptapBlockEditor({
  initialContent = '',
  externalDoc,
  variant = 'full',
  autoFocus = false,
  readOnly = false,
  placeholder = 'Type "/" for blocks…',
  className,
  ariaLabel = 'Block editor',
  formatBarHost,
  onExit,
  onChange,
}: TiptapBlockEditorProps) {
  const [initialSeed] = useState<JSONContent>(() =>
    typeof initialContent === 'string' ? draftRawToTiptapDoc(initialContent) : initialContent,
  );
  const lastExternalRef = useRef<JSONContent | undefined>(externalDoc ?? initialSeed);
  const [slash, setSlash] = useState<SlashState | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const filteredCommands = useMemo<readonly TiptapBlockCommand[]>(() => {
    if (!slash) return [];
    const q = slash.query.trim().toLowerCase();
    if (!q) return TIPTAP_BLOCK_COMMANDS;
    return TIPTAP_BLOCK_COMMANDS.filter(
      (cmd) =>
        cmd.label.toLowerCase().includes(q) ||
        cmd.description.toLowerCase().includes(q) ||
        cmd.keywords.some((kw) => kw.includes(q)),
    );
  }, [slash]);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: {
          openOnClick: false,
          autolink: false,
          HTMLAttributes: {
            rel: 'noopener noreferrer nofollow',
            target: '_blank',
          },
        },
      }),
    ],
    content: initialSeed,
    editable: !readOnly,
    autofocus: autoFocus && !readOnly ? 'end' : false,
    editorProps: {
      attributes: {
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': ariaLabel,
        'data-placeholder': placeholder,
        class:
          variant === 'inline'
            ? 'w-full px-1 py-0.5 text-sm leading-6 text-ink outline-none focus-visible:outline-none'
            : 'min-h-[160px] w-full px-3 py-2 text-sm leading-6 text-ink outline-none focus-visible:outline-none',
      },
    },
    onUpdate: ({ editor: instance }) => {
      const json = instance.getJSON();
      onChange?.(json, tiptapDocToPlainText(json));
      setSlash(detectSlashQuery(instance));
      setActiveIndex(0);
    },
    onSelectionUpdate: ({ editor: instance }) => {
      setSlash(detectSlashQuery(instance));
    },
  });

  useEffect(() => {
    if (!editor || editor.isDestroyed || !externalDoc || externalDoc === lastExternalRef.current) {
      return;
    }
    lastExternalRef.current = externalDoc;
    editor.commands.setContent(externalDoc, { emitUpdate: false });
  }, [editor, externalDoc]);

  useEffect(() => {
    if (editor && !editor.isDestroyed && editor.isEditable !== !readOnly) {
      editor.setEditable(!readOnly);
    }
  }, [editor, readOnly]);

  const handleSelectCommand = useCallback(
    (cmdId: string) => {
      if (!editor) return;
      applyBlockCommand(editor, cmdId, slash);
      setSlash(null);
      setActiveIndex(0);
    },
    [editor, slash],
  );

  const handleKeyDownCapture = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (slash && filteredCommands.length > 0) {
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          setActiveIndex((prev) => (prev + 1) % filteredCommands.length);
        } else if (event.key === 'ArrowUp') {
          event.preventDefault();
          setActiveIndex((prev) => (prev - 1 + filteredCommands.length) % filteredCommands.length);
        } else if (event.key === 'Enter') {
          event.preventDefault();
          const selected = filteredCommands[activeIndex] ?? filteredCommands[0];
          if (selected) handleSelectCommand(selected.id);
        } else if (event.key === 'Escape') {
          event.preventDefault();
          setSlash(null);
        }
        return;
      }
      if (
        onExit &&
        (event.key === 'Escape' || ((event.metaKey || event.ctrlKey) && event.key === 'Enter'))
      ) {
        event.preventDefault();
        onExit();
      }
    },
    [activeIndex, filteredCommands, handleSelectCommand, onExit, slash],
  );

  if (!editor) return null;

  const toolbarButtons = [
    {
      id: 'h1',
      label: 'Heading 1',
      active: editor.isActive('heading', { level: 1 }),
      icon: Heading1Icon,
      run: () => applyBlockCommand(editor, 'heading1', null),
    },
    {
      id: 'h2',
      label: 'Heading 2',
      active: editor.isActive('heading', { level: 2 }),
      icon: Heading2Icon,
      run: () => applyBlockCommand(editor, 'heading2', null),
    },
    {
      id: 'bold',
      label: 'Bold',
      active: editor.isActive('bold'),
      icon: BoldIcon,
      run: () => editor.chain().focus().toggleBold().run(),
    },
    {
      id: 'italic',
      label: 'Italic',
      active: editor.isActive('italic'),
      icon: ItalicIcon,
      run: () => editor.chain().focus().toggleItalic().run(),
    },
    {
      id: 'bulletList',
      label: 'Bullet list',
      active: editor.isActive('bulletList'),
      icon: ListIcon,
      run: () => applyBlockCommand(editor, 'bulletList', null),
    },
    {
      id: 'orderedList',
      label: 'Numbered list',
      active: editor.isActive('orderedList'),
      icon: ListOrderedIcon,
      run: () => applyBlockCommand(editor, 'orderedList', null),
    },
    {
      id: 'codeBlock',
      label: 'Code block',
      active: editor.isActive('codeBlock'),
      icon: CodeIcon,
      run: () => applyBlockCommand(editor, 'codeBlock', null),
    },
    {
      id: 'blockquote',
      label: 'Quote',
      active: editor.isActive('blockquote'),
      icon: QuoteIcon,
      run: () => applyBlockCommand(editor, 'blockquote', null),
    },
    {
      id: 'hr',
      label: 'Divider',
      active: false,
      icon: MinusIcon,
      run: () => applyBlockCommand(editor, 'horizontalRule', null),
    },
  ];

  const toolbar = !readOnly ? (
    <div
      role="toolbar"
      aria-label="Block formatting"
      className={cn(
        'flex flex-wrap items-center gap-0.5 px-1.5 py-1',
        variant === 'inline' && formatBarHost
          ? 'bg-transparent'
          : 'border-b border-border/60 bg-panel2',
      )}
    >
      {toolbarButtons.map((btn) => {
        const Icon = btn.icon;
        return (
          <button
            key={btn.id}
            type="button"
            tabIndex={0}
            aria-label={btn.label}
            aria-pressed={btn.active}
            onClick={btn.run}
            className={cn(
              'rounded p-1.5 text-muted-foreground transition-colors hover:bg-panel hover:text-ink',
              btn.active && 'bg-panel text-ink shadow-sm',
            )}
          >
            <Icon className="h-3.5 w-3.5" />
          </button>
        );
      })}
    </div>
  ) : null;

  return (
    <div
      data-variant={variant}
      className={cn(
        'relative flex flex-col overflow-hidden',
        variant === 'full' ? 'rounded-lg border border-border bg-panel' : 'bg-transparent',
        className,
      )}
      onKeyDownCapture={handleKeyDownCapture}
    >
      {formatBarHost ? createPortal(toolbar, formatBarHost) : variant === 'full' ? toolbar : null}

      <EditorContent editor={editor} className="min-h-0 flex-1 overflow-auto" />

      {!readOnly && slash && filteredCommands.length > 0 ? (
        <div
          role="listbox"
          aria-label="Insert block"
          className="border-t border-border/70 bg-panel2 p-1 shadow-md"
        >
          {filteredCommands.map((cmd, idx) => (
            <button
              key={cmd.id}
              type="button"
              tabIndex={0}
              role="option"
              aria-selected={idx === activeIndex}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => handleSelectCommand(cmd.id)}
              className={cn(
                'flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-[12px] transition-colors',
                idx === activeIndex
                  ? 'bg-panel font-medium text-ink shadow-sm'
                  : 'text-muted-foreground hover:bg-panel/60 hover:text-ink',
              )}
            >
              <span>{cmd.label}</span>
              <span className="text-[12px] text-muted-foreground">{cmd.description}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export interface TiptapBlockNotesHandle {
  flush: () => void;
}

export interface TiptapBlockNotesEditorProps {
  value: string;
  onChange: (json: string, baseJson?: string) => boolean | void;
  readOnly?: boolean | undefined;
  compact?: boolean | undefined;
  flushOnBlur?: boolean | undefined;
  allowedTypes?: readonly string[] | undefined;
  ariaLabel?: string | undefined;
}

/**
 * Drop-in MIT Tiptap replacement for `@linearbits/block-editor`'s
 * `BlockNotesEditor`, speaking `{ id, type, content, props }[]` JSON cleanly.
 */
export const TiptapBlockNotesEditor = forwardRef<
  TiptapBlockNotesHandle,
  TiptapBlockNotesEditorProps
>(function TiptapBlockNotesEditor(
  {
    value,
    onChange,
    readOnly = false,
    compact = false,
    flushOnBlur = false,
    ariaLabel = 'Block notes editor',
  },
  ref,
) {
  const previousBlocksRef = useRef(blocksFromJson(value));
  const lastValueRef = useRef(value);
  const [externalDoc, setExternalDoc] = useState<JSONContent>(() =>
    blocksToTiptapDoc(previousBlocksRef.current),
  );
  const pendingRef = useRef<JSONContent | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const emitDoc = useCallback(
    (doc: JSONContent) => {
      const nextBlocks = tiptapDocToBlocks(doc, previousBlocksRef.current);
      const nextJson = JSON.stringify(nextBlocks);
      const baseJson = lastValueRef.current;
      const outcome = onChange(nextJson, baseJson);
      if (outcome === false) {
        setExternalDoc(blocksToTiptapDoc(previousBlocksRef.current));
        return;
      }
      previousBlocksRef.current = nextBlocks;
      lastValueRef.current = nextJson;
    },
    [onChange],
  );

  const emitDocRef = useRef(emitDoc);
  emitDocRef.current = emitDoc;

  const flush = useCallback(() => {
    clearTimer();
    const doc = pendingRef.current;
    if (!doc) return;
    pendingRef.current = null;
    emitDocRef.current(doc);
  }, [clearTimer]);

  useEffect(() => {
    if (value === lastValueRef.current) return;
    clearTimer();
    pendingRef.current = null;
    lastValueRef.current = value;
    const nextBlocks = blocksFromJson(value);
    previousBlocksRef.current = nextBlocks;
    setExternalDoc(blocksToTiptapDoc(nextBlocks));
  }, [clearTimer, value]);

  useEffect(() => () => flush(), [flush]);

  useImperativeHandle(ref, () => ({ flush }), [flush]);

  const handleDocChange = useCallback(
    (doc: JSONContent) => {
      if (!flushOnBlur || readOnly) {
        clearTimer();
        pendingRef.current = null;
        emitDoc(doc);
        return;
      }
      pendingRef.current = doc;
      clearTimer();
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        flush();
      }, 150);
    },
    [clearTimer, emitDoc, flush, flushOnBlur, readOnly],
  );

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      onBlur={(event) => {
        if (!flushOnBlur || readOnly) return;
        const next = event.relatedTarget;
        if (next instanceof Node && event.currentTarget.contains(next)) return;
        flush();
      }}
    >
      <TiptapBlockEditor
        initialContent={externalDoc}
        externalDoc={externalDoc}
        variant={compact ? 'inline' : 'full'}
        readOnly={readOnly}
        ariaLabel={`${ariaLabel} textbox`}
        onChange={handleDocChange}
      />
    </div>
  );
});
