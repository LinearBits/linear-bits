package calendly

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
)

// cappedReleaseStore refuses every booking write with err and records the caps
// the handler asked the transaction to enforce.
type cappedReleaseStore struct {
	*releaseStore
	err  error
	caps publicBookingCaps
}

func (s *cappedReleaseStore) CreateBookingWithEffects(_ context.Context, _ BookingInput, effects bookingEffects) (*Booking, error) {
	s.caps = effects.Caps
	return nil, s.err
}

func (s *cappedReleaseStore) RescheduleBookingByTokenWithEffects(
	_ context.Context, _, _, _ string, _, _, _, _ time.Time, effects bookingEffects,
) (*Booking, error) {
	s.caps = effects.Caps
	return nil, s.err
}

func cappedHandler(t *testing.T, err error) (*Handler, *cappedReleaseStore) {
	t.Helper()
	_, base, _ := releaseHandler(t, true)
	store := &cappedReleaseStore{releaseStore: base, err: err}
	h := NewHandler(store, releaseAuth{}, nil, nil)
	h.SetFeatureGate(featureflags.StaticGate{featureflags.Interview: true})
	return h, store
}

// A public link is an unauthenticated write: without caps one script holds
// every slot and turns reserve/cancel/reschedule into a free mail and SMS
// cannon. The caps live in the transaction; the handler must ask for them and
// answer each refusal with a status and a reason the page can tell apart.
func TestPublicBookingWritesAskForCapsAndExplainRefusals(t *testing.T) {
	start := bookableStart().Format(time.RFC3339)
	routes := map[string]struct{ path, body string }{
		"reserve": {
			"/api/calendly/book/public-token/reserve",
			`{"startsAt":"` + start + `","name":"Ada","email":"ada@example.com","phone":"+44 20 7946 0000"}`,
		},
		"reschedule": {"/api/calendly/manage/manage-token/reschedule", `{"startsAt":"` + start + `"}`},
	}
	refusals := []struct {
		err    error
		status int
		reason string
	}{
		{errInviteeBookingCap, http.StatusConflict, "booking_invitee_limit"},
		{errLinkBookingCap, http.StatusConflict, "booking_link_limit"},
		{errRecipientNotifyCap, http.StatusTooManyRequests, "booking_notification_limit"},
	}
	for name, route := range routes {
		for _, refusal := range refusals {
			t.Run(name+"/"+refusal.reason, func(t *testing.T) {
				h, store := cappedHandler(t, refusal.err)
				rec := releaseCall(t, h, http.MethodPost, route.path, route.body)
				if store.caps != defaultPublicBookingCaps {
					t.Fatalf("caps = %+v, want %+v", store.caps, defaultPublicBookingCaps)
				}
				if rec.Code != refusal.status {
					t.Fatalf("status = %d, want %d; body = %s", rec.Code, refusal.status, rec.Body.String())
				}
				var body struct{ Error, Reason string }
				if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
					t.Fatal(err)
				}
				if body.Reason != refusal.reason || body.Error == "" {
					t.Fatalf("body = %+v, want reason %q with a message", body, refusal.reason)
				}
			})
		}
	}
}

// Cancel is the drain path and must never be capped: it only releases a slot.
func TestPublicCancelIsNeverCapped(t *testing.T) {
	h, store := cappedHandler(t, nil)
	rec := releaseCall(t, h, http.MethodPost, "/api/calendly/manage/manage-token/cancel", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("cancel status = %d; body = %s", rec.Code, rec.Body.String())
	}
	if store.effects.Caps != (publicBookingCaps{}) {
		t.Fatalf("cancel asked for caps %+v", store.effects.Caps)
	}
}

type twilioRecorder struct{ to []string }

func (r *twilioRecorder) RoundTrip(req *http.Request) (*http.Response, error) {
	raw, _ := io.ReadAll(req.Body)
	form, _ := url.ParseQuery(string(raw))
	r.to = append(r.to, form.Get("To"))
	return &http.Response{StatusCode: http.StatusCreated, Body: io.NopCloser(strings.NewReader("{}")), Header: http.Header{}}, nil
}

