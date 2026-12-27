// Package padml is an HTTP client for the deterministic Pad Python utilities.
package padml

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/config"
	"github.com/LinearBits/linear-bits/shared/mlgateway"
	"github.com/LinearBits/linear-bits/shared/textutil"
)

// serverPredictBudget mirrors linearml_core.serving.DEFAULT_PREDICT_TIMEOUT_S:
// the wall-clock budget the Python side gives one /predict call, covering both
// the wait for a pool slot and the work itself.
const serverPredictBudget = 60 * time.Second

// defaultTimeout must outlive serverPredictBudget for normal calls. Optional
// short-budget calls account for abandoned server work with the quarantined
// slot lease below.
const defaultTimeout = serverPredictBudget + 15*time.Second

const serverPredictConcurrency = 8

// loadShedSlotHold is the remaining budget of a 2s optional Learn call. Quarantining
// for the full serverPredictBudget (60s) after a soft cancel would let six
// deadline races stall echoes/mastery/recs for a minute.
const loadShedSlotHold = 2 * time.Second

// Limit this process to six of the server's eight Python predict slots, leaving
// local headroom when it is the only caller. This cannot reserve capacity
// across replicas or other services; global admission still belongs server-side.
const defaultPredictConcurrency = serverPredictConcurrency - 2

// ErrNotConfigured is returned when no pad ML base URL is set.
var ErrNotConfigured = errors.New("padml: LINEAR_ML_PAD_BASE_URL not configured")

// ErrOverloaded tells optional callers to use their deterministic fallback
// without adding another request to an already-full predict pool.
var ErrOverloaded = errors.New("padml: predict capacity unavailable")

// ErrResponseTooLarge reports a predict response past maxPredictResponse. Cut
// at the cap it failed as "unexpected end of JSON input", which named nothing.
var ErrResponseTooLarge = errors.New("padml: predict response too large")

// maxPredictResponse bounds one predict response body.
const maxPredictResponse = 1 << 20

type loadSheddingContextKey struct{}

// WithLoadShedding marks optional model work that should fail fast instead of
// queueing when this client's local share of the predict pool is full.
func WithLoadShedding(ctx context.Context) context.Context {
	if ctx == nil {
		ctx = context.Background()
	}
	return context.WithValue(ctx, loadSheddingContextKey{}, true)
}

func loadSheddingEnabled(ctx context.Context) bool {
	enabled, _ := ctx.Value(loadSheddingContextKey{}).(bool)
	return enabled
}

// Config configures the pad ML client.
type Config struct {
	BaseURL            string
	APIKey             string
	Timeout            time.Duration
	PredictConcurrency int
}

// ConfigFromEnv reads LINEAR_ML_PAD_* environment variables.
func ConfigFromEnv() Config {
	env := config.LoadPadML()
	timeout := defaultTimeout
	if raw := env.TimeoutSecondsRaw; raw != "" {
		if secs, err := strconv.Atoi(raw); err == nil && secs > 0 {
			timeout = time.Duration(secs) * time.Second
		} else {
			slog.Warn("padml: LINEAR_ML_PAD_TIMEOUT_SECONDS is not a positive whole number; using the default", "default", defaultTimeout)
		}
	}
	predictConcurrency := defaultPredictConcurrency
	if raw := env.MaxConcurrentRaw; raw != "" {
		if n, err := strconv.Atoi(raw); err == nil && n > 0 {
			predictConcurrency = n
		} else {
			slog.Warn("padml: LINEAR_ML_PAD_MAX_CONCURRENT is not a positive whole number; using the default", "default", defaultPredictConcurrency)
		}
	}
	return Config{
		BaseURL: mlgateway.ResolveServiceURL("LINEAR_ML_PAD_BASE_URL", "/pad", ""),
		// Same fallback chain the resume and voiceclone clients use. Reading only
		// the pad-specific name meant a deployment that set the documented shared
		// key sent no Authorization header at all and every predict 401'd.
		APIKey:             mlgateway.ResolveAPIKey("LINEAR_ML_PAD_API_KEY"),
		Timeout:            timeout,
		PredictConcurrency: predictConcurrency,
	}
}

// Validate fails closed when a pad ML URL is configured without a bearer key.
func Validate(cfg Config) error {
	if strings.TrimSpace(cfg.BaseURL) != "" && strings.TrimSpace(cfg.APIKey) == "" {
		return errors.New("LINEAR_ML_PAD_API_KEY required when LINEAR_ML_PAD_BASE_URL is set")
	}
	return nil
}

