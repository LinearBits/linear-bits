package calendly

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/shared/egress"

	"github.com/LinearBits/linear-bits/shared/mail"
	"github.com/LinearBits/linear-bits/shared/safe"
	"github.com/LinearBits/linear-bits/shared/textutil"
)

// NotificationKind identifies a booking lifecycle event.
type NotificationKind string

const (
	NotifyCreated     NotificationKind = "created"
	NotifyCanceled    NotificationKind = "canceled"
	NotifyRescheduled NotificationKind = "rescheduled"
	NotifyReminder    NotificationKind = "reminder"
)

// NotificationEvent is delivered to owner + invitee channels.
type NotificationEvent struct {
	Kind           NotificationKind
	Booking        Booking
	EventType      EventType
	OwnerName      string
	OwnerEmail     string
	ManageURL      string
	IdempotencyKey string
	// SMSTo is the verified E.164 number the SMS channel may text; empty means
	// no SMS (see Handler.verifiedSMSTo). Never the raw typed InviteePhone.
	SMSTo string
	// Channel limits delivery to one channel (channelEmail or channelSMS), as
	// the outbox queues one effect per channel; empty means every channel.
	Channel string
}

const (
	channelEmail = "email"
	channelSMS   = "sms"
)

// Notifier delivers booking notifications. Implementations are best-effort:
// they must never block the request meaningfully, error out the caller, or panic.
type Notifier interface {
	Notify(ctx context.Context, ev NotificationEvent)
}

// deliverer is the opt-in surface for notifiers that can report whether a
// message actually went out, which the reminder worker needs before it treats
// a claimed reminder as sent.
type deliverer interface {
	Deliver(ctx context.Context, ev NotificationEvent) error
}

// deliver reports a delivery failure when the notifier can tell, and otherwise
// falls back to best-effort Notify.
func deliver(ctx context.Context, n Notifier, ev NotificationEvent) error {
	if d, ok := n.(deliverer); ok {
		return d.Deliver(ctx, ev)
	}
	n.Notify(ctx, ev)
	return nil
}

var sharedHTTPClient = egress.NewClient(egress.Options{Name: "calendly_notify", Timeout: 10 * time.Second})

// NewNotifierFromEnv composes the active channels. The in-app/log channel is
// always on; email uses the shared mail service when available; SMS (Twilio)
// enables when its credentials are present.
func NewNotifierFromEnv(mailSvc *mail.Service) Notifier {
	channels := []Notifier{logNotifier{}}
	if mailSvc != nil && mailSvc.Available() {
		channels = append(channels, &emailNotifier{mail: mailSvc})
		slog.Info("calendly: email notifications enabled")
	}
	tw := config.LoadTwilio()
	sid := tw.AccountSID
	tok := tw.AuthToken
	fromNum := textutil.FirstNonEmpty(tw.CalendlyFrom, tw.FromNumber)
	if sid != "" && tok != "" && fromNum != "" {
		channels = append(channels, &smsNotifier{sid: sid, token: tok, from: fromNum, client: sharedHTTPClient})
		slog.Info("calendly: SMS notifications enabled (Twilio)")
	}
	if len(channels) == 1 {
		return channels[0]
	}
	return multiNotifier{channels: channels}
}

// logNotifier is the always-on in-app audit channel.
type logNotifier struct{}

func (logNotifier) Notify(_ context.Context, ev NotificationEvent) {
	slog.Info("calendly notification",
		"kind", ev.Kind, "bookingId", ev.Booking.ID, "eventType", ev.EventType.Title,
		"startsAt", ev.Booking.StartsAt.UTC().Format(time.RFC3339))
}

type multiNotifier struct{ channels []Notifier }

func (m multiNotifier) Notify(ctx context.Context, ev NotificationEvent) {
	_ = m.Deliver(ctx, ev)
}

// errNothingToSend is what a channel returns when this event gives it nothing
// to do — an SMS channel with no phone number, an email channel with no
// addresses. It is not a success and it is not a failure.
//
// The distinction is the whole point. Deliver used to treat any nil return as
// "delivered", so a channel that sent nothing counted as one that had: with
// Twilio configured and an invitee who left the phone field blank, a failing
// email plus a no-op SMS came out as success. The outbox stamped delivered_at,
// the reminder claim was kept, and the confirmation was never sent and never
// retried.
var errNothingToSend = errors.New("calendly: channel had nothing to send")

