/**
 * The type chip at the head of every card. One click opens the card's control
 * popover: its type within its family (ideaNodeFamilies — switched in place,
 * its content carried along), its paper (text notes) and its size. A card
 * outside any family gets the same chip with size alone. Viewers who cannot
 * edit see the plain type icon.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckIcon, ChevronDownIcon, type LucideIcon } from 'lucide-react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { menuKeyDown } from './IdeaNodeActionMenu';
import { IdeaNodeSizePicker } from './IdeaNodeSizePicker';
import { allNodeActions } from './ideaNodeCommonActions';
import { familyOf, nodeTypeActionId, type NodeFamily } from './ideaNodeFamilies';
import { NOTE_PAPERS, notePaperOf, notePaperPatch } from './ideaNoteFamily';
import type { IdeaNodeBodyProps } from './ideaNodeTypes';
import './idea-node-note.css';

const NO_HANDLERS = { rename: () => {}, duplicate: () => {} };

/**
 * Open state for the popover. A press outside, or focus moving out, closes it
 * where that lands; Escape (stopped there, so the board keeps its selection)
 * and a picked type hand focus back to the chip, so the keyboard stays on the
 * card.
 */
function useTypePopover() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);
  const chipRef = useRef<HTMLButtonElement>(null);
  const close = useCallback((refocus: boolean) => {
    setOpen(false);
    if (refocus) requestAnimationFrame(() => chipRef.current?.focus({ preventScroll: true }));
  }, []);
  useEffect(() => {
    if (!open) return;
    const press = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) close(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      close(true);
    };
    window.addEventListener('pointerdown', press, true);
    window.addEventListener('keydown', escape, true);
    return () => {
      window.removeEventListener('pointerdown', press, true);
      window.removeEventListener('keydown', escape, true);
    };
  }, [open, close]);
  return { open, setOpen, close, rootRef, chipRef };
}

/**
 * Focus the card's own type (else the first live item) once, as the menu
 * opens, scrolling a long type list to it. A stable ref: an inline one would
 * run on every render and pull focus back from wherever it went.
 */
function focusOpenedMenu(menu: HTMLDivElement | null): void {
  if (!menu || menu.contains(document.activeElement)) return;
  const item =
    menu.querySelector<HTMLElement>('[aria-current="true"]') ??
    menu.querySelector<HTMLElement>('[role^="menuitem"]:not(:disabled)');
  if (!item) return;
  item.focus({ preventScroll: true });
  const list = item.closest<HTMLElement>('.idea-note-type__types');
  if (list && item.offsetTop + item.offsetHeight > list.offsetTop + list.clientHeight)
    list.scrollTop = item.offsetTop - list.offsetTop - (list.clientHeight - item.offsetHeight) / 2;
}

/** Runs a family's probe while its picker is open, re-rendering once it knows. */
function useFamilyProbe(
  open: boolean,
  familyId: string,
  probe: NodeFamily['probe'],
  referenceId: string,
  env: IdeaNodeBodyProps['env'],
): void {
  const runtime = useAppRuntime();
  useQuery(
    {
      queryKey: ['idea-family-probe', familyId, referenceId],
      enabled: Boolean(open && probe),
      staleTime: 0,
      queryFn: async () => {
        if (!probe) return null;
        try {
          await probe({ referenceId }, env);
        } catch {
          // Best-effort probe.
        }
        return Date.now();
      },
    },
    runtime.queryClient,
  );
}

