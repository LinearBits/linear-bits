import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpenText,
  Box,
  Brain,
  BrainCircuit,
  Building2,
  Castle,
  ChevronDown,
  DoorOpen,
  Film,
  Layers,
  Puzzle,
  Sparkles,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { usePageSeo } from '@/hooks/useDocumentTitle';
import { memoryLanguageAttached } from '@/lib/memory/memoryLanguageAttached';
import { navigateToAppUrl } from '@/lib/navigation/appRoute';
import { createModuleStateStore } from '@/lib/persistence/moduleState';
import { seoRoute } from '@/lib/seo';
import { useAppHeader } from '@/shell/AppHeaderContext';

const bigOCityState = createModuleStateStore('erp-big-o-city', {
  localPrefix: 'lb.erp.big-o-city.',
});
const palacesState = createModuleStateStore('erp-palaces', {
  localPrefix: 'lb.erp.palaces.',
});
const PALACE_WORLD_IDS = [
  'algo-city',
  'system-citadel',
  'python-conservatory',
  'ai-observatory',
  'concurrency-foundry',
] as const;

function countStrings(value: unknown): number {
  if (!Array.isArray(value)) return 0;
  return new Set(value.filter((v): v is string => typeof v === 'string' && v.trim() !== '')).size;
}

interface PillarCard {
  readonly id: string;
  readonly title: string;
  readonly eyebrow: string;
  readonly description: string;
  readonly href: string;
  readonly secondaryLabel?: string;
  readonly secondaryHref?: string;
  readonly icon: LucideIcon;
}

const MEMORY_PILLARS: readonly PillarCard[] = [
  {
    id: 'city',
    title: 'Big O City 3D',
    eyebrow: '3D Spatial Atlas',
    description:
      'Explore algorithm districts where landmarks encode data structures, complexity bounds, and room grammar.',
    href: '/learn/memory/city',
    secondaryLabel: 'Room Library',
    secondaryHref: '/learn/memory/city/rooms',
    icon: Building2,
  },
  {
    id: 'palaces',
    title: 'Memory Palaces 2D',
    eyebrow: 'Walkable Worlds',
    description:
      'Walk hand-built 2D memory worlds room by room and test active recall where every scene cue lives.',
    href: '/learn/memory/palaces',
    icon: Castle,
  },
  {
    id: 'rooms',
    title: 'Memory House',
    eyebrow: 'Problem Halls',
    description:
      'Step inside walkable visual rooms mapped directly to coding problems, constraints, and invariants.',
    href: '/learn/memory-rooms',
    secondaryLabel: 'Scene Book',
    secondaryHref: '/learn/scenes',
    icon: DoorOpen,
  },
  {
    id: 'mind-maps',
    title: 'Mind Maps',
    eyebrow: 'Pattern Graph',
    description:
      'Connect mental models across topics with interactive visual node maps and traversal cues.',
    href: '/learn/mind-maps',
    icon: BrainCircuit,
  },
];

const COMPANION_TOOLS = [
  {
    id: 'grammar-decoder',
    label: 'BigO City Decoder & Grammar',
    detail: 'Picture-language chapters and City Decoder quiz',
    href: '/learn/memory-language',
    icon: BookOpenText,
  },
  {
    id: 'city-grammar-doc',
    label: 'City Room Grammar Spec',
    detail: 'Room sentence structure, guards, and invariants',
    href: '/learn/memory/city/grammar',
    icon: Layers,
  },
  {
    id: 'scenes',
    label: 'Scene Book',
    detail: 'Public picture spreads for algorithm scenes',
    href: '/learn/scenes',
    icon: Film,
  },
  {
    id: 'pattern-verse',
    label: 'City Cast',
    detail: 'Characters and guides across the 11 worlds',
    href: '/learn/pattern-verse',
    icon: Users,
  },
  {
    id: 'alphabet',
    label: 'Memory Alphabet',
    detail: 'Personal peg images for digits and letters',
    href: '/learn/memory-alphabet',
    icon: Sparkles,
  },
  {
    id: 'rooms-studio',
    label: '3D Rooms Studio',
    detail: 'Interactive 3D diorama scenes and anchors',
    href: '/learn/rooms-studio',
    icon: Box,
  },
  {
    id: 'leetcode-ext',
    label: 'LeetCode Memory Overlay',
    detail: 'Chrome extension showing spatial memory rooms on LeetCode',
    href: '/learn/memory-rooms',
    icon: Puzzle,
  },
  {
    id: 'job-companion-ext',
    label: 'Job Companion Extension',
    detail: 'Save roles, check fit, and sync applications into Jobs',
    href: '/jobs/support/browser-extension',
    icon: Puzzle,
  },
] as const;

const STRIP_TABS = [
  { label: 'Overview', href: '/learn/memory', active: true },
  { label: 'Big O City 3D', href: '/learn/memory/city', active: false },
  { label: 'Room Library', href: '/learn/memory/city/rooms', active: false },
  { label: 'Palaces 2D', href: '/learn/memory/palaces', active: false },
  { label: 'Memory House', href: '/learn/memory-rooms', active: false },
  { label: 'Mind Maps', href: '/learn/mind-maps', active: false },
] as const;

function handleLink(href: string) {
  return (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0
    ) {
      return;
    }
    event.preventDefault();
    navigateToAppUrl(href);
  };
}

