package voiceclone

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/shared/egress"
)

const maxRawServiceErrorRunes = 300

// mlClientTimeout bounds one HTTP round trip to the voice ML service. Clone
// and Dub are each a single synchronous POST with no start-job/poll-status
// split, so the ENTIRE audio-processing time for one call happens inside
// that one round trip — processor.go's voiceProcessTimeout (30 min) was
// deliberately sized to let one legitimately long call finish, not "possibly
// several shorter ones". http.Client.Timeout is a hard per-call ceiling that
// context alone can't relax, so this must stay safely under that 30-minute
// figure rather than an arbitrary short guess that would fail real, still-
// running jobs outright. Kept as a fraction of it (not an independent
// literal) so raising voiceProcessTimeout for longer content automatically
// raises this too: a genuinely hung backend (TCP-connected, never replies)
// still eventually fails and frees its maxConcurrentVoiceProcesses (2)
// worker slot, just not as fast as a shorter value would — the trade this
// makes on purpose is "don't break long legitimate jobs" over "fail fast".
const mlClientTimeout = voiceProcessTimeout - 2*time.Minute

type MLClient struct {
	baseURL string
	apiKey  string
	http    *http.Client
}

func NewExternalClientFromEnv() VoiceML {
	vc := config.LoadVoiceClone()
	if vc.APIURL == "" {
		return nil
	}
	return newMLClient(vc.APIURL, vc.APIKey, newMLHTTPClient())
}

func newMLHTTPClient() *http.Client {
	return egress.NewClient(egress.Options{Name: "voiceclone", Timeout: mlClientTimeout})
}

func newMLClient(baseURL, apiKey string, client *http.Client) *MLClient {
	if client == nil {
		client = newMLHTTPClient()
	}
	return &MLClient{
		baseURL: strings.TrimRight(strings.TrimSpace(baseURL), "/"),
		apiKey:  strings.TrimSpace(apiKey),
		http:    client,
	}
}

func (c *MLClient) Clone(ctx context.Context, request CloneRequest) (CloneResult, error) {
	var response struct {
		OK           bool   `json:"ok"`
		ArtifactPath string `json:"artifact_path"`
		DurationMS   int    `json:"duration_ms"`
		EmbeddingDim int    `json:"embedding_dim"`
		Error        string `json:"error"`
	}
	if err := c.post(ctx, "/clone", request, &response); err != nil {
		return CloneResult{}, err
	}
	if !response.OK {
		return CloneResult{}, serviceMessageError(http.StatusUnprocessableEntity, response.Error)
	}
	return CloneResult{
		ArtifactPath: response.ArtifactPath,
		DurationMS:   response.DurationMS,
		EmbeddingDim: response.EmbeddingDim,
	}, nil
}

func (c *MLClient) Dub(ctx context.Context, request DubRequest) (DubResult, error) {
	var response struct {
		OK         bool   `json:"ok"`
		OutputPath string `json:"output_path"`
		DurationMS int    `json:"duration_ms"`
		MIME       string `json:"mime"`
		Error      string `json:"error"`
	}
	if err := c.post(ctx, "/dub", request, &response); err != nil {
		return DubResult{}, err
	}
	if !response.OK {
		return DubResult{}, serviceMessageError(http.StatusUnprocessableEntity, response.Error)
	}
	return DubResult{
		OutputPath: response.OutputPath,
		DurationMS: response.DurationMS,
		MIME:       response.MIME,
	}, nil
}

func (c *MLClient) post(ctx context.Context, path string, payload, out any) error {
	if c == nil || c.baseURL == "" {
		return ErrModelNotReady
	}
	body, err := json.Marshal(payload)
	if err != nil {
		return err
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, c.baseURL+path, bytes.NewReader(body))
	if err != nil {
		// The error quotes VOICE_ML_API_URL; a service it cannot reach is not ready.
		slog.WarnContext(ctx, "voiceclone: ML service URL unusable", "error", err)
		return ErrModelNotReady
	}
	request.Header.Set("Accept", "application/json")
	request.Header.Set("Content-Type", "application/json")
	if c.apiKey != "" {
		request.Header.Set("X-API-Key", c.apiKey)
	}
	response, err := c.http.Do(request)
	if err != nil {
		return fmt.Errorf("%w: %w", ErrModelNotReady, err)
	}
	defer response.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(response.Body, 1<<20))
	if err != nil {
		// The error becomes the job's user-visible message, and a dropped
		// connection names both ends' internal addresses.
		slog.WarnContext(ctx, "voiceclone: ML response unreadable", "status", response.StatusCode, "error", err)
		return serviceMessageError(http.StatusBadGateway, "")
	}
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return decodeServiceError(response.StatusCode, raw)
	}
	if err := json.Unmarshal(raw, out); err != nil {
		slog.WarnContext(ctx, "voiceclone: ML response undecodable", "error", err)
		return serviceMessageError(http.StatusBadGateway, "")
	}
	return nil
}

func decodeServiceError(status int, raw []byte) error {
	var envelope struct {
		Error  json.RawMessage `json:"error"`
		Detail any             `json:"detail"`
	}
	_ = json.Unmarshal(raw, &envelope)
	message := ""
	if len(envelope.Error) > 0 {
		var nested struct {
			Message string `json:"message"`
		}
		if json.Unmarshal(envelope.Error, &nested) == nil && strings.TrimSpace(nested.Message) != "" {
			message = strings.TrimSpace(nested.Message)
		} else {
			var str string
			if json.Unmarshal(envelope.Error, &str) == nil {
				message = strings.TrimSpace(str)
			}
		}
	}
	if message == "" {
		switch detail := envelope.Detail.(type) {
		case string:
			message = strings.TrimSpace(detail)
		case map[string]any:
			if value, ok := detail["error"].(string); ok {
				message = strings.TrimSpace(value)
			} else if value, ok := detail["message"].(string); ok {
				message = strings.TrimSpace(value)
			}
		}
	}
	if status == http.StatusServiceUnavailable || strings.Contains(strings.ToLower(message), "model not ready") {
		return ErrModelNotReady
	}
	if message == "" || status >= http.StatusInternalServerError {
		// The message becomes the job's user-visible error. A non-JSON body
		// (proxy page, Python traceback) or a server failure names file paths
		// and modules: log a short prefix here and store a generic message.
		body := strings.TrimSpace(string(raw))
		if runes := []rune(body); len(runes) > maxRawServiceErrorRunes {
			body = string(runes[:maxRawServiceErrorRunes])
		}
		slog.Warn("voiceclone: ML service error", "status", status, "message", message, "body", body)
		message = ""
	}
	return serviceMessageError(status, message)
}

func serviceMessageError(status int, message string) error {
	if status == http.StatusServiceUnavailable ||
		strings.Contains(strings.ToLower(message), "model not ready") {
		return ErrModelNotReady
	}
	if strings.TrimSpace(message) == "" {
		message = "voice generation failed"
	}
	return errors.New(message)
}
