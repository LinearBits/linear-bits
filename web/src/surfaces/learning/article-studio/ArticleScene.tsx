import { memo, useMemo, useRef, useState } from 'react';
import type { ArticleBlock } from './types';
import { safeArticleAssetSrc } from './shared';

type Scene = Extract<ArticleBlock, { kind: 'scene' }>;

const CAST: Record<Scene['cast'], string> = {
  tya: 'Tya',
  leo: 'Leo',
  ness: 'Ness',
  link: 'Link',
  bruno: 'Bruno',
};

export const ArticleScene = memo(function ArticleScene({
  scene,
  recallMode,
}: {
  scene: Scene;
  recallMode: boolean;
}) {
  const [clue, setClue] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [decoded, setDecoded] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const showRoom = !recallMode || revealed;
  const actionDescription = useMemo(
    () => scene.interaction ?? `${CAST[scene.cast]} ${scene.action}`,
    [scene.interaction, scene.cast, scene.action],
  );

  return (
    <section
      className="article-scene"
      aria-label={
        showRoom ? `Memory room ${scene.stop}: ${scene.room}` : `Memory room stop ${scene.stop}`
      }
      data-locus={scene.locus}
      id={recallMode ? scene.sectionId : undefined}
    >
      <div className="article-scene__header">
        <span className="article-scene__number">{String(scene.stop).padStart(2, '0')}</span>
        <div>
          <span className="article-scene__eyebrow">{showRoom ? scene.beat : 'Memory room'}</span>
          <strong>{showRoom ? scene.room : `Stop ${String(scene.stop).padStart(2, '0')}`}</strong>
        </div>
        {showRoom ? <span className="article-scene__wing">{scene.setting}</span> : null}
      </div>

      {!showRoom ? (
        <div className="article-scene__recall">
          <p>
            Which room is this? What changes, what does it mean, and how does it advance the
            article?
          </p>
          {clue > 0 ? <span>Setting: {scene.setting}</span> : null}
          {clue > 1 ? (
            <span>
              Cast: {CAST[scene.cast]}
              {scene.supportCast ? ` and ${CAST[scene.supportCast]}` : ''}
            </span>
          ) : null}
          <div className="article-scene__recall-actions">
            {clue < 2 ? (
              <button tabIndex={0} type="button" onClick={() => setClue(clue + 1)}>
                Need a clue
              </button>
            ) : null}
            <button tabIndex={0} type="button" onClick={() => setRevealed(true)}>
              Reveal room
            </button>
          </div>
        </div>
      ) : (
        <>
          <button
            tabIndex={0}
            type="button"
            className="article-scene__art-button"
            onClick={() => dialogRef.current?.showModal()}
            aria-label={`Inspect ${scene.room} illustration`}
          >
            <img
              className="article-scene__art"
              src={safeArticleAssetSrc(scene.art) || undefined}
              alt={actionDescription}
              width="1280"
              height="720"
              loading="lazy"
              decoding="async"
            />
            <span>Inspect the room</span>
          </button>
          <div className="article-scene__inference">
            <p>{scene.probe}</p>
            {!decoded ? (
              <button tabIndex={0} type="button" onClick={() => setDecoded(true)}>
                Check the meaning
              </button>
            ) : (
              <div className="article-scene__decode" role="status">
                <p>
                  <span>What happens</span>
                  {actionDescription}
                </p>
                <p>
                  <span>What it means</span>
                  {scene.meaning}
                </p>
                <p className="article-scene__connection">
                  <span>How it connects</span>
                  {scene.connection}
                </p>
              </div>
            )}
          </div>
          <dialog
            ref={dialogRef}
            className="article-scene__dialog"
            aria-label={`Inspect ${scene.room}`}
            onClick={(event) => {
              if (event.target === dialogRef.current) dialogRef.current.close();
            }}
          >
            <button tabIndex={0} type="button" onClick={() => dialogRef.current?.close()}>
              Close
            </button>
            <img
              src={safeArticleAssetSrc(scene.art) || undefined}
              alt={actionDescription}
              loading="lazy"
              decoding="async"
            />
          </dialog>
        </>
      )}
    </section>
  );
});
