import {
  ArrowRightIcon,
  BookOpenIcon,
  ChevronDownIcon,
  ClapperboardIcon,
  CpuIcon,
  MailIcon,
  VideoIcon,
} from 'lucide-react';
import { HOME_FAQ } from '@/lib/seo/faq';
import { LandingLink } from '@/shell/landing/LandingPrimitives';
import type { LandingViewerState } from '@/shell/landing/useLandingViewerState';
import { Contact } from './Contact';

export function CallToAction({ viewer }: { readonly viewer: LandingViewerState }) {
  if (viewer.loading) return null;

  if (viewer.signedIn) {
    return (
      <section className="lb-band lb-band--tight" aria-labelledby="workspace-quick-launch-title">
        <div className="lb-landing__container">
          <div className="lb-card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
            <div>
              <h2 id="workspace-quick-launch-title" className="text-base font-bold text-foreground">
                Ready for your next interview drill?
              </h2>
              <p className="mt-1 text-xs text-foreground-light">
                Resume your active study loop, step through an animation, or run a timed Tech Prep
                scenario.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <LandingLink href="/learn" className="lb-btn lb-btn--primary lb-btn--sm">
                <BookOpenIcon className="size-3.5" aria-hidden="true" />
                My Learning
              </LandingLink>
              <LandingLink href="/learn/map" className="lb-btn lb-btn--ghost lb-btn--sm">
                Courses
              </LandingLink>
              <LandingLink href={viewer.animationHref} className="lb-btn lb-btn--ghost lb-btn--sm">
                <ClapperboardIcon className="size-3.5" aria-hidden="true" />
                Animation Hub
              </LandingLink>
              {viewer.canOpenTech && (
                <LandingLink href="/learn/tech" className="lb-btn lb-btn--ghost lb-btn--sm">
                  <CpuIcon className="size-3.5" aria-hidden="true" />
                  Tech Prep
                </LandingLink>
              )}
              {(viewer.canOpenInterviews || viewer.canOpenPlans) && (
                <LandingLink
                  href={viewer.canOpenInterviews ? '/interviews' : '/learn/plans'}
                  className="lb-btn lb-btn--ghost lb-btn--sm"
                >
                  <VideoIcon className="size-3.5" aria-hidden="true" />
                  Interview prep
                </LandingLink>
              )}
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section id="faq" className="lb-band" aria-labelledby="platform-faq-title">
      <div className="lb-landing__container space-y-6">
        <div className="grid gap-6 lg:grid-cols-[0.85fr_1.15fr]">
          <div>
            <p className="lb-eyebrow">Interview FAQ</p>
            <h2 id="platform-faq-title" className="lb-sechead__title">
              How the <span className="whitespace-nowrap">Memory-First</span> Studio works
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-foreground-light text-pretty">
              Everything you need to know before starting your first room or course track.
            </p>
          </div>
          <div className="space-y-2">
            {HOME_FAQ.slice(0, 5).map(({ question, answer }, index) => (
              <details
                key={question}
                className="lb-card lb-faq-item p-3.5 text-sm"
                open={index === 0}
              >
                <summary className="font-semibold text-foreground">
                  <span>{question}</span>
                  <ChevronDownIcon className="lb-faq-item__chevron size-4" aria-hidden="true" />
                </summary>
                <p className="mt-2 text-xs leading-relaxed text-foreground-light text-pretty">
                  {answer}
                </p>
              </details>
            ))}
          </div>
        </div>

        <div className="lb-card lb-cta-band lb-cta-cinema lbx-cta flex flex-wrap items-center justify-between gap-6 p-7 sm:p-12">
          <div className="lbx-aurora lbx-aurora--cta" aria-hidden="true">
            <span className="lbx-aurora__blob lbx-aurora__blob--a" />
            <span className="lbx-aurora__blob lbx-aurora__blob--b" />
            <span className="lbx-aurora__blob lbx-aurora__blob--c" />
          </div>
          <div className="max-w-2xl">
            <h2 className="lbx-cta__title">
              Lock in your <span className="lbx-gradient-text">first invariant</span> right now
            </h2>
            <p className="mt-3 text-base leading-relaxed text-foreground-light">
              Open the Two Sum room, step the hash-map trace frame by frame, and write the solution
              from a blank editor in under five minutes.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <LandingLink
              href="/learn/studio?item=prep-arrays-two-sum"
              className="lb-btn lb-btn--primary lbx-btn-glow"
            >
              <span>Start learning free</span>
              <ArrowRightIcon className="size-4" aria-hidden="true" />
            </LandingLink>
            <LandingLink href="/learn/map" className="lb-btn lb-btn--ghost">
              Browse all courses
            </LandingLink>
            <LandingLink href="/#interview-prep" className="lb-btn lb-btn--subtle">
              <VideoIcon className="size-4" aria-hidden="true" />
              <span>Plan your interview loop</span>
            </LandingLink>
          </div>
        </div>

        <details id="contact" className="lb-card group p-4">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-xs font-semibold text-foreground-light hover:text-foreground [&::-webkit-details-marker]:hidden">
            <span className="inline-flex items-center gap-2">
              <MailIcon className="size-3.5 text-accent" aria-hidden="true" />
              <span>Curriculum, university, or engineering team question? Send us a note</span>
            </span>
            <ChevronDownIcon
              className="size-3.5 shrink-0 text-foreground-lighter transition-transform group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <div className="mt-3.5 border-t border-border-muted pt-3.5">
            <Contact />
          </div>
        </details>
      </div>
    </section>
  );
}
