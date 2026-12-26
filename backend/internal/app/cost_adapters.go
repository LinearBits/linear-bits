package app

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/opsalert"
	"github.com/LinearBits/linear-bits/shared/aispend"
	resumeopenai "github.com/LinearBits/linear-bits/shared/llm"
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

// meteredPlatformChatClients returns all configured server-keyed chat clients
// (OpenAI, Anthropic, Gemini) in fallback priority order with metering attached.
func meteredPlatformChatClients(guard *aispend.Guard, source string) []*resumeopenai.Client {
	clients := resumeopenai.NewPlatformChatClients()
	for _, c := range clients {
		if guard != nil {
			c.SetMeter(aiMeterAdapter{guard: guard, source: source}).SetSpendGuard(guard).SetSpendSource(source)
		}
	}
	return clients
}

// termsRecorderAdapter drops the acceptance value for callers that only need
// the error (the checkout webhook).
type termsRecorderAdapter struct{ repo *profile.Repository }

func (a termsRecorderAdapter) RecordTermsAcceptance(ctx context.Context, profileID, surface string) error {
	_, err := a.repo.RecordTermsAcceptance(ctx, profileID, surface)
	return err
}