// Deliver retries only when a channel actually tried to send and every attempt
// failed. Twilio's Messages endpoint does not provide a documented idempotency
// contract, so retrying a partially successful fan-out could duplicate an SMS —
// a successful SMS therefore still suppresses a retry of a failed email. Email
// retries are provider-idempotent through NotificationEvent.IdempotencyKey.
// The booking outbox avoids that trade-off by queueing one effect per Channel.
//
// A fan-out where nothing had anywhere to go returns nil: an event with no
// recipient is finished, not failed, and returning an error would make the
// outbox retry it until it dead-lettered.
func (m multiNotifier) Deliver(ctx context.Context, ev NotificationEvent) error {
	var errs []error
	delivered := false
	attempted := false
	for _, c := range m.channels {
		d, ok := c.(deliverer)
		if !ok {
			c.Notify(ctx, ev)
			continue
		}
		err := d.Deliver(ctx, ev)
		if errors.Is(err, errNothingToSend) {
			continue
		}
		attempted = true
		if err != nil {
			errs = append(errs, err)
			continue
		}
		delivered = true
	}
	if delivered || !attempted {
		return nil
	}
	return errors.Join(errs...)
}

// humanWhen renders the start time in the recipient's own wall clock: the event
// type's zone for the owner (who sees every booking in one consistent zone) and
// the invitee's zone for the invitee. Both fall back to UTC.
func humanWhen(ev NotificationEvent, forOwner bool) string {
	if ev.Booking.StartsAt.IsZero() {
		return ""
	}
	tz := ev.Booking.InviteeTimezone
	if forOwner {
		tz = ev.EventType.Timezone
	}
	return ev.Booking.StartsAt.In(loadLocation(tz)).Format("Mon 02 Jan 2006 3:04 PM MST")
}

// emailSubjectAndBody renders a structured email for either side of a booking.
// It deliberately omits absent facts instead of emitting empty labels.
func emailSubjectAndBody(ev NotificationEvent, forOwner bool) (string, string) {
	title := singleLine(ev.EventType.Title)
	subject := bookingSubject(ev.Kind, forOwner, title)

	var b strings.Builder
	recipientName := ev.Booking.InviteeName
	if forOwner {
		recipientName = ev.OwnerName
	}
	if recipientName = singleLine(recipientName); recipientName != "" {
		fmt.Fprintf(&b, "Hi %s,\n\n", recipientName)
	} else {
		b.WriteString("Hello,\n\n")
	}
	b.WriteString(bookingLead(ev.Kind, forOwner))
	b.WriteString("\n\n")

	writeEmailFact(&b, "Event", title)
	if forOwner {
		writeEmailFact(&b, "Guest", ev.Booking.InviteeName)
		writeEmailFact(&b, "Guest email", ev.Booking.InviteeEmail)
		writeEmailFact(&b, "Guest phone", ev.Booking.InviteePhone)
	} else {
		writeEmailFact(&b, "Host", textutil.FirstNonEmpty(ev.OwnerName, ev.OwnerEmail))
	}
	writeEmailFact(&b, bookingTimeLabel(ev.Kind), humanWhen(ev, forOwner))
	writeEmailFact(&b, "Duration", bookingDuration(ev))
	writeEmailFact(&b, "Location", ev.EventType.Location)
	writeEmailFact(&b, "Details", ev.EventType.Description)
	if forOwner {
		writeEmailFact(&b, "Guest notes", ev.Booking.InviteeNotes)
	} else if ev.Kind != NotifyCanceled {
		writeEmailFact(&b, "Manage your booking", ev.ManageURL)
	}

	b.WriteString("\nScheduling provided by LinearBits.\n")
	return subject, b.String()
}

func bookingSubject(kind NotificationKind, forOwner bool, title string) string {
	prefix := "Booking confirmed"
	switch kind {
	case NotifyReminder:
		prefix = "Upcoming booking"
	case NotifyRescheduled:
		prefix = "Booking rescheduled"
	case NotifyCanceled:
		prefix = "Booking canceled"
	case NotifyCreated:
		if forOwner {
			prefix = "New booking"
		}
	default:
		if forOwner {
			prefix = "New booking"
		}
	}
	if title == "" {
		return prefix
	}
	runes := []rune(title)
	if len(runes) > 180 {
		title = string(runes[:179]) + "…"
	}
	return prefix + ": " + title
}

