import { useEffect, useState } from 'react';
import { LightbulbIcon } from 'lucide-react';
import {
  buildHintLadder,
  rememberRevealedHints,
  revealedHintCount,
} from '@/domain/learn/hintLadder';

import {
  useCanvasStatic,
  Banner,
  Btn,
  EmptyState,
  Hint,
  Meter,
} from '@/surfaces/collaboration/canvas';

/** #40 Hint ladder: reveal progressively deeper hints. */
export function HintsPanelBody() {
  const { item } = useCanvasStatic();
  const { hints, authoredCount } = buildHintLadder(item);
  const [shown, setShown] = useState(() => revealedHintCount(item.id));
  // The panel stays mounted as the studio moves between problems, so without this
  // the next problem opened with the previous one's reveal count.
  useEffect(() => {
    setShown(revealedHintCount(item.id));
  }, [item.id]);
  const reveal = () => {
    setShown((s) => {
      const next = s + 1;
      rememberRevealedHints(item.id, next);
      return next;
    });
  };
  if (hints.length === 0) {
    return (
      <EmptyState
        icon={<LightbulbIcon className="h-5 w-5" />}
        title="No hints yet"
        hint="This problem's tags have no hint cards."
      />
    );
  }
  const visible = Math.min(shown, hints.length);
  return (
    <div className="reference-panel reference-panel--hints coach-type nodrag flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
      <div className="flex shrink-0 items-center justify-between gap-2 px-0.5">
        <span className="coach-type__meta">
          {visible}/{hints.length} revealed
        </span>
        <div className="w-20">
          <Meter value={visible} max={hints.length} tone="accent" height={4} />
        </div>
      </div>
      <div className="reference-panel__stack nowheel flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-0.5">
        {hints.slice(0, visible).map((h, i) => (
          <Banner
            key={i}
            tone="accent"
            label={i < authoredCount ? `Hint ${i + 1} · for this problem` : `Hint ${i + 1}`}
          >
            {h}
          </Banner>
        ))}
      </div>
      {visible < hints.length ? (
        <Btn variant="primary" size="sm" onClick={reveal} className="shrink-0 self-start">
          Reveal next
        </Btn>
      ) : (
        <Hint>All hints revealed.</Hint>
      )}
    </div>
  );
}
