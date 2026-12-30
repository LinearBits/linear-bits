import type { TechSkillDef } from '@/content/techSkills.data';
import { useState, type Dispatch, type SetStateAction } from 'react';
import { REFERENCE_STACKS, type ReferenceStack } from '@linearbits/encyclopedia/stacks';

export function TechStackPanel({
  skillById,
  onSelectSkill,
  stackId,
  setStackId,
  checkedItems,
  setCheckedItems,
}: {
  skillById: ReadonlyMap<string, TechSkillDef>;
  onSelectSkill: (id: string) => void;

  stackId: string;
  setStackId: (id: string) => void;
  checkedItems: Record<string, boolean>;
  setCheckedItems: Dispatch<SetStateAction<Record<string, boolean>>>;
}) {
  const stack: ReferenceStack | undefined =
    REFERENCE_STACKS.find((s) => s.id === stackId) ?? REFERENCE_STACKS[0];
  const [remainingOnly, setRemainingOnly] = useState(false);
  if (!stack) return null;
  const mergedChecks = stack.skillIds.flatMap((id) => {
    const sk = skillById.get(id);
    return (sk?.productionChecklist ?? []).map((item) => ({
      key: `${stack.id}:${id}:${item}`,
      skillName: sk?.name ?? id,
      item,
    }));
  });
  const completedCount = mergedChecks.filter((c) => checkedItems[c.key]).length;
  const visibleChecks = remainingOnly
    ? mergedChecks.filter((c) => !checkedItems[c.key])
    : mergedChecks;

  const resetStack = () => {
    setCheckedItems((prev) => {
      const next = { ...prev };
      for (const check of mergedChecks) delete next[check.key];
      return next;
    });
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-ink">
          Reference Production Architecture Stacks
        </h2>
        <p className="text-xs text-ink3">
          Battle-tested multi-layer stacks with target SLOs, failure drills, and unified launch
          checklists.
        </p>
      </div>
      <label className="block text-xs font-medium text-ink2">
        Architecture blueprint
        <select
          value={stack.id}
          onChange={(e) => setStackId(e.target.value)}
          className="mt-1 block w-full max-w-md rounded border border-line bg-panel px-2.5 py-1.5 text-xs text-ink"
        >
          {REFERENCE_STACKS.map((st) => (
            <option key={st.id} value={st.id}>
              {st.title} — {st.targetSlo}
            </option>
          ))}
        </select>
      </label>
      <div className="rounded-lg border border-line bg-panel p-3.5 text-xs">
        <p className="font-semibold text-ink">{stack.tagline}</p>
        <p className="mt-1 text-ink3">
          Target SLO: <span className="text-ink2">{stack.targetSlo}</span> · Workload:{' '}
          <span className="text-ink2">{stack.workloadProfile}</span>
        </p>
        <div className="mt-3 space-y-2">
          {stack.layers.map((layer) => (
            <div key={layer.layer} className="rounded border border-line/70 bg-panel2 p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-ink">{layer.layer}</span>
                <div className="flex flex-wrap gap-1">
                  {layer.skillIds.map((id) => {
                    const sk = skillById.get(id);
                    return sk ? (
                      <button
                        tabIndex={0}
                        key={id}
                        type="button"
                        onClick={() => onSelectSkill(id)}
                        className="tech-related-chip"
                      >
                        {sk.name}
                      </button>
                    ) : null;
                  })}
                </div>
              </div>
              <p className="mt-1 text-ink2">{layer.responsibility}</p>
              <p className="mt-0.5 text-ink3">{layer.notes}</p>
            </div>
          ))}
        </div>
      </div>
      {mergedChecks.length > 0 ? (
        <div className="rounded-lg border border-line bg-panel p-3.5 text-xs">
          <p className="font-semibold text-ink">
            Pre-Launch Stack Readiness Audit ({completedCount}/{mergedChecks.length} verified)
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              tabIndex={0}
              type="button"
              className="tech-chip-btn"
              aria-pressed={remainingOnly}
              onClick={() => setRemainingOnly(!remainingOnly)}
            >
              Remaining only
            </button>
            <button
              tabIndex={!completedCount ? -1 : 0}
              type="button"
              className="tech-chip-btn"
              disabled={!completedCount}
              onClick={resetStack}
            >
              Reset this stack
            </button>
          </div>
          <div className="mt-2 space-y-1.5">
            {visibleChecks.length === 0 ? <p role="status">All checks verified.</p> : null}
            {visibleChecks.map((check) => (
              <label key={check.key} className="flex items-start gap-2 text-ink2">
                <input
                  type="checkbox"
                  checked={Boolean(checkedItems[check.key])}
                  onChange={() =>
                    setCheckedItems((prev) => ({ ...prev, [check.key]: !prev[check.key] }))
                  }
                  className="mt-0.5"
                />
                <span>
                  <strong className="text-ink">[{check.skillName}]</strong> {check.item}
                </span>
              </label>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
