/**
 * The canvas stage's collab surface: the provider, the overlays it mounts and the
 * sidebar widgets. Everything else imports its module directly — a panel that only
 * reads the session takes `./canvasCollabContext`, so it does not load the widgets
 * (QR code, chat, interview layout) this entry pulls in.
 */
export { CanvasCollabProvider } from './CanvasCollabProvider';
export {
  useCanvasCollab,
  useCanvasCollabOptional,
  type CanvasCollabApi,
} from './canvasCollabContext';
export { CanvasCollabOverlays } from './CanvasCollabOverlays';
export { CommentLayer } from './CommentLayer';
export { COLLAB_WIDGETS } from './collabWidgets';
export { SAVED_CANVASES_WIDGET } from './SavedCanvasesWidget';
export type { CanvasDoc } from './protocol/collabProtocol';
