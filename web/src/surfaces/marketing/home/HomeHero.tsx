import { useId, useState, type KeyboardEvent } from 'react';
import {
  ArrowRight,
  Brain,
  CheckCircle2,
  Code2,
  Eye,
  EyeOff,
  Play,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { ProductHero } from '@/components/shared/product-layers/ProductHero';
import { ProductLayers } from '@/components/shared/product-layers/ProductLayers';
import { FREE_ROOM_HREF } from '@/surfaces/account/onboarding/freeRoom';
import { highlightHeroCode } from './heroCodeColor';
import { HERO_COPY, type HeroVariant } from './heroCopy';
import { HOME_HREFS } from './homeContent';
import { PRIMARY_CTA } from '@/lib/chrome/landingCta';
import { CtaLink, useInAppLinkHandler } from './landingLinks';

type StageStep = 'anchor' | 'trace' | 'recall';

interface DemoStepFrame {
  label: string;
  cells: readonly string[];
  activeIdx: number;
  stateSummary: string;
}

interface HeroPatternDemo {
  id: 'two-sum' | 'bfs' | 'two-ptr';
  tabLabel: string;
  patternTag: string;
  roomTitle: string;
  image: string;
  imageAlt: string;
  constraintQuestion: string;
  invariantRule: string;
  traceFrames: readonly DemoStepFrame[];
  codeLines: readonly string[];
  invariantLineIndex: number;
  roomHref: string;
}

const DEMO_PATTERNS: readonly HeroPatternDemo[] = [
  {
    id: 'two-sum',
    tabLabel: 'Two Sum',
    patternTag: 'Hash Ledger',
    roomTitle: 'The Shared Cabinet',
    image: '/assets/landing/two-sum-cabinet-720.webp',
    imageAlt: 'Memory room illustrating Two Sum as a labeled brass ledger cabinet',
    constraintQuestion: 'How do you spot a complement in one pass without scanning back?',
    invariantRule: 'Stamp target - x in the ledger at step i before moving forward.',
    traceFrames: [
      {
        label: 'i = 0 · Stamp 2',
        cells: ['[2]', '7', '11', '15'],
        activeIdx: 0,
        stateSummary: 'need = 9 - 2 = 7 (unseen) · ledger = { 2: 0 }',
      },
      {
        label: 'i = 1 · Check 7',
        cells: ['2', '[7]', '11', '15'],
        activeIdx: 1,
        stateSummary: 'need = 9 - 7 = 2 -> Found in ledger at idx 0',
      },
      {
        label: 'Return Pair',
        cells: ['[2]', '[7]', '11', '15'],
        activeIdx: 1,
        stateSummary: 'return [0, 1] in O(n) single pass',
      },
    ],
    codeLines: [
      'def two_sum(nums: list[int], target: int) -> list[int]:',
      '    seen: dict[int, int] = {}',
      '    for i, x in enumerate(nums):',
      '        need = target - x',
      '        if need in seen:',
      '            return [seen[need], i]',
      '        seen[x] = i',
    ],
    invariantLineIndex: 3,
    roomHref: HOME_HREFS.roomForFreeProblem,
  },
  {
    id: 'bfs',
    tabLabel: 'Level BFS',
    patternTag: 'Queue Ripples',
    roomTitle: "Gigabyte's Ripples",
    image: '/assets/landing/hero-bfs-gigabyte.jpg',
    imageAlt: 'Memory room showing BFS wave levels expanding across rings',
    constraintQuestion: 'How do you lock an entire depth ring before reading the next depth?',
    invariantRule: 'Freeze len(queue) at ring start and pop exactly that count.',
    traceFrames: [
      {
        label: 'Ring 0 · Freeze size 1',
        cells: ['(3)', '9', '20', '15'],
        activeIdx: 0,
        stateSummary: 'q = [3] · depth_len = 1 · emit [3]',
      },
      {
        label: 'Ring 1 · Enqueue kids',
        cells: ['3', '[9]', '[20]', '15'],
        activeIdx: 2,
        stateSummary: 'q = [9, 20] · depth_len = 2 · emit [9, 20]',
      },
      {
        label: 'Ring 2 · Complete',
        cells: ['3', '9', '20', '[15]'],
        activeIdx: 3,
        stateSummary: 'result = [[3], [9, 20], [15, 7]]',
      },
    ],
    codeLines: [
      'def level_order(root):',
      '    if not root: return []',
      '    q, levels = deque([root]), []',
      '    while q:',
      '        ring = len(q)',
      '        levels.append([pop_children(q) for _ in range(ring)])',
      '    return levels',
    ],
    invariantLineIndex: 4,
    roomHref: HOME_HREFS.rooms,
  },
  {
    id: 'two-ptr',
    tabLabel: 'Two Sum II',
    patternTag: 'Twin Calipers',
    roomTitle: 'The Caliper Bench',
    image: '/assets/landing/two-sum-sorted-room-800.webp',
    imageAlt: 'Sorted two pointers bench showing left and right calipers converging',
    constraintQuestion:
      'Sorted order guarantees monotonicity — which caliper moves when the sum is low?',
    invariantRule:
      'If nums[l] + nums[r] < target, advance l rightward; if > target, step r inward.',
    traceFrames: [
      {
        label: 'Start · l=0, r=3',
        cells: ['L:2', '7', '11', 'R:15'],
        activeIdx: 0,
        stateSummary: '2 + 15 = 17 > 9 -> shrink R inward',
      },
      {
        label: 'Step · l=0, r=2',
        cells: ['L:2', '7', 'R:11', '15'],
        activeIdx: 2,
        stateSummary: '2 + 11 = 13 > 9 -> shrink R inward',
      },
      {
        label: 'Lock · l=0, r=1',
        cells: ['L:2', 'R:7', '11', '15'],
        activeIdx: 1,
        stateSummary: '2 + 7 == 9 -> return [1, 2] in O(1) extra space',
      },
    ],
    codeLines: [
      'def two_sum_sorted(nums: list[int], target: int) -> list[int]:',
      '    l, r = 0, len(nums) - 1',
      '    while l < r:',
      '        cur = nums[l] + nums[r]',
      '        if cur == target: return [l + 1, r + 1]',
      '        if cur < target: l += 1',
      '        else: r -= 1',
    ],
    invariantLineIndex: 3,
    roomHref: HOME_HREFS.rooms,
  },
];

interface HeroTools {
  plans: boolean;
  games: boolean;
  interviews: boolean;
  jobs: boolean;
}

export interface HomeHeroProps {
  variant: HeroVariant;
  tools: HeroTools;
  learnEnabled: boolean;
  cityEnabled?: boolean;
  continueItem: { title: string } | null;
  onStartFreeRoom: () => void;
  onContinue: () => void;
  onBrowse: () => void;
  onExploreCity?: () => void;
}

export function HomeHero({
  variant,
  learnEnabled,
  cityEnabled = false,
  continueItem,
  onStartFreeRoom,
  onContinue,
  onBrowse,
  onExploreCity,
}: HomeHeroProps) {
  const copy = HERO_COPY[variant];
  const titleId = useId();
  const onLayerLink = useInAppLinkHandler();
  const [patternIdx, setPatternIdx] = useState(0);
  const [stageStep, setStageStep] = useState<StageStep>('anchor');
  const [traceIdx, setTraceIdx] = useState(0);
  const [recallMasked, setRecallMasked] = useState(true);

  const activePattern = DEMO_PATTERNS[patternIdx]!;
  const activeFrame = activePattern.traceFrames[traceIdx] ?? activePattern.traceFrames[0]!;
  const panelId = 'hero-demo-panel';
  const activeTabId = `hero-demo-tab-${activePattern.id}`;

  const selectPattern = (index: number) => {
    setPatternIdx(index);
    setTraceIdx(0);
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % DEMO_PATTERNS.length;
    else if (event.key === 'ArrowLeft')
      nextIndex = (index - 1 + DEMO_PATTERNS.length) % DEMO_PATTERNS.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = DEMO_PATTERNS.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    selectPattern(nextIndex);
    const targetId = `hero-demo-tab-${DEMO_PATTERNS[nextIndex]!.id}`;
    document.getElementById(targetId)?.focus();
  };

  return (
    <>
      <ProductHero
        className="lp-hero"
        titleId={titleId}
        data-hero-variant={variant}
        data-hero-mode="prep"
        eyebrow={
          <>
            <Brain aria-hidden="true" />
            <span>{copy.eyebrow}</span>
          </>
        }
        title={
          <>
            {copy.headlinePrefix} <span className="lbx-accent">{copy.headlineEmphasis}</span>
          </>
        }
        lede={copy.subcopy}
        ledeClassName="lp-hero__lede"
        actions={
          <>
            <CtaLink
              href={FREE_ROOM_HREF}
              className="lbx-btn lbx-btn--primary"
              ariaLabel={PRIMARY_CTA}
              onClick={onStartFreeRoom}
            >
              <span>{PRIMARY_CTA}</span>
              <ArrowRight aria-hidden="true" />
            </CtaLink>

            {cityEnabled && onExploreCity ? (
              <CtaLink
                href={HOME_HREFS.city}
                className="lbx-btn lbx-btn--ghost"
                ariaLabel="Explore Memory Language"
                onClick={onExploreCity}
              >
                <Sparkles aria-hidden="true" />
                <span>Explore Memory Language</span>
              </CtaLink>
            ) : (
              <a className="lbx-btn lbx-btn--ghost" href="#journey">
                How retention works
              </a>
            )}

            {continueItem ? (
              <button type="button" className="lbx-btn lbx-btn--link" onClick={onContinue}>
                Continue {continueItem.title}
              </button>
            ) : learnEnabled ? (
              <button type="button" className="lbx-btn lbx-btn--link" onClick={onBrowse}>
                Browse library
              </button>
            ) : null}
          </>
        }
        fine="Free rooms included · No card needed to test your recall"
        layers={<ProductLayers focus="learn" onNavigate={onLayerLink} />}
      />

      <section className="lp-hero-stage" aria-label="Try the Memory Language">
        <div className="lp-wrap">
          <div className="lp-hero-demo" aria-label="Interactive Memory Language demo">
            <div className="lp-hero-demo__top">
              <div
                className="lp-hero-demo__tabs"
                role="tablist"
                aria-label="Sample interview patterns"
              >
                {DEMO_PATTERNS.map((pattern, index) => {
                  const selected = index === patternIdx;
                  return (
                    <button
                      key={pattern.id}
                      id={`hero-demo-tab-${pattern.id}`}
                      type="button"
                      role="tab"
                      tabIndex={selected ? 0 : -1}
                      aria-selected={selected}
                      aria-controls={panelId}
                      className="lp-hero-demo__tab"
                      data-selected={selected ? '' : undefined}
                      onClick={() => selectPattern(index)}
                      onKeyDown={(event) => handleTabKeyDown(event, index)}
                    >
                      <span className="lp-hero-demo__tab-name">{pattern.tabLabel}</span>
                      <span className="lp-hero-demo__tab-tag">{pattern.patternTag}</span>
                    </button>
                  );
                })}
              </div>

              <div className="lp-hero-demo__loop" role="group" aria-label="Retention loop stage">
                {(
                  [
                    { id: 'anchor', label: '1. Memory Anchor', icon: Brain },
                    { id: 'trace', label: '2. Watch It Move', icon: Play },
                    { id: 'recall', label: '3. Recall Code', icon: Code2 },
                  ] as const
                ).map((step) => {
                  const StepIcon = step.icon;
                  const active = stageStep === step.id;
                  return (
                    <button
                      key={step.id}
                      type="button"
                      className="lp-hero-demo__step"
                      data-active={active ? '' : undefined}
                      aria-pressed={active}
                      onClick={() => setStageStep(step.id)}
                    >
                      <StepIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{step.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              id={panelId}
              role="tabpanel"
              aria-labelledby={activeTabId}
              className="lp-hero-demo__panel"
            >
              {stageStep === 'anchor' && (
                <div className="lp-hero-demo__anchor">
                  <div className="lp-hero-demo__media">
                    <img
                      src={activePattern.image}
                      alt={activePattern.imageAlt}
                      loading="eager"
                      decoding="async"
                    />
                    <span className="lp-hero-demo__room-badge">{activePattern.roomTitle}</span>
                  </div>
                  <div className="lp-hero-demo__cue">
                    <div className="lp-hero-demo__cue-q">
                      <span>Constraint question</span>
                      <p>{activePattern.constraintQuestion}</p>
                    </div>
                    <div className="lp-hero-demo__cue-rule">
                      <span>Invariant rule</span>
                      <p>{activePattern.invariantRule}</p>
                    </div>
                  </div>
                </div>
              )}

              {stageStep === 'trace' && (
                <div className="lp-hero-demo__trace">
                  <div className="lp-hero-demo__trace-head">
                    <strong>{activeFrame.label}</strong>
                    <div className="lp-hero-demo__trace-actions">
                      <button
                        type="button"
                        className="lp-hero-demo__mini-btn"
                        onClick={() =>
                          setTraceIdx((prev) => (prev + 1) % activePattern.traceFrames.length)
                        }
                      >
                        <Play className="h-3 w-3" aria-hidden="true" />
                        <span>Next step</span>
                      </button>
                      <button
                        type="button"
                        className="lp-hero-demo__mini-btn"
                        onClick={() => setTraceIdx(0)}
                        aria-label="Reset trace"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="lp-hero-demo__cells" role="list" aria-label="Algorithm state">
                    {activeFrame.cells.map((cell, idx) => (
                      <span
                        key={`${cell}-${idx}`}
                        role="listitem"
                        className="lp-hero-demo__cell"
                        data-focus={idx === activeFrame.activeIdx ? '' : undefined}
                      >
                        {cell}
                      </span>
                    ))}
                  </div>

                  <div className="lp-hero-demo__state">{activeFrame.stateSummary}</div>

                  <div className="lp-hero-demo__dots" role="group" aria-label="Trace frames">
                    {activePattern.traceFrames.map((frame, idx) => (
                      <button
                        key={frame.label}
                        type="button"
                        className="lp-hero-demo__dot"
                        data-active={idx === traceIdx ? '' : undefined}
                        aria-label={frame.label}
                        onClick={() => setTraceIdx(idx)}
                      />
                    ))}
                  </div>
                </div>
              )}

              {stageStep === 'recall' && (
                <div className="lp-hero-demo__recall">
                  <div className="lp-hero-demo__recall-bar">
                    <span>Blind-recall check: complete the invariant line</span>
                    <button
                      type="button"
                      className="lp-hero-demo__mini-btn"
                      aria-pressed={recallMasked}
                      onClick={() => setRecallMasked((was) => !was)}
                    >
                      {recallMasked ? (
                        <>
                          <Eye className="h-3 w-3" aria-hidden="true" />
                          <span>Reveal line</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="h-3 w-3" aria-hidden="true" />
                          <span>Mask invariant</span>
                        </>
                      )}
                    </button>
                  </div>

                  <pre className="lp-hero-demo__code">
                    <code>
                      {activePattern.codeLines.map((line, lineIdx) => {
                        const isInvariant = lineIdx === activePattern.invariantLineIndex;
                        return (
                          <span
                            key={lineIdx}
                            className="lp-hero-demo__code-line"
                            data-invariant={isInvariant ? '' : undefined}
                          >
                            {isInvariant && recallMasked
                              ? '        ???  # recall the invariant rule from the room above'
                              : highlightHeroCode(line, 'python').map((token, tokIdx) => (
                                  <span key={tokIdx} className={`lp-code__tok--${token.kind}`}>
                                    {token.text}
                                  </span>
                                ))}
                          </span>
                        );
                      })}
                    </code>
                  </pre>
                </div>
              )}
            </div>

            <div className="lp-hero-demo__foot">
              <span className="lp-hero-demo__foot-note">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Recall stays yours even without notes on screen</span>
              </span>
              <CtaLink
                href={activePattern.roomHref}
                className="lp-hero-demo__foot-link"
                ariaLabel={`Open ${activePattern.roomTitle} memory room`}
              >
                <span>Open room</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </CtaLink>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
