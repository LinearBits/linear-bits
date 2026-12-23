/**
 * The estimation board as a living atom.
 *
 * The active story is the **nucleus**. Every participant is an **electron**:
 * while voting they all share a single energy level (one orbit ring), and on
 * reveal they quantize — one shell per estimate, everyone who voted the same
 * value grouped on the same ring (innermost = smallest), paired up like a Bohr
 * diagram. Non-voters drift to a dashed outer shell. The whole system slowly
 * spins; electrons glide between shells with CSS transforms, so a regroup is a
 * smooth orbital migration rather than a re-render jump.
 *
 * The canvas renders the atom and nothing else — every control, stat and panel
 * lives outside it (see `PlanningPokerTool`).
 */
import { useMemo, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { CrownIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { usePokerStrings } from '../strings';
import { parseCardValue } from '../logic';
import type { PlanningPokerVM, PokerParticipant } from '../usePlanningPoker';
import { PokerAvatar } from './PokerAvatar';

const VIEW = 336;
const NUCLEUS_R = 88;
const VOTING_R = 204;
const SHELL_MIN = 142;
const SHELL_MAX = 276;
const AVATAR = 48;
const E_RING_R = 29;

const NODE_FEEDBACK_CSS = `
  .poker-atom-node-hit {
    cursor: pointer;
    touch-action: manipulation;
  }
  .poker-atom-node-target {
    fill: transparent;
    pointer-events: none;
  }
  .poker-atom-node-target--mobile {
    display: none;
  }
  @media (max-width: 899px) {
    .poker-atom-node-target--desktop { display: none; }
    .poker-atom-node-target--mobile { display: block; }
  }
  .poker-atom-node-feedback {
    transform-box: fill-box;
    transform-origin: center;
    transition: filter 180ms ease;
    will-change: transform, filter;
  }
  .poker-atom-node-hit:hover .poker-atom-node-feedback {
    filter: drop-shadow(0 5px 10px rgba(34, 211, 238, 0.28));
  }
  .poker-atom-node-hit:focus-visible {
    outline: none;
  }
  .poker-atom-node-hit:focus-visible .poker-atom-node-feedback {
    filter: drop-shadow(0 0 12px rgba(34, 211, 238, 0.72));
  }
  .poker-atom-node-feedback--pulse {
    animation: poker-atom-node-play 620ms cubic-bezier(0.2, 0.82, 0.25, 1) both;
  }
  .poker-atom-node-hit:active .poker-atom-node-feedback {
    animation: poker-atom-node-tap 240ms cubic-bezier(0.22, 0.9, 0.3, 1) both;
  }
  @keyframes poker-atom-node-play {
    0% { transform: rotate(0deg) scale(1); }
    18% { transform: rotate(-5deg) scale(1.1); }
    36% { transform: rotate(4deg) scale(0.98); }
    54% { transform: rotate(-2.5deg) scale(1.065); }
    72% { transform: rotate(1.5deg) scale(1.015); }
    100% { transform: rotate(0deg) scale(1); }
  }
  @keyframes poker-atom-node-tap {
    0% { transform: rotate(0deg) scale(1); }
    45% { transform: rotate(-3deg) scale(0.92); }
    100% { transform: rotate(2deg) scale(1.045); }
  }
  @media (prefers-reduced-motion: reduce) {
    .poker-atom-node-feedback,
    .poker-atom-node-feedback--pulse,
    .poker-atom-node-hit:active .poker-atom-node-feedback {
      animation: none;
      transition: none;
      transform: none;
    }
  }
`;

type RingTone = 'idle' | 'mid' | 'low' | 'high' | 'cons' | 'off';

interface AtomRing {
  key: string;
  /** Estimate face this shell holds; null while voting / for the no-vote shell. */
  face: string | null;
  label: string | null;
  r: number;
  tone: RingTone;
}

interface AtomElectron {
  p: PokerParticipant;
  r: number;
  /** Degrees; 0 = 3 o'clock, -90 = 12 o'clock. */
  angle: number;
  tone: RingTone;
}

/** Normalize an angle to [-180, 180) so transitions never spin extra turns. */
const norm = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180;

/**
 * Pair electrons on a shell like a Bohr diagram: slots of two, odd one
 * centred. The pair gap is exactly the arc two (scaled) electron rings need to
 * sit side by side without overlapping.
 */
function shellAngles(k: number, r: number, startOffset: number, scale: number): number[] {
  const slots = Math.ceil(k / 2);
  const step = 360 / slots;
  const start = -90 + step / 2 + startOffset;
  const delta = ((2 * E_RING_R * scale + 8) / r) * (180 / Math.PI);
  const angles: number[] = [];
  for (let m = 0; m < k; m++) {
    const slot = Math.floor(m / 2);
    const lone = m === k - 1 && k % 2 === 1;
    const off = lone ? 0 : m % 2 === 0 ? -delta / 2 : delta / 2;
    angles.push(norm(start + slot * step + off));
  }
  return angles;
}

export function PokerAtom({ vm }: { vm: PlanningPokerVM }) {
  const t = usePokerStrings();
  const revealed = vm.phase === 'revealed';
  const consensus = !!vm.stats?.consensus && vm.stats.count > 1;
  const [interactionSequences, setInteractionSequences] = useState<Record<string, number>>({});
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);

  const interactWithNode = (id: string) => {
    setInteractionSequences((current) => ({
      ...current,
      [id]: (current[id] ?? 0) + 1,
    }));
    setActiveNoteId((curr) => (curr === id ? null : id));
  };

  // Large SVG hit circles can overlap after reveal. Route pointer activation
  // to the nearest rendered avatar so a tap always wiggles the intended node.
  const interactWithNearestNode = (event: ReactMouseEvent<SVGSVGElement>) => {
    const directNode =
      event.target instanceof Element
        ? event.target.closest<SVGGElement>('[data-poker-node-id]')
        : null;
    const directId = directNode?.dataset.pokerNodeId;
    if (directId) {
      interactWithNode(directId);
      return;
    }
    let nearest: { id: string; distance: number } | null = null;
    for (const node of event.currentTarget.querySelectorAll<SVGGElement>('[data-poker-node-id]')) {
      const marker = node.querySelector<SVGCircleElement>('.atom-e__ring');
      if (!marker) continue;
      const rect = marker.getBoundingClientRect();
      const distance = Math.hypot(
        event.clientX - (rect.left + rect.width / 2),
        event.clientY - (rect.top + rect.height / 2),
      );
      if (!nearest || distance < nearest.distance) {
        nearest = { id: node.dataset.pokerNodeId ?? '', distance };
      }
    }
    if (nearest?.id && nearest.distance <= 36) interactWithNode(nearest.id);
  };

  const { rings, electrons, scale } = useMemo(() => {
    const players = vm.participants;

    if (!revealed) {
      const ring: AtomRing = { key: 'level', face: null, label: null, r: VOTING_R, tone: 'idle' };
      const n = Math.max(1, players.length);
      const step = 360 / n;
      const els: AtomElectron[] = players.map((p, i) => ({
        p,
        r: VOTING_R,
        angle: -90 + i * step,
        tone: 'idle',
      }));
      return { rings: [ring], electrons: els, scale: 1 };
    }

    const groups = new Map<string, PokerParticipant[]>();
    const nonVoters: PokerParticipant[] = [];
    for (const p of players) {
      if (p.vote == null) {
        nonVoters.push(p);
      } else {
        const list = groups.get(p.vote);
        if (list) {
          list.push(p);
        } else {
          groups.set(p.vote, [p]);
        }
      }
    }
    // Deck order, with faces not in the current deck (deck switched mid-round)
    // sorted to the end by value so shell order stays sane.
    const cardValues = new Map<string, number | null>();
    const getCardValue = (f: string) => {
      let v = cardValues.get(f);
      if (v === undefined) {
        v = parseCardValue(f);
        cardValues.set(f, v);
      }
      return v;
    };
    const deckIdx = (f: string) => {
      const i = vm.cards.indexOf(f);
      return i === -1 ? vm.cards.length + (getCardValue(f) ?? Number.MAX_SAFE_INTEGER / 2) : i;
    };
    const faces = [...groups.keys()].sort((a, b) => deckIdx(a) - deckIdx(b));

    // Lowest / highest numeric shells get the "let's talk" tint on a split.
    const numeric = faces
      .filter((f) => getCardValue(f) != null)
      .sort((a, b) => getCardValue(a)! - getCardValue(b)!);
    const loFace = !consensus && numeric.length > 1 ? numeric[0] : null;
    const hiFace = !consensus && numeric.length > 1 ? numeric[numeric.length - 1] : null;

    const count = faces.length + (nonVoters.length ? 1 : 0);
    const gap = count <= 1 ? SHELL_MAX - SHELL_MIN : (SHELL_MAX - SHELL_MIN) / (count - 1);
    const radius = (i: number) => (count <= 1 ? VOTING_R : SHELL_MIN + i * gap);
    const sc = count <= 3 ? 1 : Math.max(0.55, Math.min(1, gap / 72));

    const ringsOut: AtomRing[] = [];
    const els: AtomElectron[] = [];
    faces.forEach((face, i) => {
      const tone: RingTone = consensus
        ? 'cons'
        : face === loFace
          ? 'low'
          : face === hiFace
            ? 'high'
            : 'mid';
      const r = radius(i);
      ringsOut.push({ key: `v-${face}`, face, label: face, r, tone });
      const members = groups.get(face)!;
      const angles = shellAngles(members.length, r, i * 137.5, sc);
      members.forEach((p, m) => els.push({ p, r, angle: angles[m]!, tone }));
    });
    if (nonVoters.length) {
      const r = radius(faces.length);
      ringsOut.push({ key: 'none', face: null, label: t.poker.noVote, r, tone: 'off' });
      const angles = shellAngles(nonVoters.length, r, faces.length * 137.5, sc);
      nonVoters.forEach((p, m) => els.push({ p, r, angle: angles[m]!, tone: 'off' }));
    }
    return { rings: ringsOut, electrons: els, scale: sc };
  }, [vm.participants, vm.cards, revealed, consensus, t]);

  const estimate = revealed ? (vm.stats?.suggested ?? vm.stats?.mode[0] ?? null) : null;

  return (
    <div className="atom-stage relative h-full min-h-0 w-full">
      <svg
        viewBox={`${-VIEW} ${-VIEW} ${VIEW * 2} ${VIEW * 2}`}
        preserveAspectRatio="xMidYMid meet"
        role="group"
        aria-label={t.poker.team}
        onClick={interactWithNearestNode}
        className="h-full w-full gn-fadein"
      >
        <defs>
          <style>{NODE_FEEDBACK_CSS}</style>
          <radialGradient id="atom-nucleus-grad" cx="0.38" cy="0.32" r="0.85">
            <stop offset="0" stopColor="#67e8f9" />
            <stop offset="0.45" stopColor="#0891b2" />
            <stop offset="1" stopColor="#0c4a6e" />
          </radialGradient>
          <radialGradient id="atom-nucleus-grad-cons" cx="0.38" cy="0.32" r="0.85">
            <stop offset="0" stopColor="#6ee7b7" />
            <stop offset="0.45" stopColor="#059669" />
            <stop offset="1" stopColor="#064e3b" />
          </radialGradient>
        </defs>

        {/* Shells */}
        <g>
          {rings.map((ring) => (
            <circle
              key={ring.key}
              r={ring.r}
              className={cn('atom-ring', `atom-ring--${ring.tone}`)}
            />
          ))}
        </g>

        {/* Electrons — one shared slow spin so shells stay coherent */}
        <g className="atom-spin">
          {electrons.map((e) => (
            <g key={e.p.id} className="atom-e" style={{ transform: `rotate(${e.angle}deg)` }}>
              <g className="atom-e__r" style={{ transform: `translate(${e.r}px, 0px)` }}>
                <g
                  className="atom-e__u"
                  style={{ transform: `rotate(${-e.angle}deg) scale(${scale})` }}
                >
                  <g className="atom-e__counter">
                    <Electron
                      p={e.p}
                      tone={e.tone}
                      revealed={revealed}
                      youLabel={t.poker.you}
                      interactionLabel={t.poker.nudgePlayer(e.p.name)}
                      scale={scale}
                      tapSequence={interactionSequences[e.p.id] ?? 0}
                      activeNote={activeNoteId === e.p.id}
                      onInteract={() => interactWithNode(e.p.id)}
                      feedbackSignal={
                        e.p.vote != null
                          ? `reveal-${vm.round}-${e.p.vote}`
                          : !revealed && e.p.isSelf && vm.myVote
                            ? `self-${vm.round}-${vm.myVote}`
                            : !revealed && e.p.voted
                              ? `locked-${vm.round}`
                              : null
                      }
                    />
                  </g>
                </g>
              </g>
            </g>
          ))}
        </g>

        {/* Nucleus */}
        <g className="atom-nucleus-g">
          <circle
            r={NUCLEUS_R + 10}
            className={cn('atom-nucleus-halo', consensus && 'atom-nucleus-halo--cons')}
          />
          <circle
            r={NUCLEUS_R}
            className="atom-nucleus"
            fill={consensus ? 'url(#atom-nucleus-grad-cons)' : 'url(#atom-nucleus-grad)'}
          />
          <foreignObject
            x={-NUCLEUS_R + 14}
            y={-NUCLEUS_R + 20}
            width={NUCLEUS_R * 2 - 28}
            height={NUCLEUS_R * 2 - 40}
          >
            <div className="flex h-full w-full flex-col items-center justify-center gap-0.5 text-center text-white">
              <span className="text-xs font-black uppercase tracking-[0.18em] text-white/70">
                {revealed ? t.poker.results : vm.activeStory ? t.poker.currentStory : t.poker.title}
              </span>
              <span className="line-clamp-2 text-xs font-black leading-tight drop-shadow-sm">
                {vm.activeStory?.title ?? (vm.isHost ? t.poker.noActiveStory : t.poker.waitingHost)}
              </span>
              {estimate ? (
                <span className="mt-0.5 rounded-full bg-white/20 px-2.5 py-0.5 font-mono text-lg font-black tabular-nums">
                  {estimate}
                </span>
              ) : (
                <span className="mt-0.5 rounded-full bg-white/15 px-2 py-0.5 font-mono text-xs font-black tabular-nums text-white/85">
                  {vm.votedCount}/{vm.seatedCount}
                </span>
              )}
            </div>
          </foreignObject>
        </g>

        {/* Shell value tags — a stacked column of energy levels at 12 o'clock */}
        {revealed ? (
          <g className="gn-fadein">
            {rings.map((ring) =>
              ring.label != null ? (
                <RingTag
                  key={ring.key}
                  r={ring.r}
                  label={ring.label}
                  tone={ring.tone}
                  scale={scale}
                />
              ) : null,
            )}
          </g>
        ) : null}
      </svg>
    </div>
  );
}

function RingTag({
  r,
  label,
  tone,
  scale,
}: {
  r: number;
  label: string;
  tone: RingTone;
  scale: number;
}) {
  const w = Math.max(40, label.length * 9 + 22);
  return (
    <g transform={`translate(0 ${-r}) scale(${scale})`}>
      <rect
        x={-w / 2}
        y={-13}
        width={w}
        height={26}
        rx={13}
        className={cn('atom-tag', `atom-tag--${tone}`)}
      />
      <text y={4.5} textAnchor="middle" className={cn('atom-tag__txt', `atom-tag__txt--${tone}`)}>
        {label}
      </text>
    </g>
  );
}

function Electron({
  p,
  tone,
  revealed,
  youLabel,
  interactionLabel,
  feedbackSignal,
  scale,
  tapSequence,
  activeNote = false,
  onInteract,
}: {
  p: PokerParticipant;
  tone: RingTone;
  revealed: boolean;
  youLabel: string;
  interactionLabel: string;
  feedbackSignal: string | null;
  scale: number;
  tapSequence: number;
  activeNote?: boolean;
  onInteract: () => void;
}) {
  const ringClass = revealed
    ? `atom-e__ring--${tone}`
    : p.voted
      ? 'atom-e__ring--voted'
      : 'atom-e__ring--idle';
  const chars = [...p.name];
  const name = chars.length > 12 ? `${chars.slice(0, 11).join('')}…` : p.name;

  let badge: ReactNode = null;
  if (!revealed && p.voted) {
    badge = (
      <g transform="translate(21 -21)" className="atom-e__badge-g">
        <circle r={9} className="atom-e__badge" />
        <path d="M-3.6 0 L-1 2.7 L3.8 -3" className="atom-e__badge-check" />
      </g>
    );
  } else if (revealed && p.note) {
    badge = (
      <g transform="translate(20 -20)" className="atom-e__badge-g">
        <circle r={8} className="fill-cyan-600 stroke-white stroke-[1.5] dark:fill-cyan-500" />
        <path d="M-3 -1.5 h6 M-3 1.5 h4" stroke="#fff" strokeWidth={1.2} strokeLinecap="round" />
      </g>
    );
  }

  const tooltipText = `${p.name}${p.vote ? ` · ${p.vote}` : ''}${p.confidence ? ` (${p.confidence} confidence)` : ''}${p.note ? `\n"${p.note}"` : ''}`;

  return (
    <g
      className="atom-e__node poker-atom-node-hit"
      role="button"
      tabIndex={0}
      aria-label={interactionLabel}
      data-poker-node-id={p.id}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        event.stopPropagation();
        onInteract();
      }}
    >
      <title>{tooltipText}</title>
      <circle r={40 / scale} className="poker-atom-node-target poker-atom-node-target--desktop" />
      <circle r={60 / scale} className="poker-atom-node-target poker-atom-node-target--mobile" />
      <g
        key={`${feedbackSignal ?? 'idle'}-${tapSequence}`}
        className={cn(
          'poker-atom-node-feedback',
          (feedbackSignal != null || tapSequence > 0) && 'poker-atom-node-feedback--pulse',
        )}
      >
        {p.isSelf ? <circle r={E_RING_R + 5} className="atom-e__self-glow" /> : null}
        {revealed && p.confidence ? (
          <circle
            r={E_RING_R + 3}
            fill="none"
            strokeWidth={2}
            strokeDasharray={p.confidence === 'low' ? '3 3' : undefined}
            className={
              p.confidence === 'high'
                ? 'stroke-emerald-400 dark:stroke-emerald-300'
                : p.confidence === 'med'
                  ? 'stroke-cyan-400 dark:stroke-cyan-300'
                  : 'stroke-amber-400 dark:stroke-amber-300'
            }
          />
        ) : null}
        <circle
          r={E_RING_R}
          className={cn('atom-e__ring', ringClass, p.isSelf && 'atom-e__ring--self')}
        />
        <g transform={`translate(${-AVATAR / 2} ${-AVATAR / 2})`}>
          <PokerAvatar seed={p.id} size={AVATAR} />
        </g>
        {badge}
        {p.isHost ? (
          <g transform="translate(-28 -28) rotate(-14)">
            <CrownIcon width={15} height={15} className="atom-e__crown" />
          </g>
        ) : null}
      </g>
      <text
        y={E_RING_R + 17}
        textAnchor="middle"
        className={cn('atom-e__name', p.isSelf && 'atom-e__name--self')}
      >
        {name}
      </text>
      {p.isSelf && p.name !== youLabel ? (
        <text y={E_RING_R + 31} textAnchor="middle" className="atom-e__you">
          {youLabel}
        </text>
      ) : null}
      {activeNote && p.note ? (
        <g transform={`translate(0 ${-(E_RING_R + 26)})`} className="gn-fadein pointer-events-none">
          <rect
            x={-Math.min(120, Math.max(50, p.note.length * 4.5 + 16))}
            y={-22}
            width={Math.min(240, Math.max(100, p.note.length * 9 + 32))}
            height={26}
            rx={13}
            className="fill-slate-900/95 stroke-white/20 stroke-1 drop-shadow-xl dark:fill-white/95"
          />
          <text
            y={-5}
            textAnchor="middle"
            className="fill-white font-sans text-2xs font-bold tracking-tight dark:fill-slate-950"
          >
            {p.note.length > 28 ? `${p.note.slice(0, 27)}…` : p.note}
          </text>
        </g>
      ) : null}
    </g>
  );
}
