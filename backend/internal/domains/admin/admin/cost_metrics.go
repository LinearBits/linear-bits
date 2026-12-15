package admin

import (
	"context"
	"log/slog"
	"os"
	"strconv"
	"strings"
)

// The cost side of the dashboard.
//
// MRR without costs is a vanity number: the owner could see revenue and never
// a margin. Fixed costs are what the platform pays whether anyone signs up
// (hosting, the runner VPS, domains); they are declared in env because the
// providers do not expose a bill through an API worth depending on. Variable
// costs are metered: AI tokens from the ledger (migration 286), mail sends
// from mail_send_days, and Stripe fees derived from the live MRR.
//
// `available` is false until the fixed-cost env is set; the card then says
// so instead of rendering a flattering "$0 costs".
const (
	envRailwayMonthlyCents = "RAILWAY_MONTHLY_CENTS"
	envLinodeMonthlyCents  = "LINODE_MONTHLY_CENTS"
	envDomainsMonthlyCents = "DOMAINS_MONTHLY_CENTS"
	envOtherFixedCents     = "OTHER_FIXED_MONTHLY_CENTS"
	envResendCentsPerK     = "RESEND_CENTS_PER_THOUSAND"
	envStripeFeeBps        = "STRIPE_FEE_BPS"
	envStripeFeeFixedCents = "STRIPE_FEE_FIXED_CENTS"
	defaultStripeFeeBps    = 290
	defaultStripeFeeFixed  = 30
	defaultResendCentsPerK = 0
	costUsageQuery         = `select
  coalesce((select sum(cost_cents) from public.ai_usage_ledger
             where occurred_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc'), 0)::float8 as openai_mtd_cents,
  coalesce((select sum(count) from public.mail_send_days
             where day >= date_trunc('month', now() at time zone 'utc')::date), 0)::int as sends_mtd`
)

type costFixed struct {
	RailwayCents int64 `json:"railwayCents"`
	LinodeCents  int64 `json:"linodeCents"`
	DomainsCents int64 `json:"domainsCents"`
	OtherCents   int64 `json:"otherCents"`
}

type costVariable struct {
	OpenAICents    int64 `json:"openaiCents"`
	MailCents      int64 `json:"mailCents"`
	StripeFeeCents int64 `json:"stripeFeeCents"`
}

type costInputs struct {
	SendsMTD               int   `json:"sendsMtd"`
	ResendCentsPerThousand int64 `json:"resendCentsPerThousand"`
	StripeFeeBps           int64 `json:"stripeFeeBps"`
	StripeFeeFixedCents    int64 `json:"stripeFeeFixedCents"`
	PayingActive           int   `json:"payingActive"`
}

// costMetrics is the `costs` block of /api/admin/metrics.
type costMetrics struct {
	// Available is false until the fixed costs are declared in env; the
	// variable side is still reported so the AI meter is visible either way.
	Available     bool         `json:"available"`
	Missing       []string     `json:"missing,omitempty"`
	MRRCents      int64        `json:"mrrCents"`
	FixedCents    int64        `json:"fixedCents"`
	Fixed         costFixed    `json:"fixed"`
	VariableCents int64        `json:"variableCents"`
	Variable      costVariable `json:"variable"`
	MarginCents   int64        `json:"marginCents"`
	Inputs        costInputs   `json:"inputs"`
	// UsageAvailable is false when the ledgers could not be read; the
	// variable figures are then zeros that must not be trusted.
	UsageAvailable bool `json:"usageAvailable"`
}

// costEnv is the parsed env, separated from the computation so the arithmetic
// is testable without touching the process environment.
type costEnv struct {
	fixed   costFixed
	missing []string
	resendK int64
	feeBps  int64
	feeFix  int64
}

func envCents(name string) (int64, bool) {
	raw := strings.TrimSpace(os.Getenv(name))
	if raw == "" {
		return 0, false
	}
	n, err := strconv.ParseInt(raw, 10, 64)
	if err != nil || n < 0 {
		slog.Warn("admin: ignoring invalid cost env", "name", name)
		return 0, false
	}
	return n, true
}

func readCostEnv() costEnv {
	var e costEnv
	read := func(name string, into *int64) {
		v, ok := envCents(name)
		if !ok {
			e.missing = append(e.missing, name)
			return
		}
		*into = v
	}
	read(envRailwayMonthlyCents, &e.fixed.RailwayCents)
	read(envLinodeMonthlyCents, &e.fixed.LinodeCents)
	read(envDomainsMonthlyCents, &e.fixed.DomainsCents)
	read(envOtherFixedCents, &e.fixed.OtherCents)
	e.resendK = defaultResendCentsPerK
	if v, ok := envCents(envResendCentsPerK); ok {
		e.resendK = v
	}
	e.feeBps = defaultStripeFeeBps
	if v, ok := envCents(envStripeFeeBps); ok {
		e.feeBps = v
	}
	e.feeFix = defaultStripeFeeFixed
	if v, ok := envCents(envStripeFeeFixedCents); ok {
		e.feeFix = v
	}
	return e
}

// computeCosts is the arithmetic. mrrCents and payingActive come from the ops
// block; openAICents and sendsMTD from the ledgers.
func computeCosts(env costEnv, mrrCents int64, payingActive int, openAICents float64, sendsMTD int, usageAvailable bool) costMetrics {
	out := costMetrics{
		// All four fixed lines must be declared: a half-filled cost base
		// produces a margin that is wrong in the flattering direction.
		Available:      len(env.missing) == 0,
		Missing:        env.missing,
		MRRCents:       mrrCents,
		Fixed:          env.fixed,
		UsageAvailable: usageAvailable,
		Inputs: costInputs{
			SendsMTD:               sendsMTD,
			ResendCentsPerThousand: env.resendK,
			StripeFeeBps:           env.feeBps,
			StripeFeeFixedCents:    env.feeFix,
			PayingActive:           payingActive,
		},
	}
	out.FixedCents = env.fixed.RailwayCents + env.fixed.LinodeCents + env.fixed.DomainsCents + env.fixed.OtherCents
	out.Variable = costVariable{
		OpenAICents:    int64(openAICents + 0.5),
		MailCents:      (int64(sendsMTD)*env.resendK + 999) / 1000,
		StripeFeeCents: mrrCents*env.feeBps/10000 + int64(payingActive)*env.feeFix,
	}
	if openAICents <= 0 {
		out.Variable.OpenAICents = 0
	}
	out.VariableCents = out.Variable.OpenAICents + out.Variable.MailCents + out.Variable.StripeFeeCents
	if out.Available {
		out.MarginCents = mrrCents - out.FixedCents - out.VariableCents
	}
	return out
}

// costMetrics reads the ledgers (one statement, outside metrics.go so the
// per-metric-query guard stays honest) and folds in the ops revenue figures.
func (h *Handler) costMetrics(ctx context.Context, ops *opsSnapshot) costMetrics {
	env := readCostEnv()
	var mrr int64
	var paying int
	if ops != nil {
		mrr, paying = ops.Revenue.MRRCents, ops.Revenue.PayingActive
	} else {
		env.missing = append(env.missing, "ops")
	}
	var openAI float64
	var sends int
	usageAvailable := false
	if h != nil && h.db != nil && h.db.Pool() != nil {
		if err := h.db.Pool().QueryRow(ctx, costUsageQuery).Scan(&openAI, &sends); err != nil {
			slog.Warn("admin: cost usage query failed", "error", err)
		} else {
			usageAvailable = true
		}
	}
	return computeCosts(env, mrr, paying, openAI, sends, usageAvailable)
}
