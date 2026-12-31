// Package httpport provides serviceauth-signed HTTP clients for Linear Learn <->
// Core Platform integration across isolated databases.
package httpport

import (
	"context"
	"errors"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/aispend"
	"github.com/LinearBits/linear-bits/shared/learncontract"
	"github.com/LinearBits/linear-bits/shared/logging"
	"github.com/LinearBits/linear-bits/shared/serviceauth"
	"github.com/LinearBits/linear-bits/shared/serviceclient"
)

// Client calls Core Platform `/api/internal/v1/*` endpoints on behalf of
// standalone Linear Learn, and implements aispend's remote ledger contracts.
type Client struct {
	rpc *serviceclient.Client
}

// Config configures a standalone Learn -> Core Platform HTTP client.
type Config struct {
	BaseURL    string
	Signer     *serviceauth.Signer
	Audience   string
	HTTPClient *http.Client
}

// NewClient constructs a Learn -> Core Platform HTTP port client.
func NewClient(cfg Config) (*Client, error) {
	aud := cfg.Audience
	if aud == "" {
		aud = "linear-core"
	}
	rpc, err := serviceclient.New(serviceclient.Config{
		BaseURL:    cfg.BaseURL,
		Signer:     cfg.Signer,
		Audience:   aud,
		Scope:      logging.ScopeLearn,
		Name:       "learn_httpport",
		HTTPClient: cfg.HTTPClient,
	})
	if err != nil {
		return nil, err
	}
	return &Client{rpc: rpc}, nil
}

// ResolveSession validates a browser session cookie against Core Platform.
func (c *Client) ResolveSession(ctx context.Context, cookieHeader string) (*learncontract.SessionIdentity, int, string, error) {
	var out learncontract.SessionIdentity
	status, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/auth/resolve-session", map[string]string{
		"cookie": cookieHeader,
	}, &out)
	if status == http.StatusUnauthorized || status == http.StatusNotFound {
		return nil, http.StatusUnauthorized, "unauthorized", nil
	}
	if status == http.StatusForbidden {
		msg := "forbidden"
		var se *serviceclient.StatusError
		if errors.As(err, &se) && strings.TrimSpace(se.Message) != "" {
			msg = strings.TrimSpace(se.Message)
		}
		return nil, http.StatusForbidden, msg, nil
	}
	if err != nil {
		return nil, status, "session lookup failed", err
	}
	out.ProfileID = strings.TrimSpace(out.ProfileID)
	if out.ProfileID == "" {
		return nil, http.StatusUnauthorized, "unauthorized", nil
	}
	return &out, 0, "", nil
}

func (c *Client) NonAnonymousProfileExists(ctx context.Context, id string) (bool, error) {
	var out struct {
		Exists bool `json:"exists"`
	}
	status, err := c.rpc.DoJSON(ctx, http.MethodGet, "/api/internal/v1/profiles/"+url.PathEscape(id)+"/exists", nil, &out)
	if status == http.StatusNotFound {
		return false, nil
	}
	return out.Exists, err
}

func (c *Client) EligibleEducator(ctx context.Context, educatorID string) (learncontract.CoachingProfile, bool, error) {
	var out struct {
		Profile learncontract.CoachingProfile `json:"profile"`
		Found   bool                          `json:"found"`
	}
	status, err := c.rpc.DoJSON(ctx, http.MethodGet, "/api/internal/v1/coaching/educators/"+url.PathEscape(educatorID), nil, &out)
	if status == http.StatusNotFound {
		return learncontract.CoachingProfile{}, false, nil
	}
	return out.Profile, out.Found, err
}

func (c *Client) ListEligibleEducators(ctx context.Context, learnerID string, limit int) ([]learncontract.CoachingProfile, error) {
	q := url.Values{"learner_id": {learnerID}, "limit": {strconv.Itoa(limit)}}
	var out []learncontract.CoachingProfile
	_, err := c.rpc.DoJSON(ctx, http.MethodGet, "/api/internal/v1/coaching/educators?"+q.Encode(), nil, &out)
	return out, err
}

func (c *Client) CoachingProfilesByIDs(ctx context.Context, ids []string) (map[string]learncontract.CoachingProfile, error) {
	var out map[string]learncontract.CoachingProfile
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/coaching/profiles", map[string]any{"ids": ids}, &out)
	return out, err
}

