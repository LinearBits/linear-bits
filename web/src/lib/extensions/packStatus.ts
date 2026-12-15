import type { ExtensionFlagReader } from './contributions';
import { coreModuleById } from './coreModules';
import { isInstalledPackActive } from './installedPacks';

export interface PackStatusTarget {
  readonly id: string;
  readonly featureFlag?: string | undefined;
  readonly requires?: readonly string[] | undefined;
  readonly featureFlags?: readonly { readonly key: string }[] | undefined;
}

export interface PackStatus {
  /** "Active", or why the module is off: "Needs Billing", "Module off", "Flag off". */
  label: string;
  active: boolean;
}

/**
 * Whether an installed pack or in-tree platform module is on, and if not, why.
 * The `/ext` catalog and the admin workbench share it so they never disagree.
 * Pass a reader that honours `configTrusted`, or a fail-closed core module
 * reads as on during a config outage.
 */
export function packStatus(pack: PackStatusTarget, flags: ExtensionFlagReader): PackStatus {
  const isOn = (key: string) => flags.isFlagEnabled(key);
  const blocked = (pack.requires ?? []).filter((id) => !isInstalledPackActive(id, isOn));
  if (blocked.length) {
    const names = blocked.map((id) => coreModuleById(id)?.title ?? id);
    return { label: `Needs ${names.join(', ')}`, active: false };
  }
  if (!isInstalledPackActive(pack.id, isOn)) return { label: 'Module off', active: false };
  // Without a module switch, a pack whose every flag is off has nothing to show.
  const keys = (pack.featureFlags ?? []).map((flag) => flag.key);
  if (!pack.featureFlag && keys.length && !keys.some(isOn))
    return { label: 'Flag off', active: false };
  return { label: 'Active', active: true };
}
