import { useMemo, useState } from 'react';
import { CalendarClockIcon, FlameIcon, PlayIcon, ShuffleIcon, TimerIcon } from 'lucide-react';
import type { Catalog } from '@/content/catalog';
import type { Difficulty, Item } from '@/content/types';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { openInterviewSetup } from '@/store/learn/interviewSetupStore';
import type { ProblemStats } from '@/store/persistence/progress';
import { useOptionalWorkspaceNavigation } from '@/store/workspace';
import { writeGalleryBlindMode } from '@/store/study/studioGalleryPrefs';
import type { CatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { recordPracticePagerScope, shufflePracticeOrder } from './practicePagerScope';

interface MockPreset {
  readonly id: string;
  readonly label: string;
  readonly durationLabel: string;
  readonly subtitle: string;
  readonly mix: readonly Difficulty[];
  readonly blind: boolean;
}

const MOCK_PRESETS: readonly MockPreset[] = [
  {
    id: 'swe-45',
    label: 'Standard SWE Mock',
    durationLabel: '45 min',
    subtitle: '2 blind Medium problems',
    mix: ['Medium', 'Medium'],
    blind: true,
  },
  {
    id: 'newgrad-45',
    label: 'New Grad / Screen',
    durationLabel: '45 min',
    subtitle: '1 Easy + 1 Medium (blind)',
    mix: ['Easy', 'Medium'],
    blind: true,
  },
  {
    id: 'senior-60',
    label: 'Senior / Staff Push',
    durationLabel: '60 min',
    subtitle: '1 Medium + 1 Hard (blind)',
    mix: ['Medium', 'Hard'],
    blind: true,
  },
  {
    id: 'warmup-20',
    label: '20m Quick Warm-Up',
    durationLabel: '20 min',
    subtitle: '2 snappy Easy/Medium drills',
    mix: ['Easy', 'Easy'],
    blind: false,
  },
];

export interface MockInterviewQuickLauncherProps {
  readonly catalog: Catalog;
  readonly progressStats: Readonly<Record<string, ProblemStats | undefined>>;
  readonly verdictFor: (item: Item) => CatalogItemVerdict;
  readonly compact?: boolean;
}

/**
 * 1-click Mock Interview & Time-Boxed Drill Launcher: picks accessible unsolved
 * problems matching the chosen hiring bar, binds them into the Studio pager
 * scope, enables Blind Mode for mocks, and opens problem #1 immediately.
 */
export function MockInterviewQuickLauncher({
  catalog,
  progressStats,
  verdictFor,
  compact = false,
}: MockInterviewQuickLauncherProps) {
  const runtime = useAppRuntime();
  const nav = useOptionalWorkspaceNavigation();
  const [notice, setNotice] = useState<string | null>(null);

  const pools = useMemo(() => {
    const items = Array.isArray(catalog?.items) ? catalog.items : [];
    const accessible = items.filter(
      (item) => item.kind === 'problem' && item.pluginId && verdictFor(item).accessible,
    );
    const isSolved = (item: Item) => {
      const st = progressStats[item.id];
      return Boolean(st?.runPassed || (st?.correct ?? 0) > 0);
    };
    const byDifficulty = (diff: Difficulty) => {
      const matching = accessible.filter((item) => item.difficulty === diff);
      const unsolved = matching.filter((item) => !isSolved(item));
      return unsolved.length > 0 ? unsolved : matching;
    };
    return {
      accessible,
      Easy: byDifficulty('Easy'),
      Medium: byDifficulty('Medium'),
      Hard: byDifficulty('Hard'),
    };
  }, [catalog.items, progressStats, verdictFor]);

  const launchPreset = (preset: MockPreset) => {
    const chosen: string[] = [];
    const used = new Set<string>();

    for (const diff of preset.mix) {
      const poolIds = shufflePracticeOrder(pools[diff].map((item) => item.id));
      const pick = poolIds.find((id) => !used.has(id));
      if (pick) {
        used.add(pick);
        chosen.push(pick);
      }
    }

    if (chosen.length === 0) {
      const fallback = shufflePracticeOrder(pools.accessible.map((item) => item.id)).slice(0, 2);
      chosen.push(...fallback);
    }

    if (chosen.length === 0) {
      setNotice('No accessible problems are loaded yet. Try again once the catalog settles.');
      return;
    }

    setNotice(null);
    if (preset.blind) writeGalleryBlindMode(true);
    recordPracticePagerScope({
      planId: `quick-mock:${preset.id}`,
      title: `${preset.label} (${preset.durationLabel})`,
      itemIds: chosen,
      shuffled: true,
    });
    nav?.openProblem(chosen[0]!);
  };

  if (pools.accessible.length === 0) return null;

  return (
    <section
      data-testid="mock-interview-quick-launcher"
      aria-label="Instant timed mock interviews and quick drills"
      className={cn(
        'rounded-lg border border-border-default bg-surface-100',
        compact ? 'p-3.5' : 'mb-5 p-4',
      )}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <TimerIcon className="size-4 text-accent" aria-hidden="true" />
          <h2 className="m-0 text-sm font-semibold text-ink">Instant Timed Mock &amp; Drills</h2>
          <span className="rounded-md border border-edge bg-panel2 px-2 py-0.5 font-mono text-xs tabular-nums text-ink3">
            {countLabel(pools.accessible.length, 'accessible problem')}
          </span>
        </div>
        <button
          tabIndex={0}
          type="button"
          onClick={() => openInterviewSetup(runtime, { source: 'plans' })}
          className="inline-flex items-center gap-1.5 rounded-md border border-edge bg-panel px-2.5 py-1 text-xs font-medium text-ink2 transition-colors hover:border-border-control-hover hover:text-ink"
        >
          <CalendarClockIcon className="size-3.5" aria-hidden="true" />
          <span>Edit interview target</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {MOCK_PRESETS.map((preset) => (
          <button
            key={preset.id}
            tabIndex={0}
            type="button"
            data-testid={`launch-mock-${preset.id}`}
            onClick={() => launchPreset(preset)}
            className="flex flex-col justify-between gap-2 rounded-lg border border-edge bg-bg p-3 text-left transition-[border-color,background-color,transform] duration-150 hover:border-accent/50 hover:bg-panel2/40 active:scale-[0.98]"
          >
            <div className="flex w-full items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-accent">
                {preset.blind ? (
                  <ShuffleIcon className="size-3.5" aria-hidden="true" />
                ) : (
                  <FlameIcon className="size-3.5" aria-hidden="true" />
                )}
                {preset.durationLabel}
              </span>
              <PlayIcon className="size-3.5 text-ink3" aria-hidden="true" />
            </div>
            <div>
              <span className="block text-xs font-semibold text-ink">{preset.label}</span>
              <span className="mt-0.5 block text-xs text-ink3">{preset.subtitle}</span>
            </div>
          </button>
        ))}
      </div>

      {notice ? (
        <p role="status" className="m-0 mt-2 text-xs text-warn">
          {notice}
        </p>
      ) : null}
    </section>
  );
}
