import { type KeyboardEvent, type MouseEvent, type Ref, type RefObject, useRef } from 'react';
import {
  ArrowLeftIcon,
  BookMarkedIcon,
  BookOpenIcon,
  CheckIcon,
  Code2Icon,
  CpuIcon,
  EyeIcon,
  FileTextIcon,
  LayersIcon,
  PanelRightOpenIcon,
  PlusIcon,
  SaveIcon,
  Trash2Icon,
  type LucideIcon,
} from 'lucide-react';
import { BlockEditor, type Block } from '@/hooks/blockEditor';
import { CodeLanguageDetectorProvider } from '@/hooks/useCodeLanguageDetector';
import type { ArticleCalloutTone } from './articleDrafts';
import type { SaveConflict } from './composerModel';
import { countOf } from './format';
import { ARTICLE_BLOCK } from './articleDocFormat';
import { ARTICLE_EDITOR_SCOPE } from './articleBlockPlugins';
import {
  BUTTON,
  BUTTON_TALL,
  CHIP,
  DANGER_BUTTON,
  GOOD_CHIP,
  PANEL,
  PANEL_HINT,
  PANEL_TITLE,
  PRIMARY_BUTTON,
  ROOM_CHIP,
  SIMULATOR_CHIP,
} from './composerStyles';
import { SIMULATOR_STACK } from './simulatorStack';

export type ComposerTab = 'write' | 'preview' | 'export';

const COMPOSER_TABS: readonly { id: ComposerTab; label: string; icon: LucideIcon }[] = [
  { id: 'write', label: 'Block Editor', icon: FileTextIcon },
  { id: 'preview', label: 'Reader Preview', icon: EyeIcon },
  { id: 'export', label: 'Markdown & JSON', icon: Code2Icon },
];

const TAB_KEYS: Readonly<Record<string, (at: number, count: number) => number>> = {
  ArrowRight: (at, count) => (at + 1) % count,
  ArrowLeft: (at, count) => (at - 1 + count) % count,
  Home: () => 0,
  End: (_at, count) => count - 1,
};

const composerTabId = (tab: ComposerTab) => `article-composer-tab-${tab}`;
const composerPanelId = (tab: ComposerTab) => `article-composer-panel-${tab}`;

/** The attributes that make an element the panel of a composer mode tab. */
export function composerPanelProps(tab: ComposerTab) {
  return {
    role: 'tabpanel',
    id: composerPanelId(tab),
    'aria-labelledby': composerTabId(tab),
  } as const;
}

export type CalloutPreset = Readonly<{
  tone: ArticleCalloutTone;
  label: string;
  defaultTitle: string;
}>;

const CALLOUT_PRESETS: readonly CalloutPreset[] = [
  { tone: 'key', label: 'Key', defaultTitle: 'The short answer' },
  { tone: 'summary', label: 'Summary', defaultTitle: 'What to remember' },
  { tone: 'try', label: 'Try', defaultTitle: 'Try this today' },
  { tone: 'myth', label: 'Myth', defaultTitle: 'Common trap' },
  { tone: 'evidence', label: 'Evidence', defaultTitle: 'From the research' },
  { tone: 'note', label: 'Note', defaultTitle: 'Working note' },
];

// The reader and the article compiler render only these block types; the
// editor offers no other, so nothing written here is dropped on publish.
const ARTICLE_EDITOR_TYPES: readonly string[] = Object.values(ARTICLE_BLOCK);

