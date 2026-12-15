/**
 * Shared UI + rating primitives for Dojo Hub games. Legacy `vim-*` class names
 * remain the stable CSS contract in src/surfaces/learning/dojo/dojo-chrome.css.
 */
export {
  DojoBadge,
  DojoBtn,
  DojoCallout,
  DojoKbd,
  DojoProgressBar,
  StarRating,
} from './dojoPrimitives';
export { starsForMoves, type DojoStars } from './dojoRating';
export { DojoOutcomeOverlay } from './DojoOutcomeOverlay';
