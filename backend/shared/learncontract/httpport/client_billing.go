package httpport

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/learncontract"
	"github.com/LinearBits/linear-bits/shared/serviceclient"
)

var (
	// ErrRemoteEntitlementUnavailable mirrors entitlementkit.ErrAllowanceUnavailable over HTTP.
	ErrRemoteEntitlementUnavailable = errors.New("remote entitlement unavailable")
)

func (c *Client) LoadCatalog(ctx context.Context, includeInactive bool) (*learncontract.EntitlementCatalogSnapshot, error) {
	var out learncontract.EntitlementCatalogSnapshot
	q := url.Values{"include_inactive": {strconv.FormatBool(includeInactive)}}
	_, err := c.rpc.DoJSON(ctx, http.MethodGet, "/api/internal/v1/learn-billing/catalog?"+q.Encode(), nil, &out)
	if err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *Client) LoadTokenPricesAll(ctx context.Context) ([]learncontract.EntitlementTokenPriceDTO, error) {
	var out []learncontract.EntitlementTokenPriceDTO
	_, err := c.rpc.DoJSON(ctx, http.MethodGet, "/api/internal/v1/learn-billing/token-prices-all", nil, &out)
	return out, err
}

func (c *Client) AllTokenPriceActionKeys(ctx context.Context) ([]string, error) {
	var out []string
	_, err := c.rpc.DoJSON(ctx, http.MethodGet, "/api/internal/v1/learn-billing/token-action-keys", nil, &out)
	return out, err
}

func (c *Client) ResolveEntitlement(ctx context.Context, opts learncontract.EntitlementResolveOptions) (*learncontract.EntitlementResolved, error) {
	var out learncontract.EntitlementResolved
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/learn-billing/resolve", opts, &out)
	if err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *Client) HasOfferAccess(ctx context.Context, profileID, offerID string) (bool, error) {
	var out struct {
		Held bool `json:"held"`
	}
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/learn-billing/offer-held", map[string]string{
		"profile_id": profileID,
		"offer_id":   offerID,
	}, &out)
	return out.Held, err
}

func (c *Client) AllowanceFor(ctx context.Context, opts learncontract.EntitlementResolveOptions, meterKey string, now time.Time) (learncontract.EntitlementAllowanceDTO, bool, error) {
	var out struct {
		Allowance learncontract.EntitlementAllowanceDTO `json:"allowance"`
		Known     bool                                  `json:"known"`
	}
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/learn-billing/allowance", map[string]any{
		"opts":      opts,
		"meter_key": meterKey,
		"now":       now.UTC().Format(time.RFC3339Nano),
	}, &out)
	return out.Allowance, out.Known, mapRemoteEntitlementErr(err)
}

func (c *Client) AllowanceOffered(ctx context.Context, opts learncontract.EntitlementResolveOptions, meterKey string) (bool, error) {
	var out struct {
		Offered bool `json:"offered"`
	}
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/learn-billing/allowance-offered", map[string]any{
		"opts":      opts,
		"meter_key": meterKey,
	}, &out)
	return out.Offered, mapRemoteEntitlementErr(err)
}

func (c *Client) SpendAllowance(ctx context.Context, opts learncontract.EntitlementResolveOptions, meterKey string, amount int, reason, spendRef string, now time.Time) (learncontract.EntitlementAllowanceDTO, bool, bool, error) {
	var out struct {
		Allowance learncontract.EntitlementAllowanceDTO `json:"allowance"`
		Allowed   bool                                  `json:"allowed"`
		Known     bool                                  `json:"known"`
	}
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/learn-billing/spend", map[string]any{
		"opts":      opts,
		"meter_key": meterKey,
		"amount":    amount,
		"reason":    reason,
		"spend_ref": spendRef,
		"now":       now.UTC().Format(time.RFC3339Nano),
	}, &out)
	return out.Allowance, out.Allowed, out.Known, mapRemoteEntitlementErr(err)
}

func (c *Client) MeteredBalance(ctx context.Context, ownerID, key string, limit int, now time.Time) (int, error) {
	var out struct {
		Balance int `json:"balance"`
	}
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/learn-billing/metered-balance", map[string]any{
		"owner_id": ownerID,
		"key":      key,
		"limit":    limit,
		"now":      now.UTC().Format(time.RFC3339Nano),
	}, &out)
	return out.Balance, err
}

func (c *Client) MeteredSpendWithReceipt(ctx context.Context, ownerID, key string, limit int, reason, ref string, now time.Time) (learncontract.EntitlementSpendReceiptDTO, error) {
	var out learncontract.EntitlementSpendReceiptDTO
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/learn-billing/metered-spend", map[string]any{
		"owner_id": ownerID,
		"key":      key,
		"limit":    limit,
		"reason":   reason,
		"ref":      ref,
		"now":      now.UTC().Format(time.RFC3339Nano),
	}, &out)
	return out, err
}

