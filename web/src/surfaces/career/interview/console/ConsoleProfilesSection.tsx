import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { DownloadIcon, SaveIcon, Trash2Icon, UploadIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { StudioMetaLabel } from '@/shell/studioPrimitives';
import { getConsoleConfig } from './consoleConfig';
import {
  applyTemplate,
  deleteTemplate,
  exportTemplateJson,
  getTemplate,
  importTemplateJson,
  listTemplates,
  profileFileName,
  saveTemplate,
} from './consoleTemplates';
import { getStudioState } from './studioStore';
import { getPrepDraft } from '@/store/interview/prepDraftStore';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { newId } from './interviewDomain';
import { downloadBlob } from '@/lib/utils/downloadBlob';
import { isImeComposing } from '@/lib/utils/keyboard';

type ProfileNotice = { tone: 'success' | 'error'; text: string };

export function ProfilesSection() {
  const runtime = useAppRuntime();
  const collab = useCanvasCollabOptional();
  const liveRoom =
    collab?.isCollaborating && collab.session.kind === 'interview' ? collab.room : null;
  const [templates, setTemplates] = useState(() => listTemplates());
  const [profileId, setProfileId] = useState('');
  const [saveName, setSaveName] = useState('');
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [notice, setNotice] = useState<ProfileNotice | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const refresh = () => setTemplates(listTemplates());
  const selected = getTemplate(profileId);

  useEffect(
    () => () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    },
    [],
  );

  const flash = (next: ProfileNotice) => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    setNotice(next);
    // Success notices fade on their own; errors stay until the next action.
    if (next.tone === 'success') {
      noticeTimer.current = setTimeout(() => setNotice(null), 4000);
    }
  };

  const applyProfile = (id: string) => {
    setProfileId(id);
    setConfirmingDelete(false);
    const t = getTemplate(id);
    if (!t) {
      setNotice(null);
      return;
    }
    applyTemplate(t, runtime);
    flash({ tone: 'success', text: `Applied "${t.name}" — features, scorecard and duration set.` });
  };

  const saveProfile = () => {
    const name = saveName.trim();
    if (!name) return;
    const { launchConfig, launchRoom, layoutPrefs } = getStudioState(runtime);
    const launch =
      liveRoom && launchConfig && (!launchRoom || launchRoom === liveRoom) ? launchConfig : null;
    const draft = getPrepDraft(runtime);
    const saved = saveTemplate({
      id: newId('tpl'),
      name,
      layout: layoutPrefs,
      config: getConsoleConfig(runtime),
      durationMinutes: launch?.brief.durationMinutes ?? draft.durationMinutes,
      focus: launch?.brief.focus ?? draft.focus,
    });
    setSaveName('');
    refresh();
    setProfileId(saved.id);
    flash({ tone: 'success', text: `Saved "${saved.name}".` });
  };

  const deleteSelected = () => {
    if (!selected) return;
    deleteTemplate(selected.id);
    setProfileId('');
    setConfirmingDelete(false);
    refresh();
    flash({ tone: 'success', text: `Deleted "${selected.name}".` });
  };

  const exportSelected = () => {
    if (!selected) return;
    downloadBlob(
      profileFileName(selected.name),
      new Blob([exportTemplateJson(selected)], { type: 'application/json' }),
    );
    flash({ tone: 'success', text: `Exported "${selected.name}".` });
  };

  const onImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    let raw = '';
    try {
      raw = await file.text();
    } catch {
      flash({ tone: 'error', text: 'That file could not be read.' });
      return;
    }
    const result = importTemplateJson(raw);
    if (result.ok) {
      refresh();
      setProfileId(result.template.id);
      setConfirmingDelete(false);
      flash({ tone: 'success', text: `Imported "${result.template.name}".` });
    } else {
      flash({ tone: 'error', text: result.error });
    }
  };

  return (
    <div className="space-y-2.5">
      <p className={cn('text-muted-foreground', chromeText.xs)}>
        A profile captures the whole console — features, scorecard, and duration — as a reusable
        setup.
      </p>
      <div className="grid gap-1">
        <StudioMetaLabel>Apply a profile</StudioMetaLabel>
        <div className="flex items-center gap-1.5">
          <select
            value={profileId}
            onChange={(e) => applyProfile(e.target.value)}
            aria-label="Apply console profile"
            className={cn(
              'h-8 min-w-0 flex-1 rounded-md border border-edge bg-secondary px-2 text-ink2 outline-none focus:border-[var(--focus-ring)]',
              chromeText.sm,
            )}
          >
            <option value="">Choose a profile…</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
                {t.builtin ? '' : ' (saved)'}
              </option>
            ))}
          </select>
          {selected && !selected.builtin ? (
            <Tooltip label="Delete saved profile">
              <button
                tabIndex={0}
                type="button"
                onClick={() => setConfirmingDelete(true)}
                aria-label="Delete saved profile"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-edge bg-secondary text-muted-foreground hover:text-bad"
              >
                <Trash2Icon className="h-3.5 w-3.5" />
              </button>
            </Tooltip>
          ) : null}
        </div>
        {selected?.description ? (
          <p className={cn('text-muted-foreground', chromeText['2xs'])}>{selected.description}</p>
        ) : null}
        {confirmingDelete && selected && !selected.builtin ? (
          <div className="flex items-center justify-between gap-2 rounded-md border border-bad/40 bg-badbg px-2 py-1.5">
            <span className={cn('min-w-0 truncate text-bad', chromeText.xs)}>
              Delete &ldquo;{selected.name}&rdquo;? This can&rsquo;t be undone.
            </span>
            <span className="flex shrink-0 items-center gap-1">
              <button
                tabIndex={0}
                type="button"
                onClick={deleteSelected}
                className={cn(
                  'rounded-md bg-bad px-2 py-0.5 font-medium text-[var(--accent-contrast)] transition-colors hover:opacity-90',
                  chromeText.xs,
                )}
              >
                Delete
              </button>
              <button
                tabIndex={0}
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className={cn(
                  'rounded-md px-2 py-0.5 text-muted-foreground hover:text-ink',
                  chromeText.xs,
                )}
              >
                Cancel
              </button>
            </span>
          </div>
        ) : null}
        {notice ? (
          <p
            role="status"
            className={cn(notice.tone === 'success' ? 'text-good' : 'text-bad', chromeText.xs)}
          >
            {notice.text}
          </p>
        ) : null}
      </div>
      <div className="grid gap-1 border-t border-border pt-2">
        <StudioMetaLabel>Share</StudioMetaLabel>
        <div className="flex items-center gap-1.5">
          <button
            tabIndex={!selected ? -1 : 0}
            type="button"
            onClick={exportSelected}
            disabled={!selected}
            className={cn(
              'inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-md border border-edge bg-secondary px-2 text-ink2 transition-colors hover:text-ink disabled:opacity-40',
              chromeText.xs,
            )}
          >
            <DownloadIcon className="h-3 w-3" /> Export file
          </button>
          <button
            tabIndex={0}
            type="button"
            onClick={() => fileRef.current?.click()}
            className={cn(
              'inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-md border border-edge bg-secondary px-2 text-ink2 transition-colors hover:text-ink',
              chromeText.xs,
            )}
          >
            <UploadIcon className="h-3 w-3" /> Import file
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            aria-label="Import console profile file"
            onChange={(e) => void onImportFile(e)}
          />
        </div>
        <p className={cn('text-muted-foreground', chromeText['2xs'])}>
          Export the selected profile as a file to share it; import a file another interviewer sent
          you.
        </p>
      </div>
      <div className="grid gap-1 border-t border-border pt-2">
        <StudioMetaLabel>Save the current setup</StudioMetaLabel>
        <div className="flex items-center gap-1.5">
          <input
            value={saveName}
            onChange={(e) => setSaveName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !isImeComposing(e)) saveProfile();
            }}
            aria-label="Profile name"
            placeholder="Profile name…"
            className={cn(
              'h-8 min-w-0 flex-1 rounded-md border border-edge bg-secondary px-2 text-ink outline-none placeholder:text-muted-foreground focus:border-[var(--focus-ring)]',
              chromeText.sm,
            )}
          />
          <button
            tabIndex={0}
            type="button"
            onClick={saveProfile}
            disabled={!saveName.trim()}
            className={cn(
              'inline-flex h-8 shrink-0 items-center gap-1 rounded-md bg-primary px-2.5 font-medium text-primary-foreground disabled:opacity-40',
              chromeText.sm,
            )}
          >
            <SaveIcon className="h-3 w-3" /> Save
          </button>
        </div>
      </div>
    </div>
  );
}
