package llm

import "context"

// Usage is the provider's `usage` block for one call, as the meter sees it.
type Usage struct {
	Provider           string
	Model              string
	Kind               string // "chat" or "embedding"
	PromptTokens       int
	CompletionTokens   int
	CachedPromptTokens int
}

// UsageMeter receives every successful call's usage. aispend implements it
// through an adapter in app wiring; this package stays free of the ledger.
type UsageMeter interface {
	RecordUsage(ctx context.Context, u Usage)
}

// SpendGuard is consulted before every upstream call. A non-nil error aborts
// the call and is returned to the caller unchanged, so callers can match
// aispend.ErrSpendCeiling / ErrKillSwitch with errors.Is.
type SpendGuard interface {
	Allow(ctx context.Context) error
}

// SetMeter installs the usage meter. Nil removes it.
func (c *Client) SetMeter(m UsageMeter) *Client {
	if c != nil {
		c.meter = m
	}
	return c
}

// SetSpendGuard installs the ceiling guard. Nil removes it.
func (c *Client) SetSpendGuard(g SpendGuard) *Client {
	if c != nil {
		c.guard = g
	}
	return c
}

// usageBlock is the wire shape shared by chat and embedding responses.
type usageBlock struct {
	PromptTokens        int `json:"prompt_tokens"`
	CompletionTokens    int `json:"completion_tokens"`
	TotalTokens         int `json:"total_tokens"`
	CachedPromptTokens  int `json:"cached_prompt_tokens,omitempty"`
	PromptTokensDetails *struct {
		CachedTokens int `json:"cached_tokens"`
	} `json:"prompt_tokens_details,omitempty"`
}

func (u *usageBlock) cachedPromptTokens() int {
	if u == nil {
		return 0
	}
	if u.PromptTokensDetails != nil && u.PromptTokensDetails.CachedTokens > 0 {
		return u.PromptTokensDetails.CachedTokens
	}
	if u.CachedPromptTokens > 0 {
		return u.CachedPromptTokens
	}
	return 0
}

func (c *Client) allow(ctx context.Context) error {
	if c == nil || c.guard == nil {
		return nil
	}
	return c.guard.Allow(ctx)
}

func (c *Client) meterUsage(ctx context.Context, kind, model string, u *usageBlock) {
	if c == nil || c.meter == nil || u == nil {
		return
	}
	if _, reserved := c.guard.(ReservingSpendGuard); reserved {
		return
	}
	prompt, completion := u.PromptTokens, u.CompletionTokens
	if prompt == 0 && completion == 0 && u.TotalTokens > 0 {
		prompt = u.TotalTokens
	}
	if prompt == 0 && completion == 0 {
		return
	}
	c.meter.RecordUsage(ctx, Usage{
		Provider:           c.provider,
		Model:              model,
		Kind:               kind,
		PromptTokens:       prompt,
		CompletionTokens:   completion,
		CachedPromptTokens: u.cachedPromptTokens(),
	})
}
