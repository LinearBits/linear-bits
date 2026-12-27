import { CheckIcon, CopyIcon } from 'lucide-react';
import { Btn } from '@linearbits/design/ui/formControls';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { CALENDLY_COPY_FEEDBACK_MS } from '../calendlyUi';

export function ShareCopyButton({
  text,
  label,
  copiedLabel = 'Copied',
  primary = false,
}: {
  readonly text: string;
  readonly label: string;
  readonly copiedLabel?: string | undefined;
  readonly primary?: boolean | undefined;
}) {
  const { copied, copy } = useCopyFeedback(CALENDLY_COPY_FEEDBACK_MS);
  const Icon = copied ? CheckIcon : CopyIcon;
  return (
    <Btn
      variant={primary ? 'primary' : 'ghost'}
      className="shrink-0"
      icon={<Icon aria-hidden="true" className="size-3.5" />}
      onClick={() => void copy(text)}
    >
      {copied ? copiedLabel : label}
    </Btn>
  );
}
