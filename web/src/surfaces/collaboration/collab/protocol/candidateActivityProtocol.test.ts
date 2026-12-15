import { describe, expect, it } from 'vitest';
import {
  CANDIDATE_ACTIVITY_TAG,
  candidateActivityLabel,
  isCandidateActivityOp,
} from './candidateActivityProtocol';

describe('candidateActivityProtocol', () => {
  it('accepts only the privacy-safe interaction envelope', () => {
    expect(
      isCandidateActivityOp({
        [CANDIDATE_ACTIVITY_TAG]: 'code',
        nodeId: 'code-1',
      }),
    ).toBe(true);
    expect(isCandidateActivityOp({ [CANDIDATE_ACTIVITY_TAG]: 'typing', text: 'secret' })).toBe(
      false,
    );
  });

  it('renders a candidate-facing activity label without recording content', () => {
    expect(
      candidateActivityLabel({
        id: 'activity-1',
        peerId: 'peer-1',
        peerName: 'Ada',
        kind: 'board',
        at: 1,
        nodeId: 'board-1',
      }),
    ).toBe('Ada worked on the board');
  });
});
