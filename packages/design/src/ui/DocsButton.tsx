/**
 * Button that opens a documentation page in a new tab.
 *
 * Adapted from Supabase Studio `apps/studio/components/ui/DocsButton.tsx` (Apache-2.0).
 */
import { BookOpenIcon } from 'lucide-react';
import { Button, type ButtonProps } from './formControls';

export interface DocsButtonProps {
  readonly href: string;
  /** Names the subject for screen readers: "Docs: React". */
  readonly topic?: string | undefined;
  readonly label?: string | undefined;
  readonly size?: ButtonProps['size'];
  readonly className?: string | undefined;
}

export function DocsButton({
  href,
  topic,
  label = 'Docs',
  size = 'sm',
  className,
}: DocsButtonProps) {
  return (
    <Button asChild variant="default" size={size} className={className}>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${label}${topic ? `: ${topic}` : ''} (opens in a new tab)`}
      >
        <BookOpenIcon aria-hidden="true" className="size-3.5" />
        {label}
      </a>
    </Button>
  );
}
