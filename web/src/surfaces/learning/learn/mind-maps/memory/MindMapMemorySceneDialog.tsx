import '../atlasTones.css';
import './mind-map-memory-scene.css';

import { useEffect, useId, useState } from 'react';
import { ContentMark } from '@/components/shared/ContentMark';
import { MemoryRoomDialogShell } from '@/surfaces/learning/learn/memory-room/MemoryRoomDialogShell';
import {
  MemoryRoomExpandedKey,
  preloadMemoryRoomExpandedKey,
} from '@/surfaces/learning/learn/memory-room/MemoryRoomExpandedKey';

import {
  getMindMapMemoryScene,
  mindMapMemoryAssetPath,
  mindMapMemoryLogicalPath,
  type MindMapMemoryScene,
} from './mindMapMemoryScenes';

type MindMapMemorySceneDialogProps = {
  open: boolean;
  onClose: () => void;
  scene: MindMapMemoryScene;
};

function MindMapMemorySceneDialog({ open, onClose, scene }: MindMapMemorySceneDialogProps) {
  const titleId = useId();
  const recallId = useId();
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    if (open) preloadMemoryRoomExpandedKey();
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  const imageSrc = mindMapMemoryAssetPath(scene.tabId, scene.branchId);

  return (
    <MemoryRoomDialogShell
      open={open}
      onClose={onClose}
      variant="dialog"
      mode="modal"
      className="mind-map-memory-scene__dialog"
      scrimClassName="mind-map-memory-scene__scrim"
      scrimTestId="mind-map-memory-scene-dialog"
      panelProps={{ 'data-atlas-tone': scene.accent }}
      labelledBy={titleId}
      describedBy={recallId}
      closeLabel="Close memory scene"
      header={
        <div className="mind-map-memory-scene__heading">
          <p className="mind-map-memory-scene__eyebrow">
            <span>Memory scene</span>
            <span aria-hidden="true">/</span>
            <span>{scene.branchId}</span>
          </p>
          <h2 id={titleId}>{scene.sceneName}</h2>
          <div className="mind-map-memory-scene__location" aria-label="Scene location">
            <span>
              <small>Room</small>
              {scene.room}
            </span>
            <span>
              <small>Cast</small>
              {scene.cast}
            </span>
          </div>
        </div>
      }
      expandedContent={
        <MemoryRoomExpandedKey
          spec={{
            key: `${scene.tabId}:${scene.branchId}`,
            assetPath: mindMapMemoryLogicalPath(scene.tabId, scene.branchId),
            title: scene.sceneName,
            roomName: scene.room,
            kindLabel: 'Mind-map branch',
            encoding: scene.recall,
            anchorLabel: scene.cast,
            route: `Memory House / ${scene.tabId} map / ${scene.room}`,
            tags: [scene.branchId],
          }}
        />
      }
    >
      <div
        className="mind-map-memory-scene__scroll"
        role="region"
        aria-label={`${scene.sceneName} scene details`}
        tabIndex={0}
      >
        <figure className="mind-map-memory-scene__figure">
          <div className="mind-map-memory-scene__art">
            {imageFailed ? (
              <p
                className="mind-map-memory-scene__art-fallback"
                role="img"
                aria-label={`${scene.sceneName}: ${scene.cast} in the ${scene.room}.`}
              >
                {scene.sceneName}
              </p>
            ) : (
              <>
                <img
                  src={imageSrc}
                  alt={`${scene.sceneName}: ${scene.cast} in the ${scene.room}.`}
                  data-mind-map-memory-realistic={`${scene.tabId}__${scene.branchId}`}
                  decoding="async"
                  draggable={false}
                  onError={() => setImageFailed(true)}
                />
                <ContentMark />
              </>
            )}
          </div>
          <figcaption id={recallId} className="mind-map-memory-scene__recall">
            <span>Recall line</span>
            <strong>{scene.recall}</strong>
          </figcaption>
        </figure>

        <p className="mind-map-memory-scene__metaphor">{scene.metaphor}</p>

        <div className="mind-map-memory-scene__cues">
          <section className="mind-map-memory-scene__cue">
            <span>Spot</span>
            <p>{scene.spotCue}</p>
          </section>
          <section className="mind-map-memory-scene__cue">
            <span>Move</span>
            <p>{scene.moveCue}</p>
          </section>
        </div>
      </div>
    </MemoryRoomDialogShell>
  );
}

/** Lazy entry for MindMapMemorySceneButton: one opening of one branch's scene. */
export function MindMapMemorySceneDialogHost({
  tabId,
  branchId,
  onClose,
}: {
  tabId: string;
  branchId: string;
  onClose: () => void;
}) {
  const scene = getMindMapMemoryScene(tabId, branchId);
  if (!scene) return null;
  return <MindMapMemorySceneDialog open onClose={onClose} scene={scene} />;
}
