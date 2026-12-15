/**
 * Body for the standalone `block-sim` canvas node — a self-contained node that
 * animates the code block the learner is currently exploring in the Echoes panel
 * (the "spotlight"), so the same block can live on a freeform canvas as its own
 * simulation node. Reads the shared spotlight; falls back to the default swap.
 */
import { useEchoSpotlight } from '@/store/patterns/echoSpotlight';
import { TypeAlongBlockSim } from './TypeAlongBlockSim';

export function EchoBlockSimPanelBody() {
  const spot = useEchoSpotlight();
  return (
    <div className="echo-node">
      <div className="echo-node__label">{spot.label}</div>
      <TypeAlongBlockSim simKey={spot.simKey} kind={spot.kind} />
      <div className="echo-node__hint">The block you’re exploring, simulated.</div>
    </div>
  );
}
