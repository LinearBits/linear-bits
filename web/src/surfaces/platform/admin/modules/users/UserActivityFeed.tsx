import { useEffect, useState } from 'react';
import { Loader2Icon, StickyNoteIcon } from 'lucide-react';
import { stampedTime } from '@admin/lib/format';
import { cn } from '@admin/lib/cn';
import { consoleChrome } from '@admin/shell/console';
import {
  btnCls,
  inputCls,
  LoadingLine,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { useToast } from '@admin/shell/ToastProvider';
import { addUserNote, fetchUserActivity, type UserActivityRow } from './usersApi';

/** Staff notes are audit rows with this action (POST /users/{id}/notes). */
const STAFF_NOTE_ACTION = 'note';
const STAFF_NOTE_MAX_LENGTH = 2000;

/**
 * The account's audit trail with staff notes drawn as notes (author + body)
 * rather than as one more action line, and a composer for adding one.
 */
export function UserActivityFeed({
  userId,
  revision,
  canWriteNotes,
}: {
  userId: string;
  /** Bumped by the parent after any operation that writes an audit row. */
  revision: number;
  canWriteNotes: boolean;
}) {
  const [activity, setActivity] = useState<UserActivityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [noteRevision, setNoteRevision] = useState(0);

  useEffect(() => {
    let alive = true;
    setError('');
    setLoading(true);
    void fetchUserActivity(userId)
      .then((res) => {
        if (!alive) return;
        if (res.ok) setActivity(res.data);
        else {
          setActivity([]);
          setError(res.status === 403 ? 'your role may not read the audit log' : res.error);
        }
      })
      .catch((err: unknown) => {
        if (!alive) return;
        setActivity([]);
        setError(err instanceof Error ? err.message : 'Could not load activity');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [userId, revision, noteRevision]);

  return (
    // Rendered unconditionally: hiding the whole section made "still loading",
    // "no audit trail", and "this panel has no activity" the same screen.
    <div className="space-y-2 border-t border-edge pt-3">
      <p className={consoleChrome.metaLabel}>Recent activity</p>
      {canWriteNotes ? (
        <NoteComposer userId={userId} onAdded={() => setNoteRevision((n) => n + 1)} />
      ) : null}
      {loading && activity.length === 0 ? (
        <LoadingLine>Loading activity…</LoadingLine>
      ) : error ? (
        <p className="text-xs text-bad" role="alert">
          Activity unavailable: {error}
        </p>
      ) : activity.length === 0 ? (
        <p className={consoleChrome.empty}>No recorded activity.</p>
      ) : (
        <ul className="max-h-64 space-y-1 overflow-y-auto" aria-label="Account activity">
          {activity.map((entry) =>
            entry.action === STAFF_NOTE_ACTION ? (
              <NoteEntry
                key={entry.id}
                entry={entry}
                aboutThisAccount={entry.record_id === userId}
              />
            ) : (
              <li
                key={entry.id}
                className="rounded-lg border border-[color:color-mix(in_srgb,var(--border)_50%,transparent)] px-2 py-1 text-[11px]"
              >
                <div className="flex flex-wrap items-center gap-1">
                  <span className="font-semibold text-ink2">{entry.action.replace(/_/g, ' ')}</span>
                  <span className="ml-auto text-ink3">{stampedTime(entry.created_at)}</span>
                </div>
                <p className="truncate text-ink3" title={entry.summary ?? ''}>
                  {entry.summary ?? entry.resource}
                </p>
              </li>
            ),
          )}
        </ul>
      )}
    </div>
  );
}

function NoteEntry({
  entry,
  aboutThisAccount,
}: {
  entry: UserActivityRow;
  aboutThisAccount: boolean;
}) {
  return (
    <li
      className="rounded-lg border border-[color:color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_8%,transparent)] px-2 py-1.5 text-[11px]"
      data-activity-kind="note"
    >
      <div className="flex flex-wrap items-center gap-1">
        <StickyNoteIcon className="h-3 w-3 text-warn" aria-hidden="true" />
        <span className="font-semibold text-ink2">
          {aboutThisAccount ? 'Staff note' : `Note on ${entry.record_id ?? 'another account'}`}
        </span>
        <span className="truncate text-ink3">· {entry.actor_email ?? 'unknown author'}</span>
        <span className="ml-auto shrink-0 text-ink3">{stampedTime(entry.created_at)}</span>
      </div>
      <p className="mt-0.5 whitespace-pre-wrap break-words text-ink2">{entry.summary}</p>
    </li>
  );
}

function NoteComposer({ userId, onAdded }: { userId: string; onAdded: () => void }) {
  const { toast } = useToast();
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const body = draft.trim();
  useUnsavedChangesWarning(body !== '');

  const submit = async () => {
    if (!body || saving) return;
    setSaving(true);
    try {
      const res = await addUserNote(userId, body);
      if (res.ok) {
        setDraft('');
        toast('Note added', 'good');
        onAdded();
      } else toast(res.error, 'bad');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not add the note', 'bad');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      className="space-y-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <label className="sr-only" htmlFor={`staff-note-${userId}`}>
        Staff note
      </label>
      <textarea
        id={`staff-note-${userId}`}
        className={cn(inputCls, 'min-h-14 resize-y')}
        maxLength={STAFF_NOTE_MAX_LENGTH}
        value={draft}
        disabled={saving}
        placeholder="Add an internal note — visible to staff only, kept in the audit log"
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            void submit();
          }
        }}
      />
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] tabular-nums text-ink3">
          {draft.length.toLocaleString()} / {STAFF_NOTE_MAX_LENGTH.toLocaleString()}
        </span>
        <button
          tabIndex={!body || saving ? -1 : 0}
          type="submit"
          className={btnCls}
          disabled={!body || saving}
        >
          {saving ? (
            <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <StickyNoteIcon className="h-3.5 w-3.5" />
          )}
          Add note
        </button>
      </div>
    </form>
  );
}
