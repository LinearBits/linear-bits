import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ChevronRightIcon, MinusIcon, PlusIcon, ZapIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { Notice } from '@linearbits/design/components';
import { getCategoriesForTrack, getContentTracks } from '@/content/taxonomy';
import { COURSE_GROUP_ORDER } from '@/content/courseGrouping';
import { SESSION_BUDGET_MAX, SESSION_BUDGET_MIN } from '@/domain/learn/sessionGenerator';
import { studioChrome } from '@/shell/studioChrome';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { PlanArt } from '../planArt';
import { SessionPreview } from './SessionPreview';
import {
  SESSION_BUDGET_PRESETS,
  SESSION_BUDGET_STEP,
  useSessionBuilder,
  type SessionBuilderCallbacks,
} from './useSessionBuilder';

/**
 * "Today's session" hero: budget + optional focus in, generated draft out.
 * The page owns navigation — it passes `onStartRun`/`onPlanCreated` and wires
 * them into the existing plan start/open flows.
 */
export function SessionBuilder({ onPlanCreated, onStartRun }: SessionBuilderCallbacks) {
  // A saved session is a plan in this browser for guests and Free accounts, so
  // Save carries no Pro lock; it waits only on an unsettled identity.
  const { canSave } = usePersonalizationAccess();
  const session = useSessionBuilder({
    ...(onPlanCreated ? { onPlanCreated } : {}),
    ...(onStartRun ? { onStartRun } : {}),
  });
  const {
    phase,
    budget,
    setBudget,
    focus,
    toggleFocus,
    clearFocus,
    draft,
    error,
    errorKind,
    source,
  } = session;

  const [focusOpen, setFocusOpen] = useState(false);
  const presetRefs = useRef<Array<HTMLButtonElement | null>>([]);
  // Only offer focus chips the generator actually accepts — categories outside
  // COURSE_GROUP_ORDER are dropped as 'focus_unknown', so never advertise them.
  const acceptedFocus = useMemo(() => new Set(COURSE_GROUP_ORDER), []);

  const busy = phase === 'generating' || phase === 'saving';
  const artId = budget < 45 ? 'session-sprint' : 'session-hour';
  const presetIndex = SESSION_BUDGET_PRESETS.findIndex((preset) => preset === budget);
  const showPreview = (phase === 'preview' || phase === 'saving') && draft != null;

  const handleBudgetKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    const delta =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? -1
          : 0;
    if (delta === 0) return;
    event.preventDefault();
    const count = SESSION_BUDGET_PRESETS.length;
    const next = ((presetIndex >= 0 ? presetIndex : 0) + delta + count) % count;
    const preset = SESSION_BUDGET_PRESETS[next];
    if (preset !== undefined) {
      setBudget(preset);
      presetRefs.current[next]?.focus();
    }
  };

  return (
    <section className="plans-hub__session studio-surface-card" aria-label="Build today's session">
      <div className="studio-surface-card__head">
        <div>
          <span className={studioChrome.metaLabel}>daily training</span>
          <h2>Today&rsquo;s session</h2>
        </div>
      </div>
      {/* Cinematic strip — the only animated PlanArt on the page */}
      <div className="plans-hub__hero-art">
        <PlanArt
          key={artId}
          artId={artId}
          fit="contain"
          className="absolute inset-0 h-full w-full motion-safe:animate-[browse-rail-rise_200ms_ease]"
        />
      </div>

      <div className="studio-surface-card__body">
        <p className={cn('text-ink3', chromeText.sm)}>
          Pick a time budget — we&rsquo;ll assemble a focused set from your progress.
        </p>

        {showPreview && draft ? (
          draft.items.length === 0 ? (
            <Notice
              badge="Empty"
              badgeTone="default"
              title="Not enough problems for this budget"
              description="Lower the budget or clear focus to widen the pool."
              actions={
                <button
                  tabIndex={0}
                  type="button"
                  onClick={session.reset}
                  className="rounded-xl border border-edge px-3 py-1.5 text-sm font-medium text-ink2 transition hover:bg-panel2"
                >
                  Adjust
                </button>
              }
            />
          ) : (
            <SessionPreview
              draft={draft}
              source={source}
              busy={phase === 'saving'}
              saveError={errorKind === 'save' ? error : null}
              onStartNow={() => void session.startNow()}
              onSaveAsPlan={() => {
                if (canSave) void session.saveAsPlan();
              }}
              onShuffle={() => void session.regenerate()}
              onAdjust={session.reset}
            />
          )
        ) : (
          <>
            {/* Budget presets */}
            <div className="flex flex-wrap items-center gap-2">
              <div
                role="radiogroup"
                aria-label="Time budget"
                className="flex flex-wrap items-center gap-2"
                onKeyDown={handleBudgetKeys}
              >
                {SESSION_BUDGET_PRESETS.map((preset, index) => (
                  <button
                    key={preset}
                    ref={(el) => {
                      presetRefs.current[index] = el;
                    }}
                    type="button"
                    role="radio"
                    aria-checked={budget === preset}
                    tabIndex={budget === preset || (presetIndex === -1 && index === 0) ? 0 : -1}
                    disabled={busy}
                    onClick={() => setBudget(preset)}
                    className={cn(
                      'rounded-full px-3 py-1.5 font-mono text-sm tabular-nums transition disabled:opacity-50',
                      budget === preset
                        ? 'bg-accent font-semibold text-[var(--accent-contrast)] shadow-theme-sm'
                        : 'border border-edge bg-panel2 text-ink2 hover:border-accent/50 hover:text-ink',
                    )}
                  >
                    {preset} min
                  </button>
                ))}
              </div>

              {/* 5-minute stepper for in-between budgets */}
              <div className="inline-flex items-center gap-1 rounded-full border border-edge bg-panel2 px-1 py-0.5">
                <button
                  tabIndex={0}
                  type="button"
                  aria-label="Decrease budget by 5 minutes"
                  disabled={busy || budget <= SESSION_BUDGET_MIN}
                  onClick={() => setBudget(budget - SESSION_BUDGET_STEP)}
                  className="grid h-6 w-6 place-items-center rounded-full text-ink3 transition hover:bg-panel hover:text-ink disabled:opacity-40"
                >
                  <MinusIcon className="h-3.5 w-3.5" />
                </button>
                <span
                  className="min-w-[3.5rem] text-center font-mono text-sm tabular-nums text-ink"
                  aria-live="polite"
                >
                  {budget} min
                </span>
                <button
                  tabIndex={0}
                  type="button"
                  aria-label="Increase budget by 5 minutes"
                  disabled={busy || budget >= SESSION_BUDGET_MAX}
                  onClick={() => setBudget(budget + SESSION_BUDGET_STEP)}
                  className="grid h-6 w-6 place-items-center rounded-full text-ink3 transition hover:bg-panel hover:text-ink disabled:opacity-40"
                >
                  <PlusIcon className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Focus disclosure */}
            <div>
              <button
                tabIndex={0}
                type="button"
                aria-expanded={focusOpen}
                onClick={() => setFocusOpen((open) => !open)}
                className={studioChrome.sectionTrigger}
              >
                <ChevronRightIcon
                  className={cn('h-3.5 w-3.5 transition-transform', focusOpen && 'rotate-90')}
                />
                Focus (optional)
                {focus.length > 0 && (
                  <span className="font-mono tabular-nums text-accent">· {focus.length}</span>
                )}
              </button>
              {focusOpen && (
                <div className="mt-2 flex flex-col gap-3">
                  {getContentTracks().map((track) => {
                    const categories = getCategoriesForTrack(track.id).filter((category) =>
                      acceptedFocus.has(category.id),
                    );
                    if (categories.length === 0) return null;
                    return (
                      <div key={track.id}>
                        <span className={studioChrome.metaLabel}>{track.title}</span>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {categories.map((category) => (
                            <button
                              tabIndex={busy ? -1 : 0}
                              key={category.id}
                              type="button"
                              aria-pressed={focus.includes(category.id)}
                              disabled={busy}
                              onClick={() => toggleFocus(category.id)}
                              className={cn(
                                'rounded-full px-2.5 py-1 text-[length:var(--fs-2xs)] font-medium transition disabled:opacity-50',
                                focus.includes(category.id)
                                  ? 'bg-accentbg text-accent ring-1 ring-accent/40'
                                  : 'border border-edge bg-panel2 text-ink3 hover:border-accent/50 hover:text-ink',
                              )}
                            >
                              {category.title}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                  {focus.length > 0 && (
                    <button
                      tabIndex={busy ? -1 : 0}
                      type="button"
                      onClick={clearFocus}
                      disabled={busy}
                      className="self-start rounded-full px-2.5 py-1 text-[length:var(--fs-2xs)] font-medium text-ink3 transition hover:bg-panel2 hover:text-ink disabled:opacity-50"
                    >
                      Clear
                    </button>
                  )}
                </div>
              )}
            </div>

            {phase === 'error' && (
              <Notice
                badge="Error"
                badgeTone="warning"
                title="Couldn't build your session"
                description={
                  <>
                    {error}
                    {source === 'local' && (
                      <span className="mt-1 block">Generated on this device.</span>
                    )}
                  </>
                }
                actions={
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => void session.generate()}
                    className="rounded-xl border border-edge px-3 py-1.5 text-sm font-medium text-ink2 transition hover:bg-panel2"
                  >
                    Retry
                  </button>
                }
              />
            )}

            {phase === 'generating' && (
              <div className="flex flex-col gap-1.5" aria-hidden>
                {[0, 1, 2].map((row) => (
                  <div
                    key={row}
                    className="plan-art-skeleton h-10 rounded-xl"
                    style={{ minHeight: '2.5rem' }}
                  />
                ))}
              </div>
            )}

            <button
              tabIndex={busy ? -1 : 0}
              type="button"
              onClick={() => void session.generate()}
              disabled={busy}
              className="inline-flex w-fit items-center gap-1.5 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-[var(--accent-contrast)] shadow-theme-sm transition hover:opacity-90 disabled:opacity-50"
            >
              <ZapIcon className="h-4 w-4" />
              {phase === 'generating' ? 'Building…' : 'Build my session'}
            </button>
          </>
        )}
      </div>
    </section>
  );
}
