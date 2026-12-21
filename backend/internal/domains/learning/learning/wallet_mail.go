package learning

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"log/slog"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/safe"
	"github.com/jackc/pgx/v5"
)

// The one wallet lifecycle email: "you are out of tokens for this month."
//
// Every other billing lifecycle mail (trial ending, payment failed,
// cancellation) already tells a learner about a state change in their
// account before it becomes a support ticket. Running out of the free
// allowance is the same shape of moment, so it follows the same pattern
// (internal/domains/commerce/billing/lifecycle_email.go): best-effort, a small interface so
// this package does not import shared/mail directly. Unlike billing mail it
// pitches Pro, so it takes the Learn lifecycle mail's gates (internal/domains/learning/learndrip):
// only a proved address, never after an unsubscribe, always with the link.
//
// Trigger: a spend that lands the balance on exactly zero. A SUCCESSFUL
// spend can never take the balance negative (an insufficient balance fails
// the spend instead), so "balance == 0 after a spend that was not a replay"
// is precisely the moment the wallet went from something to nothing — it
// cannot fire again until the next period's rollover grant puts the
// balance back above zero, which is the correct once-per-exhaustion rate.

// learnDripUnsubscribePath matches learndrip.UnsubscribePath.
const learnDripUnsubscribePath = "/api/learning-drip/unsubscribe"

// WalletMail mirrors mail.NotificationData. Redeclared here for the same
// reason billing.LifecycleMail is: the adapter in app wiring maps between
// them so this package stays free of a shared/mail dependency.
type WalletMail struct {
	Title      string
	Message    string
	ActionURL  string
	ActionText string
	// UnsubscribeURL is the Learn lifecycle opt-out (learndrip.UnsubscribePath).
	UnsubscribeURL string
}

// WalletMailer sends wallet lifecycle mail. Satisfied by *mail.Service via an
// adapter; nil disables it entirely (a rolling-deploy-safe default).
type WalletMailer interface {
	Available() bool
	SendNotification(ctx context.Context, to string, data WalletMail) error
}

// SetWalletMailer wires the wallet-empty notice. Called once during app
// wiring, alongside SetEntitlementEngine.
func (h *Handler) SetWalletMailer(m WalletMailer) { h.walletMailer = m }

// WaitNotifications blocks until every wallet mail and activity day started so
// far has been handed to the provider or written. Shutdown calls it under its drain budget.
func (h *Handler) WaitNotifications() {
	if h != nil {
		h.notifications.Wait()
	}
}

// notifyIfWalletJustEmptied sends the notice exactly once per exhaustion.
// Called from the two spend handlers (unlock and run-token) after a
// successful, non-replayed debit. Fire-and-forget on its own goroutine so a
// mail outage never adds latency to the spend the learner is waiting on;
// every failure is logged and swallowed, matching the billing lifecycle
// pattern this mirrors.
func (h *Handler) notifyIfWalletJustEmptied(
	ctx context.Context, p *identitykit.Profile, result entitlementkit.TokenSpendResult,
) {
	if h.walletMailer == nil || !h.walletMailer.Available() {
		return
	}
	if result.Unlimited || result.AlreadyUnlocked || result.Balance > 0 {
		return
	}
	if strings.TrimSpace(p.Email) == "" {
		return
	}
	pid, displayName := p.ID, p.DisplayName
	safe.GoWG(ctx, &h.notifications, "learning.wallet_mail.empty", func(ctx context.Context) {
		h.sendWalletMail(ctx, h.sendWalletEmptyMail, pid, displayName, result)
	})
}

func (h *Handler) notifyIfWalletLow(
	ctx context.Context, p *identitykit.Profile, result entitlementkit.TokenSpendResult,
) {
	if h.walletMailer == nil || !h.walletMailer.Available() {
		return
	}
	if result.Unlimited || result.AlreadyUnlocked || result.Balance <= 0 || result.Allowance <= 0 || result.Cost <= 0 {
		return
	}
	threshold := result.Allowance / 10
	if threshold < 1 {
		threshold = 1
	}
	if result.Balance > threshold {
		return
	}
	previous := result.Balance + result.Cost
	if previous <= threshold {
		return
	}
	if strings.TrimSpace(p.Email) == "" {
		return
	}
	pid, displayName := p.ID, p.DisplayName
	safe.GoWG(ctx, &h.notifications, "learning.wallet_mail.low", func(ctx context.Context) {
		h.sendWalletMail(ctx, h.sendWalletLowMail, pid, displayName, result)
	})
}

const walletMailTimeout = 30 * time.Second

type walletMailSend func(ctx context.Context, email, displayName, unsubscribeURL string, result entitlementkit.TokenSpendResult)

// sendWalletMail detaches from the request (the spend already succeeded) but
// bounds the send so a hung mail provider cannot pin the goroutine forever.
func (h *Handler) sendWalletMail(
	ctx context.Context,
	send walletMailSend,
	profileID, displayName string, result entitlementkit.TokenSpendResult,
) {
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), walletMailTimeout)
	defer cancel()
	email, unsubscribeURL, ok := h.walletMailRecipient(ctx, profileID)
	if !ok {
		return
	}
	send(ctx, email, displayName, unsubscribeURL, result)
}

// walletMailRecipientStore resolves where a wallet notice may go.
type walletMailRecipientStore interface {
	// WalletMailRecipient returns the profile's proved address and its Learn
	// lifecycle unsubscribe token, or ok=false when the address is unproved
	// or the learner has unsubscribed.
	WalletMailRecipient(ctx context.Context, profileID string) (email, unsubscribeToken string, ok bool, err error)
}

