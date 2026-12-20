package techskills

import (
	"context"
	"net/http"
	"slices"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// freeIncidentPlaybooks is how many incidents per skill everyone may solve. The
// rest keep their symptom, and their answers need the company_loops plan flag.
const freeIncidentPlaybooks = 1

// IncidentAccess reports whether a signed-in viewer may read every incident answer.
type IncidentAccess func(ctx context.Context, p *identitykit.Profile) bool

// WithIncidentAccess supplies the plan check. Without it the answers stay locked.
func WithIncidentAccess(access IncidentAccess) Option {
	return func(h *Handler) { h.incidentAccess = access }
}

// storedIncidents drops the per-viewer lock flag an editor may have echoed back.
func storedIncidents(playbooks []IncidentPlaybook) []IncidentPlaybook {
	out := slices.Clone(playbooks)
	for i := range out {
		out[i].Locked = false
	}
	return out
}

// viewFor picks the catalog this request may read. A failed session or plan
// lookup reads the locked view, so the reference pages stay up.
func (h *Handler) viewFor(r *http.Request, snap *catalogSnapshot) *catalogView {
	if h.auth == nil || h.incidentAccess == nil {
		return &snap.locked
	}
	p, code, _ := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 || p == nil || p.IsAnonymous || !h.incidentAccess(r.Context(), p) {
		return &snap.locked
	}
	return &snap.full
}

// withoutProIncidentAnswers copies the catalog and shares everything but the
// incident lists it redacts.
func withoutProIncidentAnswers(src *Catalog) *Catalog {
	out := &Catalog{Categories: src.Categories, Skills: make([]Skill, len(src.Skills))}
	copy(out.Skills, src.Skills)
	for i := range out.Skills {
		playbooks := src.Skills[i].IncidentPlaybooks
		if len(playbooks) <= freeIncidentPlaybooks {
			continue
		}
		redacted := make([]IncidentPlaybook, len(playbooks))
		copy(redacted, playbooks[:freeIncidentPlaybooks])
		for j := freeIncidentPlaybooks; j < len(playbooks); j++ {
			redacted[j] = IncidentPlaybook{Symptom: playbooks[j].Symptom, Locked: true}
		}
		out.Skills[i].IncidentPlaybooks = redacted
	}
	return out
}

func setViewerNoStore(w http.ResponseWriter) {
	w.Header().Set("Cache-Control", "private, no-store")
	w.Header().Add("Vary", "Cookie")
}
