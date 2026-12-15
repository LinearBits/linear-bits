import { describe, expect, it } from 'vitest';
import {
  INTERVIEW_EVALUATION_TABS,
  INTERVIEW_SESSION_TABS,
  resolveInterviewTabMeta,
} from './interviewNodeTabs';

const tab = (id: string) =>
  [...INTERVIEW_SESSION_TABS, ...INTERVIEW_EVALUATION_TABS].find((item) => item.id === id)!;

describe('interview node tab metadata', () => {
  it('keeps the structured brief in the live session toolset', () => {
    expect(tab('brief').kind).toBe('interview-brief');
    expect(resolveInterviewTabMeta(tab('brief'), { eventCount: 0, recording: false })).toBe(
      'Agenda',
    );
  });

  it('describes room state for prep, host, and guest', () => {
    expect(resolveInterviewTabMeta(tab('room'), { eventCount: 0, recording: false })).toBe('Ready');
    expect(
      resolveInterviewTabMeta(tab('room'), {
        isCollaborating: true,
        isHost: true,
        eventCount: 0,
        recording: false,
      }),
    ).toBe('Host live');
    expect(
      resolveInterviewTabMeta(tab('room'), {
        isCollaborating: true,
        isHost: false,
        eventCount: 0,
        recording: false,
      }),
    ).toBe('Guest live');
  });

  it('describes questions bank count', () => {
    expect(resolveInterviewTabMeta(tab('questions'), { eventCount: 0, recording: false })).toBe(
      'Bank',
    );
    expect(
      resolveInterviewTabMeta(tab('questions'), {
        eventCount: 0,
        recording: false,
        questionCount: 3,
      }),
    ).toBe('3 in bank');
  });

  it('describes timeline and recap state from timeline events', () => {
    expect(resolveInterviewTabMeta(tab('timeline'), { eventCount: 1, recording: false })).toBe(
      '1 event',
    );
    expect(resolveInterviewTabMeta(tab('timeline'), { eventCount: 4, recording: false })).toBe(
      '4 events',
    );
    expect(resolveInterviewTabMeta(tab('timeline'), { eventCount: 4, recording: true })).toBe(
      'Recording',
    );
    expect(resolveInterviewTabMeta(tab('recap'), { eventCount: 3, recording: false })).toBe(
      '3 moments',
    );
  });
});
