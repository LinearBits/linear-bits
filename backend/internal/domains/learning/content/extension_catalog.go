package content

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"regexp"
	"strings"

	"github.com/jackc/pgx/v5"
)

const maxExtensionCatalogBytes = 32 << 20

var extensionID = regexp.MustCompile(`^[a-z0-9]+(-[a-z0-9]+)*$`)

type extensionCatalog struct {
	Schema int             `json:"schema"`
	Packs  []extensionPack `json:"packs"`
}

type extensionPack struct {
	ID           string                     `json:"id"`
	Version      string                     `json:"version"`
	Title        string                     `json:"title"`
	TrackSection string                     `json:"trackSection,omitempty"`
	TrackSummary string                     `json:"trackSummary,omitempty"`
	TrackIcon    string                     `json:"trackIcon,omitempty"`
	Courses      []extensionCourse          `json:"courses"`
	Migrations   []extensionCourseMigration `json:"migrations,omitempty"`
}

type extensionCourse struct {
	ID      string           `json:"id"`
	Title   string           `json:"title"`
	Summary string           `json:"summary"`
	Topics  []extensionTopic `json:"topics"`
}

type extensionTopic struct {
	ID          string                `json:"id"`
	Title       string                `json:"title"`
	Summary     string                `json:"summary"`
	Lessons     []extensionLesson     `json:"lessons"`
	Problems    []extensionProblem    `json:"problems"`
	Checkpoints []extensionCheckpoint `json:"checkpoints"`
	Browse      *extensionTopicBrowse `json:"browse,omitempty"`
}

type extensionTopicBrowse struct {
	Title       string `json:"title"`
	Summary     string `json:"summary"`
	Description string `json:"description"`
	Icon        string `json:"icon"`
}

type extensionLesson struct {
	ID                 string            `json:"id"`
	Title              string            `json:"title"`
	Summary            string            `json:"summary"`
	EstimatedMinutes   *int              `json:"estimatedMinutes"`
	ContentVersion     string            `json:"contentVersion"`
	LearningObjectives []string          `json:"learningObjectives"`
	SkillIDs           []string          `json:"skillIds"`
	Tags               []string          `json:"tags"`
	Prereqs            []string          `json:"prereqs"`
	Blocks             []json.RawMessage `json:"blocks"`
	Book               json.RawMessage   `json:"book"`
	NotebookContent    json.RawMessage   `json:"notebookContent,omitempty"`
	NotebookComic      json.RawMessage   `json:"notebookComic,omitempty"`
}

// extensionLessonBook is a pack lesson's study extras (PackLesson.book). The
// catalog build checks the doodle layout rules in full; the API checks shape
// and size, then files each part where the notebook skin reads it.
type extensionLessonBook struct {
	Definition    json.RawMessage `json:"definition"`
	Anatomy       json.RawMessage `json:"anatomy"`
	NestedCircles json.RawMessage `json:"nestedCircles"`
	VerbFlow      json.RawMessage `json:"verbFlow"`
	Comic         json.RawMessage `json:"comic"`
	Quiz          []struct {
		Prompt      string   `json:"prompt"`
		Choices     []string `json:"choices"`
		AnswerIndex int      `json:"answerIndex"`
		Explanation string   `json:"explanation"`
	} `json:"quiz"`
	Animation json.RawMessage `json:"animation"`
	Doodles   json.RawMessage `json:"doodles"`
	Game      string          `json:"game"`
	Similar   []string        `json:"similar"`
}

const maxExtensionLessonBookBytes = 512 << 10

// Lesson block kinds a pack may ship. Blocks that reference core items or load
// third-party media (problemRef, media, embed, html) stay core-only.
var extensionLessonBlockKinds = map[string]bool{
	"heading": true, "prose": true, "callout": true, "code": true, "list": true,
	"steps": true, "keyPoints": true, "divider": true, "image": true, "table": true,
}

type extensionProblem struct {
	ID              string          `json:"id"`
	Title           string          `json:"title"`
	Summary         string          `json:"summary"`
	Difficulty      string          `json:"difficulty"`
	Narrative       string          `json:"narrative"`
	Prereqs         []string        `json:"prereqs"`
	TimeComplexity  string          `json:"timeComplexity"`
	SpaceComplexity string          `json:"spaceComplexity"`
	Tags            []string        `json:"tags"`
	Required        *bool           `json:"requiredForCompletion,omitempty"`
	Doodles         json.RawMessage `json:"doodles,omitempty"`
	Solutions       []struct {
		Language string `json:"language"`
		File     string `json:"file"`
		Code     string `json:"code"`
	} `json:"solutions"`
	Animations []struct {
		ID      string `json:"id"`
		Label   string `json:"label"`
		Default bool   `json:"default"`
	} `json:"animations"`
}

