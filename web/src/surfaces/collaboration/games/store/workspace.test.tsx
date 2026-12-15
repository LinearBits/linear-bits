/**
 * @vitest-environment happy-dom
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from './storageKeys';
import { ArcadeShellProvider, useWorkspace } from './workspace';

describe('ArcadeShellProvider', () => {
  let api: ReturnType<typeof useWorkspace>;
  let root: Root;
  let container: HTMLDivElement;

  function Probe() {
    api = useWorkspace();
    return null;
  }

  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root.render(
        <ArcadeShellProvider>
          <Probe />
        </ArcadeShellProvider>,
      );
    });
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    document.documentElement.classList.remove('dark');
    localStorage.clear();
  });

  it('persists the arcade density under the ERP games prefix', () => {
    expect(api.density).toBe('cozy');
    act(() => api.setDensity('compact'));
    expect(api.density).toBe('compact');
    expect(localStorage.getItem(STORAGE_KEYS.GAMES_DENSITY)).toBe('compact');
    expect(STORAGE_KEYS.GAMES_DENSITY.startsWith('lb.erp.games.')).toBe(true);
  });

  it("follows the app's dark class instead of keeping its own theme", async () => {
    expect(api.theme).toBe('light');
    await act(async () => {
      document.documentElement.classList.add('dark');
      await Promise.resolve();
    });
    expect(api.theme).toBe('dark');
  });
});
