package reminders

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type engagementEmailPreferences struct {
	ProductUpdates    bool   `json:"productUpdates"`
	ProgressSummary   bool   `json:"progressSummary"`
	Timezone          string `json:"timezone"`
	ProgressAvailable bool   `json:"progressAvailable"`
}

type engagementEmailInput struct {
	ProductUpdates  *bool  `json:"productUpdates"`
	ProgressSummary *bool  `json:"progressSummary"`
	Timezone        string `json:"timezone"`
}

type EngagementEmailHandler struct {
	pool              *pgxpool.Pool
	auth              Authenticator
	progressAvailable bool
}

func NewEngagementEmailHandler(pool *pgxpool.Pool, auth Authenticator, progressAvailable bool) *EngagementEmailHandler {
	return &EngagementEmailHandler{pool: pool, auth: auth, progressAvailable: progressAvailable}
}

func (h *EngagementEmailHandler) Register(mux httproute.Router) {
	mux.HandleFunc("GET /api/learning-email/preferences", h.handleGet)
	mux.HandleFunc("PUT /api/learning-email/preferences", h.handlePut)
	mux.HandleFunc("GET "+notificationemail.EngagementUnsubscribePath, func(w http.ResponseWriter, r *http.Request) {
		serveUnsubscribePage(w, r, engagementUnsubscribeCopy)
	})
	mux.HandleFunc("POST "+notificationemail.EngagementUnsubscribePath, func(w http.ResponseWriter, r *http.Request) {
		serveUnsubscribe(w, r, engagementUnsubscribeCopy, h.optOutByToken)
	})
}

var engagementUnsubscribeCopy = unsubscribeCopy{
	Eyebrow:           "Optional learning emails",
	Action:            notificationemail.EngagementUnsubscribePath,
	Button:            "Stop optional learning emails",
	Assurance:         "This stops product updates and weekly progress summaries. Account, billing, and security mail is unaffected.",
	IncompleteHeading: "This email link is incomplete",
	IncompleteMessage: "Open the full link from your email.",
	ConfirmHeading:    "Stop optional learning emails?",
	ConfirmMessage:    "Product updates and progress summaries will stop. Your saved progress is unchanged.",
	FailHeading:       "We couldn't update your email settings",
	FailMessage:       "Nothing changed. Please try the link again.",
	DoneHeading:       "Optional learning emails are off",
	DoneMessage:       "You can turn them on again in your LinearBits profile.",
	Event:             "notification.learning_email.unsubscribe",
}

func (h *EngagementEmailHandler) learner(w http.ResponseWriter, r *http.Request) *identitykit.Profile {
	if h.auth == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return nil
	}
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return nil
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return nil
	}
	return p
}

func (h *EngagementEmailHandler) get(ctx context.Context, profileID string) (engagementEmailPreferences, error) {
	// No row: the zone stays empty so the client fills in (and saves) the
	// browser's own. Answering "UTC" here put a learner who opted in from that
	// form on UTC, and the Monday summary landed at the wrong local hour.
	out := engagementEmailPreferences{ProgressAvailable: h.progressAvailable}
	err := h.pool.QueryRow(ctx, `
select product_updates, progress_summary, btrim(timezone)
from public.learning_engagement_email_preferences where profile_id=$1::uuid`, profileID).Scan(
		&out.ProductUpdates, &out.ProgressSummary, &out.Timezone,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return out, nil
	}
	return out, err
}

func (h *EngagementEmailHandler) handleGet(w http.ResponseWriter, r *http.Request) {
	p := h.learner(w, r)
	if p == nil {
		return
	}
	if h.pool == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "email preferences unavailable")
		return
	}
	out, err := h.get(r.Context(), p.ID)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "email preferences unavailable")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, out)
}

func sameOriginEmailPreference(r *http.Request) bool {
	if r.Header.Get("Sec-Fetch-Site") == "cross-site" {
		return false
	}
	origin := r.Header.Get("Origin")
	if origin == "" {
		if r.Header.Get("Sec-Fetch-Site") == "same-origin" {
			return true
		}
		ref := r.Header.Get("Referer")
		if ref == "" {
			return false
		}
		origin = ref
	}
	u, err := url.Parse(origin)
	if err != nil || (u.Scheme != "https" && u.Scheme != "http") || u.Host == "" {
		return false
	}
	// Behind the Learn hub's /api proxy r.Host is the upstream; the visitor's host
	// arrives in X-Forwarded-Host (see admin.sameOriginEngagement).
	forwarded, _, _ := strings.Cut(r.Header.Get("X-Forwarded-Host"), ",")
	if u.Host == r.Host || u.Host == strings.TrimSpace(forwarded) {
		return true
	}
	if !config.IsDevelopment() || u.User != nil {
		return false
	}
	apiHost := r.Host
	if host, _, err := net.SplitHostPort(apiHost); err == nil {
		apiHost = host
	}
	switch strings.ToLower(apiHost) {
	case "localhost", "127.0.0.1", "::1":
		return strings.EqualFold(u.Hostname(), apiHost)
	default:
		return false
	}
}

func randomEngagementToken() (string, error) {
	var bytes [32]byte
	if _, err := rand.Read(bytes[:]); err != nil {
		return "", err
	}
	return hex.EncodeToString(bytes[:]), nil
}