/** "type, paper or size", "type or size", "size". */
function offerLine(parts: readonly string[]): string {
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} or ${parts.at(-1)}` : parts[0]!;
}

export function IdeaNodeTypeSwitch({
  props,
  name,
  fallback,
}: {
  props: IdeaNodeBodyProps;
  name: string;
  /** The kind's own label and icon, for a card outside any family. */
  fallback: { label: string; icon: LucideIcon };
}) {
  const { note, board, env } = props;
  const family = familyOf(note);
  const type = family?.typeOf(note);
  const label = type?.label ?? fallback.label;
  const Icon = type?.icon ?? fallback.icon;
  const { open, setOpen, close, rootRef, chipRef } = useTypePopover();
  useFamilyProbe(open, family?.id ?? '', family?.probe, note.referenceId, env);

  if (!board.canEdit)
    return (
      <span className="idea-node__kind" aria-hidden title={label}>
        <Icon size={11} strokeWidth={2.2} />
      </span>
    );

  // Built only while the popover is open: the same "Turn into" actions (and
  // locks) as the card's menus.
  const conversions =
    open && family
      ? allNodeActions(props, NO_HANDLERS).filter((action) => action.group === 'convert')
      : [];
  // Flowchart shapes draw their own outline: paper only shows on a plain card.
  const paper = note.shape === 'card' ? notePaperOf(note) : null;
  const canWrite = board.mayEditNote?.(note.id) !== false;
  const offers = offerLine([...(family ? ['type'] : []), ...(paper ? ['paper'] : []), 'size']);

  return (
    <span
      className="idea-note-type"
      ref={rootRef}
      data-open={open || undefined}
      data-family={family?.id}
      onBlur={(event) => {
        const next = event.relatedTarget;
        if (open && next instanceof Node && !event.currentTarget.contains(next)) close(false);
      }}
    >
      <button
        tabIndex={0}
        ref={chipRef}
        type="button"
        className="idea-node__kind idea-note-type__chip nodrag"
        aria-label={family ? 'Change card type' : 'Card size'}
        aria-haspopup="menu"
        aria-expanded={open}
        title={`${label} — change ${offers}`}
        onClick={(event) => {
          event.stopPropagation();
          setOpen((was) => !was);
        }}
        onDoubleClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          // Enter/Space press the chip; they must not also start editing the card.
          if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
        }}
      >
        <Icon size={11} strokeWidth={2.2} aria-hidden />
        <span className="idea-note-type__label">{label}</span>
        <ChevronDownIcon
          size={10}
          strokeWidth={2.4}
          className="idea-note-type__caret"
          aria-hidden
        />
      </button>
      {open ? (
        <div
          ref={focusOpenedMenu}
          className="idea-menu idea-note-type__menu nodrag"
          role="menu"
          // A press on its labels or gaps keeps focus inside (it would close on blur).
          tabIndex={-1}
          aria-label={family ? `Change type of ${name}` : `Size of ${name}`}
          onKeyDown={menuKeyDown}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
          onDoubleClick={(event) => event.stopPropagation()}
        >
          {family && type ? (
            <>
              <div className="idea-menu__group-label">{family.label}</div>
              <div className="idea-note-type__types nowheel">
                {family.types.map((option) => {
                  const current = option.id === type.id;
                  const action = conversions.find((item) => item.id === nodeTypeActionId(option));
                  // The family's own reason, else the card's lock (a hidden reference solution…).
                  const reason = current
                    ? null
                    : (family.blocked?.(note, env, option) ??
                      (action?.disabled ? 'Not available on this card' : null));
                  const OptionIcon = option.icon;
                  return (
                    <button
                      tabIndex={!current && (!action || action.disabled) ? -1 : 0}
                      key={option.id}
                      type="button"
                      role="menuitem"
                      className="idea-note-type__option"
                      data-type={option.id}
                      data-current={current || undefined}
                      aria-current={current || undefined}
                      aria-label={option.label}
                      title={reason ?? option.hint}
                      disabled={!current && (!action || action.disabled)}
                      onClick={() => {
                        if (!current) action?.run();
                        close(true);
                      }}
                    >
                      <span className="idea-note-type__option-icon" aria-hidden>
                        <OptionIcon size={14} strokeWidth={2.1} />
                      </span>
                      <span className="idea-note-type__option-text" aria-hidden>
                        <strong>{option.label}</strong>
                        <small>{reason ?? option.hint}</small>
                      </span>
                      {current ? (
                        <CheckIcon
                          size={13}
                          strokeWidth={2.6}
                          className="idea-note-type__tick"
                          aria-hidden
                        />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </>
          ) : null}
          {paper ? (
            <>
              <div className="idea-menu__group-label">Paper</div>
              <div className="idea-note-type__papers" role="group" aria-label="Paper">
                {NOTE_PAPERS.map((option) => (
                  <button
                    tabIndex={!canWrite ? -1 : 0}
                    key={option.value}
                    type="button"
                    role="menuitemradio"
                    className="idea-note-type__paper"
                    aria-checked={paper === option.value}
                    aria-label={`${option.label} paper`}
                    disabled={!canWrite}
                    onClick={() => {
                      if (paper === option.value) return;
                      board.checkpoint();
                      board.setNoteMeta(note.id, notePaperPatch(option.value));
                    }}
                  >
                    <span
                      className="idea-note-type__swatch"
                      data-paper={option.value}
                      aria-hidden
                    />
                    <span aria-hidden>{option.label}</span>
                  </button>
                ))}
              </div>
            </>
          ) : null}
          <div className="idea-menu__group-label">Size</div>
          <IdeaNodeSizePicker props={props} />
        </div>
      ) : null}
    </span>
  );
}
