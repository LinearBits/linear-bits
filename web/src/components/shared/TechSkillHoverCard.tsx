import { useEffect, useState, type ReactNode } from 'react';
import { ArrowRightIcon, MessageSquareTextIcon, SparklesIcon } from 'lucide-react';
export interface TechSkillHoverInfo {
  id: string;
  name: string;
  kind: string;
  summary: string;
  interviewAngles?: readonly unknown[] | undefined;
  interviewQuestions?: readonly { readonly source?: string | undefined }[] | undefined;
  resumeSignals?: { readonly strongBulletPatterns?: readonly string[] | undefined } | undefined;
  scaleProfile?:
    | {
        readonly latencyTier?: string | undefined;
        readonly opsComplexity?: string | undefined;
        readonly maturity?: string | undefined;
      }
    | undefined;
}

/**
 * Lightweight inline hover preview card used on related-skill links inside
 * /learn/tech, Learn lesson chips, and Company Loop round skill badges.
 */
export function TechSkillHoverTrigger({
  skill,
  icon,
  href,
  onNavigate,
  onOpenQuestions,
  resumeMatched = false,
  children,
}: {
  skill: TechSkillHoverInfo;
  icon?: ReactNode | undefined;
  href?: string | undefined;
  onNavigate?: ((skillId: string) => void) | undefined;
  onOpenQuestions?: ((skillId: string) => void) | undefined;
  resumeMatched?: boolean | undefined;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const qCount = skill.interviewQuestions?.length ?? skill.interviewAngles?.length ?? 0;
  const curatedCount = skill.interviewQuestions?.filter((q) => q.source === 'curated').length ?? 0;
  const topBullet = skill.resumeSignals?.strongBulletPatterns?.[0];
  const scale = skill.scaleProfile;
  const scaleLine = [
    scale?.latencyTier,
    scale?.opsComplexity && `ops: ${scale.opsComplexity}`,
    scale?.maturity,
  ]
    .filter(Boolean)
    .join(' · ');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      {children}
      {open ? (
        <span role="tooltip" className="tech-inline-hovercard" onClick={(e) => e.stopPropagation()}>
          <span className="flex items-center gap-2 border-b border-edge pb-2">
            {icon}
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5">
                <span className="truncate text-xs font-semibold text-ink">{skill.name}</span>
                <span className="tech-facet tech-facet--compact">{skill.kind}</span>
                {resumeMatched ? (
                  <span className="tech-cmdk-badge is-accent">On resume</span>
                ) : null}
              </span>
              {scaleLine ? (
                <span className="block font-mono text-2xs text-ink3">{scaleLine}</span>
              ) : null}
            </span>
          </span>

          <span className="mt-2 block text-2xs leading-relaxed text-ink2">{skill.summary}</span>

          {topBullet ? (
            <span className="mt-2 block rounded border border-edge bg-panel2 px-2 py-1.5 text-2xs leading-snug text-ink2">
              <span className="mb-0.5 flex items-center gap-1 font-semibold text-ink">
                <SparklesIcon className="h-2.5 w-2.5 text-accent" aria-hidden />
                Strong resume cue
              </span>
              {topBullet}
            </span>
          ) : null}

          <span className="mt-2 flex items-center justify-between gap-2 pt-1 text-2xs">
            <span className="inline-flex items-center gap-1 font-mono text-ink3">
              <MessageSquareTextIcon className="h-3 w-3" aria-hidden />
              {qCount} {qCount === 1 ? 'question' : 'questions'}
              {curatedCount > 0 ? ` (${curatedCount} curated)` : ''}
            </span>
            <span className="inline-flex items-center gap-2">
              {onOpenQuestions ? (
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => onOpenQuestions(skill.id)}
                  className="font-medium text-accent hover:underline"
                >
                  Practice Qs
                </button>
              ) : null}
              {onNavigate ? (
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => onNavigate(skill.id)}
                  className="inline-flex items-center gap-0.5 font-medium text-ink hover:underline"
                >
                  Open
                  <ArrowRightIcon className="h-2.5 w-2.5" aria-hidden />
                </button>
              ) : href ? (
                <a
                  href={href}
                  className="inline-flex items-center gap-0.5 font-medium text-ink hover:underline"
                >
                  Open
                  <ArrowRightIcon className="h-2.5 w-2.5" aria-hidden />
                </a>
              ) : null}
            </span>
          </span>
        </span>
      ) : null}
    </span>
  );
}
