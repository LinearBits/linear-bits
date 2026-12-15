import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowRight, Brain, BriefcaseBusiness, CheckCircle2, Code2, Layers } from 'lucide-react';
import { useFeatureGate } from '@/platform/config/useSiteConfigFeatures';
import { cn } from '@/lib/utils/cn';
import { newTabProps } from '@/surfaces/marketing/company-site/lib/serviceHref';
import { useSession } from '@/surfaces/marketing/company-site/shell/SessionProvider';

type PreviewTabId = 'study' | 'dsa' | 'career';

interface PreviewTab {
  readonly id: PreviewTabId;
  readonly label: string;
  readonly stat: string;
  readonly headline: string;
  readonly summary: string;
  readonly routePath: string;
  readonly ctaLabel: string;
  readonly icon: typeof Code2;
  readonly items: readonly { readonly title: string; readonly detail: string }[];
}

const COURSES_PREVIEW: PreviewTab = {
  id: 'study',
  label: 'Courses',
  stat: 'LinearBits Learn',
  headline: 'What will you need to explain in the interview?',
  summary:
    'Pick a course that matches the role. Start with one topic, work through an example, then test your understanding.',
  routePath: '/learn/map',
  ctaLabel: 'Browse courses',
  icon: Layers,
  items: [
    { title: 'Data structures', detail: 'Choose between arrays, hash tables, and trees.' },
    { title: 'Algorithms', detail: 'Trace a search and explain its running time.' },
    { title: 'System design', detail: 'Compare ways to store and retrieve data.' },
  ],
};

const FULL_STACK_PREVIEW: PreviewTab = {
  id: 'study',
  label: 'Full stack',
  stat: 'Full-Stack Hub',
  headline: 'Practice explaining your technical choices',
  summary:
    'Choose a role, review the technologies it uses, and practice answering short interview questions.',
  routePath: '/learn/tech',
  ctaLabel: 'Open Full-Stack Hub',
  icon: Layers,
  items: [
    { title: 'Front end', detail: 'Review React, TypeScript, and browser behavior.' },
    { title: 'Back end', detail: 'Explore APIs, authentication, and message queues.' },
    { title: 'Architecture', detail: 'Compare technologies and explain the trade-offs.' },
  ],
};

const CODING_PREVIEW: PreviewTab = {
  id: 'dsa',
  label: 'Coding',
  stat: 'LinearBits Learn',
  headline: 'Can you solve it again without notes?',
  summary:
    'Try a problem in Code Studio. Use a Memory Room to see how the algorithm works, then reconstruct the solution on your own.',
  routePath: '/learn/studio',
  ctaLabel: 'Open Code Studio',
  icon: Brain,
  items: [
    { title: 'Recognize the pattern', detail: 'See when to use two pointers or a sliding window.' },
    { title: 'Trace the solution', detail: 'Follow the values as each step runs.' },
    { title: 'Write the code', detail: 'Test your solution and explain its complexity.' },
  ],
};

const JOBS_PREVIEW: PreviewTab = {
  id: 'career',
  label: 'Jobs',
  stat: 'Linear Jobs',
  headline: 'Keep track of each application',
  summary:
    'Save roles you want to pursue, tailor your materials, and follow each application from the first conversation to the final decision.',
  routePath: '/jobs',
  ctaLabel: 'Open Linear Jobs',
  icon: BriefcaseBusiness,
  items: [
    { title: 'Job search', detail: 'Find openings that match your skills.' },
    { title: 'Résumés and cover letters', detail: 'Highlight experience relevant to each role.' },
    { title: 'Pipeline', detail: 'Track applications and upcoming interviews.' },
  ],
};

export function HeroTrackPreview() {
  const gate = useFeatureGate();
  const tabs = [
    gate(['tech']) ? FULL_STACK_PREVIEW : COURSES_PREVIEW,
    CODING_PREVIEW,
    JOBS_PREVIEW,
  ];
  const [activeTab, setActiveTab] = useState<PreviewTabId>('study');
  const { appUrl } = useSession();
  const baseId = useId();
  const tabRefs = useRef<Partial<Record<PreviewTabId, HTMLButtonElement | null>>>({});
  const tab = tabs.find((t) => t.id === activeTab) ?? tabs[0]!;
  const Icon = tab.icon;
  const targetHref = appUrl(tab.routePath);
  const tabId = (id: PreviewTabId) => `${baseId}-tab-${id}`;
  const panelId = (id: PreviewTabId) => `${baseId}-panel-${id}`;

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = tabs.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const nextTab = tabs[nextIndex]!;
    setActiveTab(nextTab.id);
    tabRefs.current[nextTab.id]?.focus();
  };

  return (
    <div
      className="glass blueprint relative overflow-hidden rounded-panel p-5 shadow-glass sm:p-6"
      data-testid="hero-track-preview"
    >
      <div className="relative z-10 flex flex-col gap-4">
        <div
          className="grid grid-cols-3 gap-1.5 rounded-xl border border-edge bg-bg/60 p-1"
          role="tablist"
          aria-label="Tech Prep previews"
        >
          {tabs.map((item, index) => {
            const selected = item.id === tab.id;
            return (
              <button
                key={item.id}
                ref={(el) => {
                  tabRefs.current[item.id] = el;
                }}
                id={tabId(item.id)}
                type="button"
                role="tab"
                tabIndex={selected ? 0 : -1}
                aria-selected={selected}
                aria-controls={panelId(item.id)}
                onClick={() => setActiveTab(item.id)}
                onKeyDown={(event) => onTabKeyDown(event, index)}
                className={cn(
                  'rounded-lg px-2.5 py-2 text-xs font-medium transition-colors',
                  selected
                    ? 'bg-accent/20 text-accent shadow-sm ring-1 ring-accent/40'
                    : 'text-ink2 hover:text-ink',
                )}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div
          id={panelId(tab.id)}
          role="tabpanel"
          aria-labelledby={tabId(tab.id)}
          className="space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-accent/35 bg-accent/15 text-accent">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="font-brand text-co-2xs uppercase tracking-widest text-accent">
                  {tab.stat}
                </p>
                <h2 className="mt-0.5 text-base font-bold leading-snug text-ink">{tab.headline}</h2>
              </div>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-ink2 sm:text-sm">{tab.summary}</p>

          <ul className="space-y-2">
            {tab.items.map((entry) => (
              <li
                key={entry.title}
                className="flex items-start gap-2.5 rounded-xl border border-edge bg-bg/45 px-3 py-2.5"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-ink">{entry.title}</div>
                  <div className="text-xs text-ink2">{entry.detail}</div>
                </div>
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-edge pt-3">
            <a
              href={targetHref}
              {...newTabProps(targetHref)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline"
            >
              {tab.ctaLabel}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <a
              href={appUrl('/erp')}
              {...newTabProps(appUrl('/erp'))}
              className="text-xs text-ink3 transition-colors hover:text-ink2"
            >
              Explore Linear ERP →
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
