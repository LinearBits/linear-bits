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
import { LearnClusterBar } from '@/components/shared/LearnClusterScaffold';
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
    title: 'BigO City',
    eyebrow: 'Algorithm districts',
    description:
      'Use city landmarks to remember how data structures work and how much time an algorithm takes.',
    href: '/learn/memory/city',
    secondaryLabel: 'Room Library',
    secondaryHref: '/learn/memory/city/rooms',
    icon: Building2,
  },
  {
    id: 'palaces',
    title: 'Memory Palaces',
    eyebrow: 'Room by room',
    description:
      'Walk through a palace and try to recall the idea behind each object before checking the answer.',
    href: '/learn/memory/palaces',
    icon: Castle,
  },
  {
    id: 'rooms',
    title: 'Memory House',
    eyebrow: 'Coding problems',
    description: 'Choose a coding problem and use the objects in its room to retrace the solution.',
    href: '/learn/memory-rooms',
    secondaryLabel: 'Scene Book',
    secondaryHref: '/learn/scenes',
    icon: DoorOpen,
  },
  {
    id: 'mind-maps',
    title: 'Mind Maps',
    eyebrow: 'Related topics',
    description: 'Follow links between related patterns to see when you can reuse an approach.',
    href: '/learn/mind-maps',
    icon: BrainCircuit,
  },
];

const COMPANION_TOOLS = [
  {
    id: 'grammar-decoder',
    label: 'BigO City Decoder',
    detail: 'Learn what the symbols mean, then try the quiz',
    href: '/learn/memory-language',
    icon: BookOpenText,
  },
  {
    id: 'city-grammar-doc',
    label: 'Room design guide',
    detail: 'How a room illustrates the rules of an algorithm',
    href: '/learn/memory/city/grammar',
    icon: Layers,
  },
  {
    id: 'scenes',
    label: 'Scene Book',
    detail: 'Browse illustrated algorithm examples',
    href: '/learn/scenes',
    icon: Film,
  },
  {
    id: 'pattern-verse',
    label: 'City Cast',
    detail: 'Meet the characters who guide you through the city',
    href: '/learn/pattern-verse',
    icon: Users,
  },
  {
    id: 'alphabet',
    label: 'Memory Alphabet',
    detail: 'Choose pictures for digits and letters',
    href: '/learn/memory-alphabet',
    icon: Sparkles,
  },
  {
    id: 'rooms-studio',
    label: '3D Rooms Studio',
    detail: 'Explore interactive scenes and their clues',
    href: '/learn/rooms-studio',
    icon: Box,
  },
  {
    id: 'problem-rooms',
    label: 'Memory Rooms for coding problems',
    detail: 'Browse problems and their visual solutions',
    href: '/learn/memory-rooms',
    icon: Puzzle,
  },
  {
    id: 'job-companion-ext',
    label: 'Job Companion support',
    detail: 'Connect the browser extension to Linear Jobs and troubleshoot syncing',
    href: '/jobs/support/browser-extension',
    icon: Puzzle,
  },
] as const;

function handleLink(href: string) {
  return (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
    navigateToAppUrl(href);
  };
}

/**
 * Unified Memory System hub at `/learn/memory`: brings BigO City,
 * Memory Palaces, Memory House, and Mind Maps into one clean workflow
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
    <div className="flex h-full min-h-0 w-full flex-col overflow-y-auto bg-studio">
      <LearnClusterBar cluster="visualize" activeTab="memory-system" />
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-5 sm:px-6">
        <header className="flex flex-wrap items-end justify-between gap-4 rounded-lg border border-edge bg-panel p-5">
          <div className="max-w-2xl space-y-1.5">
            <p className="font-mono text-[11px] font-semibold tracking-wider text-accent uppercase">
              Spatial Memory Hub
            </p>
            <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
              Memory System
            </h1>
            <p className="text-xs leading-relaxed text-ink2 sm:text-sm">
              Choose a place to practice. Explore an algorithm in a scene, revisit a problem or see
              how two patterns connect.
            </p>
          </div>

          <dl className="grid grid-cols-3 gap-3 rounded-md border border-edge bg-panel2/60 px-3.5 py-2.5 text-center">
            <div>
              <dt className="text-[11px] text-ink3">City Rooms</dt>
              <dd className="font-mono text-sm font-semibold tabular-nums text-ink">
                {progress.cityVisited}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-ink3">Bookmarks</dt>
              <dd className="font-mono text-sm font-semibold tabular-nums text-ink">
                {progress.cityBookmarks}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-ink3">Palace Recall</dt>
              <dd className="font-mono text-sm font-semibold tabular-nums text-ink">
                {progress.palaceRemembered}
              </dd>
            </div>
          </dl>
        </header>

        <section aria-label="Memory System pillars" className="grid gap-3.5 md:grid-cols-2">
          {MEMORY_PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <article
                key={pillar.id}
                className="flex flex-col justify-between gap-4 rounded-lg border border-edge bg-panel p-4 transition-colors hover:border-edge-strong"
              >
                <div className="space-y-2">
                  <div className="flex items-center gap-2.5">
                    <span className="grid size-8 place-items-center rounded-md border border-edge bg-panel2 text-accent">
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="font-mono text-[10px] font-semibold tracking-wider text-ink3 uppercase">
                        {pillar.eyebrow}
                      </p>
                      <h2 className="text-base font-semibold text-ink">{pillar.title}</h2>
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed text-ink2 sm:text-sm">
                    {pillar.description}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 border-t border-edge pt-3">
                  <a
                    href={pillar.href}
                    onClick={handleLink(pillar.href)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-accent-contrast transition hover:brightness-105"
                  >
                    <span>Open {pillar.title}</span>
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </a>
                  {pillar.secondaryHref && pillar.secondaryLabel && (
                    <a
                      href={pillar.secondaryHref}
                      onClick={handleLink(pillar.secondaryHref)}
                      className="inline-flex items-center rounded-md border border-edge px-2.5 py-1.5 text-xs font-medium text-ink2 transition hover:bg-panel2 hover:text-ink"
                    >
                      {pillar.secondaryLabel}
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </section>

        <section className="rounded-lg border border-edge bg-panel p-4">
          <button
            type="button"
            aria-expanded={toolsOpen}
            onClick={() => setToolsOpen((open) => !open)}
            className="flex w-full items-center justify-between gap-2 text-start text-xs font-semibold text-ink sm:text-sm"
          >
            <span>Tools and guides</span>
            <ChevronDown
              className={`size-4 text-ink3 transition-transform ${toolsOpen ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>
          {toolsOpen && (
            <div className="mt-3.5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {COMPANION_TOOLS.map((tool) => {
                const Icon = tool.icon;
                return (
                  <a
                    key={tool.id}
                    href={tool.href}
                    onClick={handleLink(tool.href)}
                    className="flex items-start gap-2.5 rounded-md border border-edge bg-panel2/40 p-3 transition hover:border-edge-strong hover:bg-panel2"
                  >
                    <Icon className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold text-ink sm:text-sm">
                        {tool.label}
                      </span>
                      <span className="mt-0.5 block text-xs text-ink3">{tool.detail}</span>
                    </span>
                  </a>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