/** The composer's top row: back, title, mode tabs, then save, open and delete. */
export function ComposerToolbar({
  draftState,
  sceneCount,
  readingMinutes,
  heading,
  tab,
  onTabChange,
  onClose,
  onSave,
  saving,
  saveDisabled,
  readerHref,
  readerBusy,
  onOpenReader,
  onDelete,
  deleting,
}: {
  heading: string;
  draftState: string;
  sceneCount: number;
  readingMinutes: number;
  tab: ComposerTab;
  onTabChange: (tab: ComposerTab) => void;
  onClose: () => void;
  onSave: () => void;
  saving: boolean;
  saveDisabled: boolean;
  readerHref: string | null;
  readerBusy: boolean;
  onOpenReader: (event: MouseEvent<HTMLAnchorElement>) => void;
  onDelete: (() => void) | null;
  deleting: boolean;
}) {
  const tabsRef = useRef<HTMLDivElement>(null);
  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const move = TAB_KEYS[event.key];
    if (!move) return;
    event.preventDefault();
    const at = COMPOSER_TABS.findIndex((item) => item.id === tab);
    const next = COMPOSER_TABS[move(at, COMPOSER_TABS.length)];
    if (!next) return;
    onTabChange(next.id);
    tabsRef.current?.querySelector<HTMLButtonElement>(`#${composerTabId(next.id)}`)?.focus();
  };
  return (
    <header className="flex min-w-0 flex-col gap-3 rounded-lg border border-edge bg-panel p-3 shadow-sm sm:p-4">
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        <button tabIndex={0} type="button" onClick={onClose} className={BUTTON}>
          <ArrowLeftIcon size={15} aria-hidden="true" className="rtl:-scale-x-100" />
          Back to Articles Studio
        </button>
        <div className="min-w-0 flex-1 basis-64">
          <h1 className="line-clamp-2 break-words text-lg font-semibold text-ink" title={heading}>
            {heading}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs tabular-nums text-ink2">
            <span
              aria-live="polite"
              aria-atomic="true"
              className="inline-flex min-h-6 items-center gap-1.5 rounded-md border border-edge bg-panel2 px-2 font-medium text-ink"
            >
              <span
                aria-hidden
                className={`size-1.5 rounded-full ${draftState === 'No pending edits' ? 'bg-good' : saving ? 'bg-accent' : 'bg-warn'}`}
              />
              {draftState}
            </span>
            <span>{countOf(sceneCount, 'room')}</span>
            <span>· {readingMinutes} min read</span>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-edge pt-3">
        <div
          ref={tabsRef}
          className="me-auto inline-flex max-w-full flex-wrap rounded-lg border border-edge bg-panel2 p-1"
          role="tablist"
          aria-label="Composer mode"
        >
          {COMPOSER_TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              id={composerTabId(id)}
              type="button"
              role="tab"
              aria-selected={tab === id}
              aria-controls={tab === id ? composerPanelId(id) : undefined}
              tabIndex={tab === id ? 0 : -1}
              onClick={() => onTabChange(id)}
              onKeyDown={onTabKeyDown}
              className={`inline-flex min-h-8 flex-auto items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors pointer-coarse:min-h-11 motion-reduce:transition-none ${
                tab === id ? 'bg-accent text-accent-ink' : 'text-ink3 hover:text-ink'
              }`}
            >
              <Icon size={14} aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        <button
          tabIndex={saveDisabled ? -1 : 0}
          type="button"
          onClick={onSave}
          disabled={saveDisabled}
          aria-busy={saving}
          className={PRIMARY_BUTTON}
        >
          <SaveIcon size={15} aria-hidden="true" />
          {saving ? 'Saving Article…' : 'Save Article'}
        </button>

        {readerHref !== null ? (
          <a
            href={readerHref}
            aria-disabled={readerBusy}
            onClick={onOpenReader}
            className={BUTTON_TALL}
          >
            <BookOpenIcon size={15} aria-hidden="true" />
            Open in Reader
          </a>
        ) : null}

        {onDelete ? (
          <button
            tabIndex={deleting ? -1 : 0}
            type="button"
            onClick={onDelete}
            disabled={deleting}
            aria-busy={deleting}
            className={DANGER_BUTTON}
          >
            <Trash2Icon size={14} aria-hidden="true" />
            Delete Draft
          </button>
        ) : null}
      </div>
    </header>
  );
}

