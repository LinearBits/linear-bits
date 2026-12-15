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
for the Google Calendar connection and sync preferences. Existing Google OAuth return links to the
Availability tab still open the Calendars tab and show the result.

Scheduling applies the host’s availability to each event type’s local clock. Spring-forward times
that never occur are skipped, and repeated fall-back times keep their distinct UTC instants. The
reschedule picker omits the current start time. Retrying a move that already landed preserves the
booking, reminder schedule, and notification allowance.
