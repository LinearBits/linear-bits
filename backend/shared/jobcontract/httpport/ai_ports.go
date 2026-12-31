package httpport

import (
	"context"
	"encoding/base64"
	"errors"
	"net/http"
	"net/url"
	"time"

	"github.com/LinearBits/linear-bits/shared/aispend"
	"github.com/LinearBits/linear-bits/shared/clientip"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

// GetAIProviderForProfile fetches a member's configured BYOK AI provider credential.
func (c *Client) GetAIProviderForProfile(ctx context.Context, profileID, provider string) (jobcontract.AIProviderCredential, bool, error) {
	var out struct {
		Credential jobcontract.AIProviderCredential `json:"credential"`
		Configured bool                             `json:"configured"`
	}
	status, err := c.doJSON(ctx, http.MethodPost, "/api/internal/v1/ai/byok-resolve", map[string]string{
		"op":         "provider",
		"profile_id": profileID,
		"provider":   provider,
	}, &out)
	if status == http.StatusNotFound {
		return jobcontract.AIProviderCredential{}, false, nil
	}
	return out.Credential, out.Configured, err
}

// GetActiveAIProviderForProfile resolves the profile's default active BYOK provider.
func (c *Client) GetActiveAIProviderForProfile(ctx context.Context, profileID string) (jobcontract.AIProviderCredential, bool, error) {
	var out struct {
		Credential jobcontract.AIProviderCredential `json:"credential"`
		Configured bool                             `json:"configured"`
	}
	status, err := c.doJSON(ctx, http.MethodPost, "/api/internal/v1/ai/byok-resolve", map[string]string{
		"op":         "active",
		"profile_id": profileID,
	}, &out)
	if status == http.StatusNotFound {
		return jobcontract.AIProviderCredential{}, false, nil
	}
	return out.Credential, out.Configured, err
}

// ListAIProviderIntegrations returns configured BYOK provider summaries for profileID.
func (c *Client) ListAIProviderIntegrations(ctx context.Context, profileID string) ([]jobcontract.AIProviderIntegrationStatus, error) {
	var out []jobcontract.AIProviderIntegrationStatus
	_, err := c.doJSON(ctx, http.MethodGet, "/api/internal/v1/ai/integrations/"+url.PathEscape(profileID), nil, &out)
	return out, err
}

// GetAIFeatureRoutesForProfile returns per-feature AI provider/model routing for profileID.
func (c *Client) GetAIFeatureRoutesForProfile(ctx context.Context, profileID string) (map[string]jobcontract.AIFeatureRoute, error) {
	var out map[string]jobcontract.AIFeatureRoute
	_, err := c.doJSON(ctx, http.MethodGet, "/api/internal/v1/ai/feature-routes/"+url.PathEscape(profileID), nil, &out)
	return out, err
}

// GetOpenAIKeyForProfile resolves a legacy OpenAI BYOK key if configured.
func (c *Client) GetOpenAIKeyForProfile(ctx context.Context, profileID string) (string, bool, error) {
	cred, configured, err := c.GetAIProviderForProfile(ctx, profileID, "openai")
	if err != nil || !configured {
		return "", false, err
	}
	return cred.APIKey, cred.APIKey != "", nil
}

// UploadToActiveStorage uploads an exported résumé/document via Core's connected storage provider.
func (c *Client) UploadToActiveStorage(ctx context.Context, profileID, filename, contentType string, data []byte) (jobcontract.StorageUploadResult, error) {
	var out jobcontract.StorageUploadResult
	_, err := c.doJSON(ctx, http.MethodPost, "/api/internal/v1/storage/active-upload", map[string]any{
		"profile_id":   profileID,
		"filename":     filename,
		"content_type": contentType,
		"data_base64":  base64.StdEncoding.EncodeToString(data),
	}, &out)
	if err != nil {
		var se *StatusError
		if errors.As(err, &se) {
			switch se.Code {
			case "storage_not_configured":
				return out, jobcontract.ErrStorageNotConfigured
			case "storage_authorization_required":
				return out, jobcontract.ErrStorageAuthorizationRequired
			case "storage_provider_unavailable":
				return out, jobcontract.ErrStorageProviderUnavailable
			case "storage_upload_invalid":
				return out, jobcontract.ErrStorageUploadInvalid
			case "storage_upload_conflict":
				return out, jobcontract.ErrStorageUploadConflict
			case "storage_upload_failed":
				return out, jobcontract.ErrStorageUploadFailed
			}
		}
	}
	return out, err
}

// RecordAdminAudit appends a Jobs staff audit entry to Core Platform audit logs.
func (c *Client) RecordAdminAudit(ctx context.Context, actor *jobcontract.Profile, r *http.Request, action, recordID, summary string) error {
	payload := map[string]any{
		"action":        action,
		"resource_type": "jobs",
		"resource_id":   recordID,
		"summary":       summary,
	}
	if actor != nil {
		payload["actor_profile_id"] = actor.ID
		payload["actor_role"] = actor.ResolvedAdminRole()
	}
	if r != nil {
		payload["ip_address"] = clientip.From(r)
		payload["user_agent"] = r.UserAgent()
	}
	_, err := c.doJSON(ctx, http.MethodPost, "/api/internal/v1/audit", payload, nil)
	return err
}

// SendNotification persists a member notification through Core Platform.
func (c *Client) SendNotification(ctx context.Context, recipientProfileID, kind, title, body, linkURL, dedupeKey string) error {
	_, err := c.doJSON(ctx, http.MethodPost, "/api/internal/v1/notifications", map[string]string{
		"recipient_profile_id": recipientProfileID,
		"kind":                 kind,
		"title":                title,
		"body":                 body,
		"link_url":             linkURL,
		"dedupe_key":           dedupeKey,
	}, nil)
	return err
}

// AddAccountDay records non-reserved daily account AI spend in Core Platform.
func (c *Client) AddAccountDay(ctx context.Context, account string, day time.Time, costCents float64) error {
	_, err := c.doJSON(ctx, http.MethodPost, "/api/internal/v1/ai/reserve-spend", map[string]any{
		"op":         "add_day",
		"account":    account,
		"day":        day.UTC().Format(time.RFC3339),
		"cost_cents": costCents,
	}, nil)
	return err
}

// AccountDayCents returns account's priced spend for day from Core Platform.
func (c *Client) AccountDayCents(ctx context.Context, account string, day time.Time) (float64, error) {
	var out struct {
		Cents float64 `json:"cents"`
	}
	_, err := c.doJSON(ctx, http.MethodPost, "/api/internal/v1/ai/reserve-spend", map[string]any{
		"op":      "day_cents",
		"account": account,
		"day":     day.UTC().Format(time.RFC3339),
	}, &out)
	return out.Cents, err
}

// ReserveAccountReservation atomically reserves hosted-draft AI budget on Core Platform.
func (c *Client) ReserveAccountReservation(ctx context.Context, account string, day time.Time, cost float64, ceiling int64) (string, error) {
	var out struct {
		ID string `json:"id"`
	}
	_, err := c.doJSON(ctx, http.MethodPost, "/api/internal/v1/ai/reserve-spend", map[string]any{
		"op":      "reserve",
		"account": account,
		"day":     day.UTC().Format(time.RFC3339),
		"cost":    cost,
		"ceiling": ceiling,
	}, &out)
	if err != nil {
		var se *StatusError
		if errors.As(err, &se) && se.Code == "account_daily_ceiling" {
			return "", aispend.ErrAccountDailyCeiling
		}
		return "", err
	}
	return out.ID, nil
}

// SettleAccountReservation settles an earlier hosted AI spend reservation on Core.
func (c *Client) SettleAccountReservation(ctx context.Context, id string, cost float64, known bool) error {
	_, err := c.doJSON(ctx, http.MethodPost, "/api/internal/v1/ai/reserve-spend", map[string]any{
		"op":    "settle",
		"id":    id,
		"cost":  cost,
		"known": known,
	}, nil)
	return err
}

var (
	_ jobcontract.ProfileStore                   = (*Client)(nil)
	_ aispend.AccountLedger                      = (*Client)(nil)
	_ aispend.IdempotentAccountReservationLedger = (*Client)(nil)
)
