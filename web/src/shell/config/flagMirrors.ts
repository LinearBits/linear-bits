import type { SiteConfig } from '@linearbits/shared/api/usersApi';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { isFeatureEnabled, type FeatureFlagKey } from '@/lib/siteConfig';
import { setNotebookSkinEnabled } from '@/lib/content/notebookSkin';
import { setNotebookProblemSkinEnabled } from '@/lib/content/notebookProblemSkin';
import { setRunAttestationEnabled } from '@/store/persistence/runAttestationGate';
import { setExperimentsEnabled } from '@/lib/featureFlags/experimentsAccess';
import { setCodeRunnerEnabled } from '@/lib/run/codeRunnerGate';
import { setReferralsEnabled } from '@/shell/auth/referralsGate';
import { publishExtensionFlagConfig } from '@/lib/extensions/siteFlags';

/**
 * A flag whose value has to reach code that runs outside React.
 *
 * The route table resolves URLs, the notebook skin decides a lesson's layout,
 * and the run store fires attestation — none of them can call a hook, so the
 * provider pushes the resolved value into a module store instead. Registering
 * them here rather than hand-wiring each setter in the provider means a new
 * mirror is one line, and `featureFlags.invariants.test.ts` can prove every
 * registered key is a live flag.
 */
export type FlagMirror = {
  flag: FeatureFlagKey;
  /** Named for the failure message when a mirror throws mid-publish. */
  label: string;
  publish: (enabled: boolean, runtime?: AppRuntime) => void;
};

/**
 * Each `publish` wraps its setter rather than referencing it directly: building
 * this table at module scope would read every binding at import time, so a test
 * that partially mocks one of these modules would fail on an unrelated import
 * instead of on the call it actually cares about.
 */
export const FLAG_MIRRORS: readonly FlagMirror[] = [
  {
    flag: 'notebook_skin',
    label: 'notebook lesson skin',
    publish: (enabled, runtime) => setNotebookSkinEnabled(enabled, runtime),
  },
  {
    flag: 'notebook_skin',
    label: 'notebook problem skin',
    publish: (enabled, runtime) => setNotebookProblemSkinEnabled(enabled, runtime),
  },
  {
    flag: 'run_attestation',
    label: 'trusted-run attestation',
    publish: (enabled, runtime) => setRunAttestationEnabled(enabled, runtime),
  },
  {
    flag: 'experiments',
    label: 'experiments lab',
    publish: (enabled, runtime) => setExperimentsEnabled(enabled, runtime),
  },
  {
    flag: 'code_runner',
    label: 'code execution',
    publish: (enabled, runtime) => setCodeRunnerEnabled(enabled, runtime),
  },
  {
    flag: 'referrals',
    label: 'referral claim',
    publish: (enabled, runtime) => setReferralsEnabled(enabled, runtime),
  },
];

/**
 * Push every mirrored flag into its module store.
 *
 * `configTrusted` rides along because the mirrors must agree with the hooks:
 * `run_attestation` fails closed, so a session that never got a config answer
 * has to see the same `false` in the store that a component would see from
 * `useFeatureFlag`.
 */
export function publishFlagMirrors(
  config: SiteConfig,
  configTrusted: boolean,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  for (const mirror of FLAG_MIRRORS) {
    mirror.publish(isFeatureEnabled(config, mirror.flag, { configTrusted }), runtime);
  }
  // Extension module switches (pack flags and core module switches) for the
  // scratch runner and editor language list.
  publishExtensionFlagConfig(config, configTrusted, runtime);
}
