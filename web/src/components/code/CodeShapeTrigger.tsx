import { BoxIcon, LockIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import './CodeShapeExperiment.css';

export function CodeShapeTrigger({
  expanded,
  locked = false,
  planName = 'Pro',
  onOpen,
}: {
  expanded: boolean;
  locked?: boolean;
  /** The plan that opens a locked trigger, as the catalog names it. */
  planName?: string;
  onOpen: () => void;
}) {
  return (
    <Tooltip
      label={
        locked
          ? `3D code shape is a ${planName} feature`
          : 'Explore this code as a 3D control-flow scene'
      }
      side="bottom"
    >
      <button
        tabIndex={0}
        type="button"
        className="tal-snippet__tog code-shape-trigger"
        aria-label={locked ? `Visualize code in 3D with ${planName}` : 'Visualize code in 3D'}
        aria-haspopup="dialog"
        aria-expanded={expanded}
        onClick={onOpen}
      >
        <BoxIcon aria-hidden />
        <span>3D Shape</span>
        {locked ? <LockIcon aria-hidden="true" /> : null}
      </button>
    </Tooltip>
  );
}
