import type { CSSProperties } from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import { countLabel } from '@/lib/utils/plural';
import { BIGO_CITY_CAST_SUMMARY } from './city/bigOCityCastSummary';
import { CtaLink } from './landingLinks';
import { HOME_HREFS } from './homeContent';

const SKYLINE =
  'M0 120 V78 H26 V52 H44 V78 H58 V60 H80 V120 H96 V34 H114 V60 H128 V26 H150 V60 H164 V120 H180 V66 H196 V44 H216 V66 H232 V120 H246 V56 H262 V20 H286 V56 H302 V120 H318 V72 H340 V48 H356 V72 H372 V120 H388 V40 H408 V64 H426 V120 H442 V70 H466 V120 H480';

/**
 * BigO City: the cast of pattern characters, one per district. Jobs used to
 * share this band; it now has its own half of the page (TracksBand).
 */
export function CityBand({
  districtCount,
  onEnterCity,
}: {
  districtCount: number;
  onEnterCity: () => void;
}) {
  // Full width on its own, so it shows a fuller cast.
  const cast = BIGO_CITY_CAST_SUMMARY.slice(0, 8);
  const [first, second] = [cast[2], cast[1]];
  return (
    <section className="lp-band lp-duo" aria-label="BigO City" data-single="">
      <div className="lp-wrap lp-duo__grid">
        <article className="lp-city" id="big-o-city" aria-labelledby="lp-city-title">
          <svg
            className="lp-city__skyline"
            viewBox="0 0 480 120"
            preserveAspectRatio="none"
            aria-hidden
          >
            <path d={SKYLINE} />
          </svg>
          <span className="lp-city__moon" aria-hidden />
          <div className="lp-city__copy">
            <p className="lp-kick lp-kick--night">
              <Sparkles className="h-3.5 w-3.5" aria-hidden /> Meet the cast
            </p>
            <h2 id="lp-city-title">
              Big<span className="lp-city__o">O</span> City
            </h2>
            <p>
              {countLabel(districtCount, 'character')}, one per pattern, each living in their own
              district
              {first && second
                ? ` — ${first.name} looks after ${first.room.pattern.toLowerCase()}, ${second.name} after ${second.room.pattern.toLowerCase()}`
                : ''}
              . Once you know who lives where, you know which pattern to reach for.
            </p>
            <CtaLink
              href={HOME_HREFS.city}
              className="lp-btn lp-btn--night"
              ariaLabel="Enter BigO City"
              onClick={onEnterCity}
            >
              Enter BigO City <ArrowRight className="h-4 w-4" aria-hidden />
            </CtaLink>
          </div>
          <ul className="lp-city__cast" aria-label="Some of the cast">
            {cast.map((guide, index) => (
              <li key={guide.id} style={{ '--i': index } as CSSProperties}>
                <img
                  src={guide.portraitThumb}
                  alt=""
                  width={128}
                  height={128}
                  loading="lazy"
                  decoding="async"
                />
                <span>
                  <b>{guide.name}</b>
                  <small>{guide.room.pattern}</small>
                </span>
              </li>
            ))}
          </ul>
        </article>
      </div>
    </section>
  );
}
