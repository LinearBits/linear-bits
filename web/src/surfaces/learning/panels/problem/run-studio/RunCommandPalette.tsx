import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { CheckIcon, SearchIcon } from 'lucide-react';
import { ShortcutBadge } from '@linearbits/design/ui/ShortcutTooltip';
import { PRO_LOCK_SR_SUFFIX, ProLockGlyph } from '@linearbits/design/components/ProLockBadge';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { useBodyScrollLock } from '@/lib/utils/useBodyScrollLock';
import { isImeComposing } from '@/lib/utils/keyboard';
import { searchRunCommands, type RunCommand } from './runCommands';

/**
 * Every Run stage action by name. Mounted only while open, so closing it drops the
 * query and hands focus back to wherever the learner was typing.
 */
export function RunCommandPalette({
  commands,
  onClose,
}: {
  commands: readonly RunCommand[];
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [activeId, setActiveId] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  useBodyScrollLock(true);
  useFocusTrap(true, panelRef, { onEscape: onClose, initialFocusSelector: 'input' });

  const groups = useMemo(() => searchRunCommands(commands, query), [commands, query]);
  const flat = useMemo(
    () => groups.flatMap((group) => group.commands).filter((command) => !command.disabled),
    [groups],
  );
  const active = flat.find((command) => command.id === activeId) ?? flat[0] ?? null;
  const optionId = (id: string) => `${listId}-${id}`;

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>('[aria-selected="true"]')
      ?.scrollIntoView?.({ block: 'nearest' });
  }, [active?.id]);

  const choose = (command: RunCommand) => {
    if (command.disabled) return;
    onClose();
    // After the trap has handed focus back, so an editor command acts on (and
    // leaves the caret in) the editor rather than losing it to the restore.
    window.setTimeout(command.run, 0);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (isImeComposing(event)) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      if (active) choose(active);
      return;
    }
    const at = active ? flat.indexOf(active) : -1;
    const next =
      event.key === 'ArrowDown'
        ? at + 1
        : event.key === 'ArrowUp'
          ? at - 1
          : event.key === 'PageDown'
            ? Math.min(at + 8, flat.length - 1)
            : event.key === 'PageUp'
              ? Math.max(at - 8, 0)
              : null;
    if (next === null || flat.length === 0) return;
    event.preventDefault();
    setActiveId(flat[(next + flat.length) % flat.length]!.id);
  };

  return createPortal(
    <div
      className="tal-run__palette-scrim"
      data-run-studio-sheet
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Run commands"
        className="tal-run__palette"
      >
        <div className="tal-run__palette-search">
          <SearchIcon aria-hidden />
          <input
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={active ? optionId(active.id) : undefined}
            aria-autocomplete="list"
            aria-label="Search run commands"
            placeholder="Type a command"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveId(null);
            }}
            onKeyDown={onKeyDown}
          />
          <ShortcutBadge keys={['escape']} variant="keycaps" />
        </div>
        <div
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label="Commands"
          className="tal-run__palette-list ws-scroll"
        >
          {groups.map((group) => (
            <div key={group.name} role="group" aria-label={group.name}>
              <div className="tal-run__palette-group" aria-hidden>
                {group.name}
              </div>
              {group.commands.map((command) => {
                const Icon = command.icon;
                const selected = command.id === active?.id;
                return (
                  <div
                    key={command.id}
                    id={optionId(command.id)}
                    role="option"
                    aria-selected={selected}
                    aria-disabled={command.disabled || undefined}
                    className="tal-run__palette-option"
                    onPointerMove={() => {
                      if (!selected && !command.disabled) setActiveId(command.id);
                    }}
                    onClick={() => choose(command)}
                  >
                    <ProLockGlyph locked={command.locked === true}>
                      <Icon aria-hidden />
                    </ProLockGlyph>
                    <span className="tal-run__palette-label">
                      {command.label}
                      {command.locked ? (
                        <span className="sr-only">{PRO_LOCK_SR_SUFFIX}</span>
                      ) : null}
                    </span>
                    {command.on ? (
                      <span className="tal-run__palette-on">
                        <CheckIcon aria-hidden />
                        On
                      </span>
                    ) : null}
                    {command.keys ? <ShortcutBadge keys={command.keys} variant="keycaps" /> : null}
                  </div>
                );
              })}
            </div>
          ))}
          {groups.length === 0 ? (
            <p className="tal-run__palette-empty">No command matches “{query.trim()}”.</p>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}
