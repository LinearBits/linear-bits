import { chordHint } from '@/lib/utils/keyboard';
import { useMemo, useState } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  CrosshairIcon,
  EyeIcon,
  KeyboardIcon,
  LockIcon,
  MaximizeIcon,
  MinusIcon,
  PlusIcon,
  RadioIcon,
  SearchIcon,
  SendIcon,
  Settings2Icon,
  SlidersHorizontalIcon,
  SparklesIcon,
  UsersIcon,
} from 'lucide-react';
import { countLabel } from '@/lib/utils/plural';
import { QUICK_CHAT_REACTIONS } from '@/components/chat/reactions';
import { useCollabBridgeStore } from '@/store/collab';
import {
  useCanvasCollabOptional,
  useCanvasPresenceOptional,
} from '@/surfaces/collaboration/collab/canvasCollabContext';
import type { BoardAppearance, BoardBackground, BoardDensity } from './ideaBoardAppearance';
import type { IdeaNote, IdeaSection } from './ideaBoardDocument';
import type { Point } from './ideaBoardGeometry';
import { setBoardSpotlight, useBoardSpotlight } from './IdeaBoardPresence';
import type { BoardSettingsTab } from './IdeaBoardSettingsDialog';
import { cardSummary, nodeKind } from './ideaNodeKinds';
import type { BoardCamera } from './useIdeaBoardCamera';

export function buildIdeaBoardDockExtras(args: {
  board: {
    notes: readonly IdeaNote[];
    sections: readonly IdeaSection[];
    links: readonly unknown[];
    pages: readonly unknown[];
    activePage: string;
    isSolo: boolean;
  };
  collab: {
    isCollaborating?: boolean;
    isHost?: boolean;
    comments?: readonly { resolved?: boolean }[];
  };
  selectedNoteId: string | null;
  zoom: number;
  minZoom: number;
  maxZoom: number;
  onZoom: (next: number) => void;
  camera: BoardCamera;
  appearance: BoardAppearance;
  setAppearance: (patch: Partial<BoardAppearance>) => void;
  onRevealCard: (id: string) => void;
  onOpenSettings: (tab?: BoardSettingsTab) => void;
  onFit: () => void;
  centerWorld: () => Point;
  onNotify: (message: string) => void;
}): IdeaBoardDockExtras {
  return {
    notes: args.board.notes,
    sections: args.board.sections,
    edgeCount: args.board.links.length,
    pageCount: args.board.pages.length,
    activePage: args.board.activePage,
    selectedId: args.selectedNoteId,
    zoom: args.zoom,
    minZoom: args.minZoom,
    maxZoom: args.maxZoom,
    onZoom: args.onZoom,
    camera: args.camera,
    appearance: args.appearance,
    setAppearance: args.setAppearance,
    onRevealCard: args.onRevealCard,
    onOpenSettings: args.onOpenSettings,
    onFit: args.onFit,
    centerWorld: args.centerWorld,
    onNotify: args.onNotify,
    isLive: Boolean(args.collab.isCollaborating),
    isHost: args.board.isSolo || Boolean(args.collab.isHost),
    openCommentCount: (args.collab.comments ?? []).filter((c) => !c.resolved).length,
  };
}

export interface IdeaBoardDockExtras {
  notes: readonly IdeaNote[];
  sections: readonly IdeaSection[];
  edgeCount: number;
  pageCount: number;
  activePage: string;
  selectedId: string | null;
  zoom: number;
  minZoom: number;
  maxZoom: number;
  onZoom: (next: number) => void;
  camera: BoardCamera;
  appearance: BoardAppearance;
  setAppearance: (patch: Partial<BoardAppearance>) => void;
  onRevealCard: (id: string) => void;
  onOpenSettings: (tab?: BoardSettingsTab) => void;
  onFit: () => void;
  centerWorld: () => Point;
  onNotify: (message: string) => void;
  isLive: boolean;
  isHost: boolean;
  openCommentCount: number;
}

const BACKGROUNDS: readonly { id: BoardBackground; label: string }[] = [
  { id: 'space', label: 'Space' },
  { id: 'dots', label: 'Dots' },
  { id: 'grid', label: 'Grid' },
  { id: 'lines', label: 'Lines' },
  { id: 'none', label: 'None' },
];

const DENSITIES: readonly { id: BoardDensity; label: string }[] = [
  { id: 'comfortable', label: 'Full' },
  { id: 'compact', label: 'Compact' },
  { id: 'mini', label: 'Mini' },
];

const ZOOM_PRESETS = [0.5, 0.75, 1, 1.5] as const;

