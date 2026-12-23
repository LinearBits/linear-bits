import '../atlasTones.css';
import './mind-map-memory-scene.css';

import { lazy, Suspense } from 'react';
import { closeOverlay, openOverlay, useOverlayClaim } from '@/lib/navigation/overlayRoute';
import { MIND_MAP_ATLAS_TABS } from '../mindMapAtlasData';

// The scene copy and the memory-room dialog shell only matter after a click.
let sceneDialogChunk: Promise<typeof import('./MindMapMemorySceneDialog')> | undefined;
function loadSceneDialog() {
  if (!sceneDialogChunk) {
    sceneDialogChunk = import('./MindMapMemorySceneDialog');
    sceneDialogChunk.catch(() => {
      sceneDialogChunk = undefined;
    });
  }
  return sceneDialogChunk;
}
const MindMapMemorySceneDialogHost = lazy(() =>
  loadSceneDialog().then((module) => ({ default: module.MindMapMemorySceneDialogHost })),
);

/**
 * Every atlas branch has exactly one authored scene (mindMapMemoryScenes.test),
 * so atlas membership answers "is there a scene" without the scene corpus.
 */
function hasMindMapMemoryScene(tabId: string, branchId: string): boolean {
  return (
    MIND_MAP_ATLAS_TABS.find((tab) => tab.id === tabId)?.branches.some(
      (branch) => branch.id === branchId,
    ) ?? false
  );
}

export function MindMapMemorySceneButton({
  tabId,
  branchId,
  branchTitle,
  showTrigger = true,
}: {
  tabId: string;
  branchId: string;
  branchTitle: string;
  showTrigger?: boolean;
}) {
  const hasScene = hasMindMapMemoryScene(tabId, branchId);
  // `?scene=mind:{tabId}:{branchId}`: a refresh reopens the scene; Back closes it.
  const sceneId = `mind:${tabId}:${branchId}`;
  const open = useOverlayClaim('scene', hasScene ? sceneId : null);

  if (!hasScene) return null;

  const label = `Open memory scene for ${branchTitle}`;
  const warm = () => void loadSceneDialog();

  return (
    <>
      {showTrigger ? (
        <button
          tabIndex={0}
          type="button"
          className="mind-map-memory-scene-button"
          aria-label={label}
          aria-haspopup="dialog"
          aria-expanded={open}
          title={label}
          onClick={(event) => {
            event.stopPropagation();
            openOverlay('scene', sceneId);
          }}
          onPointerEnter={warm}
          onFocus={warm}
          onPointerDown={(event) => event.stopPropagation()}
        >
          <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
            <path d="M4.5 8.2h3.1l1.4-2.2h6l1.4 2.2h3.1v10.1H4.5z" />
            <circle cx="12" cy="12.6" r="3.1" />
          </svg>
        </button>
      ) : null}
      {/* Mounted per opening, so each one starts from a fresh dialog. */}
      {open ? (
        <Suspense fallback={null}>
          <MindMapMemorySceneDialogHost
            tabId={tabId}
            branchId={branchId}
            onClose={() => {
              closeOverlay('scene');
            }}
          />
        </Suspense>
      ) : null}
    </>
  );
}
