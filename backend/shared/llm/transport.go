package llm

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math/rand/v2"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/egress"
)

// maxUpstreamResponse bounds one provider response body.
const maxUpstreamResponse = 2 << 20

// ErrResponseTooLarge reports a provider response past maxUpstreamResponse
// (a large embedding batch, say) instead of letting the cut body fail as
// invalid JSON.
var ErrResponseTooLarge = errors.New("upstream response too large")

// ErrCreditExhausted reports that the provider account behind the key has no
// credit or quota left. It is not retryable.
var ErrCreditExhausted = errors.New("AI provider credit balance exhausted")

func (c *Client) doChat(ctx context.Context, body []byte) ([]byte, error) {
	if err := c.allow(ctx); err != nil {
		return nil, err
	}
	if c.provider == "anthropic" {
		return c.doAnthropicChat(ctx, body, "")
	}
	return c.doPost(ctx, c.chatURL(), body)
}

func (c *Client) doChatAnthropicCached(ctx context.Context, body []byte, cachedPrefix string) ([]byte, error) {
	if err := c.allow(ctx); err != nil {
		return nil, err
	}
	return c.doAnthropicChat(ctx, body, cachedPrefix)
}

type anthropicCacheControl struct {
	Type string `json:"type"`
}

type anthropicSystemBlock struct {
	Type         string                 `json:"type"`
	Text         string                 `json:"text"`
	CacheControl *anthropicCacheControl `json:"cache_control,omitempty"`
}

func (c *Client) doAnthropicChat(ctx context.Context, body []byte, cachedPrefix string) ([]byte, error) {
	var source chatRequest
	if err := json.Unmarshal(body, &source); err != nil {
		return nil, err
	}
	systemParts := make([]string, 0, 1)
	messages := make([]chatMessage, 0, len(source.Messages))
	for _, message := range source.Messages {
		if message.Role == "system" || message.Role == "developer" {
			systemParts = append(systemParts, message.Content)
			continue
		}
		messages = append(messages, message)
	}
	var systemField any
	joinedSystem := strings.Join(systemParts, "\n\n")
	if strings.TrimSpace(cachedPrefix) != "" {
		blocks := make([]anthropicSystemBlock, 0, 2)
		if joinedSystem != "" {
			blocks = append(blocks, anthropicSystemBlock{
				Type: "text",
				Text: joinedSystem,
			})
		}
		blocks = append(blocks, anthropicSystemBlock{
			Type:         "text",
			Text:         cachedPrefix,
			CacheControl: &anthropicCacheControl{Type: "ephemeral"},
		})
		systemField = blocks
	} else if joinedSystem != "" {
		systemField = joinedSystem
	}
	requestBody, err := json.Marshal(struct {
		Model       string        `json:"model"`
		System      any           `json:"system,omitempty"`
		Messages    []chatMessage `json:"messages"`
		Temperature *float64      `json:"temperature,omitempty"`
		MaxTokens   int           `json:"max_tokens"`
	}{
		Model:       source.Model,
		System:      systemField,
		Messages:    messages,
		Temperature: source.Temperature,
		MaxTokens:   max(1, source.MaxTokens),
	})
	if err != nil {
		return nil, err
	}
	raw, err := c.doPost(ctx, c.chatURL(), requestBody)
	if err != nil {
		return nil, err
	}
	var response struct {
		Content []struct {
			Type string `json:"type"`
			Text string `json:"text"`
		} `json:"content"`
		StopReason string `json:"stop_reason"`
		Usage      struct {
			InputTokens              int `json:"input_tokens"`
			OutputTokens             int `json:"output_tokens"`
			CacheReadInputTokens     int `json:"cache_read_input_tokens"`
			CacheCreationInputTokens int `json:"cache_creation_input_tokens"`
		} `json:"usage"`
	}
	if err := json.Unmarshal(raw, &response); err != nil {
		return nil, fmt.Errorf("anthropic returned an invalid response")
	}
	textParts := make([]string, 0, len(response.Content))
	for _, block := range response.Content {
		if block.Type == "text" && block.Text != "" {
			textParts = append(textParts, block.Text)
		}
	}
	totalInput := response.Usage.InputTokens + response.Usage.CacheReadInputTokens + response.Usage.CacheCreationInputTokens
	usageMap := map[string]any{
		"prompt_tokens":     totalInput,
		"completion_tokens": response.Usage.OutputTokens,
	}
	if response.Usage.CacheReadInputTokens > 0 {
		usageMap["cached_prompt_tokens"] = response.Usage.CacheReadInputTokens
		usageMap["prompt_tokens_details"] = map[string]int{
			"cached_tokens": response.Usage.CacheReadInputTokens,
		}
	}
	return json.Marshal(map[string]any{
		"choices": []map[string]any{{
			"message":       map[string]string{"content": strings.Join(textParts, "")},
			"finish_reason": response.StopReason,
		}},
		"usage": usageMap,
	})
}

