/**
 * Toolbar controls the photo and card games share: the board-size picker, the
 * peek toggle with its picture overlay, and the sound toggle.
 */
import { useCallback, useRef, useState } from 'react';
import { EyeIcon, EyeOffIcon, Volume2Icon, VolumeXIcon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { useArcadeStrings } from '../locale';
import { TOOL_BTN, TOOL_SELECT } from './gameCanvas';
import { readMuted, writeMuted } from './lib';
import { PictureThumb, type PictureDef } from './photoPicker';

/** The arcade-wide sound preference, with a ref for event handlers and timers. */
export function useGameMute() {
  const [muted, setMuted] = useState(readMuted);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const toggleMute = useCallback(() => {
    setMuted((m) => {
      writeMuted(!m);
      return !m;
    });
  }, []);
  return { muted, mutedRef, toggleMute };
}

export function MuteToggle({ muted, onToggle }: { muted: boolean; onToggle: () => void }) {
  const t = useArcadeStrings().puzzle;
  return (
    <button
      tabIndex={0}
      type="button"
      onClick={onToggle}
      className={TOOL_BTN}
      aria-label={muted ? t.unmute : t.mute}
    >
      {muted ? <VolumeXIcon className="h-3.5 w-3.5" /> : <Volume2Icon className="h-3.5 w-3.5" />}
    </button>
  );
}

export function PeekToggle({
  peek,
  disabled,
  onToggle,
}: {
  peek: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  const t = useArcadeStrings().puzzle;
  return (
    <button
      tabIndex={disabled ? -1 : 0}
      type="button"
      onClick={onToggle}
      disabled={disabled}
      className={cn(TOOL_BTN, peek && 'border-accent/50 text-accent')}
      aria-pressed={peek}
    >
      {peek ? <EyeOffIcon className="h-3.5 w-3.5" /> : <EyeIcon className="h-3.5 w-3.5" />}
      {t.peek}
    </button>
  );
}

/** The whole picture over the board while peeking. */
export function PeekOverlay({ picture }: { picture: PictureDef }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center bg-black/45">
      <div className="overflow-hidden rounded-2xl border border-edge shadow-theme-xl">
        <PictureThumb picture={picture} className="h-[300px] w-[400px]" />
      </div>
    </div>
  );
}

export function SizeSelect<T extends { readonly id: string; readonly label: string }>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly T[];
  onChange: (next: T) => void;
}) {
  return (
    <select
      value={value}
      onChange={(e) => {
        const next = options.find((option) => option.id === e.target.value);
        if (next) onChange(next);
      }}
      aria-label={label}
      className={TOOL_SELECT}
    >
      {options.map((option) => (
        <option key={option.id} value={option.id}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
