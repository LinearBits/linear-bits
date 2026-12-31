import { useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { CheckIcon, PauseIcon, PlayIcon, ZapIcon } from 'lucide-react';
import { useReducedMotion } from '@/lib/utils/useReducedMotion';
import { HighlightedCodeLine } from '@/shell/landing/LandingCode';
import {
  LIVE_CODE_LINES,
  LIVE_CODE_LINE_OFFSETS,
  LIVE_CODE_NUMS,
  LIVE_CODE_TARGETS,
  LIVE_CODE_TOTAL_CHARS,
  traceBinarySearch,
} from './heroLiveCodeTrace';

function joinClasses(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

const TYPE_CHARS_PER_TICK = 3;
const TYPE_TICK_MS = 22;
const STEP_MS = 820;
const RESULT_HOLD_MS = 2600;

function usePlaybackActive(ref: RefObject<HTMLElement | null>): boolean {
  const [inView, setInView] = useState(true);
  const [pageVisible, setPageVisible] = useState(true);

  useEffect(() => {
    const onVisibility = () => setPageVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([entry]) => setInView(Boolean(entry?.isIntersecting)), {
      threshold: 0.1,
    });
    io.observe(node);
    return () => io.disconnect();
  }, [ref]);

  return inView && pageVisible;
}

export interface HeroLiveCodeProps {
  readonly paused: boolean;
  readonly onTogglePaused: () => void;
}

export function HeroLiveCode({ paused, onTogglePaused }: HeroLiveCodeProps) {
  const reduced = useReducedMotion();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const active = usePlaybackActive(rootRef) && !paused;
  const [typed, setTyped] = useState(0);
  const [targetIdx, setTargetIdx] = useState(0);
  const [stepIdx, setStepIdx] = useState(0);

  const target = LIVE_CODE_TARGETS[targetIdx % LIVE_CODE_TARGETS.length]!;
  const steps = useMemo(() => traceBinarySearch(LIVE_CODE_NUMS, target), [target]);
  const typedChars = reduced ? LIVE_CODE_TOTAL_CHARS : typed;
  const running = typedChars >= LIVE_CODE_TOTAL_CHARS;
  const step = reduced ? steps[steps.length - 1]! : steps[Math.min(stepIdx, steps.length - 1)]!;
  const done = reduced || (running && stepIdx >= steps.length - 1);

  useEffect(() => {
    if (reduced || !active) return;
    if (typed < LIVE_CODE_TOTAL_CHARS) {
      const id = window.setTimeout(
        () => setTyped((t) => Math.min(LIVE_CODE_TOTAL_CHARS, t + TYPE_CHARS_PER_TICK)),
        TYPE_TICK_MS,
      );
      return () => window.clearTimeout(id);
    }
    const last = stepIdx >= steps.length - 1;
    const id = window.setTimeout(
      () => {
        if (last) {
          setTargetIdx((i) => (i + 1) % LIVE_CODE_TARGETS.length);
          setStepIdx(0);
        } else {
          setStepIdx((s) => s + 1);
        }
      },
      last ? RESULT_HOLD_MS : STEP_MS,
    );
    return () => window.clearTimeout(id);
  }, [reduced, active, typed, stepIdx, steps.length]);

  const caretLine = running
    ? -1
    : LIVE_CODE_LINE_OFFSETS.reduce(
        (last, offset, index) => (offset <= typedChars ? index : last),
        0,
      );
  const showPointers = running && step.mid !== null;
  const found = running ? step.found : null;
  const statusText = !running
    ? 'writing search() from memory…'
    : found !== null
      ? `found ${target} at index ${found} · ${step.probes} probes`
      : step.note;

  return (
    <div ref={rootRef} className="lbx-console">
      <span className="lbx-console__cast-tag">
        <span className="lbx-console__cast-dot" aria-hidden="true" />
        <span>Dex · Big O City</span>
      </span>
      <img
        src="/assets/landing/hero-dex.webp"
        alt="Dex, Big O City’s Memory Language visualizer, leaning over the live binary search console"
        width={360}
        height={555}
        fetchPriority="high"
        decoding="async"
        className="lbx-console__artist"
      />
      <div className="lbx-console__body">
        <div className="lbx-console__chrome">
          <span className="lbx-console__dots" aria-hidden="true">
            <span className="lbx-console__dot lbx-console__dot--coral" />
            <span className="lbx-console__dot lbx-console__dot--amber" />
            <span className="lbx-console__dot lbx-console__dot--emerald" />
          </span>
          <span className="lbx-console__file" aria-hidden="true">
            binary_search.py
          </span>
          <span className="lbx-console__badges">
            <span className="lbx-console__big-o" aria-hidden="true">
              O(log n)
            </span>
            {reduced ? null : (
              <button
                tabIndex={0}
                type="button"
                className={joinClasses('lbx-console__toggle', paused && 'is-paused')}
                aria-pressed={paused}
                aria-label={paused ? 'Play hero animations' : 'Pause hero animations'}
                onClick={onTogglePaused}
              >
                <span className="lbx-console__live-dot" aria-hidden="true" />
                {paused ? (
                  <PlayIcon className="size-3" aria-hidden="true" />
                ) : (
                  <PauseIcon className="size-3" aria-hidden="true" />
                )}
                <span>{paused ? 'Play' : 'Pause'}</span>
              </button>
            )}
          </span>
        </div>

        <div
          role="img"
          aria-label="Animated binary search: Python code types itself while the lo, mid, and hi pointers narrow a sorted array down to the target."
        >
          <div aria-hidden="true">
            <div className="lbx-console__code">
              <span
                className={joinClasses(
                  'lbx-console__active-line',
                  running && 'is-on',
                  found !== null && 'is-found',
                )}
                style={{ '--lbx-line': step.line } as CSSProperties}
              />
              {LIVE_CODE_LINES.map((line, index) => {
                const visible = Math.max(
                  0,
                  Math.min(line.length, typedChars - LIVE_CODE_LINE_OFFSETS[index]!),
                );
                return (
                  <div key={index} className="lbx-console__line">
                    <span className="lbx-console__gutter">{index + 1}</span>
                    <span className="lbx-console__text">
                      {visible > 0 && (
                        <HighlightedCodeLine code={line.slice(0, visible)} lang="python" />
                      )}
                      {index === caretLine && <span className="lbx-console__caret" />}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="lbx-viz">
              <div className="lbx-viz__head">
                <span>
                  nums · target <strong className="lbx-viz__target">{target}</strong>
                </span>
                <span className="lbx-viz__window">
                  window [{step.lo}, {step.hi}]
                </span>
              </div>
              <div className="lbx-viz__rail lbx-viz__rail--top">
                <span
                  className={joinClasses(
                    'lbx-ptr lbx-ptr--mid',
                    showPointers && found === null && 'is-on',
                  )}
                  style={{ '--i': step.mid ?? 0 } as CSSProperties}
                >
                  mid
                </span>
              </div>
              <div className="lbx-viz__cells">
                {LIVE_CODE_NUMS.map((value, index) => {
                  const out = running && (index < step.lo || index > step.hi) && found !== index;
                  return (
                    <span
                      key={value}
                      className={joinClasses(
                        'lbx-cell',
                        out && 'is-out',
                        running && step.mid === index && found === null && 'is-mid',
                        found === index && 'is-found',
                      )}
                    >
                      <span className="lbx-cell__value">{value}</span>
                      <span className="lbx-cell__index">{index}</span>
                    </span>
                  );
                })}
              </div>
              <div className="lbx-viz__rail">
                <span
                  className={joinClasses(
                    'lbx-ptr lbx-ptr--lo',
                    running && found === null && 'is-on',
                  )}
                  style={{ '--i': Math.min(step.lo, LIVE_CODE_NUMS.length - 1) } as CSSProperties}
                >
                  lo
                </span>
                <span
                  className={joinClasses(
                    'lbx-ptr lbx-ptr--hi',
                    running && found === null && 'is-on',
                  )}
                  style={{ '--i': Math.max(step.hi, 0) } as CSSProperties}
                >
                  hi
                </span>
              </div>
            </div>

            <div
              className={joinClasses('lbx-console__status', done && found !== null && 'is-found')}
            >
              <span className="lbx-console__prompt">›</span>
              <span className="lbx-console__status-text">{statusText}</span>
              {found !== null && <CheckIcon className="lbx-console__status-icon size-3.5" />}
            </div>
          </div>
        </div>
      </div>

      <span className="lbx-console__float" aria-hidden="true">
        <ZapIcon className="size-3.5" />
        Recalled in 3.8s
      </span>
    </div>
  );
}
