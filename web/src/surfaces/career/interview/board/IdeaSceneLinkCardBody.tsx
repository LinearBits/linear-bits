/**
 * Scene Link Card — one Scene Book spread (a problem's illustrated memory
 * scene) on the board: its title, topic, art and an optional recall cue.
 *
 * The scene comes from the Scene Book through the app-entity scene adapter
 * (lazy, cached, gated like its problem), first when the card is seen up
 * close. The chosen scene and the cue are settings (one undo step each).
 */
import { memo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  BrainIcon,
  KeyRoundIcon,
  LogInIcon,
  RefreshCwIcon,
  SearchIcon,
  SparklesIcon,
} from 'lucide-react';
import { lockedLine, useAppEntityAccess } from './appEntities/appEntityAccess';
import { refreshAppEntity, useAppEntity } from './appEntities/appEntityStore';
import type { AppEntityHit } from './appEntities/appEntityTypes';
import { sceneAdapter } from './appEntities/sceneAdapter';
import { AlgoButton, AlgoEmpty, AlgoFar, AlgoInput, commitMeta } from './ideaAlgorithmKit';
import type { IdeaNote } from './ideaBoardDocument';
import { focusCard } from './ideaCardBodyKit';
import type { IdeaNodeBodyProps, IdeaNodeKindModule } from './ideaNodeTypes';
import { SettingsRow, SettingsText } from './IdeaSettingsControls';

const SEARCH_LIMIT = 8;
const CUE_LIMIT = 200;

function readSceneId(note: Pick<IdeaNote, 'meta'>): string {
  return typeof note.meta.sceneId === 'string' ? note.meta.sceneId.trim() : '';
}

function readCue(note: Pick<IdeaNote, 'meta'>): string {
  return typeof note.meta.sceneCue === 'string' ? note.meta.sceneCue.slice(0, CUE_LIMIT) : '';
}

function chooseScene(
  { board, note }: Pick<IdeaNodeBodyProps, 'board' | 'note'>,
  hit: AppEntityHit,
) {
  commitMeta(board, note.id, { sceneId: hit.id });
  if (board.canEdit && !note.title.trim()) board.updateNote(note.id, { title: hit.title });
}

/** Scene Book search, as you type (stale answers are dropped). */
function useSceneSearch(query: string, enabled: boolean) {
  const runtime = useAppRuntime();
  const searchQuery = useQuery<AppEntityHit[]>(
    {
      queryKey: ['idea-scene-search', query],
      enabled,
      staleTime: 0,
      queryFn: () => sceneAdapter.search(query, SEARCH_LIMIT),
    },
    runtime.queryClient,
  );
  if (!enabled) return { status: 'idle' as const };
  if (searchQuery.isPending || searchQuery.isFetching) return { status: 'loading' as const };
  if (searchQuery.isError) return { status: 'error' as const };
  return { status: 'ready' as const, hits: searchQuery.data ?? [] };
}

