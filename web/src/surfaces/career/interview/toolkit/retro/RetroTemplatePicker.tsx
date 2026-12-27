/** The host's column choice: a quick select, the full gallery, and "Save as template". */
import { useState } from 'react';
import { LayoutTemplateIcon } from 'lucide-react';
import { lazyTemplates } from '../../templates/lazyTemplates';
import type { TemplatesMode } from '../../templates/RowTemplates';
import { Btn } from '../ui';
import { useRetroLibrary, type RetroPayload } from './retroLibrary';
import type { RetroAction, RetroState } from './retroLogic';
import { RETRO_TEMPLATES } from './retroTemplates';

const RetroTemplateDialog = lazyTemplates(() =>
  import('./RetroTemplateDialog').then((module) => module.RetroTemplateDialog),
);

export function RetroTemplatePicker({
  state,
  dispatch,
}: {
  readonly state: RetroState;
  readonly dispatch: (action: RetroAction) => void;
}) {
  const { saved } = useRetroLibrary();
  const [browsing, setBrowsing] = useState<TemplatesMode | null>(null);
  const isBuiltIn = (id: string) => RETRO_TEMPLATES.some((item) => item.id === id);
  const known = isBuiltIn(state.templateId) || saved.some((item) => item.id === state.templateId);

  const apply = ({ columns }: RetroPayload, templateId: string) =>
    dispatch(
      isBuiltIn(templateId)
        ? { type: 'setTemplate', templateId }
        : { type: 'setColumns', templateId, columns },
    );
  const applyById = (id: string) => {
    const own = saved.find((item) => item.id === id);
    apply(own?.payload ?? { columns: [] }, id);
  };

  return (
    <>
      <select
        className="tk-select"
        style={{ width: 'auto' }}
        aria-label="Retro template"
        value={state.templateId}
        onChange={(event) => applyById(event.target.value)}
      >
        {/* Columns another host wrote, carried over when this person took the seat. */}
        {known ? null : <option value={state.templateId}>This board’s columns</option>}
        {saved.length > 0 ? (
          <optgroup label="Yours">
            {saved.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </optgroup>
        ) : null}
        <optgroup label="Built in">
          {RETRO_TEMPLATES.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </optgroup>
      </select>
      <Btn
        size="sm"
        className="is-icon"
        aria-label="Browse retro templates"
        title="Browse and edit templates"
        onClick={() => setBrowsing('browse')}
      >
        <LayoutTemplateIcon size={13} aria-hidden />
      </Btn>
      <RetroTemplateDialog
        mode={browsing}
        activeId={state.templateId}
        current={{ columns: state.columns }}
        onUse={apply}
        onClose={() => setBrowsing(null)}
      />
    </>
  );
}
