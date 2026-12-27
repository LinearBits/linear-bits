package calendly

import (
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/shared/textutil"
)

// ICS (iCalendar / RFC 5545) invite generation. A booking confirmation, a
// reschedule, and a cancellation each produce a single-VEVENT document that
// email clients and the public .ics endpoint turn into a real calendar entry.

// ICSMethod is the iCalendar METHOD of an invite payload.
type ICSMethod string

const (
	ICSRequest ICSMethod = "REQUEST" // create / update — add or move the event
	ICSCancel  ICSMethod = "CANCEL"  // withdraw the event
)

const icsProdID = "-//Linearbits//Scheduling//EN"

// ICSInput bundles everything needed to render one invite.
type ICSInput struct {
	Booking       Booking
	EventType     EventType
	OrganizerName string
	OrganizerMail string
	ManageURL     string
	Method        ICSMethod
	Sequence      int // must increase across updates so clients apply the latest
}

// BuildICS renders an iCalendar document (CRLF-terminated, line-folded) for a
// single booking.
func BuildICS(in ICSInput) []byte {
	status := "CONFIRMED"
	if in.Method == ICSCancel {
		status = "CANCELLED"
	}
	summary := strings.TrimSpace(in.EventType.Title)
	if summary == "" {
		summary = "Meeting"
	}

	descParts := make([]string, 0, 4)
	if description := strings.TrimSpace(in.EventType.Description); description != "" {
		descParts = append(descParts, description)
	}
	if notes := strings.TrimSpace(in.Booking.InviteeNotes); notes != "" {
		descParts = append(descParts, "Notes: "+notes)
	}
	if manageURL := strings.TrimSpace(in.ManageURL); in.Method != ICSCancel && manageURL != "" {
		descParts = append(descParts, "Reschedule or cancel: "+manageURL)
	}
	descParts = append(descParts, "Scheduling provided by LinearBits.")
	desc := strings.Join(descParts, "\n")

	var b strings.Builder
	line := func(s string) {
		// A logical content line must never contain a raw CR/LF: an embedded
		// newline in any interpolated field (invitee email, location, notes)
		// would inject additional iCalendar lines/properties. TEXT values are
		// already \n-escaped; this strip also guards param and mailto values.
		s = strings.ReplaceAll(s, "\r", "")
		s = strings.ReplaceAll(s, "\n", "")
		b.WriteString(foldICSLine(s))
		b.WriteString("\r\n")
	}
	line("BEGIN:VCALENDAR")
	line("VERSION:2.0")
	line("PRODID:" + icsProdID)
	line("CALSCALE:GREGORIAN")
	line("METHOD:" + string(in.Method))
	line("BEGIN:VEVENT")
	line("UID:" + icsUID(in.Booking))
	line("SEQUENCE:" + strconv.Itoa(in.Sequence))
	// The revision's own time, not the render time: the invite rides in a mail
	// sent under a provider idempotency key, and a retry whose bytes differ is
	// refused (409) instead of being answered with the original send.
	stamp := in.Booking.UpdatedAt
	if stamp.IsZero() {
		stamp = time.Now()
	}
	line("DTSTAMP:" + icsTime(stamp))
	line("DTSTART:" + icsTime(in.Booking.StartsAt))
	line("DTEND:" + icsTime(in.Booking.EndsAt))
	line("SUMMARY:" + escapeICSText(summary))
	if desc != "" {
		line("DESCRIPTION:" + escapeICSText(desc))
	}
	if strings.TrimSpace(in.EventType.Location) != "" {
		line("LOCATION:" + escapeICSText(in.EventType.Location))
	}
	if org := strings.TrimSpace(in.OrganizerMail); org != "" {
		cn := textutil.FirstNonEmpty(in.OrganizerName, org)
		line("ORGANIZER;CN=" + escapeICSParam(cn) + ":mailto:" + escapeICSAddr(org))
	}
	if inv := strings.TrimSpace(in.Booking.InviteeEmail); inv != "" {
		cn := textutil.FirstNonEmpty(in.Booking.InviteeName, inv)
		line("ATTENDEE;CN=" + escapeICSParam(cn) + ";ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED;RSVP=FALSE:mailto:" + escapeICSAddr(inv))
	}
	line("STATUS:" + status)
	// A courtesy in-client reminder 30 minutes prior (our server also sends its
	// own out-of-band reminders); only meaningful on a live invite.
	if in.Method == ICSRequest {
		line("BEGIN:VALARM")
		line("ACTION:DISPLAY")
		line("DESCRIPTION:" + escapeICSText("Reminder: "+summary))
		line("TRIGGER:-PT30M")
		line("END:VALARM")
	}
	line("END:VEVENT")
	line("END:VCALENDAR")
	return []byte(b.String())
}

