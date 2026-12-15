import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { leadingChars } from '@/lib/utils/codePoints';
import type { PeerSelection } from './state/collabTypes';
import { chromeText } from '@/shell/chromeUi';
import { countLabel } from '@/lib/utils/plural';

const MAX = 3;

/** Compact peer dots for panel headers — shows who is focused on this node. */
export function NodePresenceAvatars({
  peers,
  nodeId,
  className,
}: {
  peers: readonly PeerSelection[];
  nodeId: string;
  className?: string;
}) {
  const here = peers.filter((p) => p.selection.includes(nodeId));
  if (here.length === 0) return null;

  const shown = here.slice(0, MAX);
  const extra = here.length - shown.length;

  return (
    <span
      className={cn('node-presence-avatars inline-flex items-center -space-x-1', className)}
      // A role-less span's aria-label is never announced.
      role="img"
      aria-label={`${countLabel(here.length, 'collaborator')} on this panel: ${here.map((p) => p.name).join(', ')}`}
    >
      {shown.map((p) => (
        <Tooltip key={p.id} label={p.name}>
          <span
            aria-label={p.name}
            className={cn(
              'inline-flex h-4 w-4 items-center justify-center rounded-full border border-panel font-semibold text-white',
              'node-presence-avatars__avatar',
              chromeText.tight,
            )}
            style={{ background: p.color }}
          >
            {leadingChars(p.name, 1).toUpperCase()}
          </span>
        </Tooltip>
      ))}
      {extra > 0 ? (
        <span
          className={cn(
            'node-presence-avatars__extra pl-1.5 font-medium text-ink3',
            chromeText.tight,
          )}
        >
          +{extra}
        </span>
      ) : null}
    </span>
  );
}
