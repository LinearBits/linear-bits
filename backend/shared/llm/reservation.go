package llm

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
)

// ReservingSpendGuard reserves and settles each HTTP attempt, including retries.
type ReservingSpendGuard interface {
	ReserveSpend(context.Context, string, string, string, int, int) (func(context.Context, int, int, bool) error, error)
}

type AccountSpendReservation func(context.Context, string, int, int) (func(context.Context, int, int, bool) error, error)

// WithAccountSpendReservation keeps the platform guard and adds a per-account
// reservation to the request's private copy of a server-paid client.
func (c *Client) WithAccountSpendReservation(reserve AccountSpendReservation) *Client {
	if c == nil || c.IsPersonal() || reserve == nil {
		return nil
	}
	if _, ok := c.guard.(ReservingSpendGuard); !ok {
		return nil
	}
	clone := *c
	clone.accountReserve = reserve
	return &clone
}

func (c *Client) SetSpendSource(source string) *Client {
	if c != nil {
		c.spendSource = source
	}
	return c
}

func (c *Client) reserveAttempt(ctx context.Context, body []byte) (func(context.Context, int, int, bool) error, error) {
	guard, ok := c.guard.(ReservingSpendGuard)
	if !ok {
		return nil, nil
	}
	var request struct {
		Model               string          `json:"model"`
		MaxTokens           int             `json:"max_tokens"`
		MaxCompletionTokens int             `json:"max_completion_tokens"`
		Input               json.RawMessage `json:"input"`
	}
	if err := json.Unmarshal(body, &request); err != nil {
		return nil, err
	}
	kind := "chat"
	output := max(request.MaxTokens, request.MaxCompletionTokens)
	if len(request.Input) > 0 {
		kind, output = "embedding", 0
	}
	if request.Model == "" || (kind == "chat" && output <= 0) {
		return nil, fmt.Errorf("AI request has no bounded token budget")
	}
	// UTF-8 JSON bytes overestimate byte-pair input tokens; the additional
	// allowance covers provider framing not present in the serialized request.
	input := len(body) + 1024
	if c.accountReserve == nil {
		return guard.ReserveSpend(ctx, request.Model, kind, c.spendSource, input, output)
	}
	account, err := c.accountReserve(ctx, request.Model, input, output)
	if err != nil {
		return nil, err
	}
	platform, err := guard.ReserveSpend(ctx, request.Model, kind, c.spendSource, input, output)
	if err != nil {
		return nil, errors.Join(err, account(ctx, 0, 0, true))
	}
	return func(ctx context.Context, input, output int, known bool) error {
		return errors.Join(platform(ctx, input, output, known), account(ctx, input, output, known))
	}, nil
}

type billedTokenCounts struct {
	Prompt             *int `json:"prompt_tokens"`
	Completion         *int `json:"completion_tokens"`
	Input              *int `json:"input_tokens"`
	Output             *int `json:"output_tokens"`
	CacheReadInput     *int `json:"cache_read_input_tokens"`
	CacheCreationInput *int `json:"cache_creation_input_tokens"`
	Total              *int `json:"total_tokens"`
}

func (u *billedTokenCounts) split(embedding bool) (int, int, bool) {
	if u == nil {
		return 0, 0, false
	}
	input, output := u.Prompt, u.Completion
	if input == nil {
		input = u.Input
	}
	if output == nil {
		output = u.Output
	}
	if (input != nil && *input < 0) ||
		(output != nil && *output < 0) ||
		(u.CacheReadInput != nil && *u.CacheReadInput < 0) ||
		(u.CacheCreationInput != nil && *u.CacheCreationInput < 0) ||
		(u.Total != nil && *u.Total < 0) {
		return 0, 0, false
	}
	if !embedding && (u.CacheReadInput != nil || u.CacheCreationInput != nil) {
		// Include Anthropic prompt-cache tokens in billed input so reservations
		// never under-count cache writes (1.25x input rate, rounded up) or reads.
		base := 0
		if input != nil {
			base = *input
		}
		if u.CacheReadInput != nil {
			base += *u.CacheReadInput
		}
		if u.CacheCreationInput != nil {
			base += (*u.CacheCreationInput*5 + 3) / 4
		}
		input = &base
	}
	if embedding {
		if input == nil {
			input = u.Total
		}
		if input != nil && *input > 0 {
			return *input, 0, true
		}
		return 0, 0, false
	}
	if input != nil && output != nil {
		return *input, *output, *input > 0 || *output > 0
	}
	if u.Total != nil && *u.Total > 0 {
		if input != nil && *input <= *u.Total {
			return *input, *u.Total - *input, true
		}
		if output != nil && *output <= *u.Total {
			return *u.Total - *output, *output, true
		}
	}
	return 0, 0, false
}

func finishAttempt(ctx context.Context, settle func(context.Context, int, int, bool) error, raw []byte, status int, embedding bool) {
	if settle == nil {
		return
	}
	var response struct {
		Usage *billedTokenCounts `json:"usage"`
	}
	input, output, known := 0, 0, false
	if json.Unmarshal(raw, &response) == nil {
		input, output, known = response.Usage.split(embedding)
	}
	// These responses reject the request before generation. Timeouts, 5xx,
	// disconnects, malformed successes and missing usage keep their full hold.
	if !known && (status == 400 || status == 401 || status == 402 || status == 403 || status == 404 || status == 422 || status == 429) {
		known = true
	}
	if err := settle(ctx, input, output, known); err != nil {
		slog.Warn("AI spend settlement failed; reservation retained", "error", err)
	}
}
