import { useState, type ReactNode } from 'react';
import { distinctAdminViews } from '@admin/shell/console/adminConsoleLayout';
import type { AdminChannelDef, AdminLayoutPreset } from '@admin/shell/console';

/**
 * Stand-in for `AdminConsoleCanvas` in workbench tests, and the drift guard for
 * the one seam the real canvas cannot check.
 *
 * WHY THIS EXISTS
 *
 * Every console workbench declares its panels twice: once as a `CHANNELS` table
 * of {@link import('@admin/shell/console').AdminChannelDef} entries, and once as
 * a `case` arm inside its own `renderPanel(kind)` switch. Nothing connects the
 * two. Add a channel to the table and forget the arm and the switch falls
 * through to `default`, so the console draws the panel's card, its title and its
 * chrome around an empty body — which reads as a panel whose contents failed to
 * load, not as a missing arm.
 *
 * The real canvas cannot catch that: it mounts only the panels of the open
 * view, so a forgotten arm can sit unnoticed behind a view nobody opened. This probe renders EVERY declared channel and records
 * what `renderPanel` handed back for each kind, so one assertion per workbench —
 * `expect(unrenderedConsoleChannels()).toEqual([])` — fails on the arm that was
 * never written.
 *
 * WHY IT IS SHARED
 *
 * Five workbench test files had each hand-rolled their own version of this mock,
 * and none of them recorded anything: the canvas was stubbed purely to get the
 * panel bodies on screen. This is that harness with the recording added, so the
 * guard costs a test file one `it`, not its own scaffolding.
 *
 * The per-panel toggle unmounts and remounts a panel's body, which is what a
 * view switch does to every panel in the real canvas — so a test asking "does
 * an unsubmitted filter survive a remount?" has a cheap way to exercise it.
 */
type ProbedConsoleChannel = {
  kind: string;
  /** False when `renderPanel` returned nothing for a channel the workbench declared. */
  rendered: boolean;
};

/**
 * Last render's verdict per channel kind, written during the probe's render.
 *
 * A module-level record rather than component state on purpose: the assertion
 * runs outside React, after the workbench has settled, and the kinds it needs to
 * name are the ones the workbench itself passed in. Vitest gives each test file
 * its own module registry, so two files cannot see each other's entries; within
 * a file, call {@link resetConsoleChannelProbe} between renders.
 */
const probed = new Map<string, ProbedConsoleChannel>();

/** Declared channels no view offers, from the last render. */
let unreachable: string[] = [];

/** Drop every recorded channel. Call in `afterEach` alongside `cleanup()`. */
export function resetConsoleChannelProbe(): void {
  probed.clear();
  unreachable = [];
}

/**
 * Declared channels that no view the real canvas would offer ever shows — a panel that exists in code but that an
 * operator can never open. Empty when every panel is reachable.
 */
export function unreachableConsoleChannels(): string[] {
  return [...unreachable];
}

/** Every channel the probe has rendered since the last reset. */
function probedConsoleChannels(): ProbedConsoleChannel[] {
  return [...probed.values()];
}

/**
 * The declared channel kinds whose `renderPanel` returned nothing — empty when
 * the switch covers the table. Kinds, not a boolean, so a failure names the arm
 * that is missing.
 */
export function unrenderedConsoleChannels(): string[] {
  return probedConsoleChannels()
    .filter((channel) => !channel.rendered)
    .map((channel) => channel.kind);
}

type ConsoleCanvasProbeProps = {
  channels: readonly AdminChannelDef[];
  renderPanel: (kind: string) => ReactNode;
  barExtra?: ReactNode;
  presets?: readonly AdminLayoutPreset[];
  defaultPresetId?: string;
};

export function ConsoleCanvasProbe({
  channels,
  renderPanel,
  barExtra,
  presets,
  defaultPresetId,
}: ConsoleCanvasProbeProps) {
  const [collapsed, setCollapsed] = useState<readonly string[]>([]);
  if (presets) {
    const shown = new Set(
      distinctAdminViews(presets, defaultPresetId ?? '', channels).flatMap((view) =>
        view.columns.flatMap((column) => column.kinds),
      ),
    );
    unreachable = channels
      .filter((channel) => !shown.has(channel.kind))
      .map((channel) => channel.kind);
  } else {
    // A workbench that passes no presets would make the reachability check vacuous.
    unreachable = ['(no presets passed to the canvas)'];
  }
  return (
    <div>
      <div data-testid="console-bar">{barExtra}</div>
      {channels.map((channel) => {
        if (collapsed.includes(channel.kind)) {
          return (
            <section key={channel.kind} data-testid={`panel-${channel.kind}`}>
              <button
                tabIndex={0}
                type="button"
                aria-label={`Toggle ${channel.kind} panel`}
                onClick={() => setCollapsed((kinds) => kinds.filter((k) => k !== channel.kind))}
              />
            </section>
          );
        }
        const body = renderPanel(channel.kind);
        // Recorded in render because that is the only place the returned node
        // exists: the DOM cannot tell a panel that rendered nothing apart from
        // one whose arm returned an empty fragment for a legitimate reason.
        probed.set(channel.kind, {
          kind: channel.kind,
          rendered: body !== null && body !== undefined && body !== false,
        });
        return (
          <section key={channel.kind} data-testid={`panel-${channel.kind}`}>
            <button
              tabIndex={0}
              type="button"
              aria-label={`Toggle ${channel.kind} panel`}
              onClick={() => setCollapsed((kinds) => [...kinds, channel.kind])}
            />
            {body}
          </section>
        );
      })}
    </div>
  );
}
