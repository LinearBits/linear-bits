import './DataStructureCabinGallery.css';
import '@/surfaces/learning/learn/studio/notebook/pattern-memory/pattern-memory-scene.css';

import {
  BrainCircuitIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ImageIcon,
  ImageOffIcon,
  PlayIcon,
} from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Btn } from '@linearbits/sdk/ui';

import type { DataStructureMemoryHubCourseId } from '@/content/dataStructureMemoryHubSpecs';
import {
  DATA_STRUCTURES_CABIN_MEMORY_SCENE_IDS,
  dataStructuresCabinVideoAssetPath,
  palaceMemorySceneAssetPath,
  type DataStructureTopicSceneId,
} from '@/lib/memory/palaceMemorySceneAssets';
import { ContentMark } from '@/components/shared/ContentMark';
import { MemoryRoomDialogShell } from '@/surfaces/learning/learn/memory-room/MemoryRoomDialogShell';
import {
  MemoryRoomPreview,
  useMemoryRoomPreview,
} from '@/surfaces/learning/learn/memory-room/MemoryRoomPreview';
import { NotebookBrain } from '@/surfaces/learning/learn/studio/notebook/NotebookScene';

import {
  DATA_STRUCTURE_CABIN_SCENES,
  DATABASE_TOPIC_SCENE,
  TRIES_TOPIC_SCENE,
  dataStructureCabinSceneIdForCourse,
  type DataStructureCabinScene,
} from './dataStructureCabinScenes';

type DataStructureCabinGalleryButtonProps =
  | {
      courseId: DataStructureMemoryHubCourseId;
      sceneId?: never;
      variant?: 'gallery';
    }
  | {
      courseId?: never;
      sceneId: DataStructureTopicSceneId;
      variant: 'lesson';
    };

function sceneIndexFor(id: DataStructureTopicSceneId): number {
  const index = DATA_STRUCTURE_CABIN_SCENES.findIndex((scene) => scene.id === id);
  return index >= 0 ? index : 0;
}

function cabinSceneForId(id: DataStructureTopicSceneId): DataStructureCabinScene {
  if (id === 'database') return DATABASE_TOPIC_SCENE;
  if (id === 'tries') return TRIES_TOPIC_SCENE;
  return (
    DATA_STRUCTURE_CABIN_SCENES.find((scene) => scene.id === id) ?? DATA_STRUCTURE_CABIN_SCENES[0]
  );
}

