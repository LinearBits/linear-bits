import { Settings2 } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import type { CanvasWidget } from '@/lib/canvas/widgetTypes';
import { useCanvasCollab } from './CanvasCollabProvider';

function SettingsToggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="collab-settings-toggle flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-start hover:bg-panel2 focus-visible:outline-accent"
    >
      <span className={cn('min-w-0 text-ink2', chromeText.sm)}>{label}</span>
      <span
        aria-hidden
        className={cn(
          'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors motion-reduce:transition-none',
          'collab-settings-toggle__switch',
          checked ? 'bg-accent' : 'bg-edge',
        )}
      >
        <span
          className={cn(
            'inline-block size-4 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none',
            'collab-settings-toggle__thumb',
            checked
              ? 'translate-x-[18px] rtl:-translate-x-[18px]'
              : 'translate-x-0.5 rtl:-translate-x-0.5',
          )}
        />
      </span>
    </button>
  );
}

function InterviewSettingsBody() {
  const { session, updateInterviewSettings, isHost } = useCanvasCollab();
  if (!isHost || session.kind !== 'interview' || !session.interview) return null;
  const s = session.interview;

  return (
    <div className="collab-interview-settings flex flex-col gap-2">
      <fieldset className="min-w-0 rounded-md border border-edge bg-panel p-1">
        <legend className="px-1 text-xs font-medium text-ink2">Guest access</legend>
        <SettingsToggle
          label="Guest can edit code"
          checked={s.guestCanEditCode !== false}
          onChange={(v) => updateInterviewSettings({ guestCanEditCode: v })}
        />
        <SettingsToggle
          label="Guest can move nodes"
          checked={s.guestCanMoveNodes === true}
          onChange={(v) => updateInterviewSettings({ guestCanMoveNodes: v })}
        />
      </fieldset>
      <fieldset className="min-w-0 rounded-md border border-edge bg-panel p-1">
        <legend className="px-1 text-xs font-medium text-ink2">Candidate view</legend>
        <SettingsToggle
          label="Hide hints from candidate"
          checked={s.hideHints}
          onChange={(v) => updateInterviewSettings({ hideHints: v })}
        />
        <SettingsToggle
          label="Hide solutions from candidate"
          checked={s.hideSolutions}
          onChange={(v) => updateInterviewSettings({ hideSolutions: v })}
        />
      </fieldset>
    </div>
  );
}

export const COLLAB_INTERVIEW_SETTINGS_WIDGET: CanvasWidget = {
  id: 'collab-interview-settings',
  title: 'Interview settings',
  icon: <Settings2 className="h-3 w-3" />,
  tab: 'collab',
  order: 22,
  useVisible: () => {
    const c = useCanvasCollab();
    return c.isCollaborating && c.isHost && c.session.kind === 'interview';
  },
  Body: InterviewSettingsBody,
};