func (c *Client) MeterChargedAt(ctx context.Context, profileID, meterKey, reason, refID string) (time.Time, bool, error) {
	var out struct {
		ChargedAt time.Time `json:"charged_at"`
		OK        bool      `json:"ok"`
	}
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/learn-billing/meter-charged-at", map[string]string{
		"profile_id": profileID,
		"meter_key":  meterKey,
		"reason":     reason,
		"ref_id":     refID,
	}, &out)
	return out.ChargedAt, out.OK, err
}

func (c *Client) RefundMeter(ctx context.Context, profileID, meterKey string, amount int, reason, refID string) (int, error) {
	var out struct {
		Balance int `json:"balance"`
	}
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/learn-billing/refund", map[string]any{
		"profile_id": profileID,
		"meter_key":  meterKey,
		"amount":     amount,
		"reason":     reason,
		"ref_id":     refID,
	}, &out)
	return out.Balance, err
}

func (c *Client) TokenStateFor(ctx context.Context, opts learncontract.EntitlementResolveOptions) (learncontract.TokenStateDTO, error) {
	var out learncontract.TokenStateDTO
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/learn-billing/token-state", opts, &out)
	return out, err
}

func (c *Client) TokenWalletFor(ctx context.Context, opts learncontract.EntitlementResolveOptions) (learncontract.TokenWalletDTO, error) {
	var out learncontract.TokenWalletDTO
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/learn-billing/token-wallet", opts, &out)
	return out, err
}

func (c *Client) TokenUsageFor(ctx context.Context, profileID, periodRef string) (learncontract.TokenUsageDTO, error) {
	var out learncontract.TokenUsageDTO
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/learn-billing/token-usage", map[string]string{
		"profile_id": profileID,
		"period_ref": periodRef,
	}, &out)
	return out, err
}

func (c *Client) SpendForUnlock(ctx context.Context, opts learncontract.EntitlementResolveOptions, actionKey, targetID string, expectedCost *int) (learncontract.TokenSpendResultDTO, error) {
	var out struct {
		Result     learncontract.TokenSpendResultDTO `json:"result"`
		ErrTag     string                            `json:"err_tag,omitempty"`
		ErrMessage string                            `json:"err_message,omitempty"`
	}
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/learn-billing/token-spend-unlock", map[string]any{
		"opts":          opts,
		"action_key":    actionKey,
		"target_id":     targetID,
		"expected_cost": expectedCost,
	}, &out)
	if err != nil {
		var se *serviceclient.StatusError
		if errors.As(err, &se) && strings.TrimSpace(se.Code) != "" {
			return out.Result, &learncontract.StatusError{Status: se.Status, Code: se.Code, Message: se.Message}
		}
		return out.Result, err
	}
	if out.ErrTag != "" {
		return out.Result, &learncontract.StatusError{Status: learnTokenErrStatus(out.ErrTag), Code: out.ErrTag, Message: out.ErrMessage}
	}
	return out.Result, nil
}

func (c *Client) SpendForAction(ctx context.Context, opts learncontract.EntitlementResolveOptions, actionKey, usageRef string) (learncontract.TokenSpendResultDTO, error) {
	var out struct {
		Result     learncontract.TokenSpendResultDTO `json:"result"`
		ErrTag     string                            `json:"err_tag,omitempty"`
		ErrMessage string                            `json:"err_message,omitempty"`
	}
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/learn-billing/token-spend-action", map[string]any{
		"opts":       opts,
		"action_key": actionKey,
		"usage_ref":  usageRef,
	}, &out)
	if err != nil {
		var se *serviceclient.StatusError
		if errors.As(err, &se) && strings.TrimSpace(se.Code) != "" {
			return out.Result, &learncontract.StatusError{Status: se.Status, Code: se.Code, Message: se.Message}
		}
		return out.Result, err
	}
	if out.ErrTag != "" {
		return out.Result, &learncontract.StatusError{Status: learnTokenErrStatus(out.ErrTag), Code: out.ErrTag, Message: out.ErrMessage}
	}
	return out.Result, nil
}

func (c *Client) HasTokenUnlock(ctx context.Context, profileID, targetKind, targetID string) (bool, time.Time, error) {
	var out struct {
		Unlocked  bool      `json:"unlocked"`
		ExpiresAt time.Time `json:"expires_at,omitempty"`
	}
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/learn-billing/token-unlock-check", map[string]string{
		"profile_id":  profileID,
		"target_kind": targetKind,
		"target_id":   targetID,
	}, &out)
	return out.Unlocked, out.ExpiresAt, err
}

func (c *Client) ListTokenUnlocks(ctx context.Context, profileID string) ([]learncontract.TokenUnlockDTO, error) {
	var out []learncontract.TokenUnlockDTO
	_, err := c.rpc.DoJSON(ctx, http.MethodGet, "/api/internal/v1/learn-billing/token-unlocks/"+url.PathEscape(profileID), nil, &out)
	return out, err
}

func (c *Client) EnsureProblemPlanPaywall(ctx context.Context, problemID string) error {
	_, err := c.rpc.DoJSON(ctx, http.MethodPut, "/api/internal/v1/learn-billing/paywalls/problem/"+url.PathEscape(problemID), nil, nil)
	return err
}

