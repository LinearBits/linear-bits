import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react';
import { isLessonLinkHref } from '@linearbits/shared/lessons/inlineMarkdown';
import {
  BoldIcon,
  CodeIcon,
  Heading2Icon,
  Heading3Icon,
  HighlighterIcon,
  ItalicIcon,
  Link2Icon,
  ListIcon,
  ListOrderedIcon,
  MinusIcon,
  Redo2Icon,
  Undo2Icon,
} from 'lucide-react';
import type { ProblemOption } from './lessonBlocks';
import { LessonProblemsContext, SaveBlockRegistryContext } from './lessonUploadHelpers';
import { lessonBodyStringToTiptapDoc, tiptapDocToLessonBodyString } from './tiptapLessonSchema';
import { createLessonEditorExtensions } from './tiptapLessonExtensions';
import './lessonEditor.css';

type LessonEditorProps = {
  /** Stored `lesson_body` JSON string (`{ blocks: [...] }` or empty). */
  value: string;
  onChange: (jsonString: string) => void;
  problems: ProblemOption[];
  /** Called as uploads in flight / failed uploads make the body unsafe to save. */
  onSaveBlockedChange?: (blocked: boolean) => void;
};

const INSERTABLE_BLOCKS = [
  { type: 'lessonCallout', label: 'Callout', attrs: { tone: 'note', title: '', textHtml: '' } },
  {
    type: 'lessonCode',
    label: 'Code',
    attrs: { lang: '', code: '', caption: '', id: '', run: null },
  },
  { type: 'lessonSteps', label: 'Steps', attrs: { steps: [{ title: '', caption: '' }] } },
  { type: 'lessonKeyPoints', label: 'Key points', attrs: { points: [''] } },
  { type: 'lessonProblemRef', label: 'Problem link', attrs: { itemId: '', note: '' } },
  { type: 'lessonImage', label: 'Image', attrs: { url: '', caption: '', alt: '' } },
  {
    type: 'lessonMedia',
    label: 'Video / audio',
    attrs: { mediaType: 'video', src: '', caption: '' },
  },
  {
    type: 'lessonTable',
    label: 'Table',
    attrs: {
      withHeadings: true,
      rows: [
        ['Column 1', 'Column 2'],
        ['', ''],
      ],
    },
  },
  {
    type: 'lessonEmbed',
    label: 'Embed',
    attrs: { provider: 'youtube', source: '', embedUrl: '', caption: '' },
  },
  { type: 'lessonRaw', label: 'HTML', attrs: { html: '' } },
] as const;

function LessonToolbar({ editor }: { editor: Editor | null }) {
  if (!editor) return null;
  return <LessonToolbarContent editor={editor} />;
}

