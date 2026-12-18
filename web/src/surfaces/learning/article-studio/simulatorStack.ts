import { SIMULATOR_STACK_PART_1 } from './simulatorStackPart1';
import { SIMULATOR_STACK_PART_2 } from './simulatorStackPart2';
import { SIMULATOR_STACK_PART_3 } from './simulatorStackPart3';
import type { SimulatorSpec } from './simulatorStackTypes';

export type { SimulatorSpec } from './simulatorStackTypes';

export const SIMULATOR_STACK: readonly SimulatorSpec[] = [
  ...SIMULATOR_STACK_PART_1,
  ...SIMULATOR_STACK_PART_2,
  ...SIMULATOR_STACK_PART_3,
];

const BY_ID = new Map<string, SimulatorSpec>(SIMULATOR_STACK.map((spec) => [spec.id, spec]));

export const DEFAULT_SIMULATOR_ID = 'z-score-univariate';

export function getSimulatorSpec(id: string | undefined): SimulatorSpec {
  if (id && BY_ID.has(id)) return BY_ID.get(id)!;
  return BY_ID.get(DEFAULT_SIMULATOR_ID)!;
}

export function defaultSimulatorParams(spec: SimulatorSpec): Record<string, number> {
  const out: Record<string, number> = {};
  for (const param of spec.params) {
    out[param.key] = param.defaultValue;
  }
  return out;
}

export function searchSimulators(query: string, category?: string): SimulatorSpec[] {
  const needle = query.trim().toLocaleLowerCase();
  return SIMULATOR_STACK.filter((spec) => {
    if (category && category !== 'All' && spec.category !== category) return false;
    if (!needle) return true;
    const hay =
      `${spec.id} ${spec.title} ${spec.shortTitle} ${spec.subtitle} ${spec.category} ${spec.articleTitle} ${spec.formula} ${spec.takeaway}`.toLocaleLowerCase();
    return hay.includes(needle);
  });
}
