import { useLayoutEffect, useRef } from 'react';
import { KeyRoundIcon } from 'lucide-react';
import type { Room } from '@linearbits/rooms-3d/rooms';
import { sceneCues } from './RoomGuide';
import { roomNumber } from './studioRoute';

export type QuestPhase = 'recall' | 'compare' | 'study';

/** A Quest door: recall the pattern from its clues, compare, then open the door or study. */
export function QuestCard({
  room,
  completedCount,
  roomCount,
  phase,
  answer,
  onAnswerChange,
  onPhaseChange,
  onOpenDoor,
}: {
  readonly room: Room;
  readonly completedCount: number;
  readonly roomCount: number;
  readonly phase: QuestPhase;
  readonly answer: string;
  readonly onAnswerChange: (answer: string) => void;
  readonly onPhaseChange: (phase: QuestPhase) => void;
  readonly onOpenDoor: () => void;
}) {
  const answerRef = useRef<HTMLInputElement>(null);
  const actionRef = useRef<HTMLButtonElement>(null);
  const movedHere = useRef(false);
  const moveTo = (next: QuestPhase) => {
    movedHere.current = true;
    onPhaseChange(next);
  };
  useLayoutEffect(() => {
    if (!movedHere.current) return;
    movedHere.current = false;
    if (phase === 'recall') answerRef.current?.focus();
    else actionRef.current?.focus();
  }, [phase]);

  return (
    <section className="rooms-studio__quest-card" aria-label="Quest recall challenge">
      <div className="rooms-studio__quest-intro">
        <span className="rooms-studio__quest-key">
          <KeyRoundIcon size={22} aria-hidden="true" />
        </span>
        <div>
          <span className="rooms-studio__eyebrow">Door {roomNumber(room.order)}</span>
          <h3>Which pattern lives here?</h3>
          <p>
            <strong className="rooms-studio__num">
              {completedCount} of {roomCount} doors opened.
            </strong>{' '}
            Inspect the memory object, then name the algorithm these clues describe.
          </p>
        </div>
      </div>
      <div className="rooms-studio__quest-clues">
        {sceneCues(room.scene).map(({ id, icon: Icon, label, text }) => (
          <p key={id}>
            <strong>
              <Icon size={14} aria-hidden="true" /> {label}
            </strong>
            <span>{text}</span>
          </p>
        ))}
      </div>
      {phase === 'recall' ? (
        <form
          className="rooms-studio__quest-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (answer.trim()) moveTo('compare');
          }}
        >
          <label htmlFor="rooms-studio-quest-answer">Pattern name</label>
          <div>
            <input
              ref={answerRef}
              id="rooms-studio-quest-answer"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              value={answer}
              onChange={(event) => onAnswerChange(event.target.value)}
              placeholder="Name the pattern from memory"
            />
            <button tabIndex={0} type="submit" disabled={!answer.trim()}>
              Compare answer
            </button>
          </div>
        </form>
      ) : phase === 'compare' ? (
        <div className="rooms-studio__quest-result" role="status">
          <p>
            <strong>You wrote:</strong> {answer.trim()}
          </p>
          <p>
            <strong>The pattern:</strong> {room.title}
          </p>
          <p>Did you name the same pattern? Judge your recall before taking the key.</p>
          <div>
            <button tabIndex={0} ref={actionRef} type="button" onClick={onOpenDoor}>
              I recalled it — open the door
            </button>
            <button tabIndex={0} type="button" onClick={() => moveTo('study')}>
              Study, then try again
            </button>
          </div>
        </div>
      ) : (
        <div className="rooms-studio__quest-result" role="status">
          <p>Study the room guide below, then recall the pattern without looking.</p>
          <button
            tabIndex={0}
            ref={actionRef}
            type="button"
            onClick={() => {
              onAnswerChange('');
              moveTo('recall');
            }}
          >
            Try recall again
          </button>
        </div>
      )}
    </section>
  );
}
