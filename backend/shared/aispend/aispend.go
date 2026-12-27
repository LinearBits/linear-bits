// Package aispend meters what the platform pays its AI provider and refuses
// to spend past a monthly ceiling.
//
// Every OpenAI call returns a `usage` block; the client reports it here, the
// ledger prices it from a per-model table and appends a row (migration 286).
// Guard.Allow reads the month-to-date total before a call and answers
// ErrSpendCeiling once OPENAI_MONTHLY_CEILING_CENTS is reached, or
// ErrKillSwitch while OPENAI_KILL_SWITCH=true. Background callers treat the
// ceiling as "pass skipped"; request paths surface it as 503.
//
// Prices are cents per million tokens. They are a cost ESTIMATE for the
// margin view and the ceiling, not an invoice: the provider's bill is the
// truth, and the owner reconciles the table against it (AI_PRICE_OVERRIDES_JSON
// adjusts a model without a deploy).
package aispend

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"math"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/shared/config"
)

// Usage is one upstream call's token counts.
type Usage struct {
	Provider         string
	Model            string
	Kind             string // "chat" or "embedding"
	PromptTokens     int
	CompletionTokens int
	// Source names the caller (resume, embeddings, learning-ai) for the ledger.
	Source string
}

// ModelPrice is cents per million tokens, input and output.
type ModelPrice struct {
	InputCentsPerMillion  float64
	OutputCentsPerMillion float64
}

// Cost prices one usage in cents (fractional; the ledger keeps six decimals).
func (p ModelPrice) Cost(promptTokens, completionTokens int) float64 {
	promptTokens, completionTokens = max(promptTokens, 0), max(completionTokens, 0)
	cost := float64(promptTokens)/1e6*p.InputCentsPerMillion +
		float64(completionTokens)/1e6*p.OutputCentsPerMillion
	if cost < 0 || math.IsNaN(cost) || math.IsInf(cost, 0) {
		return 0
	}
	return cost
}

// DefaultPrices is the list-price table at the time of writing. Unknown
// models fall back to FallbackPrice, which is deliberately the most expensive
// row: an unpriced model must over-count, never under-count.
var DefaultPrices = map[string]ModelPrice{
	"gpt-4o":                 {InputCentsPerMillion: 250, OutputCentsPerMillion: 1000},
	"gpt-4o-mini":            {InputCentsPerMillion: 15, OutputCentsPerMillion: 60},
	"gpt-4.1":                {InputCentsPerMillion: 200, OutputCentsPerMillion: 800},
	"gpt-4.1-mini":           {InputCentsPerMillion: 40, OutputCentsPerMillion: 160},
	"gpt-4.5-preview":        {InputCentsPerMillion: 7500, OutputCentsPerMillion: 15000},
	"gpt-5":                  {InputCentsPerMillion: 125, OutputCentsPerMillion: 1000},
	"gpt-5-mini":             {InputCentsPerMillion: 25, OutputCentsPerMillion: 200},
	"gpt-5-nano":             {InputCentsPerMillion: 5, OutputCentsPerMillion: 40},
	"gpt-5-pro":              {InputCentsPerMillion: 1500, OutputCentsPerMillion: 12000},
	"o1":                     {InputCentsPerMillion: 1500, OutputCentsPerMillion: 6000},
	"o1-pro":                 {InputCentsPerMillion: 15000, OutputCentsPerMillion: 60000},
	"o3":                     {InputCentsPerMillion: 200, OutputCentsPerMillion: 800},
	"o3-mini":                {InputCentsPerMillion: 110, OutputCentsPerMillion: 440},
	"o3-pro":                 {InputCentsPerMillion: 2000, OutputCentsPerMillion: 8000},
	"o4-mini":                {InputCentsPerMillion: 110, OutputCentsPerMillion: 440},
	"text-embedding-3-small": {InputCentsPerMillion: 2, OutputCentsPerMillion: 0},
	"text-embedding-3-large": {InputCentsPerMillion: 13, OutputCentsPerMillion: 0},
}

