import { describe, expect, it } from 'vitest';
import {
  EMPTY_CELL,
  kindLabel,
  shortAgo,
  shortDue,
  statusLabel,
  triesCell,
} from './studioTableCells';

const NOW = 1_700_000_000_000;
const mins = (n: number) => n * 60_000;
const hours = (n: number) => n * 3_600_000;
const days = (n: number) => n * 86_400_000;

describe('shortAgo', () => {
  it('stays two or three characters wide at every age', () => {
    expect(shortAgo(NOW, NOW)).toBe('now');
    expect(shortAgo(NOW - mins(12), NOW)).toBe('12m');
    expect(shortAgo(NOW - hours(5), NOW)).toBe('5h');
    expect(shortAgo(NOW - days(3), NOW)).toBe('3d');
    expect(shortAgo(NOW - days(800), NOW)).toBe('2y');
  });

  it('renders nothing for a record never attempted, and never a negative age', () => {
    expect(shortAgo(undefined, NOW)).toBe(EMPTY_CELL);
    expect(shortAgo(Number.NaN, NOW)).toBe(EMPTY_CELL);
    // Clock skew must not print "-3d" into a column of ages.
    expect(shortAgo(NOW + days(3), NOW)).toBe('now');
  });
});

describe('shortDue', () => {
  it('calls an overdue card to action instead of measuring it', () => {
    expect(shortDue(NOW - days(2), NOW)).toBe('due');
    expect(shortDue(NOW, NOW)).toBe('due');
  });

  it('counts down to a future review', () => {
    expect(shortDue(NOW + mins(30), NOW)).toBe('30m');
    expect(shortDue(NOW + hours(5), NOW)).toBe('5h');
    expect(shortDue(NOW + days(3), NOW)).toBe('3d');
    expect(shortDue(undefined, NOW)).toBe(EMPTY_CELL);
  });

  it('never rounds a pending review down to zero', () => {
    expect(shortDue(NOW + 1_000, NOW)).toBe('1m');
  });
});

describe('triesCell', () => {
  it('reads correct over attempts, and blank before the first try', () => {
    expect(triesCell(5, 3)).toBe('3/5');
    expect(triesCell(0, 0)).toBe(EMPTY_CELL);
  });
});

describe('labels', () => {
  it('gives every learning state its own word', () => {
    expect(statusLabel('not-started')).toBe('New');
    expect(statusLabel('in-progress')).toBe('Started');
    expect(statusLabel('completed')).toBe('Done');
    expect(statusLabel('mastered')).toBe('Mastered');
  });

  it('names content kinds the way the library does', () => {
    expect(kindLabel('reading')).toBe('Lesson');
    expect(kindLabel('problem')).toBe('Problem');
    expect(kindLabel('quiz')).toBe('Quiz');
  });
});
