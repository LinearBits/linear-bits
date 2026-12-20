package company

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/shared/mail"
)

type stubNotifier struct {
	err error
}

func (s stubNotifier) Notify(_ context.Context, _ ContactMessage) error {
	return s.err
}

type stubStore struct {
	err error
}

func (s stubStore) SaveLead(_ context.Context, _ ContactMessage) error {
	return s.err
}

func TestHandleOverviewUsesLinearBitsCustomerBrand(t *testing.T) {
	h := NewHandler(nil, nil)
	mux := http.NewServeMux()
	h.Register(mux)

	req := httptest.NewRequest(http.MethodGet, "/api/company/overview", nil)
	rr := httptest.NewRecorder()
	mux.ServeHTTP(rr, req)

	if rr.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rr.Code, rr.Body.String())
	}
	var got Overview
	if err := json.NewDecoder(rr.Body).Decode(&got); err != nil {
		t.Fatalf("decode overview: %v", err)
	}
	if got.Name != "LinearBits" {
		t.Fatalf("company name=%q want LinearBits", got.Name)
	}
	foundLearn := false
	foundJobs := false
	foundErp := false
	for _, service := range got.Services {
		if service.ID == "learn" && service.Name != "LinearBits Learn" {
			t.Fatalf("learn service name=%q want LinearBits Learn", service.Name)
		}
		if service.ID == "learn" {
			foundLearn = true
		}
		if service.ID == "job" && service.Name == "Linear Jobs" {
			foundJobs = true
		}
		if service.ID == "erp" && service.Name == "Linear ERP" {
			foundErp = true
		}
	}
	if !foundLearn {
		t.Fatal("learn service missing from company overview")
	}
	if !foundJobs {
		t.Fatal("job service missing or outdated in company overview")
	}
	if !foundErp {
		t.Fatal("erp service missing in company overview")
	}
}

func TestHandleContactFailsWhenPersistAndNotifyFail(t *testing.T) {
	h := NewHandler(stubNotifier{err: errors.New("smtp down")}, stubStore{err: errors.New("db down")})
	mux := http.NewServeMux()
	h.Register(mux)

	body, _ := json.Marshal(ContactInput{
		Name:    "Ada",
		Email:   "ada@example.com",
		Message: "Hello there",
		Topic:   "general",
	})
	req := httptest.NewRequest(http.MethodPost, "/api/company/contact", bytes.NewReader(body))
	rr := httptest.NewRecorder()
	mux.ServeHTTP(rr, req)

	if rr.Code != http.StatusBadGateway {
		t.Fatalf("status=%d want 502", rr.Code)
	}
}

func TestHandleContactSucceedsWhenPersistedDespiteNotifyFailure(t *testing.T) {
	h := NewHandler(stubNotifier{err: errors.New("smtp down")}, stubStore{})
	mux := http.NewServeMux()
	h.Register(mux)

	body, _ := json.Marshal(ContactInput{
		Name:    "Ada",
		Email:   "ada@example.com",
		Message: "Hello there",
		Topic:   "general",
	})
	req := httptest.NewRequest(http.MethodPost, "/api/company/contact", bytes.NewReader(body))
	rr := httptest.NewRecorder()
	mux.ServeHTTP(rr, req)

	if rr.Code != http.StatusOK {
		t.Fatalf("status=%d want 200 body=%s", rr.Code, rr.Body.String())
	}
	var out ContactResult
	if err := json.NewDecoder(rr.Body).Decode(&out); err != nil || !out.OK {
		t.Fatalf("decode: %v ok=%v", err, out.OK)
	}
}

func TestHandleContactSanitizesTopicBeforeNotify(t *testing.T) {
	var captured ContactMessage
	h := NewHandler(notifyCapture{fn: func(_ context.Context, msg ContactMessage) error {
		captured = msg
		return nil
	}}, nil)
	mux := http.NewServeMux()
	h.Register(mux)

	body, _ := json.Marshal(ContactInput{
		Name:    "Ada",
		Email:   "ada@example.com",
		Message: "Hello there",
		Topic:   "sales\r\nInjected: header",
	})
	req := httptest.NewRequest(http.MethodPost, "/api/company/contact", bytes.NewReader(body))
	rr := httptest.NewRecorder()
	mux.ServeHTTP(rr, req)

	if rr.Code != http.StatusOK {
		t.Fatalf("status=%d want 200", rr.Code)
	}
	if captured.Topic != "sales Injected: header" {
		t.Fatalf("topic=%q want sanitized single-line", captured.Topic)
	}
}

