/**
 * App-entity node — a lesson, course, article, scene, glossary term… from the
 * app, live on the Ideas board. One kind for every entity type: the per-type
 * adapter (appEntities/) loads the card face lazily, names where it opens and
 * decides how it is gated. A locked entity shows its published label and the
 * standard lock, never its body; a removed one says so and keeps its notes.
 */
import { lazy, Suspense, useEffect, type CSSProperties } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  AppWindowIcon,
  CircleAlertIcon,
  ClipboardListIcon,
  Link2Icon,
  LogInIcon,
  NotebookPenIcon,
  PanelRightOpenIcon,
  PlayCircleIcon,
  RefreshCwIcon,
  ShieldCheckIcon,
  SparklesIcon,
  SquareArrowOutUpRightIcon,
} from 'lucide-react';
import { copyTextToClipboard } from '../interviewControls';
import type { IdeaNote } from './ideaBoardDocument';
import { IdeaNotesEditor } from './ideaCardNotesEditor';
import { useAppEntityAccess, type AppEntityAccess } from './appEntities/appEntityAccess';
import { appEntityRef } from './appEntities/appEntityRegistry';
import { humanizeId } from './appEntities/appEntityText';
import { peekAppEntity, refreshAppEntity, useAppEntity } from './appEntities/appEntityStore';
import type { AppEntityLoaded } from './appEntities/appEntityTypes';
import { AppLockedLine, AppThumb } from './IdeaAppCardParts';
import { openAppEntityPeek } from './IdeaAppEntityPeek';
import { SettingsRow, SettingsSwitch } from './IdeaSettingsControls';
import type { IdeaNodeAction, IdeaNodeBodyProps, IdeaNodeKindModule } from './ideaNodeTypes';
import './idea-node-app.css';
import { candidatePolicy } from './ideaBoardViewer';

const DojoProgressSyncMount = lazy(() => import('./appEntities/DojoProgressSyncMount'));

function openInNewTab(url: string): void {
  window.open(url, '_blank', 'noopener,noreferrer');
}

function appHref(note: Pick<IdeaNote, 'meta' | 'referenceId'>): string | null {
  const ref = appEntityRef(note);
  return ref ? ref.adapter.href(ref.id) : null;
}

/**
 * The entity's real name, for naming the card. A face the viewer may not read
 * can be a placeholder (a signed-out guest's "Study plan"), so only a readable
 * face — or a catalog item, whose title is public — names a card.
 */
function nameFrom(entity: AppEntityLoaded | null, access: AppEntityAccess): string {
  if (!entity || (!access.read && entity.gate.type !== 'catalog')) return '';
  return entity.view.title.slice(0, 100);
}

/**
 * A card added from a URL or the inbox starts with a placeholder title; the
 * first load names it once. A title someone typed is never overwritten, even
 * one typed while the card was still waiting: that ends the wait instead.
 * (The rename itself stays an undo step: `updateNote` has no untracked write.)
 */
function useAutoTitle(props: IdeaNodeBodyProps, title: string): void {
  const { note, board } = props;
  const pending = note.meta.autoTitle === true;
  // The registry's placeholder; any other title is someone's own.
  const renamed = pending && note.title !== humanizeId(note.referenceId);
  useEffect(() => {
    if (!pending || (!title && !renamed) || !board.canEdit) return;
    if (!renamed && note.title !== title) board.updateNote(note.id, { title });
    board.setNoteMeta(note.id, { autoTitle: null }, { untracked: true });
  }, [pending, renamed, title, board, note.id, note.title]);
}

