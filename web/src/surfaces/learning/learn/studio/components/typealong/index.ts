/**
 * Decomposed type-along canvas — the region nodes and their shared view layer.
 * Each region reads one session from {@link typeAlongSession} by id, so they can
 * render as independent flat canvas nodes that share a single typing run.
 */
export { TypeAlongSessionCanvas } from './TypeAlongSessionCanvas';
export { TypeAlongHudRail } from './TypeAlongHudRail';
