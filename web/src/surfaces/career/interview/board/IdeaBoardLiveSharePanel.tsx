/**
 * "What do I share?" — the host's live-session controls, inside the board's
 * Share popover. Settings ride in the session envelope (only the host
 * publishes it) for interview and collab rooms alike; before going live they
 * are kept in this browser and applied when the next room starts. Every
 * change goes through `applyBoardShare`, as the transport's permissions do.
 * Sections that are not shared move to the host layer, so they never reach
 * the room's document.
 */
import { useEffect, useMemo, useState } from 'react';
import {
  EyeIcon,
  EyeOffIcon,
  LockIcon,
  MonitorUpIcon,
  MousePointer2Icon,
  NavigationIcon,
  ShieldCheckIcon,
  type LucideIcon,
} from 'lucide-react';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { TOOLKIT_CATALOG } from '../toolkit/toolkitCatalog';
import {
  GUEST_ACCESS_OPTIONS,
  GUEST_ACCESS_SELF,
  LOCK_FOR_VIEW_HINT,
  boardLockedFor,
  boardSharePolicyOf,
  readShareDefaults,
  type BoardSharePolicy,
} from './boardSharePolicy';
import {
  applyBoardShare,
  currentBoardShare,
  hostsBoardRoom,
  setBoardLock,
  setFollowMe,
} from './boardShareActions';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { setAudiencePreview, setScreenSafe, useBoardShareView } from './boardShareView';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

/**
 * A room that starts without settings takes the host's saved ones. Mounted
 * once per board (with the status banners), so it runs whether or not the
 * panel is open.
 */
