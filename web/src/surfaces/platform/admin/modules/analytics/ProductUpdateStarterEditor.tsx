import { ConfirmDialog } from '@admin/shell/overlays';
import { useState } from 'react';
import { PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { platformFetchStatus } from '@linearbits/shared/api/client';
import { cn } from '@admin/lib/cn';
import { consoleChrome } from '@admin/shell/console';
import { btnCls, inputCls } from '@admin/shell/forms/adminFormUi';
import { STARTER_APP_URL_TOKEN, type ProductUpdateStarter } from './productUpdateTemplates';

const STARTER_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,79}$/;

function slugifyId(label: string): string {
  return label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export function ProductUpdateStarterEditor({
  starters,
  onSaved,
}: {
  starters: readonly ProductUpdateStarter[];
  onSaved: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [id, setId] = useState('');
  const [label, setLabel] = useState('');
  const [badge, setBadge] = useState('Update');
  const [subject, setSubject] = useState('');
  const [bodyTemplate, setBodyTemplate] = useState('');
  const [sortOrder, setSortOrder] = useState(100);
  const [busy, setBusy] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<ProductUpdateStarter | null>(null);
  const [error, setError] = useState('');

  const startNew = () => {
    setEditingId(null);
    setId('');
    setLabel('');
    setBadge('Update');
    setSubject('');
    setBodyTemplate(`Hi there,\n\nOpen ${STARTER_APP_URL_TOKEN}/learn\n\n— LinearBits`);
    setSortOrder((starters.length + 1) * 10);
    setError('');
    setOpen(true);
  };

  const startEdit = (starter: ProductUpdateStarter) => {
    setEditingId(starter.id);
    setId(starter.id);
    setLabel(starter.label);
    setBadge(starter.badge);
    setSubject(starter.subject);
    setBodyTemplate(starter.bodyTemplate ?? starter.body);
    setSortOrder(starter.sortOrder ?? 100);
    setError('');
    setOpen(true);
  };

  const save = async () => {
    const resolvedId = (editingId ?? id.trim()) || slugifyId(label);
    if (!STARTER_ID_PATTERN.test(resolvedId)) {
      setError('ID must use lowercase letters, numbers, hyphens, or underscores.');
      return;
    }
    if (!editingId && starters.some((starter) => starter.id === resolvedId)) {
      setError(`A template with the ID "${resolvedId}" already exists. Choose another ID.`);
      return;
    }
    setBusy(true);
    setError('');
    const result = await platformFetchStatus(
      `/api/admin/engagement/product-updates/starters/${encodeURIComponent(resolvedId)}`,
      {
        method: 'PUT',
        body: JSON.stringify({
          label: label.trim(),
          badge: badge.trim(),
          subject: subject.trim(),
          bodyTemplate: bodyTemplate.trim(),
          sortOrder: Number.isFinite(sortOrder) ? sortOrder : 100,
        }),
      },
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setOpen(false);
    await onSaved();
  };

  /** Throws on failure: the dialog shows the message next to its button. */
  const remove = async (targetId: string) => {
    setBusy(true);
    const result = await platformFetchStatus(
      `/api/admin/engagement/product-updates/starters/${encodeURIComponent(targetId)}`,
      { method: 'DELETE' },
    );
    setBusy(false);
    if (!result.ok) throw new Error(result.error);
    await onSaved();
  };

  return (
    <div className="space-y-2 rounded-lg border border-edge bg-panel2/60 p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-ink3">
          Manage DB starter templates (use{' '}
          <code className="font-mono text-[10px]">{STARTER_APP_URL_TOKEN}</code> for portable links)
        </span>
        <button
          type="button"
          tabIndex={0}
          className={cn(consoleChrome.ctrlTiny, 'border border-edge bg-panel text-ink2')}
          onClick={startNew}
        >
          <PlusIcon className="mr-1 h-3 w-3" aria-hidden="true" />
          New template
        </button>
      </div>
      {open ? (
        <div className="grid gap-2 border-t border-edge pt-2">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <label className="text-[11px] font-semibold text-ink3">
              Label
              <input
                value={label}
                maxLength={80}
                onChange={(e) => {
                  setLabel(e.target.value);
                }}
                className={cn(inputCls, 'mt-1 block')}
              />
            </label>
            <label className="text-[11px] font-semibold text-ink3">
              Badge
              <input
                value={badge}
                maxLength={40}
                onChange={(e) => setBadge(e.target.value)}
                className={cn(inputCls, 'mt-1 block')}
              />
            </label>
            <label className="text-[11px] font-semibold text-ink3">
              Order
              <input
                type="number"
                min={0}
                max={10000}
                value={sortOrder}
                onChange={(e) => setSortOrder(Number(e.target.value))}
                className={cn(inputCls, 'mt-1 block')}
              />
            </label>
          </div>
          {editingId ? null : (
            <label className="text-[11px] font-semibold text-ink3">
              Template ID
              <input
                value={id}
                placeholder={slugifyId(label)}
                maxLength={80}
                onChange={(e) => setId(e.target.value)}
                className={cn(inputCls, 'mt-1 block font-mono')}
              />
            </label>
          )}
          <label className="text-[11px] font-semibold text-ink3">
            Template subject
            <input
              value={subject}
              maxLength={240}
              onChange={(e) => setSubject(e.target.value)}
              className={cn(inputCls, 'mt-1 block')}
            />
          </label>
          <label className="text-[11px] font-semibold text-ink3">
            Template body
            <textarea
              rows={5}
              maxLength={8000}
              value={bodyTemplate}
              onChange={(e) => setBodyTemplate(e.target.value)}
              className={cn(inputCls, 'mt-1 block font-mono text-xs')}
            />
          </label>
          {error ? (
            <p role="alert" className="text-xs text-bad">
              {error}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              tabIndex={0}
              disabled={busy || !label.trim() || !subject.trim() || bodyTemplate.trim().length < 10}
              className={btnCls}
              onClick={() => void save()}
            >
              {busy ? 'Saving…' : 'Save template'}
            </button>
            <button
              type="button"
              tabIndex={0}
              disabled={busy}
              className={cn(consoleChrome.ctrlTiny, 'border border-edge bg-panel text-ink2')}
              onClick={() => setOpen(false)}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-1">
          {starters.map((starter) => (
            <span
              key={starter.id}
              className="inline-flex items-center gap-1 rounded border border-edge bg-panel px-1.5 py-0.5 text-[10px] text-ink3"
            >
              <span>{starter.label}</span>
              <button
                type="button"
                tabIndex={0}
                aria-label={`Edit ${starter.label} template`}
                onClick={() => startEdit(starter)}
                className="hover:text-ink"
              >
                <PencilIcon className="h-2.5 w-2.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                tabIndex={0}
                disabled={busy}
                aria-label={`Delete ${starter.label} template`}
                onClick={() => setPendingDelete(starter)}
                className="hover:text-bad"
              >
                <Trash2Icon className="h-2.5 w-2.5" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      )}
      <ConfirmDialog
        open={pendingDelete !== null}
        onClose={() => setPendingDelete(null)}
        title={`Delete the ${pendingDelete?.label ?? ''} template?`}
        description="It is removed for every operator. This cannot be undone."
        confirmLabel="Delete template"
        destructive
        onConfirm={async () => {
          if (pendingDelete) await remove(pendingDelete.id);
        }}
      />
    </div>
  );
}
