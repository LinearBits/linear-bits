import { useEffect, useRef } from 'react';
import { requestConfirm } from '@/lib/chrome/confirmDialogStore';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CornerDownRightIcon,
  PlusIcon,
  Trash2Icon,
} from 'lucide-react';
import { useBoardAppearance } from '../ideaBoardAppearance';
import { LINK_PATHS } from '../ideaBoardGeometry';
import { BOARD_TIPS, boardShortcutGroups, formatKeys } from '../IdeaBoardInfoPopover';
import {
  SettingsRow,
  SettingsSegmented,
  SettingsSwitch,
  SettingsText,
} from '../IdeaSettingsControls';
import type { IdeaBoardApi } from '../useIdeaBoardDocument';
import { ColorSwatches } from './ColorSwatches';
import {
  BACKGROUNDS,
  CANVAS_DEFAULT_KEYS,
  CANVAS_TOGGLES,
  DASHES,
  DEFAULT_CANVAS_APPEARANCE,
  DENSITIES,
  LINK_COLORS,
  MARKERS,
  PATH_LABEL,
} from './settingsConstants';

export function CanvasPanel() {
  const [appearance, setAppearance] = useBoardAppearance();
  const isDefault = CANVAS_DEFAULT_KEYS.every(
    (key) => appearance[key] === DEFAULT_CANVAS_APPEARANCE[key],
  );
  return (
    <>
      <p className="idea-settings__lead">Only you see these; everyone else keeps their own view.</p>
      <SettingsRow
        label="Background"
        hint={
          appearance.background === 'space'
            ? 'Stars drift with the camera and lean away from your pointer'
            : undefined
        }
      >
        <SettingsSegmented
          label="Background"
          value={appearance.background}
          options={BACKGROUNDS}
          onChange={(background) => setAppearance({ background })}
        />
      </SettingsRow>
      <SettingsRow
        label="Card density"
        hint={DENSITIES.find((option) => option.value === appearance.density)?.hint}
      >
        <SettingsSegmented
          label="Card density"
          value={appearance.density}
          options={DENSITIES}
          onChange={(density) => setAppearance({ density })}
        />
      </SettingsRow>
      {CANVAS_TOGGLES.map(({ key, label, hint }) => (
        <SettingsRow key={key} label={label} hint={hint}>
          <SettingsSwitch
            label={label}
            checked={appearance[key]}
            onChange={(checked) => setAppearance({ [key]: checked })}
          />
        </SettingsRow>
      ))}
      <div className="idea-settings__foot">
        <button
          tabIndex={isDefault ? -1 : 0}
          type="button"
          className="idea-chrome-link-btn"
          disabled={isDefault}
          onClick={() => setAppearance(DEFAULT_CANVAS_APPEARANCE)}
        >
          Reset canvas to defaults
        </button>
      </div>
    </>
  );
}

export function LinksPanel() {
  const [appearance, setAppearance] = useBoardAppearance();
  const defaults = appearance.linkDefaults;
  const set = (patch: Partial<typeof defaults>) =>
    setAppearance({ linkDefaults: { ...defaults, ...patch } });
  return (
    <>
      <p className="idea-settings__lead">
        How new connections look. Styling a link on the board updates these too.
      </p>
      <SettingsRow label="Path">
        <SettingsSegmented
          label="Path"
          value={defaults.path ?? 'bezier'}
          options={LINK_PATHS.map((path) => ({ value: path, label: PATH_LABEL[path] }))}
          onChange={(path) => set({ path })}
        />
      </SettingsRow>
      <SettingsRow label="Color">
        <ColorSwatches
          label="Link color"
          value={defaults.color ?? 'accent'}
          options={LINK_COLORS}
          onChange={(color) => color && set({ color })}
        />
      </SettingsRow>
      <SettingsRow label="Line">
        <SettingsSegmented
          label="Line"
          value={defaults.dash ?? 'solid'}
          options={DASHES}
          onChange={(dash) => set({ dash })}
        />
      </SettingsRow>
      <SettingsRow label="Arrows">
        <SettingsSegmented
          label="Arrows"
          value={defaults.marker ?? 'end'}
          options={MARKERS}
          onChange={(marker) => set({ marker })}
        />
      </SettingsRow>
      <SettingsRow label="Flow animation" hint="Moving dashes show direction">
        <SettingsSwitch
          label="Flow animation"
          checked={!!defaults.animated}
          onChange={(animated) => set({ animated })}
        />
      </SettingsRow>
      <div className="idea-settings__foot">
        <button
          tabIndex={0}
          type="button"
          className="idea-chrome-link-btn"
          disabled={!Object.keys(defaults).length}
          onClick={() => setAppearance({ linkDefaults: {} })}
        >
          Reset connections to defaults
        </button>
      </div>
    </>
  );
}

