/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';

const { mockGetAvailability, mockReplaceRules, mockUpsertOverride, mockDeleteOverride } =
  vi.hoisted(() => ({
    mockGetAvailability: vi.fn(),
    mockReplaceRules: vi.fn(),
    mockUpsertOverride: vi.fn(),
    mockDeleteOverride: vi.fn(),
  }));
vi.mock('@/platform/api/calendlyApi', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getAvailability: mockGetAvailability,
  replaceRules: mockReplaceRules,
  upsertOverride: mockUpsertOverride,
  deleteOverride: mockDeleteOverride,
}));

import { AvailabilityRulesChangedError } from '@/platform/api/calendlyApi';
import { invalidateAccountQueries } from '@/platform/api/query/accountQuery';
import { AvailabilityEditor, daysUntilNextMonday, nextRangeAfter } from './AvailabilityEditor';
import { dateInputOffset } from './calendlyUi';

/** A split Monday (9–12 + 13–17) plus a plain Wednesday. */
const SPLIT_SCHEDULE = {
  rules: [
    { id: 'r1', dayOfWeek: 1, startMinute: 540, endMinute: 720 },
    { id: 'r2', dayOfWeek: 1, startMinute: 780, endMinute: 1020 },
    { id: 'r3', dayOfWeek: 3, startMinute: 600, endMinute: 900 },
  ],
  overrides: [],
};

describe('daysUntilNextMonday', () => {
  it('lands on the coming Monday from every weekday', () => {
    // 2026-10-26 is a Monday.
    const offsets = [26, 27, 28, 29, 30, 31, 25].map((day) =>
      daysUntilNextMonday(new Date(2026, 9, day, 12)),
    );
    expect(offsets).toEqual([7, 6, 5, 4, 3, 2, 1]);
  });
});

describe('nextRangeAfter', () => {
  it('adds an hour after a one-hour gap when the day has room', () => {
    expect(nextRangeAfter([{ start: 540, end: 720 }])).toEqual({ start: 780, end: 840 });
  });

  it('never overlaps a block that ends late in the evening', () => {
    expect(nextRangeAfter([{ start: 1200, end: 1410 }])).toEqual({ start: 1410, end: 1440 });
    expect(nextRangeAfter([{ start: 1260, end: 1320 }])).toEqual({ start: 1380, end: 1440 });
  });

  it('measures from the latest end, and offers nothing once the day is full', () => {
    expect(
      nextRangeAfter([
        { start: 900, end: 1000 },
        { start: 480, end: 600 },
      ]),
    ).toEqual({ start: 1060, end: 1120 });
    expect(nextRangeAfter([{ start: 1320, end: 1440 }])).toBeNull();
  });
});

