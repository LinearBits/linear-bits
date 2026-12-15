/** @vitest-environment happy-dom */
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { patchDeck, readDeck } from './ideaBoardDeck';
import { addIdeaNote, removeIdeaNote } from './ideaBoardDocument';
import { useIdeaBoardDeck } from './useIdeaBoardDeck';

describe('useIdeaBoardDeck speaker notes', () => {
  it('keeps speaker notes in the local layer, never in the shared document', () => {
    const shared = new Y.Doc();
    const local = new Y.Doc();
    const { result } = renderHook(() => useIdeaBoardDeck(shared, true, local));

    act(() => result.current.patch('section:a', { notes: 'Mention the budget', title: 'Plan' }));

    expect(readDeck(shared)['section:a']).toEqual({ title: 'Plan' });
    expect(readDeck(local)['section:a']).toEqual({ notes: 'Mention the budget' });
    expect(result.current.deck['section:a']).toEqual({
      title: 'Plan',
      notes: 'Mention the budget',
    });
  });

  it('moves notes an older client left in the shared deck into the local layer', () => {
    const shared = new Y.Doc();
    const local = new Y.Doc();
    patchDeck(shared, 'overview', { notes: 'old note', title: 'Intro' });

    const { result } = renderHook(() => useIdeaBoardDeck(shared, true, local));

    expect(readDeck(shared).overview).toEqual({ title: 'Intro' });
    expect(result.current.deck.overview?.notes).toBe('old note');
  });

  it('leaves legacy shared notes in the room for an edit-access guest', () => {
    const shared = new Y.Doc();
    const local = new Y.Doc();
    patchDeck(shared, 'overview', { notes: 'host note', title: 'Intro' });

    renderHook(() => useIdeaBoardDeck(shared, true, local, undefined, undefined, false));

    expect(readDeck(shared).overview).toEqual({ notes: 'host note', title: 'Intro' });
    expect(readDeck(local).overview).toBeUndefined();
  });

  it('ignores notes another peer writes into the shared deck', () => {
    const shared = new Y.Doc();
    const local = new Y.Doc();
    const { result } = renderHook(() => useIdeaBoardDeck(shared, false, local));

    act(() => patchDeck(shared, 'overview', { notes: 'leaked', title: 'Intro' }));

    expect(result.current.deck.overview).toEqual({ title: 'Intro' });
  });

  it('removing a slide drops its local notes too', () => {
    const shared = new Y.Doc();
    const local = new Y.Doc();
    const { result } = renderHook(() => useIdeaBoardDeck(shared, true, local));
    act(() => result.current.patch('view:v1', { notes: 'n', title: 'View' }));

    act(() => result.current.remove('view:v1'));

    expect(readDeck(local)['view:v1']).toBeUndefined();
    expect(readDeck(shared)['view:v1']).toBeUndefined();
  });

  it('a private slide keeps its title, framing and position local', () => {
    const shared = new Y.Doc();
    const local = new Y.Doc();
    const { result } = renderHook(() =>
      useIdeaBoardDeck(shared, true, local, (ref) => ref === 'card:secret'),
    );

    act(() => result.current.patch('card:secret', { title: 'Offer range', zoom: 2, pos: 0 }));

    expect(readDeck(shared)['card:secret']).toBeUndefined();
    expect(readDeck(local)['card:secret']).toEqual({ title: 'Offer range', zoom: 2, pos: 0 });
    expect(result.current.deck['card:secret']).toEqual({ pos: 0, title: 'Offer range', zoom: 2 });
  });

  it('reorders and includes private slides in the local layer only', () => {
    const shared = new Y.Doc();
    const local = new Y.Doc();
    const { result } = renderHook(() =>
      useIdeaBoardDeck(shared, true, local, (ref) => ref === 'card:secret'),
    );

    act(() => result.current.reorder(['section:a', 'card:secret', 'card:open']));
    expect(readDeck(shared)).toEqual({ 'section:a': { pos: 0 }, 'card:open': { pos: 2 } });
    expect(readDeck(local)).toEqual({ 'card:secret': { pos: 1 } });
    expect(result.current.deck['card:secret']).toEqual({ pos: 1 });

    act(() => result.current.include({ id: 'card:secret', byDefault: true }, false));
    expect(readDeck(shared)['card:secret']).toBeUndefined();
    expect(readDeck(local)['card:secret']).toEqual({ pos: 1, skip: true });
    expect(new TextDecoder().decode(Y.encodeStateAsUpdate(shared))).not.toContain('secret');

    act(() => result.current.resetOrder());
    expect(readDeck(local)['card:secret']).toEqual({ skip: true });
  });

  it('a shared slide framed on a private card keeps that focus local', () => {
    const shared = new Y.Doc();
    const local = new Y.Doc();
    const { result } = renderHook(() =>
      useIdeaBoardDeck(shared, true, local, (ref) => ref === 'card:secret'),
    );

    act(() => result.current.patch('section:a', { focus: 'secret', zoom: 1.5 }));
    expect(readDeck(shared)['section:a']).toEqual({ zoom: 1.5 });
    expect(readDeck(local)['section:a']).toEqual({ focus: 'secret' });
    expect(result.current.deck['section:a']).toEqual({ zoom: 1.5, focus: 'secret' });

    // Framing a shared card instead clears the local focus.
    act(() => result.current.patch('section:a', { focus: 'open' }));
    expect(readDeck(shared)['section:a']).toEqual({ zoom: 1.5, focus: 'open' });
    expect(readDeck(local)['section:a']).toBeUndefined();

    act(() => result.current.patch('section:a', { focus: 'secret' }));
    act(() => result.current.patch('section:a', { focus: null }));
    expect(readDeck(shared)['section:a']).toEqual({ zoom: 1.5 });
    expect(readDeck(local)['section:a']).toBeUndefined();
  });

  it('moves a slide title and framing out of the shared deck once its card is made private', () => {
    const shared = new Y.Doc();
    const local = new Y.Doc();
    const privateIds = new Set<string>();
    const { result, rerender } = renderHook(() =>
      useIdeaBoardDeck(shared, true, local, (ref) => privateIds.has(ref)),
    );
    act(() => result.current.patch('card:offer', { title: 'Offer: 180k', zoom: 2, pos: 1 }));
    act(() => result.current.patch('section:a', { focus: 'offer' }));
    expect(readDeck(shared)['card:offer']).toEqual({ title: 'Offer: 180k', zoom: 2, pos: 1 });
    expect(readDeck(shared)['section:a']).toEqual({ focus: 'offer' });

    // The card moves to this browser's local layer.
    privateIds.add('card:offer');
    rerender();

    expect(readDeck(shared)['card:offer']).toBeUndefined();
    expect(readDeck(shared)['section:a']).toBeUndefined();
    expect(readDeck(local)['card:offer']).toEqual({ title: 'Offer: 180k', zoom: 2, pos: 1 });
    expect(readDeck(local)['section:a']).toEqual({ focus: 'offer' });
    expect(result.current.deck['card:offer']).toEqual({ pos: 1, title: 'Offer: 180k', zoom: 2 });
    expect(result.current.deck['section:a']).toEqual({ focus: 'offer' });
  });

  it('puts a slide title back in the shared deck once its card is shared again, but never a deleted one', () => {
    const shared = new Y.Doc();
    const local = new Y.Doc();
    const privateIds = new Set<string>();
    addIdeaNote(shared, { x: 0, y: 0 }, 'Host', null, {}, 'offer');
    const { result, rerender } = renderHook(() =>
      useIdeaBoardDeck(shared, true, local, (ref) => privateIds.has(ref)),
    );
    act(() => result.current.patch('card:offer', { title: 'Offer: 180k', pos: 1 }));

    // Make private: the card leaves the room's document, its title goes local.
    removeIdeaNote(shared, 'offer');
    privateIds.add('card:offer');
    rerender();
    expect(readDeck(shared)['card:offer']).toBeUndefined();
    expect(readDeck(local)['card:offer']).toEqual({ title: 'Offer: 180k', pos: 1 });

    // Share it again: the title is the room's again, and a new title is not
    // hidden under the old local one.
    addIdeaNote(shared, { x: 0, y: 0 }, 'Host', null, {}, 'offer');
    privateIds.delete('card:offer');
    rerender();
    expect(readDeck(shared)['card:offer']).toEqual({ pos: 1, title: 'Offer: 180k' });
    expect(readDeck(local)['card:offer']).toBeUndefined();
    act(() => result.current.patch('card:offer', { title: 'Offer' }));
    expect(result.current.deck['card:offer']?.title).toBe('Offer');

    // A private card that is deleted keeps its slide title local.
    act(() => result.current.patch('card:gone', { pos: 2 }));
    privateIds.add('card:gone');
    act(() => result.current.patch('card:gone', { title: 'Salary band' }));
    privateIds.delete('card:gone');
    rerender();
    expect(readDeck(shared)['card:gone']).toBeUndefined();
    expect(readDeck(local)['card:gone']).toEqual({ title: 'Salary band', pos: 2 });
  });

  it('saves views on the page shown and resets only the refs given', () => {
    const shared = new Y.Doc();
    const { result } = renderHook(() => useIdeaBoardDeck(shared, true, null, undefined, 'p2'));
    let ref: string | undefined;
    act(() => {
      ref = result.current.addView({ x: 0, y: 0, width: 200, height: 100 }, 'View 1');
    });
    expect(readDeck(shared)[ref!]).toMatchObject({ page: 'p2', title: 'View 1' });

    act(() => result.current.reorder(['section:a', 'overview@p2']));
    act(() => result.current.resetOrder(['overview@p2']));
    expect(readDeck(shared)['section:a']).toEqual({ pos: 0 });
    expect(readDeck(shared)['overview@p2']).toBeUndefined();
  });

  it('never writes the shared deck without edit access', () => {
    const shared = new Y.Doc();
    const local = new Y.Doc();
    patchDeck(shared, 'overview', { notes: 'old note' });
    let updates = 0;
    shared.on('update', () => (updates += 1));
    const { result } = renderHook(() => useIdeaBoardDeck(shared, false, local));

    act(() => {
      result.current.patch('overview', { title: 'Nope', notes: 'mine' });
      result.current.reorder(['overview']);
      result.current.resetOrder();
      result.current.include({ id: 'overview', byDefault: true }, false);
      result.current.addView({ x: 0, y: 0, width: 10, height: 10 }, 'View');
      result.current.remove('overview');
    });

    expect(result.current.canEdit).toBe(false);
    expect(updates).toBe(0);
    expect(readDeck(local)).toEqual({});
  });
});
