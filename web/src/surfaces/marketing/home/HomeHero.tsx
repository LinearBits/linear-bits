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
import { useProductApps } from '@/platform/config/useProductApps';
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
    patternTag: 'Hash map',
    roomTitle: 'The Shared Cabinet',
    image: '/assets/landing/two-sum-cabinet-720.webp',
    imageAlt: 'A cabinet with labeled drawers for numbers you have already seen',
    constraintQuestion: 'How can you find a pair in one pass without reusing an index?',
    invariantRule:
      'Think of the cabinet as a hash map. For each x, look up target − x before storing x and its index.',
    traceFrames: [
      {
        label: 'Index 0 · Store 2',
        cells: ['[2]', '7', '11', '15'],
        activeIdx: 0,
        stateSummary: '9 − 2 = 7. We haven’t seen 7 yet, so store 2 at index 0.',
      },
      {
        label: 'Index 1 · Check 7',
        cells: ['2', '[7]', '11', '15'],
        activeIdx: 1,
        stateSummary: '9 − 7 = 2. The map gives us index 0 for 2.',
      },
      {
        label: 'Return the two indices',
        cells: ['[2]', '[7]', '11', '15'],
        activeIdx: 1,
        stateSummary: '2 + 7 = 9. Return [0, 1].',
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
    tabLabel: 'Level order',
    patternTag: 'Breadth-first search',
    roomTitle: 'Gigabyte’s Ripples',
    image: '/assets/landing/hero-bfs-gigabyte.jpg',
    imageAlt: 'Ripples spread outward, one ring for each level of the tree',
    constraintQuestion: 'How do you visit one level of a tree at a time?',
    invariantRule:
      'Count the nodes in the queue at the start of each level. Process only that many, leaving their children for the next level.',
    traceFrames: [
      {
        label: 'Level 0 · Visit the root',
        cells: ['[3]', '9', '20', '15'],
        activeIdx: 0,
        stateSummary: 'Visit 3. Add its children, 9 and 20, to the queue.',
      },
      {
        label: 'Level 1 · Visit 9 and 20',
        cells: ['3', '[9]', '[20]', '15'],
        activeIdx: 2,
        stateSummary:
          'The queue starts with two nodes. Visit both and leave 15 for the next level.',
      },
      {
        label: 'Level 2 · Visit 15',
        cells: ['3', '9', '20', '[15]'],
        activeIdx: 3,
        stateSummary: 'The queue is empty. Return [[3], [9, 20], [15]].',
      },
    ],
    codeLines: [
      'from collections import deque',
      '',
      'def level_order(root):',
      '    if not root: return []',
      '    q, levels = deque([root]), []',
      '    while q:',
      '        size = len(q)',
      '        level = []',
      '        for _ in range(size):',
      '            node = q.popleft()',
      '            level.append(node.val)',
      '            if node.left: q.append(node.left)',
      '            if node.right: q.append(node.right)',
      '        levels.append(level)',
      '    return levels',
    ],
    invariantLineIndex: 6,
    roomHref: HOME_HREFS.rooms,
  },
  {
    id: 'two-ptr',
    tabLabel: 'Two Sum II',
    patternTag: 'Two pointers',
    roomTitle: 'The Caliper Bench',
    image: '/assets/landing/two-sum-sorted-room-800.webp',
    imageAlt: 'Two calipers move inward from opposite ends of a sorted row',
    constraintQuestion: 'Which pointer should move when the sum is too small?',
    invariantRule:
      'The numbers are sorted. Move the left pointer right to increase the sum, or the right pointer left to decrease it.',
    traceFrames: [
      {
        label: 'Start at indices 0 and 3',
        cells: ['L:2', '7', '11', 'R:15'],
        activeIdx: 0,
        stateSummary: '2 + 15 = 17. That’s above 9, so move the right pointer left.',
      },
      {
        label: 'Check indices 0 and 2',
        cells: ['L:2', '7', 'R:11', '15'],
        activeIdx: 2,
        stateSummary: '2 + 11 = 13. Move the right pointer left again.',
      },
      {
        label: 'Match at indices 0 and 1',
        cells: ['L:2', 'R:7', '11', '15'],
        activeIdx: 1,
        stateSummary: '2 + 7 = 9. Two Sum II counts positions from 1, so return [1, 2].',
      },
    ],
    codeLines: [
      'def two_sum_sorted(nums: list[int], target: int) -> list[int]:',
      '    left, right = 0, len(nums) - 1',
      '    while left < right:',
      '        total = nums[left] + nums[right]',
      '        if total == target: return [left + 1, right + 1]',
      '        if total < target: left += 1',
      '        else: right -= 1',
    ],
    invariantLineIndex: 5,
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
  const availableApps = useProductApps();
  const titleId = useId();
  const onLayerLink = useInAppLinkHandler();
  const [patternIdx, setPatternIdx] = useState(0);
  const [stageStep, setStageStep] = useState<StageStep>('anchor');
  const [traceIdx, setTraceIdx] = useState(0);
  const [recallMasked, setRecallMasked] = useState(true);

  const activePattern = DEMO_PATTERNS[patternIdx]!;
  const roomLinkLabel =
    activePattern.id === 'two-sum' ? 'Open the Two Sum room' : 'Browse Memory Rooms';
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
                ariaLabel="Explore BigO City"
                onClick={onExploreCity}
              >
                <Sparkles aria-hidden="true" />
                <span>Explore BigO City</span>
              </CtaLink>
            ) : (
              <a className="lbx-btn lbx-btn--ghost" href="#journey">
                How it works
              </a>
            )}

            {continueItem ? (
              <button type="button" className="lbx-btn lbx-btn--link" onClick={onContinue}>
                Continue {continueItem.title}
              </button>
            ) : learnEnabled ? (
              <button type="button" className="lbx-btn lbx-btn--link" onClick={onBrowse}>
                Browse problems
              </button>
            ) : null}
          </>
        }
        fine="Try Two Sum for free. No credit card required."
        layers={
          <ProductLayers focus="learn" availableApps={availableApps} onNavigate={onLayerLink} />
        }
      />

      <section className="lp-hero-stage" aria-label="Try a coding pattern">
        <div className="lp-wrap">
          <div className="lp-hero-demo">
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

              <div className="lp-hero-demo__loop" role="group" aria-label="Practice steps">
                {(
                  [
                    { id: 'anchor', label: '1. See the room', icon: Brain },
                    { id: 'trace', label: '2. Trace the steps', icon: Play },
                    { id: 'recall', label: '3. Recall the code', icon: Code2 },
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
                      <span>The challenge</span>
                      <p>{activePattern.constraintQuestion}</p>
                    </div>
                    <div className="lp-hero-demo__cue-rule">
                      <span>What to remember</span>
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
                    <span>Can you fill in the missing line?</span>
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
                          <span>Hide line</span>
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
                              ? '        # Fill in this line'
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
                <span>Try each step, then check your answer.</span>
              </span>
              <CtaLink
                href={activePattern.roomHref}
                className="lp-hero-demo__foot-link"
                ariaLabel={roomLinkLabel}
              >
                <span>{roomLinkLabel}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </CtaLink>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