function ScenePicker(props: IdeaNodeBodyProps & { onDone?: (() => void) | undefined }) {
  const [query, setQuery] = useState('');
  const results = useSceneSearch(query, true);
  return (
    <div className="idea-scene__picker">
      <label className="idea-algo__search">
        <SearchIcon size={11} aria-hidden />
        <input
          type="search"
          aria-label="Search the Scene Book"
          placeholder="Search scenes…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Escape' || event.nativeEvent.isComposing) return;
            // First Escape clears the search; the next closes the picker (when
            // there is a scene to go back to) and hands the keyboard to the card.
            // With nothing to clear or close it carries on (Settings closes).
            if (!query && !props.onDone) {
              focusCard(event.currentTarget);
              return;
            }
            event.preventDefault();
            event.stopPropagation();
            if (query) {
              setQuery('');
              return;
            }
            focusCard(event.currentTarget);
            props.onDone?.();
          }}
        />
      </label>
      {results.status === 'loading' || results.status === 'idle' ? (
        <p className="idea-algo__foot" role="status">
          Searching the Scene Book…
        </p>
      ) : results.status === 'error' ? (
        <p className="idea-algo__foot" role="alert" data-tone="bad">
          The Scene Book did not load. Check your connection and search again.
        </p>
      ) : results.hits.length === 0 ? (
        <p className="idea-algo__foot" role="status">
          No scene matches that search.
        </p>
      ) : (
        <ul className="idea-algo__list idea-algo__scroll" aria-label="Scenes">
          {results.hits.map((hit) => (
            <li key={hit.id}>
              <button
                tabIndex={0}
                type="button"
                className="idea-scene__hit"
                onClick={(event) => {
                  chooseScene(props, hit);
                  if (props.onDone) {
                    focusCard(event.currentTarget);
                    props.onDone();
                  }
                }}
              >
                <strong>{hit.title}</strong>
                {hit.detail ? <span>{hit.detail}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      )}
      {props.onDone ? <AlgoButton onClick={props.onDone}>Cancel</AlgoButton> : null}
    </div>
  );
}

const IdeaSceneLinkCardBody = memo(function IdeaSceneLinkCardBody(props: IdeaNodeBodyProps) {
  const runtime = useAppRuntime();
  const { note, board, far, onStage = true } = props;
  const sceneId = readSceneId(note);
  // Load the Scene Book once the card is first seen up close, then keep it.
  const visible = !far && onStage;
  const [seen, setSeen] = useState(visible);
  if (visible && !seen) setSeen(true);
  const state = useAppEntity(sceneId && seen ? 'scene' : '', sceneId && seen ? sceneId : '');
  const entity = state.status === 'ready' ? state.entity : null;
  const access = useAppEntityAccess(entity?.gate ?? null);
  const [picking, setPicking] = useState(false);
  const canEdit = board.canEdit;
  const cue = readCue(note);

  if (far || !seen) {
    return (
      <AlgoFar
        icon={BrainIcon}
        title={entity?.view.title ?? (sceneId ? 'Scene' : 'No scene')}
        detail={entity?.view.subtitle}
      />
    );
  }

  if (!sceneId || picking) {
    return (
      <div className="idea-algo idea-scene">
        {canEdit ? (
          <ScenePicker {...props} onDone={sceneId ? () => setPicking(false) : undefined} />
        ) : (
          <AlgoEmpty>No scene chosen yet.</AlgoEmpty>
        )}
      </div>
    );
  }

  const view = entity?.view;
  return (
    <div className="idea-algo idea-scene" aria-busy={state.status === 'loading' || undefined}>
      {state.status === 'loading' ? (
        <p className="idea-algo__foot" role="status">
          Loading the scene…
        </p>
      ) : state.status === 'error' ? (
        <AlgoEmpty
          action={
            <AlgoButton
              icon={RefreshCwIcon}
              onClick={() => void refreshAppEntity('scene', sceneId, runtime)}
            >
              Try again
            </AlgoButton>
          }
        >
          The scene did not load.
        </AlgoEmpty>
      ) : state.status === 'missing' ? (
        <AlgoEmpty
          action={
            canEdit ? (
              <AlgoButton icon={SearchIcon} onClick={() => setPicking(true)}>
                Choose another scene
              </AlgoButton>
            ) : null
          }
        >
          This scene is no longer in the Scene Book.
        </AlgoEmpty>
      ) : view ? (
        <section className="idea-algo__panel idea-scene__face" aria-label={view.title}>
          {view.thumb && access.read ? (
            <img
              className="idea-scene__thumb"
              src={view.thumb}
              alt=""
              loading="lazy"
              decoding="async"
              draggable={false}
            />
          ) : null}
          <div className="idea-scene__text">
            {view.subtitle ? <span className="idea-algo__kicker">{view.subtitle}</span> : null}
            <strong className="idea-scene__title">{view.title}</strong>
            {view.facts?.length ? (
              <ul className="idea-algo__chips" aria-label="Facts">
                {view.facts.map((fact) => (
                  <li key={fact} className="idea-algo__chip">
                    {fact}
                  </li>
                ))}
              </ul>
            ) : null}
            {access.read ? (
              view.blurb ? (
                <p className="idea-algo__muted">{view.blurb}</p>
              ) : null
            ) : access.reason ? (
              <p className="idea-algo__foot" data-tone="warn">
                {access.reason === 'sign-in' ? (
                  <LogInIcon size={11} aria-hidden />
                ) : (
                  <SparklesIcon size={11} aria-hidden />
                )}{' '}
                {lockedLine(access.reason, sceneAdapter.label, access.pending)}
              </p>
            ) : null}
          </div>
        </section>
      ) : null}

      <div className="idea-scene__cue">
        <KeyRoundIcon size={11} aria-hidden className="idea-algo__ink" />
        {canEdit ? (
          <AlgoInput
            label="Recall cue"
            value={cue}
            placeholder="Your recall cue for this scene…"
            maxLength={CUE_LIMIT}
            onCommit={(next) => commitMeta(board, note.id, { sceneCue: next.trim() || null })}
          />
        ) : (
          <span>{cue || <span className="idea-algo__muted">No recall cue yet.</span>}</span>
        )}
      </div>

      {canEdit ? (
        <div className="idea-algo__bar idea-algo__bar--foot">
          <AlgoButton icon={SearchIcon} onClick={() => setPicking(true)}>
            Change scene
          </AlgoButton>
        </div>
      ) : null}
    </div>
  );
});

function IdeaSceneLinkSettings(props: IdeaNodeBodyProps) {
  const { note, board } = props;
  const disabled = !board.canEdit;
  return (
    <>
      <SettingsRow label="Scene" hint="Search the Scene Book">
        {disabled ? (
          <span className="idea-settings__value">{readSceneId(note) || 'None'}</span>
        ) : (
          <ScenePicker {...props} />
        )}
      </SettingsRow>
      <SettingsRow label="Recall cue" hint="Shown under the scene">
        <SettingsText
          label="Recall cue"
          value={readCue(note)}
          maxLength={CUE_LIMIT}
          disabled={disabled}
          onCommit={(next) => commitMeta(board, note.id, { sceneCue: next.trim() || null })}
        />
      </SettingsRow>
    </>
  );
}

export const SCENE_LINK_NODE: IdeaNodeKindModule = {
  kind: 'scene-link',
  label: 'Memory scene',
  icon: BrainIcon,
  size: { width: 400, height: 300 },
  minSize: { width: 300, height: 220 },
  Body: IdeaSceneLinkCardBody,
  Settings: IdeaSceneLinkSettings,
  edit: 'none',
  summary: (note) => {
    const id = readSceneId(note);
    const cue = readCue(note);
    return id ? `Scene Book scene ${id}${cue ? ` — ${cue}` : ''}` : 'Scene link (no scene chosen)';
  },
  skin: () => 'notebook',
};
