/**
 * One interview session: its summary, join evidence, review decision, and room
 * controls. The four sections render together and hide with `hidden` so the
 * unsaved review stays mounted while the operator moves between tabs.
 */
import type { MouseEvent, ReactNode } from 'react';
import {
  ExternalLinkIcon,
  Link2Icon,
  Loader2Icon,
  LockIcon,
  LockOpenIcon,
  PowerIcon,
  PowerOffIcon,
  SaveIcon,
  UserRoundIcon,
  UsersIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '@linearbits/shared/ui/cn';
import { stampedTime } from '@admin/lib/format';
import type { ResourceRow } from '@admin/modules/data/resourceApi';
import { consoleChrome } from '@admin/shell/console';
import {
  btnCls,
  Field,
  inputCls,
  primaryBtnCls,
  UnsavedPill,
} from '@admin/shell/forms/adminFormUi';
import type { InterviewSessionPatch } from './interviewOpsApi';
import {
  RECOMMENDATIONS,
  asTrimmed,
  briefLabel,
  cell,
  durationLabel,
  parseJsonArray,
  pillTone,
  rubricSummary,
  timeCell,
} from './sessionFormat';

export type SessionDetailTab = 'summary' | 'participants' | 'review' | 'operations';

export type GuardedLink = (event: MouseEvent<HTMLAnchorElement>, to: string) => void;

export function sessionRowLink(id: string) {
  return `/admin/data?resource=interview_sessions&open=${encodeURIComponent(id)}`;
}

function accountLink(profileId: string) {
  return `/admin/users?open=${encodeURIComponent(profileId)}`;
}

function TabSection({
  id,
  active,
  children,
}: {
  id: SessionDetailTab;
  active: SessionDetailTab;
  children: ReactNode;
}) {
  return (
    <section
      id={`interview-detail-panel-${id}`}
      role="tabpanel"
      aria-labelledby={`interview-detail-tab-${id}`}
      hidden={active !== id}
      className="space-y-2"
    >
      {children}
    </section>
  );
}

export function SessionDetailPanel({
  detail,
  detailLoading,
  activeTab,
  canManage,
  canOpenDatabase,
  canOpenAccounts,
  participants,
  participantTotal,
  rosterFailed,
  onLoadMoreParticipants,
  notesDraft,
  onNotesChange,
  recommendationDraft,
  onRecommendationChange,
  reviewDirty,
  saving,
  onSaveReview,
  opBusy,
  onPatch,
  onRequestGuestLink,
  onRequestLifecycle,
  guardLink,
}: {
  detail: ResourceRow;
  detailLoading: boolean;
  activeTab: SessionDetailTab;
  canManage: boolean;
  /** The explorer and Accounts are other modules' grants; their links hide without them. */
  canOpenDatabase: boolean;
  canOpenAccounts: boolean;
  participants: ResourceRow[];
  participantTotal: number;
  rosterFailed: boolean;
  onLoadMoreParticipants: () => void;
  notesDraft: string;
  onNotesChange: (value: string) => void;
  recommendationDraft: string;
  onRecommendationChange: (value: string) => void;
  reviewDirty: boolean;
  saving: boolean;
  onSaveReview: () => void;
  opBusy: boolean;
  onPatch: (patch: InterviewSessionPatch, successMessage: string) => void;
  onRequestGuestLink: () => void;
  onRequestLifecycle: () => void;
  guardLink: GuardedLink;
}) {
  const id = cell(detail, 'id');
  const status = cell(detail, 'status');
  const ownerId = cell(detail, 'owner_profile_id');
  const sessionEnded = status.toLowerCase() === 'ended';
  const timelineBeats = parseJsonArray(detail.timeline).length;
  const questions = parseJsonArray(detail.questions).length;
  const guestLinkOn = detail.guest_link_enabled === true;
  const canvasLocked = detail.canvas_locked === true;
  const readOnlyNote = canManage ? null : (
    <p className="rounded-lg border border-[color:color-mix(in_srgb,var(--warn)_40%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] px-2.5 py-1.5 text-[11px] text-warn">
      Read-only access — Interview manage is required to save reviews or change a session.
    </p>
  );
  const summaryFields: [string, string][] = [
    ['Session', id],
    ['Title', cell(detail, 'title')],
    ['Owner', ownerId],
    ['Room', cell(detail, 'room_code')],
    ['Brief', briefLabel(detail.brief)],
    ['Questions', questions ? String(questions) : '—'],
    ['Rubric', rubricSummary(detail.rubric)],
    ['Timeline', timelineBeats ? `${timelineBeats} beats` : '—'],
    ['Guest link', guestLinkOn ? 'enabled' : 'disabled'],
    ['Canvas', canvasLocked ? 'locked' : 'editable'],
    ['Created', timeCell(detail, 'created_at')],
    ['Ended', timeCell(detail, 'ended_at')],
    ['Duration', durationLabel(cell(detail, 'created_at'), cell(detail, 'ended_at'))],
    ['Updated', timeCell(detail, 'updated_at')],
  ];

  return (
    <div className="space-y-2 text-xs" aria-busy={detailLoading}>
      <TabSection id="summary" active={activeTab}>
        <dl className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-2 gap-y-1 rounded-xl border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] p-3">
          {summaryFields.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-[11px] text-ink3">{label}</dt>
              <dd className="min-w-0 break-all font-mono text-[11px] text-ink2" title={value}>
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </TabSection>

      <TabSection id="participants" active={activeTab}>
        <p className={consoleChrome.metaLabel}>
          Participants
          {participantTotal > 0 ? ` (${participants.length} of ${participantTotal})` : ''}
        </p>
        {rosterFailed ? (
          <p className="text-xs text-bad" role="alert">
            Participant roster could not be loaded — join evidence is unknown.
          </p>
        ) : participants.length === 0 ? (
          <p className={consoleChrome.empty}>No join evidence recorded yet.</p>
        ) : (
          <ul className="space-y-1">
            {participants.map((row) => {
              const profileId = cell(row, 'profile_id');
              const displayName = asTrimmed(row.display_name);
              const admission = asTrimmed(row.admission_status);
              const lastSeen = cell(row, 'last_seen_at');
              return (
                <li
                  key={`${cell(row, 'session_id')}-${profileId}`}
                  className="flex flex-wrap items-center gap-2 rounded-lg border border-[color:color-mix(in_srgb,var(--border)_60%,transparent)] px-2 py-1.5"
                >
                  <UsersIcon className="h-3.5 w-3.5 shrink-0 text-ink3" aria-hidden="true" />
                  <span className="min-w-0 flex-[1_1_12rem]">
                    <span className="block truncate text-[11px] text-ink2" title={profileId}>
                      {displayName || profileId}
                    </span>
                    <span className="block truncate text-[10px] text-ink3">
                      {cell(row, 'role')}
                      {lastSeen !== '—' ? ` · seen ${stampedTime(lastSeen)}` : ''}
                    </span>
                  </span>
                  {admission ? (
                    <span
                      className={cn(
                        'shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
                        pillTone(admission),
                      )}
                    >
                      {admission}
                    </span>
                  ) : null}
                  {canOpenAccounts ? (
                    <Link
                      className={cn(btnCls, '!px-2')}
                      to={accountLink(profileId)}
                      aria-label={`Open participant ${profileId} in Accounts`}
                      onClick={(event) => guardLink(event, accountLink(profileId))}
                    >
                      <UserRoundIcon className="h-3 w-3" />
                    </Link>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
        {participants.length < participantTotal ? (
          // An audit of who was in the room cannot be drawn from a silently
          // truncated list.
          <button
            tabIndex={detailLoading ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={detailLoading}
            onClick={onLoadMoreParticipants}
          >
            Load more participants
          </button>
        ) : null}
      </TabSection>

      <TabSection id="review" active={activeTab}>
        {readOnlyNote}
        <Field label="Recommendation">
          <select
            className={inputCls}
            value={recommendationDraft}
            disabled={saving || !canManage}
            onChange={(event) => onRecommendationChange(event.target.value)}
          >
            {RECOMMENDATIONS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Reviewer notes">
          <textarea
            className={cn(inputCls, 'min-h-24')}
            value={notesDraft}
            disabled={saving || !canManage}
            onChange={(event) => onNotesChange(event.target.value)}
            placeholder="Operator notes for this session"
          />
        </Field>
        <div className="flex flex-wrap items-center gap-2">
          <button
            tabIndex={!canManage || !reviewDirty || saving ? -1 : 0}
            type="button"
            className={primaryBtnCls}
            disabled={!canManage || !reviewDirty || saving}
            onClick={onSaveReview}
          >
            {saving ? (
              <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <SaveIcon className="h-3.5 w-3.5" />
            )}
            Save review
          </button>
          {reviewDirty ? <UnsavedPill /> : null}
        </div>
      </TabSection>

      <TabSection id="operations" active={activeTab}>
        {readOnlyNote}
        <div className="flex flex-wrap gap-2">
          {/* Enabling opens the room to anyone holding the link, so it confirms;
              disabling is the safe direction and does not. */}
          <button
            tabIndex={opBusy || !canManage ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={opBusy || !canManage}
            onClick={() =>
              guestLinkOn
                ? onPatch({ guest_link_enabled: false }, 'Guest link disabled')
                : onRequestGuestLink()
            }
          >
            <Link2Icon className="h-3.5 w-3.5" />
            {guestLinkOn ? 'Disable guest link' : 'Enable guest link'}
          </button>
          <button
            tabIndex={opBusy || !canManage ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={opBusy || !canManage}
            onClick={() =>
              onPatch(
                { canvas_locked: !canvasLocked },
                canvasLocked ? 'Canvas unlocked' : 'Canvas locked',
              )
            }
          >
            {canvasLocked ? (
              <LockOpenIcon className="h-3.5 w-3.5" />
            ) : (
              <LockIcon className="h-3.5 w-3.5" />
            )}
            {canvasLocked ? 'Unlock canvas' : 'Lock canvas'}
          </button>
          {/* The server stamps ended_at on this transition, so a session whose
              host just closed the tab only gets a duration once it is ended here. */}
          <button
            tabIndex={opBusy || !canManage ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={opBusy || !canManage}
            onClick={onRequestLifecycle}
          >
            {sessionEnded ? (
              <PowerIcon className="h-3.5 w-3.5" />
            ) : (
              <PowerOffIcon className="h-3.5 w-3.5" />
            )}
            {sessionEnded ? 'Reopen session' : 'End session'}
          </button>
        </div>

        {canOpenDatabase || (canOpenAccounts && ownerId !== '—') ? (
          <>
            <p className={consoleChrome.metaLabel}>Data handoff</p>
            <div className="flex flex-wrap gap-2">
              {canOpenDatabase ? (
                <Link
                  className={btnCls}
                  to={sessionRowLink(id)}
                  onClick={(event) => guardLink(event, sessionRowLink(id))}
                >
                  <ExternalLinkIcon className="h-3.5 w-3.5" />
                  Session row
                </Link>
              ) : null}
              {canOpenAccounts && ownerId !== '—' ? (
                <Link
                  className={btnCls}
                  to={accountLink(ownerId)}
                  title="Open the session owner in the Accounts module"
                  onClick={(event) => guardLink(event, accountLink(ownerId))}
                >
                  <UserRoundIcon className="h-3.5 w-3.5" />
                  Accounts module
                </Link>
              ) : null}
            </div>
          </>
        ) : null}
      </TabSection>
    </div>
  );
}