export function useApplyShareDefaults(): void {
  const collab = useCanvasCollabOptional();
  const missing = hostsBoardRoom(collab) && !collab.session.interviewRuntime?.boardShare;
  useEffect(() => {
    // The defaults are not a choice made for this session: applied, not saved to it.
    if (missing) applyBoardShare(collab, {}, { persist: false });
    // Only when a room without settings appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missing]);
}

/** What a guest's own access means, in the guest's words. */
const GUEST_ACCESS_DETAIL: Record<BoardSharePolicy['guestAccess'], string> = {
  edit: 'You can change anything shared.',
  comment: 'You can add notes and comments, and change your own notes.',
  view: 'You can look and follow along; the host makes the changes.',
};

function Switch({
  checked,
  onChange,
  icon: Icon,
  label,
  hint,
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  icon: LucideIcon;
  label: string;
  hint: string;
  disabled?: boolean;
}) {
  return (
    <button
      tabIndex={disabled ? -1 : 0}
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      className="idea-chrome-switch-row"
      onClick={() => onChange(!checked)}
    >
      <Icon size={14} aria-hidden />
      <span className="idea-chrome-switch-row__text">
        <span>{label}</span>
        <small>{hint}</small>
      </span>
      <span className="idea-chrome-switch" aria-hidden />
    </button>
  );
}

const SHAREABLE_TOOLS = TOOLKIT_CATALOG.filter((tool) => tool.shared !== 'private');

type SectionGroup = { id: string; title: string; sections: IdeaBoardApi['sections'] };

/** Every section on the board, grouped by page when it has more than one. */
function sectionGroups(
  sections: IdeaBoardApi['sections'],
  pages: IdeaBoardApi['pages'] | undefined,
  pageOf: IdeaBoardApi['pageOf'] | undefined,
): SectionGroup[] {
  if (!pages || pages.length < 2 || !pageOf) return [{ id: '', title: '', sections }];
  return pages
    .map((page) => ({
      id: page.id,
      title: page.title || 'Untitled page',
      sections: sections.filter((section) => pageOf(section) === page.id),
    }))
    .filter((group) => group.sections.length);
}

export function IdeaBoardLiveSharePanel({ board }: { board: IdeaBoardApi }) {
  const runtime = useAppRuntime();
  const collab = useCanvasCollabOptional();
  const live = hostsBoardRoom(collab);
  const guest = !!collab?.isCollaborating && !collab.isHost;
  const view = useBoardShareView();
  const [draft, setDraft] = useState<BoardSharePolicy>(readShareDefaults);
  // The host's own choice: a lock overrides it for guests, never rewrites it.
  const policy = live ? currentBoardShare(collab) : draft;
  const locked = live && boardLockedFor(collab.session);
  const update = (patch: Parameters<typeof applyBoardShare>[1]) =>
    setDraft(applyBoardShare(collab, patch));
  const following = !!collab?.session.interviewRuntime?.hostFollow;
  // What this guest may do (a spectator only watches).
  const guestAccess =
    collab?.role === 'spectator' ? 'view' : boardSharePolicyOf(collab?.session).guestAccess;
  // Whole board: every page's cards and sections.
  const allNotes = board.allNotes ?? board.notes;
  const allSections = board.allSections ?? board.sections;
  const local = useMemo(() => allNotes.filter((note) => note.visibility), [allNotes]);
  const privateCount = local.filter((note) => note.visibility === 'private').length;
  const hostCount = local.length - privateCount;
  const groups = useMemo(
    () => sectionGroups(allSections, board.pages, board.pageOf),
    [allSections, board.pages, board.pageOf],
  );
  const guests = live ? collab.players.filter((peer) => peer.role !== 'host').length : 0;

  if (guest) {
    const lockedForMe = guestAccess === 'view' && boardLockedFor(collab?.session);
    return (
      <section className="idea-share-live" aria-label="This session">
        <div className="idea-share-live__head">
          <strong>{lockedForMe ? 'Board locked' : GUEST_ACCESS_SELF[guestAccess]}</strong>
        </div>
        <p className="idea-share-live__note">
          {lockedForMe
            ? 'The host locked the board. You can look and follow along until they unlock it.'
            : GUEST_ACCESS_DETAIL[guestAccess]}
        </p>
        <p className="idea-share-live__note">
          <LockIcon size={12} aria-hidden /> Cards you mark private stay on this device. The host
          decides what else is shared.
        </p>
        <Switch
          checked={view.screenSafe}
          onChange={(on) => setScreenSafe(on, runtime)}
          icon={MonitorUpIcon}
          label="Screen-share safe"
          hint="Hide private cards on this screen"
        />
      </section>
    );
  }

  return (
    <section className="idea-share-live" aria-label="Live session sharing">
      <div className="idea-share-live__head">
        <strong>Live session</strong>
        <span data-live={live || undefined}>
          {live
            ? `Live · ${guests} ${guests === 1 ? 'guest' : 'guests'}`
            : 'Applies to your next room'}
        </span>
      </div>
      <fieldset className="idea-chrome-field">
        <legend>Guests can</legend>
        <div className="idea-chrome-chips" role="radiogroup" aria-label="Guests can">
          {GUEST_ACCESS_OPTIONS.map((option) => (
            <button
              tabIndex={0}
              key={option.id}
              type="button"
              role="radio"
              aria-checked={policy.guestAccess === option.id}
              aria-pressed={policy.guestAccess === option.id}
              title={option.hint}
              className="idea-chrome-chip"
              onClick={() => update({ guestAccess: option.id })}
            >
              {option.label}
            </button>
          ))}
        </div>
        <Switch
          checked={locked}
          disabled={!live}
          onChange={(on) => setBoardLock(collab, on, runtime)}
          icon={LockIcon}
          label="Lock the board"
          hint={
            locked
              ? 'Guests only look until you unlock it, then they get this again'
              : LOCK_FOR_VIEW_HINT
          }
        />
      </fieldset>
      <div className="idea-chrome-field" role="group" aria-label="Presence">
        <Switch
          checked={policy.presence}
          onChange={(presence) => update({ presence })}
          icon={MousePointer2Icon}
          label="Cursors and presence"
          hint={policy.presence ? 'Everyone sees where others point' : 'No cursors are sent'}
        />
        <Switch
          checked={following}
          disabled={!live}
          onChange={(on) => setFollowMe(collab, on, runtime)}
          icon={NavigationIcon}
          label="Follow me"
          hint="Guests' view follows yours"
        />
        <Switch
          checked={policy.hideInterviewCards}
          onChange={(hideInterviewCards) => update({ hideInterviewCards })}
          icon={ShieldCheckIcon}
          label="Interviewer cards stay with you"
          hint={
            policy.hideInterviewCards
              ? 'Scorecard, questions and notes never reach guests'
              : 'They sync to the room (still hidden in candidates’ view)'
          }
        />
      </div>
      {allSections.length ? (
        <fieldset className="idea-chrome-field">
          <legend>Sections shared</legend>
          {groups.map((group) => (
            <ul
              key={group.id}
              className="idea-share-live__sections"
              aria-label={group.title || undefined}
            >
              {group.title ? (
                <li aria-hidden>
                  <small>{group.title}</small>
                </li>
              ) : null}
              {group.sections.map((section) => {
                const shared = !section.visibility;
                return (
                  <li key={section.id}>
                    <span title={section.title}>{section.title || 'Untitled section'}</span>
                    <button
                      tabIndex={!board.canEdit ? -1 : 0}
                      type="button"
                      className="idea-chrome-chip"
                      aria-pressed={shared}
                      disabled={!board.canEdit}
                      aria-label={`${section.title || 'Untitled section'}: ${shared ? 'shared' : 'host only'}`}
                      onClick={() =>
                        board.setVisibility({ sections: [section.id] }, shared ? 'host' : 'shared')
                      }
                    >
                      {shared ? (
                        <EyeIcon size={12} aria-hidden />
                      ) : (
                        <EyeOffIcon size={12} aria-hidden />
                      )}
                      {shared ? 'Shared' : 'Host only'}
                    </button>
                  </li>
                );
              })}
            </ul>
          ))}
        </fieldset>
      ) : null}
      <fieldset className="idea-chrome-field">
        <legend>Tools guests see</legend>
        <div className="idea-chrome-chips">
          {SHAREABLE_TOOLS.map((tool) => {
            const shown = !policy.hiddenTools.includes(tool.id);
            return (
              <button
                tabIndex={0}
                key={tool.id}
                type="button"
                className="idea-chrome-chip"
                aria-pressed={shown}
                onClick={() =>
                  update({
                    hiddenTools: shown
                      ? [...policy.hiddenTools, tool.id]
                      : policy.hiddenTools.filter((id) => id !== tool.id),
                  })
                }
              >
                {tool.title}
              </button>
            );
          })}
        </div>
      </fieldset>
      <p className="idea-share-live__note">
        <LockIcon size={12} aria-hidden />
        {local.length
          ? `${privateCount} private and ${hostCount} host-only ${local.length === 1 ? 'card stays' : 'cards stay'} on this device${board.pages && board.pages.length > 1 ? ', across every page' : ''}.`
          : 'Mark cards private from their ⋯ menu to keep them on this device.'}
      </p>
      <div className="idea-chrome-field" role="group" aria-label="This screen">
        <Switch
          checked={view.audiencePreview}
          onChange={(on) => setAudiencePreview(on, runtime)}
          icon={EyeIcon}
          label="Audience view"
          hint="See exactly what guests see"
        />
        <Switch
          checked={view.screenSafe}
          onChange={(on) => setScreenSafe(on, runtime)}
          icon={MonitorUpIcon}
          label="Screen-share safe"
          hint="Hide private cards, scorecards and notifications here"
        />
      </div>
    </section>
  );
}