func (c *Client) WalletProfileByID(ctx context.Context, id string) (*learncontract.WalletProfile, error) {
	var out learncontract.WalletProfile
	status, err := c.rpc.DoJSON(ctx, http.MethodGet, "/api/internal/v1/profiles/"+url.PathEscape(id)+"/wallet", nil, &out)
	if status == http.StatusNotFound {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *Client) OrbitProfilesByIDs(ctx context.Context, ids []string) (map[string]learncontract.OrbitProfile, error) {
	var out map[string]learncontract.OrbitProfile
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/profiles/orbit", map[string]any{"ids": ids}, &out)
	return out, err
}

func (c *Client) PublicHolderByID(ctx context.Context, id string) (*learncontract.HolderProfile, error) {
	var out learncontract.HolderProfile
	status, err := c.rpc.DoJSON(ctx, http.MethodGet, "/api/internal/v1/profiles/"+url.PathEscape(id)+"/holder", nil, &out)
	if status == http.StatusNotFound {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *Client) HolderSummariesByIDs(ctx context.Context, ids []string) (map[string]learncontract.HolderProfile, error) {
	var out map[string]learncontract.HolderProfile
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/profiles/holders", map[string]any{"ids": ids}, &out)
	return out, err
}

func (c *Client) MatchingProfileIDs(ctx context.Context, query string, limit int) ([]string, error) {
	q := url.Values{"q": {query}, "limit": {strconv.Itoa(limit)}}
	var out []string
	_, err := c.rpc.DoJSON(ctx, http.MethodGet, "/api/internal/v1/profiles/search?"+q.Encode(), nil, &out)
	return out, err
}

func (c *Client) DripProfilesByIDs(ctx context.Context, ids []string) (map[string]learncontract.DripProfile, error) {
	var out map[string]learncontract.DripProfile
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/profiles/drip", map[string]any{"ids": ids}, &out)
	return out, err
}

func (c *Client) ActiveProfilePaidStatus(ctx context.Context, ids []string, now time.Time) (map[string]bool, error) {
	var out map[string]bool
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/billing/paid-status", map[string]any{
		"ids": ids, "as_of": now.UTC().Format(time.RFC3339),
	}, &out)
	return out, err
}

func (c *Client) ActiveRecipientEmailsByIDs(ctx context.Context, ids []string) (map[string]string, error) {
	var out map[string]string
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/profiles/recipient-emails", map[string]any{"ids": ids}, &out)
	return out, err
}

func (c *Client) ReviewDigestViewerByID(ctx context.Context, profileID string, now time.Time) (learncontract.DigestViewer, error) {
	var out learncontract.DigestViewer
	q := url.Values{"as_of": {now.UTC().Format(time.RFC3339)}}
	_, err := c.rpc.DoJSON(ctx, http.MethodGet, "/api/internal/v1/profiles/"+url.PathEscape(profileID)+"/digest-viewer?"+q.Encode(), nil, &out)
	return out, err
}

func (c *Client) HasVerifiedEmailIdentity(ctx context.Context, profileID, email string) (bool, error) {
	var out struct {
		Verified bool `json:"verified"`
	}
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/auth/verified-email", map[string]string{
		"profile_id": profileID,
		"email":      email,
	}, &out)
	return out.Verified, err
}

func (c *Client) VerifiedEmailIdentityProfileIDs(ctx context.Context, emailsByProfile map[string]string) (map[string]bool, error) {
	var out map[string]bool
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/auth/verified-emails", map[string]any{
		"emails_by_profile": emailsByProfile,
	}, &out)
	return out, err
}

func (c *Client) FreeAccessConfigMatches(ctx context.Context, guestTasteCount int) (bool, error) {
	var out struct {
		Matches bool `json:"matches"`
	}
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/auth/free-access-check", map[string]int{
		"guest_taste_count": guestTasteCount,
	}, &out)
	return out.Matches, err
}

func (c *Client) PaywalledRefs(ctx context.Context, itemIDs, topicIDs, courseIDs, problemIDs []string) (map[string]bool, error) {
	var out map[string]bool
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/billing/grant-checks", map[string]any{
		"item_ids": itemIDs, "topic_ids": topicIDs, "course_ids": courseIDs, "problem_ids": problemIDs,
	}, &out)
	return out, err
}

func (c *Client) MLAccountBillingSignals(ctx context.Context, profileIDs []string, asOf time.Time) (map[string]learncontract.BillingMLSignal, error) {
	var out map[string]learncontract.BillingMLSignal
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/billing/signals", map[string]any{
		"profile_ids": profileIDs, "as_of": asOf.UTC().Format(time.RFC3339),
	}, &out)
	return out, err
}

