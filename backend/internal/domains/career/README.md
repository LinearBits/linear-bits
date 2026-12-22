# Career domains

`calendly/`, `company/`, `interview/`, `resume/` and `voiceclone/` serve the career surfaces. The
interview board itself is described in
[the interview surface README](../../../../web/src/surfaces/career/interview/README.md).

## Interview and study session lifecycle

Interview and study sessions stay `active` until they are ended. Hosts forget, so a leftover guest
token would otherwise remain a live capability for weeks. The pad API ends a session that has gone
`INTERVIEW_IDLE_DAYS` (7 by default) without a REST write and without any participant
`last_seen_at`. Personal-room and Calendly-provisioned boards use the same active board allowance.
When a booking has a metered host, the reservation and its board share a database transaction. At
the cap the booking invitee gets a capacity message and no booking or notification is created. A
confirmed booking whose meeting has not finished or finished inside the idle window keeps the board
open, because reserve can create it days or weeks before the slot. Ending a board releases the slot
and keeps the board row for review. Reopen takes an available slot and mints a fresh invite. Existing
boards remain accessible to the host after a downgrade. Guest token, room-code, and
collab-auth reads apply the same rule immediately so a stale invite does not wait for the next
sweep. The window will not be configured below 1 day.

## Scheduling

In the Scheduling workspace, use Availability for weekly hours and date overrides, and Calendars
for connected calendars and their sync preferences.

Scheduling applies the host’s availability to each event type’s local clock. Spring-forward times
that never occur are skipped, and repeated fall-back times keep their distinct UTC instants. The
reschedule picker omits the current start time. Retrying a move that already landed preserves the
booking, reminder schedule, and notification allowance.

### Connected calendars

A host connects a calendar account under Calendars. Google Calendar is the only provider today.
Each connection does up to three things, and the host can turn each one off:

- **Check for conflicts.** Busy times in the chosen calendars hide booking slots. If the calendar
  is down, slots are still offered.
- **Add meetings.** A confirmed booking has one event; a reschedule moves it and a cancel removes
  it. Changing an event type's title or location updates its upcoming meetings.
- **Show availability.** Each distinct set of weekly hours is one repeating event, and each date
  override is its own event. They are marked free, have no reminders, and never block slots.

Sync goes one way. An edit made in the outside calendar is not read back into availability, and it
is replaced the next time that event changes in LinearBits. Weekly hours have no timezone of their
own, so they are shown in the one most active event types use, or the calendar account's when there
are none. Disconnecting removes the availability events and keeps the meetings.

Meetings sync through `calendly_booking_outbox` (`calendar_sync`). Availability sync is a due time
on the connection row: every write that changes availability calls `queueAvailabilitySync` in its
own transaction, and the `calendly-availability-sync` worker compares the calendar with the current
hours. A new write path has to make that call too. `calendly_calendar_links` records which event
holds which booking or availability window.

#### Add a calendar provider

1. Implement `calendarProvider` (`calendly/calendar_provider.go`) in a new `calendar_<name>.go`.
   `calendar_google.go` is the example. Return `connectkit.ErrReauth`, `connectkit.ErrUnavailable`
   or `errCalendarForbidden`, never a provider's own status code.
2. Add it to `calendarProviders`. Routes, storage, sync, disconnect, erasure and key rotation
   follow from its `ID()`.
3. Read its client id and secret in `internal/platform/config`, and list them in `.env.example`.
4. Add its consent-screen host to `OAUTH_HOSTS` in
   `web/src/surfaces/career/calendly/CalendarConnections.tsx`. The browser refuses any other address.

A connection that is not a calendar keeps its own tables and routes, and uses
`internal/platform/connectkit` for the OAuth round trip, sealed credentials, refresh and revocation.

#### Set up Google Calendar

1. In Google Cloud, enable the Google Calendar API and configure the OAuth consent screen with the
   scopes `calendar.events.freebusy`, `calendar.calendarlist.readonly` and `calendar.events.owned`.
2. Create an OAuth client of type Web application. Add the redirect URI
   `${API_PUBLIC_URL}/api/calendly/connections/google/callback`, spelled exactly.
3. Set `GOOGLE_CALENDAR_CLIENT_ID` and `GOOGLE_CALENDAR_CLIENT_SECRET` on the server. Until both are
   set, the Calendars tab says that Google Calendar is unavailable.

While the consent screen is in Testing, only listed test users can connect, and Google expires each
connection after 7 days. Publish the app to lift that.
