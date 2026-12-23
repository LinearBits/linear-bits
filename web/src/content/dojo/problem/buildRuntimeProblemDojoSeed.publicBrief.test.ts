import { describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { staticCatalog } from '@/content/staticCatalog';
import { READ_TIER_PUBLIC_BRIEFS } from '@/content/_generated/readTierPublicBriefs';
import { authoringProblemDojoSeeds } from './problemDojoAuthoring.testSupport';
import { buildRuntimeProblemDojoSeed } from './buildRuntimeProblemDojoSeed';
import { PROBLEM_DOJO_AUTHORED_TRAINING } from './problemDojoCatalog';
import { normalizeProblemDojoSeedPluginId } from './problemDojoSeedHash';

// Production aliases the paid brief bank to the runtime module (vite.config.ts);
// mirror that here so the rebuild reads read-tier public briefs like the client.
vi.mock('@/content/problemBriefs', async () => await import('@/content/runtimeProblemBriefs'));

describe('buildRuntimeProblemDojoSeed (production brief alias)', () => {
  it("reads the problem's public brief even when no problem page loaded its shard", async () => {
    const catalogPluginIds = new Set(
      staticCatalog.items.map((item) => normalizeProblemDojoSeedPluginId(item.pluginId)),
    );
    // Problems the rebuild files under their own plugin id (no catalog item in
    // this test catalog) and that derive a generated training model.
    const ids = Object.keys(authoringProblemDojoSeeds)
      .filter((id) => !catalogPluginIds.has(id) && !(id in PROBLEM_DOJO_AUTHORED_TRAINING))
      // The merged table, not the lazy lookup, so no shard is preloaded here.
      .filter((id) => READ_TIER_PUBLIC_BRIEFS[id]?.statements[1]?.trim())
      .slice(0, 3);
    expect(ids.length).toBeGreaterThan(0);
    const runtime = createTestRuntime();
    for (const id of ids) {
      const seed = await buildRuntimeProblemDojoSeed(id, runtime);
      expect(seed?.brief?.statements?.[1], id).toBe(READ_TIER_PUBLIC_BRIEFS[id]!.statements[1]);
    }
  });
});