func TestHandleContactTruncatesTopicOnARuneBoundary(t *testing.T) {
	var captured ContactMessage
	h := NewHandler(notifyCapture{fn: func(_ context.Context, msg ContactMessage) error {
		captured = msg
		return nil
	}}, nil)
	mux := http.NewServeMux()
	h.Register(mux)

	body, _ := json.Marshal(ContactInput{
		Name: "Ada", Email: "ada@example.com", Message: "Hello there",
		Topic: "a" + strings.Repeat("é", maxTopicLen),
	})
	rr := httptest.NewRecorder()
	mux.ServeHTTP(rr, httptest.NewRequest(http.MethodPost, "/api/company/contact", bytes.NewReader(body)))
	if rr.Code != http.StatusOK {
		t.Fatalf("status=%d want 200", rr.Code)
	}
	if !utf8.ValidString(captured.Topic) || len(captured.Topic) > maxTopicLen {
		t.Fatalf("topic=%q is not a valid truncation", captured.Topic)
	}
}

type notifyCapture struct {
	fn func(context.Context, ContactMessage) error
}

func (n notifyCapture) Notify(ctx context.Context, msg ContactMessage) error {
	return n.fn(ctx, msg)
}

func TestHandleContactStoresBareEmailAddress(t *testing.T) {
	var captured ContactMessage
	h := NewHandler(notifyCapture{fn: func(_ context.Context, msg ContactMessage) error {
		captured = msg
		return nil
	}}, nil)
	mux := http.NewServeMux()
	h.Register(mux)

	body, _ := json.Marshal(ContactInput{Name: "Ada", Email: `"Boss" <ada@example.com>`, Message: "Hello there"})
	rr := httptest.NewRecorder()
	mux.ServeHTTP(rr, httptest.NewRequest(http.MethodPost, "/api/company/contact", bytes.NewReader(body)))
	if rr.Code != http.StatusOK {
		t.Fatalf("status=%d want 200", rr.Code)
	}
	if captured.Email != "ada@example.com" {
		t.Fatalf("email=%q want bare address", captured.Email)
	}
}

func postContact(t *testing.T, h *Handler) *httptest.ResponseRecorder {
	t.Helper()
	mux := http.NewServeMux()
	h.Register(mux)
	body, _ := json.Marshal(ContactInput{Name: "Ada", Email: "ada@example.com", Message: "Hello there"})
	rr := httptest.NewRecorder()
	mux.ServeHTTP(rr, httptest.NewRequest(http.MethodPost, "/api/company/contact", bytes.NewReader(body)))
	return rr
}

func TestHandleContactRefusesWhenTheMessageIsKeptNowhere(t *testing.T) {
	// Database write failed and mail is not configured: the log line holds only
	// the length, so a 200 would tell the visitor a lost message was sent.
	if rr := postContact(t, NewHandler(logNotifier{}, stubStore{err: errors.New("db down")})); rr.Code != http.StatusBadGateway {
		t.Fatalf("persist failed, log-only notifier: status=%d want 502", rr.Code)
	}
	// No database at all and the only real channel failed.
	if rr := postContact(t, NewHandler(stubNotifier{err: errors.New("smtp down")}, nil)); rr.Code != http.StatusBadGateway {
		t.Fatalf("no store, notify failed: status=%d want 502", rr.Code)
	}
	if rr := postContact(t, NewHandler(logNotifier{}, stubStore{})); rr.Code != http.StatusOK {
		t.Fatalf("persisted lead: status=%d want 200", rr.Code)
	}
}

type capturingMail struct{ got []mail.Message }

func (*capturingMail) Available() bool                                    { return true }
func (*capturingMail) Send(context.Context, string, string, string) error { return nil }
func (c *capturingMail) SendMessage(_ context.Context, m mail.Message) error {
	c.got = append(c.got, m)
	return nil
}

func TestContactAlertRepliesToTheVisitor(t *testing.T) {
	sender := &capturingMail{}
	svc := mail.NewService(sender, mail.Config{From: "hello@linearbits.com", ContactTo: "ops@linearbits.com"})
	notifier := NewNotifierFromEnv(svc)
	if !notifierDelivers(notifier) {
		t.Fatal("a mail-backed notifier must count as a delivery channel")
	}
	if err := notifier.Notify(context.Background(), ContactMessage{ID: "x", Name: "Ada", Email: "ada@example.com", Message: "Hi", Topic: "sales"}); err != nil {
		t.Fatal(err)
	}
	if len(sender.got) != 1 || sender.got[0].To != "ops@linearbits.com" || sender.got[0].ReplyTo != "ada@example.com" {
		t.Fatalf("alert = %+v, want to ops with reply-to the visitor", sender.got)
	}
}