describe('AvailabilityEditor', () => {
  beforeEach(() => vi.clearAllMocks());

  it('loads every range of a split day and saves them all back', async () => {
    mockGetAvailability.mockResolvedValue(SPLIT_SCHEDULE);
    mockReplaceRules.mockImplementation(async (rules: unknown[]) => ({
      rules,
      overrides: [],
    }));
    render(<AvailabilityEditor canWrite />);

    // Both Monday ranges must be on screen — the old editor dropped r2 silently.
    expect(await screen.findByLabelText('Monday start time 1')).toBeTruthy();
    expect(screen.getByLabelText('Monday start time 2')).toBeTruthy();
    expect((screen.getByLabelText('Monday start time 2') as HTMLInputElement).value).toBe('13:00');

    fireEvent.click(screen.getByText('Save weekly hours'));
    expect(await screen.findByText('Weekly hours saved.')).toBeTruthy();
    const saved = mockReplaceRules.mock.calls[0]![0] as {
      dayOfWeek: number;
      startMinute: number;
      endMinute: number;
    }[];
    // The full split schedule survives the round trip.
    expect(saved).toEqual([
      { dayOfWeek: 1, startMinute: 540, endMinute: 720 },
      { dayOfWeek: 1, startMinute: 780, endMinute: 1020 },
      { dayOfWeek: 3, startMinute: 600, endMinute: 900 },
    ]);
  });

  it('names the loaded rules on save and reports hours changed elsewhere', async () => {
    mockGetAvailability.mockResolvedValue(SPLIT_SCHEDULE);
    mockReplaceRules.mockRejectedValue(new AvailabilityRulesChangedError());
    render(<AvailabilityEditor canWrite />);

    fireEvent.click(await screen.findByText('Save weekly hours'));
    expect(await screen.findByText(/changed in another tab or by an admin/)).toBeTruthy();
    expect(mockReplaceRules.mock.calls[0]![1]).toEqual([
      { dayOfWeek: 1, startMinute: 540, endMinute: 720 },
      { dayOfWeek: 1, startMinute: 780, endMinute: 1020 },
      { dayOfWeek: 3, startMinute: 600, endMinute: 900 },
    ]);
  });

  it('keeps an unsaved draft, and the rules it started from, when the schedule is re-read', async () => {
    mockGetAvailability.mockResolvedValueOnce(SPLIT_SCHEDULE).mockResolvedValueOnce({
      rules: [{ id: 'r9', dayOfWeek: 2, startMinute: 480, endMinute: 600 }],
      overrides: [],
    });
    mockReplaceRules.mockRejectedValue(new AvailabilityRulesChangedError());
    render(<AvailabilityEditor canWrite />);

    const mondayStart = await screen.findByLabelText<HTMLInputElement>('Monday start time 1');
    fireEvent.change(mondayStart, { target: { value: '10:00' } });
    await act(() => invalidateAccountQueries(['career', 'calendly-availability']));
    expect(mockGetAvailability).toHaveBeenCalledTimes(2);

    expect(screen.getByLabelText<HTMLInputElement>('Monday start time 1').value).toBe('10:00');
    fireEvent.click(screen.getByText('Save weekly hours'));
    // The save still names what the draft started from, so the server refuses it.
    expect(await screen.findByText(/changed in another tab or by an admin/)).toBeTruthy();
    expect(mockReplaceRules.mock.calls[0]![1]).toEqual([
      { dayOfWeek: 1, startMinute: 540, endMinute: 720 },
      { dayOfWeek: 1, startMinute: 780, endMinute: 1020 },
      { dayOfWeek: 3, startMinute: 600, endMinute: 900 },
    ]);
  });

  it('serializes schedule writes so an override cannot be lost by a weekly save', async () => {
    mockGetAvailability.mockResolvedValue(SPLIT_SCHEDULE);
    let finishSave!: (value: unknown) => void;
    mockReplaceRules.mockReturnValue(new Promise((resolve) => (finishSave = resolve)));
    mockUpsertOverride.mockResolvedValue({
      id: 'ov-1',
      onDate: dateInputOffset(1),
      available: false,
      startMinute: null,
      endMinute: null,
    });
    render(<AvailabilityEditor canWrite />);

    const save = await screen.findByRole('button', { name: 'Save weekly hours' });
    const add = screen.getByRole('button', { name: 'Add' });
    const mondayStart = screen.getByLabelText<HTMLInputElement>('Monday start time 1');
    act(() => {
      fireEvent.click(save);
      fireEvent.click(save);
      fireEvent.click(add);
      fireEvent.change(mondayStart, { target: { value: '10:00' } });
    });
    expect(mockReplaceRules).toHaveBeenCalledTimes(1);
    expect(mockUpsertOverride).not.toHaveBeenCalled();
    expect(mondayStart.value).toBe('09:00');
    expect(mondayStart.hasAttribute('disabled')).toBe(true);

    await act(async () => finishSave(SPLIT_SCHEDULE));
    expect(add.hasAttribute('disabled')).toBe(false);
    fireEvent.click(add);
    expect(await screen.findByText(`Override for ${dateInputOffset(1)} saved.`)).toBeTruthy();
    expect(mockUpsertOverride).toHaveBeenCalledTimes(1);
  });

  it('restores an override when its delete request throws', async () => {
    const onDate = dateInputOffset(5);
    mockGetAvailability.mockResolvedValue({
      ...SPLIT_SCHEDULE,
      overrides: [{ id: 'ov-1', onDate, available: false, startMinute: null, endMinute: null }],
    });
    let failDelete!: (reason: Error) => void;
    mockDeleteOverride.mockReturnValue(new Promise((_, reject) => (failDelete = reject)));
    render(<AvailabilityEditor canWrite />);

    const remove = await screen.findByRole('button', { name: `Remove override for ${onDate}` });
    act(() => {
      fireEvent.click(remove);
      fireEvent.click(remove);
    });
    expect(mockDeleteOverride).toHaveBeenCalledTimes(1);

    await act(async () => failDelete(new Error('offline')));
    expect(
      await screen.findByRole('button', { name: `Remove override for ${onDate}` }),
    ).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toBe(
      'Couldn’t remove that date override. Please try again.',
    );
  });

  it('rejects overlapping ranges with a message instead of saving them', async () => {
    mockGetAvailability.mockResolvedValue(SPLIT_SCHEDULE);
    render(<AvailabilityEditor canWrite />);

    const secondStart = await screen.findByLabelText('Monday start time 2');
    // 13:00 → 11:00 makes range 2 overlap range 1 (ends 12:00... starts 11:00).
    fireEvent.change(secondStart, { target: { value: '11:00' } });
    fireEvent.click(screen.getByText('Save weekly hours'));

    expect(await screen.findByText('Monday: hours overlap — merge or adjust them.')).toBeTruthy();
    expect(mockReplaceRules).not.toHaveBeenCalled();
  });

  it('explains an invalid custom override instead of silently ignoring Add', async () => {
    mockGetAvailability.mockResolvedValue({ rules: [], overrides: [] });
    render(<AvailabilityEditor canWrite />);

    const typeSelect = await screen.findByDisplayValue('Block the day');
    fireEvent.change(typeSelect, { target: { value: 'custom' } });
    // Default 09:00–17:00; set an end before the start.
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '08:00' } });
    fireEvent.click(screen.getByText('Add'));

    // The old handler returned with no feedback at all here.
    expect(await screen.findByText('End time must be after start time.')).toBeTruthy();
    expect(mockUpsertOverride).not.toHaveBeenCalled();
  });

  it('adds a second range to a day and copies hours to other enabled days', async () => {
    mockGetAvailability.mockResolvedValue(SPLIT_SCHEDULE);
    render(<AvailabilityEditor canWrite />);

    fireEvent.click(await screen.findByLabelText('Add hours to Wednesday'));
    expect(screen.getByLabelText('Wednesday start time 2')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Copy Monday hours to the other enabled days'));
    expect(await screen.findByText('Monday hours copied to the other enabled days.')).toBeTruthy();
    // Wednesday now mirrors Monday's split schedule.
    expect((screen.getByLabelText('Wednesday start time 1') as HTMLInputElement).value).toBe(
      '09:00',
    );
    expect((screen.getByLabelText('Wednesday start time 2') as HTMLInputElement).value).toBe(
      '13:00',
    );
  });

  it('marks starter hours as an unpublished draft until the owner publishes them', async () => {
    mockGetAvailability.mockResolvedValue({ rules: [], overrides: [] });
    mockReplaceRules.mockImplementation(async (rules: unknown[]) => ({ rules, overrides: [] }));
    render(<AvailabilityEditor canWrite />);

    expect(await screen.findByText('Starter hours are a draft')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Publish weekly hours' }));

    expect(await screen.findByText('Weekly hours published.')).toBeTruthy();
    const saved = mockReplaceRules.mock.calls[0]![0] as { dayOfWeek: number }[];
    expect(saved.map((rule) => rule.dayOfWeek)).toEqual([1, 2, 3, 4, 5]);
    expect(screen.queryByText('Starter hours are a draft')).toBeNull();
    expect(screen.getByRole('button', { name: 'Save weekly hours' })).toBeTruthy();
  });

  it('rejects past date overrides and publishes the date constraint to the input', async () => {
    mockGetAvailability.mockResolvedValue({ rules: [], overrides: [] });
    render(<AvailabilityEditor canWrite />);

    const date = await screen.findByLabelText<HTMLInputElement>('Date');
    expect(date.min).toBe(dateInputOffset(0));
    fireEvent.change(date, { target: { value: dateInputOffset(-1) } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Choose today or a future date.',
    );
    expect(mockUpsertOverride).not.toHaveBeenCalled();
  });

  it('acknowledges a saved override and resets its draft controls', async () => {
    const overrideDate = dateInputOffset(5);
    mockGetAvailability.mockResolvedValue({ rules: [], overrides: [] });
    mockUpsertOverride.mockResolvedValue({
      id: 'ov-1',
      onDate: overrideDate,
      available: true,
      startMinute: 600,
      endMinute: 720,
    });
    render(<AvailabilityEditor canWrite />);

    fireEvent.change(await screen.findByLabelText('Date'), { target: { value: overrideDate } });
    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'custom' } });
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '10:00' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '12:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));

    const feedback = await screen.findByText(`Override for ${overrideDate} saved.`);
    expect(feedback.getAttribute('role')).toBe('status');
    expect(screen.getByLabelText<HTMLInputElement>('Date').value).toBe(dateInputOffset(1));
    expect(screen.getByLabelText<HTMLSelectElement>('Type').value).toBe('blocked');
    expect(screen.queryByLabelText('From')).toBeNull();
    expect(screen.getByText('10:00–12:00')).toBeTruthy();
  });

  it('stacks day controls and wraps time actions on narrow screens', async () => {
    mockGetAvailability.mockResolvedValue(SPLIT_SCHEDULE);
    render(<AvailabilityEditor canWrite />);

    const mondayCheckbox = await screen.findByRole('checkbox', { name: 'Monday' });
    const mondayRow = mondayCheckbox.parentElement?.parentElement;
    const firstRange = screen.getByLabelText('Monday start time 1').parentElement;
    expect(mondayRow?.className).toContain('flex-col');
    expect(mondayRow?.className).toContain('sm:flex-row');
    expect(firstRange?.className).toContain('flex-wrap');
  });
});
