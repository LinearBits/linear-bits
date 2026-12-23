import { useMemo, type CSSProperties, type MouseEvent } from 'react';
import { AtomIcon } from 'lucide-react';
import { sanitizeSvg } from '@linearbits/shared/ui/sanitizeSvg';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import {
  ORBIT_REACTIONS,
  ORBIT_SHELL_COUNT,
  orbitReactionMeta,
  type OrbitReaction,
} from '@/lib/orbit/reactions';
import { layoutOrbit } from '@/lib/orbit/orbitGeometry';
import type { OrbitElectron, OrbitSnapshot } from '@/platform';
import { ProfileCharacterAvatar } from '@/shell/ProfileCharacterAvatar';
import { orbitCopy } from './orbitCopy';
import { orbitShellFromTarget } from './orbitFocus';
import { ORBIT_ICONS } from './orbitIcons';

export type OrbitNucleusGlyph = string | (() => string);

/** Electron button diameter in px (1.85rem at 16px), for ring spacing. */
const ELECTRON_SIZE = 30;
const FACE_SIZE = 22;
export const ORBIT_MAX_PER_SHELL = 12;
/** Level keys sit on a shared radial, just east of 12 o'clock. */
const KEY_ANGLE = -0.42 * Math.PI;
/** "+N" pills sit bottom-left so they never cover the keys. */
const MORE_ANGLE = (3 * Math.PI) / 4;
/** Outer shells drift slower, like real orbits. */
const SPIN_SECONDS = [70, 85, 100, 115];

/**
 * The atom: one ring per recall vote, innermost = Clicks, and every reactor
 * placed on the ring they chose as a small character face. Faces drift with
 * their shell and stay upright; hover pauses the drift so a person can be
 * read. Each ring carries its own grade key — that is the picker — so the
 * atom can fill the stage. The viewer's own face carries a halo; a shell
 * past the face cap collapses its remainder into a "+N" pill.
 *
 * `readOnly` draws the keys as plain counts: a signed-out viewer has no vote
 * to save, so a key that only opened the sign-in sheet would be a lie.
 */
