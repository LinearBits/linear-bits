import { useSeoRoute } from '@/hooks/useSeoRoute';
import { breadcrumbNode, webPageNode } from '@/lib/seo';
import { pagePath } from '@/lib/navigation/appRoute';
import { scrollPageToTop } from '@/lib/navigation/pageScroll';
import { captureFirstTouchCampaign } from '@/lib/analytics/acquisitionCampaign';
import { useAppHeader } from '@/shell/AppHeaderContext';
import { CtaLink } from '@/surfaces/marketing/home/landingLinks';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useEffect } from 'react';
import { GUIDE_FIRST_ROOM_HREF, guideByKey, type GuideKey } from './guideCopy';

export function GuidePage({ guideKey }: { guideKey: GuideKey }) {
  const guide = guideByKey(guideKey);
  const { goHome, navigateToAppUrl } = useWorkspaceNavigation();
  useEffect(() => {
    captureFirstTouchCampaign(
      typeof window === 'undefined' ? '' : window.location.search,
      typeof window === 'undefined' ? '' : window.location.pathname,
    );
  }, []);
  useSeoRoute(guide.seoKey, ({ origin, route }) => [
    webPageNode(origin, {
      path: route.path,
      name: route.title,
      description: route.description,
      breadcrumb: [{ name: guide.h1, path: route.path }],
    }),
    breadcrumbNode(origin, route.path, [{ name: guide.h1, path: route.path }]),
  ]);
  useAppHeader({
    title: guide.h1,
    onBack: goHome,
    backLabel: 'Back to home',
  });

  const wordCount = guide.sections.reduce(
    (sum, s) => sum + s.paragraphs.join(' ').split(/\s+/).filter(Boolean).length,
    guide.lede.split(/\s+/).filter(Boolean).length,
  );
  const readMinutes = Math.max(1, Math.round(wordCount / 200));

  return (
    <div
      className="flex h-full w-full flex-col overflow-clip bg-bg text-ink"
      data-surface={guide.key}
    >
      <article className="min-h-0 flex-1 overflow-y-auto" aria-label={guide.h1}>
        <div className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6 sm:py-14">
          <p className="flex items-center gap-2 text-sm font-semibold tracking-wide text-accent">
            <span>{guide.eyebrow}</span>
            <span className="text-ink3 font-normal" aria-label={`${readMinutes} minute read`}>
              · {readMinutes} min read
            </span>
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{guide.h1}</h1>
          <p className="mt-4 text-lg leading-relaxed text-ink2">{guide.lede}</p>
          {guide.sections.map((section) => (
            <section key={section.heading} className="mt-10">
              <h2 className="text-xl font-semibold tracking-tight">{section.heading}</h2>
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph.slice(0, 48)} className="mt-3 leading-relaxed text-ink2">
                  {paragraph}
                </p>
              ))}
            </section>
          ))}
          {guide.related.length ? (
            <nav aria-label="Related guides" className="mt-10">
              <p className="text-sm font-semibold text-ink2">Related</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                {guide.related.map((item) => {
                  const href = pagePath(item.key);
                  return (
                    <li key={item.key}>
                      <CtaLink
                        href={href}
                        onClick={() => navigateToAppUrl(href)}
                        className="underline underline-offset-2"
                        ariaLabel={item.label}
                      >
                        {item.label}
                      </CtaLink>
                    </li>
                  );
                })}
              </ul>
            </nav>
          ) : null}
          <p className="mt-12">
            <CtaLink
              href={GUIDE_FIRST_ROOM_HREF}
              onClick={() => navigateToAppUrl(GUIDE_FIRST_ROOM_HREF)}
              className="inline-flex items-center rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-[var(--accent-contrast)]"
              ariaLabel={guide.ctaLabel}
            >
              {guide.ctaLabel} <span aria-hidden="true">→</span>
            </CtaLink>
          </p>
          <p className="mt-3 text-sm text-ink3">
            Try Two Sum without an account. Your progress stays in this browser.
          </p>
          <p className="mt-8 flex items-center justify-between text-sm text-ink3">
            <a className="underline underline-offset-2" href={pagePath('home')}>
              Back to LinearBits Learn
            </a>
            <button
              type="button"
              onClick={(event) => scrollPageToTop(event.currentTarget)}
              className="underline underline-offset-2 hover:text-ink"
            >
              Back to top ↑
            </button>
          </p>
        </div>
      </article>
    </div>
  );
}

export function WhyYouForgetPage() {
  return <GuidePage guideKey="why-you-forget" />;
}

export function SpacedRepetitionPage() {
  return <GuidePage guideKey="spaced-repetition" />;
}

export function AnkiVsMemoryRoomPage() {
  return <GuidePage guideKey="anki-vs-memory-room" />;
}