// FallbackPrice prices a model the table does not know: the dearest input and
// output rates above (o1-pro).
var FallbackPrice = ModelPrice{InputCentsPerMillion: 15000, OutputCentsPerMillion: 60000}

// PriceTable resolves a model to its price, with env overrides layered on.
type PriceTable struct {
	prices map[string]ModelPrice
	warned sync.Map
}

// NewPriceTable copies the defaults and applies AI_PRICE_OVERRIDES_JSON, a
// JSON object {"model": {"input": cents, "output": cents}}.
func NewPriceTable() *PriceTable {
	t := &PriceTable{prices: make(map[string]ModelPrice, len(DefaultPrices))}
	for k, v := range DefaultPrices {
		t.prices[k] = v
	}
	if raw := config.LoadAISpend().PriceOverridesJSON; raw != "" {
		if err := t.ApplyOverrides(raw); err != nil {
			slog.Warn("aispend: ignoring malformed AI_PRICE_OVERRIDES_JSON", "error", err)
		}
	}
	return t
}

// ApplyOverrides merges a JSON price map into the table.
func (t *PriceTable) ApplyOverrides(raw string) error {
	var overrides map[string]struct {
		Input  *float64 `json:"input"`
		Output *float64 `json:"output"`
	}
	if err := json.Unmarshal([]byte(raw), &overrides); err != nil {
		return err
	}
	for model, p := range overrides {
		if p.Input == nil || p.Output == nil || *p.Input < 0 || *p.Output < 0 {
			continue
		}
		// Price lowercases the lookup, so a mixed-case override key would never match.
		t.prices[strings.ToLower(strings.TrimSpace(model))] = ModelPrice{InputCentsPerMillion: *p.Input, OutputCentsPerMillion: *p.Output}
	}
	return nil
}

// Price resolves a model, matching a dated variant ("gpt-4o-2024-08-06") to
// its base row, and falls back loudly once per unknown model. Only a dated or
// numbered suffix matches a base row: "gpt-5-pro" is a different, far dearer
// model than "gpt-5", and pricing it as the base under-counted the ceiling.
func (t *PriceTable) Price(model string) ModelPrice {
	model = strings.ToLower(strings.TrimSpace(model))
	if p, ok := t.prices[model]; ok {
		return p
	}
	best, bestLen := ModelPrice{}, 0
	for name, p := range t.prices {
		suffix, ok := strings.CutPrefix(model, name+"-")
		if ok && suffix != "" && suffix[0] >= '0' && suffix[0] <= '9' && len(name) > bestLen {
			best, bestLen = p, len(name)
		}
	}
	if bestLen > 0 {
		return best
	}
	if _, seen := t.warned.LoadOrStore(model, true); !seen {
		slog.Warn("aispend: no price for model; using the fallback rate", "model", model)
	}
	return FallbackPrice
}

// Ledger persists priced usage and answers month-to-date totals.
type Ledger interface {
	Append(ctx context.Context, u Usage, costCents float64, at time.Time) error
	MonthToDateCents(ctx context.Context, monthStart time.Time) (float64, error)
}

// Alerter is the slice of opsalert the guard pages through.
type Alerter interface {
	Alert(ctx context.Context, key, severity, title, message string)
}

// Errors the guard answers with. Callers compare with errors.Is.
var (
	ErrSpendCeiling     = errors.New("aispend: monthly AI spend ceiling reached")
	ErrKillSwitch       = errors.New("aispend: AI calls disabled by OPENAI_KILL_SWITCH")
	ErrSpendUnavailable = errors.New("aispend: AI spend accounting temporarily unavailable")
)

// Guard meters usage and gates calls.
type Guard struct {
	ledger  Ledger
	prices  *PriceTable
	alerts  Alerter
	now     func() time.Time
	ceiling int64
	killed  func() bool

	mu          sync.Mutex
	refreshSlot chan struct{}
	cachedAt    time.Time
	cached      float64
	cacheTTL    time.Duration
	recordSeq   uint64
	warnedMonth time.Time
	warned      map[string]bool
}

