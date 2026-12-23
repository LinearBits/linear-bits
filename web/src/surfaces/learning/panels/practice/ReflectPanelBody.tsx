import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2Icon, SparklesIcon, TargetIcon } from 'lucide-react';
import { Btn, useCanvasActions, useCanvasStatic } from '@/surfaces/collaboration/canvas';
import { SolutionReviewSection } from '@/surfaces/learning/learn/review';
import { useCodeStudioContentOptional } from '@/surfaces/learning/learn/studio/hooks/useCodeStudio';
import { scheduleReflectionReview } from '@/store/persistence';
import { useSrsCard } from '@/store/persistence/srs';
import { recordLearningEvent } from '@/store/persistence/learningEventQueue';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import { SaveToAccountHint } from '@/shell/SaveToAccountHint';
import { once } from '@/lib/utils/pureMemo';
import {
  adoptTemporaryReflection,
  loadStudioJourney,
  reflectionRecommendation,
  saveStudioReflection,
  saveStudioReflectionDraft,
} from '@/surfaces/learning/learn/studio/studioJourney';
import './ReflectPanelBody.css';

const CONFIDENCE_LABELS = ['Lost', 'Shaky', 'Developing', 'Solid', 'Ready'] as const;
const MAX_TIMEOUT_DELAY = 2_147_483_647;

// Built once on first use: constructing a formatter resolves the locale, and the
// footer re-rendered it on every keystroke in the reflection fields.
const reviewDateFormat = once(
  () => new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }),
);

export function ReflectPanelBody() {
  const { item } = useCanvasStatic();
  const { accountBlocked, accountId, accountScope, canMark, canSave, needsSignIn } =
    usePersonalizationAccess();
  if (accountBlocked) {
    return <p role="status">Reflection is unavailable for the current session.</p>;
  }
  return (
    <ReflectPanelSession
      key={JSON.stringify([item.id, accountScope, canSave])}
      accountId={needsSignIn ? null : accountId}
      savePersonalization={canSave}
      recordToAccount={canMark}
    />
  );
}

