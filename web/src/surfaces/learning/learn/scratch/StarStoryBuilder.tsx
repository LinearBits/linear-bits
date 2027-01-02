import { useMemo, useState } from 'react';
import {
  AwardIcon,
  CheckCircle2Icon,
  CheckIcon,
  ClockIcon,
  CopyIcon,
  DownloadIcon,
  HelpCircleIcon,
  SaveIcon,
  Trash2Icon,
} from 'lucide-react';
import { downloadText } from '@/lib/utils/downloadBlob';
import { writeClipboardText } from '@/platform/clipboard';
import {
  STAR_STORY_PROMPTS,
  deleteStarStory,
  estimateSpeakingSeconds,
  formatStarStoriesMarkdown,
  upsertStarStory,
  useStarStories,
  type StarStory,
} from '@/store/persistence/starStories';

function formatSpokenDuration(seconds: number): string {
  if (seconds <= 0) return '0s';
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  return mins > 0 ? `${mins}m ${String(rem).padStart(2, '0')}s` : `${rem}s`;
}

function pacingGuidance(seconds: number): { label: string; tone: string } {
  if (seconds === 0) return { label: 'Start drafting', tone: 'text-ink3' };
  if (seconds < 45) return { label: 'Brief — add action detail', tone: 'text-warn' };
  if (seconds <= 150) return { label: 'Ideal 2-min window', tone: 'text-good' };
  return { label: 'Tighten — over 2m 30s', tone: 'text-bad' };
}

