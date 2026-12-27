import { chordHint } from '@/lib/utils/keyboard';
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  BookOpenIcon,
  ChevronDownIcon,
  Code2Icon,
  FileTextIcon,
  LayoutTemplateIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  SparklesIcon,
} from 'lucide-react';
import { createScratch } from '@/store/persistence/multiScratchStore';
import {
  BLANK_CODE_STARTERS,
  BLANK_MARKDOWN_TEMPLATE,
  BLANK_WHITEBOARD_TEMPLATE,
  SCRATCH_TEMPLATES,
  type ScratchLang,
  type ScratchType,
} from '@/store/persistence/scratchTemplates';
import {
  CANONICAL_INTERVIEW_STUBS,
  toScratchOptionsFromStub,
  type CanonicalInterviewStub,
} from '@/store/persistence/canonicalInterviewStubs';
import { cn } from '@/lib/utils/cn';
import {
  PRO_LOCK_HOST,
  PRO_LOCK_SR_SUFFIX,
  ProLockBadge,
  ProLockGlyph,
} from '@linearbits/design/components/ProLockBadge';
import { useCreateScratchPad } from '../templates/useCreateScratchPad';

const ScratchTemplateGallery = lazy(() =>
  import('../templates/ScratchTemplateGallery').then((module) => ({
    default: module.ScratchTemplateGallery,
  })),
);

function difficultyColor(diff: string) {
  switch (diff) {
    case 'Easy':
      return 'text-good border-good/30 bg-good/10';
    case 'Medium':
      return 'text-warn border-warn/30 bg-warn/10';
    case 'Hard':
      return 'text-bad border-bad/30 bg-bad/10';
    default:
      return 'text-ink3 border-edge bg-bg/50';
  }
}

/** Blank code pads, the default language first. */
const BLANK_CODE_CHOICES: readonly {
  lang: ScratchLang;
  title: string;
  hint: string;
  tone: string;
  /** Seeded from this reference template instead of the bare hello-world. */
  templateId?: string;
}[] = [
  {
    lang: 'java',
    title: 'Java Sandbox',
    hint: 'Run a Java program with console output',
    tone: 'text-accent',
  },
  {
    lang: 'python',
    title: 'Python Playground',
    hint: 'Clean Python 3 algorithm scratchpad',
    tone: 'text-warn',
    templateId: 'python-playground',
  },
  {
    lang: 'go',
    title: 'Go Playground',
    hint: 'Run a Go program with console output',
    tone: 'text-good',
  },
  {
    lang: 'typescript',
    title: 'TypeScript Sandbox',
    hint: 'Run code with console output',
    tone: 'text-ink3',
  },
];

const MENU_WIDTH = 320;
const MENU_MAX_HEIGHT = 480;

type TemplateTab = 'blank' | 'templates' | 'canonical';

/**
 * "New" — a blank code, whiteboard, or note scratch, a reference template, or
 * one of the canonical interview stubs. A small non-modal dialog (it holds
 * toggles and a search field, so it is not a menu) floating from its button,
 * fixed and measured so the navigator's scroll never clips it.
 */
