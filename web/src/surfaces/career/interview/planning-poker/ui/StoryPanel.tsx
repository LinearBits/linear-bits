import { useRef, useState } from 'react';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  FileTextIcon,
  PencilIcon,
  PlusIcon,
  Share2Icon,
  SparklesIcon,
  TargetIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { usePokerStrings } from '../strings';
import {
  parseStoryLinesWithMetadata,
  sessionRecap,
  type PokerStory,
  type PokerStoryPriority,
} from '../logic';
import { isImeComposing } from '@/lib/utils/keyboard';
import { useKeyedCopyFeedback } from '@/hooks/useCopyFeedback';

export interface StoryPanelDraftState {
  draft: string;
  editingId: string | null;
  editText: string;
}

const PRIORITY_STYLES: Record<PokerStoryPriority, string> = {
  P0: 'bg-rose-500/15 text-rose-700 border-rose-300/40 dark:bg-rose-500/20 dark:text-rose-300',
  P1: 'bg-amber-500/15 text-amber-700 border-amber-300/40 dark:bg-amber-500/20 dark:text-amber-300',
  P2: 'bg-sky-500/15 text-sky-700 border-sky-300/40 dark:bg-sky-500/20 dark:text-sky-300',
  P3: 'bg-slate-500/15 text-slate-700 border-slate-300/40 dark:bg-slate-500/20 dark:text-slate-300',
};