func firstNonEmpty(values ...string) string {
	return textutil.FirstNonEmpty(values...)
}

// Client talks to linearml-pad.
type Client struct {
	baseURL        string
	apiKey         string
	http           *http.Client
	predictSlots   chan struct{}
	orphanSlotHold time.Duration
}

// New builds a Client. Empty BaseURL yields a client whose calls return ErrNotConfigured.
func New(cfg Config) *Client {
	if cfg.Timeout <= 0 {
		cfg.Timeout = defaultTimeout
	}
	if cfg.PredictConcurrency <= 0 {
		cfg.PredictConcurrency = defaultPredictConcurrency
	}
	if cfg.PredictConcurrency > serverPredictConcurrency {
		cfg.PredictConcurrency = serverPredictConcurrency
	}
	return &Client{
		baseURL:        strings.TrimRight(strings.TrimSpace(cfg.BaseURL), "/"),
		apiKey:         cfg.APIKey,
		http:           newPadMLHTTPClient(cfg.Timeout),
		predictSlots:   make(chan struct{}, cfg.PredictConcurrency),
		orphanSlotHold: serverPredictBudget,
	}
}

// Available reports whether a base URL is configured.
func (c *Client) Available() bool {
	return c != nil && c.baseURL != "" && c.apiKey != ""
}

// Degradation is the degraded/degraded_reason envelope linearml-pad sets when a
// predictor answered without its trained artifact (the recommend and roles
// modules do today). A caller that drops it presents constant-score fallbacks as
// model output and has no signal that the artifact never loaded.
type Degradation struct {
	Degraded       bool   `json:"degraded"`
	DegradedReason string `json:"degraded_reason"`
}

// DifficultyPrediction is the response from /predict/difficulty.
type DifficultyPrediction struct {
	Degradation
	PCorrect      float64 `json:"p_correct"`
	ProblemRating float64 `json:"problem_rating"`
	UserRating    float64 `json:"user_rating"`
	Band          string  `json:"band"`
}

// PredictDifficulty calls POST /predict/difficulty for a (user, tag, problem) triple.
func (c *Client) PredictDifficulty(ctx context.Context, userID, tag, problemID string) (DifficultyPrediction, error) {
	var out DifficultyPrediction
	err := c.predict(ctx, "difficulty", map[string]any{
		"user_id":    userID,
		"tag":        tag,
		"problem_id": problemID,
	}, &out)
	return out, err
}

// EchoHit is one similar code block from /predict/echoes.
type EchoHit struct {
	ProblemID string  `json:"problem_id"`
	BlockID   string  `json:"block_id"`
	Cosine    float64 `json:"cosine"`
	ClusterID int     `json:"cluster_id"`
}

// PredictEchoes calls POST /predict/echoes to find similar code blocks / clusters.
func (c *Client) PredictEchoes(ctx context.Context, code, lang string, topK int) ([]EchoHit, error) {
	var out struct {
		Echoes []EchoHit `json:"echoes"`
	}
	payload := map[string]any{"code": code}
	if lang != "" {
		payload["lang"] = lang
	}
	if topK > 0 {
		payload["top_k"] = topK
	}
	if err := c.predict(ctx, "echoes", payload, &out); err != nil {
		return nil, err
	}
	return out.Echoes, nil
}

// TextEmbedResult is the response from /predict/text_embed.
type TextEmbedResult struct {
	Embeddings [][]float64 `json:"embeddings"`
	Dim        int         `json:"dim"`
	Model      string      `json:"model"`
	Engine     string      `json:"engine"`
}

// TextEmbed calls POST /predict/text_embed for one or more strings.
func (c *Client) TextEmbed(ctx context.Context, texts []string) (TextEmbedResult, error) {
	var out TextEmbedResult
	err := c.predict(ctx, "text_embed", map[string]any{"texts": texts}, &out)
	return out, err
}

// FsrsParams is the response from /predict/fsrs (optimized FSRS weights).
type FsrsParams struct {
	Degradation
	W         []float64 `json:"w"`
	Requested int       `json:"requested_review_count"`
	Scope     string    `json:"scope"`
}

// OptimizeFsrs calls POST /predict/fsrs with a review log and returns optimized weights.
// reviewLog entries are {problem_id, rating, elapsed_days, reviewed_at}.
func (c *Client) OptimizeFsrs(ctx context.Context, userID string, reviewLog []map[string]any) (FsrsParams, error) {
	var out FsrsParams
	err := c.predict(ctx, "fsrs", map[string]any{
		"user_id": userID,
		"reviews": reviewLog,
	}, &out)
	return out, err
}