export function StarStoryBuilder() {
  const savedStories = useStarStories();
  const [selectedPromptId, setSelectedPromptId] = useState(STAR_STORY_PROMPTS[0]!.id);
  const [copied, setCopied] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  const storyByPrompt = useMemo(() => {
    const map = new Map<string, StarStory>();
    for (const story of savedStories) {
      map.set(story.promptId, story);
    }
    return map;
  }, [savedStories]);

  const activePrompt = useMemo(
    () => STAR_STORY_PROMPTS.find((p) => p.id === selectedPromptId) ?? STAR_STORY_PROMPTS[0]!,
    [selectedPromptId],
  );

  const existing = storyByPrompt.get(activePrompt.id);
  const [drafts, setDrafts] = useState<
    Record<
      string,
      {
        title: string;
        metric: string;
        situation: string;
        task: string;
        action: string;
        result: string;
      }
    >
  >({});

  const currentDraft = useMemo(
    () =>
      drafts[activePrompt.id] ?? {
        title: existing?.title ?? activePrompt.title,
        metric: existing?.metric ?? '',
        situation: existing?.situation ?? '',
        task: existing?.task ?? '',
        action: existing?.action ?? '',
        result: existing?.result ?? '',
      },
    [drafts, activePrompt.id, activePrompt.title, existing],
  );

  const updateField = (
    field: 'title' | 'metric' | 'situation' | 'task' | 'action' | 'result',
    value: string,
  ) => {
    setJustSaved(false);
    setDrafts((prev) => ({
      ...prev,
      [activePrompt.id]: {
        ...currentDraft,
        [field]: value,
      },
    }));
  };

  const spokenSeconds = useMemo(() => estimateSpeakingSeconds(currentDraft), [currentDraft]);
  const pacing = pacingGuidance(spokenSeconds);

  const handleSave = () => {
    upsertStarStory({
      id: existing?.id ?? `star-${activePrompt.id}`,
      promptId: activePrompt.id,
      title: currentDraft.title.trim() || activePrompt.title,
      category: activePrompt.category,
      metric: currentDraft.metric.trim(),
      situation: currentDraft.situation.trim(),
      task: currentDraft.task.trim(),
      action: currentDraft.action.trim(),
      result: currentDraft.result.trim(),
    });
    setJustSaved(true);
  };

  const handleDelete = () => {
    if (!existing) return;
    deleteStarStory(existing.id);
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[activePrompt.id];
      return next;
    });
    setJustSaved(false);
  };

  const handleCopyAll = async () => {
    const md = formatStarStoriesMarkdown(savedStories);
    await writeClipboardText(md);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleExportMarkdown = () => {
    const md = formatStarStoriesMarkdown(savedStories);
    downloadText('linearbits-star-stories.md', md, 'text/markdown;charset=utf-8;');
  };

  return (
    <div className="space-y-4 p-4 text-xs" data-testid="star-story-builder">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-ink">
            <AwardIcon className="h-4 w-4 text-accent" aria-hidden />
            Behavioral &amp; Technical Leadership STAR Bank
          </h2>
          <p className="mt-0.5 text-xs text-ink3">
            Draft crisp 2-minute engineering stories with quantified results.{' '}
            <span className="font-mono tabular-nums text-ink2">
              {savedStories.length}/{STAR_STORY_PROMPTS.length}
            </span>{' '}
            stories ready.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            tabIndex={0}
            type="button"
            onClick={() => void handleCopyAll()}
            disabled={savedStories.length === 0}
            className="inline-flex items-center gap-1.5 rounded-md border border-edge bg-panel px-2.5 py-1.5 text-xs font-medium text-ink2 transition-colors hover:border-accent/50 hover:text-ink disabled:opacity-50 active:scale-[0.98]"
          >
            {copied ? (
              <CheckIcon className="h-3.5 w-3.5 text-good" aria-hidden />
            ) : (
              <CopyIcon className="h-3.5 w-3.5" aria-hidden />
            )}
            {copied ? 'Copied bank' : 'Copy Markdown'}
          </button>
          <button
            tabIndex={0}
            type="button"
            onClick={handleExportMarkdown}
            disabled={savedStories.length === 0}
            className="inline-flex items-center gap-1.5 rounded-md border border-accent/45 bg-accent-bg px-2.5 py-1.5 text-xs font-semibold text-accent transition-colors hover:bg-accent/15 disabled:opacity-50 active:scale-[0.98]"
          >
            <DownloadIcon className="h-3.5 w-3.5" aria-hidden />
            Export .md
          </button>
        </div>
      </div>

      <div
        className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3"
        role="tablist"
        aria-label="STAR interview prompts"
      >
        {STAR_STORY_PROMPTS.map((prompt) => {
          const active = prompt.id === activePrompt.id;
          const drafted = storyByPrompt.has(prompt.id);
          return (
            <button
              tabIndex={0}
              key={prompt.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setSelectedPromptId(prompt.id);
                setJustSaved(false);
              }}
              className={`flex flex-col items-start gap-1 rounded-lg border px-3 py-2 text-left transition-colors active:scale-[0.99] ${
                active
                  ? 'border-accent bg-accent-bg text-ink'
                  : 'border-edge bg-panel text-ink2 hover:border-accent/45 hover:text-ink'
              }`}
            >
              <span className="flex w-full items-center justify-between gap-2">
                <span className="font-semibold text-ink">{prompt.title}</span>
                {drafted ? (
                  <CheckCircle2Icon className="h-3.5 w-3.5 shrink-0 text-good" aria-label="Saved" />
                ) : null}
              </span>
              <span className="text-ink3">{prompt.category}</span>
            </button>
          );
        })}
      </div>

      <section className="space-y-3 rounded-xl border border-edge bg-panel p-4">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-edge/70 pb-3">
          <div className="space-y-0.5">
            <span className="font-semibold text-accent">{activePrompt.category}</span>
            <p className="text-sm font-semibold text-ink">{activePrompt.prompt}</p>
          </div>
          <div className="flex items-center gap-1.5 rounded-full border border-edge bg-panel2 px-2.5 py-1 font-mono tabular-nums">
            <ClockIcon className="h-3.5 w-3.5 text-ink3" aria-hidden />
            <span className="font-semibold text-ink">{formatSpokenDuration(spokenSeconds)}</span>
            <span className={pacing.tone}>· {pacing.label}</span>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1">
            <span className="font-medium text-ink2">Story Label</span>
            <input
              type="text"
              value={currentDraft.title}
              onChange={(event) => updateField('title', event.target.value)}
              placeholder="e.g., Eliminated Redis hot-key outage during Black Friday"
              className="block w-full rounded-md border border-edge bg-panel2 px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
            />
          </label>
          <label className="block space-y-1">
            <span className="font-medium text-ink2">Headline Impact Metric</span>
            <input
              type="text"
              value={currentDraft.metric}
              onChange={(event) => updateField('metric', event.target.value)}
              placeholder="e.g., Cut p99 latency from 840ms to 62ms (-92%)"
              className="block w-full rounded-md border border-edge bg-panel2 px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
            />
          </label>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <label className="block space-y-1">
            <span className="font-semibold text-ink">S — Situation (2 sentences max)</span>
            <textarea
              rows={3}
              value={currentDraft.situation}
              onChange={(event) => updateField('situation', event.target.value)}
              placeholder="System context, team stakes, and why the problem mattered."
              className="block w-full rounded-md border border-edge bg-panel2 px-2.5 py-1.5 text-xs leading-relaxed text-ink focus:border-accent focus:outline-none"
            />
          </label>
          <label className="block space-y-1">
            <span className="font-semibold text-ink">T — Task (Your explicit ownership)</span>
            <textarea
              rows={3}
              value={currentDraft.task}
              onChange={(event) => updateField('task', event.target.value)}
              placeholder="What you personally owned, constraints, and deadline."
              className="block w-full rounded-md border border-edge bg-panel2 px-2.5 py-1.5 text-xs leading-relaxed text-ink focus:border-accent focus:outline-none"
            />
          </label>
          <label className="block space-y-1">
            <span className="font-semibold text-ink">A — Action (Use “I”, name trade-offs)</span>
            <textarea
              rows={4}
              value={currentDraft.action}
              onChange={(event) => updateField('action', event.target.value)}
              placeholder="Concrete technical steps, alternatives rejected, and how you aligned others."
              className="block w-full rounded-md border border-edge bg-panel2 px-2.5 py-1.5 text-xs leading-relaxed text-ink focus:border-accent focus:outline-none"
            />
          </label>
          <label className="block space-y-1">
            <span className="font-semibold text-ink">R — Result &amp; Lesson Learned</span>
            <textarea
              rows={4}
              value={currentDraft.result}
              onChange={(event) => updateField('result', event.target.value)}
              placeholder="Measurable outcome, lasting guardrail, and what you'd repeat."
              className="block w-full rounded-md border border-edge bg-panel2 px-2.5 py-1.5 text-xs leading-relaxed text-ink focus:border-accent focus:outline-none"
            />
          </label>
        </div>

        <div className="rounded-lg border border-edge/80 bg-panel2 p-3">
          <div className="flex items-center gap-1.5 font-semibold text-ink">
            <HelpCircleIcon className="h-3.5 w-3.5 text-accent" aria-hidden />
            Likely Bar-Raiser Follow-Up Probes
          </div>
          <ul className="mt-1.5 space-y-1 text-ink2">
            {activePrompt.followUps.map((probe) => (
              <li key={probe}>• {probe}</li>
            ))}
          </ul>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div>
            {existing ? (
              <button
                tabIndex={0}
                type="button"
                onClick={handleDelete}
                className="inline-flex items-center gap-1.5 rounded-md border border-edge bg-panel2 px-2.5 py-1.5 text-xs font-medium text-bad transition-colors hover:border-bad/50 active:scale-[0.98]"
              >
                <Trash2Icon className="h-3.5 w-3.5" aria-hidden />
                Remove story
              </button>
            ) : null}
          </div>
          <button
            tabIndex={0}
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-md border border-accent bg-accent px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:opacity-95 active:scale-[0.98]"
          >
            {justSaved ? (
              <CheckIcon className="h-3.5 w-3.5" aria-hidden />
            ) : (
              <SaveIcon className="h-3.5 w-3.5" aria-hidden />
            )}
            {justSaved ? 'Story saved' : 'Save STAR story'}
          </button>
        </div>
      </section>
    </div>
  );
}
