/** Small presentational pieces every toolkit tool shares. */
import { forwardRef, useEffect, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { RadioIcon, UsersIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { isImeComposing } from '@/lib/utils/keyboard';
import { initials, peerHue } from './shared';
import { useToolEmbedded } from './toolEmbedding';
import type { ToolkitPeer, ToolkitRoomFacts } from './toolkitStore';

export function ToolHeader({
  icon: Icon,
  badge,
  title,
  blurb,
  actions,
}: {
  icon: LucideIcon;
  badge: string;
  title: ReactNode;
  blurb: ReactNode;
  actions?: ReactNode;
}) {
  // Embedded, the host names the tool: only the actions stay.
  const embedded = useToolEmbedded();
  if (embedded && !actions) return null;
  return (
    <header className="tk-header" data-embedded={embedded || undefined}>
      {embedded ? null : (
        <div className="tk-title-group">
          <div className="tk-badge">
            <Icon size={14} aria-hidden /> {badge}
          </div>
          <h3>{title}</h3>
          <p>{blurb}</p>
        </div>
      )}
      {actions ? <div className="tk-actions">{actions}</div> : null}
    </header>
  );
}

export function PeerAvatar({
  peer,
  size = 26,
}: {
  peer: Pick<ToolkitPeer, 'id' | 'name'>;
  size?: number;
}) {
  return (
    <span
      className="tk-avatar"
      style={{
        ['--tk-hue' as string]: peerHue(peer.id),
        width: size,
        height: size,
        fontSize: size * 0.4,
      }}
      title={peer.name}
      aria-hidden
    >
      {initials(peer.name)}
    </span>
  );
}

/** Who is in the room (or a solo hint), used at the top of collaborative tools. */
export function RoomStrip({ room, hint }: { room: ToolkitRoomFacts; hint?: string }) {
  // Embedded, the host's own strip already says solo or live.
  const embedded = useToolEmbedded();
  if (embedded) return null;
  if (room.solo) {
    return (
      <p className="tk-note">
        <RadioIcon size={13} aria-hidden /> {hint ?? 'Solo — go live to bring your team in.'}
      </p>
    );
  }
  return (
    <div className="tk-room-strip" aria-label="In this session">
      <UsersIcon size={13} aria-hidden />
      <span className="tk-room-strip__count">{room.peers.length} in session</span>
      <span className="tk-room-strip__avatars">
        {room.peers.slice(0, 8).map((peer) => (
          <PeerAvatar key={peer.id} peer={peer} size={22} />
        ))}
      </span>
      <span className="tk-room-strip__role">
        {room.isHost ? 'You facilitate' : room.role === 'spectator' ? 'Watching' : 'Participant'}
      </span>
    </div>
  );
}

export const Btn = forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'primary' | 'danger' | 'ghost';
    size?: 'sm';
  }
>(function Btn({ variant, size, className, ...rest }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      className={cn('tk-btn', variant && `is-${variant}`, size === 'sm' && 'is-sm', className)}
      tabIndex={0}
      {...rest}
    />
  );
});

/** Two-click destructive action: the first click arms it for a few seconds. */
export function ConfirmBtn({
  onConfirm,
  confirmLabel = 'Sure?',
  children,
  variant = 'danger',
  ...rest
}: Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> & {
  onConfirm: () => void;
  confirmLabel?: string;
  variant?: 'primary' | 'danger' | 'ghost';
  size?: 'sm';
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const timer = window.setTimeout(() => setArmed(false), 3000);
    return () => window.clearTimeout(timer);
  }, [armed]);
  return (
    <Btn
      {...rest}
      variant={variant}
      aria-live="polite"
      // An explicit name would hide the "Sure?" step from screen readers.
      aria-label={armed ? confirmLabel : rest['aria-label']}
      onClick={() => {
        if (armed) {
          setArmed(false);
          onConfirm();
        } else {
          setArmed(true);
        }
      }}
    >
      {armed ? confirmLabel : children}
    </Btn>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <div className="tk-empty">{children}</div>;
}

/**
 * A field the room sees once you are done with it: a local draft while you
 * type, committed on Enter or blur (Escape puts the room's value back). Typing
 * neither publishes every key nor fights the reducer's clamp mid-number.
 */
export function DraftInput({
  value,
  onCommit,
  onBlur,
  onKeyDown,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'defaultValue' | 'onChange'> & {
  value: string | number;
  onCommit: (text: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const done = () => {
    if (draft !== null && draft !== String(value)) onCommit(draft);
    setDraft(null);
  };
  return (
    <input
      {...rest}
      value={draft ?? String(value)}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={(event) => {
        done();
        onBlur?.(event);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && !isImeComposing(event)) done();
        if (event.key === 'Escape' && draft !== null) {
          event.stopPropagation();
          setDraft(null);
        }
        onKeyDown?.(event);
      }}
    />
  );
}
