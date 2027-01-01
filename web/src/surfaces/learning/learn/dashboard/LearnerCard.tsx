import { lazy, Suspense, useId, useState, type ReactNode } from 'react';
import { ArrowRightIcon } from 'lucide-react';
import type { RecommendationFeedback } from '@linearbits/shared';
import { MlBadge } from '@linearbits/design/components/MlBadge';
import { BIGO_CITY_CAST_BY_ID } from '@/surfaces/marketing/home/city/bigOCityCast';
import { normalizeProfileCharacterId } from '@/surfaces/marketing/home/city/bigOCityCastSummary';
import { CompanyInterviewTags } from '@/surfaces/learning/learn/problems/company-tags';
import { loadProfileCharacterAvatar } from '@/shell/ProfileCharacterAvatarLoader';
import { CityGuideMark } from '@/components/shared/CityGuideMark';
import { CitySkyline } from './city/CitySkyline';
import { CompanionPickerDialog } from './city/CompanionPickerDialog';
import { companionLine, companionSalute } from './city/learnCompanion';
import type { CompanionSettings, CompanionSignals } from './city/learnCompanion';
import { FEEDBACK_LABELS, reasonSentence } from './recommendationReasons';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';

const ProfileCharacterAvatar = lazy(() => loadProfileCharacterAvatar(() => null));

export interface FocusHeroProps {
  title: string;
  itemId?: string;
  /** Identity of the backing recommendation; the rated state is scoped to it. */
  recommendationId?: string;
  /** One prose line under the title; present when a recommendation backs it. */
  reason?: string;
  reasonCode?: string;
  /** A pad model ranked this pick (learned or signal rank policy). */
  mlRanked?: boolean;
  feedbackOptions?: readonly RecommendationFeedback[];
  primaryLabel: string;
  primaryDisabled: boolean;
  onPrimary: () => void;
  /** Session-only dismissal; absent when the suggestion cannot be skipped. */
  onDismiss?: (() => void) | undefined;
  onFeedback?: ((feedback: RecommendationFeedback) => void) | undefined;
}

/**
 * The page's one masthead: the learner, at size.
 *
 * The account portrait is the subject rather than an affordance — big, framed
 * by the identity on one side and the card's edge on the other — and it is the
 * learner's OWN picture, so the page opens with who they are instead of a
 * stock mascot. The guide stays, demoted to a byline that opens the picker.
 *
 * Everything here is identity or a reading the rest of the page already shows;
 * the card never introduces a claim of its own. Telemetry stays with the host,
 * which remains the sole emitter of the primary-CTA event.
 */
