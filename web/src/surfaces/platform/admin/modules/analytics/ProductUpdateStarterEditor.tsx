import { useMemo, useState } from 'react';
import { PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { platformFetchStatus } from '@linearbits/shared/api/client';
import { renderTemplateSegments, templateProblems } from '@linearbits/shared/templates';
import { TemplateText } from '@linearbits/shared/templates/ui';
import { cn } from '@admin/lib/cn';
import { consoleChrome } from '@admin/shell/console';
import { btnCls, inputCls } from '@admin/shell/forms/adminFormUi';
import { PRODUCT_UPDATE_VARIABLES, productUpdateContext } from './productUpdateFill';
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

const NEW_BODY = `Hi there,\n\nOpen ${STARTER_APP_URL_TOKEN}/learn\n\nThe LinearBits team`;

const starterUrl = (id: string) =>
  `/api/admin/engagement/product-updates/starters/${encodeURIComponent(id)}`;

const storeStarter = (starter: Omit<ProductUpdateStarter, 'body'>) =>
  platformFetchStatus(starterUrl(starter.id), {
    method: 'PUT',
    body: JSON.stringify({
      label: starter.label.trim(),
      badge: starter.badge.trim(),
      subject: starter.subject.trim(),
      bodyTemplate: (starter.bodyTemplate ?? '').trim(),
      sortOrder: Number.isFinite(starter.sortOrder) ? starter.sortOrder : 100,
    }),
  });

export function ProductUpdateStarterEditor({
  starters,
  library,
  appUrl,
  onSaved,
}: {
  starters: readonly ProductUpdateStarter[];
  /** Built-in starters that are not on the shared list yet. */
  library: readonly ProductUpdateStarter[];
  appUrl: string;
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
  const [error, setError] = useState('');
  /** Until someone writes an ID, it follows the label. */
  const [idTyped, setIdTyped] = useState(false);
  const [deleted, setDeleted] = useState<ProductUpdateStarter | null>(null);
  const [replaced, setReplaced] = useState<(() => void) | null>(null);

  const fill = (starter: Omit<ProductUpdateStarter, 'body'>) => {
    setId(starter.id);
    setLabel(starter.label);
    setBadge(starter.badge);
    setSubject(starter.subject);
    setBodyTemplate(starter.bodyTemplate ?? '');
    setSortOrder(starter.sortOrder ?? 100);
  };

  const startNew = () => {
    setEditingId(null);
    setIdTyped(false);
    setReplaced(null);
    fill({
      id: '',
      label: '',
      badge: 'Update',
      subject: '',
      bodyTemplate: NEW_BODY,
      sortOrder: (starters.length + 1) * 10,
    });
    setError('');
    setOpen(true);
  };

  const startFrom = (starterId: string) => {
    const starter = library.find((item) => item.id === starterId);
    if (!starter) return;
    const typed = label.trim() || subject.trim() || bodyTemplate !== NEW_BODY;
    const before = { id, label, badge, subject, bodyTemplate, sortOrder };
    const beforeTyped = idTyped;
    // Trying one template after another must not lose the words from before the first.
    const untouched = library.some(
      (item) =>
        item.id === id &&
        item.label === label &&
        item.badge === badge &&
        item.subject === subject &&
        (item.bodyTemplate ?? '') === bodyTemplate,
    );
    setReplaced((prev: (() => void) | null) =>
      prev && untouched
        ? prev
        : typed
          ? () => {
              fill(before);
              setIdTyped(beforeTyped);
              setReplaced(null);
            }
          : null,
    );
    fill({ ...starter, sortOrder });
    setIdTyped(true);
    setError('');
  };

  const startEdit = (starter: ProductUpdateStarter) => {
    setEditingId(starter.id);
    setReplaced(null);
    fill({ ...starter, bodyTemplate: starter.bodyTemplate ?? starter.body });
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
      setError('A template with this ID exists. Edit that one, or choose another ID.');
      return;
    }
    setBusy(true);
    setError('');
    const result = await storeStarter({
      id: resolvedId,
      label,
      badge,
      subject,
      bodyTemplate,
      sortOrder,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setOpen(false);
    await onSaved();
  };

  const remove = async (starter: ProductUpdateStarter) => {
    setBusy(true);
    setError('');
    setDeleted(null);
    const result = await platformFetchStatus(starterUrl(starter.id), { method: 'DELETE' });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setDeleted(starter);
    await onSaved();
  };

  const restore = async (starter: ProductUpdateStarter) => {
    setBusy(true);
    setError('');
    const result = await storeStarter({
      ...starter,
      bodyTemplate: starter.bodyTemplate ?? starter.body,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setDeleted(null);
    await onSaved();
  };

  const text = useMemo(() => ({ subject, body: bodyTemplate }), [subject, bodyTemplate]);
  const problem = useMemo(() => templateProblems(text)[0], [text]);
  const preview = (source: string) =>
    renderTemplateSegments(source, productUpdateContext(appUrl), {
      variables: PRODUCT_UPDATE_VARIABLES,
    });

  return (
    <div className="space-y-2 rounded-lg border border-edge bg-panel2/60 p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="min-w-0 flex-1 text-xs text-ink3">
          Shared templates. Write <code className="font-mono">{STARTER_APP_URL_TOKEN}</code> for
          this site’s address, and <code className="font-mono">{'{{any name}}'}</code> for a blank
          to fill in each time.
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
          {!editingId && library.length > 0 ? (
            <label className="text-[11px] font-semibold text-ink3">
              Start from
              <select
                value=""
                onChange={(event) => startFrom(event.target.value)}
                className={cn(inputCls, 'mt-1 block')}
              >
                <option value="">Choose a ready announcement to copy</option>
                {library.map((starter) => (
                  <option key={starter.id} value={starter.id}>
                    {`${starter.label} (${starter.badge})`}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {replaced ? (
            <p role="status" className="m-0 flex flex-wrap items-center gap-2 text-xs text-ink2">
              The ready announcement took the place of what you wrote.
              <button tabIndex={0} type="button" className={btnCls} onClick={replaced}>
                Undo
              </button>
            </p>
          ) : null}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <label className="text-[11px] font-semibold text-ink3">
              Label
              <input
                value={label}
                maxLength={80}
                onChange={(e) => {
                  setLabel(e.target.value);
                  if (!editingId && !idTyped) setId(slugifyId(e.target.value));
                }}
                placeholder="Release roundup"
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
                maxLength={80}
                onChange={(e) => {
                  setId(e.target.value);
                  setIdTyped(Boolean(e.target.value));
                }}
                placeholder="release-roundup"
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
              placeholder="New in LinearBits: {{feature}}"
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
          {problem ? <p className="m-0 text-xs text-warn">{problem.message}</p> : null}
          {subject.trim() || bodyTemplate.trim() ? (
            <section
              aria-label="Template preview"
              className="space-y-2 rounded-lg border border-edge bg-panel p-3"
            >
              <TemplateText className="font-semibold" segments={preview(subject)} />
              <TemplateText formatted="bold" segments={preview(bodyTemplate)} />
            </section>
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
              className="inline-flex items-center gap-1 rounded border border-edge bg-panel ps-1.5 text-xs text-ink2"
            >
              <span>{starter.label}</span>
              <button
                type="button"
                tabIndex={0}
                aria-label={`Edit ${starter.label} template`}
                onClick={() => startEdit(starter)}
                className="grid size-6 place-items-center rounded hover:text-ink pointer-coarse:size-11"
              >
                <PencilIcon className="h-3 w-3" aria-hidden="true" />
              </button>
              <button
                type="button"
                tabIndex={0}
                disabled={busy}
                aria-label={`Delete ${starter.label} template`}
                onClick={() => void remove(starter)}
                className="grid size-6 place-items-center rounded hover:text-bad pointer-coarse:size-11"
              >
                <Trash2Icon className="h-3 w-3" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      )}
      {deleted ? (
        <p role="status" className="m-0 flex flex-wrap items-center gap-2 text-xs text-ink2">
          {`Deleted “${deleted.label}”.`}
          <button
            tabIndex={0}
            type="button"
            className={btnCls}
            disabled={busy}
            onClick={() => void restore(deleted)}
          >
            Undo
          </button>
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="m-0 text-xs text-bad">
          {error}
        </p>
      ) : null}
    </div>
  );
}
