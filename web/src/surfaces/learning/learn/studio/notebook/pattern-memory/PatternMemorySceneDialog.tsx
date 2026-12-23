import './pattern-memory-scene.css';

import { lazy, Suspense, useId, useState } from 'react';

import { palaceMemorySceneAssetPath } from '@/lib/memory/palaceMemorySceneAssets';
import { closeOverlay, openOverlay, useOverlayClaim } from '@/lib/navigation/overlayRoute';
import { ContentMark } from '@/components/shared/ContentMark';
import { MemoryRoomDialogShell } from '@/surfaces/learning/learn/memory-room/MemoryRoomDialogShell';
import {
  MemoryRoomPreview,
  useMemoryRoomPreview,
} from '@/surfaces/learning/learn/memory-room/MemoryRoomPreview';

import { NotebookBrain } from '../NotebookScene';
import { getPatternMemoryScene, type PatternMemoryScene } from './patternMemoryScenes';

const LazyPatternMemorySceneArtwork = lazy(() =>
  import('./PatternMemorySceneArtwork').then((module) => ({
    default: module.PatternMemorySceneArtwork,
  })),
);

type PatternMemorySceneButtonProps = {
  lessonId: string;
  className?: string;
};

type PatternMemorySceneDialogProps = {
  open: boolean;
  onClose: () => void;
  scene: PatternMemoryScene;
};

function PatternMemorySceneDialog({ open, onClose, scene }: PatternMemorySceneDialogProps) {
  const titleId = useId();
  const recallId = useId();
  const realisticImageSrc = palaceMemorySceneAssetPath(scene.id);
  const [artworkSlide, setArtworkSlide] = useState<0 | 1>(() => (realisticImageSrc ? 0 : 1));
  const [realisticImageFailed, setRealisticImageFailed] = useState(false);

  const ordinal = String(scene.ordinal).padStart(2, '0');

  return (
    <MemoryRoomDialogShell
      open={open}
      onClose={onClose}
      variant="dialog"
      mode="modal"
      className={`pattern-memory-scene__dialog pattern-memory-scene__dialog--${scene.accent}`}
      scrimTestId="pattern-memory-scene-dialog"
      labelledBy={titleId}
      describedBy={recallId}
      closeLabel="Close memory scene"
      header={
        <div className="pattern-memory-scene__heading">
          <p className="pattern-memory-scene__eyebrow">
            <span>Scene {ordinal}</span>
            <span aria-hidden="true">/</span>
            <span>{scene.title}</span>
          </p>
          <h2 id={titleId}>{scene.sceneName}</h2>
          <div className="pattern-memory-scene__location" aria-label="Scene location">
            <span>
              <small>Room</small>
              {scene.room}
            </span>
            <span>
              <small>Anchor</small>
              {scene.anchor}
            </span>
          </div>
        </div>
      }
      expandedContent={
        <div className="pattern-memory-scene__details">
          <section className="pattern-memory-scene__moves" aria-labelledby={`${titleId}-moves`}>
            <div className="pattern-memory-scene__section-heading">
              <span aria-hidden="true">01 → 02 → 03</span>
              <h3 id={`${titleId}-moves`}>Three moves</h3>
            </div>
            <ol>
              {scene.moves.map((move, index) => (
                <li className="pattern-memory-scene__move" key={move}>
                  <span>{String(index + 1).padStart(2, '0')}</span>
                  <p>{move}</p>
                </li>
              ))}
            </ol>
          </section>

          <footer className="pattern-memory-scene__footer">
            <section className="pattern-memory-scene__pitfall">
              <p className="pattern-memory-scene__card-label">Watch for</p>
              <p>{scene.pitfall}</p>
            </section>
            <section className="pattern-memory-scene__complexity" aria-label="Complexity">
              <span>Complexity</span>
              <strong>{scene.complexity}</strong>
            </section>
          </footer>
        </div>
      }
    >
      <div className="pattern-memory-scene__scroll">
        <section className="pattern-memory-scene__hero" aria-label="Memory artwork and cue">
          <figure className="pattern-memory-scene__figure">
            <div
              className="pattern-memory-scene__art"
              role="region"
              aria-label={`${scene.title} memory image deck`}
              aria-roledescription="carousel"
              onKeyDown={(event) => {
                if (event.key === 'ArrowLeft' && realisticImageSrc && !realisticImageFailed) {
                  setArtworkSlide(0);
                }
                if (event.key === 'ArrowRight') setArtworkSlide(1);
              }}
            >
              <div className="pattern-memory-scene__art-stage" data-artwork-slide={artworkSlide}>
                {artworkSlide === 0 && realisticImageSrc && !realisticImageFailed ? (
                  <>
                    <img
                      src={realisticImageSrc}
                      alt={`${scene.sceneName}: realistic ${scene.anchor.toLowerCase()} in the ${scene.room.toLowerCase()}.`}
                      data-pattern-scene-realistic={scene.id}
                      decoding="async"
                      draggable={false}
                      onError={() => {
                        setRealisticImageFailed(true);
                        setArtworkSlide(1);
                      }}
                    />
                    <ContentMark />
                  </>
                ) : (
                  <Suspense
                    fallback={
                      <span className="pattern-memory-scene__art-loading" aria-hidden="true" />
                    }
                  >
                    <LazyPatternMemorySceneArtwork scene={scene} />
                  </Suspense>
                )}
                <span className="pattern-memory-scene__art-badge" aria-hidden="true">
                  {artworkSlide === 0 ? 'Photoreal memory' : 'Original illustration'}
                </span>
              </div>
              <div
                className="pattern-memory-scene__deck-controls"
                aria-label="Choose scene artwork"
              >
                <button
                  tabIndex={!realisticImageSrc || realisticImageFailed ? -1 : 0}
                  type="button"
                  aria-label="Show realistic memory image"
                  aria-pressed={artworkSlide === 0}
                  disabled={!realisticImageSrc || realisticImageFailed}
                  onClick={() => setArtworkSlide(0)}
                >
                  <span>01</span>
                  <strong>Realistic</strong>
                </button>
                <button
                  tabIndex={0}
                  type="button"
                  aria-label="Show original SVG scene"
                  aria-pressed={artworkSlide === 1}
                  onClick={() => setArtworkSlide(1)}
                >
                  <span>02</span>
                  <strong>Original SVG</strong>
                </button>
              </div>
            </div>
            <figcaption id={recallId} className="pattern-memory-scene__recall">
              <span>Recall line</span>
              <strong>{scene.recall}</strong>
            </figcaption>
          </figure>

          <div className="pattern-memory-scene__meaning">
            <section className="pattern-memory-scene__card pattern-memory-scene__card--recognition">
              <p className="pattern-memory-scene__card-label">Recognize it</p>
              <p>{scene.recognition}</p>
            </section>
            <section className="pattern-memory-scene__card pattern-memory-scene__card--invariant">
              <p className="pattern-memory-scene__card-label">Keep true</p>
              <p>{scene.invariant}</p>
            </section>
            <section className="pattern-memory-scene__mechanism">
              <p className="pattern-memory-scene__card-label">Why the scene works</p>
              <p>{scene.mechanism}</p>
            </section>
          </div>
        </section>
      </div>
    </MemoryRoomDialogShell>
  );
}

