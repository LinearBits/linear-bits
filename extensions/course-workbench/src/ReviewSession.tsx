import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ExternalLinkIcon, EyeIcon, LightbulbIcon, RotateCcwIcon } from 'lucide-react';
import { usePlatformHost } from '@linearbits/sdk';
import { Badge, Button, EmptyState, Meter, SuccessCheck } from '@linearbits/sdk/ui';
import { usePageKeys } from './controls';
import { countOf, formatNumber } from './format';
import {
  BOX_INTERVAL_DAYS,
  buildQueue,
  dayNumber,
  mergeLogs,
  pruneLog,
  readLog,
  sameLog,
  schedule,
  serializeLog,
  type Grade,
  type ReviewLog,
} from './spacedRepetition';
import { StudyText } from './studyUi';

export interface StudyCard {
  readonly id: string;
  readonly front: string;
  readonly back: string;
  readonly hint?: string | undefined;
  readonly tags: readonly string[];
  readonly link?: { readonly path: string; readonly label: string } | undefined;
}

const days = (count: number) => countOf(count, 'day');

const KBD =
  'inline-grid min-w-[1.25rem] place-items-center rounded border border-b-2 border-edge bg-panel2 px-1 py-px font-mono text-[12px] font-medium leading-tight text-ink2';

/** The review keys, beside the buttons they press (the buttons carry them as aria-keyshortcuts). */
function KeyHint({ revealed, canHint }: { readonly revealed: boolean; readonly canHint: boolean }) {
  const keys: readonly (readonly [string, string])[] = revealed
    ? [
        ['1', 'Again'],
        ['2', 'Good'],
        ['3', 'Easy'],
      ]
    : canHint
      ? [
          ['Space', 'Show answer'],
          ['H', 'Hint'],
        ]
      : [['Space', 'Show answer']];
  return (
    <p
      aria-hidden="true"
      className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink3"
    >
      {keys.map(([key, action]) => (
        <span key={key} className="inline-flex items-center gap-1.5">
          <kbd className={KBD}>{key}</kbd>
          <span>{action}</span>
        </span>
      ))}
    </p>
  );
}

