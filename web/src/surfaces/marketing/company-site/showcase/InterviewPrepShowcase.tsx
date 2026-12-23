import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type RefObject,
} from 'react';
import {
  ArrowRightIcon,
  BadgeCheckIcon,
  BriefcaseIcon,
  CalendarCheckIcon,
  CheckIcon,
  CircleAlertIcon,
  FlameIcon,
  NetworkIcon,
  PauseIcon,
  PlayIcon,
  SparklesIcon,
  TimerIcon,
  VideoIcon,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { useReducedMotion } from '@/lib/utils/useReducedMotion';
import { LandingLink, LandingSectionHeader } from '@/shell/landing/LandingPrimitives';
import type { LandingViewerState } from '@/shell/landing/useLandingViewerState';
import {
  INTERVIEW_ROUNDS,
  RUBRIC_MAX,
  finalBeatFor,
  formatClock,
  type InterviewRoundId,
  type InterviewTint,
} from './interviewPrepData';
import { useRevealOnScroll } from './useStudioMotion';

const BEAT_MS = 950;
const HOLD_MS = 2800;

const TINT_CLASS: Readonly<Record<InterviewTint, string>> = {
  emerald: 'lbx-tint--emerald',
  sky: 'lbx-tint--sky',
  violet: 'lbx-tint--violet',
  amber: 'lbx-tint--amber',
  coral: 'lbx-tint--coral',
};

interface LoopPillar {
  readonly title: string;
  readonly body: string;
  readonly href: string;
  readonly icon: LucideIcon;
  readonly tint: InterviewTint;
}

function loopPillarsFor(viewer: LandingViewerState): readonly LoopPillar[] {
  const pillars: (LoopPillar | false)[] = [
    viewer.canOpenPlans && {
      title: 'Company prep plans',
      body: 'A day-by-day plan for every round in your target loop, from coding to behavioral.',
      href: '/learn/plans',
      icon: CalendarCheckIcon,
      tint: 'emerald',
    },
    viewer.canOpenInterviews && {
      title: 'Live mock interviews',
      body: 'A shared board, question bank, and clock, plus a private scorecard for your interviewer.',
      href: '/interviews',
      icon: VideoIcon,
      tint: 'violet',
    },
    viewer.canOpenTech && {
      title: 'System design reference',
      body: 'Architecture cards, stack comparisons, and the trade-offs you will be asked to defend.',
      href: '/learn/tech',
      icon: NetworkIcon,
      tint: 'sky',
    },
    viewer.canOpenDojo && {
      title: 'Recall sprints',
      body: 'Rapid-fire Dojo drills that keep every pattern sharp the week before the on-site.',
      href: '/learn/dojo',
      icon: FlameIcon,
      tint: 'coral',
    },
    viewer.canOpenCerts && {
      title: 'Verified credentials',
      body: 'Track awards you can share with recruiters once a course is complete.',
      href: '/learn/certifications',
      icon: BadgeCheckIcon,
      tint: 'amber',
    },
    viewer.canOpenJobs && {
      title: 'Pipeline to practice',
      body: 'Every round you schedule in Linear Jobs links to the practice that prepares it.',
      href: '/jobs/overview',
      icon: BriefcaseIcon,
      tint: 'emerald',
    },
  ];
  return pillars.filter((pillar): pillar is LoopPillar => Boolean(pillar));
}

function practiceLinkFor(
  id: InterviewRoundId,
  viewer: LandingViewerState,
): { label: string; href: string } {
  switch (id) {
    case 'coding':
      return { label: 'Drill coding patterns', href: '/learn/map/algorithms' };
    case 'system-design':
      return viewer.canOpenTech
        ? { label: 'Study system design', href: '/learn/tech' }
        : { label: 'Browse courses', href: '/learn/map' };
    case 'debug':
      return { label: 'Practice in Code Studio', href: '/learn/studio' };
    case 'behavioral':
      return viewer.canOpenPlans
        ? { label: 'Prep your stories', href: '/learn/plans' }
        : { label: 'Open My Learning', href: '/learn' };
  }
}

function usePlaybackVisible(ref: RefObject<HTMLElement | null>): boolean {
  const [inView, setInView] = useState(false);
  const [pageVisible, setPageVisible] = useState(true);

  useEffect(() => {
    const onVisibility = () => setPageVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(([entry]) => setInView(Boolean(entry?.isIntersecting)), {
      threshold: 0.2,
    });
    io.observe(node);
    return () => io.disconnect();
  }, [ref]);

  return inView && pageVisible;
}

function MockInterviewRoom({ viewer }: { readonly viewer: LandingViewerState }) {
  const reduced = useReducedMotion();
  const roomRef = useRef<HTMLDivElement | null>(null);
  const visible = usePlaybackVisible(roomRef);
  const [paused, setPaused] = useState(false);
  const [roundIdx, setRoundIdx] = useState(0);
  const [beat, setBeat] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(INTERVIEW_ROUNDS[0]!.minutes * 60);
  const baseId = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const round = INTERVIEW_ROUNDS[roundIdx]!;
  const finalBeat = finalBeatFor(round);
  const shownBeat = reduced ? finalBeat : beat;
  const playing = !reduced && !paused && visible;
  const practice = practiceLinkFor(round.id, viewer);
  const panelId = `${baseId}-panel`;

  useEffect(() => {
    if (!playing) return;
    const last = beat >= finalBeat;
    const id = window.setTimeout(
      () => {
        if (last) {
          const next = (roundIdx + 1) % INTERVIEW_ROUNDS.length;
          setRoundIdx(next);
          setBeat(0);
          setSecondsLeft(INTERVIEW_ROUNDS[next]!.minutes * 60);
        } else {
          setBeat((b) => b + 1);
        }
      },
      last ? HOLD_MS : BEAT_MS,
    );
    return () => window.clearTimeout(id);
  }, [playing, beat, finalBeat, roundIdx]);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(id);
  }, [playing]);

  const selectRound = (index: number) => {
    setRoundIdx(index);
    setBeat(paused ? finalBeatFor(INTERVIEW_ROUNDS[index]!) : 0);
    setSecondsLeft(INTERVIEW_ROUNDS[index]!.minutes * 60);
  };

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const count = INTERVIEW_ROUNDS.length;
    let next: number | null = null;
    if (event.key === 'ArrowRight') next = (index + 1) % count;
    else if (event.key === 'ArrowLeft') next = (index - 1 + count) % count;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = count - 1;
    if (next === null) return;
    event.preventDefault();
    selectRound(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <div
      ref={roomRef}
      className={cn('lbx-room', TINT_CLASS[round.tint], !playing && 'is-idle')}
      data-testid="interview-prep-room"
    >
      <div className="lbx-room__bar">
        <span className="lbx-room__rec" aria-hidden="true">
          <span className="lbx-room__rec-dot" />
          {playing ? 'Rec' : 'Paused'}
        </span>
        <span className="lbx-room__title">
          Mock on-site · Round {roundIdx + 1} of {INTERVIEW_ROUNDS.length}
        </span>
        <span className="lbx-room__clock" aria-hidden="true">
          <TimerIcon className="size-3.5" />
          {formatClock(secondsLeft)}
        </span>
        {reduced ? null : (
          <button
            tabIndex={0}
            type="button"
            className="lbx-room__toggle"
            aria-pressed={paused}
            aria-label={paused ? 'Play mock interview demo' : 'Pause mock interview demo'}
            onClick={() => setPaused((p) => !p)}
          >
            {paused ? (
              <PlayIcon className="size-3.5" aria-hidden="true" />
            ) : (
              <PauseIcon className="size-3.5" aria-hidden="true" />
            )}
            <span>{paused ? 'Play' : 'Pause'}</span>
          </button>
        )}
      </div>

      <div role="tablist" aria-label="Interview rounds" className="lbx-room__steps">
        {INTERVIEW_ROUNDS.map((item, index) => {
          const selected = index === roundIdx;
          const progress = selected ? shownBeat / finalBeat : index < roundIdx ? 1 : 0;
          return (
            <button
              key={item.id}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              id={`${baseId}-tab-${item.id}`}
              type="button"
              role="tab"
              tabIndex={selected ? 0 : -1}
              aria-selected={selected}
              aria-controls={panelId}
              aria-label={`${item.label}, ${item.minutes} minutes`}
              onClick={() => selectRound(index)}
              onKeyDown={(event) => onTabKeyDown(event, index)}
              className={cn(
                'lbx-step',
                TINT_CLASS[item.tint],
                selected && 'is-active',
                index < roundIdx && 'is-done',
              )}
            >
              <span className="lbx-step__head">
                <span className="lbx-step__num" aria-hidden="true">
                  {index < roundIdx ? <CheckIcon className="size-3" /> : index + 1}
                </span>
                <span className="lbx-step__label">{item.label}</span>
              </span>
              <span className="lbx-step__meta">{item.minutes} min</span>
              <span className="lbx-step__track" aria-hidden="true">
                <span
                  className="lbx-step__fill"
                  style={{ '--lbx-fill': progress } as CSSProperties}
                />
              </span>
            </button>
          );
        })}
      </div>

      <div
        id={panelId}
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-${round.id}`}
        className="lbx-room__panel"
      >
        <div key={round.id} className="lbx-room__prompt">
          <span className="lbx-room__avatar" aria-hidden="true">
            IN
          </span>
          <div className="min-w-0">
            <p className="lbx-room__prompt-label">Interviewer · {round.label} prompt</p>
            <p className="lbx-room__prompt-text">“{round.prompt}”</p>
          </div>
        </div>

        <div className="lbx-room__grid">
          <div className="lbx-room__card">
            <p className="lbx-room__card-title">Private scorecard</p>
            <ul className="lbx-rubric">
              {round.rubric.map((line, index) => (
                <li key={line.label} className="lbx-rubric__row">
                  <span className="lbx-rubric__label">{line.label}</span>
                  <span className="lbx-rubric__track" aria-hidden="true">
                    <span
                      className="lbx-rubric__fill"
                      style={
                        {
                          '--lbx-fill': shownBeat >= 1 ? line.score / RUBRIC_MAX : 0,
                          '--lbx-delay': `${index * 110}ms`,
                        } as CSSProperties
                      }
                    />
                  </span>
                  <span className="lbx-rubric__score">
                    {shownBeat >= 1 ? line.score.toFixed(1) : '–'}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="lbx-room__card">
            <p className="lbx-room__card-title">Interviewer notes</p>
            <ul className="lbx-notes">
              {round.notes.map((note, index) => (
                <li
                  key={note.text}
                  className={cn(
                    'lbx-note',
                    note.good ? 'lbx-note--good' : 'lbx-note--gap',
                    shownBeat >= index + 2 && 'is-shown',
                  )}
                >
                  {note.good ? (
                    <CheckIcon className="lbx-note__icon size-3.5" aria-hidden="true" />
                  ) : (
                    <CircleAlertIcon className="lbx-note__icon size-3.5" aria-hidden="true" />
                  )}
                  <span>{note.text}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="lbx-room__foot">
          <span className={cn('lbx-signal', shownBeat >= finalBeat && 'is-shown')}>
            <SparklesIcon className="size-3.5" aria-hidden="true" />
            {shownBeat >= finalBeat ? `Signal · ${round.signal}` : 'Scoring in progress…'}
          </span>
          <LandingLink href={practice.href} className="lb-btn lb-btn--ghost lb-btn--sm">
            <span>{practice.label}</span>
            <ArrowRightIcon className="size-3.5" aria-hidden="true" />
          </LandingLink>
        </div>
      </div>
    </div>
  );
}

export function InterviewPrepShowcase({ viewer }: { readonly viewer: LandingViewerState }) {
  const sectionReveal = useRevealOnScroll<HTMLElement>(0.1);
  const pillars = loopPillarsFor(viewer);
  const primaryHref = viewer.canOpenInterviews
    ? '/interviews'
    : viewer.canOpenPlans
      ? '/learn/plans'
      : '/learn';
  const primaryLabel = viewer.canOpenInterviews
    ? 'Start a mock interview'
    : 'Plan your interview loop';

  return (
    <section
      ref={sectionReveal.ref}
      id="interview-prep"
      data-revealed={sectionReveal.revealed ? 'true' : 'false'}
      className="lb-band lb-reveal-block lbx-interview"
      aria-labelledby="interview-prep-title"
    >
      <div className="lbx-interview__glow" aria-hidden="true" />
      <div className="lb-landing__container relative z-[1] space-y-6">
        <LandingSectionHeader
          titleId="interview-prep-title"
          eyebrow="Interview Prep · The Full Loop"
          title={
            <>
              Rehearse the whole on-site,{' '}
              <span className="lbx-gradient-text">not just the coding round</span>
            </>
          }
          subtitle="Plan every round of your target loop, run live mock interviews with a real scorecard, and keep patterns sharp with recall sprints until the day you interview."
          action={
            <LandingLink
              href={primaryHref}
              className="lb-btn lb-btn--primary lb-btn--sm lbx-btn-glow"
            >
              <VideoIcon className="size-3.5" aria-hidden="true" />
              <span>{primaryLabel}</span>
              <ArrowRightIcon className="size-3.5" aria-hidden="true" />
            </LandingLink>
          }
        />

        <div className="lbx-interview__layout">
          <MockInterviewRoom viewer={viewer} />

          {pillars.length > 0 && (
            <ul className="lbx-loop" aria-label="Interview prep tools">
              {pillars.map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <li key={pillar.title}>
                    <LandingLink
                      href={pillar.href}
                      className={cn('lbx-loop__item', TINT_CLASS[pillar.tint])}
                    >
                      <span className="lbx-loop__icon" aria-hidden="true">
                        <Icon className="size-4" />
                      </span>
                      <span className="lbx-loop__text">
                        <span className="lbx-loop__title">{pillar.title}</span>
                        <span className="lbx-loop__body">{pillar.body}</span>
                      </span>
                      <ArrowRightIcon className="lbx-loop__arrow size-4" aria-hidden="true" />
                    </LandingLink>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
