import type { TechSkillDef } from '@/content/techSkills.data';
import { useState } from 'react';
import { TECH_COMPARISONS, type TechComparison } from '@linearbits/encyclopedia/comparisons';
import { TechSkillIcon } from './TechSkillIcon';

export function TechComparisonPanel({
  skillById,
  onSelectSkill,
  skills,
  comparisonId,
  setComparisonId,
  customLeft,
  customRight,
  setCustomLeft,
  setCustomRight,
  useCustomPair,
  setUseCustomPair,
  onCopyText,
  copied,
}: {
  skillById: ReadonlyMap<string, TechSkillDef>;
  onSelectSkill: (id: string) => void;

  skills: readonly TechSkillDef[];
  comparisonId: string;
  setComparisonId: (id: string) => void;
  customLeft: string;
  customRight: string;
  setCustomLeft: (id: string) => void;
  setCustomRight: (id: string) => void;
  useCustomPair: boolean;
  setUseCustomPair: (value: boolean) => void;
  onCopyText: (text: string) => void;
  copied: boolean;
}) {
  const activeMatchup: TechComparison | undefined =
    TECH_COMPARISONS.find((c) => c.id === comparisonId) ?? TECH_COMPARISONS[0];
  const leftSkill = skillById.get(customLeft);
  const rightSkill = skillById.get(customRight);
  const [query, setQuery] = useState('');
  const dimensions =
    activeMatchup?.dimensions.filter((dim) =>
      [dim.dimension, ...Object.values(dim.breakdown)]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    ) ?? [];

  const copyComparison = () => {
    if (!activeMatchup) return;
    const names = activeMatchup.skillIds.map((id) => skillById.get(id)?.name ?? id);
    onCopyText(
      [
        activeMatchup.title,
        activeMatchup.summary,
        ['Dimension', ...names].join('\t'),
        ...dimensions.map((dim) =>
          [dim.dimension, ...activeMatchup.skillIds.map((id) => dim.breakdown[id] ?? '—')].join(
            '\t',
          ),
        ),
      ].join('\n'),
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-ink">Head-to-Head Architecture Comparator</h2>
          <p className="text-xs text-ink3">
            Inspect curated production matchups or compare any two encyclopedia skills side by side.
          </p>
        </div>
        <button
          tabIndex={0}
          type="button"
          onClick={() => setUseCustomPair(!useCustomPair)}
          className="rounded border border-line bg-panel2 px-2.5 py-1 text-xs font-medium text-ink2 hover:text-ink"
        >
          {useCustomPair ? 'View curated matchups' : 'Compare custom pair'}
        </button>
      </div>

      {!useCustomPair && activeMatchup ? (
        <div className="space-y-3">
          <label className="block text-xs font-medium text-ink2">
            Matchup
            <select
              value={activeMatchup.id}
              onChange={(e) => {
                setComparisonId(e.target.value);
                setQuery('');
              }}
              className="mt-1 block w-full max-w-md rounded border border-line bg-panel px-2.5 py-1.5 text-xs text-ink"
            >
              {TECH_COMPARISONS.map((comp) => (
                <option key={comp.id} value={comp.id}>
                  {comp.title} ({comp.domain})
                </option>
              ))}
            </select>
          </label>
          <p className="text-xs text-ink2">{activeMatchup.summary}</p>
          <div className="flex flex-wrap gap-1.5">
            {activeMatchup.skillIds.map((id) => {
              const target = skillById.get(id);
              if (!target) return null;
              return (
                <button
                  tabIndex={0}
                  key={id}
                  type="button"
                  onClick={() => onSelectSkill(id)}
                  className="tech-related-chip"
                >
                  <TechSkillIcon skillId={id} lucideName={target.icon} size="xs" />
                  {target.name}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              className="tech-filter-input"
              type="search"
              aria-label="Filter comparison dimensions"
              placeholder="Filter dimensions"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button
              tabIndex={!dimensions.length ? -1 : 0}
              type="button"
              className="tech-copy-code"
              disabled={!dimensions.length}
              onClick={copyComparison}
            >
              {copied ? 'Copied comparison' : 'Copy comparison'}
            </button>
          </div>
          {dimensions.length === 0 ? (
            <p role="status" className="text-xs text-ink3">
              No matching dimensions.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-line bg-panel">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-line bg-panel2">
                    <th className="p-2.5 font-semibold text-ink">Dimension</th>
                    {activeMatchup.skillIds.map((id) => (
                      <th key={id} className="p-2.5 font-semibold text-ink">
                        {skillById.get(id)?.name ?? id}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {dimensions.map((dim) => (
                    <tr key={dim.dimension} className="border-b border-line/60">
                      <td className="p-2.5 font-medium text-ink">{dim.dimension}</td>
                      {activeMatchup.skillIds.map((id) => (
                        <td key={id} className="p-2.5 text-ink2">
                          {dim.breakdown[id] ?? '—'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="grid gap-2 md:grid-cols-2">
            {activeMatchup.winnersByConstraint.map((w) => (
              <div
                key={w.constraint}
                className="rounded-lg border border-line bg-panel p-3 text-xs"
              >
                <p className="font-semibold text-ink">When {w.constraint}:</p>
                <p className="mt-1 text-accent">
                  Choose {skillById.get(w.winnerId)?.name ?? w.winnerId}
                </p>
                <p className="mt-0.5 text-ink3">{w.rationale}</p>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium text-ink2">
              First technology
              <select
                value={customLeft}
                onChange={(e) => {
                  if (e.target.value === customRight) setCustomRight(customLeft);
                  setCustomLeft(e.target.value);
                }}
                className="mt-1 block w-full rounded border border-line bg-panel px-2.5 py-1.5 text-xs text-ink"
              >
                {skills.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-medium text-ink2">
              Second technology
              <select
                value={customRight}
                onChange={(e) => {
                  if (e.target.value === customLeft) setCustomLeft(customRight);
                  setCustomRight(e.target.value);
                }}
                className="mt-1 block w-full rounded border border-line bg-panel px-2.5 py-1.5 text-xs text-ink"
              >
                {skills.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <button
            tabIndex={0}
            type="button"
            className="tech-chip-btn"
            onClick={() => {
              setCustomLeft(customRight);
              setCustomRight(customLeft);
            }}
          >
            Swap technologies
          </button>
          <div className="grid gap-3 md:grid-cols-2">
            {[leftSkill, rightSkill].map((item, idx) =>
              item ? (
                <div
                  key={`${item.id}-${idx}`}
                  className="rounded-lg border border-line bg-panel p-3.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      tabIndex={0}
                      type="button"
                      onClick={() => onSelectSkill(item.id)}
                      className="font-semibold text-ink hover:text-accent"
                    >
                      {item.name} →
                    </button>
                    <span className="rounded bg-panel2 px-1.5 py-0.5 text-2xs text-ink3">
                      {item.kind}
                    </span>
                  </div>
                  <p className="mt-1 text-ink3">{item.summary}</p>
                  <p className="mt-2 font-semibold text-ink">When to use</p>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-ink2">
                    {(item.whenToUse ?? []).slice(0, 3).map((u) => (
                      <li key={u}>{u}</li>
                    ))}
                  </ul>
                  <p className="mt-2 font-semibold text-ink">When to avoid</p>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-ink3">
                    {(item.whenNot ?? []).slice(0, 3).map((n) => (
                      <li key={n}>{n}</li>
                    ))}
                  </ul>
                </div>
              ) : null,
            )}
          </div>
        </div>
      )}
    </div>
  );
}
