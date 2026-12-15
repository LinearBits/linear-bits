import { useEffect, useMemo, useState } from 'react';
import { useMlGate } from '@/hooks/useMlInsight';
import { fetchMlTool } from '@/platform/api/mlApi';
import {
  approachLabel,
  codeInsightPayload,
  createTaskLimiter,
  MIN_PASSIVE_CONFIDENCE,
} from '@/hooks/codeInsight';
import { MlBadge } from '@linearbits/design/components/MlBadge';

/**
 * Every history row shares one gate: two approach reads in flight at most, and a
 * row that scrolls away before its turn never spends its request.
 */
const scheduleApproachRead = createTaskLimiter(2);

/**
 * The model's name for an accepted submission's approach ("Two pointers"),
 * asked only while the row is on screen or open and only once its source is in
 * hand — a server row's code arrives when it is expanded, never on list mount.
 * The body matches the Analyze popover's, so a submission that is also the
 * editor's code is answered from the shared cache. Quiet on every miss.
 */
export function SubmissionApproachChip({
  code,
  language,
  active,
}: {
  code: string | undefined;
  language: string;
  /** The row is visible in the list or expanded. */
  active: boolean;
}) {
  const { gate, owner } = useMlGate('tools');
  const payload = useMemo(
    () => (code ? codeInsightPayload(code, language) : null),
    [code, language],
  );
  const answerKey =
    gate === 'open' && owner && payload ? `${owner}\0${JSON.stringify(payload)}` : null;
  const [answer, setAnswer] = useState<{ key: string; label: string | null } | null>(null);
  const settled = answer !== null && answer.key === answerKey;
  const shouldAsk = answerKey !== null && active && !settled;

  useEffect(() => {
    if (!shouldAsk || !answerKey || !payload) return;
    const controller = new AbortController();
    void scheduleApproachRead(() => fetchMlTool('approach', payload), controller.signal).then(
      (outcome) => {
        if (!outcome || controller.signal.aborted) return;
        const result = outcome.available ? outcome.result : null;
        const named =
          result &&
          typeof result.approach === 'string' &&
          typeof result.confidence === 'number' &&
          result.confidence >= MIN_PASSIVE_CONFIDENCE
            ? approachLabel(result.approach)
            : null;
        setAnswer({ key: answerKey, label: named });
      },
    );
    return () => controller.abort();
  }, [answerKey, payload, shouldAsk]);

  const label = settled ? (answer?.label ?? null) : null;
  if (!label) return null;
  return (
    <span
      className="ml-1.5 inline-flex items-center gap-1 rounded bg-panel2 px-1 align-middle font-medium text-ink3"
      title="Approach estimated from the code by a model"
      data-testid="submission-approach"
    >
      <MlBadge />
      <span className="sr-only">Approach, estimated: </span>
      {label}
    </span>
  );
}
