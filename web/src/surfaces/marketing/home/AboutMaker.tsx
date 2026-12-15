import { useEffect } from 'react';
import { publicAppUrl } from '@linearbits/shared/api/config';
import {
  ArrowRight,
  Award,
  BrainCircuit,
  Building2,
  Code2,
  Mail,
  Map,
  RefreshCcw,
  ShieldCheck,
} from 'lucide-react';
import {
  DEFAULT_DESCRIPTION,
  LEARNING_ACCESS_CLAIM,
  SITE_ABSTRACT,
  SITE_NAME,
  SITE_TAGLINE,
  siteOperator,
} from '@/lib/seo/site';
import { subscribeAppLocation } from '@/lib/navigation/useAppLocation';
import { MISSION_TEN_LINES } from '@/shell/chrome/missionStage';
import { COMPARE_CTA } from '@/lib/chrome/landingCta';
import { requestPricingCompare } from '@/surfaces/commerce/billing/pages/pricingCompareIntent';
import { LEGAL_PAGE_LIST, legalPagePath } from '@/surfaces/marketing/legal/legalPages';
import './AboutMaker.css';

/** In-page sections other pages link to by fragment. */
const ABOUT_ANCHORS: ReadonlySet<string> = new Set(['#contact', '#mission']);

/** Exported for the /about crawler shell (scripts/generators/build-seo-assets.mts). */
export const PRODUCT_PILLARS = [
  {
    icon: Map,
    label: '01 · Picture it',
    title: 'A city and room you can picture',
    body: 'Memory Rooms and BigO City give every pattern a spatial room, a guide, and a causal story that is easier to retrieve than an isolated solution.',
  },
  {
    icon: Code2,
    label: '02 · Rebuild it',
    title: 'A studio that tests recall',
    body: 'Rebuild solutions from memory in the editor with reference solutions, visual walkthroughs, and Recall Dojos.',
  },
  {
    icon: RefreshCcw,
    label: '03 · Keep it',
    title: 'Review at the right moment',
    body: 'An FSRS-6 spaced review loop and confidence calibration bring concepts back before they fade, turning one study session into knowledge that lasts.',
  },
  {
    icon: Award,
    label: '04 · Prove & land it',
    title: 'Credentials, live rooms & career readiness',
    body: 'Earn verifiable public certifications, practice in real-time collaborative interview rooms, and tailor ATS-ready engineering resumes in Resume Studio.',
  },
] as const;

export const PRINCIPLES = [
  ['Clarity over noise', 'Complex ideas should feel navigable, focused, and concrete.'],
  [
    'Recall over recognition',
    'Real progress means rebuilding the idea without the answer in view.',
  ],
  [
    'Evidence without hype',
    'Research informs the product, and its limits are stated as carefully as its promise.',
  ],
] as const;

