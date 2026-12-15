package youtubestudio

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"net/url"
	"regexp"
	"sort"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/jackc/pgx/v5"
)

var resourceLanes = map[string]bool{
	"ideas": true, "script": true, "record": true, "edit": true,
	"images": true, "footage": true, "sound": true, "post": true,
}

var resourceIDPattern = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,80}$`)

type YouTubeResourceSource struct {
	URL   string `json:"url"`
	Forge string `json:"forge"`
}

type YouTubeResourceRecord struct {
	ID        string                 `json:"id"`
	Name      string                 `json:"name"`
	URL       string                 `json:"url"`
	Lane      string                 `json:"lane"`
	Summary   string                 `json:"summary"`
	License   string                 `json:"license"`
	Source    *YouTubeResourceSource `json:"source,omitempty"`
	SortOrder int                    `json:"sortOrder"`
	// ArchivedAt hides a link from the working list; it stays readable and
	// restorable under the Archived view. A re-seed never clears it.
	ArchivedAt *time.Time `json:"archivedAt,omitempty"`
	UpdatedAt  time.Time  `json:"updatedAt"`
}

type resourceLibraryResponse struct {
	Resources []*YouTubeResourceRecord `json:"resources"`
	SeededAt  *time.Time               `json:"seededAt"`
	Persisted string                   `json:"persisted"`
}

type resourceWrite struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	URL         string `json:"url"`
	Lane        string `json:"lane"`
	Summary     string `json:"summary"`
	License     string `json:"license"`
	SourceURL   string `json:"sourceUrl"`
	SourceForge string `json:"sourceForge"`
	SortOrder   *int   `json:"sortOrder"`
	// Archived archives (true) or restores (false) the link on update; when
	// it is absent the link keeps its archive state.
	Archived *bool `json:"archived"`
}

func cloneResource(src *YouTubeResourceRecord) *YouTubeResourceRecord {
	if src == nil {
		return nil
	}
	cp := *src
	if src.Source != nil {
		source := *src.Source
		cp.Source = &source
	}
	if src.ArchivedAt != nil {
		at := *src.ArchivedAt
		cp.ArchivedAt = &at
	}
	return &cp
}

func resetYouTubeResourceMem() {
	globalYouTubeMemStore.mu.Lock()
	defer globalYouTubeMemStore.mu.Unlock()
	globalYouTubeMemStore.resources = map[string]*YouTubeResourceRecord{}
	globalYouTubeMemStore.resourcesSeededAt = nil
}

func normalizeResourceURL(raw string) (string, error) {
	raw = strings.TrimSpace(raw)
	parsed, err := url.Parse(raw)
	if err != nil || parsed.Host == "" || parsed.User != nil || (parsed.Scheme != "https" && parsed.Scheme != "http") {
		return "", errors.New("use an https link")
	}
	if parsed.Scheme != "https" {
		return "", errors.New("use an https link")
	}
	return parsed.String(), nil
}

func inferResourceForge(rawURL, explicit string) string {
	explicit = strings.TrimSpace(explicit)
	switch explicit {
	case "github", "gitlab", "other":
		return explicit
	}
	if rawURL == "" {
		return ""
	}
	parsed, err := url.Parse(rawURL)
	if err != nil {
		return "other"
	}
	host := strings.ToLower(parsed.Hostname())
	switch {
	case host == "github.com":
		return "github"
	case host == "gitlab.com" || strings.HasPrefix(host, "gitlab."):
		return "gitlab"
	default:
		return "other"
	}
}

func resourceSlug(name string) string {
	name = strings.ToLower(strings.TrimSpace(name))
	var b strings.Builder
	prevDash := false
	for _, r := range name {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') {
			b.WriteRune(r)
			prevDash = false
			continue
		}
		if !prevDash && b.Len() > 0 {
			b.WriteByte('-')
			prevDash = true
		}
	}
	slug := strings.Trim(b.String(), "-")
	if slug == "" {
		slug = "resource"
	}
	if len(slug) > 48 {
		slug = strings.Trim(slug[:48], "-")
	}
	return slug
}

func newResourceID(name string) string {
	var buf [3]byte
	_, _ = rand.Read(buf[:])
	return resourceSlug(name) + "-" + hex.EncodeToString(buf[:])
}

func validateResourceWrite(input resourceWrite, requireID bool) (*YouTubeResourceRecord, string, error) {
	name := strings.TrimSpace(input.Name)
	if name == "" || utf8.RuneCountInString(name) > 160 {
		return nil, "", errors.New("name is required")
	}
	link, err := normalizeResourceURL(input.URL)
	if err != nil {
		return nil, "", err
	}
	if utf8.RuneCountInString(link) > 500 {
		return nil, "", errors.New("link is too long")
	}
	lane := strings.TrimSpace(input.Lane)
	if !resourceLanes[lane] {
		return nil, "", errors.New("choose a category")
	}
	summary := strings.TrimSpace(input.Summary)
	license := strings.TrimSpace(input.License)
	if utf8.RuneCountInString(summary) > 800 || utf8.RuneCountInString(license) > 800 {
		return nil, "", errors.New("the note is too long")
	}
	sourceURL := ""
	if strings.TrimSpace(input.SourceURL) != "" {
		sourceURL, err = normalizeResourceURL(input.SourceURL)
		if err != nil {
			return nil, "", errors.New("source link must be https")
		}
	}
	id := strings.TrimSpace(input.ID)
	if requireID {
		if !resourceIDPattern.MatchString(id) {
			return nil, "", errors.New("resource id is invalid")
		}
	} else if id != "" && !resourceIDPattern.MatchString(id) {
		return nil, "", errors.New("resource id is invalid")
	}
	sortOrder := 0
	if input.SortOrder != nil {
		sortOrder = *input.SortOrder
	}
	rec := &YouTubeResourceRecord{
		ID:        id,
		Name:      name,
		URL:       link,
		Lane:      lane,
		Summary:   summary,
		License:   license,
		SortOrder: sortOrder,
		UpdatedAt: time.Now().UTC(),
	}
	if sourceURL != "" {
		rec.Source = &YouTubeResourceSource{URL: sourceURL, Forge: inferResourceForge(sourceURL, input.SourceForge)}
	}
	return rec, id, nil
}

func sortResources(list []*YouTubeResourceRecord) {
	sort.Slice(list, func(i, j int) bool {
		if list[i].SortOrder != list[j].SortOrder {
			return list[i].SortOrder < list[j].SortOrder
		}
		if list[i].Name != list[j].Name {
			return list[i].Name < list[j].Name
		}
		return list[i].ID < list[j].ID
	})
}

func listResourcesMem() ([]*YouTubeResourceRecord, *time.Time) {
	globalYouTubeMemStore.mu.RLock()
	defer globalYouTubeMemStore.mu.RUnlock()
	if globalYouTubeMemStore.resources == nil {
		return []*YouTubeResourceRecord{}, nil
	}
	out := make([]*YouTubeResourceRecord, 0, len(globalYouTubeMemStore.resources))
	for _, rec := range globalYouTubeMemStore.resources {
		out = append(out, cloneResource(rec))
	}
	sortResources(out)
	if globalYouTubeMemStore.resourcesSeededAt == nil {
		return out, nil
	}
	seeded := *globalYouTubeMemStore.resourcesSeededAt
	return out, &seeded
}

func (h *Handler) listResourcesDB(ctx context.Context) ([]*YouTubeResourceRecord, *time.Time, error) {
	pool := h.db.Pool()
	var seededAt *time.Time
	err := pool.QueryRow(ctx, `SELECT seeded_at FROM public.youtube_studio_resource_meta WHERE singleton`).Scan(&seededAt)
	if errors.Is(err, pgx.ErrNoRows) {
		seededAt = nil
	} else if err != nil {
		return nil, nil, err
	}
	rows, err := pool.Query(ctx, `
		SELECT id, name, url, lane, summary, license_note, source_url, source_forge, sort_order, archived_at, updated_at
		FROM public.youtube_studio_resources
		ORDER BY sort_order ASC, name ASC, id ASC
	`)
	if err != nil {
		return nil, nil, err
	}
	defer rows.Close()
	list := []*YouTubeResourceRecord{}
	for rows.Next() {
		rec := &YouTubeResourceRecord{}
		var sourceURL, sourceForge string
		if err := rows.Scan(&rec.ID, &rec.Name, &rec.URL, &rec.Lane, &rec.Summary, &rec.License, &sourceURL, &sourceForge, &rec.SortOrder, &rec.ArchivedAt, &rec.UpdatedAt); err != nil {
			return nil, nil, err
		}
		if sourceURL != "" {
			rec.Source = &YouTubeResourceSource{URL: sourceURL, Forge: sourceForge}
		}
		list = append(list, rec)
	}
	return list, seededAt, rows.Err()
}

func (h *Handler) listStudioResources(ctx context.Context) ([]*YouTubeResourceRecord, *time.Time, string, error) {
	if h.dbAvailable() {
		list, seededAt, err := h.listResourcesDB(ctx)
		if err != nil {
			return nil, nil, "", err
		}
		return list, seededAt, "database", nil
	}
	list, seededAt := listResourcesMem()
	return list, seededAt, "memory", nil
}

func writeResourceLibrary(w http.ResponseWriter, list []*YouTubeResourceRecord, seededAt *time.Time, persisted string) {
	if list == nil {
		list = []*YouTubeResourceRecord{}
	}
	httputil.WriteJSON(w, http.StatusOK, resourceLibraryResponse{
		Resources: list,
		SeededAt:  seededAt,
		Persisted: persisted,
	})
}

func (h *Handler) handleYouTubeStudioListResources(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	if !h.youtubeStudioViewer(w, r) {
		return
	}
	list, seededAt, persisted, err := h.listStudioResources(r.Context())
	if err != nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "the resource library is unavailable")
		return
	}
	writeResourceLibrary(w, list, seededAt, persisted)
}

func seedResourcesMem(items []*YouTubeResourceRecord) ([]*YouTubeResourceRecord, *time.Time) {
	globalYouTubeMemStore.mu.Lock()
	defer globalYouTubeMemStore.mu.Unlock()
	if globalYouTubeMemStore.resources == nil {
		globalYouTubeMemStore.resources = map[string]*YouTubeResourceRecord{}
	}
	if globalYouTubeMemStore.resourcesSeededAt == nil {
		now := time.Now().UTC()
		for _, rec := range items {
			if rec == nil || rec.ID == "" {
				continue
			}
			if _, exists := globalYouTubeMemStore.resources[rec.ID]; exists {
				continue
			}
			globalYouTubeMemStore.resources[rec.ID] = cloneResource(rec)
		}
		globalYouTubeMemStore.resourcesSeededAt = &now
	}
	out := make([]*YouTubeResourceRecord, 0, len(globalYouTubeMemStore.resources))
	for _, rec := range globalYouTubeMemStore.resources {
		out = append(out, cloneResource(rec))
	}
	sortResources(out)
	seeded := *globalYouTubeMemStore.resourcesSeededAt
	return out, &seeded
}

// seedResourcesDB applies the seed once per database; applied reports whether
// this call was the one that did.
func (h *Handler) seedResourcesDB(ctx context.Context, items []*YouTubeResourceRecord) (list []*YouTubeResourceRecord, seededAt *time.Time, applied bool, err error) {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return nil, nil, false, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if _, err := tx.Exec(ctx, `
		INSERT INTO public.youtube_studio_resource_meta (singleton, seeded_at)
		VALUES (TRUE, NULL)
		ON CONFLICT (singleton) DO NOTHING
	`); err != nil {
		return nil, nil, false, err
	}
	if err := tx.QueryRow(ctx, `SELECT seeded_at FROM public.youtube_studio_resource_meta WHERE singleton FOR UPDATE`).Scan(&seededAt); err != nil {
		return nil, nil, false, err
	}
	if seededAt == nil {
		now := time.Now().UTC()
		for _, rec := range items {
			if rec == nil {
				continue
			}
			sourceURL, sourceForge := "", ""
			if rec.Source != nil {
				sourceURL = rec.Source.URL
				sourceForge = rec.Source.Forge
			}
			if _, err := tx.Exec(ctx, `
				INSERT INTO public.youtube_studio_resources (
					id, name, url, lane, summary, license_note, source_url, source_forge, sort_order, updated_at
				) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
				ON CONFLICT (id) DO NOTHING
			`, rec.ID, rec.Name, rec.URL, rec.Lane, rec.Summary, rec.License, sourceURL, sourceForge, rec.SortOrder, rec.UpdatedAt); err != nil {
				return nil, nil, false, err
			}
		}
		if _, err := tx.Exec(ctx, `UPDATE public.youtube_studio_resource_meta SET seeded_at = $1 WHERE singleton`, now); err != nil {
			return nil, nil, false, err
		}
		seededAt = &now
		applied = true
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, nil, false, err
	}
	list, seededAt, err = h.listResourcesDB(ctx)
	return list, seededAt, applied, err
}

func decodeResourceSeed(r *http.Request) ([]*YouTubeResourceRecord, error) {
	var payload struct {
		Resources []resourceWrite `json:"resources"`
	}
	if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
		return nil, errors.New("invalid resource library")
	}
	if len(payload.Resources) == 0 || len(payload.Resources) > 400 {
		return nil, errors.New("the library seed is empty")
	}
	out := make([]*YouTubeResourceRecord, 0, len(payload.Resources))
	seen := map[string]bool{}
	for i, input := range payload.Resources {
		if input.SortOrder == nil {
			order := i
			input.SortOrder = &order
		}
		rec, _, err := validateResourceWrite(input, true)
		if err != nil {
			return nil, err
		}
		if seen[rec.ID] {
			continue
		}
		seen[rec.ID] = true
		out = append(out, rec)
	}
	if len(out) == 0 {
		return nil, errors.New("the library seed is empty")
	}
	return out, nil
}
