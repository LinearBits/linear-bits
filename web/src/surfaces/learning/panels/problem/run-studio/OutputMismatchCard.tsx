import { CircleAlertIcon } from 'lucide-react';
import type { OutputMismatch } from './outputDiff';

/** Where actual and expected output first diverge, with the divergent tails highlighted. */
export function OutputMismatchCard({ mismatch }: { mismatch: OutputMismatch }) {
  return (
    <div className="tal-run__mismatch" role="note" aria-label="First output difference">
      <span className="tal-run__mismatch-title">
        <CircleAlertIcon className="h-3 w-3" aria-hidden />
        Differs from {mismatch.location}
      </span>
      <div className="tal-run__mismatch-rows">
        <div>
          <span>expected</span>
          <code>
            {mismatch.expected.before}
            <mark>{mismatch.expected.divergent || '∅ (ends here)'}</mark>
          </code>
        </div>
        <div>
          <span>actual</span>
          <code>
            {mismatch.actual.before}
            <mark>{mismatch.actual.divergent || '∅ (ends here)'}</mark>
          </code>
        </div>
      </div>
    </div>
  );
}
