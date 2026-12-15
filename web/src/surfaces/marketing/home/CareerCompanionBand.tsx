import { ArrowRight, Briefcase, CheckCircle2, FileText, WandSparkles } from 'lucide-react';
import { HOME_HREFS } from './homeContent';
import { CtaLink } from './landingLinks';

export interface CareerCompanionBandProps {
  onEnterJobs?: () => void;
}

const HIGHLIGHTS = [
  {
    icon: Briefcase,
    title: 'Find jobs',
    desc: 'Filter engineering roles by title and location.',
  },
  {
    icon: FileText,
    title: 'Résumés',
    desc: 'Keep a base résumé and tailor a copy for each role.',
  },
  {
    icon: WandSparkles,
    title: 'AI Apply · Pro',
    desc: 'Choose whether to review matches first or apply automatically.',
  },
] as const;

export function CareerCompanionBand({ onEnterJobs }: CareerCompanionBandProps) {
  return (
    <section
      className="lp-band lp-companion"
      id="career-companion"
      data-tier="secondary"
      aria-labelledby="lp-companion-title"
    >
      <div className="lp-wrap">
        <div className="lp-companion__shell">
          <div className="lp-companion__copy">
            <span className="lp-companion__badge">Linear Jobs</span>
            <h2 id="lp-companion-title">
              Find your next engineering role
            </h2>
            <p className="lp-companion__lead">
              Save a posting, tailor your résumé and track your application through each interview.
            </p>
            <div className="lp-companion__actions">
              <CtaLink
                href={HOME_HREFS.jobs}
                className="lp-btn lp-btn--ghost"
                ariaLabel="Open Linear Jobs"
                {...(onEnterJobs ? { onClick: () => onEnterJobs() } : {})}
              >
                <span>Open Linear Jobs</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </CtaLink>
              <CtaLink
                href={HOME_HREFS.jobSearch}
                className="lp-textlink"
                ariaLabel="Browse open roles"
              >
                Browse open roles
              </CtaLink>
            </div>
          </div>

          <div className="lp-companion__preview">
            <ul className="lp-companion__list">
              {HIGHLIGHTS.map((entry) => {
                const Icon = entry.icon;
                return (
                  <li key={entry.title} className="lp-companion__item">
                    <span className="lp-companion__icon" aria-hidden="true">
                      <Icon className="h-4 w-4" />
                    </span>
                    <div>
                      <strong>{entry.title}</strong>
                      <span>{entry.desc}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="lp-companion__footer">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Your LinearBits account works in both Learn and Jobs.</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
