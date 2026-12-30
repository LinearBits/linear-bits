import { useCallback, useEffect, useMemo, useState } from 'react';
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
import {
  TIPTAP_BLOCK_COMMANDS,
  draftRawToTiptapDoc,
  tiptapDocToPlainText,
  type TiptapBlockCommand,
} from './tiptapDraftCompat';

export interface TiptapBlockEditorProps {
  /** Tiptap JSONContent, Draft.js raw JSON, or plain text seed. */
  initialContent?: JSONContent | string;
  readOnly?: boolean;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
  onChange?: (doc: JSONContent, plainText: string) => void;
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
  readOnly = false,
  placeholder = 'Type "/" for blocks…',
  className,
  ariaLabel = 'Block editor',
  onChange,
}: TiptapBlockEditorProps) {
  const resolvedInitial = useMemo<JSONContent>(
    () =>
      typeof initialContent === 'string' ? draftRawToTiptapDoc(initialContent) : initialContent,
    [initialContent],
  );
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
    content: resolvedInitial,
    editable: !readOnly,
    editorProps: {
      attributes: {
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': ariaLabel,
        'data-placeholder': placeholder,
        class:
          'min-h-[160px] w-full px-3 py-2 text-sm leading-6 text-ink outline-none focus-visible:outline-none',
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
    if (editor && editor.isEditable !== !readOnly) {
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
      if (!slash || filteredCommands.length === 0) return;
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
    },
    [activeIndex, filteredCommands, handleSelectCommand, slash],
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

  return (
    <div
      className={cn(
        'relative flex flex-col overflow-hidden rounded-lg border border-border bg-panel',
        className,
      )}
      onKeyDownCapture={handleKeyDownCapture}
    >
      {!readOnly ? (
        <div
          role="toolbar"
          aria-label="Block formatting"
          className="flex flex-wrap items-center gap-0.5 border-b border-border/60 bg-panel2 px-1.5 py-1"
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
      ) : null}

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