/**
 * Unified Memory System hub at `/learn/memory`: brings Big O City 3D,
 * Memory Palaces 2D, Memory House, and Mind Maps into one clean workflow
 * while tucking authoring & reference tools cleanly underneath.
 */
export function MemorySystemPage() {
  usePageSeo(seoRoute('learn-memory'));
  useAppHeader({ title: 'Memory System' });

  const attached = memoryLanguageAttached();
  const [toolsOpen, setToolsOpen] = useState(false);

  const progress = useMemo(() => {
    const cityVisited = countStrings(bigOCityState.getLocal<unknown>('visited', []));
    const cityBookmarks = countStrings(bigOCityState.getLocal<unknown>('bookmarks', []));
    const palaceRemembered = PALACE_WORLD_IDS.reduce(
      (sum, id) => sum + countStrings(palacesState.getLocal<unknown>(`progress.${id}`, [])),
      0,
    );
    return { cityVisited, cityBookmarks, palaceRemembered };
  }, []);

  if (!attached) {
    return (
      <main className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center gap-4 px-6 py-12 text-center">
        <Brain className="size-10 text-ink3" aria-hidden="true" />
        <h1 className="text-xl font-semibold text-ink">Memory System unavailable</h1>
        <p className="text-sm text-ink3">
          The Memory Language suite is not included in this build.
        </p>
      </main>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6">
      <nav
        aria-label="Memory System spaces"
        className="flex flex-wrap items-center gap-1.5 rounded-xl border border-edge bg-panel p-1.5"
      >
        {STRIP_TABS.map((tab) => (
          <a
            key={tab.href}
            href={tab.href}
            aria-current={tab.active ? 'page' : undefined}
            onClick={handleLink(tab.href)}
            className={`inline-flex items-center rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              tab.active ? 'bg-accent/15 text-ink' : 'text-ink3 hover:bg-panel2 hover:text-ink'
            }`}
          >
            {tab.label}
          </a>
        ))}
      </nav>

      <header className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-edge bg-panel p-6">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-semibold tracking-wider text-accent uppercase">
            Spatial Recall Engine
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Memory System
          </h1>
          <p className="text-sm leading-relaxed text-ink2">
            Learn every algorithm through anchored scenes, 3D districts, walkable 2D worlds, and
            pattern mind maps — all synced to your study plan in one place.
          </p>
        </div>

        <dl className="grid grid-cols-3 gap-3 rounded-xl border border-edge bg-panel2/60 px-4 py-3 text-center">
          <div>
            <dt className="text-[11px] text-ink3">City Rooms</dt>
            <dd className="text-base font-semibold tabular-nums text-ink">{progress.cityVisited}</dd>
          </div>
          <div>
            <dt className="text-[11px] text-ink3">Bookmarks</dt>
            <dd className="text-base font-semibold tabular-nums text-ink">
              {progress.cityBookmarks}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-ink3">Palace Recall</dt>
            <dd className="text-base font-semibold tabular-nums text-ink">
              {progress.palaceRemembered}
            </dd>
          </div>
        </dl>
      </header>

      <section aria-label="Memory System pillars" className="grid gap-4 md:grid-cols-2">
        {MEMORY_PILLARS.map((pillar) => {
          const Icon = pillar.icon;
          return (
            <article
              key={pillar.id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-edge bg-panel p-5 transition-colors hover:border-edge-strong"
            >
              <div className="space-y-2.5">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-xl bg-accent/15 text-accent">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-[11px] font-semibold tracking-wider text-ink3 uppercase">
                      {pillar.eyebrow}
                    </p>
                    <h2 className="text-lg font-semibold text-ink">{pillar.title}</h2>
                  </div>
                </div>
                <p className="text-sm leading-relaxed text-ink2">{pillar.description}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <a
                  href={pillar.href}
                  onClick={handleLink(pillar.href)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-accent-contrast transition hover:brightness-105"
                >
                  <span>Open {pillar.title}</span>
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </a>
                {pillar.secondaryHref && pillar.secondaryLabel && (
                  <a
                    href={pillar.secondaryHref}
                    onClick={handleLink(pillar.secondaryHref)}
                    className="inline-flex items-center rounded-xl border border-edge px-3 py-2 text-xs font-medium text-ink2 transition hover:bg-panel2 hover:text-ink"
                  >
                    {pillar.secondaryLabel}
                  </a>
                )}
              </div>
            </article>
          );
        })}
      </section>

      <section className="rounded-2xl border border-edge bg-panel p-4">
        <button
          type="button"
          aria-expanded={toolsOpen}
          onClick={() => setToolsOpen((open) => !open)}
          className="flex w-full items-center justify-between gap-2 text-start text-sm font-semibold text-ink"
        >
          <span>Tools, Grammar &amp; Companion Studios</span>
          <ChevronDown
            className={`size-4 text-ink3 transition-transform ${toolsOpen ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>
        {toolsOpen && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {COMPANION_TOOLS.map((tool) => {
              const Icon = tool.icon;
              return (
                <a
                  key={tool.id}
                  href={tool.href}
                  onClick={handleLink(tool.href)}
                  className="flex items-start gap-3 rounded-xl border border-edge bg-panel2/40 p-3 transition hover:border-edge-strong hover:bg-panel2"
                >
                  <Icon className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-ink">{tool.label}</span>
                    <span className="mt-0.5 block text-xs text-ink3">{tool.detail}</span>
                  </span>
                </a>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
