import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import { LearnWidget } from './widgets/LearnWidget';
import { DotMatrix } from './widgets/DotMatrix';
import { MemorizationUpsell } from './MemorizationUpsell';
import { formatReviewForecast } from './progressSignals';
import type { DashboardDue } from './useDashboardAggregates';

/**
 * The review reading, in three states.
 *
 * `due` is null in two of them and the difference matters: while the
 * entitlement is unresolved the widget renders NOTHING — a subscriber on a
 * cold load must never see a lock flash — and only once the answer comes back
 * withheld does the upsell stand in, with no heading of its own.
 */
/** Every state carries the anchor: the walkthrough points at the widget, not at one of its states. */
const REVIEWS_ANCHOR = tourAnchor(TOUR_ANCHORS.learnReviews);

export function DashboardReviewsWidget({
  due,
  dueCount,
  memorization,
  onStartReview,
}: {
  due: DashboardDue | null;
  /** The "due now" instant count, distinct from the forecast's day boundary. */
  dueCount: number;
  memorization: { resolved: boolean; allowed: boolean };
  onStartReview?: (() => void) | undefined;
}) {
  if (!due) {
    if (!memorization.resolved || memorization.allowed) return null;
    return (
      <LearnWidget id="reviews" title="Reviews" headingHidden dataAttrs={REVIEWS_ANCHOR}>
        <MemorizationUpsell />
      </LearnWidget>
    );
  }

  const { cardCount, forecast, lights } = due;

  if (cardCount === 0) {
    return (
      <LearnWidget
        id="reviews"
        title="Reviews"
        teach="No reviews yet — solving problems builds your review deck."
        dataAttrs={REVIEWS_ANCHOR}
      />
    );
  }

  if (forecast.today === 0) {
    return (
      <LearnWidget
        id="reviews"
        title="Reviews"
        teach={`Nothing due today.${forecast.tomorrow > 0 ? ` Next reviews: ${forecast.tomorrow} tomorrow.` : ''}`}
        dataAttrs={REVIEWS_ANCHOR}
      />
    );
  }

  const dark = lights.filter((light) => light === 0).length;

  return (
    <LearnWidget
      id="reviews"
      title="Reviews"
      stat={formatReviewForecast(forecast)}
      dataAttrs={REVIEWS_ANCHOR}
      {...(lights.length > 0
        ? { teach: 'Each square is a memory room — dark means due now.' }
        : {})}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="lw-due">
          <strong>{dueCount}</strong>
          <span>due now</span>
        </p>
        {onStartReview ? (
          <button type="button" className="lw-btn" onClick={onStartReview}>
            Start review
          </button>
        ) : null}
      </div>
      <DotMatrix
        lights={lights}
        columns={16}
        label={`${dark} of ${lights.length} memory rooms need review now`}
      />
    </LearnWidget>
  );
}
