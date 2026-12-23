package problemcanvas

import (
	"context"
	"encoding/base64"
	"errors"
	"net/http"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	maxVersionBytes      = 512 << 10
	maxHistoryBytes      = 4 << 20
	maxOwnerVersions     = 20
	maxItemVersions      = 8
	VersionRetentionDays = 90
)

var errVersionTooLarge = errors.New("saved canvas is too large to checkpoint")

type versionSummary struct {
	CanvasUpdatedAt time.Time `json:"canvasUpdatedAt"`
	CapturedAt      time.Time `json:"capturedAt"`
}

type canvasVersion struct {
	versionSummary
	Doc []byte
}

type versionStore interface {
	listVersions(context.Context, string, string) ([]versionSummary, error)
	getVersion(context.Context, string, string, time.Time) (*canvasVersion, error)
	captureVersion(context.Context, string, string) (*versionSummary, error)
	deleteVersion(context.Context, string, string, time.Time) (bool, error)
}

// ConfigureVersionHistory enables explicit capture for Pro on this deployment.
// Reads and deletes for existing owner checkpoints remain available if paused.
func (h *Handler) ConfigureVersionHistory(engine entitlementkit.Resolver, enabled bool) {
	h.versionEngine = engine
	h.versionHistoryEnabled = enabled
}

func (h *Handler) versionCaptureAvailable(ctx context.Context) bool {
	return h.versionHistoryEnabled && featureflags.Enabled(ctx, h.flags, featureflags.StudyCanvas)
}

func (h *Handler) canCaptureVersion(ctx context.Context, p *identitykit.Profile) (bool, error) {
	if !h.versionCaptureAvailable(ctx) {
		return false, nil
	}
	if h.versionEngine == nil {
		return false, errors.New("plan service unavailable")
	}
	plan, err := h.versionEngine.Resolve(ctx, entitlementkit.ResolveOptions{
		ProfileID: p.ID, PlanID: p.PlanID, SubscriptionStatus: p.SubscriptionStatus,
		CurrentPeriodEnd: p.CurrentPeriodEnd, IsAdmin: p.HasStaffEntitlements(),
	})
	if err != nil {
		return false, err
	}
	return plan != nil && plan.EffectivePlan == "pro", nil
}

func (h *Handler) registerVersions(mux httproute.Router) {
	saved := httproute.With(mux, httproute.Entitlement(entitlementkit.FlagPersonalization))
	free := httproute.With(mux, httproute.Free())
	saved.HandleFunc("GET /api/problem-canvases/{itemId}/versions", h.handleListVersions)
	saved.HandleFunc("POST /api/problem-canvases/{itemId}/versions", h.handleCaptureVersion)
	saved.HandleFunc("GET /api/problem-canvases/{itemId}/versions/{canvasVersion}", h.handleGetVersion)
	free.HandleFunc("DELETE /api/problem-canvases/{itemId}/versions/{canvasVersion}", h.handleDeleteVersion)
}

func (h *Handler) versionOwner(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, string, versionStore, bool) {
	p, ok := h.signedIn(w, r)
	if !ok {
		return nil, "", nil, false
	}
	itemID, ok := itemIDFrom(w, r)
	if !ok {
		return nil, "", nil, false
	}
	store, ok := h.repo.(versionStore)
	if !ok {
		httputil.WriteErr(w, http.StatusNotFound, "version history unavailable")
		return nil, "", nil, false
	}
	return p, itemID, store, true
}

func versionTimeFrom(w http.ResponseWriter, r *http.Request) (time.Time, bool) {
	updatedAt, err := time.Parse(time.RFC3339Nano, r.PathValue("canvasVersion"))
	if err != nil {
		httputil.WriteErr(w, http.StatusNotFound, "version not found")
		return time.Time{}, false
	}
	return updatedAt, true
}

func (h *Handler) handleListVersions(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	p, item, store, ok := h.versionOwner(w, r)
	if !ok {
		return
	}
	versions, err := store.listVersions(r.Context(), p.ID, item)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "version history unavailable")
		return
	}
	canCapture, _ := h.canCaptureVersion(r.Context(), p)
	httputil.WriteJSON(w, http.StatusOK, canvasVersionsResponse{
		Available:  h.versionCaptureAvailable(r.Context()),
		CanCapture: canCapture,
		Versions:   versions,
	})
}

type canvasVersionsResponse struct {
	Available  bool             `json:"available"`
	CanCapture bool             `json:"canCapture"`
	Versions   []versionSummary `json:"versions"`
}

func (h *Handler) handleCaptureVersion(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	p, item, store, ok := h.versionOwner(w, r)
	if !ok {
		return
	}
	if !h.versionCaptureAvailable(r.Context()) {
		httputil.WriteErr(w, http.StatusNotFound, "version capture is unavailable")
		return
	}
	allowed, err := h.canCaptureVersion(r.Context(), p)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "plan service unavailable")
		return
	}
	if !allowed {
		httputil.WriteErr(w, http.StatusPaymentRequired, "Pro is required to save a canvas version")
		return
	}
	// Read the account copy directly. The request cannot supply a document or
	// select the device-local private Canvas layer for retention.
	version, err := store.captureVersion(r.Context(), p.ID, item)
	if errors.Is(err, errVersionTooLarge) {
		httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "canvas versions support up to 512 KB")
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "version could not be saved")
		return
	}
	if version == nil {
		httputil.WriteErr(w, http.StatusNotFound, "save your canvas to your account first")
		return
	}
	httputil.WriteJSON(w, http.StatusCreated, version)
}

