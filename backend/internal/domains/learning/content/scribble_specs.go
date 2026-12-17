package content

import (
	"context"
	_ "embed"
	"encoding/json"
	"fmt"
	"net/http"
	"path"
	"regexp"
	"slices"
	"strings"
	"sync"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/itemalias"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// scribble_specs.json is exported from linear-learn by `npm run
// export-scribble-specs`; `npm run check-scribble-specs` fails when it drifts
// from the TS authoring files under scribble/specs.
//
// A doodle explainer walks the whole solution and ends on the verbatim
// reference code, so it is served here, behind the problem's own access check,
// instead of in a public JS chunk. A problem's other solutions have their own
// explainers (`methodSpecs`, keyed "<itemId>/<approachId>"), each ending on that
// alternate's code.
//
//go:embed scribble_specs.json
var scribbleSpecsJSON []byte

const scribbleSpecsSchemaVersion = 2

type scribbleSpecsDoc struct {
	SchemaVersion int                        `json:"schemaVersion"`
	Count         int                        `json:"count"`
	MethodCount   int                        `json:"methodCount"`
	Specs         map[string]json.RawMessage `json:"specs"`
	MethodSpecs   map[string]json.RawMessage `json:"methodSpecs"`
}

// scribbleMethodSpec is an alternate solution's explainer and the Go variant
// file whose code it ends on.
type scribbleMethodSpec struct {
	raw  json.RawMessage
	file string
}

type scribbleSpecSet struct {
	specs   map[string]json.RawMessage
	methods map[string]scribbleMethodSpec
}

var (
	scribbleSpecsOnce sync.Once
	scribbleSpecs     *scribbleSpecSet
	scribbleSpecsErr  error
)

func loadScribbleSpecs() (*scribbleSpecSet, error) {
	scribbleSpecsOnce.Do(func() {
		scribbleSpecs, scribbleSpecsErr = parseScribbleSpecs(scribbleSpecsJSON)
	})
	return scribbleSpecs, scribbleSpecsErr
}

func parseScribbleSpecs(data []byte) (*scribbleSpecSet, error) {
	var doc scribbleSpecsDoc
	if err := json.Unmarshal(data, &doc); err != nil {
		return nil, fmt.Errorf("scribble specs: %w", err)
	}
	if doc.SchemaVersion != scribbleSpecsSchemaVersion || doc.Count != len(doc.Specs) ||
		doc.MethodCount != len(doc.MethodSpecs) {
		return nil, fmt.Errorf("scribble specs: schema %d with %d of %d specs and %d of %d methods",
			doc.SchemaVersion, len(doc.Specs), doc.Count, len(doc.MethodSpecs), doc.MethodCount)
	}
	set := &scribbleSpecSet{specs: doc.Specs, methods: make(map[string]scribbleMethodSpec, len(doc.MethodSpecs))}
	for key, raw := range doc.MethodSpecs {
		var head struct {
			ItemID   string `json:"itemId"`
			Solution struct {
				ApproachID string `json:"approachId"`
				File       string `json:"file"`
			} `json:"solution"`
		}
		if err := json.Unmarshal(raw, &head); err != nil {
			return nil, fmt.Errorf("scribble method %s: %w", key, err)
		}
		if key != head.ItemID+"/"+head.Solution.ApproachID || !isVariantSolutionFile(head.Solution.File) {
			return nil, fmt.Errorf("scribble method %s names %s/%s in %q",
				key, head.ItemID, head.Solution.ApproachID, head.Solution.File)
		}
		set.methods[key] = scribbleMethodSpec{raw: raw, file: strings.TrimSpace(head.Solution.File)}
	}
	return set, nil
}

// scribbleSpecFor finds the explainer for a problem request: the reference one,
// or with a method, that alternate's. Only ids the server resolved count: the
// client's itemId query annotates the paywall and never picks a spec, or a
// free problem's URL could fetch a paid one's doodles.
func scribbleSpecFor(set *scribbleSpecSet, pathID string, refs problemRefs, method string) (scribbleMethodSpec, bool) {
	for _, id := range []string{pathID, refs.canonicalID} {
		if id == "" {
			continue
		}
		if method == "" {
			if spec, ok := set.specs[id]; ok {
				return scribbleMethodSpec{raw: spec}, true
			}
			continue
		}
		if spec, ok := set.methods[id+"/"+method]; ok {
			return spec, true
		}
	}
	return scribbleMethodSpec{}, false
}

var scribbleMethodID = regexp.MustCompile(`^[a-z0-9]+(-[a-z0-9]+)*$`)

// alternateServed reports whether the gated problem still carries the
// alternate an explainer ends on, in any language: its doodles open for exactly
// the viewers the problem page shows that method to, whichever languages their
// plan reads.
func alternateServed(p *ContentProblem, approachID, file string) bool {
	stem := variantStem(file)
	for _, sol := range p.Solutions {
		if !isVariantSolutionFile(sol.File) {
			continue
		}
		if strings.TrimSpace(sol.ApproachID) == approachID || (stem != "" && variantStem(sol.File) == stem) {
			return true
		}
	}
	return false
}

// variantStem is a variant's path without its language extension, so
// variants/x.go and variants/x.java name the same method.
func variantStem(file string) string {
	file = strings.ToLower(strings.TrimSpace(file))
	return strings.TrimSuffix(file, path.Ext(file))
}

type packDoodleSpec struct {
	raw      json.RawMessage
	code     string
	language string
}

func (r *Repository) contentPackDoodles(ctx context.Context, id string) (packDoodleSpec, error) {
	var spec packDoodleSpec
	err := r.db.Pool().QueryRow(ctx, `select p.extension_doodles, s.code, s.language
		from public.problems p join public.solutions s on s.problem_id = p.id and s.is_primary
		where p.id = $1 and p.extension_pack_id is not null and p.archived_at is null
		  and p.extension_doodles is not null`, id).Scan(&spec.raw, &spec.code, &spec.language)
	if database.IsNoRows(err) {
		return spec, nil
	}
	return spec, err
}

type doodlesLocked struct {
	Locked bool                      `json:"locked"`
	Unlock entitlementkit.UnlockHint `json:"unlock"`
}

// handleProblemDoodles serves GET /api/content/problems/{id}/doodles: the
// problem's doodle explainer, to exactly the viewers the problem page shows
// the solution to. Others get 403 with the same unlock hint the page carries,
// so the client opens the matching sign-in or upgrade prompt.
//
// `?method=<approachId>` asks for an alternate solution's explainer instead.
// It loads the full problem so the decision is the one the problem payload
// made: the explainer opens only while that alternate's code survives this
// viewer's gate in some language (alternates are a Pro benefit unless learning
// is free).
func (h *Handler) handleProblemDoodles(w http.ResponseWriter, r *http.Request) {
	setPersonalizedContentCacheHeaders(w)
	id, idOK := pathID(w, r)
	if !idOK {
		return
	}
	// A retired twin opens its canonical problem's doodles, as the problem
	// page does (gatedContentProblem); its own explainer left with the item.
	id = itemalias.Canonical(id)
	method := strings.TrimSpace(r.URL.Query().Get("method"))
	if method != "" && (len(method) > 96 || !scribbleMethodID.MatchString(method)) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	specs, err := loadScribbleSpecs()
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "doodles unavailable")
		return
	}
	p, refs, err := h.gatedContentProblem(r, id, method == "")
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	spec, ok := scribbleSpecFor(specs, id, refs, method)
	var packSpec packDoodleSpec
	if p != nil && !ok && method == "" && refs.canonicalID != "" {
		if loader, supported := h.repo.(interface {
			contentPackDoodles(context.Context, string) (packDoodleSpec, error)
		}); supported {
			packSpec, err = loader.contentPackDoodles(r.Context(), refs.canonicalID)
			if err != nil {
				httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "doodles unavailable")
				return
			}
			if len(packSpec.raw) > 0 {
				spec.raw, ok = packSpec.raw, true
			}
		}
	}
	if p == nil || !ok {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if p.Locked {
		httputil.WriteJSON(w, http.StatusForbidden, doodlesLocked{Locked: true, Unlock: p.Unlock})
		return
	}
	if len(packSpec.raw) > 0 {
		full, _, err := h.gatedContentProblem(r, id, false)
		if err != nil {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
			return
		}
		if full == nil {
			httputil.WriteErr(w, http.StatusNotFound, "not found")
			return
		}
		if full.Locked {
			httputil.WriteJSON(w, http.StatusForbidden, doodlesLocked{Locked: true, Unlock: full.Unlock})
			return
		}
		if !slices.ContainsFunc(full.Solutions, func(solution ContentSolution) bool {
			return solution.IsPrimary && solution.Code == packSpec.code && solution.Language == packSpec.language
		}) {
			httputil.WriteJSON(w, http.StatusForbidden, doodlesLocked{Locked: true, Unlock: entitlementkit.UnlockHint{
				Locked: true, RequiredEntitlement: entitlementkit.FlagExtraSolutions,
			}})
			return
		}
	}
	if method != "" && !alternateServed(p, method, spec.file) {
		httputil.WriteJSON(w, http.StatusForbidden, doodlesLocked{Locked: true, Unlock: entitlementkit.UnlockHint{
			Locked:              true,
			RequiredEntitlement: entitlementkit.FlagExtraSolutions,
		}})
		return
	}
	redacted, err := redactDoodleSpecCode(spec.raw)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "doodles unavailable")
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(redacted)
}

// redactDoodleSpecCode removes verbatim reference solution code from any
// "kind": "code" step in a doodle explainer so /doodles never serves unrecorded
// solution source, while preserving step intuition and line-note metadata.
func redactDoodleSpecCode(raw json.RawMessage) (json.RawMessage, error) {
	var spec map[string]any
	if err := json.Unmarshal(raw, &spec); err != nil {
		return nil, err
	}
	steps, _ := spec["steps"].([]any)
	for _, entry := range steps {
		step, ok := entry.(map[string]any)
		if !ok {
			continue
		}
		scene, ok := step["scene"].(map[string]any)
		if !ok {
			continue
		}
		if kind, _ := scene["kind"].(string); kind == "code" {
			scene["code"] = ""
		}
	}
	return json.Marshal(spec)
}