export function ScratchNewMenu({
  pane = 0,
  onCreated,
  onImport,
  onToast,
  compact = false,
}: {
  /** The pane a new scratch opens in. */
  pane?: number;
  /** The new scratch is open in `pane`. */
  onCreated?: (id: string) => void;
  onImport: () => void;
  onToast: (message: string) => void;
  /** An icon-only trigger. */
  compact?: boolean;
}) {
  const { noteLocked, createPad } = useCreateScratchPad(pane);
  const [open, setOpen] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [templateTab, setTemplateTab] = useState<TemplateTab>('blank');
  const [canonicalSearch, setCanonicalSearch] = useState('');
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const viewportWidth = typeof window === 'undefined' ? 1024 : window.innerWidth;
    const viewportHeight = typeof window === 'undefined' ? 768 : window.innerHeight;
    // Rendered (still invisible) by now: place it by its real height.
    const height = Math.min(
      menuRef.current?.getBoundingClientRect().height || MENU_MAX_HEIGHT,
      MENU_MAX_HEIGHT,
    );
    setPosition({
      left: Math.max(8, Math.min(rect.left, viewportWidth - MENU_WIDTH - 8)),
      top: Math.max(8, Math.min(rect.bottom + 6, viewportHeight - height - 8)),
    });
  }, [open]);

  // Once placed: the dialog is invisible until then, and an invisible button takes no focus.
  useEffect(() => {
    if (open && position) menuRef.current?.querySelector<HTMLElement>('button')?.focus();
  }, [open, position]);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onMouseDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // The drawer closes on Escape too; the open dialog takes this one.
      event.stopPropagation();
      close();
      triggerRef.current?.focus();
    };
    const onScroll = (event: Event) => {
      if (!menuRef.current?.contains(event.target as Node)) close();
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  const placement = { pane };
  const finish = (id: string) => {
    setOpen(false);
    onCreated?.(id);
  };
  const createFrom = (seed: Parameters<typeof createPad>[0]) => {
    const id = createPad(seed);
    if (id !== null) finish(id);
    // The sign-in it asked for takes the menu's place.
    else if (noteLocked) setOpen(false);
  };

  const createBlankCode = (choice: (typeof BLANK_CODE_CHOICES)[number]) => {
    const template = choice.templateId
      ? SCRATCH_TEMPLATES.find((t) => t.id === choice.templateId)
      : undefined;
    const created = createScratch(
      {
        title: choice.title,
        type: 'code',
        codeLang: choice.lang,
        content: template?.content ?? BLANK_CODE_STARTERS[choice.lang],
      },
      placement,
    );
    finish(created.id);
  };

  const createBlank = (type: Exclude<ScratchType, 'code'>) => {
    const template = type === 'whiteboard' ? BLANK_WHITEBOARD_TEMPLATE : BLANK_MARKDOWN_TEMPLATE;
    createFrom({
      ...template,
      tags: [],
      title: type === 'whiteboard' ? 'New Whiteboard' : 'New Note',
    });
  };

  const createFromCanonical = (stub: CanonicalInterviewStub, lang: ScratchLang) => {
    const created = createScratch(toScratchOptionsFromStub(stub, lang), placement);
    finish(created.id);
    onToast(`Created “${stub.title}” practice scratch`);
  };

  const needle = canonicalSearch.toLowerCase().trim();
  const canonicalStubs = needle
    ? CANONICAL_INTERVIEW_STUBS.filter(
        (stub) =>
          stub.title.toLowerCase().includes(needle) ||
          stub.pattern.toLowerCase().includes(needle) ||
          stub.difficulty.toLowerCase().includes(needle) ||
          stub.summary.toLowerCase().includes(needle),
      )
    : CANONICAL_INTERVIEW_STUBS;

  const tabClass = (active: boolean) =>
    `flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
      active ? 'bg-accent/20 text-accent' : 'text-ink3 hover:bg-edge/40 hover:text-ink'
    }`;
  const itemClass =
    'flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-ink hover:bg-accent/15 focus-visible:bg-accent/15 focus-visible:outline-none';

  return (
    <>
      <button
        tabIndex={0}
        ref={triggerRef}
        type="button"
        className={`scratch-ws__new ${compact ? 'scratch-ws__new--compact' : ''}`}
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="New scratch"
        title="New scratch from a blank pad or a template"
      >
        <PlusIcon aria-hidden="true" />
        {compact ? null : (
          <>
            <span>New</span>
            <ChevronDownIcon aria-hidden="true" className="scratch-ws__new-caret" />
          </>
        )}
      </button>

      {open ? (
        <div
          ref={menuRef}
          role="dialog"
          aria-label="New scratch"
          onBlur={(event) => {
            // Tabbing out of the dialog closes it; a click outside is handled above.
            const next = event.relatedTarget as Node | null;
            if (next && !menuRef.current?.contains(next) && !triggerRef.current?.contains(next)) {
              setOpen(false);
            }
          }}
          className="fixed z-[100] scroll-pb-14 overflow-y-auto rounded-xl border border-edge bg-panel p-2 shadow-2xl no-scrollbar"
          style={{
            width: MENU_WIDTH,
            left: position?.left ?? 0,
            top: position?.top ?? 0,
            // A longer tab scrolls instead of running off the screen with its last row.
            maxHeight: `min(${MENU_MAX_HEIGHT}px, calc(100dvh - ${(position?.top ?? 8) + 8}px))`,
            visibility: position ? 'visible' : 'hidden',
          }}
        >
          <button
            tabIndex={0}
            type="button"
            onClick={() => {
              setOpen(false);
              // The dialog gives focus back to whatever held it when it opened;
              // this item unmounts with the menu, so hand it to the trigger first.
              triggerRef.current?.focus();
              onImport();
            }}
            className="mb-2 flex w-full items-center justify-between rounded-lg border border-accent/30 bg-accent/10 p-2 text-left text-xs font-semibold text-accent transition-colors hover:bg-accent/20"
          >
            <span className="flex items-center gap-2">
              <SparklesIcon aria-hidden="true" className="h-3.5 w-3.5" />
              <span>
                <span className="block">Import Code to Scratch</span>
                <span className="block text-3xs font-normal text-ink3">
                  Detect problem, extract cases &amp; make runnable
                </span>
              </span>
            </span>
            <span className="rounded bg-accent/20 px-1.5 py-0.5 font-mono text-3xs text-accent">
              {chordHint('⌘I')}
            </span>
          </button>

          <div className="mb-2 flex items-center gap-1 border-b border-edge/50 pb-1.5">
            <button
              tabIndex={0}
              type="button"
              className={tabClass(templateTab === 'blank')}
              aria-pressed={templateTab === 'blank'}
              onClick={() => setTemplateTab('blank')}
            >
              Blank
            </button>
            <button
              tabIndex={0}
              type="button"
              className={tabClass(templateTab === 'templates')}
              aria-pressed={templateTab === 'templates'}
              onClick={() => setTemplateTab('templates')}
            >
              Reference
            </button>
            <button
              tabIndex={0}
              type="button"
              className={tabClass(templateTab === 'canonical')}
              aria-pressed={templateTab === 'canonical'}
              onClick={() => setTemplateTab('canonical')}
            >
              <BookOpenIcon aria-hidden="true" className="h-3 w-3" />
              <span>25 Interview Stubs</span>
            </button>
          </div>

          {templateTab === 'blank' ? (
            <div className="space-y-1">
              {BLANK_CODE_CHOICES.map((choice) => (
                <button
                  tabIndex={0}
                  key={choice.lang}
                  type="button"
                  className={itemClass}
                  onClick={() => createBlankCode(choice)}
                >
                  <Code2Icon className={`h-3.5 w-3.5 ${choice.tone}`} aria-hidden="true" />
                  <span>
                    <span className="block font-medium">{choice.title}</span>
                    <span className="block text-3xs text-ink3">{choice.hint}</span>
                  </span>
                </button>
              ))}
              <button
                tabIndex={0}
                type="button"
                className={itemClass}
                onClick={() => createBlank('whiteboard')}
              >
                <PencilIcon className="h-3.5 w-3.5 text-warn" aria-hidden="true" />
                <span>
                  <span className="block font-medium">Whiteboard</span>
                  <span className="block text-3xs text-ink3">
                    Diagram system design &amp; data structures
                  </span>
                </span>
              </button>
              <button
                tabIndex={0}
                type="button"
                className={itemClass}
                onClick={() => createBlank('markdown')}
              >
                <ProLockGlyph locked={noteLocked}>
                  <FileTextIcon className="h-3.5 w-3.5 text-good" aria-hidden="true" />
                </ProLockGlyph>
                <span>
                  <span className="block font-medium">
                    Note
                    {noteLocked ? <span className="sr-only">{PRO_LOCK_SR_SUFFIX}</span> : null}
                  </span>
                  <span className="block text-3xs text-ink3">
                    Rich notes, checklists, and edge cases
                  </span>
                </span>
              </button>
            </div>
          ) : null}

          {templateTab === 'templates' ? (
            <div className="space-y-1">
              {SCRATCH_TEMPLATES.map((tmpl) => {
                // Template rows carry no icon: the lock trails the title instead.
                const locked = tmpl.type === 'markdown' && noteLocked;
                return (
                  <button
                    tabIndex={0}
                    key={tmpl.id}
                    type="button"
                    className="flex w-full flex-col items-start rounded-lg px-2.5 py-1.5 text-left hover:bg-accent/15 focus-visible:bg-accent/15 focus-visible:outline-none"
                    onClick={() => createFrom(tmpl)}
                  >
                    <span
                      className={cn(
                        'text-xs font-medium text-ink',
                        locked && `${PRO_LOCK_HOST} pr-3`,
                      )}
                    >
                      {tmpl.title}
                      {locked ? (
                        <>
                          <span className="sr-only">{PRO_LOCK_SR_SUFFIX}</span>
                          <ProLockBadge />
                        </>
                      ) : null}
                    </span>
                    <span className="line-clamp-1 text-2xs text-ink3">{tmpl.description}</span>
                  </button>
                );
              })}
            </div>
          ) : null}

          {templateTab === 'canonical' ? (
            <div className="space-y-2">
              <div className="relative">
                <SearchIcon
                  aria-hidden="true"
                  className="absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-ink3"
                />
                <input
                  type="text"
                  aria-label="Search interview stubs"
                  placeholder="Search 25 patterns & problems…"
                  value={canonicalSearch}
                  onChange={(e) => setCanonicalSearch(e.target.value)}
                  className="h-7 w-full rounded-md border border-edge bg-bg/80 pl-6 pr-2 text-xs text-ink outline-none focus:border-accent"
                />
              </div>
              <div className="max-h-60 space-y-1 overflow-y-auto pr-1">
                {canonicalStubs.map((stub) => (
                  <div
                    key={stub.id}
                    className="group flex flex-col rounded-lg border border-edge/40 bg-bg/40 p-2 transition-colors hover:border-accent/40 hover:bg-accent/10"
                  >
                    <div className="mb-1 flex items-center justify-between gap-1">
                      <span className="truncate text-xs font-semibold text-ink">{stub.title}</span>
                      <span
                        className={`rounded border px-1.5 text-3xs font-semibold uppercase ${difficultyColor(stub.difficulty)}`}
                      >
                        {stub.difficulty}
                      </span>
                    </div>
                    <p className="mb-1.5 line-clamp-1 text-2xs text-ink3">{stub.summary}</p>
                    <div className="flex items-center justify-between text-3xs text-ink3">
                      <span className="rounded border border-edge/60 bg-panel px-1.5 py-0.5">
                        {stub.pattern}
                      </span>
                      <span className="flex items-center gap-1">
                        <button
                          tabIndex={0}
                          type="button"
                          aria-label={`+ TS ${stub.title}`}
                          className="rounded bg-accent/20 px-1.5 py-0.5 font-medium text-accent transition-colors hover:bg-accent hover:text-accent-contrast"
                          onClick={() => createFromCanonical(stub, 'typescript')}
                        >
                          + TS
                        </button>
                        <button
                          tabIndex={0}
                          type="button"
                          aria-label={`+ Py ${stub.title}`}
                          className="rounded border border-edge bg-panel px-1.5 py-0.5 font-medium text-ink2 transition-colors hover:bg-edge"
                          onClick={() => createFromCanonical(stub, 'python')}
                        >
                          + Py
                        </button>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          {/* Over the menu's own padding, so no row shows below it while the list scrolls. */}
          <div className="sticky -bottom-2 -mx-2 -mb-2 mt-1 border-t border-edge/50 bg-panel p-2">
            <button
              tabIndex={0}
              type="button"
              aria-haspopup="dialog"
              className={cn(itemClass, 'font-medium text-accent')}
              onClick={() => {
                setOpen(false);
                // The gallery gives focus back to the button that stays on screen.
                triggerRef.current?.focus();
                setGalleryOpen(true);
              }}
            >
              <LayoutTemplateIcon className="h-3.5 w-3.5" aria-hidden="true" />
              Browse all templates and your own
            </button>
          </div>
        </div>
      ) : null}
      {galleryOpen ? (
        <Suspense
          fallback={
            <span role="status" className="sr-only">
              Loading templates
            </span>
          }
        >
          <ScratchTemplateGallery
            pane={pane}
            onCreated={finish}
            onClose={() => setGalleryOpen(false)}
          />
        </Suspense>
      ) : null}
    </>
  );
}
