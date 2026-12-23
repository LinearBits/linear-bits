/** Prep · Room access — recording + candidate access, safe by default (inside Launch). */
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { patchPrepSetting, updatePrepDraft, usePrepDraft } from '@/store/interview/prepDraftStore';
import { StudioToggle } from '@/shell/studioPrimitives';
import { PrepPanelShell } from './prepUi';

export function prepDefaultsSafe(draft: ReturnType<typeof usePrepDraft>): boolean {
  return draft.settings.hideHints && draft.settings.hideSolutions;
}

/**
 * The room switches — the Room access section of the Launch card. Board access
 * (Edit or Comment) is the Share panel's, and Lock freezes the board live.
 */
export function RoomAccessFields() {
  const runtime = useAppRuntime();
  const draft = usePrepDraft();
  const safeDefaults = prepDefaultsSafe(draft);
  return (
    <div className="nodrag flex flex-col gap-0.5">
      <StudioToggle
        label="Record the decision timeline"
        hint="Questions, markers, and session beats"
        checked={draft.autoRecord}
        onChange={(value) => updatePrepDraft('autoRecord', value, runtime)}
      />
      <StudioToggle
        label="Candidate can edit code"
        hint="Shared editor stays collaborative"
        checked={draft.settings.guestCanEditCode === true}
        onChange={(value) => patchPrepSetting('guestCanEditCode', value, runtime)}
      />
      <StudioToggle
        label="Keep hints & solutions private"
        hint="The candidate only sees what you share"
        checked={safeDefaults}
        onChange={(value) => {
          patchPrepSetting('hideHints', value, runtime);
          patchPrepSetting('hideSolutions', value, runtime);
        }}
      />
    </div>
  );
}

/** Boards saved before the merge still carry a Room Access node (hidden by the tiler). */
export function PrepDefaultsBody() {
  const draft = usePrepDraft();
  const safeDefaults = prepDefaultsSafe(draft);

  return (
    <PrepPanelShell
      kind="prep-defaults"
      lamp={{
        done: safeDefaults,
        hint: safeDefaults
          ? 'Hints and solutions stay private'
          : 'Hints or solutions would be visible to the candidate',
      }}
    >
      <RoomAccessFields />
      <p className={cn('text-muted-foreground', chromeText['2xs'])}>
        All of these stay adjustable while the room is live.
      </p>
    </PrepPanelShell>
  );
}