function AppBody(props: IdeaNodeBodyProps) {
  const runtime = useAppRuntime();
  const { note, board, editing, far, onStage = true } = props;
  const ref = appEntityRef(note);
  // Off the visible board the face waits: a board of app cards loads what is in view.
  const state = useAppEntity(ref?.adapter.type ?? '', ref?.id ?? '', onStage);
  const entity = state.status === 'ready' ? state.entity : null;
  const access = useAppEntityAccess(entity?.gate ?? null);
  useAutoTitle(props, nameFrom(entity, access));
  if (editing && board.canEdit)
    return (
      <IdeaNotesEditor
        {...props}
        block="idea-app"
        label="Team notes"
        placeholder="Why it is here, what to take from it…"
      />
    );

  const view = entity?.view;
  const notes = note.body.trim();
  return (
    <div
      className="idea-app"
      data-testid={`idea-app-card-${ref?.adapter.type ?? 'unknown'}-${note.referenceId || note.id}`}
      data-state={state.status === 'ready' ? (access.read ? 'ready' : 'locked') : state.status}
      data-far={far || undefined}
      style={view?.accent ? ({ '--idea-app-accent': view.accent } as CSSProperties) : undefined}
    >
      {!ref ? (
        <p className="idea-app__empty">This card no longer points at anything in the app.</p>
      ) : state.status === 'loading' ? (
        <p className="idea-app__empty" role="status">
          Loading {ref.adapter.label.toLowerCase()}…
        </p>
      ) : state.status === 'missing' ? (
        <p className="idea-app__empty idea-app__problem" data-tone="missing" role="status">
          <CircleAlertIcon size={12} aria-hidden />
          <span>
            {ref.adapter.missingLine ??
              `This ${ref.adapter.label.toLowerCase()} is no longer in the app.`}
          </span>
        </p>
      ) : state.status === 'error' ? (
        <div className="idea-app__empty idea-app__problem" data-tone="error" role="alert">
          <CircleAlertIcon size={12} aria-hidden />
          <span>Could not load this {ref.adapter.label.toLowerCase()} just now.</span>
          <button
            tabIndex={0}
            type="button"
            className="idea-app__retry"
            onClick={(event) => {
              event.stopPropagation();
              void refreshAppEntity(ref.adapter.type, ref.id, runtime);
            }}
          >
            <RefreshCwIcon size={11} aria-hidden /> Try again
          </button>
        </div>
      ) : view ? (
        <>
          <div className="idea-app__head">
            {view.thumb && access.read && !far ? (
              <AppThumb src={view.thumb} alt={`${view.title} preview`} />
            ) : null}
            <div className="idea-app__head-text">
              {access.read && view.subtitle ? (
                <p className="idea-app__kicker">{view.subtitle}</p>
              ) : null}
              {access.read && view.blurb ? <p className="idea-app__blurb">{view.blurb}</p> : null}
            </div>
          </div>
          <AppLockedLine access={access} adapter={ref.adapter} />
          {!far && access.read && view.facts?.length ? (
            <ul className="idea-app__facts" aria-label="Key facts">
              {view.facts.slice(0, 4).map((fact) => (
                <li key={fact} className="idea-app__fact">
                  {fact}
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : null}
      {far ? null : notes ? (
        <p className="idea-app__notes">
          <NotebookPenIcon size={11} aria-hidden />
          <span>{notes}</span>
        </p>
      ) : null}
      {ref?.adapter.type === 'dojo' && onStage ? (
        <Suspense fallback={null}>
          <DojoProgressSyncMount />
        </Suspense>
      ) : null}
    </div>
  );
}

function AppBadge({ note, onStage = true }: IdeaNodeBodyProps) {
  const ref = appEntityRef(note);
  const state = useAppEntity(ref?.adapter.type ?? '', ref?.id ?? '', onStage);
  const access = useAppEntityAccess(state.status === 'ready' ? state.entity.gate : null);
  if (!ref) return null;
  return (
    <>
      <span className="idea-node__chip idea-app__type" title={ref.adapter.label}>
        {ref.adapter.label}
      </span>
      {access.reason ? (
        <span
          className={`idea-node__chip idea-app__lock idea-app__lock--${access.reason}`}
          title={
            access.reason === 'sign-in'
              ? 'Sign in to open'
              : access.reason === 'admin'
                ? 'Admin preview'
                : 'Part of Pro'
          }
        >
          {access.reason === 'sign-in' ? (
            <LogInIcon size={10} aria-label="Sign in to open" />
          ) : access.reason === 'admin' ? (
            <ShieldCheckIcon size={10} aria-label="Admin preview" />
          ) : (
            <SparklesIcon size={10} aria-label="Pro" />
          )}
        </span>
      ) : null}
    </>
  );
}

function appActions(props: IdeaNodeBodyProps): IdeaNodeAction[] {
  const { note, board, env, setEditing } = props;
  const ref = appEntityRef(note);
  // Scenes and the problem's game give the solution away: a candidate whose
  // host hides solutions gets the card, not the way into them.
  const walled =
    candidatePolicy(env).hideSolutions &&
    (ref?.adapter.type === 'scene' || ref?.adapter.type === 'dojo');
  const href = walled ? null : appHref(note);
  const label = ref?.adapter.label ?? 'Item';
  const title = note.title || label;
  const actions: IdeaNodeAction[] = [];
  if (ref?.adapter.open && !walled) {
    // Opens over the board (the Dojo dialog); the page link stays as a fallback.
    const open = ref.adapter.open;
    actions.push({
      id: 'open-here',
      label: `${ref.adapter.openLabel ?? 'Open'} ${label.toLowerCase()} here`,
      icon: PlayCircleIcon,
      group: 'app',
      primary: true,
      run: () => {
        if (!open(ref.id) && href) openInNewTab(href);
      },
    });
  }
  if (href) {
    actions.push({
      id: 'open-in-app',
      label: `Open ${label.toLowerCase()} in the app`,
      icon: SquareArrowOutUpRightIcon,
      group: 'app',
      primary: !ref?.adapter.open,
      run: () => openInNewTab(href),
    });
  }
  if (ref) {
    actions.push(
      {
        id: 'peek',
        label: 'Peek',
        icon: PanelRightOpenIcon,
        group: 'app',
        primary: true,
        run: () =>
          openAppEntityPeek(note.id, ref.adapter.type, ref.id, {
            canOpen: !walled,
            runtime: env.runtime,
          }),
      },
      {
        id: 'refresh',
        label: 'Refresh from the app',
        icon: RefreshCwIcon,
        group: 'app',
        run: () => {
          void refreshAppEntity(ref.adapter.type, ref.id, env.runtime).then(() => {
            const next = peekAppEntity(ref.adapter.type, ref.id, env.runtime);
            env.notify(
              next.status === 'ready'
                ? `Refreshed “${next.entity.view.title}”`
                : next.status === 'missing'
                  ? `That ${label.toLowerCase()} is no longer in the app`
                  : 'Could not refresh just now',
            );
          });
        },
      },
    );
  }
  actions.push(
    {
      id: 'notes',
      label: note.body.trim() ? 'Edit team notes' : 'Add team notes',
      icon: NotebookPenIcon,
      group: 'edit',
      primary: true,
      shortcut: 'Enter',
      disabled: !board.canEdit,
      run: () => setEditing(true),
    },
    {
      id: 'agenda',
      label: 'Add to agenda',
      icon: ClipboardListIcon,
      group: 'session',
      run: () =>
        env.sendToToolkit(
          { intents: [{ type: 'note', list: 'agenda', text: `${label}: ${title}` }] },
          'Added to the session agenda',
        ),
    },
  );
  if (href) {
    actions.push({
      id: 'copy-app-link',
      label: 'Copy link',
      icon: Link2Icon,
      group: 'share',
      run: () => {
        void copyTextToClipboard(new URL(href, window.location.origin).toString()).then((ok) =>
          env.notify(ok ? 'Link copied' : 'Could not reach the clipboard'),
        );
      },
    });
  }
  return actions;
}

function AppSettings({ note, board }: IdeaNodeBodyProps) {
  const ref = appEntityRef(note);
  const state = useAppEntity(ref?.adapter.type ?? '', ref?.id ?? '');
  const entity = state.status === 'ready' ? state.entity : null;
  const access = useAppEntityAccess(entity?.gate ?? null);
  const appTitle = nameFrom(entity, access);
  const pending = note.meta.autoTitle === true;
  const named = !!appTitle && note.title === appTitle;
  const label = ref?.adapter.label.toLowerCase() ?? 'item';
  return (
    <SettingsRow
      label="Name after the app"
      hint={
        !ref
          ? 'This card no longer points at anything in the app'
          : pending
            ? `Takes the ${label}’s title once it loads`
            : named
              ? `Named after the ${label}; rename the card to keep your own title`
              : appTitle
                ? `Use “${appTitle}”`
                : state.status === 'loading'
                  ? `Loading the ${label}…`
                  : state.status === 'ready'
                    ? `Only someone who can open the ${label} can name the card after it`
                    : `The ${label} could not be loaded`
      }
    >
      <SettingsSwitch
        label="Name after the app"
        checked={pending || named}
        disabled={!board.canEdit || !ref || (named && !pending) || (!pending && !appTitle)}
        onChange={(on) => {
          board.checkpoint();
          if (on && appTitle) {
            board.updateNote(note.id, { title: appTitle });
            if (pending) board.setNoteMeta(note.id, { autoTitle: null });
          } else {
            board.setNoteMeta(note.id, { autoTitle: on ? true : null });
          }
        }}
      />
    </SettingsRow>
  );
}

export const APP_NODE: IdeaNodeKindModule = {
  kind: 'app',
  label: 'From the app',
  icon: AppWindowIcon,
  size: { width: 300, height: 168 },
  minSize: { width: 210, height: 110 },
  Body: AppBody,
  Badge: AppBadge,
  Settings: AppSettings,
  actions: appActions,
  edit: 'inline',
  href: appHref,
  summary: (note, runtime) => {
    const ref = appEntityRef(note);
    if (!ref) return note.body.trim();
    const state = peekAppEntity(ref.adapter.type, ref.id, runtime);
    return [
      ref.adapter.label,
      // Summaries feed search and export: only an open entity's blurb, never a locked one.
      state.status === 'ready' && state.entity.gate.type === 'open' ? state.entity.view.blurb : '',
      note.body.trim() ? `Notes: ${note.body.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  },
  skin: (note) => (note.meta.entity === 'dojo' ? 'notebook' : undefined),
};
