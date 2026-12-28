package admin

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/safe"
)

func (h *Handler) registerSearchRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/search", h.handleGlobalSearch)
}

type searchHit struct {
	Resource      string `json:"resource"`
	ResourceLabel string `json:"resourceLabel"`
	Icon          string `json:"icon"`
	ID            string `json:"id"`
	Label         string `json:"label"`
}

// labelColumn picks a human display column for global-search results.
func (d resourceDef) labelColumn() string {
	for _, p := range []string{"title", "name", "label", "email", "slug", "summary"} {
		if f, ok := d.field(p); ok && !f.Sensitive {
			return p
		}
	}
	for _, col := range d.Searchable {
		if f, ok := d.field(col); ok && !f.Sensitive {
			return col
		}
	}
	return d.PK
}

const maxGlobalSearchQuery = 100

// handleGlobalSearch fans out a single query across every resource the caller
// can access (respecting each Perm + Searchable), returning a capped, ranked set
// for the command palette.
func (h *Handler) handleGlobalSearch(w http.ResponseWriter, r *http.Request) {
	p, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	// Every resource is a sequential scan for q; a pasted page of text ran
	// dozens of them at once.
	if utf8.RuneCountInString(q) > maxGlobalSearchQuery {
		httputil.WriteErr(w, http.StatusBadRequest, fmt.Sprintf("search text must be at most %d characters", maxGlobalSearchQuery))
		return
	}
	if len(q) < 3 {
		httputil.WriteJSON(w, http.StatusOK, searchResultsResponse{Results: []searchHit{}})
		return
	}
	pattern := likeContains(q)
	const perResource = 5
	const totalCap = 40

	type resourceQuery struct {
		def   resourceDef
		query string
	}
	queries := make([]resourceQuery, 0, len(adminResourceList))
	for _, d := range adminResourceList {
		d = h.resolveResourceDef(d)
		if d.Table == "" || !d.hasKey() || len(d.Searchable) == 0 || d.NoGlobalSearch {
			continue
		}
		perm := d.Perm
		if perm == nil {
			perm = permAdmin
		}
		if !perm(p) {
			continue
		}
		ors := make([]string, 0, len(d.Searchable))
		for _, col := range d.Searchable {
			// Same rule as the explorer's buildWhere: a sensitive column is an
			// unaudited extraction oracle around the reveal endpoint.
			if f, ok := d.field(col); ok && !f.Sensitive {
				ors = append(ors, fmt.Sprintf(`cast(%s as text) ilike $1 escape '\'`, quoteIdent(col)))
			}
		}
		if len(ors) == 0 {
			continue
		}
		queries = append(queries, resourceQuery{def: d, query: fmt.Sprintf(
			"select %s::text, cast(%s as text) from %s where (%s) and %s limit %d",
			quoteIdent(d.PK), quoteIdent(d.labelColumn()), d.Table,
			strings.Join(ors, " or "), d.rowScope(), perResource,
		)})
	}

	// Each resource is an independent scan; run a few at once instead of
	// summing their latencies. Results are merged in resource order below, so
	// the ranking and the cap are the same as a sequential pass.
	hits := make([][]searchHit, len(queries))
	group, _ := safe.NewErrGroup(r.Context())
	group.SetLimit(globalSearchParallelism)
	for i, rq := range queries {
		group.Go("admin.search."+rq.def.Name, func(gctx context.Context) error {
			hits[i] = h.searchResource(gctx, rq.def, rq.query, pattern)
			return nil
		})
	}
	_ = group.Wait()

	out := make([]searchHit, 0, totalCap)
	for _, resourceHits := range hits {
		for _, hit := range resourceHits {
			if len(out) >= totalCap {
				break
			}
			out = append(out, hit)
		}
	}
	httputil.WriteJSON(w, http.StatusOK, searchResultsResponse{Results: out})
}

// globalSearchParallelism bounds how many resource scans one palette query
// holds pool connections for at once.
const globalSearchParallelism = 4
