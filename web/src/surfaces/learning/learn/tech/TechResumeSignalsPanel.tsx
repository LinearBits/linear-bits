import { useTimedKey } from '@/lib/hooks/useTimedKey';
import {
  AlertTriangleIcon,
  BriefcaseIcon,
  CheckIcon,
  CheckCircle2Icon,
  CopyIcon,
  FileTextIcon,
  SearchCheckIcon,
  SparklesIcon,
  TagIcon,
} from 'lucide-react';
import type { TechSkillDef } from '@/content/techSkills.data';
import { useTechCopy } from './TechSkillDrills';
import type { ResumeSkillMatch } from './useResumeSkillOverlay';

const LEVEL_META = {
  foundational: { label: 'Foundational', hint: 'Scoped delivery & accurate primitives' },
  production: { label: 'Production', hint: 'Reliability, debugging & trade-offs' },
  staff: { label: 'Staff / Principal', hint: 'Org guardrails, scale & build-vs-buy' },
} as const;

export function TechResumeSignalsPanel({
  skill,
  resumeMatch,
  jobsEnabled,
  onNavigate,
}: {
  skill: TechSkillDef;
  resumeMatch?: ResumeSkillMatch | undefined;
  jobsEnabled: boolean;
  onNavigate: (href: string) => void;
}) {
  const { copy } = useTechCopy();
  const { key: copiedPattern, mark: markCopied } = useTimedKey<string>(1600);
  const signals = skill.resumeSignals;

  if (!signals) {
    return (
      <div className="rounded-lg border border-edge bg-panel p-4 text-xs text-ink3">
        Resume expertise signals are not published for {skill.name} yet.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {resumeMatch ? (
        <section
          className="rounded-lg border border-accent/40 bg-accent-bg p-3.5"
          aria-label="Matched on your resume"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileTextIcon className="h-4 w-4 text-accent" aria-hidden />
              <h3 className="m-0 text-xs font-semibold text-ink">Detected on your parsed resume</h3>
              <span className="tech-cmdk-badge is-accent">
                {resumeMatch.declaredInSkills ? 'In Skills' : 'Mentioned in experience'}
              </span>
              {resumeMatch.resumeCategory ? (
                <span className="tech-facet">{resumeMatch.resumeCategory}</span>
              ) : null}
            </div>
            {jobsEnabled ? (
              <button
                tabIndex={0}
                type="button"
                className="tech-header-action"
                onClick={() => onNavigate('/jobs/resumes')}
              >
                Edit in Resume Studio →
              </button>
            ) : null}
          </div>
          <ul className="mt-2.5 space-y-1.5">
            {resumeMatch.evidence.map((ev, idx) => (
              <li
                key={`${ev.source}-${idx}`}
                className="rounded border border-edge bg-panel px-2.5 py-2 text-xs text-ink2"
              >
                <span className="mr-2 font-mono text-2xs uppercase tracking-wide text-ink3">
                  {ev.source === 'experience'
                    ? [ev.role, ev.company].filter(Boolean).join(' · ') || 'Experience'
                    : ev.source === 'project'
                      ? ev.projectName
                        ? `Project · ${ev.projectName}`
                        : 'Project'
                      : ev.source}
                </span>
                <span>{ev.snippet}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="tech-wb-section">
        <div className="tech-wb-section__head">
          <h3 className="tech-wb-section__title">
            <SparklesIcon className="h-3.5 w-3.5 text-accent" aria-hidden />
            Expertise Bar by Seniority
          </h3>
          <span className="tech-facet">{signals.canonicalCategory}</span>
        </div>
        <div className="grid gap-2.5 md:grid-cols-3">
          {signals.expertiseLevels.map((lvl) => {
            const meta = LEVEL_META[lvl.level];
            return (
              <div key={lvl.level} className="rounded-md border border-edge bg-panel2/60 p-3">
                <p className="text-xs font-semibold text-ink">{meta.label}</p>
                <p className="mt-0.5 text-2xs text-ink3">{meta.hint}</p>
                <ul className="mt-2 space-y-1.5">
                  {lvl.signals.map((sig) => (
                    <li
                      key={sig}
                      className="flex items-start gap-1.5 text-xs leading-snug text-ink2"
                    >
                      <CheckCircle2Icon className="mt-0.5 h-3 w-3 shrink-0 text-good" aria-hidden />
                      <span>{sig}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <section className="tech-wb-section">
          <div className="tech-wb-section__head">
            <h3 className="tech-wb-section__title">
              <CheckCircle2Icon className="h-3.5 w-3.5 text-good" aria-hidden />
              Strong Resume Bullet Patterns
            </h3>
          </div>
          <ul className="space-y-2">
            {signals.strongBulletPatterns.map((pattern) => (
              <li
                key={pattern}
                className="group flex items-start justify-between gap-2 rounded-md border border-edge bg-panel2/50 p-2.5 text-xs leading-relaxed text-ink2"
              >
                <span>{pattern}</span>
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => {
                    void copy(pattern).then((ok) => {
                      if (ok) markCopied(pattern);
                    });
                  }}
                  className="tech-copy-code shrink-0"
                  aria-label={copiedPattern === pattern ? 'Copied' : 'Copy bullet pattern'}
                >
                  {copiedPattern === pattern ? (
                    <CheckIcon className="h-3 w-3" />
                  ) : (
                    <CopyIcon className="h-3 w-3" />
                  )}
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="tech-wb-section">
          <div className="tech-wb-section__head">
            <h3 className="tech-wb-section__title">
              <AlertTriangleIcon className="h-3.5 w-3.5 text-warn" aria-hidden />
              Weak / Red-Flag Phrasing
            </h3>
          </div>
          <ul className="space-y-2">
            {signals.weakBulletFlags.map((flag) => (
              <li
                key={flag}
                className="rounded-md border border-warn/30 bg-warn/5 p-2.5 text-xs leading-relaxed text-ink2"
              >
                {flag}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <section className="tech-wb-section">
          <div className="tech-wb-section__head">
            <h3 className="tech-wb-section__title">
              <SearchCheckIcon className="h-3.5 w-3.5 text-accent" aria-hidden />
              How Interviewers Verify This Claim
            </h3>
          </div>
          <ol className="list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-ink2">
            {signals.verificationHints.map((hint) => (
              <li key={hint}>{hint}</li>
            ))}
          </ol>
        </section>

        <section className="tech-wb-section space-y-3">
          <div>
            <h3 className="tech-wb-section__title mb-2">
              <BriefcaseIcon className="h-3.5 w-3.5 text-ink3" aria-hidden />
              Typical Roles
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {signals.typicalRoles.map((role) => (
                <span key={role} className="tech-facet">
                  {role}
                </span>
              ))}
            </div>
          </div>
          <div>
            <h3 className="tech-wb-section__title mb-2">
              <TagIcon className="h-3.5 w-3.5 text-ink3" aria-hidden />
              ATS &amp; Parser Aliases
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {signals.atsAliases.map((alias) => (
                <span
                  key={alias}
                  className="rounded border border-edge bg-panel2 px-2 py-0.5 font-mono text-2xs text-ink2"
                >
                  {alias}
                </span>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