export function PagesPanel({ board }: { board: IdeaBoardApi }) {
  const canEdit = board.canEdit;
  const last = board.pages.length - 1;
  const boardRef = useRef(board);
  useEffect(() => {
    boardRef.current = board;
  }, [board]);
  return (
    <>
      <p className="idea-settings__lead">
        Each page is its own canvas in this board; everyone sees the same pages. Drag cards onto a
        page tab to move them, {formatKeys('⌥[')} and {formatKeys('⌥]')} step between pages.
      </p>
      <ol className="idea-settings__pages">
        {board.pages.map((page, index) => {
          const count = board.pageCounts.get(page.id) ?? 0;
          const current = page.id === board.activePage;
          return (
            <li key={page.id} data-current={current || undefined}>
              <SettingsText
                label={`Name of page ${index + 1}`}
                value={page.title}
                disabled={!canEdit}
                maxLength={40}
                onCommit={(title) => {
                  board.checkpoint();
                  board.renamePage(page.id, title);
                }}
              />
              <span className="idea-settings__value">
                {count === 1 ? '1 card' : `${count} cards`}
              </span>
              <button
                tabIndex={current ? -1 : 0}
                type="button"
                className="idea-settings__icon-btn"
                aria-label={`Go to ${page.title}`}
                title={current ? 'On screen' : 'Go to page'}
                disabled={current}
                onClick={() => board.setActivePage(page.id)}
              >
                <CornerDownRightIcon size={12} aria-hidden />
              </button>
              <button
                tabIndex={0}
                type="button"
                className="idea-settings__icon-btn"
                aria-label={`Move ${page.title} up`}
                disabled={!canEdit || index === 0}
                onClick={() => {
                  board.checkpoint();
                  board.movePage(page.id, -1);
                }}
              >
                <ArrowUpIcon size={12} aria-hidden />
              </button>
              <button
                tabIndex={!canEdit || index === last ? -1 : 0}
                type="button"
                className="idea-settings__icon-btn"
                aria-label={`Move ${page.title} down`}
                disabled={!canEdit || index === last}
                onClick={() => {
                  board.checkpoint();
                  board.movePage(page.id, 1);
                }}
              >
                <ArrowDownIcon size={12} aria-hidden />
              </button>
              <button
                tabIndex={0}
                type="button"
                className="idea-settings__icon-btn"
                data-danger
                aria-label={`Delete ${page.title}`}
                disabled={!board.canDeletePages || board.pages.length <= 1}
                onClick={() => {
                  const body = `Delete "${page.title}"${count ? ` and its ${count === 1 ? 'card' : `${count} cards`}` : ' and everything on it'}? Undo brings it back.`;
                  void requestConfirm(body).then((ok) => {
                    if (!ok) return;
                    const latest = boardRef.current;
                    if (
                      !latest.canDeletePages ||
                      latest.pages.length <= 1 ||
                      !latest.pages.some((entry) => entry.id === page.id)
                    ) {
                      return;
                    }
                    latest.checkpoint();
                    latest.removePage(page.id);
                  });
                }}
              >
                <Trash2Icon size={12} aria-hidden />
              </button>
            </li>
          );
        })}
      </ol>
      <div className="idea-settings__foot">
        <button
          tabIndex={!canEdit ? -1 : 0}
          type="button"
          className="idea-settings__btn"
          disabled={!canEdit}
          onClick={() => {
            board.checkpoint();
            board.addPage();
          }}
        >
          <PlusIcon size={12} aria-hidden />
          Add page
        </button>
      </div>
    </>
  );
}

export function ShortcutsPanel() {
  return (
    <div className="idea-chrome-keys idea-settings__keys">
      {boardShortcutGroups().map((group) => (
        <section key={group.title} aria-label={group.title}>
          <h4>{group.title}</h4>
          <ul>
            {group.items.map((item) => (
              <li key={item.label}>
                <span>{item.label}</span>
                <span className="idea-chrome-keys__combos">
                  {item.keys.map((combo) => (
                    <span key={combo.join('+')} className="idea-chrome-keys__combo">
                      {combo.map((key) => (
                        <kbd key={key}>{key}</kbd>
                      ))}
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <section className="idea-chrome-tips" aria-label="How the board works">
        <h4>How the board works</h4>
        <ul>
          {BOARD_TIPS.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
