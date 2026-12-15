import { ArrowRight, Briefcase, CheckCircle2, FileText, WandSparkles } from 'lucide-react';
import { HOME_HREFS } from './homeContent';
import { CtaLink } from './landingLinks';

export interface CareerCompanionBandProps {
  onEnterJobs?: () => void;
}

const HIGHLIGHTS = [
  {
    icon: Briefcase,
    title: 'Focused role search',
    desc: 'Engineering roles filtered cleanly without recruiter spam.',
  },
  {
    icon: FileText,
    title: 'Tailored résumé versions',
    desc: 'Keep one base CV and adapt highlights to the posting.',
  },
  {
    icon: WandSparkles,
    title: 'Guided AI Apply',
    desc: 'Prefills repetitive forms for your review before submit.',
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
            <span className="lp-companion__badge">Optional Career Module · Included</span>
            <h2 id="lp-companion-title">
              Ready to apply? The Jobs suite waits quietly beside your prep.
            </h2>
            <p className="lp-companion__lead">
              Memory Language and interview mastery always come first. Whenever you are ready to
              interview for roles, switch cleanly into your career workspace without leaving the
              platform.
            </p>
            <div className="lp-companion__actions">
              <CtaLink
                href={HOME_HREFS.jobs}
                className="lp-btn lp-btn--ghost"
                ariaLabel="Explore Career & Jobs suite"
                {...(onEnterJobs ? { onClick: () => onEnterJobs() } : {})}
              >
                <span>Explore Career &amp; Jobs suite</span>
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

          <div className="lp-companion__preview" aria-label="Jobs companion overview">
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
              <span>Separate Career sub-bar keeps your daily study flow distraction-free</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