function ReflectPanelSession({
  accountId,
  savePersonalization,
  recordToAccount,
}: {
  accountId: string | null;
  /** Keep the reflection and its review in this browser (and the account with Pro). */
  savePersonalization: boolean;
  /** Send the graded reflection to the account's learning record. */
  recordToAccount: boolean;
}) {
  const runtime = useAppRuntime();
  const { item, plugin } = useCanvasStatic();
  const studioContent = useCodeStudioContentOptional();
  const { advancePractice } = useCanvasActions();
  // Seeds the field state below only, so one read at mount is enough: re-reading
  // storage on every keystroke was pure waste.
  const [journey] = useState(() => {
    // This session remounts when saving turns on; keep what was typed before it.
    if (savePersonalization) adoptTemporaryReflection(item.id, accountId, runtime);
    return loadStudioJourney(item.id, savePersonalization, accountId, runtime);
  });
  const saved = journey.reflectionDraft ?? journey.reflection;
  const [takeaway, setTakeaway] = useState(saved?.takeaway ?? '');
  const [friction, setFriction] = useState(saved?.friction ?? '');
  const [confidence, setConfidence] = useState(saved?.confidence ?? 3);
  const card = useSrsCard(savePersonalization ? item.id : undefined);
  const [clockTick, setClockTick] = useState(0);
  const futureDue = card && card.due > Date.now() ? card.due : undefined;
  useEffect(() => {
    if (futureDue === undefined) return;
    const refresh = () => setClockTick((tick) => tick + 1);
    const delay = Math.min(MAX_TIMEOUT_DELAY, Math.max(0, futureDue - Date.now()));
    const timer = window.setTimeout(refresh, delay);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [clockTick, futureDue]);

  const dueKey = card && futureDue === undefined ? `${card.reps}:${card.due}` : null;
  const [gradedDueKey, setGradedDueKey] = useState<string | null>(null);
  const duePending = dueKey !== null && dueKey !== gradedDueKey;
  const [finished, setFinished] = useState(journey.completed.includes('reflect'));
  const complete = finished && !duePending;
  const [lastSavedDue, setReviewDue] = useState(saved?.reviewDue ?? journey.reflection?.reviewDue);
  const reviewDue = card?.due ?? lastSavedDue;
  const [hasSavedReflection, setHasSavedReflection] = useState(journey.reflection != null);

  const alternateReferences = useMemo(
    () => studioContent?.variants.filter((_, index) => index !== studioContent.active),
    [studioContent?.active, studioContent?.variants],
  );

  const persistDraft = (next: { takeaway: string; friction: string; confidence: number }) =>
    saveStudioReflectionDraft(item.id, next, savePersonalization, accountId, runtime);

  const persist = () => {
    if (complete) return;
    let due = reviewDue;
    if (duePending || (!hasSavedReflection && !card)) {
      if (savePersonalization) due = scheduleReflectionReview(item.id, confidence).due;
      setGradedDueKey(dueKey);
      if (recordToAccount)
        recordLearningEvent({
          itemId: item.id,
          skillIds: item.skillIds,
          source: 'reflect',
          contentVersion: item.contentVersion,
          correct: false,
          confidence: confidence as 1 | 2 | 3 | 4 | 5,
          policyVersion: 'reflection-fsrs-v1',
        });
    }
    saveStudioReflection(
      item.id,
      {
        takeaway,
        friction,
        confidence,
        ...(due ? { reviewDue: due } : {}),
      },
      savePersonalization,
      accountId,
      runtime,
    );
    setHasSavedReflection(true);
    setReviewDue(due);
    setFinished(true);
    advancePractice('reflect');
  };

  return (
    <section className="studio-reflection nodrag nowheel">
      <header className="studio-reflection__hero">
        <div>
          <p>
            <SparklesIcon aria-hidden="true" /> Close the learning loop
          </p>
          <h2>Lock in what changed in your thinking.</h2>
          <span>
            A short reflection turns this session into evidence you and a coach can use later.
          </span>
        </div>
        <div className="studio-reflection__signal" aria-label={`Confidence ${confidence} of 5`}>
          <strong>{confidence}</strong>
          <span>/5 confidence</span>
        </div>
      </header>

      {/* Reads the learner's own Run Studio buffer; renders nothing when there
          isn't one, so an unattempted problem stays exactly as it was. */}
      <SolutionReviewSection
        key={item.id}
        itemId={item.id}
        reference={studioContent?.reference}
        language={studioContent?.code?.lang}
        alternateReferences={alternateReferences}
        targetTime={plugin?.meta?.timeComplexity}
        referenceApproachLabel={studioContent?.code?.approachLabel}
      />

      <div className="studio-reflection__grid">
        <label>
          <span>What clicked?</span>
          <small>Name the pattern, invariant, or decision you can now explain.</small>
          <textarea
            value={takeaway}
            onChange={(event) => {
              const value = event.target.value;
              setTakeaway(value);
              setFinished(false);
              persistDraft({ takeaway: value, friction, confidence });
            }}
            rows={4}
            maxLength={600}
            placeholder="The key invariant is…"
          />
        </label>
        <label>
          <span>Where did you hesitate?</span>
          <small>Capture the misconception or edge case worth revisiting.</small>
          <textarea
            value={friction}
            onChange={(event) => {
              const value = event.target.value;
              setFriction(value);
              setFinished(false);
              persistDraft({ takeaway, friction: value, confidence });
            }}
            rows={4}
            maxLength={600}
            placeholder="I almost missed…"
          />
        </label>
      </div>

      <fieldset className="studio-reflection__confidence">
        <legend>How confidently could you explain this in an interview?</legend>
        <div>
          {CONFIDENCE_LABELS.map((label, index) => {
            const value = index + 1;
            return (
              <button
                tabIndex={0}
                key={label}
                type="button"
                aria-pressed={confidence === value}
                onClick={() => {
                  setConfidence(value);
                  setFinished(false);
                  persistDraft({ takeaway, friction, confidence: value });
                }}
              >
                <strong>{value}</strong>
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <footer className="studio-reflection__footer">
        <div>
          <TargetIcon aria-hidden="true" />
          <span>
            <small>Recommended next move</small>
            {duePending
              ? 'Review due now.'
              : reviewDue
                ? `Review scheduled ${reviewDateFormat().format(reviewDue)}.`
                : reflectionRecommendation(confidence)}
          </span>
        </div>
        <Btn variant="primary" size="sm" disabled={!takeaway.trim() || complete} onClick={persist}>
          <CheckCircle2Icon className="h-4 w-4" />
          {complete
            ? savePersonalization
              ? 'Reflection saved'
              : 'Reflection complete'
            : 'Finish session'}
        </Btn>
        <SaveToAccountHint source="reflection" what="your reflection" />
      </footer>
      <span className="sr-only" aria-live="polite">
        {complete
          ? savePersonalization
            ? 'Reflection saved and learning session completed.'
            : 'Reflection complete for this visit.'
          : ''}
      </span>
    </section>
  );
}
