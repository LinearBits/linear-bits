package people

import (
	"context"
	"encoding/base64"
	"errors"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	directoryPageSize = 50
	maxQueryLength    = 200
)

// staff admits a caller who may open the admin console and holds the Users
// grant, refusing everyone else exactly as the console's own check does.
func (h *Handler) staff(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	if h.auth == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "auth unavailable")
		return nil, false
	}
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return nil, false
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return nil, false
	}
	if !p.HasAdminPanelAccess() {
		httputil.WriteErr(w, http.StatusForbidden, "admin required")
		return nil, false
	}
	if !p.CanManageUsers() {
		httputil.WriteErr(w, http.StatusForbidden, "forbidden")
		return nil, false
	}
	return p, true
}

// DirectoryRow is one account in the People directory.
type DirectoryRow struct {
	ProfileID     string    `json:"profileId"`
	DisplayName   string    `json:"displayName"`
	Email         string    `json:"email"`
	EmailVerified bool      `json:"emailVerified"`
	AccountStatus string    `json:"accountStatus"`
	CreatedAt     time.Time `json:"createdAt"`
	// Employers are the account's Jobs hiring teams.
	Employers []EmployerMembership `json:"employers"`
	// ERPAccounts are null for a reader without the ERP platform grant, or
	// where the ERP is not served.
	ERPAccounts []ERPAccount `json:"erpAccounts"`
}

type directoryCursor struct {
	createdAt time.Time
	id        string
}

func encodeCursor(c directoryCursor) string {
	raw := c.createdAt.UTC().Format(time.RFC3339Nano) + "|" + c.id
	return base64.RawURLEncoding.EncodeToString([]byte(raw))
}

func decodeCursor(raw string) (*directoryCursor, error) {
	if raw == "" {
		return nil, nil
	}
	decoded, err := base64.RawURLEncoding.DecodeString(raw)
	if err != nil {
		return nil, errors.New("invalid cursor")
	}
	at, id, ok := strings.Cut(string(decoded), "|")
	if !ok {
		return nil, errors.New("invalid cursor")
	}
	created, err := time.Parse(time.RFC3339Nano, at)
	if err != nil {
		return nil, errors.New("invalid cursor")
	}
	if _, err := database.ParseUUID(id); err != nil {
		return nil, errors.New("invalid cursor")
	}
	return &directoryCursor{createdAt: created, id: id}, nil
}

type directoryProfile struct {
	DirectoryRow
	verifiedEmail string
}

// ProfileSearchMatch is a compact member hit for staff global search.
type ProfileSearchMatch struct {
	ProfileID   string
	DisplayName string
	Email       string
	Status      string
}

// SearchProfiles returns signed-up member profiles matching query (for staff
// global search).
func (h *Handler) SearchProfiles(ctx context.Context, query string, limit int) ([]ProfileSearchMatch, error) {
	if h == nil || h.db == nil || h.db.Pool() == nil {
		return []ProfileSearchMatch{}, nil
	}
	q := strings.TrimSpace(query)
	if len(q) < 2 {
		return []ProfileSearchMatch{}, nil
	}
	if limit <= 0 || limit > 20 {
		limit = 8
	}
	profiles, _, err := h.listProfiles(ctx, escapeLike(q), nil, limit)
	if err != nil {
		return nil, err
	}
	out := make([]ProfileSearchMatch, 0, len(profiles))
	for _, p := range profiles {
		out = append(out, ProfileSearchMatch{
			ProfileID:   p.ProfileID,
			DisplayName: p.DisplayName,
			Email:       p.Email,
			Status:      p.AccountStatus,
		})
	}
	return out, nil
}

// listProfiles reads a page of signed-up accounts, newest first, matching q
// against the email, the display name or the exact profile ID.
func (h *Handler) listProfiles(ctx context.Context, q string, cursor *directoryCursor, limit int) ([]directoryProfile, bool, error) {
	if h.db == nil || h.db.Pool() == nil {
		return nil, false, errors.New("database unavailable")
	}
	var afterAt *time.Time
	var afterID *string
	if cursor != nil {
		afterAt, afterID = &cursor.createdAt, &cursor.id
	}
	rows, err := h.db.Pool().Query(ctx, `
		select id::text, coalesce(display_name, ''), coalesce(email, ''),
		       email_verified_at is not null, coalesce(account_status, 'active'), created_at
		  from public.profiles
		 where not is_anonymous
		   and ($1 = ''
		        or id::text = $1
		        or email ilike '%' || $1 || '%'
		        or display_name ilike '%' || $1 || '%')
		   and ($2::timestamptz is null or (created_at, id) < ($2::timestamptz, $3::uuid))
		 order by created_at desc, id desc
		 limit $4`, q, afterAt, afterID, limit+1)
	if err != nil {
		return nil, false, err
	}
	defer rows.Close()
	out := make([]directoryProfile, 0, limit)
	for rows.Next() {
		var p directoryProfile
		if err := rows.Scan(&p.ProfileID, &p.DisplayName, &p.Email, &p.EmailVerified, &p.AccountStatus, &p.CreatedAt); err != nil {
			return nil, false, err
		}
		if p.EmailVerified {
			p.verifiedEmail = p.Email
		}
		p.Employers = []EmployerMembership{}
		out = append(out, p)
	}
	if err := rows.Err(); err != nil {
		return nil, false, err
	}
	more := len(out) > limit
	if more {
		out = out[:limit]
	}
	return out, more, nil
}