func (h *EngagementEmailHandler) handlePut(w http.ResponseWriter, r *http.Request) {
	p := h.learner(w, r)
	if p == nil {
		return
	}
	if !sameOriginEmailPreference(r) {
		httputil.WriteErr(w, http.StatusForbidden, "same-origin request required")
		return
	}
	if h.pool == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "email preferences unavailable")
		return
	}
	var in engagementEmailInput
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 2048))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&in); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid email preferences")
		return
	}
	if err := decoder.Decode(new(any)); err != io.EOF || in.ProductUpdates == nil || in.ProgressSummary == nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid email preferences")
		return
	}
	// An empty zone keeps the one already saved; only a row created without
	// one falls back to UTC, because the column cannot be blank.
	in.Timezone = strings.TrimSpace(in.Timezone)
	if len(in.Timezone) > 64 {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid timezone")
		return
	}
	if in.Timezone != "" {
		if _, err := time.LoadLocation(in.Timezone); err != nil {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid timezone")
			return
		}
	}
	if *in.ProgressSummary && !h.progressAvailable {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "progress summaries unavailable")
		return
	}
	token, err := randomEngagementToken()
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "email preferences unavailable")
		return
	}
	tx, err := h.pool.Begin(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "email preferences unavailable")
		return
	}
	defer tx.Rollback(r.Context())
	_, err = tx.Exec(r.Context(), `
insert into public.learning_engagement_email_preferences
  (profile_id, product_updates, progress_summary, timezone, unsubscribe_token)
values ($1::uuid,false,false,'UTC',$2)
on conflict (profile_id) do nothing`, p.ID, token)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "email preferences unavailable")
		return
	}
	var beforeUpdates, beforeProgress bool
	err = tx.QueryRow(r.Context(), `
select product_updates, progress_summary from public.learning_engagement_email_preferences
where profile_id=$1::uuid for update`, p.ID).Scan(&beforeUpdates, &beforeProgress)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "email preferences unavailable")
		return
	}
	_, err = tx.Exec(r.Context(), `
update public.learning_engagement_email_preferences
set product_updates=$2, progress_summary=$3, timezone=coalesce(nullif($4, ''), timezone), updated_at=now()
where profile_id=$1::uuid`, p.ID, *in.ProductUpdates, *in.ProgressSummary, in.Timezone)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "email preferences unavailable")
		return
	}
	for _, change := range []struct {
		category string
		before   bool
		after    bool
	}{
		{"product_updates", beforeUpdates, *in.ProductUpdates},
		{"progress_summary", beforeProgress, *in.ProgressSummary},
	} {
		if change.before == change.after {
			continue
		}
		if _, err = tx.Exec(r.Context(), `
insert into public.learning_email_preference_changes (profile_id,category,opted_in,source)
values ($1::uuid,$2,$3,'profile')`, p.ID, change.category, change.after); err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "email preferences unavailable")
			return
		}
	}
	if err := tx.Commit(r.Context()); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "email preferences unavailable")
		return
	}
	out, err := h.get(r.Context(), p.ID)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "email preferences unavailable")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (h *EngagementEmailHandler) optOutByToken(ctx context.Context, token string) (bool, error) {
	if h == nil || h.pool == nil {
		return false, fmt.Errorf("email preferences unavailable")
	}
	tx, err := h.pool.Begin(ctx)
	if err != nil {
		return false, err
	}
	defer tx.Rollback(ctx)
	var profileID string
	var updates, progress bool
	err = tx.QueryRow(ctx, `
select profile_id::text, product_updates, progress_summary
from public.learning_engagement_email_preferences
where unsubscribe_token=$1 for update`, token).Scan(&profileID, &updates, &progress)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	if !updates && !progress {
		return false, nil
	}
	_, err = tx.Exec(ctx, `
update public.learning_engagement_email_preferences
set product_updates=false, progress_summary=false, updated_at=now()
where profile_id=$1::uuid`, profileID)
	if err != nil {
		return false, err
	}
	for _, change := range []struct {
		category string
		wasOn    bool
	}{
		{"product_updates", updates},
		{"progress_summary", progress},
	} {
		if !change.wasOn {
			continue
		}
		if _, err = tx.Exec(ctx, `
insert into public.learning_email_preference_changes (profile_id,category,opted_in,source)
values ($1::uuid,$2,false,'unsubscribe')`, profileID, change.category); err != nil {
			return false, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return false, err
	}
	return true, nil
}

func engagementUnsubscribeURL(token string) string {
	base := strings.TrimRight(strings.TrimSpace(os.Getenv("API_PUBLIC_URL")), "/")
	if base == "" {
		return ""
	}
	return base + notificationemail.EngagementUnsubscribePath + "?token=" + url.QueryEscape(token)
}

func learningEngagementPreference(ctx context.Context, db notificationemail.DBTX, profileID, event string) (notificationemail.Preference, error) {
	preference := notificationemail.Preference{Event: event, Cadence: "off", Timezone: "UTC"}
	var updates, progress bool
	err := db.QueryRow(ctx, `
select product_updates, progress_summary, timezone
from public.learning_engagement_email_preferences where profile_id=$1::uuid`, profileID).Scan(
		&updates, &progress, &preference.Timezone,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return preference, nil
	}
	if err != nil {
		return preference, err
	}
	preference.Enabled = (event == notificationemail.EventProductUpdates && updates) || (event == notificationemail.EventProgressSummary && progress)
	if preference.Enabled {
		preference.Cadence = "immediate"
	}
	return preference, nil
}
