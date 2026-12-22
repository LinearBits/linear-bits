/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ goHome: vi.fn() }),
}));
const auth = vi.hoisted(() => ({
  configured: true,
  isAnonymous: false,
  userId: 'profile-1' as string | null,
}));
vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => auth,
}));
vi.mock('@/shell/AppHeaderContext', () => ({ useAppHeader: vi.fn() }));
vi.mock('./AvailabilityEditor', () => ({
  AvailabilityEditor: () => (
    <label>
      Availability draft
      <input aria-label="Availability draft" defaultValue="" />
    </label>
  ),
}));
vi.mock('./BookingsList', () => ({ BookingsList: () => <div>Bookings panel</div> }));
vi.mock('./CalendarConnections', () => ({
  CalendarConnections: () => <div>Calendar configuration</div>,
}));
vi.mock('./EventTypesPanel', () => ({ EventTypesPanel: () => <div>Event types panel</div> }));
vi.mock('./InsightsPanel', () => ({ InsightsPanel: () => <div>Insights panel</div> }));

import { CalendlyPage } from './CalendlyPage';

describe('CalendlyPage route state', () => {
  beforeEach(() => {
    auth.isAnonymous = false;
    auth.userId = 'profile-1';
    window.history.replaceState(null, '', '/interviews/scheduling');
    document.title = 'Before scheduling';
  });

  afterEach(() => cleanup());

  it('keeps the active scheduling subview in the hash and document title', () => {
    render(<CalendlyPage />);

    expect(screen.getByText('Event types panel')).toBeTruthy();
    expect(document.title).toBe('Event types · Scheduling · LinearBits');

    fireEvent.click(screen.getByRole('tab', { name: 'Availability' }));
    expect(window.location.hash).toBe('#availability');
    expect(screen.getByLabelText('Availability draft')).toBeTruthy();
    expect(document.title).toBe('Availability · Scheduling · LinearBits');

    window.history.replaceState(null, '', '/interviews/scheduling#bookings');
    fireEvent(window, new Event('hashchange'));
    expect(screen.getByText('Bookings panel')).toBeTruthy();
    expect(document.title).toBe('Bookings · Scheduling · LinearBits');
  });

  it('keeps visited panels mounted so switching tabs preserves an unsaved draft', () => {
    render(<CalendlyPage />);

    fireEvent.click(screen.getByRole('tab', { name: 'Availability' }));
    const draft = screen.getByRole<HTMLInputElement>('textbox', { name: 'Availability draft' });
    fireEvent.change(draft, { target: { value: '09:30–16:30' } });

    expect(screen.queryByText('Calendar configuration')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Calendars' }));
    expect(window.location.hash).toBe('#calendars');
    expect(screen.getByRole('tabpanel', { name: 'Calendars' })).toBeTruthy();
    expect(screen.getByText('Calendar configuration')).toBeTruthy();
    expect(document.getElementById('scheduling-panel-availability')?.hidden).toBe(true);
    fireEvent.click(screen.getByRole('tab', { name: 'Availability' }));

    expect(screen.getByRole('textbox', { name: 'Availability draft' })).toBe(draft);
    expect(draft.value).toBe('09:30–16:30');
    expect(document.getElementById('scheduling-panel-availability')?.hidden).toBe(false);
  });

  it('opens Calendars for a connect result that returns to Availability', () => {
    window.history.replaceState(
      null,
      '',
      '/learn?connection=google&connectionStatus=connected#scheduling/availability',
    );
    render(<CalendlyPage embedded />);
    expect(screen.getByRole('tabpanel', { name: 'Calendars' })).toBeTruthy();
    expect(screen.getByText('Calendar configuration')).toBeTruthy();
    expect(screen.queryByLabelText('Availability draft')).toBeNull();
  });

  it('keeps the Bookings tab for a booking deep link', () => {
    window.history.replaceState(null, '', '/interviews/scheduling#bookings/bk-1');
    render(<CalendlyPage />);
    expect(screen.getByText('Bookings panel')).toBeTruthy();
    expect(window.location.hash).toBe('#bookings/bk-1');
    expect(document.title).toBe('Bookings · Scheduling · LinearBits');
  });

  it('drops a booking id when switching away from the Bookings tab', () => {
    window.history.replaceState(null, '', '/interviews/scheduling#bookings/bk-1');
    render(<CalendlyPage />);
    fireEvent.click(screen.getByRole('tab', { name: 'Availability' }));
    expect(window.location.hash).toBe('#availability');
    fireEvent.click(screen.getByRole('tab', { name: 'Bookings' }));
    expect(window.location.hash).toBe('#bookings');
    expect(screen.getByText('Bookings panel')).toBeTruthy();
  });

  it('exposes keyboard-operable tabs linked to their tabpanels', () => {
    render(<CalendlyPage />);

    const events = screen.getByRole('tab', { name: 'Event types' });
    expect(events.getAttribute('aria-controls')).toBe('scheduling-panel-events');
    fireEvent.keyDown(events, { key: 'ArrowRight' });

    const availability = screen.getByRole('tab', { name: 'Availability' });
    expect(availability.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(availability);
    expect(screen.getByRole('tabpanel', { name: 'Availability' })).toBeTruthy();
  });

  it('remounts the owner panels when the account changes or signs out', () => {
    const view = render(<CalendlyPage />);
    fireEvent.click(screen.getByRole('tab', { name: 'Availability' }));
    const draft = screen.getByRole<HTMLInputElement>('textbox', { name: 'Availability draft' });
    fireEvent.change(draft, { target: { value: 'first account' } });

    auth.userId = 'profile-2';
    view.rerender(<CalendlyPage />);
    const switched = screen.getByRole<HTMLInputElement>('textbox', { name: 'Availability draft' });
    expect(switched).not.toBe(draft);
    expect(switched.value).toBe('');

    fireEvent.change(switched, { target: { value: 'second account' } });
    auth.isAnonymous = true;
    view.rerender(<CalendlyPage />);
    expect(
      screen.getByRole<HTMLInputElement>('textbox', { name: 'Availability draft' }).value,
    ).toBe('');
  });
});
