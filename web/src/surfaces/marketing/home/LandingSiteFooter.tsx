import type { ReactNode } from 'react';
import { publicAppUrl } from '@linearbits/shared/api/config';
import { BrandWordmark } from '@/shell/BrandLogo';
import { EagleMark } from '@/shell/EagleMark';
import { getCompanyUrl } from '@/lib/appUrls';
import { pagePath } from '@/lib/navigation/appRoute';
import { scrollPageToTop } from '@/lib/navigation/pageScroll';
import {
  CANONICAL_ORIGIN,
  DOJO_HUB_LABEL,
  MEMORY_GALLERY_LABEL,
  SITE_NAME,
  siteOperator,
} from '@/lib/seo/site';
import { LEGAL_PAGE_LIST, legalPagePath } from '@/surfaces/marketing/legal/legalPages';
import { cmsPagePath } from '@/lib/navigation/appRoute';
import { reopenConsent } from '@/lib/consent/consentStore';
import { readSourceCodeUrl, readStatusPageUrl } from '@/lib/env';
import { LANDING_SECTION_IDS, isPlainLeftClick } from './landingLinks';
import '@/styles/marketing-tokens.css';
import './LandingSiteFooter.css';

/** Owner-operated status page (Better Stack); the link is omitted until it exists. */
export function statusPageUrl(env?: Record<string, unknown>): string {
  return env === undefined ? readStatusPageUrl() : readStatusPageUrl(env);
}

const COMPANY = {
  blurb: 'Remember the pattern on interview day. Built around rooms, retrieval and spaced review.',
  signOff: 'Made for people who want to still know this on interview day.',
} as const;

function FooterLink({
  href,
  onClick,
  children,
}: {
  /** Canonical path of the destination; makes the entry a crawlable link. */
  href?: string;
  onClick: () => void;
  children: ReactNode;
}) {
  if (href) {
    // Plain left click stays a client-side transition; modifier and middle
    // clicks fall through so the browser opens the href in a new tab.
    return (
      <a
        href={href}
        onClick={(event) => {
          if (!isPlainLeftClick(event)) return;
          event.preventDefault();
          onClick();
        }}
        className="lp-footer__link"
      >
        {children}
      </a>
    );
  }
  return (
    <button type="button" onClick={onClick} className="lp-footer__link">
      {children}
    </button>
  );
}

function FooterAnchor({
  href,
  target,
  rel,
  children,
}: {
  href: string;
  target?: string;
  rel?: string;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      target={target}
      rel={rel}
      title={target === '_blank' ? 'Opens in a new tab' : undefined}
      className="lp-footer__link"
    >
      {children}
    </a>
  );
}

/**
 * Same-page jump. The landing scrolls inside `.lp-scroll`, not the window, so
 * a fragment href alone is not enough — scroll the band into view ourselves.
 */
function FooterJump({ targetId, children }: { targetId: string; children: ReactNode }) {
  return (
    <a
      href={`#${targetId}`}
      className="lp-footer__link"
      onClick={(event) => {
        const target = document.getElementById(targetId);
        if (!target || !isPlainLeftClick(event)) return;
        event.preventDefault();
        target.scrollIntoView({ block: 'start' });
      }}
    >
      {children}
    </a>
  );
}

function FooterGuideLink({
  href,
  onNavigate,
  children,
}: {
  href: string;
  onNavigate?: ((url: string) => void) | undefined;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      className="lp-footer__link"
      onClick={(event) => {
        if (!isPlainLeftClick(event) || !onNavigate) return;
        event.preventDefault();
        onNavigate(href);
      }}
    >
      {children}
    </a>
  );
}

function FooterColumn({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="lp-footer__col">
      <h3 className="lp-footer__h">{title}</h3>
      <ul className="lp-footer__list">{children}</ul>
    </div>
  );
}

