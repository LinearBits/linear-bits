import { CheckCircle2, Columns3, Gauge, OctagonAlert, TriangleAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { BoundLimitsAnalysis } from '@/lib/problem/boundLimitsMeta';
import type { ProgrammingLanguage } from '@/lib/programmingLanguage';
import { cn } from '@/lib/utils/cn';
import {
  BoundCapacityMeter,
  CATEGORY_ICONS,
  LanguageSvgIcon,
  scaleCardIcon,
} from './BoundPopoverParts';

type BoundPopoverModeTab = 'scale' | 'languages';
type BoundLanguageSubTab = 'all' | ProgrammingLanguage;

export function ProblemBoundPopoverContent({
  analysis,
  activeLang,
  onInteractPin,
}: {
  analysis: BoundLimitsAnalysis;
  activeLang?: ProgrammingLanguage | undefined;
  onInteractPin?: (() => void) | undefined;
}) {
  const [modeTab, setModeTab] = useState<BoundPopoverModeTab>('scale');
  const [langSubTab, setLangSubTab] = useState<BoundLanguageSubTab>('all');

  const orderedLanguages = useMemo(() => {
    if (!activeLang) return analysis.languages;
    return [...analysis.languages].sort((a, b) => {
      if (a.lang === activeLang) return -1;
      if (b.lang === activeLang) return 1;
      return 0;
    });
  }, [activeLang, analysis.languages]);

  const visibleLanguages = useMemo(() => {
    if (langSubTab === 'all') return orderedLanguages;
    return orderedLanguages.filter((spec) => spec.lang === langSubTab);
  }, [langSubTab, orderedLanguages]);

  const anyNeedsUpgrade = useMemo(
    () => analysis.languages.some((spec) => spec.fitStatus !== 'safe'),
    [analysis.languages],
  );

  const CategoryIcon = CATEGORY_ICONS[analysis.category];
  const BannerIcon =
    analysis.smartBanner?.tone === 'good'
      ? CheckCircle2
      : analysis.smartBanner?.tone === 'bad'
        ? OctagonAlert
        : TriangleAlert;

  return (
    <>
      <header className="problem-bound-popover__head">
        <div className="problem-bound-popover__head-top">
          <span className="problem-bound-popover__kicker">
            <CategoryIcon className="problem-bound-popover__kicker-icon" aria-hidden />
            <span>{analysis.badgeLabel}</span>
          </span>
          <span className="problem-bound-popover__bits-pill">{analysis.bitsLabel}</span>
        </div>
        <div className="problem-bound-popover__title-row">
          <span className="problem-bound-popover__subject">{analysis.subject}</span>
          <span className="problem-bound-popover__range">{analysis.rangeLabel}</span>
        </div>
        <p className="problem-bound-popover__plain-scale">{analysis.plainEnglishScale}</p>
      </header>

      <div className="problem-bound-tabs" role="tablist" aria-label="Bound analysis view">
        <button
          type="button"
          role="tab"
          aria-selected={modeTab === 'scale'}
          className={cn('problem-bound-tab', modeTab === 'scale' && 'problem-bound-tab--active')}
          onMouseEnter={() => setModeTab('scale')}
          onClick={() => {
            setModeTab('scale');
            onInteractPin?.();
          }}
        >
          <Gauge className="problem-bound-tab__icon" aria-hidden />
          <span>Scale & Meter</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={modeTab === 'languages'}
          className={cn(
            'problem-bound-tab',
            modeTab === 'languages' && 'problem-bound-tab--active',
          )}
          onMouseEnter={() => {
            setModeTab('languages');
            setLangSubTab('all');
          }}
          onClick={() => {
            setModeTab('languages');
            setLangSubTab('all');
            onInteractPin?.();
          }}
        >
          <span className="problem-bound-tab__lang-icons" aria-hidden>
            <LanguageSvgIcon lang="java" />
            <LanguageSvgIcon lang="go" />
            <LanguageSvgIcon lang="python" />
          </span>
          <span>3 Languages</span>
          {anyNeedsUpgrade ? (
            <span
              className="problem-bound-tab__warn-dot"
              title="64-bit upgrade needed for sums or products"
              aria-hidden
            />
          ) : null}
        </button>
      </div>

      {modeTab === 'scale' ? (
        <>
          <section className="problem-bound-popover__scale-grid" aria-label="Sense of scale">
            {analysis.scaleCards.map((card, index) => {
              const CardIcon = scaleCardIcon(analysis.category, index);
              return (
                <div
                  key={card.label}
                  className="problem-bound-popover__scale-card"
                  data-tone={card.tone}
                >
                  <div className="problem-bound-popover__scale-head">
                    <CardIcon className="problem-bound-popover__scale-icon" aria-hidden />
                    <span className="problem-bound-popover__scale-label">{card.label}</span>
                  </div>
                  <span className="problem-bound-popover__scale-value">{card.value}</span>
                  <span className="problem-bound-popover__scale-hint">{card.hint}</span>
                </div>
              );
            })}
          </section>

          <BoundCapacityMeter analysis={analysis} />

          <div className="problem-bound-quick-langs" aria-label="Quick 3-language fit summary">
            {orderedLanguages.map((spec) => {
              const isActive = spec.lang === activeLang;
              return (
                <button
                  key={spec.lang}
                  type="button"
                  className={cn(
                    'problem-bound-quick-pill',
                    isActive && 'problem-bound-quick-pill--active',
                  )}
                  data-quick-lang={spec.lang}
                  onClick={() => {
                    setModeTab('languages');
                    setLangSubTab(spec.lang);
                    onInteractPin?.();
                  }}
                >
                  <span className="problem-bound-quick-pill__lang">
                    <LanguageSvgIcon lang={spec.lang} />
                    <span>{spec.label}</span>
                  </span>
                  <span className="problem-bound-quick-pill__badge" data-fit={spec.fitStatus}>
                    {spec.fitBadge}
                  </span>
                </button>
              );
            })}
          </div>

          {analysis.smartBanner ? (
            <p
              className="problem-bound-popover__banner"
              data-tone={analysis.smartBanner.tone}
              role="note"
            >
              <BannerIcon className="problem-bound-popover__banner-icon" aria-hidden />
              <span>{analysis.smartBanner.text}</span>
            </p>
          ) : null}
        </>
      ) : (
        <section className="problem-bound-langs" aria-label="Data types in Go, Java, and Python">
          <div
            className="problem-bound-lang-subtabs"
            role="tablist"
            aria-label="Select programming language"
          >
            <button
              type="button"
              role="tab"
              aria-selected={langSubTab === 'all'}
              className={cn(
                'problem-bound-lang-subtab',
                langSubTab === 'all' && 'problem-bound-lang-subtab--active',
              )}
              onMouseEnter={() => setLangSubTab('all')}
              onClick={() => {
                setLangSubTab('all');
                onInteractPin?.();
              }}
            >
              <Columns3 className="problem-bound-tab__icon" aria-hidden />
              <span>All 3</span>
            </button>
            {orderedLanguages.map((spec) => (
              <button
                key={spec.lang}
                type="button"
                role="tab"
                aria-selected={langSubTab === spec.lang}
                className={cn(
                  'problem-bound-lang-subtab',
                  langSubTab === spec.lang && 'problem-bound-lang-subtab--active',
                )}
                onMouseEnter={() => setLangSubTab(spec.lang)}
                onClick={() => {
                  setLangSubTab(spec.lang);
                  onInteractPin?.();
                }}
              >
                <LanguageSvgIcon lang={spec.lang} />
                <span>{spec.label}</span>
              </button>
            ))}
          </div>

          <div
            className={cn(
              'problem-bound-langs__grid',
              visibleLanguages.length === 1 && 'problem-bound-langs__grid--single',
            )}
          >
            {visibleLanguages.map((spec) => {
              const isActive = spec.lang === activeLang;
              return (
                <div
                  key={spec.lang}
                  className={cn(
                    'problem-bound-lang-card',
                    isActive && 'problem-bound-lang-card--active',
                  )}
                  data-lang={spec.lang}
                  data-active={isActive ? 'true' : undefined}
                >
                  <div className="problem-bound-lang-card__head">
                    <span className="problem-bound-lang-card__name">
                      <LanguageSvgIcon lang={spec.lang} />
                      <span>{spec.label}</span>
                      {isActive ? (
                        <span
                          className="problem-bound-lang-card__active-dot"
                          title="Active studio language"
                          aria-hidden
                        />
                      ) : null}
                    </span>
                    <span className="problem-bound-lang-card__badge" data-fit={spec.fitStatus}>
                      {spec.fitBadge}
                    </span>
                  </div>

                  <div className="problem-bound-lang-card__rows">
                    <div className="problem-bound-lang-card__kv">
                      <span className="problem-bound-lang-card__k">Value</span>
                      <code className="problem-bound-lang-card__v">{spec.singleType}</code>
                    </div>
                    <div className="problem-bound-lang-card__kv">
                      <span className="problem-bound-lang-card__k">{spec.accumLabel}</span>
                      <code
                        className={cn(
                          'problem-bound-lang-card__v',
                          spec.fitStatus !== 'safe' && 'problem-bound-lang-card__v--upgrade',
                        )}
                      >
                        {spec.accumType}
                      </code>
                    </div>
                    <div className="problem-bound-lang-card__kv">
                      <span className="problem-bound-lang-card__k">Limit</span>
                      <code className="problem-bound-lang-card__v">{spec.limitConstant}</code>
                    </div>
                  </div>

                  <p className="problem-bound-lang-card__gotcha">{spec.gotcha}</p>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}
