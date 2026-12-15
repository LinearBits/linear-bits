package mail

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"testing"
)

type roundTripFunc func(*http.Request) (*http.Response, error)

func (f roundTripFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestSendFromPassesResendIdempotencyKey(t *testing.T) {
	var got string
	var payload struct {
		From    string            `json:"from"`
		ReplyTo string            `json:"reply_to"`
		Headers map[string]string `json:"headers"`
	}
	sender := NewResendSender("re_test", "from@example.com")
	sender.client = &http.Client{Transport: roundTripFunc(func(r *http.Request) (*http.Response, error) {
		got = r.Header.Get("Idempotency-Key")
		if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
			t.Fatal(err)
		}
		return &http.Response{
			StatusCode: http.StatusOK,
			Body:       io.NopCloser(strings.NewReader(`{"id":"email-1"}`)),
			Header:     make(http.Header),
		}, nil
	})}
	service := NewService(sender, Config{From: "from@example.com"})

	result, err := service.SendFrom(context.Background(), SendParams{
		From:           "candidate@careers.example.com",
		To:             "user@example.com",
		Subject:        "Forward",
		Text:           "body",
		ReplyTo:        "candidate@careers.example.com",
		IdempotencyKey: "forward-42",
		ListUnsubscribeURL: "https://api.example.com/api/learning-reminders/unsubscribe" +
			"?token=opaque-token",
	})
	if err != nil {
		t.Fatal(err)
	}
	if got != "forward-42" {
		t.Fatalf("idempotency header = %q", got)
	}
	if result == nil || result.ProviderID != "email-1" {
		t.Fatalf("result = %#v", result)
	}
	if payload.From != "candidate@careers.example.com" || payload.ReplyTo != "candidate@careers.example.com" {
		t.Fatalf("payload sender headers = %#v", payload)
	}
	wantHeaders := map[string]string{
		"List-Unsubscribe":      "<https://api.example.com/api/learning-reminders/unsubscribe?token=opaque-token>",
		"List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
	}
	if len(payload.Headers) != len(wantHeaders) {
		t.Fatalf("resend headers = %#v", payload.Headers)
	}
	for name, want := range wantHeaders {
		if got := payload.Headers[name]; got != want {
			t.Fatalf("resend header %s = %q, want %q", name, got, want)
		}
	}
}

type basicDeliverer struct{ calls int }

func (*basicDeliverer) Available() bool { return true }
func (d *basicDeliverer) Send(context.Context, string, string, string) error {
	d.calls++
	return nil
}

func TestSendFromRejectsExplicitSenderOnBasicTransport(t *testing.T) {
	sender := &basicDeliverer{}
	service := NewService(sender, Config{From: "default@example.com"})

	if service.SupportsExplicitFrom() {
		t.Fatal("basic transport must not claim explicit sender support")
	}
	_, err := service.SendFrom(context.Background(), SendParams{
		From:    "candidate@careers.example.com",
		To:      "jobs@example.com",
		Subject: "Application",
		Text:    "body",
		ReplyTo: "candidate@careers.example.com",
	})
	if err == nil || !strings.Contains(err.Error(), "alias-capable") {
		t.Fatalf("SendFrom error = %v", err)
	}
	if sender.calls != 0 {
		t.Fatalf("basic transport sends = %d, want 0", sender.calls)
	}
}

func TestSendFromRejectsUnsafeListUnsubscribeURLBeforeDelivery(t *testing.T) {
	for _, value := range []string{
		"http://api.example.com/api/learning-reminders/unsubscribe?token=opaque",
		"https://api.example.com/api/learning-reminders/unsubscribe?token=opaque\r\nBcc: attacker@example.com",
	} {
		sender := &basicDeliverer{}
		service := NewService(sender, Config{From: "default@example.com"})
		_, err := service.SendFrom(context.Background(), SendParams{
			To: "user@example.com", Subject: "Review", Text: "body", ListUnsubscribeURL: value,
		})
		if err == nil {
			t.Fatalf("unsafe URL accepted: %q", value)
		}
		if sender.calls != 0 {
			t.Fatalf("unsafe URL sent %d times", sender.calls)
		}
	}
}

func TestSendFromFailsClosedWhenTransportCannotSetUnsubscribeHeaders(t *testing.T) {
	sender := &basicDeliverer{}
	service := NewService(sender, Config{From: "default@example.com"})
	_, err := service.SendFrom(context.Background(), SendParams{
		To:                 "user@example.com",
		Subject:            "Review",
		Text:               "body",
		ListUnsubscribeURL: "https://api.example.com/api/learning-reminders/unsubscribe?token=opaque",
	})
	if err == nil || !strings.Contains(err.Error(), "does not support") {
		t.Fatalf("SendFrom error = %v", err)
	}
	if sender.calls != 0 {
		t.Fatalf("basic transport sends = %d, want 0", sender.calls)
	}
}