// GuardOptions configures a Guard. CeilingCents <= 0 means no ceiling.
type GuardOptions struct {
	Ledger       Ledger
	Prices       *PriceTable
	Alerts       Alerter
	CeilingCents int64
	KillSwitch   func() bool
	Now          func() time.Time
	CacheTTL     time.Duration
}

// NewGuard builds a guard. A capped guard requires a readable ledger.
func NewGuard(opts GuardOptions) *Guard {
	g := &Guard{
		ledger:      opts.Ledger,
		refreshSlot: make(chan struct{}, 1),
		prices:      opts.Prices,
		alerts:      opts.Alerts,
		now:         opts.Now,
		ceiling:     opts.CeilingCents,
		killed:      opts.KillSwitch,
		cacheTTL:    opts.CacheTTL,
		warned:      map[string]bool{},
	}
	if g.prices == nil {
		g.prices = NewPriceTable()
	}
	if g.now == nil {
		g.now = time.Now
	}
	if g.killed == nil {
		g.killed = func() bool { return false }
	}
	if g.cacheTTL <= 0 {
		g.cacheTTL = time.Minute
	}
	return g
}

// NewGuardFromEnv reads OPENAI_MONTHLY_CEILING_CENTS and OPENAI_KILL_SWITCH.
func NewGuardFromEnv(ledger Ledger, alerts Alerter) *Guard {
	var ceiling int64
	if raw := config.LoadAISpend().MonthlyCeilingRaw; raw != "" {
		if n, err := strconv.ParseInt(raw, 10, 64); err == nil && n > 0 {
			ceiling = n
		} else {
			slog.Warn("aispend: ignoring invalid OPENAI_MONTHLY_CEILING_CENTS")
		}
	}
	if ceiling == 0 {
		slog.Warn("aispend: OPENAI_MONTHLY_CEILING_CENTS unset; AI spend is metered but uncapped")
	}
	return NewGuard(GuardOptions{
		Ledger:       ledger,
		Alerts:       alerts,
		CeilingCents: ceiling,
		KillSwitch: func() bool {
			return config.LoadAISpend().KillSwitch
		},
	})
}

// ledgerWriteTimeout bounds a spend write that no longer has the caller's
// deadline: a stalled ledger must not hold request goroutines indefinitely.
const ledgerWriteTimeout = 5 * time.Second

// Record prices one usage and appends it to the ledger. It never fails the
// caller: a ledger write error is logged, because the AI answer already
// exists and the money is already spent.
func (g *Guard) Record(ctx context.Context, u Usage) {
	if g == nil || g.ledger == nil {
		return
	}
	cost := g.prices.Price(u.Model).Cost(u.PromptTokens, u.CompletionTokens)
	now := g.now().UTC()
	// The money is spent whether or not the caller is still waiting, so neither
	// the ledger write nor the threshold page may be dropped on cancellation.
	ctx = context.WithoutCancel(ctx)
	writeCtx, cancel := context.WithTimeout(ctx, ledgerWriteTimeout)
	err := g.ledger.Append(writeCtx, u, cost, now)
	cancel()
	if err != nil {
		slog.Warn("aispend: ledger append failed", "model", u.Model, "error", err)
		return
	}
	g.mu.Lock()
	g.recordSeq++
	if !g.cachedAt.IsZero() && monthStart(g.cachedAt).Equal(monthStart(now)) {
		g.cached += cost
	}
	g.mu.Unlock()
	levelsCtx, cancelLevels := context.WithTimeout(ctx, ledgerWriteTimeout)
	defer cancelLevels()
	g.checkLevels(levelsCtx, now)
}

// Allow reports whether a call may be made now.
func (g *Guard) Allow(ctx context.Context) error {
	if g == nil {
		return nil
	}
	if g.killed() {
		return ErrKillSwitch
	}
	if g.ceiling <= 0 {
		return nil
	}
	if g.ledger == nil {
		return ErrSpendUnavailable
	}
	mtd, err := g.monthToDate(ctx, g.now().UTC())
	if err != nil {
		slog.Warn("aispend: month-to-date read failed; refusing paid AI call", "error", err)
		return ErrSpendUnavailable
	}
	if mtd >= float64(g.ceiling) {
		return ErrSpendCeiling
	}
	return nil
}

