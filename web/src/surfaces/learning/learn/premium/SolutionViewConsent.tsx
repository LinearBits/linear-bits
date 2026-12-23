import { XIcon } from 'lucide-react';
import type { SolutionViewGate } from './solutionViewGate';

/**
 * Stands in for any reveal of the reference solution until a signed-in learner
 * agrees to the view being recorded for certification integrity.
 */
export function SolutionViewConsent({
  gate,
  title,
  onClose,
}: {
  gate: SolutionViewGate;
  title: string;
  onClose?: () => void;
}) {
  return (
    <aside className="tal-run__reference-peek" aria-label={title}>
      <div className="tal-run__reference-head">
        <span>{title}</span>
        {onClose ? (
          <button
            tabIndex={0}
            type="button"
            aria-label={`Close ${title.toLowerCase()}`}
            onClick={onClose}
          >
            <XIcon className="h-3 w-3" aria-hidden />
          </button>
        ) : null}
      </div>
      <p className="tal-run__reference-same">
        Seeing the reference marks your next passing run on this problem as assisted: it still
        completes the problem, but does not count toward certifications. Any prior unassisted pass
        remains valid, and you can start a fresh Recall attempt later to earn an unassisted pass.
      </p>
      {gate.failed ? (
        <p className="tal-run__reference-same" role="alert">
          The reference could not be opened. Try again.
        </p>
      ) : null}
      <button
        tabIndex={gate.recording ? -1 : 0}
        type="button"
        className="tal-run__reference-toggle"
        disabled={gate.recording}
        onClick={gate.accept}
      >
        {gate.recording ? 'Opening…' : 'Show reference'}
      </button>
    </aside>
  );
}
