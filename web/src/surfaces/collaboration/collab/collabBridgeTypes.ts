import type { CanvasCollabApi, CanvasPresenceApi, PeerSelection } from './canvasCollabContext';
import type { CanvasHostActivityApi, CanvasSubDocsApi } from './state/collabTypes';
import type { YjsCollabApi } from './yjs/YjsCollabContext';

export interface CollabBridgeSnapshot {
  collab: CanvasCollabApi;
  presence: CanvasPresenceApi;
  peerSelections: readonly PeerSelection[];
  subDocs: CanvasSubDocsApi;
  hostActivity: CanvasHostActivityApi;
  yjs: YjsCollabApi;
}