// MonthToDateCents is the current month's priced spend, cached briefly.
func (g *Guard) MonthToDateCents(ctx context.Context) (float64, error) {
	if g == nil || g.ledger == nil {
		return 0, nil
	}
	return g.monthToDate(ctx, g.now().UTC())
}

// CeilingCents is the configured ceiling, 0 when uncapped.
func (g *Guard) CeilingCents() int64 {
	if g == nil {
		return 0
	}
	return g.ceiling
}

func monthStart(t time.Time) time.Time {
	return time.Date(t.Year(), t.Month(), 1, 0, 0, 0, 0, time.UTC)
}

func (g *Guard) monthToDate(ctx context.Context, now time.Time) (float64, error) {
	targetMonth := monthStart(now)
	g.mu.Lock()
	if !g.cachedAt.IsZero() && monthStart(g.cachedAt).Equal(targetMonth) && now.Sub(g.cachedAt) < g.cacheTTL {
		v := g.cached
		g.mu.Unlock()
		return v, nil
	}
	g.mu.Unlock()

	select {
	case g.refreshSlot <- struct{}{}:
		defer func() { <-g.refreshSlot }()
	case <-ctx.Done():
		return 0, ctx.Err()
	}

	for attempt := 0; attempt < 2; attempt++ {
		g.mu.Lock()
		if !g.cachedAt.IsZero() && monthStart(g.cachedAt).Equal(targetMonth) && now.Sub(g.cachedAt) < g.cacheTTL {
			v := g.cached
			g.mu.Unlock()
			return v, nil
		}
		seqBefore := g.recordSeq
		g.mu.Unlock()

		v, err := g.ledger.MonthToDateCents(ctx, targetMonth)
		if err != nil {
			return 0, err
		}

		g.mu.Lock()
		if !g.warnedMonth.Equal(targetMonth) {
			g.warnedMonth = targetMonth
			g.warned = map[string]bool{}
		}
		if g.recordSeq == seqBefore {
			g.cached, g.cachedAt = v, now
			g.mu.Unlock()
			return v, nil
		}
		if attempt == 1 {
			if !g.cachedAt.IsZero() && monthStart(g.cachedAt).Equal(targetMonth) && g.cached > v {
				v = g.cached
			}
			g.cachedAt = time.Time{}
			g.mu.Unlock()
			return v, nil
		}
		g.mu.Unlock()
	}
	return 0, nil
}

// checkLevels pages at 80% and 100% of the ceiling, once per month per level.
func (g *Guard) checkLevels(ctx context.Context, now time.Time) {
	if g.ceiling <= 0 || g.alerts == nil {
		return
	}
	mtd, err := g.monthToDate(ctx, now)
	if err != nil {
		slog.Warn("aispend: ceiling alert check skipped; month-to-date spend unreadable", "error", err)
		return
	}
	ratio := mtd / float64(g.ceiling)
	month := monthStart(now).Format("2006-01")
	for _, level := range []struct {
		at       float64
		key      string
		severity string
	}{{1.0, "100", "critical"}, {0.8, "80", "warning"}} {
		if ratio < level.at {
			continue
		}
		g.mu.Lock()
		already := g.warned[level.key]
		g.warned[level.key] = true
		g.mu.Unlock()
		if already {
			break
		}
		g.alerts.Alert(ctx, "aispend.ceiling."+level.key+"."+month, level.severity,
			"AI spend at "+level.key+"% of the monthly ceiling",
			"Month-to-date "+formatCents(mtd)+" of a "+formatCents(float64(g.ceiling))+" ceiling. "+
				"At 100% every AI call is refused until the month rolls over or OPENAI_MONTHLY_CEILING_CENTS is raised.")
		break
	}
}

func formatCents(cents float64) string {
	return "$" + strconv.FormatFloat(cents/100, 'f', 2, 64)
}