func (c *Client) DeleteProblemPlanPaywall(ctx context.Context, problemID string) error {
	_, err := c.rpc.DoJSON(ctx, http.MethodDelete, "/api/internal/v1/learn-billing/paywalls/problem/"+url.PathEscape(problemID), nil, nil)
	return err
}

func (c *Client) ListCanceledProProfiles(ctx context.Context, before time.Time, heldIDs []string, limit int) ([]string, error) {
	var out []string
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/learn-billing/drip/canceled-pro", map[string]any{
		"before":   before.UTC().Format(time.RFC3339Nano),
		"held_ids": heldIDs,
		"limit":    limit,
	}, &out)
	return out, err
}

func (c *Client) ListQuotaExhaustedProfiles(ctx context.Context, now time.Time, heldIDs []string, limit int) ([]string, error) {
	var out []string
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/learn-billing/drip/quota-exhausted", map[string]any{
		"now":      now.UTC().Format(time.RFC3339Nano),
		"held_ids": heldIDs,
		"limit":    limit,
	}, &out)
	return out, err
}

func (c *Client) ListYearOfferProfileCandidates(ctx context.Context, now time.Time, held []string, limit int) ([]learncontract.DripProfile, error) {
	var out []learncontract.DripProfile
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/learn-billing/drip/year-offer-candidates", map[string]any{
		"now":   now.UTC().Format(time.RFC3339Nano),
		"held":  held,
		"limit": limit,
	}, &out)
	return out, err
}

func (c *Client) GetSiteConfigValue(ctx context.Context, key string) ([]byte, bool, error) {
	var out struct {
		Value json.RawMessage `json:"value"`
		Found bool            `json:"found"`
	}
	status, err := c.rpc.DoJSON(ctx, http.MethodGet, "/api/internal/v1/learn-billing/site-config/"+url.PathEscape(key), nil, &out)
	if status == http.StatusNotFound {
		return nil, false, nil
	}
	return out.Value, out.Found, err
}

func (c *Client) IdentitySummariesByIDs(ctx context.Context, ids []string) (map[string]learncontract.IdentitySummaryDTO, error) {
	var out map[string]learncontract.IdentitySummaryDTO
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/learn-billing/profiles/identity-summaries", map[string]any{
		"ids": ids,
	}, &out)
	return out, err
}

func (c *Client) ProfileAnonymousStatus(ctx context.Context, id string) (bool, bool, error) {
	var out struct {
		Exists      bool `json:"exists"`
		IsAnonymous bool `json:"is_anonymous"`
	}
	status, err := c.rpc.DoJSON(ctx, http.MethodGet, "/api/internal/v1/learn-billing/profiles/"+url.PathEscape(id)+"/anonymous-status", nil, &out)
	if status == http.StatusNotFound {
		return false, false, nil
	}
	return out.Exists, out.IsAnonymous, err
}

func (c *Client) MLProfileRowsByIDs(ctx context.Context, ids []string) (map[string]learncontract.MLProfile, error) {
	var out map[string]learncontract.MLProfile
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/learn-billing/profiles/ml-rows", map[string]any{
		"ids": ids,
	}, &out)
	return out, err
}

func (c *Client) MLRecentCreatedProfiles(ctx context.Context, since, asOf time.Time) (map[string]time.Time, error) {
	var out map[string]time.Time
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/learn-billing/profiles/ml-recent", map[string]string{
		"since": since.UTC().Format(time.RFC3339Nano),
		"as_of": asOf.UTC().Format(time.RFC3339Nano),
	}, &out)
	return out, err
}

func (c *Client) MLDailySignupCounts(ctx context.Context, from, to time.Time) (map[string]float64, error) {
	q := url.Values{
		"from": {from.UTC().Format(time.RFC3339Nano)},
		"to":   {to.UTC().Format(time.RFC3339Nano)},
	}
	var out map[string]float64
	_, err := c.rpc.DoJSON(ctx, http.MethodGet, "/api/internal/v1/learn-billing/profiles/ml-signups?"+q.Encode(), nil, &out)
	return out, err
}

func learnTokenErrStatus(tag string) int {
	switch tag {
	case "insufficient_tokens":
		return http.StatusPaymentRequired
	case "token_action_unknown":
		return http.StatusNotFound
	case "token_action_not_unlock", "token_action_not_usage", "token_expected_cost_invalid":
		return http.StatusBadRequest
	case "token_price_changed", "token_unlock_revoked":
		return http.StatusConflict
	default:
		return http.StatusConflict
	}
}

func mapRemoteEntitlementErr(err error) error {
	if err == nil {
		return nil
	}
	var se *serviceclient.StatusError
	if errors.As(err, &se) && se.Code == "allowance_unavailable" {
		return ErrRemoteEntitlementUnavailable
	}
	return err
}

var _ learncontract.BillingEntitlementPort = (*Client)(nil)
