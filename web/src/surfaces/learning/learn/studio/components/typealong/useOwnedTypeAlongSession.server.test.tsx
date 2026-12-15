// @vitest-environment node

import { afterEach, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import {
  disposeSession,
  getSession,
  type TaSessionInputs,
} from '@/store/typealong/typeAlongSession';
import { OwnedTypeAlongSession } from './useOwnedTypeAlongSession';

const sessionId = 'owned-session-server-test';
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

it('does not retain a session from a render that never commits', () => {
  renderToString(
    <OwnedTypeAlongSession sessionId={sessionId} inputs={inputs}>
      <span>Ready</span>
    </OwnedTypeAlongSession>,
  );
  expect(getSession(sessionId)).toBeNull();
});
