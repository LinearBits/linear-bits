package httpport

import (
	"context"
	"net/http"
	"net/url"
	"strconv"
	"time"

	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

// UpsertResumeOriginalFile stores/updates resume original metadata in Core Identity.
func (c *Client) UpsertResumeOriginalFile(ctx context.Context, file jobcontract.UserFile) (string, error) {
	var out struct {
		ID string `json:"id"`
	}
	_, err := c.doJSON(ctx, http.MethodPut, "/api/internal/v1/user-files/resume-original", file, &out)
	return out.ID, err
}

// GetUserFileByIDAndOwner fetches user file metadata owned by ownerID.
func (c *Client) GetUserFileByIDAndOwner(ctx context.Context, fileID, ownerID string) (*jobcontract.UserFile, error) {
	var out jobcontract.UserFile
	status, err := c.doJSON(ctx, http.MethodGet, "/api/internal/v1/user-files/"+url.PathEscape(fileID)+"?owner_id="+url.QueryEscape(ownerID), nil, &out)
	if status == http.StatusNotFound {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &out, nil
}

// DeleteUserFile deletes a user file metadata row owned by ownerID.
func (c *Client) DeleteUserFile(ctx context.Context, fileID, ownerID string) error {
	_, err := c.doJSON(ctx, http.MethodDelete, "/api/internal/v1/user-files/"+url.PathEscape(fileID)+"?owner_id="+url.QueryEscape(ownerID), nil, nil)
	return err
}

// DeleteUserFileReturningKey deletes a user file and returns its storage key.
func (c *Client) DeleteUserFileReturningKey(ctx context.Context, fileID, ownerID string) (string, bool, error) {
	var out struct {
		StorageKey string `json:"storage_key"`
		Deleted    bool   `json:"deleted"`
	}
	status, err := c.doJSON(ctx, http.MethodDelete, "/api/internal/v1/user-files/"+url.PathEscape(fileID)+"?owner_id="+url.QueryEscape(ownerID), nil, &out)
	if status == http.StatusNotFound {
		return "", false, nil
	}
	return out.StorageKey, out.Deleted, err
}

// ListUserFileKeysByOwner lists object keys owned by ownerID.
func (c *Client) ListUserFileKeysByOwner(ctx context.Context, ownerID string) ([]string, error) {
	var out []string
	_, err := c.doJSON(ctx, http.MethodGet, "/api/internal/v1/user-files?owner_id="+url.QueryEscape(ownerID), nil, &out)
	return out, err
}

// ListUserFilesByPurposeBefore lists expired user files for background cleanup.
func (c *Client) ListUserFilesByPurposeBefore(ctx context.Context, purpose string, before time.Time, afterID string, limit int) ([]jobcontract.UserFile, error) {
	q := url.Values{
		"purpose":  {purpose},
		"before":   {before.UTC().Format(time.RFC3339)},
		"after_id": {afterID},
		"limit":    {strconv.Itoa(limit)},
	}
	var out []jobcontract.UserFile
	_, err := c.doJSON(ctx, http.MethodGet, "/api/internal/v1/user-files/expired?"+q.Encode(), nil, &out)
	return out, err
}

// PurgeExpiredUserFile deletes one expired user file row idempotently.
func (c *Client) PurgeExpiredUserFile(ctx context.Context, fileID, purpose string, before time.Time) (bool, error) {
	var out struct {
		Purged bool `json:"purged"`
	}
	_, err := c.doJSON(ctx, http.MethodPost, "/api/internal/v1/user-files/"+url.PathEscape(fileID)+"/purge", map[string]any{
		"purpose": purpose,
		"before":  before.UTC().Format(time.RFC3339),
	}, &out)
	return out.Purged, err
}

// CheckEntitlement evaluates an entitlement flag via Core Platform.
func (c *Client) CheckEntitlement(ctx context.Context, opts jobcontract.ResolveOptions, flag string) (int, string, error) {
	var out struct {
		Status  int    `json:"status"`
		Message string `json:"message"`
	}
	_, err := c.doJSON(ctx, http.MethodPost, "/api/internal/v1/entitlements/require", map[string]any{
		"opts": opts,
		"flag": flag,
	}, &out)
	return out.Status, out.Message, err
}

// GrantedByAnyPlan reports whether any Core plan grants flag.
func (c *Client) GrantedByAnyPlan(ctx context.Context, flag string) (bool, error) {
	var out struct {
		GrantedByAnyPlan bool `json:"granted_by_any_plan"`
	}
	_, err := c.doJSON(ctx, http.MethodGet, "/api/internal/v1/entitlements/flags/"+url.PathEscape(flag), nil, &out)
	return out.GrantedByAnyPlan, err
}

// MeterLimit returns the caller's configured meter limit from Core Platform.
func (c *Client) MeterLimit(ctx context.Context, opts jobcontract.ResolveOptions, meterKey string) (int, error) {
	var out struct {
		Limit int `json:"limit"`
	}
	_, err := c.doJSON(ctx, http.MethodPost, "/api/internal/v1/entitlements/meter-limit", map[string]any{
		"opts":      opts,
		"meter_key": meterKey,
	}, &out)
	return out.Limit, err
}

// MonthlyApplyCredits returns the caller's monthly AI/email apply credit allotment.
func (c *Client) MonthlyApplyCredits(ctx context.Context, opts jobcontract.ResolveOptions) (int, error) {
	var out struct {
		Credits int `json:"credits"`
	}
	_, err := c.doJSON(ctx, http.MethodPost, "/api/internal/v1/entitlements/monthly-apply-credits", map[string]any{
		"opts": opts,
	}, &out)
	return out.Credits, err
}

// LimitReachedBody retrieves Core's canonical 402 limit-reached payload including exact min_plan.
func (c *Client) LimitReachedBody(ctx context.Context, a jobcontract.Allowance, feature string) (map[string]any, error) {
	var out map[string]any
	_, err := c.doJSON(ctx, http.MethodPost, "/api/internal/v1/entitlements/limit-reached-body", map[string]any{
		"allowance": a,
		"feature":   feature,
	}, &out)
	return out, err
}

// IsAIPlatformEligible reports whether profileID may use the platform AI key.
func (c *Client) IsAIPlatformEligible(ctx context.Context, profileID string) (bool, error) {
	var out struct {
		Eligible bool `json:"eligible"`
	}
	_, err := c.doJSON(ctx, http.MethodGet, "/api/internal/v1/profiles/"+url.PathEscape(profileID)+"/ai-platform-eligible", nil, &out)
	return out.Eligible, err
}

// GetPlatformAISettings retrieves Core's admin-managed AI provider settings.
func (c *Client) GetPlatformAISettings(ctx context.Context) (jobcontract.PlatformAISettings, error) {
	var out jobcontract.PlatformAISettings
	_, err := c.doJSON(ctx, http.MethodGet, "/api/internal/v1/ai/platform-settings", nil, &out)
	return out, err
}

// RecordAIUsageEvent forwards one AI usage event to Core Platform.
func (c *Client) RecordAIUsageEvent(ctx context.Context, event jobcontract.AIUsageEvent) error {
	_, err := c.doJSON(ctx, http.MethodPost, "/api/internal/v1/ai/usage-events", event, nil)
	return err
}

// AllowanceFor fetches the caller's metered allowance from Core Platform.
func (c *Client) AllowanceFor(ctx context.Context, opts jobcontract.ResolveOptions, meterKey string, now time.Time) (jobcontract.Allowance, bool, error) {
	var out struct {
		Allowance jobcontract.Allowance `json:"allowance"`
		Found     bool                  `json:"found"`
	}
	_, err := c.doJSON(ctx, http.MethodPost, "/api/internal/v1/entitlements/allowance", map[string]any{
		"opts":      opts,
		"meter_key": meterKey,
		"now":       now.UTC().Format(time.RFC3339Nano),
	}, &out)
	return out.Allowance, out.Found, err
}

// SpendAllowance debits a metered allowance via Core Platform.
// The third return value reports whether the meter is known to the catalog.
func (c *Client) SpendAllowance(ctx context.Context, opts jobcontract.ResolveOptions, meterKey string, amount int, reason, spendRef string, now time.Time) (jobcontract.Allowance, bool, bool, error) {
	var out struct {
		Allowance         jobcontract.Allowance `json:"allowance"`
		Allowed           bool                  `json:"allowed"`
		Known             bool                  `json:"known"`
		AllowanceReplayed bool                  `json:"allowance_replayed"`
		ChargedAt         time.Time             `json:"charged_at"`
	}
	_, err := c.doJSON(ctx, http.MethodPost, "/api/internal/v1/entitlements/spend", map[string]any{
		"opts":      opts,
		"meter_key": meterKey,
		"amount":    amount,
		"reason":    reason,
		"spend_ref": spendRef,
		"now":       now.UTC().Format(time.RFC3339Nano),
	}, &out)
	out.Allowance.Replayed = out.AllowanceReplayed
	out.Allowance.ChargedAt = out.ChargedAt
	return out.Allowance, out.Allowed, out.Known, err
}

// Refund refunds a metered allowance via Core Platform.
func (c *Client) Refund(ctx context.Context, profileID, meterKey string, amount int, reason, refID string) (int, error) {
	var out struct {
		Balance int `json:"balance"`
	}
	_, err := c.doJSON(ctx, http.MethodPost, "/api/internal/v1/entitlements/refund", map[string]any{
		"profile_id": profileID,
		"meter_key":  meterKey,
		"amount":     amount,
		"reason":     reason,
		"ref_id":     refID,
	}, &out)
	return out.Balance, err
}

var (
	_ jobcontract.ProfileLookupPort    = (*Client)(nil)
	_ jobcontract.UserFileStorePort    = (*Client)(nil)
	_ jobcontract.LearningEvidencePort = (*Client)(nil)
)
