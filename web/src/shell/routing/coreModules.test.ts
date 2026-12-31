import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CORE_MODULES } from '@/lib/extensions/coreModules';
import { FEATURE_FLAGS } from '@/lib/featureFlags';
import { ROUTE_FLAG_GATES } from '@/lib/navigation/routeDefs';

const goCatalog = [
  '../../../../backend/internal/app/core_modules.go',
  '../../../../backend/internal/app/learn_service_embedded.go',
]
  .map((rel) => readFileSync(new URL(rel, import.meta.url), 'utf8'))
  .join('\n');
const goModuleNames = new Set([...goCatalog.matchAll(/\{name: "([a-z0-9-]+)"/g)].map((m) => m[1]));

describe('core module catalog', () => {
  it('gives every gated route exactly one owning module whose switch the route checks', () => {
    const owners = new Map<string, string[]>();
    for (const module of CORE_MODULES) {
      for (const route of module.routes)
        owners.set(route, [...(owners.get(route) ?? []), module.id]);
    }
    for (const [route, gate] of Object.entries(ROUTE_FLAG_GATES)) {
      const owned = owners.get(route) ?? [];
      expect(owned, `route "${route}" needs exactly one core module`).toHaveLength(1);
      const module = CORE_MODULES.find((m) => m.id === owned[0])!;
      expect(
        gate.keys as readonly string[],
        `route "${route}" must check ${module.flag}`,
      ).toContain(module.flag);
    }
    for (const route of owners.keys()) {
      expect(ROUTE_FLAG_GATES, `module route "${route}" is not a gated route`).toHaveProperty(
        route,
      );
    }
  });

  it('keeps the erp switch on company screens inside the open /erp shell, not on the route', () => {
    expect(ROUTE_FLAG_GATES).not.toHaveProperty('erp');
    const erp = CORE_MODULES.find((m) => m.id === 'erp')!;
    expect(erp.flag).toBe('erp');
    expect(erp.routes).toEqual([]);
    expect(erp.backend).toEqual(['erp']);
  });

  it('uses unique kebab-case IDs, real core flags, and Go core module names', () => {
    expect(goModuleNames.size).toBeGreaterThan(10);
    const ids = CORE_MODULES.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const module of CORE_MODULES) {
      expect(module.id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(FEATURE_FLAGS).toHaveProperty(module.flag);
      expect(module.category.trim()).not.toBe('');
      for (const name of module.backend) {
        expect(goModuleNames, `${module.id} lists unknown Go core module "${name}"`).toContain(
          name,
        );
      }
    }
  });
});
