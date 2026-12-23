import { cn } from '@/lib/utils/cn';
import { QUICK_CHAT_REACTIONS } from './reactions';

export interface ReactionBarProps {
  reactions?: readonly string[];
  onPick: (emoji: string) => void;
  getLabel?: (emoji: string) => string;
  className?: string | undefined;
  buttonClassName?: string | undefined;
}

export function ReactionBar({
  reactions = QUICK_CHAT_REACTIONS,
  onPick,
  getLabel = (emoji) => `React ${emoji}`,
  className,
  buttonClassName,
}: ReactionBarProps) {
  return (
    <div className={cn('reaction-bar flex items-center gap-0.5', className)}>
      {reactions.map((emoji) => (
        <button
          tabIndex={0}
          key={emoji}
          type="button"
          onClick={() => onPick(emoji)}
          className={cn(
            'grid h-7 w-7 place-items-center rounded-full bg-panel2 text-sm shadow-sm ring-1 ring-edge transition hover:-translate-y-0.5 hover:scale-110 hover:bg-panel active:scale-95',
            'reaction-bar__button',
            buttonClassName,
          )}
          aria-label={getLabel(emoji)}
        >
          {emoji}
        </button>
      ))}
    </div>
  );
}
