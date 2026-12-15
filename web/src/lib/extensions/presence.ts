/**
 * Whether any platform extension module or npm course pack is installed,
 * computed from file names and the tiny generated count sidecar so the app
 * shell can skip the extension runtime on cold boot without loading any module.
 * The build narrows the glob to the modules `inTreeModules.ts` loads (see
 * `scripts/viteErpSuites.mts`), so ERP manifests stay off the boot graph.
 */
import { DISCOVERED_NPM_PACK_COUNT } from '@/lib/_generated/discoveredPacksPresence';

const inTree = Object.keys(
  import.meta.glob(['../../modules/*/*/module.ts', '!../../modules/*/_*/module.ts']),
);

export const HAS_EXTENSION_PACKS = inTree.length + DISCOVERED_NPM_PACK_COUNT > 0;
