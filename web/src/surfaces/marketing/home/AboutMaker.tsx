import { useEffect } from 'react';
import { publicAppUrl } from '@linearbits/shared/api/config';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  ArrowRightIcon,
  AwardIcon,
  BrainCircuitIcon,
  Building2Icon,
  Code2Icon,
  MailIcon,
  MapIcon,
  RefreshCcwIcon,
  ShieldCheckIcon,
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
    icon: MapIcon,
    label: '01 · Picture it',
    title: 'See the pattern',
    body: 'Explore BigO City and step into a Memory Room to see how an algorithm works.',
  },
  {
    icon: Code2Icon,
    label: '02 · Rebuild it',
    title: 'Write the solution',
    body: 'Try the problem in Code Studio, trace your code, and compare it with a reference solution.',
  },
  {
    icon: RefreshCcwIcon,
    label: '03 · Keep it',
    title: 'Revisit earlier problems',
    body: 'Use spaced reviews to practice solving a problem again after a break.',
  },
  {
    icon: AwardIcon,
    label: '04 · Apply it',
    title: 'Prepare for interviews',
    body: 'Practice with a partner in an interview room. Use Linear Jobs to track applications and Linear ERP to run business operations.',
  },
] as const;

export const PRINCIPLES = [
  ['Concrete examples', 'Show how a value changes or why a pointer moves.'],
  ['Independent practice', 'Give learners a chance to try the problem before showing the answer.'],
  ['Evidence', 'Explain what the research supports and where the evidence is limited.'],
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
  const runtime = useAppRuntime();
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

      <div className="about-company__inner relative mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
        <header className="about-company__hero overflow-hidden rounded-xl border border-border-default bg-surface-100 shadow-sm">
          <div className="about-company__hero-glow" aria-hidden />
          <div className="relative p-5 sm:p-7 lg:p-9">
            <div className="flex items-center gap-3">
              <span className="about-company__mark" aria-hidden>
                <BrainCircuitIcon className="h-5 w-5" />
              </span>
              <div>
                <p className="heading-meta text-brand">About {productName}</p>
                <p className="mt-0.5 text-xs font-medium text-foreground-lighter">{SITE_TAGLINE}</p>
              </div>
            </div>

            <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-end lg:gap-12">
              <div>
                <h2 className="about-company__headline heading-title max-w-4xl font-medium text-foreground">
                  Built so the pattern is still there on interview day.
                </h2>
                <p className="mt-4 max-w-3xl text-base leading-7 text-foreground-light sm:text-lg sm:leading-7">
                  {SITE_ABSTRACT.replaceAll(SITE_NAME, () => productName)}
                </p>
                <p className="mt-3 max-w-3xl text-base leading-7 text-foreground-lighter sm:text-lg sm:leading-7">
                  {LEARNING_ACCESS_CLAIM}
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={onOpenLearn}
                    className="about-company__primary-action inline-flex items-center gap-2 rounded-md border border-border-brand bg-primary-solid px-4 py-2.5 text-sm font-medium text-primary-solid-foreground shadow-sm transition hover:border-brand hover:bg-primary-solid-hover"
                  >
                    Explore {productName}
                    <ArrowRightIcon className="h-4 w-4" aria-hidden />
                  </button>
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => {
                      requestPricingCompare(runtime);
                      onOpenPricing();
                    }}
                    className="inline-flex items-center rounded-md border border-border-default bg-surface-75 px-4 py-2.5 text-sm font-medium text-foreground transition hover:border-border-control-hover hover:bg-surface-200"
                  >
                    {COMPARE_CTA}
                  </button>
                </div>
              </div>

              <aside
                id="contact"
                aria-label="Company details"
                className="about-company__details rounded-lg border border-border-default bg-surface-75 p-5"
              >
                <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                  <Building2Icon className="h-4 w-4 text-brand" aria-hidden />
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
                    <dd>Developer education, career tools &amp; business software</dd>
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
            <p className="about-company__eyebrow heading-meta">What we build</p>
            <h3
              id="about-product-title"
              className="heading-section mt-3 text-foreground sm:text-3xl"
            >
              From a worked example to a solution of your own
            </h3>
            <p className="mt-4 text-base leading-7 text-foreground-light">
              Practice each step of a coding interview, from spotting a pattern to explaining why
              your code works.
            </p>
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {PRODUCT_PILLARS.map(({ icon: Icon, label, title, body }, index) => (
              <article
                key={title}
                className="about-company__pillar rounded-xl border border-border-default bg-surface-100 p-6"
              >
                <div className="flex items-center justify-between">
                  <span className="about-company__icon" aria-hidden>
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="font-mono text-xs font-medium tabular-nums text-foreground-lighter">
                    0{index + 1}
                  </span>
                </div>
                <p className="heading-meta mt-8 text-brand">{label}</p>
                <h4 className="heading-subSection mt-2 text-foreground">{title}</h4>
                <p className="mt-2.5 text-sm leading-6 text-foreground-light">{body}</p>
              </article>
            ))}
          </div>
        </section>

        <section
          id="mission"
          aria-labelledby="about-mission-title"
          className="mt-16 overflow-hidden rounded-xl border border-border-default bg-surface-100 p-7 sm:mt-20 sm:p-9 lg:p-10"
        >
          <div className="max-w-3xl">
            <p className="about-company__eyebrow heading-meta">Our mission</p>
            <h3
              id="about-mission-title"
              className="heading-section mt-3 text-foreground sm:text-3xl"
            >
              Why we built {productName}
            </h3>
            <p className="mt-3 text-sm leading-6 text-foreground-light">
              A solution can look familiar on the page and still be hard to write from scratch. Our
              tools give you a way to practice that step.
            </p>
          </div>

          <ol className="mt-8 grid gap-3 md:grid-cols-2">
            {MISSION_TEN_LINES.map((point) => (
              <li
                key={point.numeral}
                className="rounded-lg border border-border-default bg-surface-75 p-4 transition-colors hover:border-border-control-hover sm:p-5"
              >
                <div className="flex items-center gap-2">
                  <span className="rounded border border-border-brand bg-surface-100 px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-brand">
                    {point.numeral}
                  </span>
                  <h4 className="text-sm font-medium text-foreground">{point.title}</h4>
                </div>
                <p className="mt-2 text-xs leading-5 text-foreground-light sm:text-sm sm:leading-6">
                  {point.body}
                </p>
              </li>
            ))}
          </ol>
        </section>

        <section
          aria-labelledby="about-principles-title"
          className="about-company__principles mt-16 overflow-hidden rounded-xl border border-border-default bg-surface-100 sm:mt-20"
        >
          <div className="grid lg:grid-cols-[0.8fr_1.2fr]">
            <div className="about-company__principles-intro p-7 sm:p-9 lg:p-10">
              <p className="about-company__eyebrow heading-meta">How we work</p>
              <h3
                id="about-principles-title"
                className="heading-section mt-3 text-foreground sm:text-3xl"
              >
                Can you use the idea again?
              </h3>
              <p className="mt-4 text-sm leading-6 text-foreground-light">
                A useful test of progress is whether you can apply a familiar pattern to a new
                problem weeks later.
              </p>
            </div>
            <ol className="divide-y divide-border-default border-t border-border-default bg-surface-100 lg:border-l lg:border-t-0">
              {PRINCIPLES.map(([title, body], index) => (
                <li
                  key={title}
                  className="grid gap-3 p-6 sm:grid-cols-[2.5rem_1fr] sm:items-start sm:p-7"
                >
                  <span className="font-mono text-xs font-semibold tabular-nums text-brand">
                    0{index + 1}
                  </span>
                  <div>
                    <h4 className="heading-subSection text-foreground">{title}</h4>
                    <p className="mt-1.5 text-sm leading-6 text-foreground-light">{body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <footer className="mt-16 border-t border-border-default pt-8 sm:mt-20">
          <div className="flex flex-col gap-7 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3">
              <span className="about-company__icon mt-0.5" aria-hidden>
                <ShieldCheckIcon className="h-5 w-5" />
              </span>
              <div>
                {operator.name && (
                  <p className="font-medium text-foreground">Operated by {operator.name}</p>
                )}
                <p className="mt-1 max-w-xl text-sm leading-6 text-foreground-light">
                  {DEFAULT_DESCRIPTION}
                </p>
              </div>
            </div>

            {operator.contactEmail && (
              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href={`mailto:${operator.contactEmail}`}
                  className="inline-flex items-center gap-2 rounded-md border border-border-default bg-surface-100 px-4 py-2 text-sm font-medium text-foreground transition hover:border-border-control-hover hover:bg-surface-200"
                >
                  <MailIcon className="h-4 w-4" aria-hidden />
                  Email
                </a>
              </div>
            )}
          </div>

          <nav
            aria-label="Company links"
            className="mt-8 flex flex-wrap gap-x-5 gap-y-2 border-t border-border-default py-6 text-xs font-medium text-foreground-lighter"
          >
            {LEGAL_PAGE_LIST.map((page) => (
              <a
                key={page.slug}
                href={legalPagePath(page)}
                className="transition hover:text-foreground"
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
