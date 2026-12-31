import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BriefcaseBusinessIcon, CheckCircle2Icon, Loader2Icon } from 'lucide-react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  listActiveJobApplicationsForDebrief,
  saveInterviewDebriefToApplication,
  type ActiveJobApplicationOption,
  type SavePrepFromSessionInput,
} from '@/platform/api/interviewDebriefSyncApi';
import {
  DialogShortcutHint,
  PillChoiceGroup,
  QuickFillChips,
  useDialogSubmitShortcut,
} from '@linearbits/design/ui/DialogStudio';
import { ConsoleDialog } from './overlays';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';

/**
 * Syncs a live `/interviews` debrief or candidate summary directly into a
 * tracked Jobs application's Interview Prep dossier & checklist (#18).
 */
export function SaveDebriefToJobDialog({
  open,
  onClose,
  sessionId,
  defaultTopic = '',
  defaultFeedback = '',
  defaultScore = null,
  defaultDurationMinutes = 0,
  boardSummary = '',
}: {
  open: boolean;
  onClose: () => void;
  sessionId?: string | null;
  defaultTopic?: string;
  defaultFeedback?: string;
  defaultScore?: number | null;
  defaultDurationMinutes?: number;
  boardSummary?: string;
}) {
  const runtime = useAppRuntime();
  const [apps, setApps] = useState<ActiveJobApplicationOption[]>([]);
  const [applicationId, setApplicationId] = useState('');
  const [roundName, setRoundName] = useState('System Design Mock');
  const [roundType, setRoundType] =
    useState<SavePrepFromSessionInput['roundType']>('system_design');
  const [feedback, setFeedback] = useState(defaultFeedback);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedAppLabel, setSavedAppLabel] = useState<string | null>(null);
  // Seeds the notes when the dialog opens. The summary it is built from can
  // change while the dialog is open, and that must not wipe what was typed.
  const defaultFeedbackRef = useRef(defaultFeedback);
  defaultFeedbackRef.current = defaultFeedback;

  const appsQuery = useQuery(
    {
      queryKey: ['account', 'active-job-applications-for-debrief'],
      enabled: open,
      staleTime: 0,
      queryFn: async () => {
        const res = await listActiveJobApplicationsForDebrief();
        if (!res.ok) throw new Error(res.error || 'Could not load tracked job applications.');
        return res.data ?? [];
      },
    },
    runtime.queryClient,
  );
  const loading = open && appsQuery.isFetching;

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSavedAppLabel(null);
    setFeedback(defaultFeedbackRef.current);
  }, [open]);

  useEffect(() => {
    if (!open || appsQuery.isFetching) return;
    if (appsQuery.isError) {
      setError(
        appsQuery.error instanceof Error
          ? appsQuery.error.message
          : 'Could not load tracked job applications.',
      );
      return;
    }
    if (!appsQuery.data) return;
    const list = appsQuery.data;
    setApps(list);
    // An application picked on an earlier open may since be closed out of the list.
    setApplicationId((prev) => (list.some((app) => app.id === prev) ? prev : (list[0]?.id ?? '')));
  }, [
    open,
    appsQuery.data,
    appsQuery.dataUpdatedAt,
    appsQuery.error,
    appsQuery.isError,
    appsQuery.isFetching,
  ]);

  const handleSave = async () => {
    if (!applicationId || saving) return;
    setSaving(true);
    setError(null);
    const res = await saveInterviewDebriefToApplication(applicationId, {
      ...(sessionId ? { sessionId } : {}),
      mode: 'mock_interview',
      topic: defaultTopic || roundName,
      roundName: roundName.trim() || 'Interview Round',
      roundType,
      ...(typeof defaultScore === 'number' ? { score: defaultScore } : {}),
      feedback: feedback.trim(),
      boardSummary,
      durationMinutes: defaultDurationMinutes,
    });
    setSaving(false);
    if (!res.ok) {
      setError(res.error || 'Failed to sync debrief to application.');
      return;
    }
    const chosen = apps.find((a) => a.id === applicationId);
    setSavedAppLabel(chosen ? `${chosen.jobCompany} — ${chosen.jobTitle}` : 'application');
  };

  const handleSubmitShortcut = useDialogSubmitShortcut(
    () => {
      if (open && !savedAppLabel && !saving && applicationId && !loading) void handleSave();
    },
    { disabled: !open || saving || !applicationId || loading },
  );

  if (!open) return null;

  return (
    <ConsoleDialog
      open={open}
      onClose={onClose}
      icon={BriefcaseBusinessIcon}
      title="Save debrief to Job Tracker"
      description="Attach this interview debrief, rubric notes, and follow-up checklist to an active application."
      footer={
        <div className="flex w-full items-center justify-end gap-2">
          {!savedAppLabel ? <DialogShortcutHint className="me-auto" /> : null}
          <button
            tabIndex={0}
            type="button"
            onClick={onClose}
            className={cn(
              'inline-flex h-8 items-center rounded-theme border border-border bg-secondary px-3 font-medium text-ink2',
              chromeText.xs,
            )}
          >
            {savedAppLabel ? 'Close' : 'Cancel'}
          </button>
          {!savedAppLabel ? (
            <button
              tabIndex={saving || !applicationId || loading ? -1 : 0}
              type="button"
              disabled={saving || !applicationId || loading}
              onClick={() => void handleSave()}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-theme bg-primary px-3.5 font-semibold text-primary-foreground disabled:opacity-60',
                chromeText.xs,
              )}
            >
              {saving ? <Loader2Icon className="h-3.5 w-3.5 animate-spin" aria-hidden /> : null}
              Save debrief
            </button>
          ) : null}
        </div>
      }
    >
      <div className="flex flex-col gap-3" onKeyDown={handleSubmitShortcut}>
        {loading ? (
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2Icon className="h-3.5 w-3.5 animate-spin" aria-hidden />
            Loading your tracked job applications…
          </p>
        ) : savedAppLabel ? (
          <p
            role="status"
            className="flex items-center gap-2 rounded-theme bg-good/10 p-3 text-xs font-medium text-good"
          >
            <CheckCircle2Icon className="h-4 w-4 shrink-0" aria-hidden />
            Saved interview debrief &amp; prep checklist to {savedAppLabel}.
          </p>
        ) : apps.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No active job applications found yet. Track a job in Jobs Hub first to attach debriefs.
          </p>
        ) : (
          <>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium text-ink">Target application</span>
              <select
                aria-label="Target job application"
                value={applicationId}
                onChange={(e) => setApplicationId(e.target.value)}
                className="h-8 rounded-theme border border-border bg-panel px-2 text-ink"
              >
                {apps.map((app) => (
                  <option key={app.id} value={app.id}>
                    {app.jobCompany} — {app.jobTitle} ({app.status})
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-col gap-3 text-xs">
              <div className="flex flex-col gap-1.5">
                <label className="flex flex-col gap-1">
                  <span className="font-medium text-ink">Round name</span>
                  <input
                    type="text"
                    value={roundName}
                    onChange={(e) => setRoundName(e.target.value)}
                    className="h-8 rounded-theme border border-border bg-panel px-2 text-ink"
                  />
                </label>
                <QuickFillChips
                  label="Quick round names"
                  activeValue={roundName}
                  onPick={setRoundName}
                  options={[
                    { label: 'System Design Mock', value: 'System Design Mock' },
                    { label: 'Coding Screen', value: 'Coding Screen' },
                    { label: 'Hiring Manager', value: 'Hiring Manager' },
                    { label: 'Final Loop', value: 'Final Loop' },
                  ]}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <span className="font-medium text-ink">Round type</span>
                <PillChoiceGroup
                  aria-label="Round type"
                  value={roundType}
                  onChange={(value) => setRoundType(value as SavePrepFromSessionInput['roundType'])}
                  options={[
                    { value: 'system_design', label: 'System Design' },
                    { value: 'technical', label: 'Technical' },
                    { value: 'behavioral', label: 'Behavioral' },
                    { value: 'hiring_manager', label: 'Hiring Mgr' },
                    { value: 'recruiter', label: 'Recruiter' },
                    { value: 'onsite', label: 'Onsite' },
                    { value: 'final', label: 'Final' },
                    { value: 'other', label: 'Other' },
                  ]}
                />
              </div>
            </div>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium text-ink">Debrief notes &amp; takeaways</span>
              <textarea
                rows={3}
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder="Key rubric takeaways, bottlenecks covered, and follow-up drills..."
                className="rounded-theme border border-border bg-panel px-2 py-1.5 text-ink"
              />
            </label>
          </>
        )}
        {error ? (
          <p role="alert" className="text-xs text-bad">
            {error}
          </p>
        ) : null}
      </div>
    </ConsoleDialog>
  );
}
