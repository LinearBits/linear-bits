import { Btn } from '../toolkit/ui';
import {
  TOOLKIT_COPY,
  TOOLKIT_ICONS,
  toolkitTool,
  type ToolkitToolId,
} from '../toolkit/toolkitCatalog';
import { useToolEmbedded } from '../toolkit/toolEmbedding';
import { requestToolPanel, unpinTool, useRailAvailable, useToolPin } from './boardToolRail';

/**
 * Tool-header toggle that pins this tool to the board's tool rail (and opens
 * it there). Not shown inside the rail's own panel, which has its pin button,
 * nor where this viewer has no rail.
 */
export function PinToRailButton({ tool }: { tool: ToolkitToolId }) {
  const { pinned, personal, forEveryone } = useToolPin(tool);
  const embedded = useToolEmbedded();
  const available = useRailAvailable();
  if (embedded || !available) return null;
  const label = toolkitTool(tool)?.title ?? tool;
  const hostOnly = forEveryone && !personal;
  const Icon = pinned ? TOOLKIT_ICONS.unpin : TOOLKIT_ICONS.pin;
  return (
    <Btn
      {...(pinned ? { variant: 'primary' as const } : {})}
      data-pin-to-rail="true"
      aria-pressed={pinned}
      disabled={hostOnly}
      aria-label={
        hostOnly
          ? `${label} is ${TOOLKIT_COPY.pinnedForEveryone.toLowerCase()}`
          : pinned
            ? `${TOOLKIT_COPY.unpin} ${label} from the rail`
            : `Pin ${label} to the rail`
      }
      title={
        hostOnly
          ? 'Pinned for everyone by the host'
          : pinned
            ? `${label} is on the rail at the board's right edge`
            : `Pin ${label} to the rail at the board's right edge`
      }
      onClick={() => (personal ? unpinTool(tool) : requestToolPanel(tool, { pin: true }))}
    >
      <Icon size={14} /> {pinned ? TOOLKIT_COPY.pinned : TOOLKIT_COPY.pin}
    </Btn>
  );
}
