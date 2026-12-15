package admin

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"regexp"
	"slices"
	"sort"
	"strings"
	"time"
	"unicode/utf8"

	billing "github.com/LinearBits/linear-bits/internal/platform/billingkit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/jackc/pgx/v5"
)

// Growth: promo codes ("first month free, card required").
//
// The owner mints codes here; the learner side (preview, checkout, webhook
// redemption tracking) lives in internal/billing/promo.go. Owner-only like Free
// Access: a code hands out paid time to anyone who has it, which is the tier
// that grants access, not the tier that operates accounts. Every write is
// audited in the transaction that makes it.

const (
	auditPromoCreate   = "growth.promo_create"
	auditPromoUpdate   = "growth.promo_update"
	auditPromoArchive  = "growth.promo_archive"
	auditPromoRestore  = "growth.promo_restore"
	promoAuditResource = "promo_codes"

	promoCodeGenLen      = 6
	promoCodeGenAttempts = 5
	// promoCodeAlphabet leaves out 0/O and 1/I so a code read aloud survives.
	promoCodeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

	promoDescriptionMax   = 500
	promoCampaignMax      = 80
	promoMaxPlans         = 10
	promoMaxRedemptionCap = 1_000_000
	// promoListCap bounds the codes one list request derives status for. Codes
	// are operator-minted, so this is far past any real ledger.
	promoListCap = 5000
)

var (
	promoPlanIDPattern = regexp.MustCompile(`^[a-z0-9][a-z0-9_-]{0,39}$`)
	promoIntervals     = []string{"week", "month", "year"}
	promoListStatuses  = map[string]bool{
		"live": true, "scheduled": true, "expired": true, "exhausted": true,
		"inactive": true, "archived": true,
	}

	errPromoNotFound     = errors.New("promo code not found")
	errPromoCodeExists   = errors.New("promo code exists")
	errPromoUnknownPlans = errors.New("unknown plan ids")
)

func (h *Handler) registerGrowthPromoRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/growth/promo-codes", h.handleListPromoCodes)
	mux.HandleFunc("POST /api/admin/growth/promo-codes", h.handleCreatePromoCode)
	mux.HandleFunc("PATCH /api/admin/growth/promo-codes/{id}", h.handlePatchPromoCode)
	mux.HandleFunc("POST /api/admin/growth/promo-codes/{id}/archive", h.handleArchivePromoCode)
	mux.HandleFunc("POST /api/admin/growth/promo-codes/{id}/restore", h.handleRestorePromoCode)
	mux.HandleFunc("GET /api/admin/growth/promo-codes/{id}/redemptions", h.handleListPromoRedemptions)
	mux.HandleFunc("GET /api/admin/growth/promo-codes/overview", h.handlePromoOverview)
}

// promoCodeSpec is a code's editable terms, fully resolved.
type promoCodeSpec struct {
	Code             string     `json:"code"`
	Description      string     `json:"description"`
	TrialDays        int        `json:"trial_days"`
	PlanIDs          []string   `json:"plan_ids"`
	Intervals        []string   `json:"intervals"`
	NewCustomersOnly bool       `json:"new_customers_only"`
	MaxRedemptions   *int       `json:"max_redemptions"`
	PerCustomerLimit int        `json:"per_customer_limit"`
	StartsAt         *time.Time `json:"starts_at"`
	ExpiresAt        *time.Time `json:"expires_at"`
	Active           bool       `json:"active"`
	Campaign         *string    `json:"campaign"`
}

func defaultPromoCodeSpec() promoCodeSpec {
	return promoCodeSpec{
		PlanIDs:          []string{"pro"},
		Intervals:        []string{"month", "year"},
		NewCustomersOnly: true,
		PerCustomerLimit: 1,
		Active:           true,
	}
}