// RankCandidate is one recommendation candidate scored by /predict/recommend.
type RankCandidate struct {
	ItemID     string  `json:"item_id"`
	ReasonCode string  `json:"reason_code"`
	Score      float64 `json:"score"`
}

// RecommendResult is the full response from /predict/recommend. Degraded means
// no ranking model loaded, so every score is a constant and the caller should
// keep its own ordering rather than trust the ranking.
type RecommendResult struct {
	Degradation
	Ranked []RankCandidate `json:"ranked"`
}

// RecommendDetailed calls POST /predict/recommend and keeps the degraded flag.
func (c *Client) RecommendDetailed(ctx context.Context, userID string, candidates []map[string]any) (RecommendResult, error) {
	var out RecommendResult
	err := c.predict(ctx, "recommend", map[string]any{
		"user_id":    userID,
		"candidates": candidates,
	}, &out)
	return out, err
}

// Recommend calls POST /predict/recommend to reorder recommendation candidates.
// Prefer RecommendDetailed: this shape cannot report a constant-score fallback.
func (c *Client) Recommend(ctx context.Context, userID string, candidates []map[string]any) ([]RankCandidate, error) {
	out, err := c.RecommendDetailed(ctx, userID, candidates)
	if err != nil {
		return nil, err
	}
	return out.Ranked, nil
}

// ModelInfo calls GET /models/{module} and returns the latest artifact's
// metadata (including training metrics such as calibration bins).
func (c *Client) ModelInfo(ctx context.Context, module string) (map[string]any, error) {
	if !validModuleName(module) {
		return nil, fmt.Errorf("padml: invalid module name %q", module)
	}
	raw, err := c.getJSON(ctx, "/models/"+url.PathEscape(module), "models/"+module)
	if err != nil {
		return nil, err
	}
	var out map[string]any
	if err := json.Unmarshal(raw, &out); err != nil {
		return nil, err
	}
	return out, nil
}

// Models calls GET /models and returns the service's module inventory
// verbatim, for staff tooling that renders whatever the service reports.
func (c *Client) Models(ctx context.Context) (json.RawMessage, error) {
	raw, err := c.getJSON(ctx, "/models", "models")
	if err != nil {
		return nil, err
	}
	if !json.Valid(raw) {
		return nil, errors.New("padml: models returned invalid JSON")
	}
	return json.RawMessage(raw), nil
}

// StatusError is a non-2xx answer from linearml-pad. It carries the status
// only: response bodies can echo learner input or a server traceback, so they
// never reach an error string or a log line.
type StatusError struct {
	Path   string
	Status int
}

func (e *StatusError) Error() string {
	return fmt.Sprintf("padml: %s HTTP %d", e.Path, e.Status)
}

// maxModuleNameLen bounds a module name; real ones are short snake_case words.
const maxModuleNameLen = 64

// validModuleName keeps a caller-chosen module name from reshaping the request
// path: lowercase letters, digits and underscores, starting with a letter.
func validModuleName(module string) bool {
	if module == "" || len(module) > maxModuleNameLen {
		return false
	}
	for i, ch := range module {
		switch {
		case ch >= 'a' && ch <= 'z':
		case i > 0 && (ch >= '0' && ch <= '9' || ch == '_'):
		default:
			return false
		}
	}
	return true
}

// PredictRaw calls POST /predict/{module} and returns the response body
// unparsed, with the same retries, slots and load shedding as the typed calls.
// Callers that only relay a module's answer use it so the Go side does not
// have to mirror every response schema.
func (c *Client) PredictRaw(ctx context.Context, module string, payload any) (json.RawMessage, error) {
	if !validModuleName(module) {
		return nil, fmt.Errorf("padml: invalid module name %q", module)
	}
	var out json.RawMessage
	if err := c.predict(ctx, module, payload, &out); err != nil {
		return nil, err
	}
	return out, nil
}

func (c *Client) getJSON(ctx context.Context, path, label string) ([]byte, error) {
	if !c.Available() {
		return nil, ErrNotConfigured
	}
	if ctx == nil {
		ctx = context.Background()
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, c.baseURL+path, nil)
	if err != nil {
		return nil, err
	}
	if c.apiKey != "" {
		req.Header.Set("Authorization", "Bearer "+c.apiKey)
	}
	res, err := c.http.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(res.Body, 4<<20))
	if err != nil {
		return nil, err
	}
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		return nil, &StatusError{Path: label, Status: res.StatusCode}
	}
	return raw, nil
}