type extensionCheckpoint struct {
	ID                 string          `json:"id"`
	Title              string          `json:"title"`
	Summary            string          `json:"summary"`
	EstimatedMinutes   *int            `json:"estimatedMinutes"`
	ContentVersion     string          `json:"contentVersion"`
	Prereqs            []string        `json:"prereqs"`
	SkillIDs           []string        `json:"skillIds"`
	LearningObjectives []string        `json:"learningObjectives"`
	Questions          json.RawMessage `json:"questions"`
}

func decodeExtensionJSON(raw []byte, value any) error {
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(value); err != nil {
		return err
	}
	if err := decoder.Decode(new(any)); err != io.EOF {
		return fmt.Errorf("unexpected data after extension catalog")
	}
	return nil
}

func readExtensionCatalog(path string) (extensionCatalog, string, error) {
	var catalog extensionCatalog
	file, err := os.Open(path)
	if err != nil {
		return catalog, "", err
	}
	defer file.Close()
	raw, err := io.ReadAll(io.LimitReader(file, maxExtensionCatalogBytes+1))
	if err != nil {
		return catalog, "", err
	}
	if len(raw) > maxExtensionCatalogBytes {
		return catalog, "", fmt.Errorf("extension catalog exceeds %d bytes", maxExtensionCatalogBytes)
	}
	var envelope struct {
		Digest  string          `json:"digest"`
		Catalog json.RawMessage `json:"catalog"`
	}
	if err := decodeExtensionJSON(raw, &envelope); err != nil {
		return catalog, "", err
	}
	digest := fmt.Sprintf("%x", sha256.Sum256(envelope.Catalog))
	if digest != envelope.Digest {
		return catalog, "", fmt.Errorf("extension catalog checksum mismatch")
	}
	if err := decodeExtensionJSON(envelope.Catalog, &catalog); err != nil {
		return catalog, "", err
	}
	if catalog.Schema != 1 || catalog.Packs == nil {
		return catalog, "", fmt.Errorf("extension catalog requires schema 1 and a packs array")
	}
	if bytes.Contains(envelope.Catalog, []byte(`\u0000`)) {
		return catalog, "", fmt.Errorf("extension catalog contains a NUL character, which PostgreSQL cannot store")
	}
	return catalog, digest, nil
}

type extensionActiveRows map[string]map[string]bool

func (active extensionActiveRows) claim(table, id, prefix, title string) error {
	if !strings.HasPrefix(id, prefix) || len(id) > 200 || !extensionID.MatchString(id) {
		return fmt.Errorf("invalid %s ID %q (expected prefix %q, at most 200 bytes)", table, id, prefix)
	}
	if strings.TrimSpace(title) == "" {
		return fmt.Errorf("missing title for %s %q", table, id)
	}
	if active[table] == nil {
		active[table] = map[string]bool{}
	}
	if active[table][id] {
		return fmt.Errorf("duplicate %s ID %q", table, id)
	}
	active[table][id] = true
	return nil
}

// upsertExtensionRow runs an upsert whose conflict branch only updates rows the
// pack already owns. When it changes nothing, it reports why: the row belongs
// to the built-in catalog or another pack, it is an item of another kind, or a
// checkpoint's stored questions differ without a new contentVersion.
func upsertExtensionRow(ctx context.Context, tx pgx.Tx, table, packID, query, id string, args ...any) error {
	result, err := tx.Exec(ctx, query, append([]any{id}, args...)...)
	if err != nil {
		return fmt.Errorf("%s: %w", id, err)
	}
	if result.RowsAffected() == 1 {
		return nil
	}
	var owner *string
	if err := tx.QueryRow(ctx, `select extension_pack_id from learn.`+table+` where id = $1`, id).Scan(&owner); err != nil {
		return fmt.Errorf("%s %s was not written: %w", table, id, err)
	}
	switch {
	case owner == nil:
		return fmt.Errorf("%s %s already exists in the built-in catalog", table, id)
	case *owner != packID:
		return fmt.Errorf("%s %s belongs to extension pack %q", table, id, *owner)
	case table != "items":
		return fmt.Errorf("%s %s was not written", table, id)
	}
	var kind string
	if err := tx.QueryRow(ctx, `select kind from learn.items where id = $1`, id).Scan(&kind); err != nil {
		return fmt.Errorf("item %s was not written: %w", id, err)
	}
	wanted := map[string]string{"reading": "lesson", "problem": "problem", "quiz": "checkpoint"}
	if expected := extensionItemKind(query); kind != expected {
		return fmt.Errorf("item %s is already a %s; give the %s a new ID", id, wanted[kind], wanted[expected])
	}
	if kind == "quiz" {
		return fmt.Errorf("checkpoint %s has questions that differ from the stored ones (in the pack or from a Content Studio edit) under the same contentVersion; bump contentVersion", id)
	}
	return fmt.Errorf("item %s was not written", id)
}

// extensionItemKind reads which item kind an items upsert writes.
func extensionItemKind(query string) string {
	for _, kind := range []string{"reading", "problem", "quiz"} {
		if strings.Contains(query, "items.kind = '"+kind+"'") {
			return kind
		}
	}
	return ""
}

