package app

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/opsalert"
	"github.com/LinearBits/linear-bits/shared/aispend"
	resumeopenai "github.com/LinearBits/linear-bits/shared/llm"
	"github.com/LinearBits/linear-bits/shared/mail"
)

// opsAlertAdapter narrows the opsalert notifier to the one-method sinks the
// billing handler and the AI guard declare, so neither imports opsalert.
type opsAlertAdapter struct{ notifier *opsalert.Notifier }

func (a opsAlertAdapter) Alert(ctx context.Context, key, severity, title, message string) {
	if a.notifier == nil {
		return
	}
	sev := opsalert.SeverityWarning
	if severity == "critical" {
		sev = opsalert.SeverityCritical
	}
	a.notifier.NotifyAsync(ctx, opsalert.Event{Key: key, Severity: sev, Title: title, Message: message})
}

// aiMeterAdapter maps the OpenAI client's usage shape onto the ledger's.
type aiMeterAdapter struct {
	guard  *aispend.Guard
	source string
}

func (a aiMeterAdapter) RecordUsage(ctx context.Context, u resumeopenai.Usage) {
	a.guard.Record(ctx, aispend.Usage{
		Provider: u.Provider, Model: u.Model, Kind: u.Kind,
		PromptTokens: u.PromptTokens, CompletionTokens: u.CompletionTokens,
		Source: a.source,
	})
}

// meteredOpenAIClient is the server-keyed client with the meter and the
// ceiling attached. Every server-paid call goes through here; BYOK clients
// (the member's own key) are built elsewhere and deliberately unmetered.
func meteredOpenAIClient(guard *aispend.Guard, source string) *resumeopenai.Client {
	c := resumeopenai.NewClient()
	if guard != nil {
		c.SetMeter(aiMeterAdapter{guard: guard, source: source}).SetSpendGuard(guard).SetSpendSource(source)
	}
	return c
}

// termsRecorderAdapter drops the acceptance value for callers that only need
// the error (the checkout webhook).
type termsRecorderAdapter struct{ repo *profile.Repository }

func (a termsRecorderAdapter) RecordTermsAcceptance(ctx context.Context, profileID, surface string) error {
	_, err := a.repo.RecordTermsAcceptance(ctx, profileID, surface)
	return err
}

// mailSendLedger upserts public.mail_send_days and returns the day's count.
func mailSendLedger(db *database.DB) mail.SendLedger {
	return func(ctx context.Context, day time.Time) (int, error) {
		var count int
		err := db.Pool().QueryRow(ctx, `
insert into public.mail_send_days (day, count, updated_at) values ($1::date, 1, now())
on conflict (day) do update set count = public.mail_send_days.count + 1, updated_at = now()
returning count`, day.UTC().Format("2006-01-02")).Scan(&count)
		return count, err
	}
}
