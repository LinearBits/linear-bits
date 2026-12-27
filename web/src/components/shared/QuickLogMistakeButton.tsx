import { useRef, useState } from 'react';
import { BookXIcon, CheckIcon } from 'lucide-react';
import { isImeComposing } from '@/lib/utils/keyboard';

export type MistakeSourceKind = 'problem' | 'mock_interview' | 'pattern_quest' | 'quiz';

export type MistakeRootCause =
  | 'edge_case'
  | 'complexity'
  | 'logic_bug'
  | 'pattern_mismatch'
  | 'communication'
  | 'star_framing'
  | 'other';

export interface QuickMistakeEntryInput {
  sourceKind: MistakeSourceKind;
  itemId: string;
  title: string;
  topic: string;
  rootCause: MistakeRootCause;
  promptExcerpt: string;
  takeaway: string;
  confidence: number;
}

/**
 * One-click capture control for logging a failed attempt or mock-interview takeaway
 * straight into the Spaced Mistake Journal (#13).
 */
export function QuickLogMistakeButton({
  sourceKind,
  itemId = '',
  defaultTitle,
  defaultTopic = '',
  defaultRootCause = 'logic_bug',
  promptExcerpt = '',
  className = '',
  label = 'Log mistake',
  onSubmit,
}: {
  sourceKind: MistakeSourceKind;
  itemId?: string;
  defaultTitle: string;
  defaultTopic?: string;
  defaultRootCause?: MistakeRootCause;
  promptExcerpt?: string;
  className?: string;
  label?: string;
  onSubmit: (payload: QuickMistakeEntryInput) => Promise<{ ok: boolean; error?: string }>;
}) {
  const [open, setOpen] = useState(false);
  const [cause, setCause] = useState<MistakeRootCause>(defaultRootCause);
  const [takeaway, setTakeaway] = useState('');
  const [saving, setSaving] = useState(false);
  const target = `${sourceKind}\0${itemId}\0${defaultTitle}`;
  const [savedTarget, setSavedTarget] = useState<string | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [err, setErr] = useState<string | null>(null);

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setErr(null);
    const res = await onSubmit({
      sourceKind,
      itemId,
      title: defaultTitle || 'Untitled session',
      topic: defaultTopic,
      rootCause: cause,
      promptExcerpt,
      takeaway: takeaway.trim() || 'Revisit invariant and edge cases.',
      confidence: 2,
    }).catch(() => ({ ok: false, error: undefined }));
    setSaving(false);
    if (!res.ok) {
      setErr(res.error || 'Could not log mistake');
      return;
    }
    setSavedTarget(target);
    setTakeaway('');
    setOpen(false);
  };

  const cancel = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  // Only for the attempt it logged: the next problem can log its own.
  if (savedTarget === target) {
    return (
      <span role="status" className="inline-flex items-center gap-1 text-xs font-medium text-good">
        <CheckIcon className="h-3.5 w-3.5" aria-hidden />
        Logged to Mistake Journal
      </span>
    );
  }

  return (
    <div className="relative inline-flex flex-col items-start">
      <button
        ref={triggerRef}
        tabIndex={0}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={className}
      >
        <BookXIcon className="h-3.5 w-3.5" aria-hidden />
        {label}
      </button>
      {open ? (
        <div
          role="dialog"
          aria-label="Log to Mistake Journal"
          onKeyDown={(e) => {
            if (e.key !== 'Escape') return;
            e.preventDefault();
            e.stopPropagation();
            cancel();
          }}
          className="mt-1.5 flex w-72 flex-col gap-2 rounded-lg border border-border bg-card p-2.5 text-xs shadow-theme-md"
        >
          <select
            aria-label="Mistake root cause"
            value={cause}
            onChange={(e) => setCause(e.target.value as MistakeRootCause)}
            className="h-7 rounded border border-border bg-panel px-2 text-ink"
          >
            <option value="edge_case">Edge case</option>
            <option value="complexity">Complexity</option>
            <option value="logic_bug">Logic bug</option>
            <option value="pattern_mismatch">Pattern mismatch</option>
            <option value="communication">Communication</option>
            <option value="star_framing">STAR framing</option>
            <option value="other">Other</option>
          </select>
          <input
            type="text"
            aria-label="Key takeaway"
            placeholder="Invariant rule / key takeaway..."
            value={takeaway}
            onChange={(e) => setTakeaway(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !isImeComposing(e)) void handleSave();
            }}
            className="h-7 rounded border border-border bg-panel px-2 text-ink"
          />
          {err ? (
            <p role="alert" className="text-[11px] text-bad">
              {err}
            </p>
          ) : null}
          <div className="flex justify-end gap-1.5">
            <button tabIndex={0} type="button" onClick={cancel} className="px-2 py-1 text-ink3">
              Cancel
            </button>
            <button
              tabIndex={saving ? -1 : 0}
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="rounded bg-primary px-2.5 py-1 font-medium text-primary-foreground"
            >
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