// applyPromoCodeInput lays the keys present in a request body over spec. A key
// that is absent leaves the field alone; an explicit null clears a nullable
// field. Unknown keys are ignored so a client may send a whole PromoCode back.
func applyPromoCodeInput(spec *promoCodeSpec, raw map[string]json.RawMessage, creating bool) error {
	field := func(key string, dst any) (bool, error) {
		v, ok := raw[key]
		if !ok {
			return false, nil
		}
		if err := json.Unmarshal(v, dst); err != nil {
			return true, fmt.Errorf("%s has the wrong type", key)
		}
		return true, nil
	}
	isNull := func(key string) bool {
		v, ok := raw[key]
		return ok && strings.TrimSpace(string(v)) == "null"
	}

	if _, ok := raw["code"]; ok && !isNull("code") {
		var code string
		if _, err := field("code", &code); err != nil {
			return err
		}
		code = strings.ToUpper(strings.TrimSpace(code))
		switch {
		case creating:
			spec.Code = code
		case code != spec.Code:
			return errors.New("code cannot be changed; archive this code and create a new one")
		}
	}
	if !isNull("description") {
		if _, err := field("description", &spec.Description); err != nil {
			return err
		}
	}
	if ok, err := field("trial_days", &spec.TrialDays); err != nil {
		return err
	} else if !ok && creating {
		return errors.New("trial_days is required")
	}
	if !isNull("plan_ids") {
		if _, err := field("plan_ids", &spec.PlanIDs); err != nil {
			return err
		}
	}
	if !isNull("intervals") {
		if _, err := field("intervals", &spec.Intervals); err != nil {
			return err
		}
	}
	if !isNull("new_customers_only") {
		if _, err := field("new_customers_only", &spec.NewCustomersOnly); err != nil {
			return err
		}
	}
	if isNull("max_redemptions") {
		spec.MaxRedemptions = nil
	} else if _, err := field("max_redemptions", &spec.MaxRedemptions); err != nil {
		return err
	}
	if !isNull("per_customer_limit") {
		if _, err := field("per_customer_limit", &spec.PerCustomerLimit); err != nil {
			return err
		}
	}
	for _, t := range []struct {
		key string
		dst **time.Time
	}{{"starts_at", &spec.StartsAt}, {"expires_at", &spec.ExpiresAt}} {
		if _, ok := raw[t.key]; !ok {
			continue
		}
		var s *string
		if _, err := field(t.key, &s); err != nil {
			return err
		}
		if s == nil || strings.TrimSpace(*s) == "" {
			*t.dst = nil
			continue
		}
		parsed, err := time.Parse(time.RFC3339, strings.TrimSpace(*s))
		if err != nil {
			return fmt.Errorf("%s must be an RFC 3339 timestamp", t.key)
		}
		parsed = parsed.UTC()
		*t.dst = &parsed
	}
	if !isNull("active") {
		if _, err := field("active", &spec.Active); err != nil {
			return err
		}
	}
	if isNull("campaign") {
		spec.Campaign = nil
	} else if _, err := field("campaign", &spec.Campaign); err != nil {
		return err
	}
	return nil
}

// normalizePromoCodeSpec validates spec and puts it in stored form.
func normalizePromoCodeSpec(spec *promoCodeSpec) error {
	if spec.Code != "" {
		code, ok := billing.NormalizePromoCode(spec.Code)
		if !ok {
			return errors.New("code must be 3-32 characters: letters, digits, - or _, starting with a letter or digit")
		}
		spec.Code = code
	}
	spec.Description = strings.TrimSpace(spec.Description)
	if utf8.RuneCountInString(spec.Description) > promoDescriptionMax {
		return fmt.Errorf("description must be at most %d characters", promoDescriptionMax)
	}
	if spec.TrialDays < 1 || spec.TrialDays > 365 {
		return errors.New("trial_days must be between 1 and 365")
	}
	plans := make([]string, 0, len(spec.PlanIDs))
	for _, id := range spec.PlanIDs {
		id = strings.ToLower(strings.TrimSpace(id))
		if !promoPlanIDPattern.MatchString(id) || id == "free" {
			return fmt.Errorf("plan id %q is not a paid plan", id)
		}
		if !slices.Contains(plans, id) {
			plans = append(plans, id)
		}
	}
	if len(plans) == 0 || len(plans) > promoMaxPlans {
		return fmt.Errorf("plan_ids must name 1 to %d plans", promoMaxPlans)
	}
	spec.PlanIDs = plans
	intervals := make([]string, 0, len(spec.Intervals))
	for _, iv := range spec.Intervals {
		iv = strings.ToLower(strings.TrimSpace(iv))
		if !slices.Contains(promoIntervals, iv) {
			return errors.New("intervals must be week, month, or year")
		}
		if !slices.Contains(intervals, iv) {
			intervals = append(intervals, iv)
		}
	}
	if len(intervals) == 0 {
		return errors.New("intervals must name at least one billing cycle")
	}
	// Stored in cycle order so a diff in the audit log reads as a change.
	sort.Slice(intervals, func(i, j int) bool {
		return slices.Index(promoIntervals, intervals[i]) < slices.Index(promoIntervals, intervals[j])
	})
	spec.Intervals = intervals
	if spec.MaxRedemptions != nil && (*spec.MaxRedemptions < 1 || *spec.MaxRedemptions > promoMaxRedemptionCap) {
		return fmt.Errorf("max_redemptions must be empty or between 1 and %d", promoMaxRedemptionCap)
	}
	if spec.PerCustomerLimit < 1 || spec.PerCustomerLimit > 10 {
		return errors.New("per_customer_limit must be between 1 and 10")
	}
	if spec.StartsAt != nil && spec.ExpiresAt != nil && !spec.ExpiresAt.After(*spec.StartsAt) {
		return errors.New("expires_at must be after starts_at")
	}
	if spec.Campaign != nil {
		c := strings.TrimSpace(*spec.Campaign)
		if c == "" {
			spec.Campaign = nil
		} else if utf8.RuneCountInString(c) > promoCampaignMax {
			return fmt.Errorf("campaign must be at most %d characters", promoCampaignMax)
		} else {
			spec.Campaign = &c
		}
	}
	return nil
}

