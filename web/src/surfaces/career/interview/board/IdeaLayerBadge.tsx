import { EyeOffIcon, ShieldCheckIcon } from 'lucide-react';
import type { IdeaVisibility } from './ideaBoardDocument';
import './idea-board-share.css';

const COPY: Record<IdeaVisibility, { label: string; title: string }> = {
  private: { label: 'Private', title: 'Only you — kept on this device, never shared' },
  host: { label: 'Host only', title: 'Only the host — kept on this device, never sent to guests' },
};

/** The badge on a card or section that lives in this browser's local layer. */
export function IdeaLayerBadge({
  layer,
  className = '',
}: {
  layer: IdeaVisibility | undefined;
  className?: string;
}) {
  if (!layer) return null;
  const Icon = layer === 'host' ? ShieldCheckIcon : EyeOffIcon;
  return (
    <span className={`idea-layer-badge ${className}`} data-layer={layer} title={COPY[layer].title}>
      <Icon size={9} strokeWidth={2.6} aria-hidden />
      {COPY[layer].label}
    </span>
  );
}
