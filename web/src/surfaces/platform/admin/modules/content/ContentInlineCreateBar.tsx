import { useEffect, useRef } from 'react';
import { Loader2Icon, PlusIcon } from 'lucide-react';
import { btnCls, Field, inputCls, primaryBtnCls, slugify } from '@admin/shell/forms/adminFormUi';
import type { ContentAdminModel } from './useContentAdminModel';

export function ContentInlineCreateBar({ model }: { model: ContentAdminModel }) {
  const { createDraft, setCreateDraft, saving, submitCreateDraft } = model;
  const titleRef = useRef<HTMLInputElement>(null);

  // The bar appears in response to a "+" click somewhere else in the tree, so
  // without this the operator has to hunt for it with the mouse. Keyed on the
  // parent too: a second "+" on another topic keeps the type but moves the bar.
  const parentKey = !createDraft
    ? ''
    : createDraft.type === 'course'
      ? 'course'
      : createDraft.type === 'topic'
        ? `topic:${createDraft.course.id}`
        : `item:${createDraft.topic.id}`;
  useEffect(() => {
    if (parentKey) titleRef.current?.focus();
  }, [parentKey]);

  if (!createDraft) return null;

  return (
    <form
      className="shrink-0 space-y-2 border-b border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] px-3 py-2"
      onSubmit={(e) => {
        e.preventDefault();
        void submitCreateDraft();
      }}
    >
      <p className="text-[11px] font-bold uppercase tracking-wider text-ink3">
        New {createDraft.type}
        {createDraft.type === 'topic'
          ? ` in ${createDraft.course.title}`
          : createDraft.type === 'item'
            ? ` in ${createDraft.topic.title}`
            : ''}
      </p>
      <div
        className="grid items-end gap-2"
        style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 12rem), 1fr))' }}
      >
        <Field label="Title">
          <input
            ref={titleRef}
            className={inputCls}
            placeholder="Title"
            value={createDraft.title}
            onChange={(e) => {
              const title = e.target.value;
              setCreateDraft((d) =>
                d
                  ? {
                      ...d,
                      title,
                      id: d.id && d.id !== slugify(d.title) ? d.id : slugify(title),
                    }
                  : d,
              );
            }}
          />
        </Field>
        <Field label="Id (slug)">
          <input
            className={inputCls}
            placeholder="Id (slug)"
            value={createDraft.id}
            onChange={(e) => setCreateDraft((d) => (d ? { ...d, id: e.target.value } : d))}
          />
        </Field>
        {createDraft.type === 'item' ? (
          <Field label="Kind">
            <select
              className={inputCls}
              value={createDraft.kind}
              onChange={(e) =>
                setCreateDraft((d) =>
                  d && d.type === 'item'
                    ? { ...d, kind: e.target.value as 'problem' | 'reading' | 'quiz' }
                    : d,
                )
              }
            >
              <option value="problem">problem</option>
              <option value="reading">reading</option>
              <option value="quiz">quiz</option>
            </select>
          </Field>
        ) : null}
        <div className="flex flex-wrap items-center gap-2 self-end">
          <button
            tabIndex={saving ? -1 : 0}
            type="submit"
            className={primaryBtnCls}
            disabled={saving}
          >
            {saving ? (
              <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <PlusIcon className="h-3.5 w-3.5" />
            )}
            Create
          </button>
          <button
            tabIndex={0}
            type="button"
            className={btnCls}
            onClick={() => setCreateDraft(null)}
          >
            Cancel
          </button>
        </div>
      </div>
    </form>
  );
}
