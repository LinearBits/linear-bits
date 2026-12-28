import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { ImagesIcon, Loader2Icon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { focusRing } from '@linearbits/design/ui/typography';
import { useAnchoredPopover } from '@linearbits/shared/ui/useAnchoredPopover';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { CharacterAvatarPopover } from '@/components/shared/CharacterAvatarPopover';
import { CityGuideMark, CityGuideSigil } from '@/components/shared/CityGuideMark';
import { useAuth } from '@/platform/session/authContext';
import {
  PROFILE_CHARACTER_PICKER_ATTR,
  PROFILE_CHARACTERS,
  normalizeProfileCharacterId,
  profileCharacter,
  type ProfileCharacterId,
} from './profileCharacter';
import './profile-character.css';

const CAST_LAST_INDEX = PROFILE_CHARACTERS.length - 1;

function nextCastIndex(current: number, key: string): number | null {
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return current >= CAST_LAST_INDEX ? 0 : current + 1;
    case 'ArrowLeft':
    case 'ArrowUp':
      return current <= 0 ? CAST_LAST_INDEX : current - 1;
    case 'Home':
      return 0;
    case 'End':
      return CAST_LAST_INDEX;
    default:
      return null;
  }
}

function CharacterFace({
  characterId,
  name,
  size,
  ring,
  className,
  hero,
  portraitUrl,
}: {
  readonly characterId: ProfileCharacterId;
  readonly name?: string | undefined;
  readonly size: number;
  readonly ring?: string | undefined;
  readonly className?: string | undefined;
  readonly hero?: boolean;
  readonly portraitUrl?: string | undefined;
}) {
  const character = profileCharacter(characterId);
  const src = (hero ? portraitUrl : undefined) ?? character.portraitThumb;
  // Keyed to the image: a boolean stuck on the sigil for every face picked
  // after one portrait failed to load (offline, a CDN blip).
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = failedSrc === src;
  const label = name?.trim() ?? '';
  // Hero mode serves the full 1024² portrait and lifts the 160px chrome cap;
  // sizing moves to CSS so a container query can drive it, because an inline
  // width/height would beat any stylesheet rule.
  const safeSize = Number.isFinite(size)
    ? Math.min(hero ? 512 : 160, Math.max(16, Math.round(size)))
    : 40;

  return (
    <span
      className={cn('profile-character', className)}
      data-hero={hero ? 'true' : undefined}
      style={
        {
          ...(hero ? {} : { width: safeSize, height: safeSize }),
          boxShadow: ring
            ? `0 0 0 2px ${ring}, 0 10px 24px color-mix(in srgb, var(--accent) 22%, transparent)`
            : undefined,
        } satisfies CSSProperties
      }
      role={label ? 'img' : undefined}
      aria-label={label ? `${label} avatar, ${character.name}` : undefined}
      aria-hidden={label ? undefined : true}
    >
      {failed ? (
        <span className="profile-character__sigil">
          <CityGuideSigil guideId={character.id} />
        </span>
      ) : (
        <img
          src={src}
          alt=""
          width={safeSize}
          height={safeSize}
          decoding="async"
          loading={hero ? 'eager' : 'lazy'}
          {...(hero ? { fetchPriority: 'high' as const } : {})}
          onError={() => setFailedSrc(src)}
        />
      )}
    </span>
  );
}

function CharacterPicker({
  open,
  selectedId,
  saving,
  error,
  triggerRef,
  panelRef,
  panelStyle,
  ready,
  onPick,
  onClose,
}: {
  readonly open: boolean;
  readonly selectedId: ProfileCharacterId;
  readonly saving: boolean;
  readonly error: string | null;
  readonly triggerRef: RefObject<HTMLButtonElement | null>;
  readonly panelRef: RefObject<HTMLDivElement | null>;
  readonly panelStyle: CSSProperties | undefined;
  readonly ready: boolean;
  readonly onPick: (id: ProfileCharacterId) => void;
  readonly onClose: () => void;
}) {
  const titleId = useId();
  const descriptionId = useId();
  const castRef = useRef<HTMLDivElement>(null);
  const [draftId, setDraftId] = useState(selectedId);

  useEffect(() => {
    if (open) setDraftId(selectedId);
  }, [open, selectedId]);

  useFocusTrap(open, panelRef, {
    onEscape: onClose,
    initialFocusSelector: '[data-selected="true"]',
    restoreFocusRef: triggerRef,
  });

  const highlight = (id: ProfileCharacterId) => {
    setDraftId(id);
    castRef.current?.querySelector<HTMLButtonElement>(`[data-character-id="${id}"]`)?.focus();
  };

  const onCastKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
      return;
    }
    const index = PROFILE_CHARACTERS.findIndex((member) => member.id === draftId);
    const next = nextCastIndex(index < 0 ? 0 : index, event.key);
    if (next === null) return;
    event.preventDefault();
    highlight(PROFILE_CHARACTERS[next]!.id);
  };

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      {...{ [PROFILE_CHARACTER_PICKER_ATTR]: '' }}
      style={panelStyle}
      className={cn('profile-character-picker fixed', !ready && 'invisible')}
      onKeyDown={(event) => {
        if (event.key === 'Escape') event.stopPropagation();
      }}
    >
      <div className="profile-character-picker__head">
        <p className="profile-character-picker__eyebrow">BigO City</p>
        <h2 id={titleId} className="profile-character-picker__title">
          Choose your character
        </h2>
        <p id={descriptionId} className="profile-character-picker__sub">
          This face is your profile image. Buffer is the default.
        </p>
      </div>
      <div
        ref={castRef}
        className="profile-character-picker__cast"
        role="radiogroup"
        aria-label="Profile characters"
        onKeyDown={onCastKeyDown}
      >
        {PROFILE_CHARACTERS.map((member) => {
          const selected = member.id === draftId;
          return (
            <CharacterAvatarPopover
              key={member.id}
              name={member.name}
              subtitle={member.title}
              description={member.description}
            >
              <button
                type="button"
                role="radio"
                aria-checked={selected}
                tabIndex={selected ? 0 : -1}
                disabled={saving}
                className="profile-character-choice"
                data-character-id={member.id}
                data-selected={selected ? 'true' : undefined}
                onClick={() => onPick(member.id)}
              >
                <CityGuideMark guideId={member.id} size="lg" hint={false} />
                <b>{member.name}</b>
                <span>{member.title}</span>
              </button>
            </CharacterAvatarPopover>
          );
        })}
      </div>
      {error ? (
        <p role="alert" className="profile-character-picker__error">
          {error}
        </p>
      ) : null}
    </div>,
    document.body,
  );
}

