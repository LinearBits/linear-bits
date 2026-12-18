import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IMPORTED_DATA } from './manifest';

const makeImportedPlugin = vi.hoisted(() => vi.fn());
const invalidateSimulator = vi.hoisted(() => vi.fn());

vi.mock('./factory', () => ({ makeImportedPlugin }));
vi.mock('./simulators/runtime', () => ({ invalidateSimulator }));

import { invalidateRuntimeImportedAnimation, loadImportedAnimation } from './runtimeImported';

describe('runtime imported cache', () => {
  beforeEach(() => {
    invalidateRuntimeImportedAnimation();
    makeImportedPlugin.mockReset();
    makeImportedPlugin.mockImplementation(async (problem: { id: string }) => ({
      meta: { id: problem.id },
    }));
  });

  it('retains only the eight most recently used imported plugins', async () => {
    const ids = IMPORTED_DATA.slice(0, 9).map(({ id }) => id);
    for (const id of ids.slice(0, 8)) await loadImportedAnimation(id);
    const first = await loadImportedAnimation(ids[0]);
    await loadImportedAnimation(ids[8]);
    expect(await loadImportedAnimation(ids[0])).toBe(first);
    await loadImportedAnimation(ids[1]);
    expect(makeImportedPlugin).toHaveBeenCalledTimes(10);
  });

  it('does not retain a load invalidated while in flight', async () => {
    const id = IMPORTED_DATA[0].id;
    let resolve!: (value: { meta: { id: string } }) => void;
    makeImportedPlugin.mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      }),
    );
    const first = loadImportedAnimation(id);
    expect(loadImportedAnimation(id)).toBe(first);
    invalidateRuntimeImportedAnimation(id);
    const second = await loadImportedAnimation(id);
    resolve({ meta: { id } });
    expect(await first).not.toBe(second);
    expect(await loadImportedAnimation(id)).toBe(second);
    expect(makeImportedPlugin).toHaveBeenCalledTimes(2);
  });
});