/** Company profile for the About page. */
export function AboutMaker({
  onOpenLearn,
  onOpenPricing,
}: {
  onOpenLearn: () => void;
  /** Pricing — Free vs Pro. Not the prep-plan hub. */
  onOpenPricing: () => void;
}) {
  const operator = siteOperator(publicAppUrl(), import.meta.env.VITE_PUBLIC_OPERATOR);
  const productName = operator.productName ?? SITE_NAME;
  useEffect(() => {
    // The page mounts after the browser's own fragment jump, so the footer's
    // `/about#contact` and `/about#mission` links are followed here.
    let wasTarget = '';
    const follow = () => {
      const hash = window.location.hash;
      const target = ABOUT_ANCHORS.has(hash) ? hash.slice(1) : '';
      if (target && target !== wasTarget) {
        document.getElementById(target)?.scrollIntoView({ block: 'start' });
      }
      wasTarget = target;
    };
    follow();
    return subscribeAppLocation(follow);
  }, []);

  return (
    <section
      aria-label={`${productName} company profile`}
      className="about-company relative isolate overflow-clip"
    >
      <div aria-hidden className="about-company__wash pointer-events-none absolute inset-0" />
      <div aria-hidden className="about-company__grid pointer-events-none absolute inset-0" />

      <div className="about-company__inner relative mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8 lg:py-20">
        <header className="about-company__hero overflow-hidden rounded-[2rem] border border-edge bg-panel/80 shadow-theme-md">
          <div className="about-company__hero-glow" aria-hidden />
          <div className="relative p-6 sm:p-9 lg:p-12">
            <div className="flex items-center gap-3">
              <span className="about-company__mark" aria-hidden>
                <BrainCircuit className="h-5 w-5" />
              </span>
              <div>
                <p className="text-[length:var(--fs-2xs)] font-semibold uppercase tracking-[0.2em] text-accent">
                  About {productName}
                </p>
                <p className="mt-0.5 text-xs font-medium text-ink3">{SITE_TAGLINE}</p>
              </div>
            </div>

            <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-end lg:gap-14">
              <div>
                <h2 className="about-company__headline max-w-4xl font-semibold tracking-[-0.045em] text-ink">
                  Built so the pattern is still there on interview day.
                </h2>
                <p className="mt-6 max-w-3xl text-base leading-7 text-ink2 sm:text-lg sm:leading-8">
                  {SITE_ABSTRACT.replaceAll(SITE_NAME, () => productName)}
                </p>
                <p className="mt-4 max-w-3xl text-base leading-7 text-ink3 sm:text-lg sm:leading-8">
                  {LEARNING_ACCESS_CLAIM}
                </p>
                <div className="mt-8 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={onOpenLearn}
                    className="about-company__primary-action inline-flex items-center gap-2 rounded-full bg-accent px-5 py-3 text-sm font-semibold text-[var(--accent-contrast)] shadow-theme-sm transition hover:-translate-y-0.5 hover:shadow-theme-md motion-reduce:hover:translate-y-0"
                  >
                    Explore {productName}
                    <ArrowRight className="h-4 w-4" aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      requestPricingCompare();
                      onOpenPricing();
                    }}
                    className="inline-flex items-center rounded-full border border-edge bg-bg/55 px-5 py-3 text-sm font-semibold text-ink2 transition hover:-translate-y-0.5 hover:border-accent/50 hover:text-ink motion-reduce:hover:translate-y-0"
                  >
                    {COMPARE_CTA}
                  </button>
                </div>
              </div>

              <aside
                id="contact"
                aria-label="Company details"
                className="about-company__details rounded-2xl border border-edge bg-bg/45 p-5"
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <Building2 className="h-4 w-4 text-accent" aria-hidden />
                  Contact {productName}
                </div>
                <dl className="mt-5 space-y-4">
                  {operator.name && (
                    <div>
                      <dt>Legal entity</dt>
                      <dd>{operator.name}</dd>
                    </div>
                  )}
                  <div>
                    <dt>Product</dt>
                    <dd>{productName}</dd>
                  </div>
                  <div>
                    <dt>Focus</dt>
                    <dd>Developer education</dd>
                  </div>
                  {operator.contactEmail && (
                    <div>
                      <dt>Contact</dt>
                      <dd>
                        <a
                          href={`mailto:${operator.contactEmail}`}
                          className="transition hover:text-accent"
                        >
                          {operator.contactEmail}
                        </a>
                      </dd>
                    </div>
                  )}
                  {operator.socialLinks.length > 0 && (
                    <div>
                      <dt>Social profiles</dt>
                      <dd className="flex flex-wrap gap-x-4 gap-y-2">
                        {operator.socialLinks.map(({ label, url }) => (
                          <a
                            key={url}
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="transition hover:text-accent"
                          >
                            {label}
                          </a>
                        ))}
                      </dd>
                    </div>
                  )}
                </dl>
              </aside>
            </div>
          </div>
        </header>

        <section aria-labelledby="about-product-title" className="mt-16 sm:mt-20">
          <div className="max-w-2xl">
            <p className="about-company__eyebrow">What we build</p>
            <h3
              id="about-product-title"
              className="mt-3 text-3xl font-semibold tracking-tight text-ink sm:text-4xl"
            >
              A complete loop for remembering algorithms.
            </h3>
            <p className="mt-4 text-base leading-7 text-ink3">
              Encode the idea, retrieve it without notes, rebuild it in code, return before it
              fades, and prove it when interviews count.
            </p>
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {PRODUCT_PILLARS.map(({ icon: Icon, label, title, body }, index) => (
              <article
                key={title}
                className="about-company__pillar rounded-3xl border border-edge bg-panel/70 p-6 shadow-theme-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="about-company__icon" aria-hidden>
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="text-xs font-medium tabular-nums text-ink3">0{index + 1}</span>
                </div>
                <p className="mt-8 text-[length:var(--fs-2xs)] font-semibold uppercase tracking-[0.18em] text-accent">
                  {label}
                </p>
                <h4 className="mt-2 text-xl font-semibold tracking-tight text-ink">{title}</h4>
                <p className="mt-3 text-sm leading-6 text-ink3">{body}</p>
              </article>
            ))}
          </div>
        </section>

        <section
          id="mission"
          aria-labelledby="about-mission-title"
          className="mt-16 overflow-hidden rounded-[2rem] border border-edge bg-panel/70 p-7 shadow-theme-sm sm:mt-20 sm:p-9 lg:p-10"
        >
          <div className="max-w-3xl">
            <p className="about-company__eyebrow">Purpose &amp; Mission in 10 Lines</p>
            <h3
              id="about-mission-title"
              className="mt-3 text-3xl font-semibold tracking-tight text-ink sm:text-4xl"
            >
              Why {productName} exists—from spatial encoding to interview proof.
            </h3>
            <p className="mt-3 text-sm leading-6 text-ink3">
              Every surface in the product serves one ten-part charter: replacing brute-force
              recognition with spatial memory, deliberate code reconstruction, FSRS-6 retention, and
              verifiable career readiness.
            </p>
          </div>

          <ol className="mt-8 grid gap-3 md:grid-cols-2">
            {MISSION_TEN_LINES.map((point) => (
              <li
                key={point.numeral}
                className="rounded-2xl border border-edge bg-bg/50 p-4 sm:p-5"
              >
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-accent/15 px-2 py-0.5 font-mono text-xs font-bold tabular-nums text-accent">
                    {point.numeral}
                  </span>
                  <h4 className="text-sm font-semibold text-ink">{point.title}</h4>
                </div>
                <p className="mt-2 text-xs leading-5 text-ink3 sm:text-sm sm:leading-6">
                  {point.body}
                </p>
              </li>
            ))}
          </ol>
        </section>

        <section
          aria-labelledby="about-principles-title"
          className="about-company__principles mt-16 overflow-hidden rounded-[2rem] border border-edge sm:mt-20"
        >
          <div className="grid lg:grid-cols-[0.8fr_1.2fr]">
            <div className="about-company__principles-intro p-7 sm:p-9 lg:p-10">
              <p className="about-company__eyebrow">How we work</p>
              <h3
                id="about-principles-title"
                className="mt-3 text-3xl font-semibold tracking-tight text-ink"
              >
                Designed around a higher bar than completion.
              </h3>
              <p className="mt-4 text-sm leading-6 text-ink3">
                We measure the learning experience by whether an engineer can retrieve and apply an
                idea later—not by how quickly a checklist is finished.
              </p>
            </div>
            <ol className="divide-y divide-edge border-t border-edge bg-panel/55 lg:border-l lg:border-t-0">
              {PRINCIPLES.map(([title, body], index) => (
                <li
                  key={title}
                  className="grid gap-3 p-6 sm:grid-cols-[2.5rem_1fr] sm:items-start sm:p-7"
                >
                  <span className="text-xs font-semibold tabular-nums text-accent">
                    0{index + 1}
                  </span>
                  <div>
                    <h4 className="font-semibold text-ink">{title}</h4>
                    <p className="mt-1.5 text-sm leading-6 text-ink3">{body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <footer className="mt-16 border-t border-edge pt-8 sm:mt-20">
          <div className="flex flex-col gap-7 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3">
              <span className="about-company__icon mt-0.5" aria-hidden>
                <ShieldCheck className="h-5 w-5" />
              </span>
              <div>
                {operator.name && (
                  <p className="font-semibold text-ink">Operated by {operator.name}</p>
                )}
                <p className="mt-1 max-w-xl text-sm leading-6 text-ink3">{DEFAULT_DESCRIPTION}</p>
              </div>
            </div>

            {operator.contactEmail && (
              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href={`mailto:${operator.contactEmail}`}
                  className="inline-flex items-center gap-2 rounded-full border border-edge bg-panel/70 px-4 py-2.5 text-sm font-semibold text-ink2 transition hover:border-accent/50 hover:text-ink"
                >
                  <Mail className="h-4 w-4" aria-hidden />
                  Email
                </a>
              </div>
            )}
          </div>

          <nav
            aria-label="Company links"
            className="mt-8 flex flex-wrap gap-x-5 gap-y-2 border-t border-edge py-6 text-xs font-medium text-ink3"
          >
            {LEGAL_PAGE_LIST.map((page) => (
              <a
                key={page.slug}
                href={legalPagePath(page)}
                className="transition hover:text-accent"
              >
                {page.label}
              </a>
            ))}
          </nav>
        </footer>
      </div>
    </section>
  );
}
