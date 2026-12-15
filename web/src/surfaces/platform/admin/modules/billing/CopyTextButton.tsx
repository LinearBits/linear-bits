import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { copyText } from '@linearbits/shared/browser/clipboard';
import { btnCls } from '@admin/shell/forms/adminFormUi';

/** A sidebar action that copies one string and says so for a moment. */
export function CopyTextButton({ label, text }: { label: string; text: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <button
      type="button"
      className={btnCls}
      disabled={!text}
      onClick={() => {
        void copyText(text).then((ok) => {
          setCopied(ok);
          window.clearTimeout(timer.current);
          if (ok) timer.current = window.setTimeout(() => setCopied(false), 1500);
        });
      }}
    >
      {copied ? (
        <Check className="h-3.5 w-3.5" aria-hidden="true" />
      ) : (
        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      {copied ? 'Copied' : label}
    </button>
  );
}