// newPromoCode draws a readable code whose prefix says what it gives, e.g.
// MONTH-7KQ2XP.
func newPromoCode(trialDays int) (string, error) {
	prefix := "TRIAL"
	switch {
	case trialDays >= 28 && trialDays <= 31:
		prefix = "MONTH"
	case trialDays == 7:
		prefix = "WEEK"
	case trialDays == 14:
		prefix = "2WEEKS"
	case trialDays >= 365:
		prefix = "YEAR"
	}
	buf := make([]byte, promoCodeGenLen)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	out := make([]byte, promoCodeGenLen)
	for i, b := range buf {
		out[i] = promoCodeAlphabet[int(b)%len(promoCodeAlphabet)]
	}
	return prefix + "-" + string(out), nil
}

// promoStats is a code's redemption funnel.
type promoStats struct {
	Started   int `json:"started"`
	Trialing  int `json:"trialing"`
	Converted int `json:"converted"`
	Canceled  int `json:"canceled"`
	Expired   int `json:"expired"`
	// Redeemed is trialing + converted + canceled: Checkouts that completed.
	Redeemed int `json:"redeemed"`
	// ConversionRate is converted / (converted + canceled); null until a trial
	// has ended either way.
	ConversionRate *float64 `json:"conversion_rate"`
}

func newPromoStats(started, trialing, converted, canceled, expired int) promoStats {
	s := promoStats{
		Started: started, Trialing: trialing, Converted: converted, Canceled: canceled, Expired: expired,
		Redeemed: trialing + converted + canceled,
	}
	if settled := converted + canceled; settled > 0 {
		rate := float64(converted) / float64(settled)
		s.ConversionRate = &rate
	}
	return s
}

// promoCodeStatus derives what the console shows. Ordered so the reason an
// operator can act on wins: archived and switched-off codes first, then the
// schedule, then capacity.
func promoCodeStatus(archived, active bool, startsAt, expiresAt *time.Time, maxRedemptions *int, held int, now time.Time) string {
	switch {
	case archived:
		return "archived"
	case !active:
		return "inactive"
	case startsAt != nil && now.Before(*startsAt):
		return "scheduled"
	case expiresAt != nil && !now.Before(*expiresAt):
		return "expired"
	case maxRedemptions != nil && held >= *maxRedemptions:
		return "exhausted"
	default:
		return "live"
	}
}

// promoCodeRow is the PromoCode the console reads.
type promoCodeRow struct {
	ID               string     `json:"id"`
	Code             string     `json:"code"`
	Description      string     `json:"description"`
	TrialDays        int        `json:"trial_days"`
	PlanIDs          []string   `json:"plan_ids"`
	Intervals        []string   `json:"intervals"`
	NewCustomersOnly bool       `json:"new_customers_only"`
	MaxRedemptions   *int       `json:"max_redemptions"`
	PerCustomerLimit int        `json:"per_customer_limit"`
	StartsAt         *string    `json:"starts_at"`
	ExpiresAt        *string    `json:"expires_at"`
	Active           bool       `json:"active"`
	Campaign         *string    `json:"campaign"`
	CreatedAt        string     `json:"created_at"`
	UpdatedAt        string     `json:"updated_at"`
	ArchivedAt       *string    `json:"archived_at"`
	CreatedByEmail   *string    `json:"created_by_email"`
	Status           string     `json:"status"`
	Stats            promoStats `json:"stats"`
	SharePath        string     `json:"share_path"`
}

func rfc3339Ptr(t *time.Time) *string {
	if t == nil {
		return nil
	}
	s := t.UTC().Format(time.RFC3339)
	return &s
}

