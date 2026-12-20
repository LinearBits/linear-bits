package youtubestudio

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/jackc/pgx/v5"
)

const (
	maxMemberScriptBytes = 1 << 20
	maxMemberScripts     = 1000
	// maxMemberStudioListBytes bounds one list response. The count caps alone
	// allowed 1000 × 1 MiB scripts (500 × 1 MiB articles) in one GET, held in
	// memory twice over while encoding: a few parallel lists from one paid
	// account could exhaust the API process.
	maxMemberStudioListBytes = 32 << 20
)

var (
	memberScriptID          = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,80}$`)
	errMemberScriptConflict = errors.New("script changed in another session")
	// errMemberScriptLimit is a create refused by the per-owner cap. It used to
	// read as errMemberScriptConflict, so the studio reloaded forever instead of
	// saying the account was full.
	errMemberScriptLimit = errors.New("script limit reached")
)

type memberYouTubeRecord struct {
	Script   json.RawMessage `json:"script"`
	Revision int64           `json:"revision"`
}

type memberYouTubeStorage interface {
	List(context.Context, string) ([]memberYouTubeRecord, error)
	Put(context.Context, string, string, json.RawMessage, int64) (int64, error)
	Delete(context.Context, string, string, int64) error
}

type memberYouTubeDB struct{ db *database.DB }

func (s memberYouTubeDB) List(ctx context.Context, owner string) ([]memberYouTubeRecord, error) {
	uid, err := database.ParseUUID(owner)
	if err != nil {
		return nil, err
	}
	// Capped, not refused: an account already past the cap (rows from before
	// creates were serialised) still loads its newest scripts.
	rows, err := s.db.Pool().Query(ctx, `
		SELECT document, revision
		FROM public.member_youtube_scripts
		WHERE owner_profile_id = $1
		ORDER BY updated_at DESC
		LIMIT $2`, uid, maxMemberScripts)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := make([]memberYouTubeRecord, 0)
	total := 0
	for rows.Next() {
		var item memberYouTubeRecord
		if err := rows.Scan(&item.Script, &item.Revision); err != nil {
			return nil, err
		}
		if total += len(item.Script); total > maxMemberStudioListBytes {
			break
		}
		result = append(result, item)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return result, nil
}

// insertUnderOwnerCap runs a capped insert while holding a transaction-scoped
// advisory lock on key. The insert's count(*) cap only sees committed rows, so
// creates racing at cap-1 each passed it and the account went past the cap;
// serialising them per owner makes the cap hold.
func insertUnderOwnerCap(ctx context.Context, db *database.DB, key string, insert func(pgx.Tx) error) error {
	return pgx.BeginFunc(ctx, db.Pool(), func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`, key); err != nil {
			return err
		}
		return insert(tx)
	})
}

// capOrConflict tells why a capped insert wrote nothing: the id exists (a
// conflict with another session) or the owner is at the cap.
func capOrConflict(ctx context.Context, tx pgx.Tx, existsSQL string, args ...any) error {
	var exists bool
	if err := tx.QueryRow(ctx, existsSQL, args...).Scan(&exists); err != nil {
		return err
	}
	if exists {
		return errMemberScriptConflict
	}
	return errMemberScriptLimit
}

func (s memberYouTubeDB) Put(ctx context.Context, owner, id string, script json.RawMessage, revision int64) (int64, error) {
	uid, err := database.ParseUUID(owner)
	if err != nil {
		return 0, err
	}
	// A pasted transcript can carry a NUL, which jsonb refuses (22P05): every
	// autosave of that script failed as "storage unavailable".
	if script, err = database.JSONBSafe(script); err != nil {
		return 0, err
	}
	var next int64
	if revision == 0 {
		err = insertUnderOwnerCap(ctx, s.db, "member_youtube_scripts:"+strings.ToLower(owner), func(tx pgx.Tx) error {
			err := tx.QueryRow(ctx, `
				INSERT INTO public.member_youtube_scripts (owner_profile_id, script_id, document)
				SELECT $1, $2, $3::jsonb
				WHERE (SELECT count(*) FROM public.member_youtube_scripts WHERE owner_profile_id = $1) < $4
				ON CONFLICT DO NOTHING
				RETURNING revision`, uid, id, script, maxMemberScripts).Scan(&next)
			if errors.Is(err, pgx.ErrNoRows) {
				return capOrConflict(ctx, tx, `SELECT EXISTS (SELECT 1 FROM public.member_youtube_scripts
					WHERE owner_profile_id = $1 AND script_id = $2)`, uid, id)
			}
			return err
		})
	} else {
		err = s.db.Pool().QueryRow(ctx, `
			UPDATE public.member_youtube_scripts
			SET document = $4::jsonb, revision = revision + 1, updated_at = now()
			WHERE owner_profile_id = $1 AND script_id = $2 AND revision = $3
			RETURNING revision`, uid, id, revision, script).Scan(&next)
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, errMemberScriptConflict
	}
	return next, err
}

func (s memberYouTubeDB) Delete(ctx context.Context, owner, id string, revision int64) error {
	uid, err := database.ParseUUID(owner)
	if err != nil {
		return err
	}
	tag, err := s.db.Pool().Exec(ctx, `
		DELETE FROM public.member_youtube_scripts
		WHERE owner_profile_id = $1 AND script_id = $2 AND revision = $3`, uid, id, revision)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return errMemberScriptConflict
	}
	return nil
}