/** What the last save, import or delete did, with the choice a refused save needs. */
export function ComposerSaveBanner({
  message,
  error,
  conflict,
  pending,
  onKeepMine,
  onUseServer,
  onDismiss,
}: {
  message: string;
  error: boolean;
  conflict: SaveConflict | null;
  pending: boolean;
  onKeepMine: () => void;
  onUseServer: () => void;
  onDismiss: () => void;
}) {
  const revision = conflict?.serverUpdatedAt ? new Date(conflict.serverUpdatedAt) : null;
  const choice =
    'inline-flex min-h-9 items-center justify-center rounded-md border border-edge bg-panel px-3 py-1 text-xs font-semibold text-ink hover:bg-panel2 disabled:opacity-60 pointer-coarse:min-h-11';
  return (
    <div
      role={error ? 'alert' : 'status'}
      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-sm ${
        error ? 'border-bad/50 bg-badbg text-bad' : 'border-good/50 bg-goodbg text-good'
      }`}
    >
      <span className="inline-flex min-w-0 items-center gap-2 break-words">
        {!error ? <CheckIcon size={16} aria-hidden="true" className="shrink-0" /> : null}
        {message}
      </span>
      {conflict ? (
        <div className="flex w-full min-w-0 flex-col gap-2">
          <p className="min-w-0 break-all text-xs font-medium text-ink">
            <bdi dir="ltr">/{conflict.slug}</bdi>
            {revision && !Number.isNaN(revision.getTime()) ? (
              <>
                {' '}
                · Server copy updated{' '}
                <time dateTime={revision.toISOString()}>{revision.toLocaleString()}</time>
              </>
            ) : null}
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="flex flex-col items-start justify-between gap-2 rounded-md border border-edge bg-panel p-3 text-ink2">
              <p className="text-xs">
                Replace the server version with the copy saved on this device.
              </p>
              <button
                tabIndex={pending ? -1 : 0}
                type="button"
                onClick={onKeepMine}
                disabled={pending}
                className={choice}
              >
                Keep my copy
              </button>
            </div>
            <div className="flex flex-col items-start justify-between gap-2 rounded-md border border-edge bg-panel p-3 text-ink2">
              <p className="text-xs">
                Discard the changes saved on this device and use the server version if available.
              </p>
              <button
                tabIndex={pending ? -1 : 0}
                type="button"
                onClick={onUseServer}
                disabled={pending}
                className={choice}
              >
                Use server copy
              </button>
            </div>
          </div>
        </div>
      ) : (
        <button
          tabIndex={0}
          type="button"
          onClick={onDismiss}
          className="min-h-8 text-xs underline hover:text-ink"
        >
          Dismiss
        </button>
      )}
    </div>
  );
}

/** "2. Article": insert controls above the one block document that is the article body. */
export function ComposerEditorPanel({
  editorRef,
  blocks,
  onBlocksChange,
  routeHidden,
  roomCount,
  showRouteRef,
  onShowRoute,
  onOpenStack,
  onAddSection,
  onInsertCallout,
  canAddSources,
  onAddSources,
}: {
  editorRef: RefObject<HTMLDivElement | null>;
  blocks: Block[];
  onBlocksChange: (blocks: Block[]) => void;
  routeHidden: boolean;
  roomCount: number;
  showRouteRef: Ref<HTMLButtonElement>;
  onShowRoute: () => void;
  onOpenStack: () => void;
  onAddSection: () => void;
  onInsertCallout: (preset: CalloutPreset) => void;
  canAddSources: boolean;
  onAddSources: () => void;
}) {
  return (
    <section aria-label="Article block editor" className={`${PANEL} flex flex-col gap-4`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className={PANEL_TITLE}>2. Article (Block Editor)</h2>
          <p className={PANEL_HINT}>
            Type <code className="text-good">/</code> for any block the reader shows. The{' '}
            <span className="text-warn">Article</span> group adds memory rooms, house callouts and
            sources. Put one room under each <code>##</code> section.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {routeHidden ? (
            <button
              tabIndex={0}
              type="button"
              ref={showRouteRef}
              onClick={onShowRoute}
              className={ROOM_CHIP}
            >
              <PanelRightOpenIcon size={14} aria-hidden="true" />
              Show route ({roomCount})
            </button>
          ) : null}
          <button tabIndex={0} type="button" onClick={onOpenStack} className={SIMULATOR_CHIP}>
            <LayersIcon size={14} aria-hidden="true" />+ Add simulator ({SIMULATOR_STACK.length})
          </button>
          <button tabIndex={0} type="button" onClick={onAddSection} className={GOOD_CHIP}>
            <PlusIcon size={14} aria-hidden="true" />
            Add section + memory room
          </button>
        </div>
      </div>

      <div
        className="flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label="Insert a house callout"
      >
        <span className="me-1 text-[11px] uppercase tracking-wider text-ink3">Callout</span>
        {CALLOUT_PRESETS.map((preset) => (
          <button
            tabIndex={0}
            key={preset.tone}
            type="button"
            onClick={() => onInsertCallout(preset)}
            className={CHIP}
          >
            + {preset.label}
          </button>
        ))}
        {canAddSources ? (
          <button tabIndex={0} type="button" onClick={onAddSources} className={CHIP}>
            <BookMarkedIcon size={12} aria-hidden="true" /> + Sources
          </button>
        ) : null}
        <button
          tabIndex={0}
          type="button"
          onClick={onOpenStack}
          className="inline-flex min-h-7 items-center gap-1 rounded-md border border-sky-500/40 bg-sky-500/10 px-2.5 py-1 text-xs text-sky-700 hover:bg-sky-500/20 dark:text-sky-300"
        >
          <CpuIcon size={12} aria-hidden="true" /> + Simulator Stack
        </button>
      </div>

      <div ref={editorRef} className="rounded-xl border border-edge bg-bg text-ink">
        {/* Flushes on blur: a Save clicked right after typing keeps the last keystrokes. */}
        {/* Code blocks offer a language switch when a pasted snippet reads as another one. */}
        <CodeLanguageDetectorProvider>
          <BlockEditor
            value={blocks}
            onChange={onBlocksChange}
            scope={ARTICLE_EDITOR_SCOPE}
            allowedTypes={ARTICLE_EDITOR_TYPES}
            flushOnBlur
          />
        </CodeLanguageDetectorProvider>
      </div>
    </section>
  );
}