export function PatternMemorySceneButton({ lessonId, className }: PatternMemorySceneButtonProps) {
  const scene = getPatternMemoryScene(lessonId);
  // `?scene=pattern:{lessonId}`: a refresh reopens the scene; Back closes it.
  const sceneId = `pattern:${lessonId}`;
  const open = useOverlayClaim('scene', scene ? sceneId : null);
  const preview = useMemoryRoomPreview();

  if (!scene) return null;

  const label = `Open memory scene for ${scene.title}`;
  const imageSrc = palaceMemorySceneAssetPath(scene.id);
  const closeDialog = () => {
    preview.suppressNextFocus();
    closeOverlay('scene');
  };

  return (
    <>
      <button
        type="button"
        className={[
          'pattern-memory-scene-button',
          'nb-chip',
          'nb-chip--orange',
          'nb-chip--button',
          'memory-room-preview-anchor',
          open ? 'nb-chip--on' : '',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={label}
        tabIndex={0}
        {...preview.triggerProps}
        onClick={() => {
          preview.dismiss();
          openOverlay('scene', sceneId);
        }}
      >
        <NotebookBrain className="pattern-memory-scene-button__brain" />
        <MemoryRoomPreview visible={preview.visible && !open} scene={{ ...scene, imageSrc }} />
      </button>
      <PatternMemorySceneDialog
        key={`${scene.id}-${open ? 'open' : 'closed'}`}
        open={open}
        onClose={closeDialog}
        scene={scene}
      />
    </>
  );
}
