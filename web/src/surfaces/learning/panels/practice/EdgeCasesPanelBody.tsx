import { EDGE_CASE_LABELS, useEdgeCases } from '@/store/practice/edgeCases';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { SaveToAccountHint } from '@/shell/SaveToAccountHint';

import { useCanvasStatic, CheckRow, Hint, Meter, Pill } from '@/surfaces/collaboration/canvas';
/**
 * #58 Edge-case finder: a checklist of cases that break naive solutions. The
 * list is open to everyone; ticks are kept in this browser for guests and Free
 * accounts, and in the account with Pro.
 */
export function EdgeCasesPanelBody() {
  const { item } = useCanvasStatic();
  const [done, toggle] = useEdgeCases(item.id);
  const { canSave } = usePersonalizationAccess();
  const count = EDGE_CASE_LABELS.filter((c) => done[c]).length;
  const all = count === EDGE_CASE_LABELS.length;
  return (
    <div className="practice-panel practice-panel--edge-cases nodrag flex flex-col gap-1.5">
      <div className="edge-cases-head flex items-center justify-between gap-2">
        {/* The Input editor is a visualize-mode panel; in learn mode it does not
            exist, so this pointed at a control the learner cannot open. */}
        <Hint>{all ? 'All considered ✓' : 'Tick each one off as you check it.'}</Hint>
        <Pill tone={all ? 'good' : 'muted'}>
          {count}/{EDGE_CASE_LABELS.length}
        </Pill>
      </div>
      <Meter
        value={count}
        max={EDGE_CASE_LABELS.length}
        tone={all ? 'good' : 'accent'}
        height={4}
      />
      <div className="edge-cases-list flex flex-col">
        {EDGE_CASE_LABELS.map((c) => (
          <CheckRow
            key={c}
            checked={!!done[c]}
            onChange={() => {
              if (canSave) toggle(c);
            }}
          >
            {c}
          </CheckRow>
        ))}
      </div>
      {count > 0 ? <SaveToAccountHint source="edge-case-checklist" what="your checklist" /> : null}
    </div>
  );
}
