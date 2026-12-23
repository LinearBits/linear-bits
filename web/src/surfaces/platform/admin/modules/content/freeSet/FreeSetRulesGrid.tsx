import { useMemo } from 'react';
import { AlertTriangleIcon } from 'lucide-react';
import { consoleChrome } from '@admin/shell/console';
import { FixedPolicyNote, FreeSetGate } from './FreeSetGate';
import type { FreeSetModel } from './useFreeSetModel';
import {
  buildCourseRuleRows,
  countFreedByRules,
  hasCategoryRules,
  orphanRuleCourseIds,
} from './freeSetRules';

export function FreeSetRulesGrid({ model }: { model: FreeSetModel }) {
  return (
    <FreeSetGate model={model}>
      <RulesSummary model={model} />
    </FreeSetGate>
  );
}

function RulesSummary({ model }: { model: FreeSetModel }) {
  const rows = useMemo(() => buildCourseRuleRows(model.courses), [model.courses]);
  const rules = model.settings.rules;
  const freed = useMemo(() => countFreedByRules(rows, rules), [rows, rules]);
  const orphans = useMemo(
    () => (model.catalogLoaded ? orphanRuleCourseIds(rows, rules) : []),
    [model.catalogLoaded, rows, rules],
  );
  const courseNames = useMemo(
    () => new Map(rows.map((row) => [row.id.toLowerCase(), row.title])),
    [rows],
  );
  const courseName = (id: string) => courseNames.get(id.trim().toLowerCase()) ?? id;

  return (
    <div className="space-y-2">
      <p className={consoleChrome.metaLabel}>Free by category</p>
      <FixedPolicyNote version={model.policyVersion}>
        Category rules are shown for inspection.
      </FixedPolicyNote>
      {!model.active ? (
        <p className="text-[11px] text-warn">
          The policy is inactive; these rules are not in force.
        </p>
      ) : null}
      {model.catalogLoaded ? (
        <p className="text-[11px] text-ink3">
          {freed} problem placements covered by category rules in the current catalog.
        </p>
      ) : (
        <p className="text-[11px] text-warn">
          The catalog could not be read, so rule coverage is unavailable.
        </p>
      )}
      {hasCategoryRules(rules) ? (
        <dl className="space-y-1.5 text-xs">
          {rules.difficulties.length ? (
            <div>
              <dt className="text-[11px] font-semibold text-ink3">Every course</dt>
              <dd>{rules.difficulties.join(', ')} problems</dd>
            </div>
          ) : null}
          {rules.courseIds.length ? (
            <div>
              <dt className="text-[11px] font-semibold text-ink3">Whole courses</dt>
              <dd>{rules.courseIds.map(courseName).join(', ')}</dd>
            </div>
          ) : null}
          {Object.entries(rules.courseDifficulties).map(([courseId, levels]) => (
            <div key={courseId}>
              <dt className="text-[11px] font-semibold text-ink3">{courseName(courseId)}</dt>
              <dd>{levels.join(', ')} problems</dd>
            </div>
          ))}
          <div>
            <dt className="text-[11px] font-semibold text-ink3">Signed-out access</dt>
            <dd>{rules.guestPreview ? 'Included' : 'Not included'}</dd>
          </div>
        </dl>
      ) : (
        <p className="text-[11px] text-ink3">No category rules are stored.</p>
      )}
      {orphans.length ? (
        <p className="flex items-start gap-1.5 text-[11px] text-warn">
          <AlertTriangleIcon className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
          Rules reference missing or archived courses: {orphans.join(', ')}.
        </p>
      ) : null}
    </div>
  );
}