func (c *Client) MLPayingCohortCandidateIDs(ctx context.Context, asOf time.Time, limit int) ([]string, error) {
	q := url.Values{"as_of": {asOf.UTC().Format(time.RFC3339)}, "limit": {strconv.Itoa(limit)}}
	var out []string
	_, err := c.rpc.DoJSON(ctx, http.MethodGet, "/api/internal/v1/billing/paying-candidates?"+q.Encode(), nil, &out)
	return out, err
}

func (c *Client) DailyProductFeedbackCounts(ctx context.Context, from, to time.Time) (map[string]float64, error) {
	q := url.Values{"from": {from.UTC().Format(time.RFC3339)}, "to": {to.UTC().Format(time.RFC3339)}}
	var out map[string]float64
	_, err := c.rpc.DoJSON(ctx, http.MethodGet, "/api/internal/v1/feedback/metrics?"+q.Encode(), nil, &out)
	return out, err
}

func (c *Client) ProductFeedbackCountsByProfiles(ctx context.Context, profileIDs []string, since, asOf time.Time) (map[string]int, error) {
	var out map[string]int
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/feedback/metrics/profiles", map[string]any{
		"profile_ids": profileIDs, "since": since.UTC().Format(time.RFC3339), "as_of": asOf.UTC().Format(time.RFC3339),
	}, &out)
	return out, err
}

func (c *Client) DailyClientErrorCounts(ctx context.Context, from, to time.Time) (map[string]float64, error) {
	q := url.Values{"from": {from.UTC().Format(time.RFC3339)}, "to": {to.UTC().Format(time.RFC3339)}}
	var out map[string]float64
	_, err := c.rpc.DoJSON(ctx, http.MethodGet, "/api/internal/v1/client-errors/metrics?"+q.Encode(), nil, &out)
	return out, err
}

func (c *Client) GetSessionForAttest(ctx context.Context, id string) (*learncontract.InterviewEvidence, error) {
	var out learncontract.InterviewEvidence
	status, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/interviews/evidence", map[string]string{
		"op": "session", "id": id,
	}, &out)
	if status == http.StatusNotFound {
		return nil, nil
	}
	return &out, err
}

func (c *Client) ListApprovedParticipantIDs(ctx context.Context, sessionID string) ([]string, error) {
	var out []string
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/interviews/evidence", map[string]string{
		"op": "participants", "id": sessionID,
	}, &out)
	return out, err
}

func (c *Client) ResolveBYOKProvider(ctx context.Context, profileID, feature, preferredProvider string) (learncontract.AIProviderCredential, bool, error) {
	var out struct {
		Credential learncontract.AIProviderCredential `json:"credential"`
		Configured bool                               `json:"configured"`
	}
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/ai/byok-resolve", map[string]string{
		"profile_id": profileID,
		"feature":    feature,
		"provider":   preferredProvider,
	}, &out)
	return out.Credential, out.Configured, err
}

// ReserveAccountReservation reserves daily AI spend on Core Platform for Learn features.
func (c *Client) ReserveAccountReservation(ctx context.Context, account string, day time.Time, cost float64, ceiling int64) (string, error) {
	var out struct {
		ID string `json:"id"`
	}
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/ai/reserve-spend", map[string]any{
		"op": "reserve", "account": account, "day": day.UTC().Format(time.RFC3339), "cost": cost, "ceiling": ceiling,
	}, &out)
	if err != nil {
		var se *serviceclient.StatusError
		if errors.As(err, &se) && se.Code == "account_daily_ceiling" {
			return "", aispend.ErrAccountDailyCeiling
		}
		return "", err
	}
	return out.ID, nil
}

// SettleAccountReservation settles a prior AI spend reservation in Core Platform.
func (c *Client) SettleAccountReservation(ctx context.Context, id string, cost float64, known bool) error {
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/ai/reserve-spend", map[string]any{
		"op": "settle", "id": id, "cost": cost, "known": known,
	}, nil)
	return err
}

// SendNotification persists and dispatches a member notification via Core Platform.
func (c *Client) SendNotification(ctx context.Context, in learncontract.NotificationInput) error {
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/notifications", in, nil)
	return err
}

// RecordAudit writes an administrative/compliance audit entry to Core Platform.
func (c *Client) RecordAudit(ctx context.Context, entry learncontract.AuditEntry) error {
	_, err := c.rpc.DoJSON(ctx, http.MethodPost, "/api/internal/v1/audit", entry, nil)
	return err
}

var (
	_ learncontract.CorePort                   = (*Client)(nil)
	_ aispend.IdempotentAccountReservationLedger = (*Client)(nil)
)
