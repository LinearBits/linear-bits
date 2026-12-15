import './content-mark.css';

/**
 * Faint tiled brand stamp for original paintings. Decorative: the picture
 * keeps its own accessible name, and the stamp never takes pointer events.
 */
export function ContentMark() {
  return <span className="lb-mark" data-content-mark="" aria-hidden="true" />;
}