const BOARD_SHORTCUTS: readonly { key: string; action: string }[] = [
  { key: chordHint('⌘,'), action: 'Board settings' },
  { key: 'J', action: 'Jump / search cards' },
  { key: 'A', action: 'Component catalog' },
  { key: '. / ,', action: 'Next / previous card' },
  { key: 'X', action: 'Pin or unpin card' },
  { key: 'D', action: 'Mark card done' },
  { key: chordHint('⇧L'), action: 'Lock / unlock card' },
  { key: 'T', action: 'Cursor chat (live)' },
  { key: chordHint('⌘⇧L'), action: 'Collaboration Hub' },
  { key: 'Esc', action: 'Dismiss dock peek / dialog' },
];

export function BoardDockViewTab({ extras }: { extras: IdeaBoardDockExtras }) {
  const { zoom, minZoom, maxZoom, onZoom, camera, appearance, setAppearance, onOpenSettings } =
    extras;
  const pct = Math.round(zoom * 100);

  return (
    <div className="idea-dock-pane">
      <div className="idea-dock-section">
        <div className="idea-dock-label">
          <span>Zoom</span>
          <span className="idea-dock-mono">{pct}%</span>
        </div>
        <div className="idea-dock-zoom-row">
          <button
            tabIndex={0}
            type="button"
            className="idea-dock-btn idea-dock-btn--icon"
            aria-label="Zoom out"
            disabled={zoom <= minZoom + 1e-4}
            onClick={() => camera.zoomStep(-1)}
          >
            <MinusIcon size={13} aria-hidden />
          </button>
          <input
            type="range"
            min={Math.round(minZoom * 100)}
            max={Math.round(maxZoom * 100)}
            step={5}
            value={pct}
            aria-label="Board zoom level"
            onChange={(e) => onZoom(Number(e.target.value) / 100)}
            className="idea-dock-range"
          />
          <button
            tabIndex={0}
            type="button"
            className="idea-dock-btn idea-dock-btn--icon"
            aria-label="Zoom in"
            disabled={zoom >= maxZoom - 1e-4}
            onClick={() => camera.zoomStep(1)}
          >
            <PlusIcon size={13} aria-hidden />
          </button>
        </div>
        <div className="idea-dock-grid-4">
          {ZOOM_PRESETS.map((preset) => (
            <button
              tabIndex={0}
              key={preset}
              type="button"
              className="idea-dock-btn"
              aria-pressed={Math.abs(zoom - preset) < 0.04}
              onClick={() => onZoom(preset)}
            >
              {Math.round(preset * 100)}%
            </button>
          ))}
        </div>
        <div className="idea-dock-grid-2">
          <button tabIndex={0} type="button" className="idea-dock-btn" onClick={extras.onFit}>
            <MaximizeIcon size={12} aria-hidden />
            Fit all
          </button>
          <button
            tabIndex={0}
            type="button"
            className="idea-dock-btn"
            onClick={() => camera.fitSelection()}
          >
            <CrosshairIcon size={12} aria-hidden />
            Fit selection
          </button>
        </div>
      </div>

      <div className="idea-dock-section">
        <span className="idea-dock-label">Background</span>
        <div className="idea-dock-grid-5">
          {BACKGROUNDS.map((bg) => (
            <button
              tabIndex={0}
              key={bg.id}
              type="button"
              className="idea-dock-btn"
              aria-pressed={appearance.background === bg.id}
              onClick={() => setAppearance({ background: bg.id })}
            >
              {bg.label}
            </button>
          ))}
        </div>
      </div>

      <div className="idea-dock-section">
        <span className="idea-dock-label">Card density</span>
        <div className="idea-dock-grid-3">
          {DENSITIES.map((d) => (
            <button
              tabIndex={0}
              key={d.id}
              type="button"
              className="idea-dock-btn"
              aria-pressed={appearance.density === d.id}
              onClick={() => setAppearance({ density: d.id })}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>

      <div className="idea-dock-section">
        <span className="idea-dock-label">Canvas options</span>
        {(
          [
            { key: 'snap', label: 'Snap to grid' },
            { key: 'minimap', label: 'Show minimap' },
            { key: 'edgeLabels', label: 'Show link labels' },
            { key: 'focusLinks', label: 'Focus connected links' },
          ] as const
        ).map((item) => (
          <label key={item.key} className="idea-dock-toggle">
            <span>{item.label}</span>
            <input
              type="checkbox"
              checked={appearance[item.key]}
              onChange={(e) => setAppearance({ [item.key]: e.target.checked })}
            />
          </label>
        ))}
      </div>

      <div className="idea-dock-section">
        <button
          tabIndex={0}
          type="button"
          className="idea-dock-btn idea-dock-btn--full"
          onClick={() => onOpenSettings('canvas')}
        >
          <Settings2Icon size={13} aria-hidden />
          All board settings…
        </button>
      </div>
    </div>
  );
}

export function BoardDockLayersTab({ extras }: { extras: IdeaBoardDockExtras }) {
  const runtime = useAppRuntime();
  const [query, setQuery] = useState('');
  const [showAllPages, setShowAllPages] = useState(false);

  const visibleNotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return extras.notes.filter((note) => {
      if (!showAllPages && (note.page ?? 'main') !== (extras.activePage || 'main')) return false;
      if (!q) return true;
      const title = (note.title || '').toLowerCase();
      const summary = cardSummary(note, runtime).toLowerCase();
      return title.includes(q) || summary.includes(q) || note.kind.toLowerCase().includes(q);
    });
  }, [extras.notes, extras.activePage, showAllPages, query, runtime]);

  return (
    <div className="idea-dock-pane">
      <div className="idea-dock-section">
        <div className="idea-dock-search">
          <SearchIcon size={13} aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search cards…"
            aria-label="Search board cards"
          />
        </div>
        <div className="idea-dock-meta-row">
          <span>
            {countLabel(visibleNotes.length, 'card')} ·{' '}
            {countLabel(extras.sections.length, 'section')}
          </span>
          {extras.pageCount > 1 ? (
            <label className="idea-dock-inline-check">
              <input
                type="checkbox"
                checked={showAllPages}
                onChange={(e) => setShowAllPages(e.target.checked)}
              />
              All pages
            </label>
          ) : null}
        </div>
      </div>

      {visibleNotes.length === 0 ? (
        <p className="idea-dock-empty">
          {extras.notes.length === 0 ? 'No cards on this board yet.' : 'No matching cards.'}
        </p>
      ) : (
        <ul className="idea-dock-list" aria-label="Board layers">
          {visibleNotes.map((note) => {
            const kind = nodeKind(note.kind);
            const locked = Boolean(note.meta.lock);
            const selected = extras.selectedId === note.id;
            return (
              <li key={note.id}>
                <button
                  tabIndex={0}
                  type="button"
                  className="idea-dock-layer-row"
                  data-selected={selected || undefined}
                  onClick={() => extras.onRevealCard(note.id)}
                >
                  <span className="idea-dock-layer-dot" data-status={note.status} aria-hidden />
                  <span className="idea-dock-layer-text">
                    <strong>{note.title || kind.label}</strong>
                    <small>{kind.label}</small>
                  </span>
                  {locked ? <LockIcon size={11} aria-label="Locked" /> : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function BoardDockLiveTab({ extras }: { extras: IdeaBoardDockExtras }) {
  const runtime = useAppRuntime();
  const collab = useCanvasCollabOptional();
  const presence = useCanvasPresenceOptional();
  const spotlight = useBoardSpotlight();
  const openHub = useCollabBridgeStore((s) => s.openHub);
  const [chatDraft, setChatDraft] = useState('');

  const peers = presence?.peers ?? [];
  const followId = presence?.followId ?? null;
  const setFollowId = presence?.setFollowId;

  const sendChat = () => {
    if (!collab?.broadcastChat) return;
    collab.broadcastChat(chatDraft.trim());
    setChatDraft('');
    extras.onNotify('Sent cursor chat');
  };

  const pingCenter = () => {
    const pt = extras.centerWorld();
    (collab?.broadcastPing ?? presence?.broadcastPing)?.(pt.x, pt.y);
  };

  const sendReaction = (emoji: string) => {
    const pt = extras.centerWorld();
    collab?.broadcastReaction?.(emoji, pt.x, pt.y);
  };

  return (
    <div className="idea-dock-pane">
      <div className="idea-dock-section">
        <div className="idea-dock-status-card">
          <span className="idea-dock-live-dot" data-live={extras.isLive || undefined} aria-hidden />
          <span className="idea-dock-status-text">
            {extras.isLive ? `Live · ${peers.length + 1} here` : 'Solo board'}
          </span>
          <button tabIndex={0} type="button" className="idea-dock-btn" onClick={() => openHub()}>
            <SlidersHorizontalIcon size={12} aria-hidden />
            Hub
          </button>
        </div>
      </div>

      {extras.isLive ? (
        <>
          <div className="idea-dock-section">
            <div className="idea-dock-grid-2">
              {extras.isHost ? (
                <button
                  tabIndex={0}
                  type="button"
                  className="idea-dock-btn"
                  aria-pressed={spotlight}
                  onClick={() => setBoardSpotlight(!spotlight, runtime)}
                >
                  <UsersIcon size={12} aria-hidden />
                  {spotlight ? 'Stop spotlight' : 'Spotlight'}
                </button>
              ) : null}
              <button tabIndex={0} type="button" className="idea-dock-btn" onClick={pingCenter}>
                <RadioIcon size={12} aria-hidden />
                Ping view
              </button>
            </div>
          </div>

          <div className="idea-dock-section">
            <span className="idea-dock-label">Cursor chat</span>
            <div className="idea-dock-zoom-row">
              <input
                type="text"
                className="idea-dock-input"
                maxLength={140}
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    sendChat();
                  }
                }}
                placeholder="Say something on cursor…"
                aria-label="Quick cursor chat"
              />
              <button
                tabIndex={0}
                type="button"
                className="idea-dock-btn idea-dock-btn--icon"
                aria-label="Send cursor chat"
                onClick={sendChat}
              >
                <SendIcon size={12} aria-hidden />
              </button>
            </div>
            <div className="idea-dock-emoji-row">
              {QUICK_CHAT_REACTIONS.slice(0, 6).map((emoji) => (
                <button
                  tabIndex={0}
                  key={emoji}
                  type="button"
                  aria-label={`React ${emoji}`}
                  onClick={() => sendReaction(emoji)}
                  className="idea-dock-emoji"
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>

          <div className="idea-dock-section">
            <span className="idea-dock-label">People ({peers.length + 1})</span>
            <ul className="idea-dock-list">
              {collab?.self ? (
                <li className="idea-dock-person">
                  <span className="idea-dock-swatch" style={{ background: 'var(--accent)' }} />
                  <span>
                    {collab.self.name || 'You'} <em className="idea-dock-muted">(you)</em>
                  </span>
                </li>
              ) : null}
              {peers.map((peer) => {
                const following = followId === peer.id;
                return (
                  <li key={peer.id} className="idea-dock-person">
                    <span className="idea-dock-swatch" style={{ background: peer.color }} />
                    <span className="idea-dock-person-name">{peer.name}</span>
                    <button
                      tabIndex={0}
                      type="button"
                      className="idea-dock-btn idea-dock-btn--xs"
                      aria-pressed={following}
                      onClick={() => setFollowId?.(following ? null : peer.id)}
                    >
                      <EyeIcon size={11} aria-hidden />
                      {following ? 'Following' : 'Follow'}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      ) : (
        <div className="idea-dock-section">
          <p className="idea-dock-empty">
            Open the Collaboration Hub to invite teammates, follow views, and share tools live.
          </p>
        </div>
      )}

      <div className="idea-dock-section">
        <button
          tabIndex={0}
          type="button"
          className="idea-dock-btn idea-dock-btn--full"
          onClick={() => openHub('comments')}
        >
          <SparklesIcon size={12} aria-hidden />
          Comments ({extras.openCommentCount} open)
        </button>
      </div>
    </div>
  );
}

export function BoardDockInfoTab({ extras }: { extras: IdeaBoardDockExtras }) {
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return BOARD_SHORTCUTS;
    return BOARD_SHORTCUTS.filter(
      (s) => s.action.toLowerCase().includes(q) || s.key.toLowerCase().includes(q),
    );
  }, [query]);

  return (
    <div className="idea-dock-pane">
      <div className="idea-dock-stats">
        {[
          { label: 'Cards', value: String(extras.notes.length) },
          { label: 'Sections', value: String(extras.sections.length) },
          { label: 'Links', value: String(extras.edgeCount) },
          { label: 'Pages', value: String(extras.pageCount) },
          { label: 'Comments', value: String(extras.openCommentCount) },
          { label: 'Sync', value: extras.isLive ? 'Live' : 'Local' },
        ].map((stat) => (
          <div key={stat.label} className="idea-dock-stat">
            <small>{stat.label}</small>
            <strong>{stat.value}</strong>
          </div>
        ))}
      </div>

      <div className="idea-dock-section">
        <span className="idea-dock-label">
          <KeyboardIcon size={12} aria-hidden />
          Shortcuts
        </span>
        <div className="idea-dock-search">
          <SearchIcon size={13} aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter shortcuts…"
            aria-label="Filter board shortcuts"
          />
        </div>
        <ul className="idea-dock-shortcuts">
          {filtered.map((s) => (
            <li key={s.key}>
              <span>{s.action}</span>
              <kbd>{s.key}</kbd>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
