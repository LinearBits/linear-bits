/**
 * Prep · Plan — the run of show and the question bank in one card. A narrow
 * card tabs between them; a wide one (a focused lane, a big screen) shows both
 * side by side.
 */
import { rovingKeyDown } from '@/lib/utils/rovingFocus';
import { useEffect, useRef, useState } from 'react';
import { HelpCircleIcon, ListOrderedIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { countLabel } from '@/lib/utils/plural';
import { usePrepConfig } from '@/store/interview/prepDraftStore';
import { AgendaSection } from './PrepAgendaPanel';
import { QuestionsSection } from './PrepQuestionsPanel';
import { PrepPanelShell, useElementWidth } from './prepUi';

type PlanTab = 'prep-agenda' | 'prep-questions';

/** Below this the two sections share one column and tab. */
const SPLIT_MIN_W = 600;

export function PrepPlanBody() {
  const config = usePrepConfig();
  const ref = useRef<HTMLDivElement>(null);
  const width = useElementWidth(ref);
  const split = width >= SPLIT_MIN_W;
  const [tab, setTab] = useState<PlanTab>('prep-agenda');
  const agenda = config.brief.agenda;
  const minutes = agenda.reduce((sum, item) => sum + item.minutes, 0);
  const enough = config.questions.length >= 3;

  // Readiness chips and JD autofill deep-link to a section: show its tab
  // before the focus request lands.
  useEffect(() => {
    const onFocus = (event: Event) => {
      const kind = (event as CustomEvent<{ kind?: string }>).detail?.kind;
      if (kind === 'prep-agenda' || kind === 'prep-questions') setTab(kind);
    };
    window.addEventListener('studio-focus-prep', onFocus);
    return () => window.removeEventListener('studio-focus-prep', onFocus);
  }, []);

  const tabs: { id: PlanTab; label: string; count: number; icon: typeof ListOrderedIcon }[] = [
    { id: 'prep-agenda', label: 'Run of show', count: agenda.length, icon: ListOrderedIcon },
    {
      id: 'prep-questions',
      label: 'Questions',
      count: config.questions.length,
      icon: HelpCircleIcon,
    },
  ];

  return (
    <PrepPanelShell
      kind="prep-agenda"
      lamp={{
        done: enough,
        hint: enough
          ? `${countLabel(agenda.length, 'section')} · ${minutes}m · ${countLabel(config.questions.length, 'question')}`
          : `Only ${countLabel(config.questions.length, 'question')} — aim for 3+`,
      }}
    >
      <div ref={ref} className="flex min-h-0 flex-col gap-2">
        {split ? (
          <div className="prep-plan__split">
            <AgendaSection />
            <QuestionsSection />
          </div>
        ) : (
          <>
            <div
              role="tablist"
              aria-label="Plan sections"
              onKeyDown={(event) =>
                rovingKeyDown(event, '[role="tab"]', { orientation: 'horizontal' })
              }
              className="prep-plan__tabs nodrag"
            >
              {tabs.map(({ id, label, count, icon: Icon }) => (
                <button
                  tabIndex={tab === id ? 0 : -1}
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  onClick={() => setTab(id)}
                  className={cn('prep-plan__tab', chromeText.xs)}
                >
                  <Icon className="h-3 w-3" aria-hidden />
                  {label}
                  <span className="prep-plan__count">{count}</span>
                </button>
              ))}
            </div>
            {tab === 'prep-agenda' ? <AgendaSection hideTitle /> : <QuestionsSection hideTitle />}
          </>
        )}
      </div>
    </PrepPanelShell>
  );
}
