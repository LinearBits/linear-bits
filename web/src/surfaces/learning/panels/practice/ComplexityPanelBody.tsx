import { useMemo, useState } from 'react';
import { TrendingUpIcon } from 'lucide-react';
import { QuizChoiceLabel } from '../../../../components/shared/QuizChoiceLabel';
import { hasDuplicateQuizChoiceHeadlines } from '@/lib/quiz';
import { COMPLEXITY_POOL, formatComplexityChoice, buildShuffledChoices } from '@/lib/quiz';
import { patternsForTags } from '../../../../content/patterns';

import {
  useCanvasStatic,
  Btn,
  EmptyState,
  Hint,
  Option,
  Section,
} from '@/surfaces/collaboration/canvas';
/** #57 Complexity quiz: pick the right Big-O (answer derived from the pattern card). */
export function ComplexityPanelBody() {
  const { item } = useCanvasStatic();
  const cards = patternsForTags(item.tags);
  // Balanced to one level of nesting. `/O\([^)]*\)/` stopped at the FIRST close
  // paren, so a card reading "O(n(n+1)/2)" yielded the unbalanced string
  // "O(n(n+1)" — and that was then presented to the learner as the CORRECT
  // answer, with three well-formed distractors beside it.
  const rawAnswer =
    cards.map((c) => c.complexity.match(/O\((?:[^()]|\([^()]*\))*\)/)?.[0]).find(Boolean) ?? null;
  // Canonicalize to the pool's spacing (e.g. "O(V + E)" → "O(V+E)") so the answer
  // isn't duplicated as a distractor and the correct-choice comparison matches.
  // An extraction the pool does not recognise is not quizzable: it would be the
  // only oddly-formed option on screen, which gives the answer away even when it
  // is right, and is simply wrong when it is not.
  const answer = rawAnswer
    ? (COMPLEXITY_POOL.find((p) => p.replace(/\s+/g, '') === rawAnswer.replace(/\s+/g, '')) ?? null)
    : null;
  const [round, setRound] = useState(0);
  // Keyed to the problem: the panel stays mounted as the studio moves between
  // problems, and a pick carried over marked the next problem answered,
  // revealing its complexity before the learner had chosen anything.
  const [pick, setPick] = useState<{ itemId: string; choice: string } | null>(null);
  const picked = pick?.itemId === item.id ? pick.choice : null;
  const setPicked = (choice: string | null) =>
    setPick(choice === null ? null : { itemId: item.id, choice });
  const choices = useMemo(() => {
    if (!answer) return [];
    return buildShuffledChoices(answer, COMPLEXITY_POOL, round).map(formatComplexityChoice);
  }, [answer, round]);
  const formattedAnswer = answer ? formatComplexityChoice(answer) : null;
  if (!answer) {
    return (
      <EmptyState
        icon={<TrendingUpIcon className="h-5 w-5" />}
        title="No complexity data"
        // Was "This problem's tags have no pattern card yet." — internal
        // authoring vocabulary shown to learners.
        hint="We haven't published a complexity drill for this problem yet."
      />
    );
  }
  const answered = picked !== null;
  const wrong = answered && picked !== formattedAnswer;
  const showChoiceDetail = hasDuplicateQuizChoiceHeadlines(choices);
  return (
    <div className="practice-panel practice-panel--complexity nodrag flex flex-col gap-2">
      <Section title={`Complexity of ${item.title}`} bordered={false}>
        <div className="practice-choice-stack flex flex-col gap-1.5">
          {choices.map((c) => {
            const state = !answered
              ? 'idle'
              : c === formattedAnswer
                ? 'correct'
                : c === picked
                  ? 'wrong'
                  : 'dim';
            return (
              <Option
                key={c}
                state={state}
                disabled={answered}
                mono={false}
                onClick={() => setPicked(c)}
              >
                <QuizChoiceLabel
                  label={c}
                  size="studio"
                  state={state}
                  showDetail={answered || showChoiceDetail}
                />
              </Option>
            );
          })}
        </div>
      </Section>
      {answered && (
        <div className="practice-feedback-card flex flex-col gap-2">
          {/* Compared whitespace-insensitively: `answer` is canonicalized to the
              pool's spacing, so `includes(answer)` missed every card whose text
              has spaces ("O(V + E)") and the explanation rendered blank. */}
          <Hint>
            {
              cards.find((c) =>
                c.complexity.replace(/\s+/g, '').includes(answer.replace(/\s+/g, '')),
              )?.complexity
            }
          </Hint>
          {wrong && (
            <p className="text-[length:var(--fs-xs)] text-bad">
              Start over — pick the right complexity.
            </p>
          )}
          <Btn
            variant="primary"
            size="sm"
            onClick={() => {
              setPicked(null);
              setRound((r) => r + 1);
            }}
            className="self-start"
          >
            {wrong ? 'Try again ›' : 'Shuffle ›'}
          </Btn>
        </div>
      )}
    </div>
  );
}