// maxPredictAttempts bounds predict()'s retry loop. /predict calls are
// read-only inference, so retrying an identical payload is always safe; a
// single transient blip or 5xx used to fail the whole call outright, degrading
// identically to a full linearml-pad outage even though every call site
// already falls back to deterministic scoring on error.
const maxPredictAttempts = 3

// minPredictRetryBudget: don't start another attempt unless at least this much
// of the caller's context deadline remains. Every learning-package caller
// wraps predict() in a tight ~2s soft budget (withPadMLBudget) that also
// enables load shedding; a retry that runs the clock down to that same
// deadline is exactly what trips predict()'s own slot-quarantine path below
// (loadSheddingEnabled(ctx) && ctx.Err() != nil holds a slot for up to
// orphanSlotHold instead of releasing it). Retrying only with comfortable
// headroom left keeps a retry a same-cost fast-fail-then-fallback instead of a
// slower path into quarantine during a partial (not clean) linearml-pad outage.
const minPredictRetryBudget = 150 * time.Millisecond

func (c *Client) predict(ctx context.Context, module string, payload, out any) (retErr error) {
	if !c.Available() {
		return ErrNotConfigured
	}
	if !SupportsCapability(module) {
		return ErrCapabilityRetired
	}
	if ctx == nil {
		ctx = context.Background()
	}
	body, err := json.Marshal(payload)
	if err != nil {
		return err
	}
	if err := retiredRequest(module, body); err != nil {
		return err
	}
	if err := c.acquirePredictSlot(ctx); err != nil {
		return fmt.Errorf("%w: %s", err, module)
	}
	if err := ctx.Err(); err != nil {
		c.releasePredictSlot()
		return err
	}
	dispatchedAt := time.Now()
	defer func() {
		if loadSheddingEnabled(ctx) && ctx.Err() != nil && retErr != nil {
			c.quarantinePredictSlot(dispatchedAt)
			return
		}
		c.releasePredictSlot()
	}()

	endpoint := c.baseURL + "/predict/" + module
	var lastErr error
	for attempt := 0; attempt < maxPredictAttempts; attempt++ {
		if attempt > 0 {
			if dl, ok := ctx.Deadline(); ok && time.Until(dl) < minPredictRetryBudget {
				// Not enough budget left for another attempt to plausibly land
				// cleanly — stop now rather than race the deadline into quarantine.
				break
			}
			if err := predictBackoffWait(ctx, attempt); err != nil {
				return err
			}
		}
		raw, status, err := c.doPredict(ctx, endpoint, body)
		if errors.Is(err, ErrResponseTooLarge) {
			return err
		}
		if err != nil {
			// Transient network/transport error — retry unless the context is done.
			lastErr = err
			if ctx.Err() != nil {
				return err
			}
			continue
		}
		if status < 200 || status >= 300 {
			lastErr = &StatusError{Path: module, Status: status}
			// Non-retryable (4xx other than 429) fails fast.
			if status != http.StatusTooManyRequests && status < 500 {
				return lastErr
			}
			continue
		}
		if out == nil {
			return nil
		}
		if err := json.Unmarshal(raw, out); err != nil {
			trimmed := bytes.TrimSpace(raw)
			if len(trimmed) > 0 && trimmed[0] == '<' {
				return fmt.Errorf("padml: %s returned HTML/non-JSON response (HTTP %d)", module, status)
			}
			return fmt.Errorf("padml: decode %s response (HTTP %d): %w", module, status, err)
		}
		return nil
	}
	return lastErr
}

// doPredict makes one HTTP attempt at module and returns the raw response body
// and status code (or a transport error).
func (c *Client) doPredict(ctx context.Context, endpoint string, body []byte) ([]byte, int, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(body))
	if err != nil {
		return nil, 0, err
	}
	req.Header.Set("Content-Type", "application/json")
	if c.apiKey != "" {
		req.Header.Set("Authorization", "Bearer "+c.apiKey)
	}
	res, err := c.http.Do(req)
	if err != nil {
		return nil, 0, err
	}
	defer res.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(res.Body, maxPredictResponse+1))
	if err != nil {
		return nil, 0, err
	}
	if len(raw) > maxPredictResponse {
		return nil, res.StatusCode, fmt.Errorf("%w: %s over %d bytes", ErrResponseTooLarge, endpoint, maxPredictResponse)
	}
	return raw, res.StatusCode, nil
}
