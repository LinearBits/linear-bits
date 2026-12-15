import { fnv1a32 } from '@/lib/utils/fnv1a';

/**
 * Where the rings and the electrons go.
 *
 * Pure geometry for the atom: concentric shells spaced between the nucleus and
 * the stage edge, and each shell's electrons spread evenly around it. Order on
 * a shell comes from a hash of the person's id rather than arrival order, so
 * a face keeps its neighbours when someone new lands on the same shell and the
 * layout is the same on every render and every device.
 */

interface OrbitElectronInput {
  readonly id: string;
  /** Shell index, 0 = innermost. */
  readonly shell: number;
}

export interface OrbitLayoutOptions {
  /** Stage width and height in px (the atom is square). */
  readonly size: number;
  readonly shells: number;
  readonly electrons: readonly OrbitElectronInput[];
  /** Faces drawn per shell before the rest collapse into a "+N" pill. */
  readonly maxPerShell?: number;
  /** Diameter of one face in px; sets the ring spacing and the edge margin. */
  readonly electronSize?: number;
  readonly nucleusRadius?: number;
}

interface OrbitRing {
  readonly shell: number;
  readonly radius: number;
}

interface OrbitPlacedElectron {
  readonly id: string;
  readonly shell: number;
  readonly x: number;
  readonly y: number;
  /** Radians, clockwise from 3 o'clock. */
  readonly angle: number;
}

export interface OrbitLayout {
  readonly center: number;
  readonly nucleusRadius: number;
  readonly rings: readonly OrbitRing[];
  readonly electrons: readonly OrbitPlacedElectron[];
  /** shell → electrons beyond `maxPerShell`, not placed. */
  readonly overflow: Readonly<Record<number, number>>;
}

const DEFAULT_MAX_PER_SHELL = 12;
const DEFAULT_ELECTRON_SIZE = 22;

const TWO_PI = Math.PI * 2;
/** Golden angle, so consecutive shells start at unrelated phases. */
const SHELL_PHASE = 2.399963;

/** FNV-1a, 32-bit. Deterministic and cheap; not for security. */
export const hashString = fnv1a32;

function finiteOr(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isFinite(value) ? value : fallback;
}

/** Radius of shell `shell` of `shells`, evenly spaced between nucleus and edge. */
export function shellRadius(
  shell: number,
  shells: number,
  size: number,
  nucleusRadius: number,
  electronSize: number,
): number {
  const inner = nucleusRadius + electronSize * 0.9;
  const outer = size / 2 - electronSize / 2 - 2;
  if (shells <= 1) return (inner + outer) / 2;
  const span = Math.max(0, outer - inner);
  return inner + (span * shell) / (shells - 1);
}

export function layoutOrbit(options: OrbitLayoutOptions): OrbitLayout {
  const size = Math.max(0, finiteOr(options.size, 0));
  const shells = Math.max(1, Math.round(finiteOr(options.shells, 1)));
  const maxPerShell = Math.max(1, Math.round(finiteOr(options.maxPerShell, DEFAULT_MAX_PER_SHELL)));
  const electronSize = Math.max(1, finiteOr(options.electronSize, DEFAULT_ELECTRON_SIZE));
  const nucleusRadius = Math.max(0, finiteOr(options.nucleusRadius, size * 0.12));
  const center = size / 2;

  const rings: OrbitRing[] = [];
  for (let shell = 0; shell < shells; shell += 1) {
    rings.push({ shell, radius: shellRadius(shell, shells, size, nucleusRadius, electronSize) });
  }

  const byShell = new Map<number, OrbitElectronInput[]>();
  for (const electron of options.electrons) {
    const shell = Math.round(electron.shell);
    if (!Number.isFinite(shell) || shell < 0 || shell >= shells) continue;
    const list = byShell.get(shell);
    if (list) list.push(electron);
    else byShell.set(shell, [electron]);
  }

  const electrons: OrbitPlacedElectron[] = [];
  const overflow: Record<number, number> = {};
  for (const [shell, list] of byShell) {
    // Hash order, not arrival order: a newcomer slots in between existing
    // faces instead of shoving every face along.
    const ordered = [...list].sort(
      (a, b) => hashString(a.id) - hashString(b.id) || a.id.localeCompare(b.id),
    );
    const shown = ordered.slice(0, maxPerShell);
    if (ordered.length > shown.length) overflow[shell] = ordered.length - shown.length;
    const radius = rings[shell]?.radius ?? 0;
    const step = TWO_PI / shown.length;
    const phase = SHELL_PHASE * shell - Math.PI / 2;
    shown.forEach((electron, index) => {
      const angle = phase + step * index;
      electrons.push({
        id: electron.id,
        shell,
        angle,
        x: center + radius * Math.cos(angle),
        y: center + radius * Math.sin(angle),
      });
    });
  }

  return { center, nucleusRadius, rings, electrons, overflow };
}
