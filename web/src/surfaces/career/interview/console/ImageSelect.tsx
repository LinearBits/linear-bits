/**
 * Studio dropdowns that show a picture beside every choice — a logo, a role
 * illustration, a clock glyph, a layout thumbnail. Two shapes share one option
 * row and one portalled listbox:
 *
 * - `ImageSelect`: a closed list behind a button (duration, category, layout).
 * - `ImageCombobox`: free text with picture suggestions (role, company) — what
 *   the host types always wins; a suggestion only fills the field.
 *
 * The listbox is portalled so a pane body's `overflow: hidden` cannot clip it,
 * and keeps focus on the trigger (aria-activedescendant), so typing and arrow
 * keys never leave the field.
 */
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { CheckIcon, ChevronDownIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { useAnchoredPopover } from '@linearbits/shared/ui/useAnchoredPopover';
import './image-select.css';

export interface ImageSelectOption<V extends string = string> {
  value: V;
  label: string;
  hint?: string;
  /** Image URL (logo, photo). Wins over `art`. */
  image?: string;
  /** Inline artwork — an SVG illustration or icon. */
  art?: ReactNode;
  /** Tile tint behind the artwork (any CSS color). */
  tint?: string;
}

function OptionArt({ option, size }: { option: ImageSelectOption; size: 'sm' | 'md' | 'lg' }) {
  return (
    <span
      aria-hidden
      className={cn('image-select__art', `image-select__art--${size}`)}
      style={option.tint ? { ['--art-tint' as string]: option.tint } : undefined}
    >
      {option.image ? (
        <img src={option.image} alt="" draggable={false} decoding="async" />
      ) : (
        (option.art ?? <span className="image-select__monogram">{option.label.slice(0, 1)}</span>)
      )}
    </span>
  );
}

const MIN_LIST_W = 264;

function useListNavigation(count: number, open: boolean, initial: number) {
  const [active, setActive] = useState(initial);
  useEffect(() => {
    if (open) setActive(initial);
    // Only re-seed when the list opens or its length changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, count]);
  const move = (delta: number) =>
    setActive((current) => {
      if (count === 0) return -1;
      // Nothing highlighted yet (a combobox opens on -1): ↓ lands on the first
      // option and ↑ on the last, instead of wrapping from -1 to the one before it.
      if (current < 0) return delta > 0 ? 0 : count - 1;
      return (((current + delta) % count) + count) % count;
    });
  return { active, setActive, move };
}

function Listbox<V extends string>({
  id,
  open,
  anchorRef,
  onClose,
  options,
  selected,
  active,
  onHover,
  onPick,
  layout,
  label,
  footer,
}: {
  id: string;
  open: boolean;
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  options: readonly ImageSelectOption<V>[];
  selected: string | null;
  active: number;
  onHover: (index: number) => void;
  onPick: (option: ImageSelectOption<V>) => void;
  layout: 'list' | 'grid';
  label: string;
  footer?: ReactNode;
}) {
  // Never narrower than the field, never so narrow the hints truncate.
  const anchorWidth = open ? (anchorRef.current?.getBoundingClientRect().width ?? 0) : 0;
  const { panelRef, pos, panelStyle } = useAnchoredPopover({
    open,
    onClose,
    align: 'left',
    anchorRef,
    panelWidth: layout === 'grid' ? 296 : Math.max(MIN_LIST_W, Math.round(anchorWidth)),
    gap: 4,
  });

  useEffect(() => {
    if (!open || active < 0) return;
    panelRef.current
      ?.querySelector<HTMLElement>(`[data-option-index="${active}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [open, active, panelRef]);

  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div
      ref={panelRef}
      style={panelStyle}
      className={cn('image-select__panel nodrag nowheel', !pos && 'invisible')}
    >
      <div
        id={id}
        role="listbox"
        aria-label={label}
        className={cn('image-select__list', layout === 'grid' && 'image-select__list--grid')}
      >
        {options.map((option, index) => {
          const isSelected = option.value === selected;
          return (
            <div
              key={option.value}
              id={`${id}-${index}`}
              role="option"
              aria-selected={isSelected}
              data-option-index={index}
              data-active={index === active || undefined}
              className="image-select__option"
              // Keep focus on the trigger: a mousedown would blur it first.
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => onHover(index)}
              onClick={() => onPick(option)}
            >
              <OptionArt option={option} size={layout === 'grid' ? 'lg' : 'md'} />
              <span className="image-select__text">
                <span className="image-select__label">{option.label}</span>
                {option.hint ? <span className="image-select__hint">{option.hint}</span> : null}
              </span>
              {isSelected && layout === 'list' ? (
                <CheckIcon className="image-select__check" aria-hidden />
              ) : null}
            </div>
          );
        })}
      </div>
      {footer ? <div className="image-select__footer">{footer}</div> : null}
    </div>,
    document.body,
  );
}

export function ImageSelect<V extends string>({
  value,
  options,
  onChange,
  label,
  layout = 'list',
  size = 'md',
  showHint = false,
  className,
}: {
  value: V;
  options: readonly ImageSelectOption<V>[];
  onChange: (value: V) => void;
  /** Accessible name of the control. */
  label: string;
  layout?: 'list' | 'grid';
  size?: 'sm' | 'md';
  /** Show the selected option's hint in the trigger. */
  showHint?: boolean;
  className?: string;
}) {
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  const current = options[selectedIndex];
  const { active, setActive, move } = useListNavigation(options.length, open, selectedIndex);

  const pick = (option: ImageSelectOption<V>) => {
    onChange(option.value);
    setOpen(false);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const step = layout === 'grid' ? 2 : 1;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) setOpen(true);
      else move(event.key === 'ArrowDown' ? step : -step);
    } else if (open && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
      event.preventDefault();
      move(event.key === 'ArrowRight' ? 1 : -1);
    } else if (open && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      const option = options[active];
      if (option) pick(option);
    } else if (open && event.key === 'Tab') {
      setOpen(false);
    } else if (open && event.key === 'Home') {
      event.preventDefault();
      setActive(0);
    } else if (open && event.key === 'End') {
      event.preventDefault();
      setActive(options.length - 1);
    }
  };

  return (
    <>
      <button
        tabIndex={0}
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={onKeyDown}
        className={cn('image-select nodrag', `image-select--${size}`, className)}
      >
        {current ? <OptionArt option={current} size="sm" /> : null}
        <span className="image-select__text">
          <span className="image-select__label">{current?.label ?? label}</span>
          {showHint && current?.hint ? (
            <span className="image-select__hint">{current.hint}</span>
          ) : null}
        </span>
        <ChevronDownIcon className="image-select__chevron" aria-hidden />
      </button>
      <Listbox
        id={id}
        open={open}
        anchorRef={triggerRef}
        onClose={() => setOpen(false)}
        options={options}
        selected={value}
        active={active}
        onHover={setActive}
        onPick={pick}
        layout={layout}
        label={label}
      />
    </>
  );
}

const normalize = (text: string) => text.trim().toLowerCase();

/**
 * Free-text field with picture suggestions. The suggestion matching the
 * current text paints its picture inside the field, so a typed "Google" shows
 * the logo too.
 */
export function ImageCombobox({
  value,
  options,
  onChange,
  label,
  placeholder,
  fallbackArt,
  className,
}: {
  value: string;
  options: readonly ImageSelectOption[];
  onChange: (value: string) => void;
  label: string;
  placeholder?: string;
  /** Shown in the field while the text matches no suggestion. */
  fallbackArt?: ReactNode;
  className?: string;
}) {
  const id = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState<string | null>(null);
  const matched = options.find(
    (option) => normalize(option.label) === normalize(value) || option.value === value,
  );
  const filtered = useMemo(() => {
    const q = normalize(query ?? '');
    if (!q) return options;
    return options.filter(
      (option) => normalize(option.label).includes(q) || normalize(option.hint ?? '').includes(q),
    );
  }, [options, query]);
  const { active, setActive, move } = useListNavigation(filtered.length, open, -1);

  const pick = (option: ImageSelectOption) => {
    onChange(option.label);
    setQuery(null);
    setOpen(false);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) setOpen(true);
      else move(event.key === 'ArrowDown' ? 1 : -1);
    } else if (open && event.key === 'Enter' && active >= 0) {
      // Only swallow Enter when a suggestion is highlighted — otherwise the
      // prep card's Enter-advances-to-next-section flow keeps working.
      const option = filtered[active];
      if (option) {
        event.preventDefault();
        event.stopPropagation();
        pick(option);
      }
    } else if (open && event.key === 'Tab') {
      setOpen(false);
    }
  };

  return (
    <div ref={wrapRef} className={cn('image-combobox nodrag', className)}>
      <span className="image-combobox__art" aria-hidden>
        {matched ? (
          <OptionArt option={matched} size="sm" />
        ) : (
          <span className="image-select__art image-select__art--sm image-select__art--ghost">
            {fallbackArt}
          </span>
        )}
      </span>
      <input
        role="combobox"
        aria-label={label}
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
        value={value}
        placeholder={placeholder}
        onClick={() => setOpen(true)}
        onBlur={() => {
          setOpen(false);
          setQuery(null);
        }}
        onChange={(event) => {
          onChange(event.target.value);
          setQuery(event.target.value);
          setActive(-1);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
        className="image-combobox__input"
      />
      <ChevronDownIcon className="image-select__chevron" aria-hidden />
      <Listbox
        id={id}
        open={open && filtered.length > 0}
        anchorRef={wrapRef}
        onClose={() => setOpen(false)}
        options={filtered}
        selected={matched?.value ?? null}
        active={active}
        onHover={setActive}
        onPick={pick}
        layout="list"
        label={label}
      />
    </div>
  );
}
