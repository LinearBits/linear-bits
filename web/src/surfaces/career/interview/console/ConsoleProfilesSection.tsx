import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ChangeEvent,
} from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { DownloadIcon, SaveIcon, UploadIcon } from 'lucide-react';
import type { TemplateDefinition } from '@linearbits/shared/templates';
import { TemplateGallery } from '@linearbits/shared/templates/ui';
import { useToast } from '@linearbits/shared/ui/toast';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { currentAccountSession, subscribeAccountSession } from '@/lib/session/accountSession';
import { useTemplateGalleryActions, useTemplateLibrary } from '@/lib/templates';
import { getConsoleConfig } from './consoleConfig';
import {
  PROFILE_DEFINITIONS,
  PROFILE_SURFACE,
  applyTemplate,
  deleteTemplate,
  exportTemplateJson,
  getTemplate,
  importTemplateJson,
  listLocalProfiles,
  moveLocalProfiles,
  profileFileName,
  saveTemplate,
  type ConsoleTemplate,
  type ProfilePayload,
} from './consoleTemplates';
import { findRubricTemplate } from './logic/rubricLibrary';
import { ProfileEditorDialog, type ProfileDraft } from './ProfileEditorDialog';
import { getStudioState } from './studioStore';
import { getPrepDraft } from '@/store/interview/prepDraftStore';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { newId } from './interviewDomain';
import { downloadBlob } from '@/lib/utils/downloadBlob';

type ProfileNotice = { tone: 'success' | 'error'; text: string };

const FOCUS_LABEL = { coding: 'coding', 'system-design': 'design', behavioral: 'behavioral' };

const readAccountId = () => currentAccountSession().accountId;

function ProfilePreview({ payload }: { readonly payload: ProfilePayload }) {
  const sets = (part: 'scorecard' | 'plan') => !payload.parts || payload.parts.includes(part);
  return (
    <span className="flex flex-col gap-0.5 text-[12px] text-ink3">
      {sets('plan') ? (
        <span>
          {payload.durationMinutes} min · {payload.focus.map((id) => FOCUS_LABEL[id]).join(', ')}
        </span>
      ) : null}
      {sets('scorecard') ? (
        <span>{findRubricTemplate(payload.config.rubricTemplateId).label}</span>
      ) : null}
    </span>
  );
}

