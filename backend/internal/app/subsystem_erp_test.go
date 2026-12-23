package app

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/mail"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestOpenERPSubsystemWithoutRegisteredProvider(t *testing.T) {
	restore := erpcontract.SwapProviderForTest(nil)
	defer restore()

	t.Run("auto mode degrades gracefully when no provider is compiled", func(t *testing.T) {
		h, required, err := openERPSubsystem(context.Background(), nil, config.Config{ERPEnabledMode: "auto"}, nil, nil, nil, nil)
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if required {
			t.Fatalf("required = true, want false")
		}
		if h != nil {
			t.Fatalf("handler = %v, want nil", h)
		}
	})

	t.Run("true mode fails closed with ErrNotCompiled", func(t *testing.T) {
		h, required, err := openERPSubsystem(context.Background(), nil, config.Config{ERPEnabledMode: "true"}, nil, nil, nil, nil)
		if !errors.Is(err, erpcontract.ErrNotCompiled) {
			t.Fatalf("err = %v, want erpcontract.ErrNotCompiled", err)
		}
		if !required {
			t.Fatalf("required = false, want true")
		}
		if h != nil {
			t.Fatalf("handler = %v, want nil", h)
		}
	})

	t.Run("false mode stays off without error", func(t *testing.T) {
		h, required, err := openERPSubsystem(context.Background(), nil, config.Config{ERPEnabledMode: "false"}, nil, nil, nil, nil)
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if required || h != nil {
			t.Fatalf("got handler=%v required=%v, want nil/false", h, required)
		}
	})
}

func TestWirePadToERPEventsForwardsCoreTopicsWithoutLoops(t *testing.T) {
	bus := domainevents.New(domainevents.Options{Workers: 1})
	defer bus.Close(0)

	type recorded struct {
		eventType string
		actorID   string
		entityID  string
		payload   map[string]any
	}
	var mu sync.Mutex
	var got []recorded

	wirePadToERPEvents(bus, func(_ context.Context, eventType, actorID, entityID string, payload map[string]any) {
		mu.Lock()
		got = append(got, recorded{eventType: eventType, actorID: actorID, entityID: entityID, payload: payload})
		mu.Unlock()
	})

	domainevents.Publish(bus, domainevents.CourseCompleted, "profile-1", domainevents.CourseCompletedPayload{CourseID: "algorithms"})
	domainevents.Publish(bus, domainevents.ProblemVerified, "profile-1", domainevents.ProblemVerifiedPayload{
		ProblemID:      "two-sum",
		Language:       "go",
		ContentVersion: "1.0.0",
	})
	// ERP events forwarded into Pad must never bounce back to ERP.
	domainevents.Publish(bus, domainevents.ERPDomainEvent, "", domainevents.ERPDomainEventPayload{
		EventType: "sale.created",
		TenantID:  "tenant-1",
		EntityID:  "sale-1",
	})
	bus.Wait()

	mu.Lock()
	defer mu.Unlock()
	if len(got) != 2 {
		t.Fatalf("forwarded %d events, want 2: %+v", len(got), got)
	}
	if got[0].eventType != "pad.course.completed" || got[0].actorID != "profile-1" || got[0].entityID != "algorithms" {
		t.Fatalf("unexpected first forwarded event: %+v", got[0])
	}
	if got[1].eventType != "pad.problem.verified" || got[1].entityID != "two-sum" || got[1].payload["language"] != "go" {
		t.Fatalf("unexpected second forwarded event: %+v", got[1])
	}
}

// The probe failing says nothing about the schema. Taking it for "no ERP" left
// the ERP off until the next restart, with /readyz green.
func TestAutoModeFailsWhenItCannotLookForTheERPSchema(t *testing.T) {
	defer erpcontract.SwapProviderForTest(func(context.Context, erpcontract.Options) (erpcontract.Runtime, error) {
		t.Error("the ERP was opened without knowing its schema is there")
		return nil, errors.New("unexpected")
	})()
	const dsn = "postgres://nobody@127.0.0.1:1/none?connect_timeout=1"
	pool, err := pgxpool.New(t.Context(), dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	h, _, err := openERPSubsystem(t.Context(), database.NewDB(pool),
		config.Config{ERPEnabledMode: "auto", DatabaseURL: dsn}, nil, nil, nil, nil)
	if err == nil || h != nil {
		t.Fatalf("got handler=%v err=%v, want an error", h, err)
	}
}

// An invoice's email leaves with its PDF, and names itself so that the mail
// service takes a repeated send for the same one.
func TestERPFileMailerSendsTheFilesAndTheKey(t *testing.T) {
	var key string
	var sent struct {
		To          any `json:"to"`
		Subject     string
		Attachments []struct{ Filename, Content string }
	}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		key = r.Header.Get("Idempotency-Key")
		if err := json.NewDecoder(r.Body).Decode(&sent); err != nil {
			t.Error(err)
		}
		_, _ = w.Write([]byte(`{"id":"sent-1"}`))
	}))
	defer srv.Close()

	svc := mail.NewService(mail.NewResendSender("re_test", "noreply@x.example").WithBaseURL(srv.URL+"/"), mail.Config{})
	err := erpFileMailer(svc)(context.Background(), erpcontract.MailWithFiles{
		To: "ada@example.com", Subject: "Noor: Invoice INV-2", HTML: "<p>Invoice</p>", IdempotencyKey: "invoice/t1/i2",
		Files: []erpcontract.MailFile{{Name: "INV-2.pdf", ContentType: "application/pdf", Content: []byte("%PDF-1.7")}},
	})
	if err != nil {
		t.Fatal(err)
	}
	if key != "invoice/t1/i2" || sent.Subject != "Noor: Invoice INV-2" {
		t.Fatalf("key %q, sent %+v", key, sent)
	}
	if len(sent.Attachments) != 1 || sent.Attachments[0].Filename != "INV-2.pdf" ||
		sent.Attachments[0].Content != base64.StdEncoding.EncodeToString([]byte("%PDF-1.7")) {
		t.Fatalf("attachments: %+v", sent.Attachments)
	}
}
