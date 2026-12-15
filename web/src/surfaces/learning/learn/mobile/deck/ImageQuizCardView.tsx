import { useMemo } from 'react';
import { ContentMark } from '@/components/shared/ContentMark';
import { quizQuestionSeed, shuffleSeeded } from '@/lib/quiz';
import type { ImageQuizCard as ImageQuizCardData, ProblemBlock } from './deckModel';
import { MobileQuizFrame } from './MobileQuizFrame';

/** Cabin gallery still + data-structure recognition MCQ. */
export function ImageQuizCardView({
  card,
  block,
  furthestQIndex,
  quizRunSeed,
  quizAttempt,
  onAnswered,
  onAdvance,
  onRestartQuiz,
  onNavLockChange,
  onPrev,
  onNext,
  canPrev,
  canNext,
  onGoToQuestion,
}: {
  card: ImageQuizCardData;
  block: ProblemBlock;
  furthestQIndex?: number;
  quizRunSeed: number;
  quizAttempt: number;
  onAnswered: (correct: boolean) => void;
  onAdvance: () => void;
  onRestartQuiz: () => void;
  onNavLockChange?: (locked: boolean) => void;
  onPrev: () => void;
  onNext: () => void;
  canPrev: boolean;
  canNext: boolean;
  onGoToQuestion: (qIndex: number) => void;
}) {
  const choices = useMemo(
    () => shuffleSeeded(card.choices, quizQuestionSeed(quizRunSeed, card.qIndex, quizAttempt)),
    [card.choices, card.qIndex, quizRunSeed, quizAttempt],
  );

  return (
    <MobileQuizFrame
      cardKey={card.key}
      quizRunSeed={quizRunSeed}
      quizAttempt={quizAttempt}
      item={block.item}
      prompt={card.prompt}
      explain={card.explain}
      choices={choices}
      answer={choices.findIndex((c) => c.correct)}
      media={
        <div className="mt-4 overflow-hidden rounded-2xl border border-edge bg-panel/70 shadow-theme-sm lb-mark-host">
          <img
            src={card.imageUrl}
            alt={`Memory scene ${card.qIndex} of ${card.qCount}`}
            className="aspect-[3/2] w-full object-cover"
            loading="eager"
            decoding="async"
          />
          <ContentMark />
        </div>
      }
      qIndex={card.qIndex}
      qCount={card.qCount}
      furthestQIndex={furthestQIndex}
      onAnswered={onAnswered}
      onAdvance={onAdvance}
      onRestartQuiz={onRestartQuiz}
      onNavLockChange={onNavLockChange}
      onPrev={onPrev}
      onNext={onNext}
      canPrev={canPrev}
      canNext={canNext}
      onGoToQuestion={onGoToQuestion}
    />
  );
}