export function ReviewSession({
  storageKey,
  cards,
  showStats,
  keys,
}: {
  readonly storageKey: string;
  readonly cards: readonly StudyCard[];
  readonly showStats: boolean;
  /** Space shows the answer and 1, 2, 3 grade it: on the module page, not in drawers or panels. */
  readonly keys: boolean;
}) {
  const host = usePlatformHost();
  const { state } = host;
  const ids = useMemo(() => cards.map((card) => card.id), [cards]);
  const byId = useMemo(() => new Map(cards.map((card) => [card.id, card])), [cards]);
  const [day, setDay] = useState(dayNumber);
  const [log, setLog] = useState<ReviewLog>(() =>
    readLog(state.getLocal<unknown>(storageKey, null)),
  );
  const [queue, setQueue] = useState<readonly string[]>(() => buildQueue(ids, log, day));
  const [reviewed, setReviewed] = useState(0);
  const [missed, setMissed] = useState<ReadonlySet<string>>(() => new Set());
  const [revealed, setRevealed] = useState(false);
  const [hinted, setHinted] = useState(false);
  const answerId = useId();
  const started = useRef(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const showRef = useRef<HTMLButtonElement>(null);
  const goodRef = useRef<HTMLButtonElement>(null);
  const doneRef = useRef<HTMLDivElement>(null);
  /** Where focus goes once a step has removed the button that had it. */
  const nextFocus = useRef<'show' | 'good' | null>(null);

  useEffect(() => {
    const target = nextFocus.current;
    if (!target) return;
    nextFocus.current = null;
    ((target === 'good' ? goodRef : showRef).current ?? doneRef.current)?.focus();
  });

  const keepFocus = (target: 'show' | 'good') => {
    if (rootRef.current?.contains(document.activeElement)) nextFocus.current = target;
  };

  useEffect(
    () =>
      state.hydrate<unknown>(storageKey, (remote) => {
        const remoteLog = readLog(remote);
        const merged = mergeLogs(readLog(state.getLocal<unknown>(storageKey, null)), remoteLog);
        const stored = serializeLog(merged);
        state.setLocal(storageKey, stored);
        if (!sameLog(merged, remoteLog)) state.scheduleWrite(storageKey, stored);
        setLog(merged);
        if (!started.current) setQueue(buildQueue(ids, merged, day));
      }),
    [state, storageKey, ids, day],
  );

  // A tab left open overnight comes back to today's cards.
  useEffect(() => {
    const refresh = () => setDay(dayNumber());
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, []);

  const current = queue[0] === undefined ? undefined : byId.get(queue[0]);
  const { studied, due, nextDue, boxCounts } = useMemo(() => {
    const boxes = [0, 0, 0, 0, 0, 0];
    let seen = 0;
    let dueNow = 0;
    let earliest = Infinity;
    for (const id of ids) {
      const entry = log[id];
      if (!entry) continue;
      seen += 1;
      boxes[entry[0]] = (boxes[entry[0]] ?? 0) + 1;
      if (entry[1] <= day) dueNow += 1;
      if (entry[1] < earliest) earliest = entry[1];
    }
    return { studied: seen, due: dueNow, nextDue: earliest, boxCounts: boxes };
  }, [ids, log, day]);

  const reveal = () => {
    keepFocus('good');
    setRevealed(true);
  };

  const showHint = () => {
    keepFocus('show');
    setHinted(true);
  };

  const deferCard = () => {
    if (!current || queue.length < 2) return;
    keepFocus('show');
    started.current = true;
    setQueue([...queue.slice(1), current.id]);
    setHinted(false);
  };

  const startSession = (next: readonly string[]) => {
    keepFocus('show');
    started.current = true;
    setQueue(next);
    setReviewed(0);
    setMissed(new Set());
  };

  const grade = (result: Grade) => {
    if (!current) return;
    const today = dayNumber();
    setDay(today);
    keepFocus('show');
    started.current = true;
    const next = pruneLog(
      { ...log, [current.id]: schedule(log[current.id], result, today, Date.now()) },
      new Set(ids),
    );
    setLog(next);
    const stored = serializeLog(next);
    state.setLocal(storageKey, stored);
    state.scheduleWrite(storageKey, stored);
    setQueue(result === 'again' ? [...queue.slice(1), current.id] : queue.slice(1));
    if (result === 'again') setMissed((previous) => new Set(previous).add(current.id));
    else setReviewed(reviewed + 1);
    setRevealed(false);
    setHinted(false);
  };

  usePageKeys(
    {
      ' ': () => (current && !revealed ? reveal() : false),
      h: () => (current?.hint && !revealed && !hinted ? showHint() : false),
      '1': () => (current && revealed ? grade('again') : false),
      '2': () => (current && revealed ? grade('good') : false),
      '3': () => (current && revealed ? grade('easy') : false),
    },
    keys,
  );

  const gradeLabel = (result: Grade) => {
    const interval = BOX_INTERVAL_DAYS[schedule(log[current?.id ?? ''], result, day)[0]] ?? 0;
    return interval ? days(interval) : 'today';
  };

  const unseen = ids.length - studied;
  const sessionTotal = Math.max(1, reviewed + queue.length);
  const progressPct = Math.round((reviewed / sessionTotal) * 100);
  const currentEntry = current ? log[current.id] : undefined;
  const currentBox = currentEntry?.[0];
  const link = current?.link;

  return (
    <div ref={rootRef} className="mx-auto flex w-full max-w-3xl flex-col gap-5 py-1">
      {showStats ? (
        <div className="flex flex-col gap-3 rounded-xl border border-edge/70 bg-panel2/25 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5 tabular-nums">
              <Badge tone="accent">{`${formatNumber(queue.length)} left in this session`}</Badge>
              <Badge>{`${formatNumber(due)} due`}</Badge>
              <Badge>{`${formatNumber(unseen)} new`}</Badge>
              <Badge tone="good">
                {`${formatNumber(studied)} of ${formatNumber(ids.length)} studied`}
              </Badge>
            </div>
            <span className="font-mono text-xs font-medium tabular-nums text-ink2">
              {progressPct}%
            </span>
          </div>
          <Meter value={reviewed} max={sessionTotal} label="Session progress" />
          {ids.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[12px] text-ink3">
              <div className="flex flex-wrap items-center gap-2.5 tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-ink3/55" aria-hidden="true" />
                  New {formatNumber(unseen)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-warn" aria-hidden="true" />
                  Learning {formatNumber((boxCounts[0] ?? 0) + (boxCounts[1] ?? 0))}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-[var(--accent)]" aria-hidden="true" />
                  Reviewing {formatNumber((boxCounts[2] ?? 0) + (boxCounts[3] ?? 0))}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-good" aria-hidden="true" />
                  Mastered {formatNumber((boxCounts[4] ?? 0) + (boxCounts[5] ?? 0))}
                </span>
              </div>
              <div
                role="img"
                aria-label="Deck mastery distribution"
                className="flex h-1.5 w-28 overflow-hidden rounded-full bg-panel2"
              >
                {unseen > 0 ? (
                  <div
                    className="h-full bg-ink3/35"
                    style={{ width: `${(unseen / ids.length) * 100}%` }}
                  />
                ) : null}
                {(boxCounts[0] ?? 0) + (boxCounts[1] ?? 0) > 0 ? (
                  <div
                    className="h-full bg-warn"
                    style={{
                      width: `${(((boxCounts[0] ?? 0) + (boxCounts[1] ?? 0)) / ids.length) * 100}%`,
                    }}
                  />
                ) : null}
                {(boxCounts[2] ?? 0) + (boxCounts[3] ?? 0) > 0 ? (
                  <div
                    className="h-full bg-[var(--accent)]"
                    style={{
                      width: `${(((boxCounts[2] ?? 0) + (boxCounts[3] ?? 0)) / ids.length) * 100}%`,
                    }}
                  />
                ) : null}
                {(boxCounts[4] ?? 0) + (boxCounts[5] ?? 0) > 0 ? (
                  <div
                    className="h-full bg-good"
                    style={{
                      width: `${(((boxCounts[4] ?? 0) + (boxCounts[5] ?? 0)) / ids.length) * 100}%`,
                    }}
                  />
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {current ? (
        <div className="relative pb-2">
          {/* Subtle physical deck stack depth cue */}
          {queue.length > 2 ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-4 bottom-0 h-5 rounded-2xl border border-edge/45 bg-panel2/30"
            />
          ) : null}
          {queue.length > 1 ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-2 bottom-1 h-5 rounded-2xl border border-edge/65 bg-panel2/50"
            />
          ) : null}

          <article className="relative flex min-h-[16rem] flex-col rounded-2xl border border-edge bg-panel shadow-sm">
            {/* Card meta bar */}
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-edge/60 px-5 py-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {[...new Set(current.tags.filter(Boolean))].map((tag) => (
                  <Badge key={tag}>{tag}</Badge>
                ))}
              </div>
              <span className="text-[12px] font-medium tabular-nums text-ink3">
                {currentBox !== undefined
                  ? `Box ${currentBox} · ${BOX_INTERVAL_DAYS[currentBox] ?? 0}d`
                  : 'New card'}
              </span>
            </header>

            {/* Prompt & revealed answer */}
            <div className="flex flex-1 flex-col justify-center gap-4 px-5 py-6 sm:px-7 sm:py-8">
              <p className="max-w-[60ch] text-balance text-base font-medium leading-relaxed tracking-[-0.01em] text-ink sm:text-[1.15rem]">
                <StudyText text={current.front} />
              </p>

              {hinted && current.hint ? (
                <div className="flex items-start gap-2 rounded-xl border border-warn/35 bg-[var(--tint-amber-bg,var(--warnbg))] px-3.5 py-2.5 text-xs leading-relaxed text-ink">
                  <LightbulbIcon
                    className="mt-0.5 size-3.5 shrink-0 text-warn"
                    aria-hidden="true"
                  />
                  <p className="min-w-0">
                    <span className="font-semibold text-warn">Hint: </span>
                    <StudyText text={current.hint} />
                  </p>
                </div>
              ) : null}

              {revealed ? (
                <div className="flex flex-col gap-1.5 border-t border-edge/70 pt-4">
                  <p className="text-[12px] font-semibold text-[var(--accent)]">Answer</p>
                  <div id={answerId} className="max-w-[64ch] text-[14px] leading-relaxed text-ink2">
                    <StudyText text={current.back} />
                  </div>
                </div>
              ) : null}
            </div>

            {/* Action dock */}
            <footer className="flex flex-col gap-2.5 border-t border-edge/60 bg-panel2/25 px-5 py-3.5 sm:px-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {revealed ? (
                    <>
                      <Button
                        key="again"
                        variant="danger"
                        aria-keyshortcuts={keys ? '1' : undefined}
                        onClick={() => grade('again')}
                      >
                        Again
                      </Button>
                      <Button
                        key="good"
                        ref={goodRef}
                        aria-describedby={answerId}
                        variant="ghost"
                        aria-keyshortcuts={keys ? '2' : undefined}
                        onClick={() => grade('good')}
                      >
                        Good · {gradeLabel('good')}
                      </Button>
                      <Button
                        key="easy"
                        variant="primary"
                        aria-keyshortcuts={keys ? '3' : undefined}
                        onClick={() => grade('easy')}
                      >
                        Easy · {gradeLabel('easy')}
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        key="show"
                        ref={showRef}
                        variant="primary"
                        aria-keyshortcuts={keys ? 'Space' : undefined}
                        onClick={reveal}
                      >
                        <EyeIcon className="size-3.5" aria-hidden="true" />
                        Show answer
                      </Button>
                      {current.hint && !hinted ? (
                        <Button
                          key="hint"
                          variant="ghost"
                          aria-keyshortcuts={keys ? 'h' : undefined}
                          onClick={showHint}
                        >
                          <LightbulbIcon className="size-3.5 text-warn" aria-hidden="true" />
                          Hint
                        </Button>
                      ) : null}
                      {queue.length > 1 ? (
                        <Button key="defer" variant="quiet" onClick={deferCard}>
                          Review later
                        </Button>
                      ) : null}
                    </>
                  )}
                </div>

                {link ? (
                  <Button variant="quiet" size="sm" onClick={() => host.navigate(link.path)}>
                    <ExternalLinkIcon className="size-3.5" aria-hidden="true" />
                    {link.label}
                  </Button>
                ) : null}
              </div>

              {keys ? (
                <KeyHint revealed={revealed} canHint={Boolean(current.hint && !hinted)} />
              ) : null}
            </footer>
          </article>
        </div>
      ) : (
        <div
          ref={doneRef}
          tabIndex={-1}
          className="rounded-2xl border border-edge bg-panel2/20 p-6 outline-none"
        >
          <EmptyState
            icon={reviewed > 0 ? <SuccessCheck size={32} /> : undefined}
            title={reviewed ? 'Session complete' : 'Nothing due right now'}
            hint={
              Number.isFinite(nextDue)
                ? nextDue <= day
                  ? 'Some cards are due again today.'
                  : `Next review in ${days(nextDue - day)}.`
                : 'No cards studied yet.'
            }
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {missed.size > 0 ? (
                  <Button onClick={() => startSession([...missed])}>
                    Review missed ({missed.size})
                  </Button>
                ) : null}
                {unseen > 0 || due > 0 ? (
                  <Button variant="primary" onClick={() => startSession(buildQueue(ids, log, day))}>
                    {due > 0 ? 'Review due cards' : 'Study new cards'}
                  </Button>
                ) : ids.length > 0 ? (
                  <Button variant="ghost" onClick={() => startSession([...ids])}>
                    <RotateCcwIcon className="size-3.5" aria-hidden="true" />
                    Practice all cards anyway
                  </Button>
                ) : null}
              </div>
            }
          />
        </div>
      )}
    </div>
  );
}
