import { AUTHORED_PROBLEM_DOJO_PLUGIN_IDS } from './_generated/problemDojoPluginIds';
import { normalizeProblemDojoSeedPluginId } from './problemDojoSeedHash';

const authoredPluginIds = new Set<string>(AUTHORED_PROBLEM_DOJO_PLUGIN_IDS);

export function isAuthoredProblemDojoPluginId(pluginId: string | null | undefined): boolean {
  const normalized = normalizeProblemDojoSeedPluginId(pluginId);
  return normalized ? authoredPluginIds.has(normalized) : false;
}
