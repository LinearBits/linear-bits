import { describe, expect, it, vi } from 'vitest';
import {
  CURSOR_SEND_INTERVAL_MS,
  groupWatchersByGame,
  hubPeerColor,
  makeCursorThrottle,
  parseHubFrame,
  type HubFrame,
} from './hubPresence';

describe('parseHubFrame', () => {
  it('accepts cursor and ping frames with finite coords', () => {
    expect(parseHubFrame({ __hub: 'cursor', x: 1.5, y: -2 })).toEqual({
      __hub: 'cursor',
      x: 1.5,
      y: -2,
    });
    expect(parseHubFrame({ __hub: 'ping', x: 0, y: 0 })).toEqual({ __hub: 'ping', x: 0, y: 0 });
  });

  it('accepts suggest frames with a game id', () => {
    expect(parseHubFrame({ __hub: 'suggest', game: 'tic-tac-toe' })).toEqual({
      __hub: 'suggest',
      game: 'tic-tac-toe',
    });
  });

  it('rejects malformed or foreign frames', () => {
    expect(parseHubFrame(null)).toBeNull();
    expect(parseHubFrame('cursor')).toBeNull();
    expect(parseHubFrame({ __gn: 'four', m: {} })).toBeNull();
    expect(parseHubFrame({ __hub: 'cursor', x: Infinity, y: 0 })).toBeNull();
    expect(parseHubFrame({ __hub: 'cursor', x: '3', y: 4 })).toBeNull();
    expect(parseHubFrame({ __hub: 'suggest', game: '' })).toBeNull();
    expect(parseHubFrame({ __hub: 'teleport', x: 1, y: 2 })).toBeNull();
  });
});

describe('makeCursorThrottle', () => {
  it('sends the first frame immediately and trails the newest position', () => {
    let clock = 0;
    const sent: HubFrame[] = [];
    const timers: Array<{ at: number; fn: () => void }> = [];
    const throttle = makeCursorThrottle(
      (f) => sent.push(f),
      () => clock,
      (fn, ms) => {
        timers.push({ at: clock + ms, fn });
        return 0 as unknown as ReturnType<typeof setTimeout>;
      },
    );

    throttle.send(1, 1);
    expect(sent).toHaveLength(1);

    clock += 10;
    throttle.send(2, 2);
    clock += 10;
    throttle.send(3, 3);
    expect(sent).toHaveLength(1);
    expect(timers).toHaveLength(1);

    clock = timers[0]!.at;
    timers[0]!.fn();
    expect(sent).toHaveLength(2);
    expect(sent[1]).toEqual({ __hub: 'cursor', x: 3, y: 3 });
  });

  it('sends immediately again once the interval has passed', () => {
    let clock = 0;
    const sent: HubFrame[] = [];
    const throttle = makeCursorThrottle(
      (f) => sent.push(f),
      () => clock,
      () => 0 as unknown as ReturnType<typeof setTimeout>,
    );
    throttle.send(1, 1);
    clock += CURSOR_SEND_INTERVAL_MS + 1;
    throttle.send(2, 2);
    expect(sent).toHaveLength(2);
  });

  it('cancel drops the pending trailing frame', () => {
    vi.useFakeTimers();
    const sent: HubFrame[] = [];
    const throttle = makeCursorThrottle((f) => sent.push(f));
    throttle.send(1, 1);
    throttle.send(2, 2);
    throttle.cancel();
    vi.runAllTimers();
    expect(sent).toHaveLength(1);
    vi.useRealTimers();
  });
});

describe('groupWatchersByGame', () => {
  it('groups peers by the card they browse, skipping yourself', () => {
    const focus = new Map([
      ['me', 'four'],
      ['p1', 'four'],
      ['p2', 'jigsaw'],
      ['p3', 'four'],
    ]);
    const names = new Map([
      ['p1', 'Mona'],
      ['p2', 'Omar'],
    ]);
    const grouped = groupWatchersByGame(focus, 'me', names);
    expect(Object.keys(grouped).sort()).toEqual(['four', 'jigsaw']);
    expect(grouped.four).toEqual([
      { id: 'p1', name: 'Mona', color: hubPeerColor('p1') },
      { id: 'p3', name: 'Player', color: hubPeerColor('p3') },
    ]);
    expect(grouped.jigsaw?.map((w) => w.name)).toEqual(['Omar']);
  });
});
