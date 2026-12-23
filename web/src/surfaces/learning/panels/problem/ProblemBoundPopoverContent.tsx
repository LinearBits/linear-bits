import {
  ArrowLeftIcon,
  CheckCircle2Icon,
  ChevronRightIcon,
  OctagonAlertIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { BoundCategory, BoundLimitsAnalysis } from '@/lib/problem/boundLimitsMeta';
import type { ProgrammingLanguage } from '@/lib/programmingLanguage';
import { cn } from '@/lib/utils/cn';
import {
  BoundCapacityMeter,
  CATEGORY_ICONS,
  CATEGORY_LABELS,
  LanguageSvgIcon,
  stripParens,
} from './BoundPopoverParts';

type BoundPopoverView = 'overview' | ProgrammingLanguage;

function compactStatValue(
  label: string,
  value: string,
  hint: string,
  category: BoundCategory,
): { label: string; value: string; hint: string } {
  if (category === 'size') {
    if (label === 'Input Count') {
      const m = /^([\d,]+)\s+items$/i.exec(value);
      const compactCount = m?.[1] ? formatShortCount(m[1]) : value;
      return {
        label: 'Count',
        value: compactCount,
        hint: hint.replace(/ needed for index$/i, '').replace(/(\d+) bits/i, '$1-bit index'),
      };
    }
    if (label === '2D Grid Scale') {
      const parts = value.split('=');
      return {
        label: 'Grid',
        value: stripParens(parts[1]?.trim() ?? value).replace(/\s*cells$/i, ''),
        hint: parts[0]?.trim() ?? 'cells',
      };
    }
    if (label === 'RAM for Array') {
      return {
        label: 'RAM',
        value: stripParens(value),
        hint: stripParens(hint)
          .replace(/\s+as\s+/i, ' ')
          .replace(/\s+array$/i, ''),
      };
    }
    if (label === 'Time Budget') {
      const orSplit = value.split(/\s+(?:or|\/)\s+/i);
      const primary = orSplit[0]?.trim() ?? value;
      const alt = orSplit[1]?.trim();
      const opsMatch = /(n[²³]?\s*=\s*[\d.¹⁰¹¹¹²¹³¹⁴¹⁵¹⁶¹⁷¹⁸·]+)/.exec(hint);
      const shortOps = opsMatch?.[1]?.replace(/\s+/g, '') ?? '';
      const isTle = /tle|over/i.test(hint);
      return {
        label: 'Time',
        value: primary,
        hint: shortOps && isTle ? `${shortOps} TLEs` : alt ? `or ${alt}` : stripParens(hint),
      };
    }
  }

  if (category === 'charset') {
    return {
      label: stripParens(label),
      value: stripParens(value),
      hint: stripParens(hint).split('—')[0]?.trim() ?? '',
    };
  }

  return {
    label: stripParens(label),
    value: stripParens(value),
    hint: stripParens(hint),
  };
}

function formatShortCount(groupedDigits: string): string {
  const n = Number(groupedDigits.replace(/,/g, ''));
  if (!Number.isFinite(n)) return groupedDigits;
  if (n < 1_000) return String(n);
  if (n < 999_995) return `${Number((n / 1_000).toFixed(1))}K`;
  if (n < 999_995_000) return `${Number((n / 1_000_000).toFixed(1))}M`;
  return `${Number((n / 1_000_000_000).toFixed(1))}B`;
}

function compactLangBadge(badge: string): string {
  if (/auto bigint/i.test(badge)) return 'No overflow';
  if (/int64 for/i.test(badge)) return 'int64 for Σ/×';
  if (/use long for/i.test(badge)) return 'long for Σ/×';
  if (/must use long/i.test(badge)) return 'Use long';
  if (/32-bit & int ok/i.test(badge)) return 'int32 OK';
  if (/int \(32-bit\) ok/i.test(badge)) return 'int OK';
  return stripParens(badge);
}

function conciseBannerText(analysis: BoundLimitsAnalysis): string {
  const raw = analysis.smartBanner?.text ?? '';
  if (!raw) return '';
  // Trim repetitive lead-in when the meter already shows index fits in 32-bit
  if (analysis.category === 'size') {
    const pairsMatch = /total pairs n² = ([\d.¹⁰¹¹¹²¹³¹⁴¹⁵¹⁶¹⁷¹⁸]+)/.exec(raw);
    if (pairsMatch?.[1]) {
      return `Use int64 / long when counting pairs (n² = ${pairsMatch[1]} overflows 32-bit).`;
    }
    return stripParens(raw);
  }
  return raw;
}

function compactHeaderSub(analysis: BoundLimitsAnalysis): string | null {
  if (analysis.category === 'charset') return null;
  if (analysis.category === 'bitwidth') return stripParens(analysis.plainEnglishScale);
  // Avoid repeating `100,000` right beneath `[1, 100,000]`
  const m = /^Up to [\d,]+ \(([^)]+)\)$/.exec(analysis.plainEnglishScale);
  if (m?.[1]) return `Up to ${m[1]}`;
  if (analysis.signed) return null;
  return stripParens(analysis.plainEnglishScale);
}

