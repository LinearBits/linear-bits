import type { AdminInfo } from '@admin/shell/InfoPopover';
import type { AdminChannelDef, AdminLayoutPreset, AdminPanelNode } from './types';

export type AdminPanelColumn = {
  id: string;
  weight: number;
  panels: AdminPanelNode[];
};

function shownKinds(preset: AdminLayoutPreset): string[] {
  return preset.columns.flatMap((column) => column.kinds);
}

/** Two notes as one, each sentence once: sibling presets often open with the same caveat. */
function mergeNotes(into: AdminInfo['note'], from: AdminInfo['note']): AdminInfo['note'] {
  if (!from || from === into) return into;
  if (!into) return from;
  if (typeof into !== 'string' || typeof from !== 'string') return into;
  const sentences = into.split(/(?<=[.!?])\s+/);
  for (const sentence of from.split(/(?<=[.!?])\s+/)) {
    if (!sentences.includes(sentence)) sentences.push(sentence);
  }
  return sentences.join(' ');
}

/**
 * Folds one help card into another: `into` keeps its title, summary and related
 * views; points are appended once each and notes merged sentence by sentence.
 */
export function mergeAdminInfo<T extends Omit<AdminInfo, 'related'>>(
  into: T | undefined,
  from: Omit<AdminInfo, 'related'> | undefined,
): T | Omit<AdminInfo, 'related'> | undefined {
  if (!from) return into;
  if (!into) return from;
  const points = [...(into.points ?? [])];
  for (const point of from.points ?? []) if (!points.includes(point)) points.push(point);
  const note = mergeNotes(into.note, from.note);
  return { ...into, ...(points.length ? { points } : {}), ...(note ? { note } : {}) };
}

/**
 * The presets an operator can actually tell apart. Modules used to ship a
 * preset per arrangement — "Overview", "Ops", "Focus" over the same panels —
 * and every one looked like a view tab that changed nothing but the order. A
 * preset earns a tab only when it shows a panel the default and every earlier
 * view do not; the rest are dropped, in declaration order, and what their help
 * text says is folded into the view that already shows their panels.
 */
export function distinctAdminViews(
  presets: readonly AdminLayoutPreset[],
  defaultPresetId: string,
  channels: readonly AdminChannelDef[],
): AdminLayoutPreset[] {
  const declared = new Set(channels.map((channel) => channel.kind));
  const fallback = presets.find((preset) => preset.id === defaultPresetId) ?? presets[0];
  if (!fallback) return [];
  const covered = new Set(shownKinds(fallback));
  const kept = new Set([fallback.id]);
  for (const preset of presets) {
    if (kept.has(preset.id)) continue;
    const fresh = shownKinds(preset).filter((kind) => declared.has(kind) && !covered.has(kind));
    if (!fresh.length) continue;
    kept.add(preset.id);
    for (const kind of shownKinds(preset)) covered.add(kind);
  }
  const views = presets.filter((preset) => kept.has(preset.id)).map((preset) => ({ ...preset }));
  for (const dropped of presets) {
    if (kept.has(dropped.id) || !dropped.info) continue;
    const kinds = shownKinds(dropped);
    const host =
      views.find((view) => {
        const shown = new Set(shownKinds(view));
        return kinds.every((kind) => shown.has(kind));
      }) ?? views.find((view) => view.id === fallback.id)!;
    const merged = mergeAdminInfo(host.info, dropped.info);
    if (merged) host.info = merged;
  }
  return views;
}

/** Resolve a view into its columns of panels, in the order the module declared them. */
export function resolveAdminPanelColumns(
  channels: readonly AdminChannelDef[],
  preset: AdminLayoutPreset,
): AdminPanelColumn[] {
  const channelByKind = new Map(channels.map((channel) => [channel.kind, channel]));
  return preset.columns
    .map((column, index): AdminPanelColumn => ({
      id: `column:${index}`,
      weight: column.weight,
      panels: column.kinds
        .map((kind) => channelByKind.get(kind))
        .filter((channel): channel is AdminChannelDef => Boolean(channel))
        .map((channel) => ({
          id: `panel:${channel.kind}`,
          data: { kind: channel.kind, title: channel.label, accent: channel.accent },
        })),
    }))
    .filter((column) => column.panels.length > 0);
}