function LessonToolbarContent({ editor }: { editor: Editor }) {
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
      h2: e.isActive('heading', { level: 2 }),
      h3: e.isActive('heading', { level: 3 }),
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      code: e.isActive('code'),
      highlight: e.isActive('highlight'),
      link: e.isActive('link'),
      bulletList: e.isActive('bulletList'),
      orderedList: e.isActive('orderedList'),
    }),
  });

  const insertCustomBlock = (type: string, attrs: Record<string, unknown>) => {
    const { selection, doc } = editor.state;
    const nodeAfterPos = doc.nodeAt(selection.to);
    const nodes =
      !nodeAfterPos || nodeAfterPos.type.name !== 'paragraph'
        ? [{ type, attrs }, { type: 'paragraph' }]
        : [{ type, attrs }];
    if ('node' in selection) {
      editor.chain().focus().insertContentAt(selection.to, nodes).run();
      return;
    }
    const $from = selection.$from;
    const inEmptyParagraph =
      $from.parent.type.name === 'paragraph' && $from.parent.content.size === 0;
    if (inEmptyParagraph) {
      editor
        .chain()
        .focus()
        .insertContentAt({ from: $from.before(), to: $from.after() }, nodes)
        .run();
      return;
    }
    editor.chain().focus().insertContent(nodes).run();
  };

  const applyLink = () => {
    const trimmed = linkUrl.trim();
    if (!trimmed) {
      editor.chain().focus().unsetLink().run();
      setLinkOpen(false);
      return;
    }
    if (!isLessonLinkHref(trimmed)) return;
    editor.chain().focus().extendMarkRange('link').setLink({ href: trimmed }).run();
    setLinkOpen(false);
  };

  return (
    <div className="le-toolbar" role="toolbar" aria-label="Lesson editor formatting">
      <div className="le-toolbar__group">
        <button
          type="button"
          className="le-toolbtn"
          aria-label="Undo"
          title="Undo"
          tabIndex={!state.canUndo ? -1 : 0}
          disabled={!state.canUndo}
          onClick={() => editor.chain().focus().undo().run()}
        >
          <Undo2Icon size={14} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="le-toolbtn"
          aria-label="Redo"
          title="Redo"
          tabIndex={!state.canRedo ? -1 : 0}
          disabled={!state.canRedo}
          onClick={() => editor.chain().focus().redo().run()}
        >
          <Redo2Icon size={14} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="le-toolbtn"
          aria-label="Heading 2"
          title="Heading 2"
          tabIndex={0}
          aria-pressed={state.h2}
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        >
          <Heading2Icon size={14} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="le-toolbtn"
          aria-label="Heading 3"
          title="Heading 3"
          tabIndex={0}
          aria-pressed={state.h3}
          onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
        >
          <Heading3Icon size={14} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="le-toolbtn"
          aria-label="Bold"
          title="Bold"
          tabIndex={0}
          aria-pressed={state.bold}
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <BoldIcon size={14} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="le-toolbtn"
          aria-label="Italic"
          title="Italic"
          tabIndex={0}
          aria-pressed={state.italic}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <ItalicIcon size={14} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="le-toolbtn"
          aria-label="Inline code"
          title="Inline code"
          tabIndex={0}
          aria-pressed={state.code}
          onClick={() => editor.chain().focus().toggleCode().run()}
        >
          <CodeIcon size={14} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="le-toolbtn"
          aria-label="Highlight"
          title="Highlight"
          tabIndex={0}
          aria-pressed={state.highlight}
          onClick={() => editor.chain().focus().toggleMark('highlight').run()}
        >
          <HighlighterIcon size={14} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="le-toolbtn"
          aria-label="Link"
          title="Link"
          tabIndex={0}
          aria-pressed={state.link}
          onClick={() => {
            const currentHref = editor.getAttributes('link').href;
            setLinkUrl(typeof currentHref === 'string' ? currentHref : '');
            setLinkOpen((prev) => !prev);
          }}
        >
          <Link2Icon size={14} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="le-toolbtn"
          aria-label="Bulleted list"
          title="Bulleted list"
          tabIndex={0}
          aria-pressed={state.bulletList}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          <ListIcon size={14} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="le-toolbtn"
          aria-label="Numbered list"
          title="Numbered list"
          tabIndex={0}
          aria-pressed={state.orderedList}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        >
          <ListOrderedIcon size={14} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="le-toolbtn"
          aria-label="Divider"
          title="Divider"
          tabIndex={0}
          onClick={() => editor.chain().focus().setHorizontalRule().run()}
        >
          <MinusIcon size={14} aria-hidden="true" />
        </button>
      </div>

      {linkOpen ? (
        <div className="le-linkbar">
          <input
            className="le-input le-input--sm"
            aria-label="Link URL"
            value={linkUrl}
            placeholder="https://… or mailto:…"
            onChange={(event) => setLinkUrl(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                applyLink();
              }
            }}
          />
          <button type="button" className="le-addbtn" tabIndex={0} onClick={applyLink}>
            Apply link
          </button>
          {linkUrl && !isLessonLinkHref(linkUrl.trim()) ? (
            <span className="le-note le-note--bad">Use an http, https, or mailto link.</span>
          ) : null}
        </div>
      ) : null}

      <div className="le-toolbar__inserts" aria-label="Insert lesson block">
        {INSERTABLE_BLOCKS.map((entry) => (
          <button
            key={entry.type}
            type="button"
            className="le-insertbtn"
            tabIndex={0}
            onClick={() => insertCustomBlock(entry.type, { ...entry.attrs })}
          >
            {`+ ${entry.label}`}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Rich visual lesson editor powered by Tiptap (`MIT`).
 * Hydrates from `{ blocks: [...] }` JSON strings and emits normalized lesson JSON on change.
 */
export function LessonEditor({
  value,
  onChange,
  problems,
  onSaveBlockedChange,
}: LessonEditorProps) {
  const extensions = useMemo(() => createLessonEditorExtensions(), []);
  const [initialDoc] = useState(() => lessonBodyStringToTiptapDoc(value));
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onSaveBlockedRef = useRef(onSaveBlockedChange);
  onSaveBlockedRef.current = onSaveBlockedChange;

  const lastEmittedRef = useRef(value);
  const blockedBlocksRef = useRef<Set<string>>(new Set());
  const wasBlockedRef = useRef(false);

  const setBlocked = useCallback((blockId: string, blocked: boolean) => {
    if (blocked) blockedBlocksRef.current.add(blockId);
    else blockedBlocksRef.current.delete(blockId);
    const nextBlocked = blockedBlocksRef.current.size > 0;
    if (wasBlockedRef.current !== nextBlocked) {
      wasBlockedRef.current = nextBlocked;
      onSaveBlockedRef.current?.(nextBlocked);
    }
  }, []);

  useEffect(
    () => () => {
      blockedBlocksRef.current.clear();
      if (wasBlockedRef.current) {
        wasBlockedRef.current = false;
        onSaveBlockedRef.current?.(false);
      }
    },
    [],
  );

  const editor = useEditor({
    extensions,
    content: initialDoc,
    onUpdate: ({ editor: instance }) => {
      const nextJson = tiptapDocToLessonBodyString(instance.getJSON());
      lastEmittedRef.current = nextJson;
      onChangeRef.current(nextJson);
    },
  });

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    if (value === lastEmittedRef.current) return;
    lastEmittedRef.current = value;
    editor.commands.setContent(lessonBodyStringToTiptapDoc(value), { emitUpdate: false });
  }, [editor, value]);

  const registryValue = useMemo(() => ({ setBlocked }), [setBlocked]);

  return (
    <SaveBlockRegistryContext.Provider value={registryValue}>
      <LessonProblemsContext.Provider value={problems}>
        <div className="lesson-editor">
          <LessonToolbar editor={editor} />
          <EditorContent editor={editor} className="lesson-editor__holder le-prosemirror-host" />
        </div>
      </LessonProblemsContext.Provider>
    </SaveBlockRegistryContext.Provider>
  );
}
