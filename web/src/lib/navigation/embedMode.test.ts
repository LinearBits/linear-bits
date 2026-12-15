/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from 'vitest';
import { isEmbedMode, isEmbedReadOnly } from './embedMode';

describe('embedMode flags', () => {
  afterEach(() => {
    window.history.replaceState(null, '', '/learn');
  });

  it('treats embed=1 as true and embed=0/false as false', () => {
    window.history.replaceState(null, '', '/learn?embed=1');
    expect(isEmbedMode()).toBe(true);
    window.history.replaceState(null, '', '/learn?embed=0');
    expect(isEmbedMode()).toBe(false);
    window.history.replaceState(null, '', '/learn?embed=false');
    expect(isEmbedMode()).toBe(false);
  });

  it('does not treat bare embed presence as truthy when value is off', () => {
    window.history.replaceState(null, '', '/learn?embed=off');
    expect(isEmbedMode()).toBe(false);
  });

  it('treats ro=0 as not read-only unless embed is on', () => {
    window.history.replaceState(null, '', '/learn?ro=0');
    expect(isEmbedReadOnly()).toBe(false);
    window.history.replaceState(null, '', '/learn?ro=1');
    expect(isEmbedReadOnly()).toBe(true);
  });
});
