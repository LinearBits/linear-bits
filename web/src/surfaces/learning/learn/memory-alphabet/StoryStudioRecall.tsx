import { CheckIcon } from 'lucide-react';
import type { StoryStudioWords } from './storyStudioEditor';

interface StoryStudioRecallProps {
  words: StoryStudioWords;
  formId: string;
  disabled: boolean;
  answer: string;
  verdict: boolean | null;
  onAnswerChange: (answer: string) => void;
  onCheck: () => void;
}

export function StoryStudioRecall({
  words,
  formId,
  disabled,
  answer,
  verdict,
  onAnswerChange,
  onCheck,
}: StoryStudioRecallProps) {
  return (
    <form
      className="mas-stories__recall"
      onSubmit={(event) => {
        event.preventDefault();
        if (!disabled) onCheck();
      }}
    >
      <label htmlFor={`${formId}-answer`}>{words.answer}</label>
      <input
        id={`${formId}-answer`}
        inputMode="numeric"
        dir="ltr"
        autoComplete="off"
        disabled={disabled}
        value={answer}
        onChange={(event) => onAnswerChange(event.target.value)}
      />
      <button tabIndex={0} type="submit" disabled={disabled || !answer.trim()}>
        <CheckIcon size={16} aria-hidden />
        {words.check}
      </button>
      {verdict !== null && (
        <p role="status" data-correct={verdict}>
          {verdict ? words.correct : words.incorrect}
        </p>
      )}
    </form>
  );
}