func (h *Handler) profileByID(ctx context.Context, profileID string) (directoryProfile, bool, error) {
	var p directoryProfile
	if h.db == nil || h.db.Pool() == nil {
		return p, false, errors.New("database unavailable")
	}
	err := h.db.Pool().QueryRow(ctx, `
		select id::text, coalesce(display_name, ''), coalesce(email, ''),
		       email_verified_at is not null, coalesce(account_status, 'active'), created_at
		  from public.profiles
		 where id = $1::uuid and not is_anonymous`, profileID,
	).Scan(&p.ProfileID, &p.DisplayName, &p.Email, &p.EmailVerified, &p.AccountStatus, &p.CreatedAt)
	if database.IsNoRows(err) {
		return p, false, nil
	}
	if err != nil {
		return p, false, err
	}
	if p.EmailVerified {
		p.verifiedEmail = p.Email
	}
	p.Employers = []EmployerMembership{}
	return p, true, nil
}

// escapeLike makes q match literally inside an ILIKE pattern.
func escapeLike(q string) string {
	return strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(q)
}

// handleList pages through the People directory: accounts with their Jobs
// hiring teams and, for a reader with the ERP platform grant, their ERP
// accounts, read for the whole page at once.
func (h *Handler) handleList(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.staff(w, r)
	if !ok {
		return
	}
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	if len(q) > maxQueryLength {
		httputil.WriteErr(w, http.StatusBadRequest, "query too long")
		return
	}
	cursor, err := decodeCursor(r.URL.Query().Get("cursor"))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	limit := directoryPageSize
	if v, err := strconv.Atoi(r.URL.Query().Get("limit")); err == nil && v > 0 && v < directoryPageSize {
		limit = v
	}
	page, more, err := h.listProfiles(r.Context(), escapeLike(q), cursor, limit)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "list people failed")
		return
	}
	ids := make([]string, len(page))
	refs := make([]PersonRef, len(page))
	for i, p := range page {
		ids[i] = p.ProfileID
		refs[i] = PersonRef{ProfileID: p.ProfileID, VerifiedEmail: p.verifiedEmail}
	}
	if h.jobs != nil && len(ids) > 0 {
		memberships, ok, err := h.jobs.EmployerMemberships(r.Context(), ids)
		if err != nil {
			slog.Warn("people: employer memberships failed", "error", err)
		} else if ok {
			for i := range page {
				if m := memberships[page[i].ProfileID]; m != nil {
					page[i].Employers = m
				}
			}
		}
	}
	erpVisible := canViewERPWorkspaces(actor) && h.erp != nil && h.erp.Available(r.Context())
	if erpVisible && len(refs) > 0 {
		accounts, err := h.erp.AccountsForPeople(r.Context(), refs)
		if err != nil {
			slog.Warn("people: erp accounts failed", "error", err)
			erpVisible = false
		} else {
			for i := range page {
				page[i].ERPAccounts = accounts[page[i].ProfileID]
				if page[i].ERPAccounts == nil {
					page[i].ERPAccounts = []ERPAccount{}
				}
			}
		}
	}
	rows := make([]DirectoryRow, len(page))
	for i, p := range page {
		rows[i] = p.DirectoryRow
	}
	next := ""
	if more && len(page) > 0 {
		last := page[len(page)-1]
		next = encodeCursor(directoryCursor{createdAt: last.CreatedAt, id: last.ProfileID})
	}
	if q != "" && cursor == nil && h.db != nil {
		audit.Record(r.Context(), h.db.Pool(), actor, r, "search", "people", "",
			"Searched the People directory ("+strconv.Itoa(len(rows))+" results)")
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"rows":       rows,
		"nextCursor": next,
		"erpVisible": erpVisible,
	})
}

// handleDetail is one account's presence across Learn, Jobs and the ERP, for
// staff with the Users grant. Which employers a member applied to stays
// private (the count is shown), and ERP workspaces need the ERP platform
// grant, as on the console's user view. Every read is audited.
func (h *Handler) handleDetail(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.staff(w, r)
	if !ok {
		return
	}
	profileID := strings.TrimSpace(r.PathValue("profileId"))
	if _, err := database.ParseUUID(profileID); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid profile id")
		return
	}
	person, found, err := h.profileByID(r.Context(), profileID)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "load person failed")
		return
	}
	if !found {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	erpVisible := canViewERPWorkspaces(actor)
	presence := h.presence(r.Context(), profileID, person.verifiedEmail, presenceOptions{erp: erpVisible})
	var accounts []ERPAccount
	if erpVisible && presence.ERP.Available {
		byProfile, err := h.erp.AccountsForPeople(r.Context(), []PersonRef{{ProfileID: profileID, VerifiedEmail: person.verifiedEmail}})
		if err != nil {
			slog.Warn("people: erp accounts failed", "error", err)
		}
		accounts = byProfile[profileID]
		if accounts == nil {
			accounts = []ERPAccount{}
		}
	}
	if h.db != nil {
		audit.Record(r.Context(), h.db.Pool(), actor, r, "view", "people", profileID,
			"Viewed the cross-module profile of "+profileID)
	}
	person.ERPAccounts = accounts
	if presence.Jobs != nil {
		person.Employers = presence.Jobs.Employers
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"person":     person.DirectoryRow,
		"presence":   presence,
		"erpVisible": erpVisible && presence.ERP.Available,
	})
}