// The SMS channel texts only the verified number the dispatcher resolved —
// never the phone a public booker typed.
func TestSMSTextsOnlyTheVerifiedNumber(t *testing.T) {
	rt := &twilioRecorder{}
	sms := &smsNotifier{sid: "AC1", token: "t", from: "+15550000000", client: &http.Client{Transport: rt}}
	typed := NotificationEvent{Kind: NotifyCreated, Booking: Booking{InviteePhone: "+1 900 555 0100"}}
	if err := sms.Deliver(context.Background(), typed); !errors.Is(err, errNothingToSend) || len(rt.to) != 0 {
		t.Fatalf("typed phone: err=%v texted=%v, want nothing sent", err, rt.to)
	}
	typed.SMSTo = "+15550100000"
	if err := sms.Deliver(context.Background(), typed); err != nil || len(rt.to) != 1 || rt.to[0] != "+15550100000" {
		t.Fatalf("verified phone: err=%v texted=%v", err, rt.to)
	}
}

type phoneVerifyingStore struct {
	*effectQueueStore
	verified map[string]string // profile id -> verified E.164
	err      error
	lookups  int
}

func (s *phoneVerifyingStore) ProfileHasVerifiedPhone(_ context.Context, profileID, phone string) (bool, error) {
	s.lookups++
	return s.verified[profileID] == phone, s.err
}

func TestBookingNotificationsTextOnlyABookersVerifiedPhone(t *testing.T) {
	const booker = "55555555-5555-4555-8555-555555555555"
	lookupDown := errors.New("database unavailable")
	for name, tc := range map[string]struct {
		booking Booking
		err     error
		want    string
		wantErr error
	}{
		"anonymous booker":        {booking: Booking{InviteePhone: "+1 555 010 0000"}},
		"someone else's number":   {booking: Booking{BookerProfileID: booker, InviteePhone: "+1 900 555 0100"}},
		"not E.164":               {booking: Booking{BookerProfileID: booker, InviteePhone: "555 010 0000"}},
		"booker's verified phone": {booking: Booking{BookerProfileID: booker, InviteePhone: "+1 (555) 010-0000"}, want: "+15550100000"},
		"lookup fails":            {booking: Booking{BookerProfileID: booker, InviteePhone: "+1 555 010 0000"}, err: lookupDown, wantErr: lookupDown},
	} {
		t.Run(name, func(t *testing.T) {
			tc.booking.ID, tc.booking.ManageToken, tc.booking.Status = "booking-1", "token", "confirmed"
			store := &phoneVerifyingStore{effectQueueStore: &effectQueueStore{booking: tc.booking}, verified: map[string]string{booker: "+15550100000"}, err: tc.err}
			for _, kind := range []string{"outbox", "reminder"} {
				notifier := &effectNotifier{}
				h := NewHandler(store, nil, nil, notifier)
				var err error
				if kind == "outbox" {
					err = h.dispatchBookingEffect(context.Background(), bookingEffect{
						ID: 1, Kind: effectNotifyCreated, Payload: bookingEffectPayload{Booking: tc.booking},
					})
				} else {
					err = h.dispatchReminder(context.Background(), tc.booking, EventType{}, 60)
				}
				if !errors.Is(err, tc.wantErr) {
					t.Fatalf("%s: err = %v, want %v", kind, err, tc.wantErr)
				}
				if tc.wantErr == nil && notifier.event.SMSTo != tc.want {
					t.Fatalf("%s: SMSTo = %q, want %q", kind, notifier.event.SMSTo, tc.want)
				}
			}
		})
	}
}

func TestE164AcceptsOnlyAnInternationalNumber(t *testing.T) {
	for in, want := range map[string]string{
		"+1 (555) 010-0000":  "+15550100000",
		" +44 20.7946.0000 ": "+442079460000",
		"555 010 0000":       "",
		"+1 555 010 0000 x2": "",
		"+0 555 010 0000":    "",
		"+12":                "",
	} {
		if got := e164(in); got != want {
			t.Fatalf("e164(%q) = %q, want %q", in, got, want)
		}
	}
}
