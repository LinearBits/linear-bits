import { useEffect, useState } from 'react';
import { Banner, Btn, Hint } from '@/surfaces/collaboration/canvas';
import { MAX_HINT_LEVEL, type StruggleSignal } from '@/domain/learn/struggleSignals';
import {
  buildHintLadder,
  rememberRevealedHints,
  revealedHintCount,
  type HintLadderSource,
} from '@/surfaces/learning/panels/reference/hintLadder';
import { StruggleNudge } from './StruggleNudge';

/**
 * The struggle nudge plus the hint it promises.
 *
 * The `offer_hint` reasons say "want a hint?", so the nudge has to be able to
 * hand one over on the spot: the studio spine is `overview | run` only, and
 * there is no Reference surface on it to navigate to. The ladder is the same
 * one the Reference panel shows — including the reveal position, so a learner
 * who already opened hints there does not start over here.
 *
 * Revealing reports back through `onHintLevel`, which is what escalates the
 * detector: once the deepest tier is reached, more hints stop being the answer
 * and the nudge switches itself to the prerequisite refresher.
 */
export function StruggleHintOffer({
  struggle,
  item,
  onHintLevel,
}: {
  struggle: StruggleSignal;
  item: HintLadderSource;
  onHintLevel?: (level: number) => void;
}) {
  const { hints, authoredCount } = buildHintLadder(item);
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(() => revealedHintCount(item.id));
  // This body stays mounted as the studio moves between problems, so without
  // this the next problem opened with the previous one's hints already showing.
  useEffect(() => {
    setOpen(false);
    setShown(revealedHintCount(item.id));
  }, [item.id]);

  const visible = Math.min(shown, hints.length);

  const report = (count: number) => {
    rememberRevealedHints(item.id, count);
    onHintLevel?.(Math.min(count, MAX_HINT_LEVEL));
  };

  const offer = () => {
    setOpen(true);
    report(visible);
  };

  const reveal = () => {
    const next = Math.min(shown + 1, hints.length);
    setShown(next);
    report(next);
  };

  return (
    <>
      <StruggleNudge
        struggle={struggle}
        // No ladder means no hint to hand over — withhold the button rather
        // than render an affordance that cannot honour itself.
        {...(hints.length > 0 && !open ? { onOfferHint: offer } : {})}
      />
      {open && hints.length > 0 ? (
        <div
          className="code-studio-struggle-hints mb-2 flex shrink-0 flex-col gap-1.5"
          data-testid="struggle-hints"
        >
          {hints.slice(0, visible).map((hint, i) => (
            <Banner
              key={hint}
              tone="accent"
              label={i < authoredCount ? `Hint ${i + 1} · for this problem` : `Hint ${i + 1}`}
            >
              {hint}
            </Banner>
          ))}
          {visible < hints.length ? (
            <Btn variant="ghost" size="xs" onClick={reveal} className="self-start">
              Reveal next
            </Btn>
          ) : (
            <Hint>All hints revealed.</Hint>
          )}
        </div>
      ) : null}
    </>
  );
}