func bookingLead(kind NotificationKind, forOwner bool) string {
	if forOwner {
		switch kind {
		case NotifyReminder:
			return "This booking is coming up."
		case NotifyRescheduled:
			return "A booking has been rescheduled."
		case NotifyCanceled:
			return "A booking has been canceled."
		default:
			return "A new booking has been confirmed."
		}
	}
	switch kind {
	case NotifyReminder:
		return "Here is a reminder for your upcoming booking."
	case NotifyRescheduled:
		return "Your booking has been rescheduled."
	case NotifyCanceled:
		return "Your booking has been canceled."
	default:
		return "Your booking is confirmed."
	}
}

func bookingTimeLabel(kind NotificationKind) string {
	switch kind {
	case NotifyRescheduled:
		return "New time"
	case NotifyCanceled:
		return "Scheduled time"
	default:
		return "When"
	}
}

func bookingDuration(ev NotificationEvent) string {
	minutes := 0
	if !ev.Booking.StartsAt.IsZero() && ev.Booking.EndsAt.After(ev.Booking.StartsAt) {
		minutes = int(ev.Booking.EndsAt.Sub(ev.Booking.StartsAt) / time.Minute)
	} else if ev.EventType.DurationMinutes > 0 {
		minutes = ev.EventType.DurationMinutes
	}
	if minutes <= 0 {
		return ""
	}
	hours, remainder := minutes/60, minutes%60
	if hours == 0 {
		return fmt.Sprintf("%d minutes", minutes)
	}
	if remainder == 0 {
		if hours == 1 {
			return "1 hour"
		}
		return fmt.Sprintf("%d hours", hours)
	}
	hourLabel := "hours"
	if hours == 1 {
		hourLabel = "hour"
	}
	return fmt.Sprintf("%d %s %d minutes", hours, hourLabel, remainder)
}

func writeEmailFact(b *strings.Builder, label, value string) {
	value = strings.TrimSpace(strings.ReplaceAll(value, "\r", ""))
	if value == "" {
		return
	}
	lines := strings.Split(value, "\n")
	fmt.Fprintf(b, "%s: %s\n", label, strings.TrimSpace(lines[0]))
	for _, line := range lines[1:] {
		if line = strings.TrimSpace(line); line != "" {
			fmt.Fprintf(b, "  %s\n", line)
		}
	}
}

func singleLine(value string) string {
	return strings.Join(strings.Fields(value), " ")
}

// smsBody stays intentionally compact and independent from the richer email.
func smsBody(ev NotificationEvent) string {
	lead := "Booking confirmed"
	switch ev.Kind {
	case NotifyReminder:
		lead = "Reminder"
	case NotifyRescheduled:
		lead = "Booking rescheduled"
	case NotifyCanceled:
		lead = "Booking canceled"
	}
	var b strings.Builder
	b.WriteString("LinearBits: ")
	b.WriteString(lead)
	if title := singleLine(ev.EventType.Title); title != "" {
		b.WriteString(" — ")
		b.WriteString(title)
	}
	if host := singleLine(textutil.FirstNonEmpty(ev.OwnerName, ev.OwnerEmail)); host != "" {
		b.WriteString(" with ")
		b.WriteString(host)
	}
	if when := humanWhen(ev, false); when != "" {
		b.WriteString(" at ")
		b.WriteString(when)
	}
	b.WriteString(".")
	if manageURL := singleLine(ev.ManageURL); ev.Kind != NotifyCanceled && manageURL != "" {
		b.WriteString(" Manage: ")
		b.WriteString(manageURL)
	}
	return b.String()
}

// emailNotifier sends booking emails via the shared mail service.
type emailNotifier struct {
	mail *mail.Service
}

func (e *emailNotifier) Notify(ctx context.Context, ev NotificationEvent) {
	_ = e.Deliver(ctx, ev)
}