// icsUID is stable per booking so reschedules/cancels update the same event.
func icsUID(bk Booking) string {
	id := bk.ID
	if id == "" {
		id = bk.ManageToken
	}
	return "calendly-" + id + "@linearbits"
}

// icsTime formats a time as a UTC iCalendar timestamp (…Z).
func icsTime(t time.Time) string {
	return t.UTC().Format("20060102T150405Z")
}

// escapeICSText escapes reserved characters in a TEXT value (RFC 5545 §3.3.11).
func escapeICSText(s string) string {
	s = strings.ReplaceAll(s, `\`, `\\`)
	s = strings.ReplaceAll(s, ";", `\;`)
	s = strings.ReplaceAll(s, ",", `\,`)
	s = strings.ReplaceAll(s, "\r\n", `\n`)
	s = strings.ReplaceAll(s, "\n", `\n`)
	s = strings.ReplaceAll(s, "\r", `\n`)
	return s
}

// escapeICSParam sanitizes a parameter value such as CN= (strips separators).
func escapeICSParam(s string) string {
	r := strings.NewReplacer("\"", "", ":", " ", ";", " ", ",", " ", "\r", " ", "\n", " ")
	return r.Replace(s)
}

// escapeICSAddr sanitizes an address emitted after "mailto:" so it cannot break
// out of its property line — strips CR/LF, whitespace, and the iCalendar
// separators that would otherwise start a new parameter or value.
func escapeICSAddr(s string) string {
	r := strings.NewReplacer("\r", "", "\n", "", " ", "", ";", "", ",", "", ":", "", "\"", "")
	return r.Replace(s)
}

// foldICSLine folds a content line to <=75 octets with CRLF + leading space,
// never splitting a UTF-8 rune (RFC 5545 §3.1).
func foldICSLine(line string) string {
	const limit = 73 // leave room for the leading space on continuation lines
	if len(line) <= limit {
		return line
	}
	var b strings.Builder
	for len(line) > limit {
		cut := limit
		for cut > 0 && !utf8.RuneStart(line[cut]) {
			cut--
		}
		if cut == 0 {
			cut = limit
		}
		b.WriteString(line[:cut])
		b.WriteString("\r\n ")
		line = line[cut:]
	}
	b.WriteString(line)
	return b.String()
}

// methodForKind maps a notification kind to the iCalendar METHOD: a cancellation
// withdraws the event, everything else adds or updates it.
func methodForKind(kind NotificationKind) ICSMethod {
	if kind == NotifyCanceled {
		return ICSCancel
	}
	return ICSRequest
}

// icsSequence derives a monotonically non-decreasing SEQUENCE from the booking's
// last-updated time, so each reschedule/cancel supersedes prior invites in
// calendar clients (RFC 5546 requires SEQUENCE to increase across revisions —
// a fixed per-kind value loses the 2nd reschedule). A booking is updated on
// every reschedule/cancel, so UpdatedAt is strictly increasing per booking.
// A CANCEL can land in the same second as the reschedule before it, so it
// counts one higher: an equal SEQUENCE lets clients keep the meeting.
func icsSequence(bk Booking, method ICSMethod) int {
	u := bk.UpdatedAt.Unix()
	if u < 0 {
		return 0
	}
	if method == ICSCancel {
		u++
	}
	return int(u)
}
