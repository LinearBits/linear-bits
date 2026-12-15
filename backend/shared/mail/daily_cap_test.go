package mail

import (
	"context"
	"errors"
	"testing"
	"time"
)

type countingDeliverer struct{ sent []string }

func (countingDeliverer) Available() bool { return true }
func (d *countingDeliverer) Send(_ context.Context, _, subject, _ string) error {
	d.sent = append(d.sent, subject)
	return nil
}

func TestDailySendCapRefusesBulkButNeverAuthMail(t *testing.T) {
	d := &countingDeliverer{}
	svc := NewService(d, Config{From: "noreply@example.test"})
	clock := time.Date(2026, 10, 15, 8, 0, 0, 0, time.UTC)
	svc.now = func() time.Time { return clock }
	svc.SetDailySendMax(2)
	ctx := context.Background()

	for i := 0; i < 2; i++ {
		if err := svc.SendNotification(ctx, "a@example.test", NotificationData{Title: "digest"}); err != nil {
			t.Fatalf("send %d: %v", i+1, err)
		}
	}
	if err := svc.SendNotification(ctx, "a@example.test", NotificationData{Title: "digest"}); !errors.Is(err, ErrDailySendCap) {
		t.Fatalf("third bulk send err=%v, want ErrDailySendCap", err)
	}
	if err := svc.SendPlain(ctx, "a@example.test", "plain", "body"); !errors.Is(err, ErrDailySendCap) {
		t.Fatalf("raw send past the cap err=%v", err)
	}
	if err := svc.SendPasswordReset(ctx, "a@example.test", PasswordResetData{ResetURL: "https://x"}); err != nil {
		t.Fatalf("password reset refused by the cap: %v", err)
	}
	if err := svc.SendAccountActivation(ctx, "a@example.test", AccountActivationData{ActivateURL: "https://x"}); err != nil {
		t.Fatalf("activation refused by the cap: %v", err)
	}
	if err := svc.SendVerificationCode(ctx, "a@example.test", VerificationCodeData{Code: "123456"}); err != nil {
		t.Fatalf("verification code refused by the cap: %v", err)
	}
	if len(d.sent) != 5 {
		t.Fatalf("delivered %d mails: %v", len(d.sent), d.sent)
	}
	// The next UTC day starts a fresh count.
	clock = clock.Add(24 * time.Hour)
	if err := svc.SendNotification(ctx, "a@example.test", NotificationData{Title: "digest"}); err != nil {
		t.Fatalf("new day refused: %v", err)
	}
}

func TestDailySendCapPrefersTheDurableLedgerAndFallsBackOnError(t *testing.T) {
	d := &countingDeliverer{}
	svc := NewService(d, Config{From: "noreply@example.test"})
	svc.SetDailySendMax(1)
	var ledgerCalls int
	svc.SetSendLedger(func(_ context.Context, _ time.Time) (int, error) {
		ledgerCalls++
		return 7, nil // another replica already sent seven today
	})
	if err := svc.SendNotification(context.Background(), "a@example.test", NotificationData{Title: "x"}); !errors.Is(err, ErrDailySendCap) {
		t.Fatalf("ledger count ignored: %v", err)
	}
	if ledgerCalls != 1 {
		t.Fatalf("ledger called %d times", ledgerCalls)
	}
	svc.SetSendLedger(func(context.Context, time.Time) (int, error) { return 0, errors.New("db down") })
	if err := svc.SendNotification(context.Background(), "a@example.test", NotificationData{Title: "x"}); err != nil {
		t.Fatalf("first in-process send after ledger failure refused: %v", err)
	}
	if err := svc.SendNotification(context.Background(), "a@example.test", NotificationData{Title: "x"}); !errors.Is(err, ErrDailySendCap) {
		t.Fatalf("in-process fallback did not cap: %v", err)
	}
}

func TestDailySendCapOffByDefaultAndFromEnv(t *testing.T) {
	d := &countingDeliverer{}
	svc := NewService(d, Config{})
	for i := 0; i < 50; i++ {
		if err := svc.SendNotification(context.Background(), "a@example.test", NotificationData{Title: "x"}); err != nil {
			t.Fatalf("uncapped send refused: %v", err)
		}
	}
	t.Setenv("MAIL_DAILY_SEND_MAX", "250")
	t.Setenv("RESEND_API_KEY", "")
	t.Setenv("SMTP_HOST", "")
	if got := NewFromEnv().DailySendMax(); got != 250 {
		t.Fatalf("DailySendMax from env = %d", got)
	}
}

type explicitCountingDeliverer struct {
	countingDeliverer
}

func (d *explicitCountingDeliverer) SendFrom(_ context.Context, _, _, subject, _, _, _, _, _ string, _ []Attachment) (string, error) {
	d.sent = append(d.sent, subject)
	return "id-" + subject, nil
}

func TestDailySendCapCoversSendFrom(t *testing.T) {
	d := &explicitCountingDeliverer{}
	svc := NewService(d, Config{From: "noreply@example.test"})
	svc.SetDailySendMax(1)
	ctx := context.Background()
	if _, err := svc.SendFrom(ctx, SendParams{To: "a@example.test", Subject: "digest", Text: "x"}); err != nil {
		t.Fatalf("first send: %v", err)
	}
	if _, err := svc.SendFrom(ctx, SendParams{To: "a@example.test", Subject: "digest", Text: "x"}); !errors.Is(err, ErrDailySendCap) {
		t.Fatalf("SendFrom past the cap err=%v, want ErrDailySendCap", err)
	}
	if len(d.sent) != 1 {
		t.Fatalf("delivered %d mails past a cap of 1: %v", len(d.sent), d.sent)
	}
	if _, err := svc.SendFrom(ctx, SendParams{To: "ops@example.test", Subject: "report", Text: "x", CapExempt: true}); err != nil {
		t.Fatalf("operator report past the cap: %v", err)
	}
}

// A line break in member or ingested text used to fail the send at the
// transports' CR/LF guard; the subject is folded onto one line instead.
func TestSubjectsAreFoldedOntoOneLine(t *testing.T) {
	d := &countingDeliverer{}
	svc := NewService(d, Config{From: "noreply@example.test"})
	ctx := context.Background()

	if err := svc.SendNotification(ctx, "a@example.test", NotificationData{Title: "New job match: Senior Engineer\r\n(Remote)\tEU", Message: "body"}); err != nil {
		t.Fatalf("template send: %v", err)
	}
	if _, err := svc.SendFrom(ctx, SendParams{To: "a@example.test", Subject: "  Re:\nyour\x00 ticket ", Text: "body"}); err != nil {
		t.Fatalf("SendFrom: %v", err)
	}
	if err := svc.SendPlain(ctx, "a@example.test", "Weekly\r\ndigest", "body"); err != nil {
		t.Fatalf("plain send: %v", err)
	}
	want := []string{"New job match: Senior Engineer (Remote) EU", "Re: your ticket", "Weekly digest"}
	if len(d.sent) != len(want) {
		t.Fatalf("sent %q, want %q", d.sent, want)
	}
	for i := range want {
		if d.sent[i] != want[i] {
			t.Fatalf("subject %d = %q, want %q", i, d.sent[i], want[i])
		}
	}
	if _, err := svc.SendFrom(ctx, SendParams{To: "a@example.test", Subject: "\r\n\t", Text: "body"}); err == nil {
		t.Fatal("a subject of only whitespace was sent")
	}
}