export function LearnerCard({
  accountSeed,
  learnerLabel,
  level,
  companionSettings,
  companionSignals,
  onCompanionSave,
  hero,
  firstRun,
  readiness,
  now = Date.now,
  strip,
  children,
}: {
  /** `profile.avatar_seed`; absent for a guest or an offline auth answer. */
  readonly accountSeed?: string | undefined;
  /** Display name for the greeting; empty falls back to a nameless salute. */
  readonly learnerLabel?: string | undefined;
  readonly level: number;
  readonly companionSettings: CompanionSettings;
  readonly companionSignals: CompanionSignals;
  readonly onCompanionSave: (next: CompanionSettings) => void;
  /** The next-action block; null while the first-run welcome is the focus. */
  readonly hero: FocusHeroProps | null;
  readonly firstRun?: boolean;
  readonly readiness: number;
  readonly now?: () => number;
  /** The habit strip (streak, runs, reminders), under the identity. */
  readonly strip?: ReactNode;
  /** First-run welcome, which takes the hero's cell. */
  readonly children?: ReactNode;
}) {
  // The card outlives any one suggestion, so the rated option carries the
  // recommendation's id: when the policy rotates, the fieldset starts unrated
  // instead of inheriting the old aria-pressed state.
  const [rated, setRated] = useState<{ id: string; option: RecommendationFeedback } | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const feedback = rated && rated.id === (hero?.recommendationId ?? '') ? rated.option : null;
  const heroTitleId = useId();

  const guide = BIGO_CITY_CAST_BY_ID[companionSettings.guideId];
  const line = companionLine(
    companionSettings.guideId,
    companionSettings.guideVoice,
    companionSignals,
  );
  const portraitUrl =
    BIGO_CITY_CAST_BY_ID[normalizeProfileCharacterId(accountSeed ?? companionSettings.guideId)]
      .portrait;

  return (
    <section
      className="learn-card bg-surface-100 border-border-default"
      aria-label="Your learning"
      data-first-run={firstRun ? 'true' : undefined}
      {...tourAnchor(TOUR_ANCHORS.learnIdentity)}
    >
      {/* The one piece of decoration on the page, and it carries information:
          the lit windows track readiness. */}
      <CitySkyline readiness={readiness} />

      <div className="learn-card__face">
        {/* The learner's own account image, at size. With no account to read —
            a guest, or auth that never answered — the same component renders
            the guide's face instead, so the masthead never changes shape
            between the two states and only the picker goes away. */}
        <Suspense
          fallback={
            <img
              src={portraitUrl}
              alt=""
              width={200}
              height={200}
              className="learn-card__portrait"
            />
          }
        >
          <ProfileCharacterAvatar
            seed={accountSeed ?? companionSettings.guideId}
            size={200}
            hero
            portraitUrl={portraitUrl}
            decorative
            {...(accountSeed ? { editable: true } : {})}
            className="learn-card__portrait"
          />
        </Suspense>
      </div>

      <div className="learn-card__identity">
        <p className="learn-card__eyebrow heading-meta">My Learning Studio</p>
        <h1 id="learning-dashboard-title" className="learn-card__name heading-section">
          <bdi dir="ltr">{companionSalute(learnerLabel ?? '', new Date(now()).getHours())}</bdi>
        </h1>
        <p className="learn-card__meta">Level {level}</p>
        <button
          tabIndex={0}
          type="button"
          className="learn-card__byline"
          aria-haspopup="dialog"
          aria-expanded={pickerOpen}
          onClick={() => setPickerOpen(true)}
        >
          <CityGuideMark guideId={guide.id} size="sm" />
          Guided by {guide.name} · {guide.district}
        </button>
        {line ? <p className="learn-card__line">{line}</p> : null}
        {strip}
      </div>

      {hero ? (
        <section
          className="learn-card__next ph-no-capture"
          aria-labelledby={heroTitleId}
          data-analytics-sensitive="true"
        >
          <p className="learn-card__eyebrow learn-card__eyebrow--accent">Next up</p>
          <h3 id={heroTitleId} className="learn-card__title">
            {hero.title}
          </h3>
          {hero.itemId && (
            <CompanyInterviewTags problem={hero.itemId} compact maxVisible={2} className="mt-2" />
          )}
          <div className="learn-card__actions">
            <button
              tabIndex={hero.primaryDisabled ? -1 : 0}
              type="button"
              className="learn-card__cta"
              onClick={hero.onPrimary}
              disabled={hero.primaryDisabled}
            >
              {hero.primaryLabel} <ArrowRightIcon aria-hidden="true" />
            </button>
          </div>
          {hero.reasonCode || hero.onFeedback || hero.onDismiss ? (
            // Keyed by suggestion identity so open disclosures collapse when
            // the recommendation rotates.
            <div key={hero.recommendationId ?? 'mission'} className="learn-card__meta-row">
              {/* ONE disclosure where there were two: the reason and the
                  usefulness question are the same conversation. */}
              {hero.reasonCode || hero.reason || hero.onFeedback ? (
                <details className="learn-card__why">
                  <summary>
                    Why this?
                    {hero.mlRanked ? (
                      <MlBadge
                        className="ml-1.5"
                        title="Ranked for you by a LinearBits machine-learning model"
                      />
                    ) : null}
                  </summary>
                  {hero.reason ? <p className="learn-card__reason">{hero.reason}</p> : null}
                  {hero.reasonCode ? <p>{reasonSentence(hero.reasonCode)}</p> : null}
                  {hero.mlRanked ? (
                    <p>Ranked by a model trained on your practice history.</p>
                  ) : null}
                  {hero.onFeedback && hero.feedbackOptions?.length ? (
                    <fieldset>
                      <legend className="sr-only">Was this suggestion useful?</legend>
                      {hero.feedbackOptions.map((option) => (
                        <button
                          tabIndex={0}
                          key={option}
                          type="button"
                          aria-pressed={feedback === option}
                          onClick={() => {
                            setRated({ id: hero.recommendationId ?? '', option });
                            hero.onFeedback?.(option);
                          }}
                        >
                          {FEEDBACK_LABELS[option]}
                        </button>
                      ))}
                    </fieldset>
                  ) : null}
                </details>
              ) : null}
              {hero.onDismiss ? (
                <button
                  tabIndex={0}
                  type="button"
                  className="learn-card__skip"
                  onClick={hero.onDismiss}
                >
                  Skip for now
                </button>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : (
        children
      )}

      <CompanionPickerDialog
        open={pickerOpen}
        settings={companionSettings}
        signals={companionSignals}
        onClose={() => setPickerOpen(false)}
        onSave={onCompanionSave}
      />
    </section>
  );
}
