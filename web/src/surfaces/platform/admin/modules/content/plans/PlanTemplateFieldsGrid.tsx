import { type Dispatch, type SetStateAction } from 'react';
import { Field, inputCls } from '@admin/shell/forms/adminFormUi';
import { SummaryBlockEditor } from '../SummaryBlockEditor';
import { type Draft } from './planTemplatesHelpers';

export function PlanTemplateFieldsGrid({
  draft,
  setDraft,
  creating,
  canEdit,
  saving,
  fieldsDisabled,
}: {
  draft: Draft;
  setDraft: Dispatch<SetStateAction<Draft>>;
  creating: boolean;
  canEdit: boolean;
  saving: boolean;
  fieldsDisabled: boolean;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field
        label="Template id"
        required
        hint={creating ? 'Permanent lowercase slug.' : 'IDs cannot change after creation.'}
      >
        <input
          className={inputCls}
          value={draft.id}
          disabled={!creating || !canEdit || saving}
          onChange={(event) =>
            setDraft((current) => ({
              ...current,
              id: event.target.value
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-+/, '')
                .slice(0, 120),
            }))
          }
        />
      </Field>
      <Field label="Title" required>
        <input
          className={inputCls}
          value={draft.title}
          disabled={fieldsDisabled}
          onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))}
        />
      </Field>
      <Field label="Tagline" className="sm:col-span-2">
        <SummaryBlockEditor
          value={draft.tagline}
          disabled={fieldsDisabled}
          minHeightClass="min-h-20 resize-y"
          placeholder="Write template tagline or type / for commands..."
          onChange={(tagline) => setDraft((current) => ({ ...current, tagline }))}
        />
      </Field>
      <Field label="Icon" hint="Lucide icon name, for example BookMarked.">
        <input
          className={inputCls}
          value={draft.icon}
          disabled={fieldsDisabled}
          onChange={(event) => setDraft((current) => ({ ...current, icon: event.target.value }))}
        />
      </Field>
      <Field label="Accent" hint="Optional six-digit hex color.">
        <div className="flex gap-2">
          <input
            className="h-8 w-10 shrink-0 rounded-lg border border-edge bg-panel2 p-0.5"
            type="color"
            aria-label="Accent color picker"
            value={draft.accent || '#38bdf8'}
            disabled={fieldsDisabled}
            onChange={(event) =>
              setDraft((current) => ({ ...current, accent: event.target.value }))
            }
          />
          <input
            className={inputCls}
            value={draft.accent}
            disabled={fieldsDisabled}
            placeholder="No accent"
            onChange={(event) =>
              setDraft((current) => ({ ...current, accent: event.target.value }))
            }
          />
        </div>
      </Field>
      <Field label="Target minutes" hint="Optional learner-facing time budget.">
        <input
          className={inputCls}
          type="number"
          min={1}
          max={10080}
          value={draft.targetMinutes}
          disabled={fieldsDisabled}
          onChange={(event) =>
            setDraft((current) => ({ ...current, targetMinutes: event.target.value }))
          }
        />
      </Field>
      <Field label="Sort order" hint="Sidebar arrows update this across all templates.">
        <input
          className={inputCls}
          type="number"
          min={-1000000}
          max={1000000}
          value={draft.sortOrder}
          disabled={fieldsDisabled}
          onChange={(event) =>
            setDraft((current) => ({
              ...current,
              sortOrder: Number(event.target.value) || 0,
            }))
          }
        />
      </Field>
    </div>
  );
}