// promoCodeSelect reads codes with their funnel counts. held mirrors
// billing's capacity rule: settled redemptions plus profiles holding a
// started one younger than 24 h.
const promoCodeSelect = `
select c.id::text, c.code, c.description, c.trial_days, c.plan_ids, c.intervals,
       c.new_customers_only, c.max_redemptions, c.per_customer_limit, c.starts_at,
       c.expires_at, c.active, c.campaign, c.created_at, c.updated_at, c.archived_at,
       nullif(p.email, ''),
       coalesce(s.started, 0), coalesce(s.trialing, 0), coalesce(s.converted, 0),
       coalesce(s.canceled, 0), coalesce(s.expired, 0), coalesce(s.held, 0)
from billing.promo_codes c
left join public.profiles p on p.id = c.created_by_profile_id
left join lateral (
  select
    count(*) filter (where r.status = 'started' and r.started_at > now() - interval '24 hours')::int as started,
    count(*) filter (where r.status = 'trialing')::int as trialing,
    count(*) filter (where r.status = 'converted')::int as converted,
    count(*) filter (where r.status = 'canceled')::int as canceled,
    count(*) filter (where r.status = 'expired'
      or (r.status = 'started' and r.started_at <= now() - interval '24 hours'))::int as expired,
    (count(*) filter (where r.status in ('trialing', 'converted', 'canceled'))
      + count(distinct r.profile_id) filter (
          where r.status = 'started' and r.started_at > now() - interval '24 hours'
            -- Same rule as checkout (billing.promoUsageSQL): a leftover
            -- Checkout beside a trial that profile holds is not a second slot.
            and not exists (
              select 1 from billing.promo_redemptions s2
              where s2.promo_code_id = r.promo_code_id and s2.profile_id = r.profile_id
                and s2.status in ('trialing', 'converted', 'canceled'))))::int as held
  from billing.promo_redemptions r
  where r.promo_code_id = c.id
) s on true`

func scanPromoCodeRow(row pgx.Row, now time.Time) (promoCodeRow, error) {
	var (
		out                                                   promoCodeRow
		startsAt, expiresAt, archivedAt                       *time.Time
		createdAt, updatedAt                                  time.Time
		started, trialing, converted, canceled, expired, held int
	)
	if err := row.Scan(&out.ID, &out.Code, &out.Description, &out.TrialDays, &out.PlanIDs, &out.Intervals,
		&out.NewCustomersOnly, &out.MaxRedemptions, &out.PerCustomerLimit, &startsAt, &expiresAt,
		&out.Active, &out.Campaign, &createdAt, &updatedAt, &archivedAt, &out.CreatedByEmail,
		&started, &trialing, &converted, &canceled, &expired, &held); err != nil {
		return out, err
	}
	if out.PlanIDs == nil {
		out.PlanIDs = []string{}
	}
	if out.Intervals == nil {
		out.Intervals = []string{}
	}
	out.StartsAt, out.ExpiresAt, out.ArchivedAt = rfc3339Ptr(startsAt), rfc3339Ptr(expiresAt), rfc3339Ptr(archivedAt)
	out.CreatedAt = createdAt.UTC().Format(time.RFC3339)
	out.UpdatedAt = updatedAt.UTC().Format(time.RFC3339)
	out.Status = promoCodeStatus(archivedAt != nil, out.Active, startsAt, expiresAt, out.MaxRedemptions, held, now)
	out.Stats = newPromoStats(started, trialing, converted, canceled, expired)
	out.SharePath = billing.PromoSharePath(out.Code)
	return out, nil
}

func (h *Handler) loadPromoCode(ctx context.Context, q compRowQueryer, id string) (promoCodeRow, error) {
	row, err := scanPromoCodeRow(q.QueryRow(ctx, promoCodeSelect+` where c.id = $1::uuid`, id), time.Now().UTC())
	if database.IsNoRows(err) {
		return row, errPromoNotFound
	}
	return row, err
}

// promoListWindow is parsePagination, except that a request naming no window
// gets the whole (capped) list: the contract's list has no paging of its own.
func promoListWindow(r *http.Request) (int, int) {
	q := r.URL.Query()
	if q.Get("_start") == "" && q.Get("_end") == "" {
		return 0, promoListCap
	}
	return parsePagination(r)
}

// decodePromoCodeBody reads a JSON object body into its raw keys.
func decodePromoCodeBody(w http.ResponseWriter, r *http.Request) (map[string]json.RawMessage, bool) {
	var raw map[string]json.RawMessage
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16<<10)).Decode(&raw); err != nil || raw == nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return nil, false
	}
	return raw, true
}

// requirePromoPlans refuses plan ids the catalog does not know.
func requirePromoPlans(ctx context.Context, tx pgx.Tx, planIDs []string) error {
	var known []string
	if err := tx.QueryRow(ctx,
		`select coalesce(array_agg(id), '{}') from billing.plans where id = any($1::text[])`, planIDs,
	).Scan(&known); err != nil {
		return err
	}
	for _, id := range planIDs {
		if !slices.Contains(known, id) {
			return fmt.Errorf("%w: %s", errPromoUnknownPlans, id)
		}
	}
	return nil
}

func promoSpecJSON(spec promoCodeSpec) json.RawMessage {
	b, err := json.Marshal(spec)
	if err != nil {
		return nil
	}
	return b
}

func promoTrialLabel(days int) string {
	if days == 1 {
		return "1-day trial"
	}
	return fmt.Sprintf("%d-day trial", days)
}
