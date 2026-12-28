import { useEffect, useRef, useState } from 'react';
import { PencilIcon } from 'lucide-react';
import { focusRing } from '@linearbits/sdk/ui';
import { cn } from '@linearbits/shared/ui/cn';
import { useArcadeStrings } from '../locale';
import { useAuth } from '../auth';
import { TouchButton } from '../ui/gamesUi';
import { useToast } from '../ui/Toast';

const NAME_MAX = 24;

/**
 * The signed-in player's name, renamed in place: Enter saves, Escape cancels,
 * and focus returns to the name either way.
 */
export function ProfileName({ name }: { name: string }) {
  const t = useArcadeStrings();
  const { updateMyProfile } = useAuth();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const nameRef = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);

  useEffect(() => {
    if (editing || !refocus.current) return;
    refocus.current = false;
    nameRef.current?.focus();
  }, [editing]);

  const stopEditing = () => {
    refocus.current = true;
    setEditing(false);
  };

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      if (draft.trim()) await updateMyProfile({ display_name: draft.trim() });
      stopEditing();
    } catch (error) {
      toast.push(error instanceof Error ? error.message : String(error), 'bad');
    } finally {
      setSaving(false);
    }
  };

  if (editing) {
    return (
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <input
          value={draft}
          aria-label={t.profile.editName}
          onChange={(e) => setDraft(e.target.value.slice(0, NAME_MAX))}
          onKeyDown={(e) => {
            if (e.key !== 'Escape' || e.nativeEvent.isComposing || saving) return;
            e.preventDefault();
            stopEditing();
          }}
          autoComplete="nickname"
          enterKeyHint="done"
          className="min-h-10 min-w-0 flex-1 rounded-2xl border border-edge bg-panel/80 px-3 text-sm font-bold text-ink shadow-sm outline-none transition focus:border-[var(--eg-brand)] focus:ring-2 focus:ring-[var(--eg-brand-line)] motion-reduce:transition-none"
          autoFocus
        />
        <TouchButton type="submit" variant="primary" size="md" busy={saving}>
          {t.profile.save}
        </TouchButton>
      </form>
    );
  }

  return (
    <button
      tabIndex={0}
      ref={nameRef}
      type="button"
      onClick={() => {
        setDraft(name);
        setEditing(true);
      }}
      title={t.profile.editName}
      className={cn(
        focusRing,
        'group inline-flex max-w-full items-center gap-1.5 rounded-lg text-lg font-black text-ink',
      )}
    >
      <span className="min-w-0 truncate">{name}</span>
      <PencilIcon
        aria-hidden="true"
        className="h-3.5 w-3.5 shrink-0 text-ink3 group-hover:text-ink"
      />
    </button>
  );
}
