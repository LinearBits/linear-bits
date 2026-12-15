import { describe, expect, it } from 'vitest';
import {
  clearEchoSelection,
  disposeEchoSelection,
  getEchoSelection,
  selectEchoSection,
} from './echoSession';

describe('echoSession', () => {
  it('selects a section and bumps tick on every select', () => {
    const id = `echo-test-${Math.random().toString(36).slice(2)}`;
    expect(getEchoSelection(id)).toEqual({ section: null, tick: 0 });

    selectEchoSection(id, 2);
    expect(getEchoSelection(id)).toEqual({ section: 2, tick: 1 });

    selectEchoSection(id, 2);
    expect(getEchoSelection(id)).toEqual({ section: 2, tick: 2 });

    clearEchoSelection(id);
    expect(getEchoSelection(id)).toEqual({ section: null, tick: 3 });
  });

  it('does not recreate a disposed selection during late cleanup', () => {
    const id = `echo-test-${Math.random().toString(36).slice(2)}`;
    clearEchoSelection(id);
    expect(getEchoSelection(id)).toEqual({ section: null, tick: 0 });
    selectEchoSection(id, 4);
    disposeEchoSelection(id);
    clearEchoSelection(id);
    expect(getEchoSelection(id)).toEqual({ section: null, tick: 0 });
  });
});