/**
 * Customer profile image. Always a BigO City character (Buffer when the stored
 * seed is missing or is a leftover random hash). When `editable`, the face
 * opens a popover to pick another cast member — no uploads.
 */
export function ProfileCharacterAvatar({
  seed,
  name,
  size = 40,
  ring,
  className,
  editable = false,
  decorative = false,
  hero = false,
  portraitUrl,
  hint = true,
}: {
  readonly seed: string;
  readonly name?: string;
  readonly size?: number;
  readonly ring?: string;
  readonly className?: string;
  readonly editable?: boolean;
  /** Hide the face from AT when a parent control already names the person. */
  readonly decorative?: boolean;
  /**
   * Hero use: serves the full-resolution portrait instead of the 128px thumb,
   * lifts the 160px cap, and hands sizing to CSS. For the one place on a page
   * where the face is the subject rather than a chrome affordance.
   */
  readonly hero?: boolean;
  /**
   * Full 1024² CDN portrait for `hero` use. Passed in rather than looked up,
   * because resolving a catalog URL needs the ~98 KB asset manifest and this
   * component renders in the header on first paint. Hero callers already hold
   * the full cast; without it a hero face keeps the 128² thumbnail.
   */
  readonly portraitUrl?: string | undefined;
  /** Hover card with this character's description. Off when a parent already explains the face. */
  readonly hint?: boolean;
}) {
  const { updateMyProfile } = useAuth();
  const character = profileCharacter(seed);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const close = () => {
    if (saving) return;
    setOpen(false);
    setError(null);
  };

  const { panelRef, pos, panelStyle } = useAnchoredPopover({
    open,
    onClose: close,
    align: 'left',
    panelWidth: 328,
    anchorRef: triggerRef,
    gap: 8,
  });

  const pick = async (id: ProfileCharacterId) => {
    if (id === normalizeProfileCharacterId(seed)) {
      setOpen(false);
      setError(null);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (typeof updateMyProfile !== 'function') {
        setError('Could not update your avatar — check your connection and try again.');
        return;
      }
      const result = await updateMyProfile({ avatar_seed: id });
      if (result.error) {
        setError('Could not update your avatar — check your connection and try again.');
        return;
      }
      setOpen(false);
    } catch {
      setError('Could not update your avatar — check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  const face = (
    <CharacterFace
      characterId={character.id}
      name={editable || decorative ? undefined : name}
      size={size}
      ring={ring}
      className={className}
      hero={hero}
      portraitUrl={portraitUrl}
    />
  );

  const withHint = (node: ReactNode) =>
    hint ? (
      <CharacterAvatarPopover
        name={character.name}
        subtitle={character.title}
        description={character.description}
      >
        {node}
      </CharacterAvatarPopover>
    ) : (
      node
    );

  if (!editable) return withHint(face);

  const showBadge = size >= 40;

  return (
    <div className="relative inline-grid shrink-0 place-items-center">
      {withHint(
        <button
          tabIndex={saving ? -1 : 0}
          ref={triggerRef}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={`Change profile image, currently ${character.name}`}
          disabled={saving}
          onClick={() => {
            setError(null);
            setOpen((current) => !current);
          }}
          className={cn('profile-character-trigger', focusRing)}
        >
          {face}
          {showBadge ? (
            <span className="profile-character-trigger__badge" aria-hidden>
              {saving ? (
                <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ImagesIcon className="h-3.5 w-3.5" />
              )}
            </span>
          ) : null}
        </button>,
      )}
      <CharacterPicker
        open={open}
        selectedId={character.id}
        saving={saving}
        error={error}
        triggerRef={triggerRef}
        panelRef={panelRef}
        panelStyle={panelStyle}
        ready={Boolean(pos)}
        onPick={(id) => void pick(id)}
        onClose={close}
      />
    </div>
  );
}