export function StoryPanel({
  stories,
  activeStoryId,
  isHost,
  progress,
  onAdd,
  onAddMany: _onAddMany,
  onRemove,
  onRename,
  onSelect,
  onClearEstimate,
  onSetPriority,
  onReorder,
  onDuplicate,
  onExport,
  onExportCsv,
  onExportSlack,
  onExportRetro,
  onDownloadCsv,
  draftState,
  onDraftStateChange,
}: {
  stories: PokerStory[];
  activeStoryId: string | null;
  isHost: boolean;
  progress: { done: number; total: number };
  onAdd: (title: string, priority?: PokerStoryPriority) => void;
  onAddMany: (titles: string[]) => void;
  onRemove: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onSelect: (id: string) => void;
  onClearEstimate: (id: string) => void;
  onSetPriority?: (id: string, priority?: PokerStoryPriority) => void;
  onReorder?: (id: string, direction: 'up' | 'down') => void;
  onDuplicate?: (id: string) => void;
  onExport: () => boolean | Promise<boolean>;
  onExportCsv: () => boolean | Promise<boolean>;
  onExportSlack?: () => boolean | Promise<boolean>;
  onExportRetro?: () => boolean | Promise<boolean>;
  onDownloadCsv: () => void;
  draftState: StoryPanelDraftState;
  onDraftStateChange: (patch: Partial<StoryPanelDraftState>) => void;
}) {
  const t = usePokerStrings();
  const { draft, editingId, editText } = draftState;
  const [exportOpen, setExportOpen] = useState(false);
  const { copiedKey: copied, markCopied: flash } = useKeyedCopyFeedback<
    'md' | 'csv' | 'slack' | 'retro'
  >(1800);
  const [capacity, setCapacity] = useState(() => {
    try {
      const saved = Number(localStorage.getItem('poker_sprint_capacity'));
      if (Number.isFinite(saved) && saved > 0) return saved;
    } catch {
      // storage unavailable
    }
    return 30;
  });
  const [editingCapacity, setEditingCapacity] = useState(false);
  const [tempCapacity, setTempCapacity] = useState('30');
  const exportWrap = useRef<HTMLDivElement>(null);
  const recap = sessionRecap(stories);

  const saveCapacity = (val: number) => {
    const clamped = Math.max(1, Math.min(999, Math.round(val)));
    setCapacity(clamped);
    setEditingCapacity(false);
    try {
      localStorage.setItem('poker_sprint_capacity', String(clamped));
    } catch {
      // persistence is best-effort
    }
  };

  const submitAdd = () => {
    const parsed = parseStoryLinesWithMetadata(draft);
    if (!parsed.length) return;
    if (parsed.length === 1 && parsed[0]) {
      onAdd(parsed[0].title, parsed[0].priority);
    } else {
      for (const item of parsed) {
        onAdd(item.title, item.priority);
      }
    }
    onDraftStateChange({ draft: '' });
  };

  const pasteAdd = (text: string) => {
    const parsed = parseStoryLinesWithMetadata(text);
    if (parsed.length <= 1) return false;
    for (const item of parsed) {
      onAdd(item.title, item.priority);
    }
    onDraftStateChange({ draft: '' });
    return true;
  };

  const commitEdit = () => {
    if (editingId) onRename(editingId, editText);
    onDraftStateChange({ editingId: null });
  };

  const doExportMd = async () => {
    if (await onExport()) flash('md');
  };
  const doExportCsv = async () => {
    if (await onExportCsv()) flash('csv');
  };
  const doExportSlack = async () => {
    if (onExportSlack && (await onExportSlack())) flash('slack');
  };
  const doExportRetro = async () => {
    if (onExportRetro && (await onExportRetro())) flash('retro');
  };

  const cyclePriority = (id: string, current?: PokerStoryPriority) => {
    if (!onSetPriority) return;
    const order: (PokerStoryPriority | undefined)[] = ['P0', 'P1', 'P2', 'P3', undefined];
    const idx = order.indexOf(current);
    const next = order[(idx + 1) % order.length];
    onSetPriority(id, next);
  };

  const load = Math.round((recap.totalPoints / capacity) * 100);
  const pct = Math.min(100, load);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex items-center justify-between gap-2 px-1">
        <span className="text-xs font-black uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
          {t.poker.backlog}
        </span>
        <div className="flex items-center gap-2">
          {progress.total > 0 ? (
            <span className="rounded-full bg-slate-950/5 px-2 py-0.5 font-mono text-[length:var(--fs-2xs)] font-black tabular-nums text-slate-600 dark:bg-white/10 dark:text-slate-300">
              {t.poker.storiesEstimated(progress.done, progress.total)}
            </span>
          ) : null}
          {isHost && progress.done > 0 ? (
            <div ref={exportWrap} className="relative">
              <button
                tabIndex={0}
                type="button"
                onClick={() => setExportOpen((v) => !v)}
                aria-expanded={exportOpen}
                title={t.poker.exportTitle}
                className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-[length:var(--fs-2xs)] font-black text-cyan-700 transition hover:bg-cyan-50 dark:text-cyan-200 dark:hover:bg-white/10"
              >
                <Share2Icon className="h-3.5 w-3.5" />
                {t.poker.exportTitle}
              </button>
              {exportOpen ? (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setExportOpen(false)}
                    aria-hidden
                  />
                  <div className="absolute end-0 top-[calc(100%+0.4rem)] z-40 w-64 overflow-hidden rounded-2xl border border-white/60 bg-white/95 p-1.5 shadow-[0_18px_50px_rgba(15,23,42,0.25)] backdrop-blur-xl gn-fadein dark:border-white/10 dark:bg-slate-950/95">
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-cyan-50/70 px-2.5 py-2 dark:bg-cyan-300/10">
                      <span className="text-[length:var(--fs-2xs)] font-black uppercase tracking-[0.14em] text-cyan-800 dark:text-cyan-100">
                        {t.poker.recapTitle}
                      </span>
                      <span className="font-mono text-xs font-black text-cyan-800 dark:text-cyan-100">
                        {t.poker.recapPoints(recap.totalPoints)}
                        {recap.avgPoints != null
                          ? ` · ${t.poker.recapAvg(fmtNum(recap.avgPoints))}`
                          : ''}
                      </span>
                    </div>
                    {onExportSlack ? (
                      <ExportRow
                        icon={<CheckIcon className="h-4 w-4" />}
                        idle={<SparklesIcon className="h-4 w-4" />}
                        done={copied === 'slack'}
                        label="Slack Formatted Summary"
                        onClick={() => void doExportSlack()}
                      />
                    ) : null}
                    {onExportRetro ? (
                      <ExportRow
                        icon={<CheckIcon className="h-4 w-4" />}
                        idle={<FileTextIcon className="h-4 w-4" />}
                        done={copied === 'retro'}
                        label="Retrospective Notes"
                        onClick={() => void doExportRetro()}
                      />
                    ) : null}
                    <ExportRow
                      icon={<CheckIcon className="h-4 w-4" />}
                      idle={<FileTextIcon className="h-4 w-4" />}
                      done={copied === 'md'}
                      label={t.poker.exportMarkdown}
                      onClick={() => void doExportMd()}
                    />
                    <ExportRow
                      icon={<CheckIcon className="h-4 w-4" />}
                      idle={<FileTextIcon className="h-4 w-4" />}
                      done={copied === 'csv'}
                      label={t.poker.exportCsv}
                      onClick={() => void doExportCsv()}
                    />
                    <ExportRow
                      icon={<DownloadIcon className="h-4 w-4" />}
                      idle={<DownloadIcon className="h-4 w-4" />}
                      done={false}
                      label={t.poker.exportCsvFile}
                      onClick={() => {
                        onDownloadCsv();
                        setExportOpen(false);
                      }}
                    />
                  </div>
                </>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {/* Velocity & Capacity Gauge */}
      <div className="mx-1 flex flex-col gap-1 rounded-xl border border-white/60 bg-white/60 px-2.5 py-1.5 shadow-sm dark:border-white/10 dark:bg-white/5">
        <div className="flex items-center justify-between text-[length:var(--fs-2xs)] font-black uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
          <span>Sprint Capacity</span>
          {editingCapacity ? (
            <div className="flex items-center gap-1">
              <input
                type="number"
                min={1}
                max={999}
                aria-label="Sprint capacity"
                value={tempCapacity}
                autoFocus
                onChange={(e) => setTempCapacity(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') saveCapacity(Number(tempCapacity));
                  if (e.key === 'Escape') setEditingCapacity(false);
                }}
                className="h-5 w-12 rounded border border-cyan-400 bg-white px-1 text-center font-mono text-xs font-bold text-slate-900 outline-none dark:bg-slate-900 dark:text-white"
              />
              <button
                tabIndex={0}
                type="button"
                onClick={() => saveCapacity(Number(tempCapacity))}
                className="text-xs font-bold text-cyan-600 hover:text-cyan-700 dark:text-cyan-400"
              >
                ✓
              </button>
            </div>
          ) : (
            <button
              tabIndex={0}
              type="button"
              onClick={() => {
                setTempCapacity(String(capacity));
                setEditingCapacity(true);
              }}
              title="Click to change target sprint capacity"
              className="font-mono font-bold text-slate-700 hover:text-cyan-600 dark:text-slate-200 dark:hover:text-cyan-300"
            >
              {recap.totalPoints} / {capacity} pts ({load}%)
            </button>
          )}
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-slate-950/10 dark:bg-white/10">
          <div
            className={cn(
              'h-full rounded-full transition-all duration-500',
              load > 100 ? 'bg-rose-500' : load >= 80 ? 'bg-amber-500' : 'bg-emerald-500',
            )}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {isHost ? (
        <div className="flex flex-col gap-1 px-1">
          <div className="flex items-center gap-2">
            <input
              value={draft}
              onChange={(e) => onDraftStateChange({ draft: e.target.value.slice(0, 160) })}
              onPaste={(e) => {
                const text = e.clipboardData.getData('text');
                if (/\r?\n/.test(text) && pasteAdd(text)) e.preventDefault();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !isImeComposing(e)) submitAdd();
              }}
              aria-label={t.poker.storyPlaceholder.replace(/…$/, '')}
              placeholder={t.poker.storyPlaceholder}
              className="min-h-10 min-w-0 flex-1 rounded-xl border border-white/60 bg-white/80 px-3 text-sm font-semibold text-slate-900 shadow-sm outline-none transition focus:border-cyan-400 focus:ring-2 focus:ring-cyan-300/25 dark:border-white/10 dark:bg-white/5 dark:text-white"
            />
            <button
              tabIndex={0}
              type="button"
              onClick={submitAdd}
              disabled={!draft.trim()}
              aria-label={t.poker.addStory}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-950 text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-40 dark:bg-white dark:text-slate-950"
            >
              <PlusIcon className="h-4 w-4" />
            </button>
          </div>
          {stories.length === 0 ? (
            <span className="ps-0.5 text-[length:var(--fs-2xs)] font-medium text-slate-400">
              {t.poker.pasteMany}
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="ws-scroll flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto px-1 pb-1">
        {stories.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300/70 bg-white/40 px-3 py-6 text-center text-xs font-semibold text-slate-400 dark:border-white/10 dark:bg-white/5 dark:text-slate-500">
            {t.poker.noStories}
          </p>
        ) : (
          stories.map((s) => {
            const active = s.id === activeStoryId;
            const editing = s.id === editingId;
            return (
              <div
                key={s.id}
                className={cn(
                  'group flex items-center gap-2 rounded-xl border px-2.5 py-2 shadow-sm transition',
                  active
                    ? 'border-cyan-300/60 bg-cyan-50/85 dark:border-cyan-300/30 dark:bg-cyan-300/10'
                    : 'border-white/60 bg-white/70 dark:border-white/10 dark:bg-white/5',
                )}
              >
                {editing ? (
                  <>
                    <input
                      aria-label="Story title"
                      value={editText}
                      autoFocus
                      onChange={(e) =>
                        onDraftStateChange({ editText: e.target.value.slice(0, 160) })
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !isImeComposing(e)) commitEdit();
                        if (e.key === 'Escape') onDraftStateChange({ editingId: null });
                      }}
                      className="min-h-8 min-w-0 flex-1 rounded-lg border border-cyan-300/50 bg-white px-2 text-sm font-semibold text-slate-900 outline-none dark:bg-slate-900 dark:text-white"
                    />
                    <button
                      tabIndex={0}
                      type="button"
                      onClick={commitEdit}
                      aria-label={t.poker.save}
                      className="grid h-7 w-7 place-items-center rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-white/10"
                    >
                      <CheckIcon className="h-4 w-4" />
                    </button>
                    <button
                      tabIndex={0}
                      type="button"
                      onClick={() => onDraftStateChange({ editingId: null })}
                      aria-label={t.poker.cancel}
                      className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
                    >
                      <XIcon className="h-4 w-4" />
                    </button>
                  </>
                ) : (
                  <>
                    {s.priority ? (
                      <button
                        tabIndex={!isHost ? -1 : 0}
                        type="button"
                        disabled={!isHost}
                        onClick={(e) => {
                          e.stopPropagation();
                          cyclePriority(s.id, s.priority);
                        }}
                        className={cn(
                          'rounded-md border px-1.5 py-0.2 font-mono text-[0.65rem] font-black uppercase transition shrink-0',
                          PRIORITY_STYLES[s.priority],
                          isHost && 'hover:scale-105 cursor-pointer',
                        )}
                        title={`Priority: ${s.priority} (Click to change)`}
                      >
                        {s.priority}
                      </button>
                    ) : isHost ? (
                      <button
                        tabIndex={0}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          cyclePriority(s.id, undefined);
                        }}
                        className="hidden rounded px-1 text-[0.65rem] font-bold text-slate-300 hover:text-slate-600 group-hover:inline-block dark:text-slate-600 dark:hover:text-slate-300 shrink-0"
                        title="Set Priority (P0–P3)"
                      >
                        +Pri
                      </button>
                    ) : null}

                    <button
                      tabIndex={!isHost ? -1 : 0}
                      type="button"
                      disabled={!isHost}
                      onClick={() => onSelect(s.id)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-start disabled:cursor-default"
                    >
                      {active ? (
                        <TargetIcon className="h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-300" />
                      ) : null}

                      <span
                        className={cn(
                          'truncate text-sm font-semibold',
                          s.done && !active
                            ? 'text-slate-400 line-through decoration-slate-300 dark:text-slate-500'
                            : 'text-slate-800 dark:text-slate-100',
                        )}
                      >
                        {s.title}
                      </span>
                      {s.notes ? (
                        <FileTextIcon
                          className="h-3 w-3 shrink-0 text-slate-400 dark:text-slate-500"
                          aria-label={t.poker.notes}
                        />
                      ) : null}
                    </button>

                    {s.estimate != null ? (
                      <button
                        tabIndex={!isHost ? -1 : 0}
                        type="button"
                        disabled={!isHost}
                        onClick={() => onClearEstimate(s.id)}
                        title={t.poker.clearEstimate}
                        className="inline-flex h-7 min-w-7 items-center justify-center rounded-lg border border-emerald-300/50 bg-emerald-50 px-1.5 font-mono text-sm font-black tabular-nums text-emerald-700 disabled:cursor-default dark:border-emerald-300/25 dark:bg-emerald-400/10 dark:text-emerald-100"
                      >
                        {s.estimate}
                      </button>
                    ) : null}

                    {isHost ? (
                      <div className="flex shrink-0 items-center opacity-70 transition hover:opacity-100 group-focus-within:opacity-100">
                        {onReorder ? (
                          <>
                            <button
                              tabIndex={0}
                              type="button"
                              onClick={() => onReorder(s.id, 'up')}
                              aria-label="Move story up"
                              title="Move up"
                              className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200"
                            >
                              <ArrowUpIcon className="h-3.5 w-3.5" />
                            </button>
                            <button
                              tabIndex={0}
                              type="button"
                              onClick={() => onReorder(s.id, 'down')}
                              aria-label="Move story down"
                              title="Move down"
                              className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200"
                            >
                              <ArrowDownIcon className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : null}
                        {onDuplicate ? (
                          <button
                            tabIndex={0}
                            type="button"
                            onClick={() => onDuplicate(s.id)}
                            aria-label="Duplicate story"
                            title="Duplicate"
                            className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200"
                          >
                            <CopyIcon className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                        <button
                          tabIndex={0}
                          type="button"
                          onClick={() => {
                            onDraftStateChange({ editingId: s.id, editText: s.title });
                          }}
                          aria-label={t.poker.editStory}
                          className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200"
                        >
                          <PencilIcon className="h-3.5 w-3.5" />
                        </button>
                        <button
                          tabIndex={0}
                          type="button"
                          onClick={() => onRemove(s.id)}
                          aria-label={t.poker.removeStory}
                          className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-300"
                        >
                          <Trash2Icon className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : null}
                  </>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function ExportRow({
  icon,
  idle,
  done,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  idle: React.ReactNode;
  done: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      tabIndex={0}
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
    >
      <span
        className={cn(
          'grid h-4 w-4 place-items-center',
          done && 'text-emerald-600 dark:text-emerald-300',
        )}
      >
        {done ? icon : idle}
      </span>
      {label}
    </button>
  );
}

function fmtNum(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}
