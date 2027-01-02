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
	"unicode/utf8"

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
	if h == nil || h.store == nil {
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
	return h.store.ListProfiles(ctx, q, cursor, limit)
}

func (h *Handler) profileByID(ctx context.Context, profileID string) (directoryProfile, bool, error) {
	return h.store.ProfileByID(ctx, profileID)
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
	if !utf8.ValidString(q) || strings.ContainsRune(q, 0) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid query")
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
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "list people failed")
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
			slog.WarnContext(r.Context(), "people: employer memberships failed", "error", err)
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
			slog.WarnContext(r.Context(), "people: erp accounts failed", "error", err)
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
	if q != "" && cursor == nil {
		h.store.RecordAudit(r.Context(), actor, r, "search", "",
			"Searched the People directory ("+strconv.Itoa(len(rows))+" results)")
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, directoryListResponse{
		Rows:       rows,
		NextCursor: next,
		ERPVisible: erpVisible,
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
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "load person failed")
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
			slog.WarnContext(r.Context(), "people: erp accounts failed", "error", err)
		}
		accounts = byProfile[profileID]
		if accounts == nil {
			accounts = []ERPAccount{}
		}
	}
	h.store.RecordAudit(r.Context(), actor, r, "view", profileID,
		"Viewed the cross-module profile of "+profileID)
	person.ERPAccounts = accounts
	if presence.Jobs != nil {
		person.Employers = presence.Jobs.Employers
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, directoryDetailResponse{
		Person:     person.DirectoryRow,
		Presence:   presence,
		ERPVisible: erpVisible && presence.ERP.Available,
	})
}

type directoryListResponse struct {
	Rows       []DirectoryRow `json:"rows"`
	NextCursor string         `json:"nextCursor"`
	ERPVisible bool           `json:"erpVisible"`
}

type directoryDetailResponse struct {
	Person     DirectoryRow `json:"person"`
	Presence   Presence     `json:"presence"`
	ERPVisible bool         `json:"erpVisible"`
}
