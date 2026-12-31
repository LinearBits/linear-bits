import { useEffect, useRef, useState } from 'react';
import {
  ArrowRightIcon,
  BrainIcon,
  ClapperboardIcon,
  Code2Icon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  SparklesIcon,
  StepForwardIcon,
} from 'lucide-react';
import { ArrayRow, QueueTape, TreeBoard } from '@linear-anim/runtime/board';
import { cn } from '@/lib/utils/cn';
import {
  LandingFeedbackBadge,
  LandingLink,
  LandingSegmentedTabs,
} from '@/shell/landing/LandingPrimitives';
import { HighlightedCodeLine } from '@/shell/landing/LandingCode';
import { useSpotlightGlow, useTiltPlate } from './useStudioMotion';
import {
  TRIPTYCH_LANG_LABELS,
  TRIPTYCH_PATTERNS,
  type TriptychCodeLang,
  type TriptychPatternId,
} from './triptychData';
import type { LandingViewerState } from '@/shell/landing/useLandingViewerState';

const PATTERN_TABS = TRIPTYCH_PATTERNS.map((p) => ({
  id: p.id,
  label: p.tabLabel,
}));

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function HeroTriptychStage({
  viewer,
  twoSumRecallHref,
  onStartFreeRoom,
}: {
  readonly viewer: LandingViewerState;
  readonly twoSumRecallHref?: ((result: 'correct' | 'wrong') => string) | undefined;
  readonly onStartFreeRoom?: (() => void) | undefined;
}) {
  const [patternId, setPatternId] = useState<TriptychPatternId>('two-sum');
  const [lang, setLang] = useState<TriptychCodeLang>('python');
  const [frameIdx, setFrameIdx] = useState(0);
  const [autoPlay, setAutoPlay] = useState(() => !prefersReducedMotion());
  const [recallMode, setRecallMode] = useState(false);
  const [pickedCode, setPickedCode] = useState<string | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [pageVisible, setPageVisible] = useState(
    () => typeof document === 'undefined' || document.visibilityState === 'visible',
  );
  const [inView, setInView] = useState(true);
  const spot = useSpotlightGlow();
  const tilt = useTiltPlate<HTMLDivElement>(2.6);

  const pattern = TRIPTYCH_PATTERNS.find((p) => p.id === patternId) ?? TRIPTYCH_PATTERNS[0]!;
  const frame = pattern.frames[frameIdx % pattern.frames.length] ?? pattern.frames[0]!;
  const langCode = pattern.codeByLang[lang];
  const activeLine = frame.activeLineByLang[lang];
  const pickedOption = langCode.options.find((opt) => opt.code === pickedCode) ?? null;

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibility = () => setPageVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([entry]) => setInView(Boolean(entry?.isIntersecting)), {
      threshold: 0.05,
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const isAutoPlaying = autoPlay && !recallMode && pageVisible && inView;

  useEffect(() => {
    if (!isAutoPlaying) return;
    const id = window.setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % pattern.frames.length);
    }, 2900);
    return () => window.clearInterval(id);
  }, [isAutoPlaying, pattern.frames.length]);

  const selectPattern = (next: TriptychPatternId) => {
    setPatternId(next);
    setFrameIdx(0);
    setPickedCode(null);
  };

  const selectLang = (next: TriptychCodeLang) => {
    setLang(next);
    setPickedCode(null);
  };

  const studioHref =
    pattern.studioHref === '/learn/memory' && !viewer.canOpenMemoryLanguage
      ? '/learn/map/algorithms'
      : pattern.studioHref === '/learn/dojo' && !viewer.canOpenDojo
        ? '/learn/map/algorithms'
        : pattern.studioHref;

  return (
    <div ref={stageRef} className="lb-hero-backdrop-glow">
      <div
        className="lb-stage lb-spotlight-card"
        data-testid="studio-memory-workbench"
        onPointerMove={spot.onPointerMove}
        onPointerLeave={spot.onPointerLeave}
      >
        <span ref={spot.glowRef} className="lb-spotlight-glow" aria-hidden="true" />
        {/* Live Auto-Play Progress Rail */}
        <div className="lb-progress-rail relative z-[1]" aria-hidden="true">
          <div
            key={`${patternId}-${frameIdx}-${isAutoPlaying ? 'run' : 'stop'}`}
            className={cn('lb-progress-rail__fill', isAutoPlaying && 'is-running')}
          />
        </div>
        {/* Top Window Chrome */}
        <div className="relative z-[1] flex flex-wrap items-center justify-between gap-2 border-b border-border-default bg-surface-75 px-3.5 py-2">
          <div className="flex items-center gap-2">
            <span
              className="lb-pulse-dot inline-block size-2 rounded-full bg-accent"
              aria-hidden="true"
            />
            <span className="font-mono text-[11px] font-semibold text-foreground">
              Live Memory → Animation → Code Triptych
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden rounded border border-border-default bg-surface-100 px-2 py-0.5 font-mono text-[10px] text-foreground-light sm:inline-block">
              {pattern.districtLabel}
            </span>
            <span className="rounded border border-border-brand/50 bg-surface-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-accent">
              {pattern.complexity}
            </span>
          </div>
        </div>

        {/* Pattern Tabs + Language Selector */}
        <div className="relative z-[1] flex flex-wrap items-center justify-between gap-2 border-b border-border-muted bg-surface-75/60 px-3.5 py-2">
          <LandingSegmentedTabs
            ariaLabel="Interactive algorithm showcase"
            items={PATTERN_TABS}
            value={patternId}
            onChange={selectPattern}
            className="lb-tabs--grid-mobile max-w-full sm:flex-nowrap"
          />

          <div
            className="inline-flex items-center gap-0.5 rounded-md border border-border-default bg-surface-100 p-0.5"
            role="group"
            aria-label="Code language"
          >
            {TRIPTYCH_LANG_LABELS.map((item) => {
              const active = lang === item.id;
              return (
                <button
                  tabIndex={0}
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => selectLang(item.id)}
                  className={cn(
                    'rounded px-2 py-0.5 font-mono text-[11px] font-medium transition-colors cursor-pointer',
                    active
                      ? 'bg-accent text-accent-contrast font-semibold'
                      : 'text-foreground-light hover:text-foreground',
                  )}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Synchronized Triptych Body */}
        <div className="relative z-[1] p-3.5 sm:p-4">
          <div className={cn('lb-triptych-grid', recallMode && 'lg:items-start')}>
            {/* Panel 1: Tactile Diorama Memory Room */}
            <div
              ref={tilt.ref}
              onPointerMove={tilt.onPointerMove}
              onPointerLeave={tilt.onPointerLeave}
              className="lb-diorama-plate lb-tilt-plate flex flex-col"
            >
              <div className="relative aspect-[16/10] overflow-hidden bg-surface-200">
                {pattern.mediaKind === 'video' && pattern.videoSrc ? (
                  <video
                    key={pattern.id}
                    autoPlay={autoPlay && !prefersReducedMotion()}
                    loop
                    muted
                    playsInline
                    poster={pattern.image}
                    width={720}
                    height={450}
                    aria-label={pattern.imageAlt}
                    className={cn(
                      'h-full w-full object-cover',
                      pattern.videoClassName ?? 'scale-[1.14]',
                    )}
                  >
                    <source src={pattern.videoSrc} type="video/mp4" />
                  </video>
                ) : (
                  <img
                    src={pattern.image}
                    alt={pattern.imageAlt}
                    width={720}
                    height={450}
                    fetchPriority={pattern.id === 'two-sum' ? 'high' : undefined}
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                )}
                <div className="absolute inset-x-2 top-2 flex flex-wrap items-center justify-between gap-1.5">
                  <span className="lb-diorama-badge">
                    <BrainIcon className="size-3 text-accent" aria-hidden="true" />
                    <span>1. {pattern.roomName}</span>
                  </span>
                </div>
              </div>
              <div className="lb-diorama-plate__caption flex flex-col gap-2">
                <p className="lb-hand-note text-xs text-accent text-pretty">“{pattern.handNote}”</p>
                <p className="text-[11px] leading-snug text-foreground-light">
                  <strong className="font-semibold text-foreground">Scene cue:</strong>{' '}
                  {frame.dioramaCue}
                </p>
                <div className="rounded-md border border-border-brand/40 bg-surface-100 px-2.5 py-1.5 text-[11px] leading-relaxed text-foreground">
                  <strong className="font-semibold text-accent">Paradox:</strong> {pattern.paradox}
                </div>
              </div>
            </div>

            {/* Panel 2: Live Synchronized @linear-anim/runtime Board */}
            <div className="lb-viz-frame flex flex-col justify-between gap-2.5">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <ClapperboardIcon className="size-3.5 text-accent" aria-hidden="true" />
                    <span>2. Live Animation</span>
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      tabIndex={0}
                      type="button"
                      onClick={() => setAutoPlay((was) => !was)}
                      className="lb-btn lb-btn--subtle lb-btn--sm"
                    >
                      {autoPlay ? (
                        <>
                          <PauseIcon className="size-3" aria-hidden="true" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <PlayIcon className="size-3" aria-hidden="true" />
                          <span>Play</span>
                        </>
                      )}
                    </button>
                    <button
                      tabIndex={0}
                      type="button"
                      onClick={() => {
                        setAutoPlay(false);
                        setFrameIdx((prev) => (prev + 1) % pattern.frames.length);
                      }}
                      className="lb-btn lb-btn--ghost lb-btn--sm"
                    >
                      <StepForwardIcon className="size-3" aria-hidden="true" />
                      <span>Step</span>
                    </button>
                    <button
                      tabIndex={0}
                      type="button"
                      aria-label="Reset animation trace"
                      onClick={() => {
                        setAutoPlay(false);
                        setFrameIdx(0);
                      }}
                      className="lb-btn lb-btn--subtle lb-btn--sm px-2"
                    >
                      <RotateCcwIcon className="size-3" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <span className="inline-block rounded border border-border-default bg-surface-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-foreground-light">
                  {frame.stepLabel}
                </span>

                <div className="space-y-3 py-1 lb-panel-fade" key={`${patternId}-${frameIdx}`}>
                  {frame.board.kind === 'array' ? (
                    <>
                      <ArrayRow
                        values={[...frame.board.values]}
                        pointers={[...frame.board.pointers]}
                        cellTone={(idx) =>
                          frame.board.kind === 'array' ? (frame.board.tones[idx] ?? '') : ''
                        }
                        windowRange={
                          frame.board.windowRange
                            ? [frame.board.windowRange[0], frame.board.windowRange[1]]
                            : null
                        }
                        cellSize={52}
                      />
                      {/* Compact live data-structure state strip (eliminates dead vertical gap) */}
                      <div className="rounded-md border border-border-default bg-surface-100 px-2.5 py-2">
                        <div className="mb-1.5 flex items-center justify-between gap-2 text-[10px] font-mono">
                          <span className="font-semibold uppercase tracking-wide text-foreground-lighter">
                            {pattern.id === 'two-sum' ? 'seen map · drawers' : 'caliper sum check'}
                          </span>
                          <span className="text-foreground-light tabular-nums">
                            {pattern.id === 'two-sum' ? 'target = 9' : 'target = 9 · sorted'}
                          </span>
                        </div>
                        {pattern.id === 'two-sum' ? (
                          <div className="flex flex-wrap gap-1.5 font-mono text-[11px] tabular-nums">
                            <span
                              className={cn(
                                'rounded border px-2 py-0.5',
                                frameIdx % 3 === 0 ? 'lb-tint-pill--sky' : 'lb-tint-pill--emerald',
                              )}
                            >
                              key 2 → idx 0
                            </span>
                            {frameIdx % 3 >= 1 ? (
                              <span className="rounded border px-2 py-0.5 lb-tint-pill--emerald">
                                HIT: 9 − 7 = 2 ✓
                              </span>
                            ) : (
                              <span className="rounded border border-dashed border-border-default bg-surface-75 px-2 py-0.5 text-foreground-lighter">
                                drawer 7: empty
                              </span>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
                            <span
                              className={cn(
                                'rounded border px-2 py-0.5',
                                frameIdx % 3 === 0
                                  ? 'lb-tint-pill--coral'
                                  : frameIdx % 3 === 1
                                    ? 'lb-tint-pill--amber'
                                    : 'lb-tint-pill--emerald',
                              )}
                            >
                              {frameIdx % 3 === 0
                                ? '1 + 12 = 13 > 9'
                                : frameIdx % 3 === 1
                                  ? '1 + 6 = 7 < 9'
                                  : '3 + 6 = 9 == 9 ✓'}
                            </span>
                            <span className="text-foreground-lighter">
                              {frameIdx % 3 === 0
                                ? 'slide R ←'
                                : frameIdx % 3 === 1
                                  ? 'slide L →'
                                  : 'locked [1, 2]'}
                            </span>
                          </div>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="space-y-2">
                      <TreeBoard
                        tree={[...frame.board.tree]}
                        nodeClass={(idx) =>
                          frame.board.kind === 'tree'
                            ? (frame.board.teams[idx] ?? 'team-0')
                            : 'team-0'
                        }
                        activeNode={frame.board.activeNode}
                        highlightChild={frame.board.highlightChild}
                        nodeRadius={15}
                        gapX={46}
                        gapY={42}
                        style={{ width: '100%', height: 'auto', maxHeight: '9.25rem' }}
                      />
                      {frame.board.queueItems && (
                        <QueueTape
                          items={[...frame.board.queueItems]}
                          {...(frame.board.queueLabel !== undefined
                            ? { label: frame.board.queueLabel }
                            : {})}
                        />
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="rounded border border-border-default bg-surface-100 px-2.5 py-1.5 font-mono text-[11px] text-accent">
                  {frame.watch}
                </div>
                <p className="text-[11px] leading-snug text-foreground-light">{frame.note}</p>
              </div>
            </div>

            {/* Panel 3: Synchronized Multi-Language Code & Recall Check */}
            <div className="flex flex-col justify-between gap-2.5 rounded-xl border border-border-default bg-surface-75 p-3 md:col-span-2 lg:col-span-1">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <Code2Icon className="size-3.5 text-accent" aria-hidden="true" />
                    <span>3. {recallMode ? 'Recall the Invariant' : 'Synced Code'}</span>
                  </span>
                  <button
                    tabIndex={0}
                    type="button"
                    aria-pressed={recallMode}
                    onClick={() => {
                      setRecallMode((was) => !was);
                      setPickedCode(null);
                    }}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
                      recallMode
                        ? 'border-border-brand bg-accent/15 text-accent'
                        : 'border-border-default bg-surface-100 text-foreground-light hover:text-foreground',
                    )}
                  >
                    <SparklesIcon className="size-3" aria-hidden="true" />
                    <span>{recallMode ? 'Show full trace' : 'Test recall now'}</span>
                  </button>
                </div>

                {!recallMode ? (
                  <div
                    className="lb-code-panel py-1.5"
                    role="region"
                    aria-label="Synchronized code"
                  >
                    {langCode.lines.map((line, idx) => {
                      const active = idx === activeLine;
                      return (
                        <div
                          key={`${pattern.id}-${lang}-${idx}`}
                          className={cn('lb-code-line', active && 'is-active')}
                        >
                          <span className="lb-code-line__num">{idx + 1}</span>
                          <code>
                            <HighlightedCodeLine code={line} lang={lang} />
                          </code>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="lb-code-panel py-2">
                      {langCode.blankBefore.map((line, idx) => (
                        <div key={`b-${idx}`} className="lb-code-line">
                          <span className="lb-code-line__num">{idx + 1}</span>
                          <code>
                            <HighlightedCodeLine code={line} lang={lang} />
                          </code>
                        </div>
                      ))}
                      <div className="lb-code-line is-active">
                        <span className="lb-code-line__num">{langCode.blankBefore.length + 1}</span>
                        <code
                          className={cn(
                            'rounded border px-2 py-0.5 font-mono text-[11px]',
                            pickedOption?.correct
                              ? 'border-border-brand bg-accent/15'
                              : 'border-dashed border-border-brand bg-surface-100',
                          )}
                        >
                          {(() => {
                            const indent =
                              langCode.lines[langCode.invariantLineIdx]?.match(/^\s*/)?.[0] ?? '';
                            const rawLine = pickedOption
                              ? `${indent}${pickedOption.code}`
                              : `${indent}${lang === 'python' ? '#' : '//'} Pick the invariant rule below…`;
                            return <HighlightedCodeLine code={rawLine} lang={lang} />;
                          })()}
                        </code>
                      </div>
                      {langCode.blankAfter.map((line, idx) => (
                        <div key={`a-${idx}`} className="lb-code-line">
                          <span className="lb-code-line__num">
                            {langCode.blankBefore.length + 2 + idx}
                          </span>
                          <code>
                            <HighlightedCodeLine code={line} lang={lang} />
                          </code>
                        </div>
                      ))}
                    </div>

                    <div className="grid gap-1.5">
                      {langCode.options.map((opt) => {
                        const selected = pickedCode === opt.code;
                        return (
                          <button
                            tabIndex={0}
                            key={opt.code}
                            type="button"
                            aria-label={`${opt.code} — ${selected ? (opt.correct ? 'Locked' : 'Retry') : 'Pick'}`}
                            onClick={() => setPickedCode(opt.code)}
                            className={cn(
                              'flex items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-start font-mono text-[11px] transition-colors cursor-pointer',
                              selected
                                ? opt.correct
                                  ? 'border-border-brand bg-accent/15 font-semibold text-foreground'
                                  : 'border-border-warning bg-warning-500/12 text-foreground'
                                : 'border-border-default bg-surface-100 text-foreground hover:bg-surface-200',
                            )}
                          >
                            <code className="min-w-0 overflow-x-auto whitespace-pre">
                              <HighlightedCodeLine code={opt.code} lang={lang} />
                            </code>
                            <span className="shrink-0 font-sans text-[10px] text-foreground-lighter">
                              {selected ? (opt.correct ? 'Locked' : 'Retry') : 'Pick'}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {pickedOption && (
                      <LandingFeedbackBadge tone={pickedOption.correct ? 'success' : 'warn'}>
                        {pickedOption.feedback}
                      </LandingFeedbackBadge>
                    )}
                  </div>
                )}

                <div className="rounded-lg border border-border-brand/45 bg-surface-100 p-2 text-[11px] leading-relaxed text-foreground">
                  <span className="font-semibold text-accent">Invariant Rule: </span>
                  {pattern.invariant}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-muted pt-2 text-xs">
                {recallMode && pattern.id === 'two-sum' && pickedOption && twoSumRecallHref ? (
                  <LandingLink
                    href={twoSumRecallHref(pickedOption.correct ? 'correct' : 'wrong')}
                    onClick={onStartFreeRoom}
                    className="lb-btn lb-btn--primary lb-btn--sm"
                  >
                    <span>Try the next question</span>
                    <ArrowRightIcon className="size-3.5" aria-hidden="true" />
                  </LandingLink>
                ) : (
                  <span className="font-mono text-[10px] text-foreground-lighter">
                    Py · Go · Java · TS
                  </span>
                )}
                <LandingLink
                  href={studioHref}
                  className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
                >
                  <span>Open in Studio</span>
                  <ArrowRightIcon className="size-3.5" aria-hidden="true" />
                </LandingLink>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
