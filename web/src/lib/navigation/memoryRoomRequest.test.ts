/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';

import {
  REOPEN_MEMORY_ROOM_EVENT,
  requestCloseMemoryRoom,
  requestMemoryRoom,
  reopenMemoryRoomIfUnchanged,
} from '@/lib/navigation/memoryRoomRequest';

describe('reopenMemoryRoomIfUnchanged', () => {
  it('dispatches only when the problem is already active', () => {
    const spy = vi.spyOn(window, 'dispatchEvent');
    reopenMemoryRoomIfUnchanged(false, 'two-sum-sorted');
    expect(spy).not.toHaveBeenCalled();

    reopenMemoryRoomIfUnchanged(true, 'two-sum-sorted');
    expect(spy).toHaveBeenCalledOnce();
    const event = spy.mock.calls[0]?.[0] as CustomEvent<{ itemId: string }>;
    expect(event.type).toBe(REOPEN_MEMORY_ROOM_EVENT);
    expect(event.detail).toEqual({ itemId: 'two-sum-sorted' });

    spy.mockRestore();
  });

  it('exposes requestMemoryRoom for explicit reopen', () => {
    const spy = vi.spyOn(window, 'dispatchEvent');
    requestMemoryRoom('two-sum-sorted');
    expect((spy.mock.calls[0]?.[0] as CustomEvent).detail).toEqual({ itemId: 'two-sum-sorted' });
    spy.mockRestore();
  });

  it('clears the room from the URL even when no chip hears the close', () => {
    window.history.replaceState(null, '', '/learn/studio?item=a&memroom=a&plate=p2');
    requestCloseMemoryRoom('other');
    expect(window.location.search).toBe('?item=a&memroom=a&plate=p2');
    requestCloseMemoryRoom('a');
    expect(window.location.search).toBe('?item=a');
  });
});
