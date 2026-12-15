/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  REOPEN_DATA_STRUCTURE_TOPIC_INTRO_EVENT,
  reopenDataStructureTopicIntroIfUnchanged,
} from './dataStructureTopicIntroRequest';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('reopenDataStructureTopicIntroIfUnchanged', () => {
  it('dispatches a reopen only when the selection did not change', () => {
    const spy = vi.spyOn(window, 'dispatchEvent');

    reopenDataStructureTopicIntroIfUnchanged(false, 'arrays');
    expect(spy).not.toHaveBeenCalled();

    reopenDataStructureTopicIntroIfUnchanged(true, 'arrays');
    expect(spy).toHaveBeenCalledTimes(1);
    const event = spy.mock.calls[0]?.[0] as CustomEvent<{ courseId: string }>;
    expect(event.type).toBe(REOPEN_DATA_STRUCTURE_TOPIC_INTRO_EVENT);
    expect(event.detail).toEqual({ courseId: 'arrays' });
  });
});