func (h *Handler) handleGetVersion(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	p, item, store, ok := h.versionOwner(w, r)
	if !ok {
		return
	}
	t, ok := versionTimeFrom(w, r)
	if !ok {
		return
	}
	version, err := store.getVersion(r.Context(), p.ID, item, t)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "version could not be loaded")
		return
	}
	if version == nil {
		httputil.WriteErr(w, http.StatusNotFound, "version not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, struct {
		versionSummary
		Update string `json:"update"`
	}{version.versionSummary, base64.StdEncoding.EncodeToString(version.Doc)})
}

func (h *Handler) handleDeleteVersion(w http.ResponseWriter, r *http.Request) {
	p, item, store, ok := h.versionOwner(w, r)
	if !ok {
		return
	}
	t, ok := versionTimeFrom(w, r)
	if !ok {
		return
	}
	deleted, err := store.deleteVersion(r.Context(), p.ID, item, t)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "version could not be deleted")
		return
	}
	if !deleted {
		httputil.WriteErr(w, http.StatusNotFound, "version not found")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (r *Repository) listVersions(ctx context.Context, owner, item string) ([]versionSummary, error) {
	rows, err := r.db.Pool().Query(ctx, `
select canvas_updated_at,captured_at from public.problem_canvas_versions
where profile_id = $1::uuid and item_id = $2 and captured_at >= now() - make_interval(days => $3)
order by captured_at desc,canvas_updated_at desc`, owner, item, VersionRetentionDays)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]versionSummary, 0)
	for rows.Next() {
		var v versionSummary
		if err := rows.Scan(&v.CanvasUpdatedAt, &v.CapturedAt); err != nil {
			return nil, err
		}
		out = append(out, v)
	}
	return out, rows.Err()
}

func (r *Repository) getVersion(ctx context.Context, owner, item string, when time.Time) (*canvasVersion, error) {
	var v canvasVersion
	err := r.db.Pool().QueryRow(ctx, `
select canvas_updated_at,captured_at,doc from public.problem_canvas_versions
where profile_id = $1::uuid and item_id = $2 and canvas_updated_at = $3
  and captured_at >= now() - make_interval(days => $4)`, owner, item, when, VersionRetentionDays).Scan(&v.CanvasUpdatedAt, &v.CapturedAt, &v.Doc)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &v, nil
}

func (r *Repository) captureVersion(ctx context.Context, owner, item string) (*versionSummary, error) {
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	// Capture and retain within the same owner lock. Another canvas cannot
	// concurrently push this account beyond the total count or byte budget.
	if _, err = tx.Exec(ctx, `select pg_advisory_xact_lock(hashtextextended('problem-canvas-versions:' || $1::uuid::text,0))`, owner); err != nil {
		return nil, err
	}
	var updated time.Time
	var size int
	err = tx.QueryRow(ctx, `select updated_at,octet_length(doc) from public.problem_canvases
where profile_id=$1::uuid and item_id=$2 for share`, owner, item).Scan(&updated, &size)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if size == 0 {
		return nil, nil
	}
	if size > maxVersionBytes {
		return nil, errVersionTooLarge
	}
	if _, err = tx.Exec(ctx, `delete from public.problem_canvas_versions
where profile_id=$1::uuid and captured_at < now() - make_interval(days => $2)`, owner, VersionRetentionDays); err != nil {
		return nil, err
	}
	if _, err = tx.Exec(ctx, `insert into public.problem_canvas_versions(profile_id,item_id,canvas_updated_at,captured_at,doc)
select profile_id,item_id,updated_at,clock_timestamp(),doc from public.problem_canvases where profile_id=$1::uuid and item_id=$2
on conflict (profile_id,item_id,canvas_updated_at) do nothing`, owner, item); err != nil {
		return nil, err
	}
	if _, err = tx.Exec(ctx, `
with per_canvas as (
  select item_id,canvas_updated_at,captured_at,octet_length(doc) as bytes,
    row_number() over (partition by item_id order by captured_at desc,canvas_updated_at desc) as canvas_position
  from public.problem_canvas_versions where profile_id=$1::uuid
), account_window as (
  select item_id,canvas_updated_at,
    row_number() over (order by captured_at desc,canvas_updated_at desc,item_id) as account_position,
    sum(bytes) over (order by captured_at desc,canvas_updated_at desc,item_id) as bytes
  from per_canvas where canvas_position <= $2
)
delete from public.problem_canvas_versions v where v.profile_id=$1::uuid
  and not exists(select 1 from account_window k where k.item_id=v.item_id
    and k.canvas_updated_at=v.canvas_updated_at and k.account_position<=$3 and k.bytes<=$4)`,
		owner, maxItemVersions, maxOwnerVersions, maxHistoryBytes); err != nil {
		return nil, err
	}
	var v versionSummary
	err = tx.QueryRow(ctx, `select canvas_updated_at,captured_at from public.problem_canvas_versions
where profile_id=$1::uuid and item_id=$2 and canvas_updated_at=$3`, owner, item, updated).Scan(&v.CanvasUpdatedAt, &v.CapturedAt)
	if err != nil {
		return nil, err
	}
	if err = tx.Commit(ctx); err != nil {
		return nil, err
	}
	return &v, nil
}

func (r *Repository) deleteVersion(ctx context.Context, owner, item string, when time.Time) (bool, error) {
	tag, err := r.db.Pool().Exec(ctx, `delete from public.problem_canvas_versions
where profile_id=$1::uuid and item_id=$2 and canvas_updated_at=$3`, owner, item, when)
	return tag.RowsAffected() > 0, err
}
