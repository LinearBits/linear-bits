// @vitest-environment happy-dom
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setLiveTechSkills } from '@/content/techSkillsLive';
import { useTechSkillsCatalog } from './useTechSkillsCatalog';

const pullTechSkills = vi.hoisted(() => vi.fn());
vi.mock('@/platform/api/contentApi', () => ({ pullTechSkills }));

const first = { symptom: 's1', rootCause: 'r1', mitigation: 'm1' };
const catalog = (second: object) => ({
  ok: true,
  status: 200,
  data: {
    categories: [],
    skills: [{ id: 'redis', name: 'Redis', summary: 'Cache', incidentPlaybooks: [first, second] }],
  },
});
const WITHHELD = catalog({ symptom: 's2', rootCause: '', mitigation: '', locked: true });
const OPEN = catalog({ symptom: 's2', rootCause: 'r2', mitigation: 'm2' });
const free = { viewerScope: 'a', canProDrills: false, proDrillsLocked: true };
const pro = { viewerScope: 'a', canProDrills: true, proDrillsLocked: false };
const unknown = { viewerScope: 'a', canProDrills: false, proDrillsLocked: false };

beforeEach(() => {
  pullTechSkills.mockReset();
  setLiveTechSkills(null);
});
afterEach(() => setLiveTechSkills(null));

const secondAnswer = (hook: { current: ReturnType<typeof useTechSkillsCatalog> }) =>
  hook.current.payload.skills[0]?.incidentPlaybooks?.[1]?.rootCause;

describe('useTechSkillsCatalog', () => {
  it('reloads once when an upgrade makes the withheld answers available', async () => {
    pullTechSkills.mockResolvedValueOnce(WITHHELD).mockResolvedValueOnce(OPEN);
    const { result, rerender } = renderHook((props) => useTechSkillsCatalog(props), {
      initialProps: free,
    });
    await waitFor(() => expect(secondAnswer(result)).toBe(''));
    rerender(unknown);
    expect(pullTechSkills).toHaveBeenCalledTimes(1);

    rerender(pro);
    await waitFor(() => expect(secondAnswer(result)).toBe('r2'));
    expect(pullTechSkills).toHaveBeenLastCalledWith({ fresh: true });
  });

  it('drops the answers when the plan ends', async () => {
    pullTechSkills.mockResolvedValueOnce(OPEN).mockResolvedValueOnce(WITHHELD);
    const { result, rerender } = renderHook((props) => useTechSkillsCatalog(props), {
      initialProps: pro,
    });
    await waitFor(() => expect(secondAnswer(result)).toBe('r2'));
    rerender(free);
    await waitFor(() => expect(secondAnswer(result)).toBe(''));
  });

  it('does not loop or blank the page when the reload keeps failing', async () => {
    pullTechSkills
      .mockResolvedValueOnce(WITHHELD)
      .mockResolvedValue({ ok: false, status: 503, error: 'down' });
    const { result, rerender } = renderHook((props) => useTechSkillsCatalog(props), {
      initialProps: pro,
    });
    await waitFor(() => expect(pullTechSkills).toHaveBeenCalledTimes(2));
    rerender({ ...pro });
    expect(pullTechSkills).toHaveBeenCalledTimes(2);
    expect(result.current.payload.skills).toHaveLength(1);
    expect(result.current.catalogError).toBeNull();
  });
});
