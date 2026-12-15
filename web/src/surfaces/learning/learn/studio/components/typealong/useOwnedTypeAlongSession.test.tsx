// @vitest-environment happy-dom

import { afterEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  dispatchKey,
  disposeSession,
  getSession,
  type TaSessionInputs,
} from '@/store/typealong/typeAlongSession';
import { OwnedTypeAlongSession } from './useOwnedTypeAlongSession';

const sessionId = 'owned-session-test';
const inputs: TaSessionInputs = {
  reference: 'ab',
  lang: 'go',
  itemId: 'prob-1',
  langIdx: 0,
  tags: undefined,
  timeLabel: undefined,
  spaceLabel: undefined,
  difficulty: undefined,
};

afterEach(() => disposeSession(sessionId));

describe('OwnedTypeAlongSession', () => {
  it('keeps the run on input updates and disposes on unmount', () => {
    const view = render(
      <OwnedTypeAlongSession sessionId={sessionId} inputs={inputs}>
        <span>Ready</span>
      </OwnedTypeAlongSession>,
    );
    expect(screen.getByText('Ready')).toBeTruthy();
    dispatchKey(sessionId, 'a');
    expect(getSession(sessionId)?.state.cursor).toBe(1);

    view.rerender(
      <OwnedTypeAlongSession sessionId={sessionId} inputs={{ ...inputs, tags: ['array'] }}>
        <span>Ready</span>
      </OwnedTypeAlongSession>,
    );
    expect(getSession(sessionId)?.state.cursor).toBe(1);
    expect(getSession(sessionId)?.inputs.tags).toEqual(['array']);

    const nextId = `${sessionId}-next`;
    view.rerender(
      <OwnedTypeAlongSession sessionId={nextId} inputs={inputs}>
        <span>Ready</span>
      </OwnedTypeAlongSession>,
    );
    expect(getSession(sessionId)).toBeNull();
    expect(screen.getByText('Ready')).toBeTruthy();
    expect(getSession(nextId)).not.toBeNull();

    view.unmount();
    expect(getSession(nextId)).toBeNull();
  });
});
