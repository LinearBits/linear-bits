/** The host's schedule choice: a quick select, the full gallery, and "Save as template". */
import { useState } from 'react';
import { BookmarkPlusIcon, LayoutTemplateIcon } from 'lucide-react';
import { useToast } from '@linearbits/shared/ui/toast';
import { lazyTemplates } from '../../templates/lazyTemplates';
import type { TemplatesMode } from '../../templates/RowTemplates';
import { Btn } from '../ui';
import { useTimerLibrary, type TimerPayload } from './timerLibrary';
import type { TimerAction, TimerState } from './timerLogic';
import { TIMER_TEMPLATES } from './timerTemplates';

const TimerTemplateDialog = lazyTemplates(() =>
  import('./TimerTemplateDialog').then((module) => module.TimerTemplateDialog),
);

export function TimerTemplatePicker({
  state,
  dispatch,
}: {
  readonly state: TimerState;
  readonly dispatch: (action: TimerAction) => void;
}) {
  const { saved } = useTimerLibrary();
  const { push } = useToast();
  const [browsing, setBrowsing] = useState<TemplatesMode | null>(null);
  const known =
    TIMER_TEMPLATES.some((item) => item.id === state.templateId) ||
    saved.some((item) => item.id === state.templateId);

  const apply = ({ stages }: TimerPayload, templateId: string) => {
    const before = state.templateId === 'custom' ? state.stages : null;
    dispatch(
      TIMER_TEMPLATES.some((item) => item.id === templateId)
        ? { type: 'applyTemplate', templateId }
        : { type: 'applyStages', templateId, stages },
    );
    if (before) {
      push('Replaced the stages you wrote', 'info', {
        label: 'Undo',
        onClick: () => dispatch({ type: 'applyStages', templateId: 'custom', stages: before }),
      });
    }
  };
  const applyById = (id: string) => {
    const own = saved.find((item) => item.id === id);
    const builtIn = TIMER_TEMPLATES.find((item) => item.id === id);
    if (own) apply(own.payload, id);
    else if (builtIn) apply(builtIn, id);
  };

  return (
    <>
      <label className="tk-field" style={{ minWidth: 190 }}>
        <span className="tk-sr-only">Schedule template</span>
        <select
          className="tk-select"
          aria-label="Schedule template"
          value={known ? state.templateId : 'custom'}
          onChange={(event) => applyById(event.target.value)}
        >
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
            {TIMER_TEMPLATES.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </optgroup>
          <option value="custom">Custom schedule</option>
        </select>
      </label>
      <Btn
        className="is-icon"
        aria-label="Browse schedules"
        title="Browse schedules"
        onClick={() => setBrowsing('browse')}
      >
        <LayoutTemplateIcon size={14} aria-hidden />
      </Btn>
      {known ? null : (
        <Btn onClick={() => setBrowsing('save')}>
          <BookmarkPlusIcon size={14} aria-hidden /> Save as template
        </Btn>
      )}
      <TimerTemplateDialog
        mode={browsing}
        activeId={state.templateId}
        current={{ stages: state.stages }}
        onUse={apply}
        onClose={() => setBrowsing(null)}
      />
    </>
  );
}