// walletMailRecipient applies the gates. Like the drip, nothing is sent
// without a working unsubscribe link, so a missing API origin (API_PUBLIC_URL)
// or store sends nothing.
func (h *Handler) walletMailRecipient(ctx context.Context, profileID string) (email, unsubscribeURL string, ok bool) {
	store, isStore := h.repo.(walletMailRecipientStore)
	base := strings.TrimRight(config.LoadOrigins().APIPublicURL, "/")
	if !isStore || base == "" {
		return "", "", false
	}
	email, token, ok, err := store.WalletMailRecipient(ctx, profileID)
	if err != nil {
		slog.WarnContext(ctx, "learning: wallet mail recipient lookup failed", "error", err)
		return "", "", false
	}
	if !ok || strings.TrimSpace(token) == "" {
		return "", "", false
	}
	return email, base + learnDripUnsubscribePath + "?token=" + url.QueryEscape(token), true
}

// WalletMailRecipient mirrors internal/learndrip's verifiedRecipientSQL and
// notOptedOutSQL, and creates the profile's unsubscribe token the first time
// exactly as the drip does, so one link stops both.
func (r *Repository) WalletMailRecipient(
	ctx context.Context, profileID string,
) (string, string, bool, error) {
	var raw [32]byte
	if _, err := rand.Read(raw[:]); err != nil {
		return "", "", false, err
	}
	var email, token string
	err := r.db.Pool().QueryRow(ctx, `
with recipient as (
  select p.id, btrim(p.email) as email
  from public.profiles p
  where p.id = $1::uuid
    and not p.is_anonymous
    and p.account_status = 'active'
    and nullif(btrim(p.email), '') is not null
    and (
      p.email_verified_at is not null
      or exists (
        select 1
        from public.auth_identities i
        where i.profile_id = p.id
          and i.email_verified
          and lower(btrim(i.email)) = lower(btrim(p.email))
      )
    )
    and not exists (
      select 1 from public.learning_drip_preferences dp
      where dp.profile_id = p.id and dp.opted_out_at is not null
    )
), token as (
  insert into public.learning_drip_preferences (profile_id, unsubscribe_token)
  select id, $2 from recipient
  on conflict (profile_id) do update set profile_id = excluded.profile_id
  returning unsubscribe_token
)
select r.email, t.unsubscribe_token from recipient r cross join token t`,
		profileID, hex.EncodeToString(raw[:]),
	).Scan(&email, &token)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", "", false, nil
	}
	if err != nil {
		return "", "", false, err
	}
	return email, token, true, nil
}

func (h *Handler) sendWalletLowMail(
	ctx context.Context, email, displayName, unsubscribeURL string, result entitlementkit.TokenSpendResult,
) {
	data := walletLowMail(displayName, result)
	data.UnsubscribeURL = unsubscribeURL
	if err := h.walletMailer.SendNotification(ctx, email, data); err != nil {
		slog.WarnContext(ctx, "learning: wallet-low mail failed", "error", err)
		return
	}
	slog.InfoContext(ctx, "learning: wallet-low mail sent")
}

func walletLowMail(displayName string, result entitlementkit.TokenSpendResult) WalletMail {
	name := strings.TrimSpace(displayName)
	greeting := "Hi,"
	if name != "" {
		greeting = "Hi " + name + ","
	}
	refill := "next month"
	if !result.PeriodEnd.IsZero() {
		refill = "on " + result.PeriodEnd.Format("January 2")
	}
	have := "You have " + formatTokenCount(result.Balance) + " left this month"
	switch {
	case result.Cost > 0 && result.Balance < result.Cost:
		have += ", which cannot cover another at that price"
	case result.Cost > 0 && result.Balance >= result.Cost:
		have += ". That still covers another at the price you just paid"
	}
	msg := greeting + "\n\n" +
		have + ". Pro removes the counter entirely so a long study block does not stop on the meter.\n\n" +
		"Unused tokens refill " + refill + "."
	return WalletMail{
		Title:   "Your learn token wallet is running low",
		Message: msg,
	}
}

func formatTokenCount(n int) string {
	if n == 1 {
		return "1 learn token"
	}
	return strconv.Itoa(n) + " learn tokens"
}

func (h *Handler) sendWalletEmptyMail(
	ctx context.Context, email, displayName, unsubscribeURL string, result entitlementkit.TokenSpendResult,
) {
	data := walletEmptyMail(displayName, result)
	data.UnsubscribeURL = unsubscribeURL
	if err := h.walletMailer.SendNotification(ctx, email, data); err != nil {
		slog.WarnContext(ctx, "learning: wallet-empty mail failed", "error", err)
		return
	}
	slog.InfoContext(ctx, "learning: wallet-empty mail sent")
}

// walletEmptyMail builds the notice. A pure function so the copy can be
// tested and rendered as a mail catalog sample without a live handler. The
// action link is left for the adapter to fill in (see learningMailAdapter in
// internal/app) — this package has no app-URL config of its own, matching how
// the auth package's welcome mail defers to mail.Service.AppBaseURL().
func walletEmptyMail(displayName string, result entitlementkit.TokenSpendResult) WalletMail {
	name := strings.TrimSpace(displayName)
	greeting := "Hi,"
	if name != "" {
		greeting = "Hi " + name + ","
	}
	refill := "next month"
	if !result.PeriodEnd.IsZero() {
		refill = "on " + result.PeriodEnd.Format("January 2")
	}
	msg := greeting + "\n\n" +
		"Your free monthly allowance of learn tokens is spent. Everything you have already opened — every problem, room and method — stays open; " +
		"opening something new or running code again picks back up when your tokens refill " + refill + ".\n\n" +
		"Pro removes the counter entirely: unlimited runs and debugging, with every problem, room and method already open."
	return WalletMail{
		Title:   "You are out of learn tokens for this month",
		Message: msg,
	}
}