func (c *Client) doPost(ctx context.Context, url string, body []byte) ([]byte, error) {
	embedding := c.embeddingPath != "" && url == c.baseURL+c.embeddingPath
	var lastErr error
	var retryAfter time.Duration
	for attempt := 0; attempt < maxChatAttempts; attempt++ {
		// Back off before every retry, bounded by the request deadline.
		if attempt > 0 {
			wait := retryDelay(attempt, retryAfter)
			if dl, ok := ctx.Deadline(); ok && time.Until(dl) <= wait {
				// No retry can start before the deadline: answer now with the
				// upstream's own failure, not a bare "deadline exceeded" later.
				return nil, lastErr
			}
			if err := backoffWait(ctx, wait); err != nil {
				return nil, err
			}
			retryAfter = 0
		}

		req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(body))
		if err != nil {
			return nil, err
		}
		req.Header.Set("Content-Type", "application/json")
		if c.provider == "anthropic" {
			req.Header.Set("x-api-key", c.apiKey)
			req.Header.Set("anthropic-version", "2023-06-01")
		} else if c.apiKey != "" {
			req.Header.Set("Authorization", "Bearer "+c.apiKey)
		}

		settle, err := c.reserveAttempt(ctx, body)
		if err != nil {
			return nil, err
		}
		res, err := c.http.Do(req)
		if err != nil {
			finishAttempt(ctx, settle, nil, 0, embedding)
			// Transient network/transport error — retry unless the context is done.
			lastErr = err
			if ctx.Err() != nil {
				return nil, err
			}
			continue
		}

		raw, readErr := io.ReadAll(io.LimitReader(res.Body, maxUpstreamResponse+1))
		res.Body.Close()
		if readErr == nil && len(raw) <= maxUpstreamResponse {
			finishAttempt(ctx, settle, raw, res.StatusCode, embedding)
		} else {
			finishAttempt(ctx, settle, nil, res.StatusCode, embedding)
		}
		if readErr == nil && len(raw) > maxUpstreamResponse {
			// Cut at the cap the body failed as invalid JSON, and a retry
			// would only fetch the same oversized answer.
			return nil, fmt.Errorf("%w: %s answered over %d bytes", ErrResponseTooLarge, c.provider, maxUpstreamResponse)
		}
		if readErr != nil && res.StatusCode < http.StatusBadRequest {
			lastErr = readErr
			if ctx.Err() != nil {
				return nil, readErr
			}
			continue
		}

		if res.StatusCode >= 200 && res.StatusCode < 300 {
			return raw, nil
		}

		if creditExhausted(res.StatusCode, raw) {
			return nil, fmt.Errorf("%w: %s upstream request failed with status %d", ErrCreditExhausted, c.provider, res.StatusCode)
		}
		lastErr = fmt.Errorf("%s upstream request failed with status %d", c.provider, res.StatusCode)
		// Non-retryable (4xx other than 429) fails fast.
		if !retryableStatus(res.StatusCode) {
			return nil, lastErr
		}
		retryAfter = parseRetryAfter(res.Header.Get("Retry-After"))
	}
	return nil, lastErr
}

// doStreamPost opens a streaming SSE chat request using ctx as its deadline,
// enforcing spend guards and settling usage through the returned finish callback.
// If the upstream replies with JSON instead of text/event-stream, the caller
// still receives the *http.Response and can fall back to JSON decoding.
func (c *Client) doStreamPost(ctx context.Context, url string, body []byte) (*http.Response, func(usageRaw []byte), error) {
	if err := c.allow(ctx); err != nil {
		return nil, nil, err
	}
	// Reuse the pooled streaming client (already wrapped with egress) when set;
	// fallback keeps test-constructed Clients working without double-wrapping.
	streamClient := c.streamHTTP
	if streamClient == nil {
		streamClient = egress.NewClient(egress.Options{
			Name:       "llm_stream",
			Timeout:    streamClientTimeout,
			NoRedirect: true,
			Transport:  c.http.Transport,
		})
	}
	// Retrying is safe here: no part of an answer has reached the caller yet.
	var lastErr error
	var retryAfter time.Duration
	for attempt := 0; attempt < maxChatAttempts; attempt++ {
		if attempt > 0 {
			wait := retryDelay(attempt, retryAfter)
			if dl, ok := ctx.Deadline(); ok && time.Until(dl) <= wait {
				return nil, nil, lastErr
			}
			if err := backoffWait(ctx, wait); err != nil {
				return nil, nil, err
			}
			retryAfter = 0
		}
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(body))
		if err != nil {
			return nil, nil, err
		}
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Accept", "text/event-stream, application/json")
		if c.provider == "anthropic" {
			req.Header.Set("x-api-key", c.apiKey)
			req.Header.Set("anthropic-version", "2023-06-01")
		} else if c.apiKey != "" {
			req.Header.Set("Authorization", "Bearer "+c.apiKey)
		}
		settle, err := c.reserveAttempt(ctx, body)
		if err != nil {
			return nil, nil, err
		}
		res, err := streamClient.Do(req)
		if err != nil {
			finishAttempt(ctx, settle, nil, 0, false)
			lastErr = err
			if ctx.Err() != nil {
				return nil, nil, err
			}
			continue
		}
		status := res.StatusCode
		if status >= 200 && status < 300 {
			done := false
			finish := func(usageRaw []byte) {
				if done {
					return
				}
				done = true
				finishAttempt(ctx, settle, usageRaw, status, false)
			}
			return res, finish, nil
		}
		raw, _ := io.ReadAll(io.LimitReader(res.Body, maxUpstreamResponse+1))
		res.Body.Close()
		if len(raw) <= maxUpstreamResponse {
			finishAttempt(ctx, settle, raw, status, false)
		} else {
			finishAttempt(ctx, settle, nil, status, false)
		}
		if creditExhausted(status, raw) {
			return nil, nil, fmt.Errorf("%w: %s upstream request failed with status %d", ErrCreditExhausted, c.provider, status)
		}
		lastErr = fmt.Errorf("%s upstream request failed with status %d", c.provider, status)
		if !retryableStatus(status) {
			return nil, nil, lastErr
		}
		retryAfter = parseRetryAfter(res.Header.Get("Retry-After"))
	}
	return nil, nil, lastErr
}