export function OrbitAtom({
  snapshot,
  size = 308,
  viewerId = null,
  nucleusGlyph,
  focusShell = null,
  mine = null,
  busy = false,
  readOnly = false,
  onFocusShell,
  onPickShell,
  onPickElectron,
  className,
}: {
  readonly snapshot: OrbitSnapshot;
  readonly size?: number;
  readonly viewerId?: string | null;
  /**
   * Inner SVG markup for the centre (0 0 48 48, currentColor strokes) — the
   * problem's own mnemonic glyph from `glyphFor`. A function is resolved only
   * when the atom actually renders.
   */
  readonly nucleusGlyph?: OrbitNucleusGlyph | undefined;
  /** Dim every shell except this one — a hovered face or key shares it. */
  readonly focusShell?: OrbitReaction | null;
  readonly mine?: OrbitReaction | null;
  readonly busy?: boolean;
  /** Keys become non-interactive counts; nothing on the atom can change a vote. */
  readonly readOnly?: boolean;
  readonly onFocusShell?: ((shell: OrbitReaction | null) => void) | undefined;
  /** Pick a shell; the key on that ring is the control. */
  readonly onPickShell?: ((shell: OrbitReaction) => void) | undefined;
  readonly onPickElectron?: ((electron: OrbitElectron) => void) | undefined;
  readonly className?: string;
}) {
  const counts = useMemo(() => {
    const map = new Map<OrbitReaction, number>();
    for (const level of snapshot.levels) map.set(level.reaction, level.count);
    return map;
  }, [snapshot.levels]);
  const layout = useMemo(
    () =>
      layoutOrbit({
        size,
        shells: ORBIT_SHELL_COUNT,
        electrons: snapshot.electrons.map((electron) => ({
          id: electron.profileId,
          shell: orbitReactionMeta(electron.reaction).shell,
        })),
        maxPerShell: ORBIT_MAX_PER_SHELL,
        electronSize: ELECTRON_SIZE,
      }),
    [size, snapshot.electrons],
  );
  const byId = useMemo(
    () => new Map(snapshot.electrons.map((electron) => [electron.profileId, electron])),
    [snapshot.electrons],
  );
  const glyph = useMemo(
    () => (typeof nucleusGlyph === 'function' ? nucleusGlyph() : nucleusGlyph),
    [nucleusGlyph],
  );
  const summary = ORBIT_REACTIONS.map((meta) => `${meta.label} ${counts.get(meta.key) ?? 0}`).join(
    ', ',
  );
  const { center } = layout;

  const onMouseOver = (event: MouseEvent<HTMLDivElement>) => {
    const shell = orbitShellFromTarget(event.target);
    if (shell) onFocusShell?.(shell);
  };

  return (
    <div
      className={cn('orb-atom', className)}
      style={{ width: size, height: size }}
      data-focus={focusShell ?? undefined}
      role="group"
      aria-label={orbitCopy.atomLabel(summary)}
      onMouseOver={onFocusShell ? onMouseOver : undefined}
      onMouseLeave={onFocusShell ? () => onFocusShell(null) : undefined}
    >
      <span aria-hidden className="orb-atom__atmosphere" />

      {layout.rings.map((ring) => {
        const meta = ORBIT_REACTIONS[ring.shell]!;
        const count = counts.get(meta.key) ?? 0;
        const diameter = ring.radius * 2;
        return (
          <span
            key={meta.key}
            aria-hidden
            data-shell={meta.key}
            className={cn('orb-atom__shell', `orb-tone-${meta.tone}`)}
            style={
              {
                width: diameter,
                height: diameter,
                '--orb-spin': `${SPIN_SECONDS[ring.shell] ?? 90}s`,
              } as CSSProperties
            }
          >
            <span
              data-shell={meta.key}
              className={cn('orb-atom__ring', count === 0 && 'orb-atom__ring--empty')}
            />
          </span>
        );
      })}

      <span
        aria-hidden
        className="orb-atom__nucleus"
        style={{ width: layout.nucleusRadius * 2, height: layout.nucleusRadius * 2 }}
      >
        {glyph ? (
          <svg
            viewBox="0 0 48 48"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.7}
            strokeLinecap="round"
            strokeLinejoin="round"
            dangerouslySetInnerHTML={{ __html: sanitizeSvg(glyph) }}
          />
        ) : (
          <AtomIcon />
        )}
      </span>

      {layout.rings.map((ring) => {
        const placed = layout.electrons.filter((slot) => slot.shell === ring.shell);
        if (!placed.length) return null;
        const meta = ORBIT_REACTIONS[ring.shell]!;
        return (
          <div
            key={`shell-${meta.key}`}
            className="orb-atom__carousel"
            data-shell={meta.key}
            style={
              {
                '--orb-spin': `${SPIN_SECONDS[ring.shell] ?? 90}s`,
                '--orb-radius': `${ring.radius}px`,
              } as CSSProperties
            }
          >
            {placed.map((slot) => {
              const electron = byId.get(slot.id);
              return electron ? (
                <OrbitElectronFace
                  key={electron.profileId}
                  electron={electron}
                  mine={electron.profileId === viewerId}
                  angle={slot.angle}
                  onPick={onPickElectron}
                />
              ) : null;
            })}
          </div>
        );
      })}

      {layout.rings.map((ring) => {
        const meta = ORBIT_REACTIONS[ring.shell];
        if (!meta) return null;
        // Faces cut here past the per-shell cap, plus the reactors the server
        // only counted (it returns a capped page of faces per shell).
        const extra = (layout.overflow[ring.shell] ?? 0) + (snapshot.overflow[meta.key] ?? 0);
        if (extra <= 0) return null;
        return (
          <span
            key={`more-${meta.key}`}
            className={cn('orb-atom__more', `orb-tone-${meta.tone}`)}
            data-shell={meta.key}
            style={{
              left: center + ring.radius * Math.cos(MORE_ANGLE),
              top: center + ring.radius * Math.sin(MORE_ANGLE),
            }}
            aria-label={`${extra} more on ${meta.label}`}
          >
            {orbitCopy.overflow(extra)}
          </span>
        );
      })}

      <div
        className="orb-atom__keys"
        role="group"
        aria-label={readOnly ? orbitCopy.countsLabel : orbitCopy.pickerLabel}
      >
        {layout.rings.map((ring) => {
          const meta = ORBIT_REACTIONS[ring.shell]!;
          const Icon = ORBIT_ICONS[meta.icon];
          const pressed = mine === meta.key;
          const count = counts.get(meta.key) ?? 0;
          return (
            <span
              key={`key-${meta.key}`}
              className="orb-atom__key-slot"
              style={{
                left: center + ring.radius * Math.cos(KEY_ANGLE),
                top: center + ring.radius * Math.sin(KEY_ANGLE),
              }}
            >
              {readOnly ? (
                <span
                  className={cn('orb-atom__key orb-atom__key--readonly', `orb-tone-${meta.tone}`)}
                  data-shell={meta.key}
                  aria-label={orbitCopy.countLabel(meta.label, count)}
                  title={meta.hint}
                >
                  <Icon aria-hidden />
                  {meta.label}
                  <b>{count}</b>
                </span>
              ) : (
                <Tooltip label={meta.hint} side="top">
                  <button
                    tabIndex={busy ? -1 : 0}
                    type="button"
                    className={cn('orb-atom__key', `orb-tone-${meta.tone}`)}
                    data-shell={meta.key}
                    aria-pressed={pressed}
                    aria-label={`${meta.label}: ${meta.hint}`}
                    disabled={busy}
                    onClick={() => onPickShell?.(meta.key)}
                  >
                    <Icon aria-hidden />
                    {meta.label}
                    <b>{count}</b>
                  </button>
                </Tooltip>
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
}

function OrbitElectronFace({
  electron,
  mine,
  angle,
  onPick,
}: {
  readonly electron: OrbitElectron;
  readonly mine: boolean;
  readonly angle: number;
  readonly onPick?: ((electron: OrbitElectron) => void) | undefined;
}) {
  const meta = orbitReactionMeta(electron.reaction);
  const name = electron.displayName || orbitCopy.formerLearner;
  const label = orbitCopy.electronLabel(name, meta.label);
  return (
    <span className="orb-atom__slot" style={{ '--orb-angle': `${angle}rad` } as CSSProperties}>
      <span className="orb-atom__spin">
        <Tooltip
          label={
            electron.excerpt ? (
              <>
                <b>{label}</b>
                <br />
                {electron.excerpt}
              </>
            ) : (
              label
            )
          }
          side="top"
        >
          <button
            tabIndex={0}
            type="button"
            className={cn(
              'orb-atom__electron',
              `orb-tone-${meta.tone}`,
              mine && 'orb-atom__electron--mine',
            )}
            data-profile-id={electron.profileId}
            data-shell={meta.key}
            aria-label={electron.excerpt ? `${label}: ${electron.excerpt}` : label}
            aria-current={mine ? 'true' : undefined}
            onClick={() => onPick?.(electron)}
          >
            <ProfileCharacterAvatar
              seed={electron.avatarSeed}
              size={FACE_SIZE}
              decorative
              hint={false}
            />
          </button>
        </Tooltip>
      </span>
    </span>
  );
}
