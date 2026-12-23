import type { MobileDeck as MobileDeckModel } from './deckModel';
import { ImageQuizCardView } from './ImageQuizCardView';
import { MemorizeCardView } from './MemorizeCardView';
import { ReadCardView } from './ReadCardView';
import { ReassembleCardView } from './ReassembleCardView';

type DeckBlock = MobileDeckModel['blocks'][number];
type DeckCard = DeckBlock['cards'][number];

interface MobileDeckCardViewProps {
  block: DeckBlock;
  card: DeckCard;
  problemIndex: number;
  problemCount: number;
  inAssembly: boolean;
  assemblyIndex: number;
  assemblyCount: number;
  furthestQIndex: number;
  quizRunSeed: number;
  quizAttempt: number;
  canPrev: boolean;
  canNext: boolean;
  onAdvance: () => void;
  onBack: () => void;
  onOpenStudio: () => void;
  onAnswered: (correct: boolean) => void;
  onRestartQuiz: () => void;
  onNavLockChange: (locked: boolean) => void;
  onGoToCard: (cardIndex: number) => void;
}

export function MobileDeckCardView({
  block,
  card,
  problemIndex,
  problemCount,
  inAssembly,
  assemblyIndex,
  assemblyCount,
  furthestQIndex,
  quizRunSeed,
  quizAttempt,
  canPrev,
  canNext,
  onAdvance,
  onBack,
  onOpenStudio,
  onAnswered,
  onRestartQuiz,
  onNavLockChange,
  onGoToCard,
}: MobileDeckCardViewProps) {
  if (card.kind === 'read') {
    return (
      <ReadCardView
        block={block}
        problemIndex={problemIndex}
        problemCount={problemCount}
        onContinue={onAdvance}
        onOpenStudio={onOpenStudio}
      />
    );
  }
  if (card.kind === 'memorize') {
    return (
      <MemorizeCardView
        card={card}
        block={block}
        problemIndex={problemIndex}
        problemCount={problemCount}
        onContinue={onAdvance}
        onOpenStudio={onOpenStudio}
      />
    );
  }
  if (card.kind === 'image-quiz') {
    return (
      <ImageQuizCardView
        card={card}
        block={block}
        furthestQIndex={furthestQIndex}
        quizRunSeed={quizRunSeed}
        quizAttempt={quizAttempt}
        onAnswered={onAnswered}
        onAdvance={onAdvance}
        onRestartQuiz={onRestartQuiz}
        onNavLockChange={onNavLockChange}
        onPrev={onBack}
        onNext={onAdvance}
        canPrev={canPrev}
        canNext={canNext}
        onGoToQuestion={(qIndex) => {
          const i = block.cards.findIndex((c) => c.kind === 'image-quiz' && c.qIndex === qIndex);
          if (i >= 0) onGoToCard(i);
        }}
      />
    );
  }
  if (card.kind === 'reassemble') {
    return (
      <ReassembleCardView
        card={card}
        block={block}
        {...(inAssembly ? { assemblyIndex, assemblyCount } : {})}
        onComplete={onAdvance}
        onSkip={onAdvance}
        onOpenStudio={onOpenStudio}
      />
    );
  }
  return null;
}