export function LandingSiteFooter({
  onOpenLearn,
  learnHref = pagePath('learn'),
  onOpenPlans,
  onOpenPricing,
  onOpenAbout,
  onOpenCanvas,
  onNavigate,
  onOpenMindMaps,
  onOpenCourseMap,
  onOpenDojo,
  onOpenExperiment,
  codeStudioHref,
  onOpenCodeStudio,
  onOpenReviewDeck,
  onOpenBigOCity,
  onOpenPatternVerse,
  onOpenMemoryRooms,
  onOpenMemoryAlphabet,
  onOpenSceneBook,
  onOpenCertifications,
  onOpenProblems,
  onOpenJobs,
  showLearn = true,
  showPlans = true,
  showInterview = true,
  showSectionJumps = true,
}: {
  onOpenLearn: () => void;
  /** Destination for the Product → Learn link. Guests go to Library. */
  learnHref?: string;
  onOpenPlans: () => void;
  /** Opens the pricing page. */
  onOpenPricing?: () => void;
  onOpenAbout: () => void;
  onOpenCanvas: () => void;
  /** Synchronizes crawlable in-app links with the shell's React route state. */
  onNavigate?: (url: string) => void;
  onOpenMindMaps?: () => void;
  /** Course map and Dojo are indexable but had no inbound link anywhere. */
  onOpenCourseMap?: () => void;
  onOpenDojo?: () => void;
  onOpenExperiment?: (section: string) => void;
  /** Featured runnable problem in the code studio (Product → "Code studio"). */
  codeStudioHref?: string;
  onOpenCodeStudio?: () => void;
  /** Phone-first review deck, only when the `mobile` flag is on. */
  onOpenReviewDeck?: () => void;
  /** BigO City explainer — the memory-language page (how districts are built). */
  onOpenBigOCity?: () => void;
  /** Pattern Verse character gallery (`/learn/pattern-verse`). */
  onOpenPatternVerse?: () => void;
  /** Memory House — walkable rooms (`/learn/memory-rooms`). */
  onOpenMemoryRooms?: () => void;
  /** Memory alphabet — one picture per digit and letter (`/learn/memory-alphabet`). */
  onOpenMemoryAlphabet?: () => void;
  /** Scene Book — every published room scene (`/learn/scenes`, listed in the sitemap). */
  onOpenSceneBook?: () => void;
  /** Signed DSA awards (`/learn/certifications`). */
  onOpenCertifications?: () => void;
  /** Memory gallery (`/learn/problems`). */
  onOpenProblems?: () => void;
  /** Jobs — the job-search half of the product, only while it is open to this viewer. */
  onOpenJobs?: () => void;
  showLearn?: boolean;
  showPlans?: boolean;
  showInterview?: boolean;
  /**
   * In-page jumps to landing bands (Features, How it works).
   * Off on hosted marketing pages that do not paint those bands — a dead
   * `#lp-features` on Pricing is a conversion miss, not a footer.
   */
  showSectionJumps?: boolean;
}) {
  const year = new Date().getFullYear();
  const companyHref = getCompanyUrl('/');
  const statusPage = statusPageUrl();
  const sourceCode = readSourceCodeUrl();
  const publicOrigin = publicAppUrl();
  const operatorSetting = import.meta.env.VITE_PUBLIC_OPERATOR;
  const operator = siteOperator(publicOrigin, operatorSetting);
  const referenceOperator = publicOrigin === CANONICAL_ORIGIN && !operatorSetting?.trim();
  // The landmark is named "Site footer", not "Company": it holds Product,
  // Method, Company AND Legal, so naming one column named the whole region wrong.

  return (
    <footer aria-label="Site footer" className="lp-footer">
      <div className="lp-wrap lp-footer__grid">
        <div className="lp-footer__brand">
          <div className="lp-footer__logo">
            <EagleMark className="lp-footer__mark" />
            <BrandWordmark className="lp-footer__name" />
          </div>
          <p className="lp-footer__blurb">{COMPANY.blurb}</p>
        </div>

        <FooterColumn title="Product">
          {onOpenJobs ? (
            <li>
              <FooterLink href={pagePath('jobs')} onClick={onOpenJobs}>
                Jobs
              </FooterLink>
            </li>
          ) : null}
          {showLearn ? (
            <li>
              <FooterLink href={learnHref} onClick={onOpenLearn}>
                Learn
              </FooterLink>
            </li>
          ) : null}
          {showLearn && showSectionJumps ? (
            <li>
              <FooterJump targetId={LANDING_SECTION_IDS.features}>Features</FooterJump>
            </li>
          ) : null}
          {showLearn && codeStudioHref && onOpenCodeStudio ? (
            <li>
              <FooterLink href={codeStudioHref} onClick={onOpenCodeStudio}>
                Code studio
              </FooterLink>
            </li>
          ) : null}
          {showLearn && onOpenReviewDeck ? (
            <li>
              <FooterLink href={pagePath('mobile')} onClick={onOpenReviewDeck}>
                Review deck
              </FooterLink>
            </li>
          ) : null}
          {showLearn && showPlans ? (
            <li>
              {/* Same name as the chrome hub. "Plans" beside Pricing still
                  reads as billing; Practice does not. */}
              <FooterLink href={pagePath('plans')} onClick={onOpenPlans}>
                Practice
              </FooterLink>
            </li>
          ) : null}
          {showInterview ? (
            <li>
              <FooterLink onClick={onOpenCanvas}>Interview</FooterLink>
            </li>
          ) : null}
          {onOpenDojo ? (
            <li>
              <FooterLink href={pagePath('dojo')} onClick={onOpenDojo}>
                {DOJO_HUB_LABEL}
              </FooterLink>
            </li>
          ) : null}
          {onOpenPricing ? (
            <li>
              <FooterLink href={pagePath('pricing')} onClick={onOpenPricing}>
                Pricing
              </FooterLink>
            </li>
          ) : null}
          <li>
            <FooterGuideLink href={pagePath('blindspot-test')} onNavigate={onNavigate}>
              Blindspot test
            </FooterGuideLink>
          </li>
          <li>
            <FooterGuideLink href={pagePath('company-prep')} onNavigate={onNavigate}>
              Company prep
            </FooterGuideLink>
          </li>
          <li>
            <FooterGuideLink href={pagePath('big-o-atlas')} onNavigate={onNavigate}>
              BigO transit atlas
            </FooterGuideLink>
          </li>
          <li>
            <FooterGuideLink href={pagePath('code-to-pattern')} onNavigate={onNavigate}>
              Code to pattern
            </FooterGuideLink>
          </li>
          <li>
            <FooterGuideLink href={pagePath('dojo-duel')} onNavigate={onNavigate}>
              Memory duels
            </FooterGuideLink>
          </li>
        </FooterColumn>

        <FooterColumn title="Method">
          {showSectionJumps ? (
            <li>
              <FooterJump targetId={LANDING_SECTION_IDS.journey}>How it works</FooterJump>
            </li>
          ) : null}
          {showLearn && onOpenBigOCity ? (
            <li>
              <FooterLink href={pagePath('memory-language')} onClick={onOpenBigOCity}>
                BigO City
              </FooterLink>
            </li>
          ) : null}
          {showLearn && onOpenPatternVerse ? (
            <li>
              <FooterLink href={pagePath('pattern-verse')} onClick={onOpenPatternVerse}>
                City cast
              </FooterLink>
            </li>
          ) : null}
          {showLearn && onOpenMemoryRooms ? (
            <li>
              <FooterLink href={pagePath('memory-rooms')} onClick={onOpenMemoryRooms}>
                Memory House
              </FooterLink>
            </li>
          ) : null}
          {showLearn && onOpenMemoryAlphabet ? (
            <li>
              <FooterLink href={pagePath('memory-alphabet')} onClick={onOpenMemoryAlphabet}>
                Memory alphabet
              </FooterLink>
            </li>
          ) : null}
          {showLearn && onOpenSceneBook ? (
            <li>
              <FooterLink href={pagePath('scenes')} onClick={onOpenSceneBook}>
                Scene Book
              </FooterLink>
            </li>
          ) : null}
          {showLearn && onOpenCourseMap ? (
            <li>
              <FooterLink href={pagePath('course')} onClick={onOpenCourseMap}>
                Course map
              </FooterLink>
            </li>
          ) : null}
          {showLearn && onOpenMindMaps ? (
            <li>
              <FooterLink href={pagePath('mind-maps')} onClick={onOpenMindMaps}>
                Mind maps
              </FooterLink>
            </li>
          ) : null}
          {showLearn && onOpenCertifications ? (
            <li>
              <FooterLink href={pagePath('certifications')} onClick={onOpenCertifications}>
                Certifications
              </FooterLink>
            </li>
          ) : null}
          {showLearn && onOpenProblems ? (
            <li>
              <FooterLink href={pagePath('problems')} onClick={onOpenProblems}>
                {MEMORY_GALLERY_LABEL}
              </FooterLink>
            </li>
          ) : null}
          <li>
            <FooterGuideLink href={pagePath('why-you-forget')} onNavigate={onNavigate}>
              Why you forget
            </FooterGuideLink>
          </li>
          <li>
            <FooterGuideLink href={pagePath('spaced-repetition')} onNavigate={onNavigate}>
              Spaced repetition
            </FooterGuideLink>
          </li>
          <li>
            <FooterGuideLink href={pagePath('anki-vs-memory-room')} onNavigate={onNavigate}>
              Anki vs a room
            </FooterGuideLink>
          </li>
          <li>
            <FooterGuideLink href={pagePath('why-you-blank')} onNavigate={onNavigate}>
              Why you blank
            </FooterGuideLink>
          </li>
          <li>
            <FooterGuideLink href={pagePath('vs-coding-drills')} onNavigate={onNavigate}>
              Problem Drills vs Memory Rooms
            </FooterGuideLink>
          </li>
          <li>
            <FooterGuideLink href={pagePath('streak-badge')} onNavigate={onNavigate}>
              Streak badge
            </FooterGuideLink>
          </li>
          <li>
            <FooterGuideLink href={pagePath('discord-bot')} onNavigate={onNavigate}>
              Daily BigO Paradox post
            </FooterGuideLink>
          </li>
          <li>
            <FooterGuideLink href={pagePath('showcase')} onNavigate={onNavigate}>
              Memory showcase
            </FooterGuideLink>
          </li>
          {onOpenExperiment ? (
            <li>
              <FooterLink onClick={() => onOpenExperiment('memory-hub')}>Memory Hubs</FooterLink>
            </li>
          ) : null}
        </FooterColumn>

        <FooterColumn title="Company">
          <li>
            <FooterLink href={pagePath('about')} onClick={onOpenAbout}>
              About
            </FooterLink>
          </li>
          <li>
            <FooterAnchor href={`${pagePath('about')}#mission`}>Purpose &amp; Mission</FooterAnchor>
          </li>
          <li>
            <FooterAnchor href={`${pagePath('about')}#contact`}>Contact</FooterAnchor>
          </li>
          <li>
            <FooterGuideLink href={pagePath('help')} onNavigate={onNavigate}>
              Help
            </FooterGuideLink>
          </li>
          {statusPage ? (
            <li>
              <FooterAnchor href={statusPage} target="_blank" rel="noopener noreferrer">
                Status
              </FooterAnchor>
            </li>
          ) : null}
          {sourceCode ? (
            <li>
              <FooterAnchor href={sourceCode}>Source code</FooterAnchor>
            </li>
          ) : null}
          <li>
            <FooterAnchor href={companyHref}>{operator.productName ?? SITE_NAME}</FooterAnchor>
          </li>
          {operator.contactEmail && (
            <li>
              <FooterAnchor href={`mailto:${operator.contactEmail}`}>
                {operator.contactEmail}
              </FooterAnchor>
            </li>
          )}
          {operator.socialLinks.map(({ label, url }) => (
            <li key={label}>
              <FooterAnchor href={url} target="_blank" rel="noopener noreferrer">
                {label}
              </FooterAnchor>
            </li>
          ))}
        </FooterColumn>

        <FooterColumn title="Legal">
          {LEGAL_PAGE_LIST.map((page) => (
            <li key={page.slug}>
              <a
                href={legalPagePath(page)}
                onClick={(event) => {
                  if (!isPlainLeftClick(event) || !onNavigate) return;
                  event.preventDefault();
                  onNavigate(legalPagePath(page));
                }}
                className="lp-footer__link"
              >
                {page.label}
              </a>
            </li>
          ))}
          <li>
            <FooterAnchor href="/software-licenses.txt">Software licenses</FooterAnchor>
          </li>
          <li>
            <FooterGuideLink href={cmsPagePath('subprocessors')} onNavigate={onNavigate}>
              Sub-processors
            </FooterGuideLink>
          </li>
          <li>
            <button type="button" onClick={reopenConsent} className="lp-footer__link">
              Cookie settings
            </button>
          </li>
        </FooterColumn>
      </div>

      <div className="lp-wrap lp-footer__bot">
        {operator.name && (
          <span>
            {referenceOperator
              ? `© ${year} ${operator.name}. All rights reserved.`
              : `Operated by ${operator.name}`}
          </span>
        )}
        <span className="lp-footer__signoff">{COMPANY.signOff}</span>
        <div className="flex items-center gap-4">
          {operator.authorName && (
            <button type="button" onClick={onOpenAbout} className="lp-footer__link">
              Built by {operator.authorName}
            </button>
          )}
          <button
            type="button"
            onClick={(event) => scrollPageToTop(event.currentTarget)}
            className="lp-footer__link"
            aria-label="Back to top"
          >
            Back to top ↑
          </button>
        </div>
      </div>
    </footer>
  );
}
