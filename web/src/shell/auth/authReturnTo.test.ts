import { describe, expect, it } from 'vitest';
import { resolveAuthReturnUrl } from '@/lib/navigation/authReturnTo';

const learn = 'https://linearbits.com';
const memory = 'https://memory.linearbits.com';
const allowed = [learn, memory];
const entry = (value: string, app?: string) => {
  const url = new URL('/profile', learn);
  url.searchParams.set('return_to', value);
  if (app !== undefined) url.searchParams.set('return_app', app);
  return url.href;
};

describe('resolveAuthReturnUrl', () => {
  it('preserves relative Learn returns by default', () => {
    expect(resolveAuthReturnUrl(entry('/library?tab=recent#saved'), memory, allowed)).toBe(
      `${learn}/library?tab=recent#saved`,
    );
  });

  it('returns Memory sign-ins to the configured palace and room', () => {
    expect(
      resolveAuthReturnUrl(
        entry('/?palace=algorithms-house&locus=two-pointers', 'memory'),
        memory,
        allowed,
      ),
    ).toBe(`${memory}/?palace=algorithms-house&locus=two-pointers`);
  });

  it('supports configured local sibling ports', () => {
    const localMemory = 'http://127.0.0.1:14325';
    expect(
      resolveAuthReturnUrl(
        'http://127.0.0.1:14321/profile?return_to=%2F%3Fsurface%3Dcast&return_app=memory',
        localMemory,
        [localMemory],
      ),
    ).toBe(`${localMemory}/?surface=cast`);
  });

  it('accepts an absolute URL only for a known app origin', () => {
    expect(resolveAuthReturnUrl(entry(`${memory}/?surface=cast`), memory, allowed)).toBe(
      `${memory}/?surface=cast`,
    );
  });

  it.each([
    'https://evil.example/path',
    'https://memory.linearbits.com.evil.example/',
    'https://memory.linearbits.com@evil.example/',
    'https://evil.example@memory.linearbits.com/',
    'https://memory.linearbits.com:444/',
    '//memory.linearbits.com/',
    '/\\evil.example/',
    'javascript:alert(1)',
    'data:text/html,hello',
    'https://memory.linearbits.com/\nroom',
  ])('rejects unsafe destination %s', (value) => {
    expect(resolveAuthReturnUrl(entry(value), memory, allowed)).toBeNull();
  });

  it('does nothing without a destination or for an unknown app', () => {
    expect(resolveAuthReturnUrl(`${learn}/profile`, memory, allowed)).toBeNull();
    expect(resolveAuthReturnUrl(entry('/', 'unknown'), memory, allowed)).toBeNull();
    expect(resolveAuthReturnUrl(entry('/', 'memory'), memory, [learn])).toBeNull();
  });
});