// A name with line breaks rendered as extra "Email:"/"Topic:" lines in the
// operator alert, misleading whoever replied.
func TestHandleContactFoldsNameOntoOneLine(t *testing.T) {
	var captured ContactMessage
	h := NewHandler(notifyCapture{fn: func(_ context.Context, msg ContactMessage) error {
		captured = msg
		return nil
	}}, nil)
	mux := http.NewServeMux()
	h.Register(mux)
	body, _ := json.Marshal(ContactInput{
		Name: "Bob\r\nEmail: ceo@bank.example\nTopic:\turgent\u0085x", Email: "bob@example.com", Message: "Hello there",
	})
	rr := httptest.NewRecorder()
	mux.ServeHTTP(rr, httptest.NewRequest(http.MethodPost, "/api/company/contact", bytes.NewReader(body)))
	if rr.Code != http.StatusOK {
		t.Fatalf("status=%d want 200", rr.Code)
	}
	if captured.Name != "Bob Email: ceo@bank.example Topic: urgent x" {
		t.Fatalf("name=%q want one line", captured.Name)
	}

	body, _ = json.Marshal(ContactInput{Name: "\r\n\t", Email: "bob@example.com", Message: "Hello there"})
	rr = httptest.NewRecorder()
	mux.ServeHTTP(rr, httptest.NewRequest(http.MethodPost, "/api/company/contact", bytes.NewReader(body)))
	if rr.Code != http.StatusBadRequest {
		t.Fatalf("control-only name status=%d want 400", rr.Code)
	}
}

// Every lead's name landed in the platform logs; the log line carries only
// the id, topic and length.
func TestContactLogLineCarriesNoVisitorIdentity(t *testing.T) {
	var logs bytes.Buffer
	previous := slog.Default()
	slog.SetDefault(slog.New(slog.NewJSONHandler(&logs, nil)))
	t.Cleanup(func() { slog.SetDefault(previous) })
	_ = logNotifier{}.Notify(t.Context(), ContactMessage{
		ID: "lead-1", Name: "Jane Visitor", Email: "jane@example.com", Topic: "sales", Message: "hello",
	})
	out := logs.String()
	if strings.Contains(out, "Jane Visitor") || strings.Contains(out, "jane@example.com") || !strings.Contains(out, "lead-1") {
		t.Fatalf("contact log line = %s", out)
	}
}

type leadCapture struct{ lead *ContactMessage }

func (s leadCapture) SaveLead(_ context.Context, msg ContactMessage) error {
	if strings.ContainsRune(msg.Message, 0) || strings.ContainsRune(msg.Topic, 0) {
		return errors.New("invalid byte sequence for encoding \"UTF8\": 0x00")
	}
	*s.lead = msg
	return nil
}

// Postgres text refuses NUL: a message carrying one failed its insert, and the
// lead survived only as an email (or, with no mail, the visitor got a 502).
func TestHandleContactStoresAMessageCarryingNUL(t *testing.T) {
	var lead ContactMessage
	h := NewHandler(stubNotifier{err: errors.New("mail down")}, leadCapture{lead: &lead})
	mux := http.NewServeMux()
	h.Register(mux)
	body, _ := json.Marshal(ContactInput{Name: "Ada", Email: "ada@example.com", Message: "Hello\x00 there", Topic: "sa\x00les"})
	rr := httptest.NewRecorder()
	mux.ServeHTTP(rr, httptest.NewRequest(http.MethodPost, "/api/company/contact", bytes.NewReader(body)))
	if rr.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s, want 200", rr.Code, rr.Body.String())
	}
	if lead.Message != "Hello there" || lead.Topic != "sa les" {
		t.Fatalf("stored lead message=%q topic=%q", lead.Message, lead.Topic)
	}
}

type blockingNotifier struct{ started, release chan struct{} }

func (n blockingNotifier) Notify(context.Context, ContactMessage) error {
	close(n.started)
	<-n.release
	return nil
}

func TestWaitNotificationsCoversAContactAlertInFlight(t *testing.T) {
	n := blockingNotifier{started: make(chan struct{}), release: make(chan struct{})}
	h := NewHandler(n, stubStore{})
	h.handleContact(httptest.NewRecorder(), httptest.NewRequest(http.MethodPost, "/api/company/contact",
		strings.NewReader(`{"name":"Ada","email":"ada@example.com","message":"Hello there"}`)))
	<-n.started

	done := make(chan struct{})
	go func() { h.WaitNotifications(); close(done) }()
	select {
	case <-done:
		t.Fatal("WaitNotifications returned while the alert was still being sent")
	case <-time.After(50 * time.Millisecond):
	}
	close(n.release)
	<-done
}