export function ProfilesSection() {
  const runtime = useAppRuntime();
  const { push } = useToast();
  const collab = useCanvasCollabOptional();
  const liveRoom =
    collab?.isCollaborating && collab.session.kind === 'interview' ? collab.room : null;
  const view = useTemplateLibrary<ProfilePayload>('learn', PROFILE_SURFACE, PROFILE_DEFINITIONS);
  const gallery = useTemplateGalleryActions(view);
  const accountId = useSyncExternalStore(subscribeAccountSession, readAccountId);
  // Profiles kept only on this device have no store to subscribe to.
  const [localVersion, setLocalVersion] = useState(0);
  const refreshLocal = useCallback(() => setLocalVersion((value) => value + 1), []);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ profile: ProfileDraft; isNew: boolean } | null>(null);
  const [notice, setNotice] = useState<ProfileNotice | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    moveLocalProfiles();
    refreshLocal();
  }, [accountId, refreshLocal]);

  const local = useMemo(
    () =>
      listLocalProfiles().map((profile): TemplateDefinition<ProfilePayload> => {
        const { id, name, description, layout, config, durationMinutes, focus, parts } = profile;
        return {
          id,
          title: name,
          when: description,
          payload: { layout, config, durationMinutes, focus, ...(parts ? { parts } : {}) },
        };
      }),
    // The stores behind the list: the library joins or drops a profile, or this device does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [localVersion, view],
  );
  const templates = useMemo(() => [...local, ...view.templates], [local, view.templates]);
  const savedIds = useMemo(
    () => new Set([...gallery.savedIds, ...local.map((item) => item.id)]),
    [gallery.savedIds, local],
  );
  const selected = profileId ? getTemplate(profileId) : undefined;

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

  const captureCurrent = () => {
    const { launchConfig, launchRoom, layoutPrefs } = getStudioState(runtime);
    const launch =
      liveRoom && launchConfig && (!launchRoom || launchRoom === liveRoom) ? launchConfig : null;
    const draft = getPrepDraft(runtime);
    return {
      layout: layoutPrefs,
      config: getConsoleConfig(runtime),
      durationMinutes: launch?.brief.durationMinutes ?? draft.durationMinutes,
      focus: launch?.brief.focus ?? draft.focus,
    };
  };

  const applyProfile = (id: string) => {
    const profile = getTemplate(id);
    if (!profile) return;
    applyTemplate(profile, runtime);
    view.library.markUsed(id);
    setProfileId(id);
    flash({ tone: 'success', text: `Applied "${profile.name}". ${whatChanged(profile)}` });
  };

  const saveProfile = (profile: ProfileDraft) => {
    const saved = saveTemplate(profile);
    refreshLocal();
    setProfileId(saved.id);
    flash({ tone: 'success', text: `Saved "${saved.name}".` });
  };

  const deleteProfile = (template: TemplateDefinition<ProfilePayload>) => {
    const undo = deleteTemplate(template.id);
    refreshLocal();
    if (profileId === template.id) setProfileId(null);
    push(`Deleted “${template.title}”`, 'info', {
      label: 'Undo',
      onClick: () => {
        undo();
        refreshLocal();
      },
    });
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
      setProfileId(result.template.id);
      flash({ tone: 'success', text: `Imported "${result.template.name}".` });
    } else {
      flash({ tone: 'error', text: result.error });
    }
  };

  const actionCls = cn(
    'inline-flex h-8 items-center justify-center gap-1 rounded-md border border-edge bg-secondary px-2 text-ink2 transition-colors hover:text-ink disabled:opacity-40 pointer-coarse:h-11',
    chromeText.xs,
  );

  return (
    <div className="space-y-2.5">
      <p className={cn('text-muted-foreground', chromeText.xs)}>
        Pick a profile to set features, scorecard, length and focus in one go. Your own profiles
        follow your account.
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          tabIndex={0}
          type="button"
          onClick={() =>
            setEditing({
              isNew: true,
              profile: { id: newId('tpl'), name: '', ...captureCurrent() },
            })
          }
          className={cn(
            'inline-flex h-8 items-center gap-1 rounded-md bg-primary px-2.5 font-medium text-primary-foreground pointer-coarse:h-11',
            chromeText.xs,
          )}
        >
          <SaveIcon className="h-3 w-3" aria-hidden /> Save this setup
        </button>
        <button
          tabIndex={0}
          type="button"
          onClick={() => fileRef.current?.click()}
          className={actionCls}
        >
          <UploadIcon className="h-3 w-3" aria-hidden /> Import file
        </button>
        <button
          tabIndex={!selected ? -1 : 0}
          type="button"
          onClick={exportSelected}
          disabled={!selected}
          title={selected ? `Export "${selected.name}"` : 'Pick a profile first'}
          className={actionCls}
        >
          <DownloadIcon className="h-3 w-3" aria-hidden /> Export file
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
      {notice ? (
        <p
          role="status"
          className={cn(notice.tone === 'success' ? 'text-good' : 'text-bad', chromeText.xs)}
        >
          {notice.text}
        </p>
      ) : null}
      <TemplateGallery
        {...gallery}
        templates={templates}
        savedIds={savedIds}
        activeId={profileId}
        onPick={(template) => applyProfile(template.id)}
        onEdit={(template) => {
          const profile = getTemplate(template.id);
          if (profile) setEditing({ isNew: false, profile });
        }}
        onDelete={deleteProfile}
        searchLabel="Search profiles"
        searchPlaceholder="Search profiles"
        renderPreview={({ payload }) => <ProfilePreview payload={payload} />}
      />
      {editing ? (
        <ProfileEditorDialog
          profile={editing.profile}
          isNew={editing.isNew}
          captureCurrent={captureCurrent}
          onSave={saveProfile}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </div>
  );
}

function whatChanged({ parts }: ConsoleTemplate): string {
  if (!parts) return 'Features, scorecard, length and focus are set.';
  const names = { features: 'Features', scorecard: 'Scorecard', plan: 'Length and focus' };
  return `Set: ${parts.map((part) => names[part].toLowerCase()).join(', ')}.`;
}
