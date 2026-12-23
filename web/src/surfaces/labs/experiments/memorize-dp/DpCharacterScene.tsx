import { memo, useEffect, useState } from 'react';
import { dpCharacterStoryFor } from './dpCharacterStories';
import { DpSceneArtwork } from './dpSceneIllustrations';

type DpCharacterSceneProps = {
  problemId: string | null;
  title: string;
};

function DpCharacterSceneBody({ problemId, title }: DpCharacterSceneProps) {
  const [twist, setTwist] = useState(false);
  const story = problemId ? dpCharacterStoryFor(problemId) : null;

  useEffect(() => setTwist(false), [problemId]);

  const narration = story
    ? twist
      ? story.twist
      : story.setup
    : twist
      ? 'Two caped animals meet at a shared memory clue.'
      : 'Two caped animals prepare a personal memory clue.';

  return (
    <button
      tabIndex={0}
      className="dp-character-scene-card"
      type="button"
      data-beat={twist ? 'twist' : 'setup'}
      data-story-id={problemId ?? 'personal'}
      aria-pressed={twist}
      aria-label={`${title}: ${narration} Activate to ${twist ? 'return to the setup' : 'reveal the consequence'}.`}
      onClick={() => setTwist((current) => !current)}
    >
      <svg
        className="dp-character-scene"
        data-dp-character-scene={problemId ?? 'personal'}
        viewBox="120 0 760 286"
        aria-hidden="true"
        focusable="false"
      >
        <DpSceneArtwork id={problemId} twist={twist} />
      </svg>
      <span className="dp-character-scene-card__caption">Super animal</span>
      <span className="dp-character-scene-card__announcement" aria-live="polite">
        {narration}
      </span>
    </button>
  );
}

/** Memoized: the DP page's note composer re-renders it on every keystroke. */
export const DpCharacterScene = memo(DpCharacterSceneBody);
