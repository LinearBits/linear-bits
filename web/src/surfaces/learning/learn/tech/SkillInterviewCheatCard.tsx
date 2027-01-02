import { useMemo, useState } from 'react';
import {
  AlertTriangleIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  CopyIcon,
  ShieldCheckIcon,
  SparklesIcon,
} from 'lucide-react';
import type { TechSkillDef } from '@/content/techSkills.data';
import { useTechCopy } from './TechSkillDrills';

function buildCheatMarkdown(skill: TechSkillDef): string {
  const lines: string[] = [`# 60-Second Interview Refresher — ${skill.name}`, '', skill.summary];
  if (skill.scaleProfile?.latencyTier || skill.scaleProfile?.throughputTier) {
    lines.push(
      '',
      `> Scale envelope: ${[skill.scaleProfile.latencyTier, skill.scaleProfile.throughputTier]
        .filter(Boolean)
        .join(' · ')}`,
    );
  }
  if (skill.whenToUse?.length) {
    lines.push('', '## Choose it when', ...skill.whenToUse.slice(0, 3).map((u) => `- ${u}`));
  }
  if (skill.whenNot?.length) {
    lines.push('', '## Avoid it when', ...skill.whenNot.slice(0, 2).map((n) => `- ${n}`));
  }
  if (skill.pitfalls?.length) {
    lines.push(
      '',
      '## Failure Modes to Name',
      ...skill.pitfalls.slice(0, 3).map((p) => `- **${p.title}**: ${p.detail ?? ''}`),
    );
  }
  if (skill.cheatSheet?.length) {
    lines.push(
      '',
      '## Core Vocabulary',
      ...skill.cheatSheet.slice(0, 4).map((c) => `- **${c.term}**: ${c.meaning}`),
    );
  }
  return lines.join('\n');
}

export function SkillInterviewCheatCard({ skill }: { skill: TechSkillDef }) {
  const [expanded, setExpanded] = useState(false);
  const { copied, copy } = useTechCopy();

  const useCases = skill.whenToUse?.slice(0, 3) ?? [];
  const avoidCases = skill.whenNot?.slice(0, 2) ?? [];
  const pitfalls = skill.pitfalls?.slice(0, 3) ?? [];
  const glossary = skill.cheatSheet?.slice(0, 4) ?? [];
  const hasContent =
    useCases.length > 0 || avoidCases.length > 0 || pitfalls.length > 0 || glossary.length > 0;

  const briefMarkdown = useMemo(() => buildCheatMarkdown(skill), [skill]);

  if (!hasContent) return null;

  return (
    <section
      aria-label={`60-second interview cheat card for ${skill.name}`}
      className="mb-4 rounded-lg border border-edge bg-panel px-3.5 py-2.5 text-xs"
      data-testid="skill-interview-cheat-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <SparklesIcon className="h-3.5 w-3.5 text-accent" aria-hidden />
          <span className="font-semibold text-ink">60-Second Interview Cheat Card</span>
          <span className="text-ink3">
            {useCases.length} trade-offs · {pitfalls.length} failure modes
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            tabIndex={0}
            type="button"
            onClick={() => void copy(briefMarkdown)}
            className="inline-flex items-center gap-1 rounded border border-edge bg-panel2 px-2 py-1 text-xs font-medium text-ink2 transition-colors hover:border-accent/50 hover:text-ink active:scale-[0.98]"
          >
            {copied ? (
              <CheckIcon className="h-3 w-3 text-good" aria-hidden />
            ) : (
              <CopyIcon className="h-3 w-3" aria-hidden />
            )}
            {copied ? 'Copied brief' : 'Copy 60s brief'}
          </button>
          <button
            tabIndex={0}
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded border border-accent/40 bg-accent-bg px-2.5 py-1 text-xs font-semibold text-accent transition-colors hover:bg-accent/15 active:scale-[0.98]"
          >
            {expanded ? 'Hide refresher' : 'Show refresher'}
            {expanded ? (
              <ChevronUpIcon className="h-3.5 w-3.5" aria-hidden />
            ) : (
              <ChevronDownIcon className="h-3.5 w-3.5" aria-hidden />
            )}
          </button>
        </div>
      </div>

      {expanded ? (
        <div className="mt-3 grid gap-3 border-t border-edge/70 pt-3 md:grid-cols-2">
          {useCases.length > 0 || avoidCases.length > 0 ? (
            <div className="space-y-2 rounded-md border border-edge/70 bg-panel2 p-2.5">
              <div className="flex items-center gap-1.5 font-semibold text-ink">
                <ShieldCheckIcon className="h-3.5 w-3.5 text-good" aria-hidden />
                Trade-Off Boundaries
              </div>
              {useCases.length > 0 ? (
                <ul className="space-y-1 text-ink2">
                  {useCases.map((item) => (
                    <li key={item}>
                      <span className="font-semibold text-good">Use: </span>
                      {item}
                    </li>
                  ))}
                </ul>
              ) : null}
              {avoidCases.length > 0 ? (
                <ul className="space-y-1 text-ink2">
                  {avoidCases.map((item) => (
                    <li key={item}>
                      <span className="font-semibold text-warn">Avoid: </span>
                      {item}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          {pitfalls.length > 0 ? (
            <div className="space-y-2 rounded-md border border-edge/70 bg-panel2 p-2.5">
              <div className="flex items-center gap-1.5 font-semibold text-ink">
                <AlertTriangleIcon className="h-3.5 w-3.5 text-warn" aria-hidden />
                Failure Modes to Mention
              </div>
              <ul className="space-y-1.5 text-ink2">
                {pitfalls.map((pitfall) => (
                  <li key={pitfall.title}>
                    <span className="font-semibold text-ink">{pitfall.title}: </span>
                    {pitfall.detail}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {glossary.length > 0 ? (
            <div className="space-y-1.5 rounded-md border border-edge/70 bg-panel2 p-2.5 md:col-span-2">
              <span className="block font-semibold text-ink">Rapid-Fire Vocabulary</span>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {glossary.map((entry) => (
                  <div key={entry.term} className="text-ink2">
                    <span className="font-mono font-semibold text-accent">{entry.term}</span>
                    <span> — {entry.meaning}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