// creditExhausted recognizes an out-of-credit answer from any supported
// provider: 402 (OpenRouter and others), OpenAI's 429 insufficient_quota, and
// Anthropic's 400 "credit balance is too low".
func creditExhausted(status int, raw []byte) bool {
	switch status {
	case http.StatusPaymentRequired:
		return true
	case http.StatusTooManyRequests:
		return openAICreditExhausted(raw)
	case http.StatusBadRequest, http.StatusForbidden:
		var response struct {
			Error json.RawMessage `json:"error"`
		}
		if json.Unmarshal(raw, &response) != nil {
			return false
		}
		var message string
		if json.Unmarshal(response.Error, &message) != nil {
			var detail struct {
				Message string `json:"message"`
			}
			if json.Unmarshal(response.Error, &detail) != nil {
				return false
			}
			message = detail.Message
		}
		message = strings.ToLower(message)
		return strings.Contains(message, "credit balance is too low") ||
			strings.Contains(message, "doesn't have any credits or licenses yet")
	}
	return false
}

func openAICreditExhausted(raw []byte) bool {
	var response struct {
		Error struct {
			Type string `json:"type"`
			Code string `json:"code"`
		} `json:"error"`
	}
	if json.Unmarshal(raw, &response) != nil {
		return false
	}
	return response.Error.Type == "insufficient_quota" || response.Error.Code == "credit_balance_exhausted"
}

// retryableStatus reports whether an upstream HTTP status is worth retrying:
// rate limiting (429) or any server-side (5xx) error.
func retryableStatus(code int) bool {
	return code == http.StatusTooManyRequests || code >= 500
}

// backoffWait sleeps before a retry and returns early if the context is done.
func backoffWait(ctx context.Context, wait time.Duration) error {
	timer := time.NewTimer(wait)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-timer.C:
		return nil
	}
}

// maxRetryAfter caps an upstream Retry-After hint. Background callers (mail
// classification, embeddings) often run without a deadline, so an uncapped
// "Retry-After: 3600" would park the worker for an hour per attempt.
const maxRetryAfter = 20 * time.Second

// retryDelay is the wait before retry attempt (1-based): the Retry-After hint
// when present (capped at maxRetryAfter), otherwise exponential backoff with a
// deterministic per-attempt jitter.
func retryDelay(attempt int, retryAfter time.Duration) time.Duration {
	if retryAfter > 0 {
		return min(retryAfter, maxRetryAfter)
	}
	base := min(time.Duration(250*(1<<uint(attempt-1)))*time.Millisecond, 4*time.Second)
	// Equal jitter avoids synchronized retry waves across concurrent callers.
	jitter := time.Duration(rand.Int64N(int64(max(base/2, time.Millisecond)))) //nolint:gosec // non-crypto retry backoff jitter
	return base/2 + jitter
}

// parseRetryAfter interprets a Retry-After header, which is either a delay in
// seconds or an HTTP date. It returns 0 when absent or unparseable.
func parseRetryAfter(v string) time.Duration {
	v = strings.TrimSpace(v)
	if v == "" {
		return 0
	}
	if secs, err := strconv.Atoi(v); err == nil {
		if secs <= 0 {
			return 0
		}
		return time.Duration(secs) * time.Second
	}
	if t, err := http.ParseTime(v); err == nil {
		if d := time.Until(t); d > 0 {
			return d
		}
	}
	return 0
}
