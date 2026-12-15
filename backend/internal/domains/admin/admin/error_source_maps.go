package admin

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"path"
	"regexp"
	"strconv"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/go-sourcemap/sourcemap"
)

var errorArtifactID = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9_.-]{0,179}$`)
var browserStackLocation = regexp.MustCompile(`https?://[^\s)]+\.js:(\d+):(\d+)`)

func (h *Handler) handleUploadErrorSourceMap(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageSiteConfig)
	if !ok {
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, 503, "database unavailable")
		return
	}
	release, asset := r.PathValue("release"), r.PathValue("asset")
	if len(release) > 60 || !errorArtifactID.MatchString(release) || !errorArtifactID.MatchString(asset) || !strings.HasSuffix(asset, ".js") {
		httputil.WriteErr(w, 400, "invalid release or JavaScript asset")
		return
	}
	raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 8<<20))
	if err != nil {
		httputil.WriteErr(w, 413, "source map exceeds 8 MiB")
		return
	}
	var header struct {
		Version int    `json:"version"`
		File    string `json:"file"`
	}
	if json.Unmarshal(raw, &header) != nil || header.Version != 3 || (header.File != "" && path.Base(header.File) != asset) {
		httputil.WriteErr(w, 400, "source map does not match asset")
		return
	}
	if _, err := sourcemap.Parse(asset+".map", raw); err != nil {
		httputil.WriteErr(w, 400, "invalid source map")
		return
	}
	tx, err := h.db.Pool().Begin(r.Context())
	if err != nil {
		httputil.WriteErr(w, 500, "source map storage unavailable")
		return
	}
	defer tx.Rollback(r.Context())
	result, err := tx.Exec(r.Context(), `insert into public.error_source_maps(release_id,asset,source_map) values($1,$2,$3::jsonb) on conflict(release_id,asset) do nothing`, release, asset, string(raw))
	if err != nil {
		httputil.WriteErr(w, 500, "source map storage failed")
		return
	}
	if result.RowsAffected() == 0 {
		var identical bool
		if err := tx.QueryRow(r.Context(), `select source_map = $3::jsonb from public.error_source_maps where release_id=$1 and asset=$2`, release, asset, string(raw)).Scan(&identical); err == nil && identical {
			httputil.WriteJSON(w, 200, map[string]bool{"ok": true, "alreadyStored": true})
			return
		}
		httputil.WriteErr(w, 409, "this release already has a map for this asset")
		return
	}
	if err := insertAudit(r.Context(), tx, actor, r, auditEntry{Action: auditUpdate, Resource: "error_source_maps", RecordID: release + "/" + asset, Summary: "Stored private error source map"}); err != nil {
		httputil.WriteErr(w, 500, "source map audit failed")
		return
	}
	if err := tx.Commit(r.Context()); err != nil {
		httputil.WriteErr(w, 500, "source map storage failed")
		return
	}
	httputil.WriteJSON(w, 201, map[string]bool{"ok": true})
}

func (h *Handler) symbolicateErrorStack(r *http.Request, release, stack string) string {
	return h.newErrorStackSymbolicator(r).symbolicate(release, stack)
}

// errorStackSymbolicator resolves stack frames for one request, reading and
// parsing each (release, asset) map (up to 8 MiB) at most once, misses included.
type errorStackSymbolicator struct {
	ctx  context.Context
	load func(ctx context.Context, release, asset string) ([]byte, error)
	maps map[[2]string]*sourcemap.Consumer
}

// maxSymbolicatorLoads bounds the distinct (release, asset) maps one request
// reads. Release and frames come from the public crash beacon, so reports
// built with a fresh release and hundreds of frames each turned opening one
// error group into tens of thousands of sequential source-map reads.
const maxSymbolicatorLoads = 64

func (h *Handler) newErrorStackSymbolicator(r *http.Request) *errorStackSymbolicator {
	return &errorStackSymbolicator{ctx: r.Context(), load: h.loadErrorSourceMap, maps: map[[2]string]*sourcemap.Consumer{}}
}

func (h *Handler) loadErrorSourceMap(ctx context.Context, release, asset string) ([]byte, error) {
	var raw []byte
	err := h.db.Pool().QueryRow(ctx, `select source_map from public.error_source_maps where release_id=$1 and asset=$2`, release, asset).Scan(&raw)
	return raw, err
}

func (s *errorStackSymbolicator) consumer(release, asset string) *sourcemap.Consumer {
	key := [2]string{release, asset}
	if consumer, ok := s.maps[key]; ok {
		return consumer
	}
	var consumer *sourcemap.Consumer
	if len(s.maps) >= maxSymbolicatorLoads {
		return nil
	}
	if raw, err := s.load(s.ctx, release, asset); err == nil {
		if parsed, err := sourcemap.Parse(asset+".map", raw); err == nil {
			consumer = parsed
		}
	}
	s.maps[key] = consumer
	return consumer
}

func (s *errorStackSymbolicator) symbolicate(release, stack string) string {
	if release == "" || stack == "" {
		return ""
	}
	changed := false
	mapped := browserStackLocation.ReplaceAllStringFunc(stack, func(location string) string {
		parts := browserStackLocation.FindStringSubmatch(location)
		line, _ := strconv.Atoi(parts[1])
		column, _ := strconv.Atoi(parts[2])
		parsed, err := url.Parse(strings.TrimSuffix(location, ":"+parts[1]+":"+parts[2]))
		if err != nil || line < 1 || column < 1 {
			return location
		}
		consumer := s.consumer(release, path.Base(parsed.Path))
		if consumer == nil {
			return location
		}
		file, name, originalLine, originalColumn, ok := consumer.Source(line, column-1)
		if !ok {
			return location
		}
		changed = true
		if name != "" {
			file = name + " (" + file + ")"
		}
		return file + ":" + strconv.Itoa(originalLine) + ":" + strconv.Itoa(originalColumn+1)
	})
	if !changed {
		return ""
	}
	return mapped
}