func (e *emailNotifier) Deliver(ctx context.Context, ev NotificationEvent) error {
	if e.mail == nil || (ev.Channel != "" && ev.Channel != channelEmail) {
		return errNothingToSend
	}
	var errs []error
	attempted := false
	if ev.Booking.InviteeEmail != "" {
		attempted = true
		subj, body := emailSubjectAndBody(ev, false)
		if _, err := e.mail.SendFrom(ctx, mail.SendParams{
			To: ev.Booking.InviteeEmail, Subject: subj, Text: body,
			Hero: mail.HeroCalendar, Label: "Booking",
			Attachments:    []mail.Attachment{icsAttachment(ev, true)},
			IdempotencyKey: ev.IdempotencyKey + ":invitee",
		}); err != nil {
			slog.WarnContext(ctx, "calendly email send failed", "to", "invitee", "error", err)
			errs = append(errs, err)
		}
	}
	if ev.OwnerEmail != "" {
		attempted = true
		subj, body := emailSubjectAndBody(ev, true)
		if _, err := e.mail.SendFrom(ctx, mail.SendParams{
			To: ev.OwnerEmail, Subject: subj, Text: body,
			Hero: mail.HeroCalendar, Label: "Booking",
			Attachments:    []mail.Attachment{icsAttachment(ev, false)},
			IdempotencyKey: ev.IdempotencyKey + ":owner",
		}); err != nil {
			slog.WarnContext(ctx, "calendly email send failed", "to", "owner", "error", err)
			errs = append(errs, err)
		}
	}
	if !attempted {
		return errNothingToSend
	}
	return errors.Join(errs...)
}

// icsAttachment renders the booking as a calendar invite attachment, with the
// iCalendar METHOD/SEQUENCE matching the notification kind. The invitee's
// bearer manage URL is included only in their own live-event attachment.
func icsAttachment(ev NotificationEvent, includeManageURL bool) mail.Attachment {
	method := methodForKind(ev.Kind)
	manageURL := ""
	if includeManageURL && method != ICSCancel {
		manageURL = ev.ManageURL
	}
	data := BuildICS(ICSInput{
		Booking:       ev.Booking,
		EventType:     ev.EventType,
		OrganizerName: ev.OwnerName,
		OrganizerMail: ev.OwnerEmail,
		ManageURL:     manageURL,
		Method:        method,
		Sequence:      icsSequence(ev.Booking, method),
	})
	return mail.Attachment{
		Filename:    "invite.ics",
		ContentType: "text/calendar; charset=utf-8; method=" + string(method),
		Content:     data,
	}
}

// smsNotifier sends an SMS to the invitee via the Twilio Messages API.
type smsNotifier struct {
	sid    string
	token  string
	from   string
	client *http.Client
}

func (s *smsNotifier) Notify(ctx context.Context, ev NotificationEvent) {
	_ = s.Deliver(ctx, ev)
}

func (s *smsNotifier) Deliver(ctx context.Context, ev NotificationEvent) error {
	if ev.SMSTo == "" || (ev.Channel != "" && ev.Channel != channelSMS) {
		return errNothingToSend
	}
	body := smsBody(ev)
	form := url.Values{}
	form.Set("To", ev.SMSTo)
	form.Set("From", s.from)
	form.Set("Body", body)
	endpoint := fmt.Sprintf("https://api.twilio.com/2010-04-01/Accounts/%s/Messages.json", s.sid)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, strings.NewReader(form.Encode()))
	if err != nil {
		return err
	}
	req.SetBasicAuth(s.sid, s.token)
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	resp, err := s.client.Do(req)
	if err != nil {
		slog.WarnContext(ctx, "calendly sms send failed", "error", err)
		return err
	}
	defer func() { _ = safe.DrainAndClose(resp.Body, 0) }()
	if resp.StatusCode >= 300 {
		slog.WarnContext(ctx, "calendly sms non-2xx", "status", resp.StatusCode)
		if twilioRejected(resp.StatusCode) {
			return fmt.Errorf("%w: twilio status %d", errPermanentDelivery, resp.StatusCode)
		}
		return fmt.Errorf("twilio status %d", resp.StatusCode)
	}
	return nil
}

// errPermanentDelivery marks a send the provider refused for good: the same
// request can only be refused again, so the outbox dead-letters it at once
// with the reason instead of retrying it ten times first.
var errPermanentDelivery = errors.New("calendly: provider rejected the message")

// twilioRejected reports a 4xx about the message itself (an invalid or
// unreachable number). Credentials (401/403), timeouts and rate limits can
// clear, so they stay retryable.
func twilioRejected(status int) bool {
	switch status {
	case http.StatusUnauthorized, http.StatusForbidden, http.StatusRequestTimeout, http.StatusTooManyRequests:
		return false
	}
	return status >= 400 && status < 500
}