export function ProblemBoundPopoverContent({
  analysis,
  activeLang,
  onInteractPin,
}: {
  analysis: BoundLimitsAnalysis;
  activeLang?: ProgrammingLanguage | undefined;
  onInteractPin?: (() => void) | undefined;
}) {
  const [view, setView] = useState<BoundPopoverView>('overview');

  const orderedLanguages = useMemo(() => {
    if (!activeLang) return analysis.languages;
    return [...analysis.languages].sort((a, b) => {
      if (a.lang === activeLang) return -1;
      if (b.lang === activeLang) return 1;
      return 0;
    });
  }, [activeLang, analysis.languages]);

  const selectedSpec = useMemo(
    () => orderedLanguages.find((spec) => spec.lang === view) ?? orderedLanguages[0],
    [orderedLanguages, view],
  );

  const CategoryIcon = CATEGORY_ICONS[analysis.category];
  const BannerIcon =
    analysis.smartBanner?.tone === 'good'
      ? CheckCircle2Icon
      : analysis.smartBanner?.tone === 'bad'
        ? OctagonAlertIcon
        : TriangleAlertIcon;

  const headerSub = compactHeaderSub(analysis);
  const bannerText = conciseBannerText(analysis);

  return (
    <div className="problem-bound-shell">
      <header className="problem-bound-popover__head">
        <div className="problem-bound-popover__head-top">
          <span className="problem-bound-popover__kicker">
            <CategoryIcon className="problem-bound-popover__kicker-icon" aria-hidden />
            <span>{CATEGORY_LABELS[analysis.category]}</span>
            <span className="problem-bound-popover__sep" aria-hidden>
              ·
            </span>
            <span className="problem-bound-popover__bits">{analysis.bitsLabel}</span>
          </span>
          <span className="problem-bound-popover__range">{analysis.rangeLabel}</span>
        </div>
        <div className="problem-bound-popover__title-row">
          <span className="problem-bound-popover__subject">{analysis.subject}</span>
          {headerSub ? (
            <span className="problem-bound-popover__plain-scale">{headerSub}</span>
          ) : null}
        </div>
      </header>

      {view === 'overview' ? (
        <div className="problem-bound-view" key="overview">
          {analysis.category !== 'value' ? (
            <>
              <section className="problem-bound-stats" aria-label="Sense of scale">
                {analysis.scaleCards.map((card) => {
                  const stat = compactStatValue(
                    card.label,
                    card.value,
                    card.hint,
                    analysis.category,
                  );
                  return (
                    <div key={card.label} className="problem-bound-stat" data-tone={card.tone}>
                      <span className="problem-bound-stat__label">{stat.label}</span>
                      <span className="problem-bound-stat__value">{stat.value}</span>
                      <span className="problem-bound-stat__hint">{stat.hint}</span>
                    </div>
                  );
                })}
              </section>

              <div className="problem-bound-divider" role="separator" />
            </>
          ) : (
            <div className="problem-bound-divider" role="separator" />
          )}

          <BoundCapacityMeter analysis={analysis} />

          <div className="problem-bound-divider" role="separator" />

          <div className="problem-bound-quick-langs" aria-label="Language type summary">
            {orderedLanguages.map((spec) => {
              const isActive = spec.lang === activeLang;
              return (
                <button
                  tabIndex={0}
                  key={spec.lang}
                  type="button"
                  className={cn(
                    'problem-bound-quick-pill',
                    isActive && 'problem-bound-quick-pill--active',
                  )}
                  data-quick-lang={spec.lang}
                  onClick={() => {
                    setView(spec.lang);
                    onInteractPin?.();
                  }}
                >
                  <span className="problem-bound-quick-pill__top">
                    <span className="problem-bound-quick-pill__lang">
                      <LanguageSvgIcon lang={spec.lang} />
                      <span>{spec.label}</span>
                    </span>
                    <ChevronRightIcon className="problem-bound-quick-pill__chev" aria-hidden />
                  </span>
                  <span className="problem-bound-quick-pill__badge" data-fit={spec.fitStatus}>
                    {compactLangBadge(spec.fitBadge)}
                  </span>
                </button>
              );
            })}
          </div>

          {analysis.smartBanner && bannerText ? (
            <p
              className="problem-bound-popover__banner"
              data-tone={analysis.smartBanner.tone}
              role="note"
            >
              <BannerIcon className="problem-bound-popover__banner-icon" aria-hidden />
              <span>{bannerText}</span>
            </p>
          ) : null}
        </div>
      ) : (
        selectedSpec && (
          <section
            className="problem-bound-detail"
            aria-label={`${selectedSpec.label} integer limits`}
          >
            <div className="problem-bound-detail__bar">
              <button
                tabIndex={0}
                type="button"
                className="problem-bound-back"
                onClick={() => {
                  setView('overview');
                  onInteractPin?.();
                }}
              >
                <ArrowLeftIcon className="problem-bound-back__icon" aria-hidden />
                <span>Overview</span>
              </button>

              <div
                className="problem-bound-lang-subtabs"
                role="tablist"
                aria-label="Select programming language"
              >
                {orderedLanguages.map((spec) => (
                  <button
                    tabIndex={0}
                    key={spec.lang}
                    type="button"
                    role="tab"
                    aria-selected={view === spec.lang}
                    className={cn(
                      'problem-bound-lang-subtab',
                      view === spec.lang && 'problem-bound-lang-subtab--active',
                    )}
                    onMouseEnter={() => setView(spec.lang)}
                    onClick={() => {
                      setView(spec.lang);
                      onInteractPin?.();
                    }}
                  >
                    <LanguageSvgIcon lang={spec.lang} />
                    <span>{spec.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div
              key={selectedSpec.lang}
              className={cn(
                'problem-bound-lang-card',
                selectedSpec.lang === activeLang && 'problem-bound-lang-card--active',
              )}
              data-lang={selectedSpec.lang}
              data-active={selectedSpec.lang === activeLang ? 'true' : undefined}
            >
              <div className="problem-bound-lang-card__head">
                <span className="problem-bound-lang-card__name">
                  <LanguageSvgIcon lang={selectedSpec.lang} />
                  <span>{selectedSpec.label}</span>
                  {selectedSpec.lang === activeLang ? (
                    <span
                      className="problem-bound-lang-card__active-dot"
                      title="Active studio language"
                      aria-hidden
                    />
                  ) : null}
                </span>
                <span className="problem-bound-lang-card__badge" data-fit={selectedSpec.fitStatus}>
                  {compactLangBadge(selectedSpec.fitBadge)}
                </span>
              </div>

              <dl className="problem-bound-lang-card__rows">
                <div className="problem-bound-lang-card__kv">
                  <dt className="problem-bound-lang-card__k">Value</dt>
                  <dd className="problem-bound-lang-card__v">{selectedSpec.singleType}</dd>
                </div>
                <div className="problem-bound-lang-card__kv">
                  <dt className="problem-bound-lang-card__k">{selectedSpec.accumLabel}</dt>
                  <dd
                    className={cn(
                      'problem-bound-lang-card__v',
                      selectedSpec.fitStatus !== 'safe' && 'problem-bound-lang-card__v--upgrade',
                    )}
                  >
                    {selectedSpec.accumType}
                  </dd>
                </div>
                <div className="problem-bound-lang-card__kv">
                  <dt className="problem-bound-lang-card__k">Limit</dt>
                  <dd className="problem-bound-lang-card__v">{selectedSpec.limitConstant}</dd>
                </div>
              </dl>

              <p className="problem-bound-lang-card__gotcha">{selectedSpec.gotcha}</p>
            </div>
          </section>
        )
      )}
    </div>
  );
}
