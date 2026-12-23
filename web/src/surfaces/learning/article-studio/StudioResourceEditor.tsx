import { useEffect, useId, useRef } from 'react';
import { RESOURCE_LANES, type ResourceLaneId } from './freeResources';
import { formatCount } from './format';
import type { ResourceDraftField } from './resourceDraft';
import type { ResourceDraft } from './resourceLibrary';

/** The add/edit form for one link in the shared resource library. */
export function StudioResourceEditor({
  mode,
  draft,
  libraryCount,
  error,
  errorField,
  invalidAttempt,
  saving,
  onDraftChange,
  onCancel,
  onSubmit,
}: {
  mode: 'create' | 'edit';
  draft: ResourceDraft;
  libraryCount: number;
  error: string;
  /** The field the error is about, marked invalid and described by it. */
  errorField: ResourceDraftField | null;
  /** Counts refused saves: each one moves focus to the field to fix. */
  invalidAttempt: number;
  saving: boolean;
  onDraftChange: (patch: Partial<ResourceDraft>) => void;
  onCancel: () => void;
  onSubmit: () => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const ids = useId();
  const errorId = `${ids}-error`;
  const licenseHintId = `${ids}-license-hint`;
  const sourceHintId = `${ids}-source-hint`;

  useEffect(() => {
    nameRef.current?.focus();
  }, []);
  useEffect(() => {
    if (invalidAttempt === 0) return;
    const invalid = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    invalid?.focus();
    invalid?.scrollIntoView?.({ block: 'center' });
  }, [invalidAttempt]);

  const validity = (field: ResourceDraftField, hintId?: string) => {
    const invalid = error !== '' && errorField === field;
    const describedBy = [hintId, invalid ? errorId : null].filter(Boolean).join(' ');
    return {
      ...(invalid ? { 'aria-invalid': true } : {}),
      ...(describedBy ? { 'aria-describedby': describedBy } : {}),
    };
  };

  return (
    <form
      ref={formRef}
      className="yt-library-editor"
      data-testid="yt-resources-editor"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.defaultPrevented) return;
        // A native select closes its own list on Escape.
        if (event.target instanceof HTMLSelectElement) return;
        event.preventDefault();
        onCancel();
      }}
    >
      <div className="yt-library-editor-head">
        <h3>{mode === 'create' ? 'Add a link' : 'Edit link'}</h3>
        <span className="tabular-nums">{formatCount(libraryCount)} in the library</span>
      </div>
      <div className="yt-library-editor-grid">
        <label className="yt-form-field">
          <span>
            Name
            <span className="yt-form-required" aria-hidden="true">
              *
            </span>
          </span>
          <input
            ref={nameRef}
            aria-label="Resource name"
            aria-required="true"
            autoComplete="off"
            value={draft.name}
            onChange={(event) => onDraftChange({ name: event.target.value })}
            {...validity('name')}
          />
        </label>
        <label className="yt-form-field">
          <span>
            Link
            <span className="yt-form-required" aria-hidden="true">
              *
            </span>
          </span>
          <input
            type="url"
            aria-label="Resource link"
            aria-required="true"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            placeholder="https://"
            value={draft.url}
            onChange={(event) => onDraftChange({ url: event.target.value })}
            {...validity('url')}
          />
        </label>
        <label className="yt-form-field">
          <span>Category</span>
          <select
            aria-label="Resource category"
            value={draft.lane}
            onChange={(event) => onDraftChange({ lane: event.target.value as ResourceLaneId })}
          >
            {RESOURCE_LANES.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label className="yt-form-field is-wide">
          <span>What you get</span>
          <textarea
            aria-label="What this resource gives you"
            rows={2}
            value={draft.summary}
            onChange={(event) => onDraftChange({ summary: event.target.value })}
          />
        </label>
        <label className="yt-form-field is-wide">
          <span>License</span>
          <textarea
            aria-label="License note"
            aria-describedby={licenseHintId}
            rows={2}
            value={draft.license}
            onChange={(event) => onDraftChange({ license: event.target.value })}
          />
          <small id={licenseHintId} className="yt-form-hint">
            What is free, and what the license asks for: credit, no resale, share-alike.
          </small>
        </label>
        <label className="yt-form-field is-wide">
          <span>Source link</span>
          <input
            type="url"
            aria-label="Source link"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            placeholder="https://github.com/…"
            value={draft.sourceUrl}
            onChange={(event) => onDraftChange({ sourceUrl: event.target.value })}
            {...validity('sourceUrl', sourceHintId)}
          />
          <small id={sourceHintId} className="yt-form-hint">
            Optional: the repository behind the link, when it has one.
          </small>
        </label>
      </div>
      {error ? (
        <p id={errorId} className="yt-library-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="yt-library-editor-actions">
        <button tabIndex={0} type="button" className="yt-btn yt-btn-ghost" onClick={onCancel}>
          Cancel
        </button>
        <button
          tabIndex={saving ? -1 : 0}
          type="submit"
          className="yt-btn yt-btn-accent"
          disabled={saving}
          aria-busy={saving}
          data-testid="yt-resources-save"
        >
          {saving ? 'Saving…' : 'Save link'}
        </button>
      </div>
    </form>
  );
}