export function DataStructureCabinGalleryButton(props: DataStructureCabinGalleryButtonProps) {
  const preview = useMemoryRoomPreview();
  const lessonVariant = props.variant === 'lesson';
  const defaultSceneId = lessonVariant
    ? props.sceneId
    : dataStructureCabinSceneIdForCourse(props.courseId);
  const [open, setOpen] = useState(false);
  const [sceneIndex, setSceneIndex] = useState(() =>
    lessonVariant ? 0 : sceneIndexFor(defaultSceneId),
  );
  const [failedImages, setFailedImages] = useState<Set<DataStructureTopicSceneId>>(() => new Set());
  const [showVideo, setShowVideo] = useState(false);
  const [hideRecall, setHideRecall] = useState(false);
  const [failedVideos, setFailedVideos] = useState<Set<DataStructureTopicSceneId>>(() => new Set());
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const dialogOpen = open;
  const { suppressNextFocus } = preview;
  const closeDialog = useCallback(() => {
    suppressNextFocus();
    setOpen(false);
    // The trigger previews `scene` while closed: it must go back to this
    // hub's own room, not the last one browsed, and a video left playing
    // must not be the first thing the next opening mounts.
    if (!lessonVariant) setSceneIndex(sceneIndexFor(defaultSceneId));
    setShowVideo(false);
    setHideRecall(false);
  }, [defaultSceneId, lessonVariant, suppressNextFocus]);

  useEffect(() => {
    if (!dialogOpen) return;
    if (!lessonVariant) setSceneIndex(sceneIndexFor(defaultSceneId));
    setShowVideo(false);
  }, [defaultSceneId, dialogOpen, lessonVariant]);

  const scene = lessonVariant
    ? cabinSceneForId(props.sceneId)
    : (DATA_STRUCTURE_CABIN_SCENES[sceneIndex] ?? DATA_STRUCTURE_CABIN_SCENES[0]);
  const imageSrc = palaceMemorySceneAssetPath(scene.id);
  // A clip that failed to load falls back to the still: a dead player with a
  // "View image" toggle reads as the room itself being broken.
  const videoPath = dataStructuresCabinVideoAssetPath(scene.id);
  const videoFailed = failedVideos.has(scene.id);
  const videoSrc = videoFailed ? null : videoPath;
  const imageFailed = failedImages.has(scene.id);
  useEffect(() => {
    if (!dialogOpen || !panelRef.current) return;
    panelRef.current.dataset.accent = scene.accent;
  }, [dialogOpen, scene.accent]);

  const move = (offset: number) => {
    setShowVideo(false);
    setSceneIndex(
      (current) =>
        (current + offset + DATA_STRUCTURE_CABIN_SCENES.length) %
        DATA_STRUCTURE_CABIN_SCENES.length,
    );
  };
  const selectRoom = (index: number) => {
    setSceneIndex(index);
    setShowVideo(false);
  };
  return (
    <>
      {lessonVariant ? (
        <button
          type="button"
          className={[
            'pattern-memory-scene-button',
            'nb-chip',
            'nb-chip--orange',
            'nb-chip--button',
            'memory-room-preview-anchor',
            dialogOpen ? 'nb-chip--on' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          aria-label={`Open memory scene for ${scene.title}`}
          aria-haspopup="dialog"
          aria-expanded={dialogOpen}
          title={`Open memory scene for ${scene.title}`}
          tabIndex={0}
          {...preview.triggerProps}
          onClick={() => {
            preview.dismiss();
            setOpen(true);
          }}
        >
          <NotebookBrain className="pattern-memory-scene-button__brain" />
          <MemoryRoomPreview
            visible={preview.visible && !dialogOpen}
            scene={{ ...scene, imageSrc }}
          />
        </button>
      ) : (
        <button
          type="button"
          className="data-memory-cabin-button memory-room-preview-anchor"
          aria-label="Open Data Structures Cabin scenes"
          aria-haspopup="dialog"
          aria-expanded={dialogOpen}
          tabIndex={0}
          {...preview.triggerProps}
          onClick={() => {
            preview.dismiss();
            setOpen(true);
          }}
        >
          <BrainCircuitIcon size={18} aria-hidden="true" />
          <span>Cabin scenes</span>
          <strong>12 rooms</strong>
          <MemoryRoomPreview
            visible={preview.visible && !dialogOpen}
            scene={{ ...scene, imageSrc }}
          />
        </button>
      )}

      <MemoryRoomDialogShell
        open={dialogOpen}
        onClose={closeDialog}
        panelRef={panelRef}
        variant={lessonVariant ? 'dialog' : 'gallery'}
        mode="modal"
        labelledBy={titleId}
        describedBy={descriptionId}
        closeLabel="Close Data Structures Cabin scenes"
        scrimTestId="data-structure-cabin-gallery-scrim"
        className={[
          'pattern-memory-scene__dialog',
          'data-memory-cabin-dialog',
          lessonVariant ? 'data-memory-cabin-dialog--lesson' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        header={
          <div className="pattern-memory-scene__heading">
            <p className="pattern-memory-scene__eyebrow">
              <span>
                {scene.id === 'database' || scene.id === 'tries'
                  ? 'Topic scene'
                  : `Cabin room ${String(scene.ordinal).padStart(2, '0')}`}
              </span>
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
      >
        <div className="pattern-memory-scene__scroll data-memory-cabin-dialog__scroll">
          <section
            className={[
              'data-memory-cabin-dialog__hero',
              lessonVariant ? 'data-memory-cabin-dialog__hero--lesson' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <figure className="pattern-memory-scene__figure">
              <div className="pattern-memory-scene__art">
                <div className="pattern-memory-scene__art-stage">
                  {showVideo && videoSrc ? (
                    <video
                      src={videoSrc}
                      poster={imageSrc ?? undefined}
                      controls
                      autoPlay
                      playsInline
                      aria-label={`${scene.title} cabin memory video`}
                      onError={() => {
                        setShowVideo(false);
                        setFailedVideos((current) => new Set(current).add(scene.id));
                      }}
                    />
                  ) : imageSrc && !imageFailed ? (
                    <img
                      src={imageSrc}
                      alt={`${scene.sceneName}: ${scene.anchor.toLowerCase()} in the ${scene.room.toLowerCase()}.`}
                      data-data-structure-cabin-scene={scene.id}
                      decoding="async"
                      draggable={false}
                      onError={() => {
                        setFailedImages((current) => new Set(current).add(scene.id));
                      }}
                    />
                  ) : (
                    <div className="data-memory-cabin-dialog__image-fallback">
                      <div role="img" aria-label={`${scene.title} cabin artwork unavailable`}>
                        <ImageOffIcon aria-hidden="true" />
                        <strong>{scene.anchor}</strong>
                        <span>The recall cue is still available below.</span>
                      </div>
                      <button
                        tabIndex={0}
                        type="button"
                        onClick={() => {
                          setFailedImages((current) => {
                            const next = new Set(current);
                            next.delete(scene.id);
                            return next;
                          });
                        }}
                      >
                        Try the painting again
                      </button>
                    </div>
                  )}
                  {(showVideo && videoSrc) || (imageSrc && !imageFailed) ? <ContentMark /> : null}
                  <span className="pattern-memory-scene__art-badge" aria-hidden="true">
                    Data Structures Cabin
                  </span>
                  {videoPath ? (
                    <button
                      tabIndex={0}
                      type="button"
                      className="data-memory-cabin-dialog__video-button"
                      onClick={() => {
                        if (videoFailed) {
                          setFailedVideos((current) => {
                            const next = new Set(current);
                            next.delete(scene.id);
                            return next;
                          });
                          setShowVideo(true);
                          return;
                        }
                        setShowVideo((value) => !value);
                      }}
                    >
                      {videoFailed ? (
                        'Try the video again'
                      ) : showVideo ? (
                        <>
                          <ImageIcon aria-hidden /> View image
                        </>
                      ) : (
                        <>
                          <PlayIcon aria-hidden /> View video
                        </>
                      )}
                    </button>
                  ) : null}
                </div>
              </div>
              <figcaption id={descriptionId} className="pattern-memory-scene__recall">
                <span>Recall line</span>
                <Btn size="sm" onClick={() => setHideRecall(!hideRecall)}>
                  {hideRecall ? 'Reveal recall line' : 'Hide recall line'}
                </Btn>
                {!hideRecall && <strong>{scene.recall}</strong>}
              </figcaption>
            </figure>

            {!lessonVariant ? (
              <aside className="data-memory-cabin-dialog__directory">
                <p>Cabin directory</p>
                {scene.id !== defaultSceneId && (
                  <Btn size="sm" onClick={() => selectRoom(sceneIndexFor(defaultSceneId))}>
                    Return to {cabinSceneForId(defaultSceneId).title}
                  </Btn>
                )}
                <div
                  className="data-memory-cabin-dialog__tabs"
                  role="group"
                  aria-label="Data Structures Cabin rooms"
                  onKeyDown={(event) => {
                    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
                    const buttons = event.currentTarget.querySelectorAll('button');
                    const index = Array.from(buttons).findIndex(
                      (button) => button === event.target,
                    );
                    if (index < 0) return;
                    let next: number;
                    if (event.key === 'Home') next = 0;
                    else if (event.key === 'End') next = buttons.length - 1;
                    else if (event.key === 'ArrowDown') next = (index + 1) % buttons.length;
                    else if (event.key === 'ArrowUp')
                      next = (index + buttons.length - 1) % buttons.length;
                    else return;
                    event.preventDefault();
                    buttons[next]?.focus();
                  }}
                >
                  {DATA_STRUCTURE_CABIN_SCENES.map((entry, index) => (
                    <button
                      tabIndex={0}
                      key={entry.id}
                      type="button"
                      aria-pressed={index === sceneIndex}
                      aria-keyshortcuts="Home End ArrowUp ArrowDown"
                      onClick={() => selectRoom(index)}
                    >
                      <span>{String(entry.ordinal).padStart(2, '0')}</span>
                      <strong>{entry.title}</strong>
                      <small>{entry.room}</small>
                    </button>
                  ))}
                </div>
              </aside>
            ) : null}
          </section>

          {!lessonVariant ? (
            <footer className="data-memory-cabin-dialog__footer">
              <button
                tabIndex={0}
                type="button"
                onClick={() => move(-1)}
                aria-label="Previous cabin room"
              >
                <ChevronLeftIcon aria-hidden="true" />
                Previous
              </button>
              <span aria-live="polite">
                {scene.ordinal} / {DATA_STRUCTURES_CABIN_MEMORY_SCENE_IDS.length}
              </span>
              <button
                tabIndex={0}
                type="button"
                onClick={() => move(1)}
                aria-label="Next cabin room"
              >
                Next
                <ChevronRightIcon aria-hidden="true" />
              </button>
            </footer>
          ) : null}
        </div>
      </MemoryRoomDialogShell>
    </>
  );
}
