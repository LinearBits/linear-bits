import { BookOpenIcon, FlameIcon, ShieldAlertIcon } from 'lucide-react';
import { incidentWithheld } from '@/lib/utils/incidentPlaybooks';
import type { TechSkillDef } from '@/content/techSkills.data';
import { pushAppUrl } from '@/lib/navigation/appRoute';

export function TechSkillScaleStrip({ skill }: { skill: TechSkillDef }) {
  const { scaleProfile: profile } = skill;
  if (!profile) return null;

  return (
    <div
      className="mt-3 flex flex-wrap items-center gap-1.5 text-2xs text-ink2"
      aria-label="Operational envelope"
    >
      {[
        ['Latency', profile.latencyTier],
        ['Ops', profile.opsComplexity],
        ['Curve', profile.learningCurve],
        ['Maturity', profile.maturity],
      ].map(([label, value]) => (
        <span
          key={label}
          className="rounded border border-border-default bg-surface-75 px-2 py-0.5 font-mono font-medium text-foreground-light"
        >
          {label}: {value}
        </span>
      ))}
      <span className="rounded border border-border-default bg-surface-100 px-2 py-0.5 text-foreground-lighter">
        Best for: {profile.bestForWorkload}
      </span>
    </div>
  );
}

export function TechSkillCourseBridges({
  skill,
  onNavigate,
}: {
  skill: TechSkillDef;
  onNavigate?: ((href: string) => void) | undefined;
}) {
  const links = skill.courseLinks;
  if (!links?.length) return null;

  return (
    <section id="tech-courses" className="tech-skill-section">
      <div className="tech-skill-panel">
        <h3 className="tech-skill-section__title">
          <BookOpenIcon className="h-4 w-4 text-accent" />
          Hands-on LinearBits courses
        </h3>
        <div className="mt-2 flex flex-wrap gap-2">
          {links.map((bridge) => (
            <a
              key={`${bridge.courseSlug}:${bridge.path}`}
              href={bridge.path}
              onClick={(event) => {
                if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
                event.preventDefault();
                if (onNavigate) onNavigate(bridge.path);
                else pushAppUrl(bridge.path);
              }}
              className="inline-flex flex-col rounded-[var(--radius)] border border-border-default bg-surface-75 px-3 py-2 text-left transition-colors hover:border-border-stronger hover:bg-surface-100"
            >
              <span className="text-xs font-semibold text-text">{bridge.title} →</span>
              <span className="text-2xs text-foreground-lighter">{bridge.focus}</span>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}

export function TechSkillIncidentsSection({ skill }: { skill: TechSkillDef }) {
  const playbooks = skill.incidentPlaybooks;
  if (!playbooks?.length) return null;

  return (
    <section id="tech-incidents" className="tech-skill-section">
      <div className="tech-skill-panel tech-skill-panel--warn">
        <h3 className="tech-skill-section__title">
          <ShieldAlertIcon className="h-4 w-4 text-warn" />
          Production incident playbooks
        </h3>
        <div className="mt-2 space-y-2.5">
          {playbooks.map((pb) => (
            <div
              key={pb.symptom}
              className="rounded-[var(--radius)] border border-border-default bg-surface-75 p-2.5 text-xs"
            >
              <p className="font-semibold text-ink">
                <FlameIcon className="mr-1 inline h-3.5 w-3.5 text-warn" />
                Symptom: {pb.symptom}
              </p>
              {incidentWithheld(pb) ? (
                <p className="mt-1 text-ink3">
                  The root cause and mitigation for this incident are part of Pro.
                </p>
              ) : (
                <>
                  <p className="mt-1 text-ink2">
                    <span className="font-medium text-ink">Root cause:</span> {pb.rootCause}
                  </p>
                  <p className="mt-1 text-ink2">
                    <span className="font-medium text-accent">Immediate mitigation:</span>{' '}
                    {pb.mitigation}
                  </p>
                </>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
