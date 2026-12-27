/**
 * @vitest-environment happy-dom
 */
import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { setProgrammingLanguage } from '@/store/user-prefs';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { PersonalizationScopeProvider } from '@/store/user-prefs/personalizationScope';
import { useCodeVariantSelection, type CodeVariant } from './codeVariants';

const variants: CodeVariant[] = [
  { lang: 'go', file: 'solution.go', text: 'package main' },
  { lang: 'python', file: 'solution.py', text: 'def solve(): pass' },
  { lang: 'java', file: 'Solution.java', text: 'class Solution {}' },
];

const variantsWithTwoGoMethods: CodeVariant[] = [
  { lang: 'go', file: 'brute-force.go', text: 'package main\nfunc bruteForce() {}' },
  { lang: 'go', file: 'hash-map.go', text: 'package main\nfunc hashMap() {}' },
  { lang: 'python', file: 'solution.py', text: 'def solve(): pass' },
  { lang: 'java', file: 'Solution.java', text: 'class Solution {}' },
];

describe('useCodeVariantSelection', () => {
  beforeEach(() => {
    localStorage.clear();
    setProgrammingLanguage('python');
  });

  it('updates every mounted code surface from one global language key', () => {
    const first = renderHook(() => useCodeVariantSelection(variants));
    const second = renderHook(() => useCodeVariantSelection(variants));

    expect(first.result.current.active).toBe(1);
    expect(second.result.current.active).toBe(1);

    act(() => first.result.current.setActive(2));

    expect(first.result.current.active).toBe(2);
    expect(second.result.current.active).toBe(2);
  });

  it('keeps the preference when a problem only has the other supported language', () => {
    setProgrammingLanguage('java');
    const pythonOnly = renderHook(() =>
      useCodeVariantSelection([{ lang: 'python', text: 'def solve(): pass' }]),
    );
    const laterProblem = renderHook(() => useCodeVariantSelection(variants));

    expect(pythonOnly.result.current.active).toBe(0);
    expect(laterProblem.result.current.active).toBe(2);
  });

  it('keeps an explicitly selected duplicate-language method while preserving the global language', () => {
    const first = renderHook(() => useCodeVariantSelection(variantsWithTwoGoMethods));
    const second = renderHook(() => useCodeVariantSelection(variantsWithTwoGoMethods));

    expect(first.result.current.active).toBe(2);
    expect(second.result.current.active).toBe(2);

    act(() => first.result.current.setActive(1));

    expect(first.result.current.active).toBe(1);
    expect(second.result.current.active).toBe(0);

    act(() => setProgrammingLanguage('java'));

    expect(first.result.current.active).toBe(3);
    expect(second.result.current.active).toBe(3);
  });

  it('keeps the selected method when variants are reordered', () => {
    setProgrammingLanguage('go');
    const { result, rerender } = renderHook(
      ({ available }: { available: CodeVariant[] }) => useCodeVariantSelection(available),
      { initialProps: { available: variantsWithTwoGoMethods } },
    );

    act(() => result.current.setActive(1));
    rerender({
      available: [
        variantsWithTwoGoMethods[1]!,
        variantsWithTwoGoMethods[0]!,
        variantsWithTwoGoMethods[2]!,
        variantsWithTwoGoMethods[3]!,
      ],
    });

    expect(result.current.active).toBe(0);
  });

  it('restores an explicitly chosen method for the same problem', () => {
    setProgrammingLanguage('go');
    const first = renderHook(() => useCodeVariantSelection(variantsWithTwoGoMethods, 'two-sum'));

    act(() => first.result.current.setActive(1));
    first.unmount();

    const restored = renderHook(() => useCodeVariantSelection(variantsWithTwoGoMethods, 'two-sum'));
    expect(restored.result.current.active).toBe(1);
  });

  it('keeps a guest method across Studio stages without saving a personal preference', () => {
    const itemId = 'guest-stage-switch';
    const wrapper = ({ children }: { children: ReactNode }) => (
      <PersonalizationScopeProvider enabled={false}>{children}</PersonalizationScopeProvider>
    );
    const first = renderHook(() => useCodeVariantSelection(variantsWithTwoGoMethods, itemId), {
      wrapper,
    });

    act(() => first.result.current.setActive(1));
    expect(localStorage.getItem(STORAGE_KEYS.CODE_VARIANT(itemId))).toBeNull();
    first.unmount();

    const reopened = renderHook(() => useCodeVariantSelection(variantsWithTwoGoMethods, itemId), {
      wrapper,
    });
    expect(reopened.result.current.active).toBe(1);
  });

  it('restores a saved method on a cold load once the account and its access settle', () => {
    setProgrammingLanguage('go');
    localStorage.setItem(STORAGE_KEYS.CODE_VARIANT('two-sum'), 'go:hash-map.go');
    const scope = { canSave: false };
    const wrapper = ({ children }: { children: ReactNode }) => (
      <PersonalizationScopeProvider enabled={scope.canSave}>
        {children}
      </PersonalizationScopeProvider>
    );
    const signedOut = JSON.stringify(['', true]);
    const account = JSON.stringify(['acct-pro', false]);
    const { result, rerender } = renderHook(
      ({
        available,
        audience,
        ready,
      }: {
        available: CodeVariant[];
        audience: string;
        ready: boolean;
      }) => useCodeVariantSelection(available, 'two-sum', audience, ready),
      {
        wrapper,
        initialProps: { available: [] as CodeVariant[], audience: signedOut, ready: false },
      },
    );

    // The session resolves first; the Pro read (personalization scope) a moment later.
    rerender({ available: [], audience: account, ready: false });
    scope.canSave = true;
    rerender({ available: [], audience: account, ready: false });
    rerender({ available: variantsWithTwoGoMethods, audience: account, ready: true });

    expect(result.current.active).toBe(1);
    expect(localStorage.getItem(STORAGE_KEYS.CODE_VARIANT('two-sum'))).toBe('go:hash-map.go');
  });

  it('restores a saved method when the account, its access and the variants settle together', () => {
    setProgrammingLanguage('go');
    localStorage.setItem(STORAGE_KEYS.CODE_VARIANT('two-sum'), 'go:hash-map.go');
    const scope = { canSave: false };
    const wrapper = ({ children }: { children: ReactNode }) => (
      <PersonalizationScopeProvider enabled={scope.canSave}>
        {children}
      </PersonalizationScopeProvider>
    );
    const { result, rerender } = renderHook(
      ({
        available,
        audience,
        ready,
      }: {
        available: CodeVariant[];
        audience: string;
        ready: boolean;
      }) => useCodeVariantSelection(available, 'two-sum', audience, ready),
      {
        wrapper,
        initialProps: {
          available: [] as CodeVariant[],
          audience: JSON.stringify(['', true]),
          ready: false,
        },
      },
    );

    scope.canSave = true;
    rerender({
      available: variantsWithTwoGoMethods,
      audience: JSON.stringify(['acct-pro', false]),
      ready: true,
    });

    expect(result.current.active).toBe(1);
    expect(localStorage.getItem(STORAGE_KEYS.CODE_VARIANT('two-sum'))).toBe('go:hash-map.go');
  });

  it('clears a selected method when the auth or entitlement audience changes', () => {
    setProgrammingLanguage('go');
    const { result, rerender } = renderHook(
      ({ audience }: { audience: string }) =>
        useCodeVariantSelection(variantsWithTwoGoMethods, 'two-sum', audience),
      { initialProps: { audience: 'pro:account-a' } },
    );

    act(() => result.current.setActive(1));
    expect(result.current.active).toBe(1);

    rerender({ audience: 'free:account-b' });

    expect(result.current.active).toBe(0);
    expect(localStorage.getItem(STORAGE_KEYS.CODE_VARIANT('two-sum'))).toBeNull();
  });
});