func (r *Repository) ApplyExtensionCatalog(ctx context.Context, path string) error {
	catalog, digest, err := readExtensionCatalog(path)
	if err != nil {
		return err
	}
	active, err := extensionCatalogRows(catalog)
	if err != nil {
		return err
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if _, err := tx.Exec(ctx, `set local lock_timeout = '15s'`); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `select pg_advisory_xact_lock(hashtextextended('linear-pad-seed:extension-catalog', 0))`); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `select set_config('linearbits.content_writer', 'source', true)`); err != nil {
		return err
	}
	var current string
	if err := tx.QueryRow(ctx, `select coalesce((select digest from learn.extension_catalog_state), '')`).Scan(&current); err != nil {
		return err
	}
	if current == digest {
		return tx.Commit(ctx)
	}

	for _, pack := range catalog.Packs {
		if err := writeExtensionPack(ctx, tx, pack, r.progressMigrator, r.paywalls); err != nil {
			return fmt.Errorf("pack %s: %w", pack.ID, err)
		}
	}
	for _, table := range []string{"items", "problems", "topics", "courses", "browse_categories", "browse_tracks"} {
		ids := make([]string, 0, len(active[table]))
		for id := range active[table] {
			ids = append(ids, id)
		}
		query := `update learn.` + table + ` set archived_at = now()
			where extension_pack_id is not null and archived_at is null and not (id = any($1::text[]))`
		if _, err := tx.Exec(ctx, query, ids); err != nil {
			return err
		}
	}
	if _, err := tx.Exec(ctx, `insert into learn.extension_catalog_state (singleton, digest) values (true, $1)
		on conflict (singleton) do update set digest = excluded.digest`, digest); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return err
	}
	r.cache.invalidateCatalog()
	return nil
}

func writeExtensionPack(ctx context.Context, tx pgx.Tx, pack extensionPack, migrator CourseProgressMigrator, paywalls ProblemPaywallWriter) error {
	track := "ext-" + pack.ID
	icon := "BookOpen"
	legacy := languagePackCourseID(pack.ID) != ""
	pending, err := pendingCourseMigrations(ctx, tx, pack)
	if err != nil {
		return err
	}
	var adopted map[string]bool
	if legacy {
		track = languagePackCourseID(pack.ID)
		icon = "Braces"
		if len(pack.Migrations) == 0 || pendingAdoption(pending) {
			adopted, err = adoptLanguagePack(ctx, tx, pack.ID, pack.Courses[0])
			if err != nil {
				return err
			}
		}
	}
	if pack.TrackIcon != "" {
		icon = pack.TrackIcon
	}
	if err := upsertExtensionRow(ctx, tx, "browse_tracks", pack.ID, `insert into learn.browse_tracks (id, extension_pack_id, title, icon, summary, sort_order)
		values ($1, $2, $3, $4, $5, 10000)
		on conflict (id) do update set title = excluded.title, icon = excluded.icon,
			summary = coalesce(nullif(excluded.summary, ''), browse_tracks.summary), archived_at = null
	where browse_tracks.extension_pack_id = excluded.extension_pack_id`, track, pack.ID, pack.Title, icon, pack.TrackSummary); err != nil {
		return err
	}
	family := extensionCourseFamily(pack)
	for index, course := range pack.Courses {
		if err := writeExtensionCourse(ctx, tx, paywalls, pack.ID, track, icon, family, index, course, legacy, adopted); err != nil {
			return err
		}
	}
	return applyCourseMigrations(ctx, tx, pack.ID, pending, migrator)
}

func extensionCourseFamily(pack extensionPack) string {
	switch pack.ID {
	case "go":
		return "Go"
	case "java":
		return "Java"
	case "python":
		return "Python"
	case "math":
		return "Mathematics"
	}
	switch strings.TrimSpace(pack.TrackSection) {
	case "Mathematics":
		return "Mathematics"
	case "Data Structures", "DataStructures":
		return "DataStructures"
	case "Algorithms":
		return "Algorithms"
	case "Design":
		return "Design"
	case "Go":
		return "Go"
	case "Java":
		return "Java"
	case "Python":
		return "Python"
	}
	return "Other"
}

func nonNilStrings(values []string) []string {
	if values == nil {
		return []string{}
	}
	return values
}

func extensionItemSkills(explicit []string, topicID, courseID string, tags []string) []string {
	if len(explicit) > 0 {
		return explicit
	}
	seen := map[string]bool{}
	out := make([]string, 0, 2+len(tags))
	for _, candidate := range append([]string{topicID, courseID}, tags...) {
		id := strings.TrimSpace(candidate)
		if id == "" || seen[id] {
			continue
		}
		seen[id] = true
		out = append(out, id)
	}
	return out
}

func extensionItemObjectives(explicit []string, fallback string) []string {
	if len(explicit) > 0 {
		return explicit
	}
	text := strings.TrimSpace(fallback)
	if text == "" {
		return []string{}
	}
	return []string{text}
}
