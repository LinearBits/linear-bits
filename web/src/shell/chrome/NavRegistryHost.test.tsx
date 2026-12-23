/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { useMemo, useState } from 'react';
import { BookOpenIcon } from 'lucide-react';
import type { NavRegistry } from './navItems';
import { NavRegistryHost } from './NavRegistryHost';
import { useNavRegistry } from '@/shell/navRegistryContext';

const built = vi.hoisted(() => ({ primary: [], sidebar: [], groups: [] }));
const useNavItems = vi.hoisted(() => vi.fn((): NavRegistry => built));
vi.mock('./navItems', () => ({ useNavItems }));

describe('NavRegistryHost', () => {
  afterEach(() => {
    cleanup();
    useNavItems.mockReset().mockImplementation(() => built);
  });

  it('builds the registry once and hands every chrome surface the same object', () => {
    const seen: NavRegistry[] = [];
    function Surface() {
      seen.push(useNavRegistry());
      return null;
    }
    render(
      <NavRegistryHost>
        <Surface />
        <Surface />
        <Surface />
      </NavRegistryHost>,
    );
    expect(useNavItems).toHaveBeenCalledTimes(1);
    expect(seen).toHaveLength(3);
    for (const registry of seen) expect(registry).toBe(built);
  });

  it('lights a destination in every surface when one of them selects it', () => {
    // Stands in for the optimistic key inside useNavItems: one piece of state,
    // owned by the host, rather than one copy per surface.
    useNavItems.mockImplementation(function useSelectableRegistry() {
      const [active, setActive] = useState(false);
      return useMemo(
        () => ({
          primary: [
            {
              id: 'plans',
              label: 'Practice',
              icon: BookOpenIcon,
              active,
              onSelect: () => setActive(true),
            },
          ],
          sidebar: [],
          groups: [],
        }),
        [active],
      );
    });
    function Surface({ name }: { name: string }) {
      const item = useNavRegistry().primary[0]!;
      return (
        <button tabIndex={0} type="button" aria-pressed={item.active} onClick={item.onSelect}>
          {name}
        </button>
      );
    }
    render(
      <NavRegistryHost>
        <Surface name="header" />
        <Surface name="sidebar" />
      </NavRegistryHost>,
    );

    act(() => screen.getByRole('button', { name: 'header' }).click());

    expect(screen.getByRole('button', { name: 'header' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(screen.getByRole('button', { name: 'sidebar' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('gives surfaces outside the host an empty map instead of throwing', () => {
    let registry: NavRegistry | null = null;
    function Surface() {
      registry = useNavRegistry();
      return null;
    }
    render(<Surface />);
    expect(registry).toEqual({ primary: [], sidebar: [], groups: [] });
  });
});