// memberStudioActor admits a member whose plan includes Video Creatives.
func (h *Handler) memberStudioActor(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	p, ok := h.memberStudioOwner(w, r)
	if !ok {
		return nil, false
	}
	code, msg := entitlementkit.Require(r.Context(), h.engine, entitlementkit.ResolveOptions{
		ProfileID: p.ID, PlanID: p.PlanID, SubscriptionStatus: p.SubscriptionStatus,
		CurrentPeriodEnd: p.CurrentPeriodEnd, IsAdmin: p.HasStaffEntitlements(),
	}, entitlementkit.FlagVideoCreatives)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return nil, false
	}
	return p, true
}

// memberStudioDocumentActor lets a downgraded member read and delete what they
// already saved; only writing needs the plan.
func (h *Handler) memberStudioDocumentActor(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	if r.Method == http.MethodGet || r.Method == http.MethodDelete {
		return h.memberStudioOwner(w, r)
	}
	return h.memberStudioActor(w, r)
}

func (h *Handler) memberStudioOwner(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Robots-Tag", "noindex, nofollow, noarchive")
	w.Header().Add("Vary", "Cookie")
	if h.auth == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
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
	if accountID := r.Header.Get("X-LinearBits-Studio-Account"); accountID != "" && accountID != p.ID {
		httputil.WriteErr(w, http.StatusConflict, "studio account changed; reload this page")
		return nil, false
	}
	if auth, ok := h.auth.(interface{ IsImpersonating(context.Context) bool }); ok && auth.IsImpersonating(r.Context()) {
		httputil.WriteErr(w, http.StatusForbidden, "studio is unavailable during impersonation")
		return nil, false
	}
	return p, true
}

func (h *Handler) memberStudioStorage(w http.ResponseWriter) memberYouTubeStorage {
	if h.memberYouTubeStore != nil {
		return h.memberYouTubeStore
	}
	if h.db == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "studio storage unavailable")
		return nil
	}
	return memberYouTubeDB{db: h.db}
}

func validMemberScript(id string, raw json.RawMessage) bool {
	if !memberScriptID.MatchString(id) || len(raw) == 0 || len(raw) > maxMemberScriptBytes {
		return false
	}
	var script struct {
		ID              string `json:"id"`
		Title           string `json:"title"`
		ActiveVersionID string `json:"activeVersionId"`
		Versions        []struct {
			ID         string `json:"id"`
			Transcript string `json:"transcript"`
		} `json:"versions"`
	}
	if json.Unmarshal(raw, &script) != nil || script.ID != id || strings.TrimSpace(script.Title) == "" ||
		len(script.Title) > 200 || len(script.Versions) == 0 || len(script.Versions) > 60 {
		return false
	}
	for _, version := range script.Versions {
		if version.ID == script.ActiveVersionID && len(version.Transcript) <= 250_000 {
			return true
		}
	}
	return false
}

func (h *Handler) handleMemberYouTubeScripts(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.memberStudioDocumentActor(w, r)
	if !ok {
		return
	}
	store := h.memberStudioStorage(w)
	if store == nil {
		return
	}
	items, err := store.List(r.Context(), actor.ID)
	if err != nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "studio scripts unavailable")
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(items)
}

func (h *Handler) handleMemberYouTubeScript(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.memberStudioDocumentActor(w, r)
	if !ok {
		return
	}
	store := h.memberStudioStorage(w)
	if store == nil {
		return
	}
	id := r.PathValue("id")
	if !memberScriptID.MatchString(id) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid script id")
		return
	}
	var input memberYouTubeRecord
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxMemberScriptBytes+4096))
	if err != nil || json.Unmarshal(body, &input) != nil || input.Revision < 0 {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid script payload")
		return
	}
	if r.Method == http.MethodPut {
		if !validMemberScript(id, input.Script) {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid script")
			return
		}
		next, err := store.Put(r.Context(), actor.ID, id, input.Script, input.Revision)
		if errors.Is(err, errMemberScriptConflict) {
			httputil.WriteErr(w, http.StatusConflict, "script changed in another session")
			return
		}
		if errors.Is(err, errMemberScriptLimit) {
			httputil.WriteErr(w, http.StatusUnprocessableEntity,
				fmt.Sprintf("script limit reached: an account keeps at most %d scripts; delete one to add another", maxMemberScripts))
			return
		}
		if err != nil {
			httputil.WriteErr(w, http.StatusServiceUnavailable, "script could not be saved")
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(memberYouTubeRecord{Script: input.Script, Revision: next})
		return
	}
	if len(input.Script) != 0 || input.Revision < 1 {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid delete request")
		return
	}
	err = store.Delete(r.Context(), actor.ID, id, input.Revision)
	if errors.Is(err, errMemberScriptConflict) {
		httputil.WriteErr(w, http.StatusConflict, "script changed in another session")
		return
	}
	if err != nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "script could not be deleted")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) registerMemberYouTubeStudioRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/studio/youtube/scripts", h.handleMemberYouTubeScripts)
	mux.HandleFunc("PUT /api/studio/youtube/scripts/{id}", h.handleMemberYouTubeScript)
	mux.HandleFunc("DELETE /api/studio/youtube/scripts/{id}", h.handleMemberYouTubeScript)
	mux.HandleFunc("GET /api/studio/youtube/ai/status", h.handleYouTubeStudioAIStatus)
	mux.HandleFunc("POST /api/studio/youtube/ai/config", h.handleYouTubeStudioAIConfig)
	mux.HandleFunc("POST /api/studio/youtube/ai/generate", h.handleYouTubeStudioAIGenerate)
}
