import { useMemo } from 'react';
import { AlertTriangleIcon, CheckIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { useProgressMistakes, resolveMistake, clearMistakesForProblem } from '@/store/persistence';
import { useCanvasStatic, Btn, EmptyState, nodeText } from '@/surfaces/collaboration/canvas';

/** Mistake log: wrong Checkpoint answers collected for review (Notes tab panel). */
export function MistakesPanelBody() {
  const { item } = useCanvasStatic();
  const mistakes = useProgressMistakes();
  const mine = useMemo(() => mistakes.filter((m) => m.problemId === item.id), [mistakes, item.id]);

  if (mine.length === 0) {
    return (
      <div className="practice-panel practice-panel--mistakes mistake-log-panel mistake-log-panel--empty mistake-log-panel--embedded flex min-h-0 flex-1 flex-col">
        <EmptyState
          icon={<AlertTriangleIcon className="h-5 w-5" />}
          title="No mistakes logged"
          hint="Wrong Checkpoint answers land here for review."
        />
      </div>
    );
  }

  return (
    <section className="practice-panel practice-panel--mistakes nodrag mistake-log-panel mistake-log-panel--embedded flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
      <div className="flex shrink-0 items-center justify-between gap-2 px-0.5">
        <span className={cn('text-ink3', nodeText.xs)}>{mine.length} to review</span>
        <Btn variant="danger" size="xs" onClick={() => clearMistakesForProblem(item.id)}>
          Clear
        </Btn>
      </div>
      <div className="mistake-log-list nowheel min-h-0 flex-1 overflow-y-auto">
        {mine.map((m) => (
          <article key={m.id} className="mistake-card">
            <span className="mistake-card__label">Wrong answer</span>
            <div className={cn('mistake-card__prompt leading-snug', nodeText.base)}>{m.prompt}</div>
            <div className="mistake-card__answers">
              <div className="mistake-answer mistake-answer--bad">
                <span>you</span>
                <strong>{m.picked}</strong>
              </div>
              <div className="mistake-answer mistake-answer--good">
                <span>right</span>
                <strong>{m.answer}</strong>
              </div>
            </div>
            <div className="mistake-card__actions flex flex-wrap items-center gap-1.5 pt-0.5">
              <Btn
                variant="ghost"
                size="xs"
                onClick={() => resolveMistake(m.id)}
                title="Mark resolved on this device"
              >
                <CheckIcon className="mr-1 h-3 w-3" aria-hidden />
                Resolved
              </Btn>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
