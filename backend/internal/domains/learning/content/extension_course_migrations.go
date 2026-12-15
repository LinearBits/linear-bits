package content

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/itemalias"
	"github.com/jackc/pgx/v5"
)

type extensionItemMove struct {
	From string `json:"from"`
	To   string `json:"to"`
}

type extensionCourseMigration struct {
	ID             string              `json:"id"`
	Kind           string              `json:"kind"`
	CourseID       string              `json:"courseId"`
	SourceCourseID string              `json:"sourceCourseId,omitempty"`
	Items          []extensionItemMove `json:"items,omitempty"`
	Topics         []extensionItemMove `json:"topics,omitempty"`
	Drafts         []extensionItemMove `json:"drafts,omitempty"`
}

func validateCourseMigrations(pack extensionPack) error {
	migrationIDs := map[string]bool{}
	adoption := false
	progressMove := false
	for _, migration := range pack.Migrations {
		if !extensionID.MatchString(migration.ID) || len(migration.ID) > 100 || migrationIDs[migration.ID] {
			return fmt.Errorf("invalid or repeated course migration %q", migration.ID)
		}
		migrationIDs[migration.ID] = true
		switch migration.Kind {
		case "adopt-course":
			if migration.CourseID == "" || migration.CourseID != languagePackCourseID(pack.ID) ||
				adoption || migration.SourceCourseID != "" || len(migration.Items)+len(migration.Topics)+len(migration.Drafts) > 0 {
				return fmt.Errorf("unauthorized course adoption %q", migration.ID)
			}
			adoption = true
		case "move-course-progress":
			if progressMove {
				return fmt.Errorf("repeated course progress migration %q", migration.ID)
			}
			if err := validateCourseProgressMove(pack, migration); err != nil {
				return err
			}
			progressMove = true
		case "rename-items":
			if err := validateItemRenames(pack, migration); err != nil {
				return err
			}
		default:
			return fmt.Errorf("unsupported course migration %q", migration.Kind)
		}
	}
	if len(pack.Migrations) > 0 && languagePackCourseID(pack.ID) != "" && !adoption {
		return fmt.Errorf("published course %s needs its ownership migration", languagePackCourseID(pack.ID))
	}
	return nil
}

func validateCourseProgressMove(pack extensionPack, migration extensionCourseMigration) error {
	// Historical built-in ownership is granted by the platform. The eligible
	// predecessor and item relationships are bounded before any learner rows move.
	if pack.ID != "math" || migration.SourceCourseID != "mathematics" || migration.CourseID != "ext-math-calculus" ||
		len(migration.Items) == 0 || len(migration.Items) > 100 {
		return fmt.Errorf("unauthorized course progress migration %q", migration.ID)
	}
	targets := map[string]bool{}
	topics := map[string]bool{}
	for _, course := range pack.Courses {
		if course.ID != migration.CourseID {
			continue
		}
		for _, topic := range course.Topics {
			topics[topic.ID] = true
			for _, item := range topic.Lessons {
				targets[item.ID] = true
			}
			for _, item := range topic.Checkpoints {
				targets[item.ID] = true
			}
		}
	}
	sources := map[string]bool{}
	for _, topic := range migration.Topics {
		if !strings.HasPrefix(topic.From, "math-") || !extensionID.MatchString(topic.From) ||
			len(topic.From) > 200 || sources[topic.From] || !topics[topic.To] {
			return fmt.Errorf("invalid course migration topic %q → %q", topic.From, topic.To)
		}
		sources[topic.From] = true
		delete(topics, topic.To)
	}
	for _, item := range migration.Items {
		recognized := strings.HasPrefix(item.From, "math-") || item.From == "mathematics-checkpoint"
		if !recognized || !extensionID.MatchString(item.From) || len(item.From) > 200 ||
			sources[item.From] || !targets[item.To] {
			return fmt.Errorf("invalid course migration item %q → %q", item.From, item.To)
		}
		sources[item.From] = true
		delete(targets, item.To)
	}
	return validateDraftMoves(migration, sources)
}

// validateItemRenames bounds a pack's renames of its own lessons and
// checkpoints: each retired ID has left the pack and names a distinct lesson or
// checkpoint of the migration's course, so applying it only re-keys learner
// rows the pack's earlier release recorded. Problem and course IDs are not
// renamable; their evidence is wider than these rows.
func validateItemRenames(pack extensionPack, migration extensionCourseMigration) error {
	if migration.SourceCourseID != "" || len(migration.Topics) > 0 ||
		len(migration.Items) == 0 || len(migration.Items) > 500 {
		return fmt.Errorf("invalid item rename migration %q", migration.ID)
	}
	published := map[string]bool{}
	targets := map[string]bool{}
	for _, course := range pack.Courses {
		published[course.ID] = true
		for _, topic := range course.Topics {
			published[topic.ID] = true
			for _, problem := range topic.Problems {
				published[problem.ID] = true
			}
			for _, item := range topic.Lessons {
				published[item.ID] = true
				targets[item.ID] = course.ID == migration.CourseID
			}
			for _, item := range topic.Checkpoints {
				published[item.ID] = true
				targets[item.ID] = course.ID == migration.CourseID
			}
		}
	}
	if !published[migration.CourseID] {
		return fmt.Errorf("item rename migration %q names unknown course %q", migration.ID, migration.CourseID)
	}
	sources := map[string]bool{}
	for _, item := range migration.Items {
		if !extensionID.MatchString(item.From) || len(item.From) > 200 ||
			published[item.From] || sources[item.From] || !targets[item.To] {
			return fmt.Errorf("invalid item rename %q → %q", item.From, item.To)
		}
		sources[item.From] = true
		delete(targets, item.To)
	}
	return validateDraftMoves(migration, sources)
}

// validateDraftMoves holds each editor draft move to an item move: a draft of
// lesson-<from>-<suffix> may only become lesson-<to>-<suffix>.
func validateDraftMoves(migration extensionCourseMigration, sources map[string]bool) error {
	draftTargets := map[string]bool{}
	for _, draft := range migration.Drafts {
		matched := false
		for _, item := range migration.Items {
			suffix, match := strings.CutPrefix(draft.From, "lesson-"+item.From+"-")
			if match && extensionID.MatchString(suffix) && draft.To == "lesson-"+item.To+"-"+suffix {
				matched = true
				break
			}
		}
		if !matched || sources[draft.From] || draftTargets[draft.To] ||
			len(draft.From) > 200 || len(draft.To) > 200 {
			return fmt.Errorf("invalid course migration draft %q → %q", draft.From, draft.To)
		}
		sources[draft.From], draftTargets[draft.To] = true, true
	}
	return nil
}

type pendingCourseMigration struct {
	extensionCourseMigration
	digest string
}

func pendingCourseMigrations(ctx context.Context, tx pgx.Tx, pack extensionPack) ([]pendingCourseMigration, error) {
	pending := make([]pendingCourseMigration, 0, len(pack.Migrations))
	for _, migration := range pack.Migrations {
		raw, err := json.Marshal(migration)
		if err != nil {
			return nil, err
		}
		digest := fmt.Sprintf("%x", sha256.Sum256(raw))
		var applied string
		err = tx.QueryRow(ctx, `select digest from public.extension_course_migrations
			where pack_id = $1 and migration_id = $2`, pack.ID, migration.ID).Scan(&applied)
		if database.IsNoRows(err) {
			pending = append(pending, pendingCourseMigration{migration, digest})
		} else if err != nil {
			return nil, err
		} else if applied != digest {
			return nil, fmt.Errorf("course migration %s was already applied with different content", migration.ID)
		}
	}
	return pending, nil
}

func pendingAdoption(pending []pendingCourseMigration) bool {
	for _, migration := range pending {
		if migration.Kind == "adopt-course" {
			return true
		}
	}
	return false
}

func applyCourseMigrations(ctx context.Context, tx pgx.Tx, packID string, pending []pendingCourseMigration) error {
	for _, migration := range pending {
		var err error
		switch migration.Kind {
		case "move-course-progress":
			err = moveCourseProgress(ctx, tx, packID, migration.extensionCourseMigration)
		case "rename-items":
			err = renameItemProgress(ctx, tx, packID, migration.extensionCourseMigration)
		}
		if err != nil {
			return fmt.Errorf("course migration %s: %w", migration.ID, err)
		}
		if _, err := tx.Exec(ctx, `insert into public.extension_course_migrations (pack_id, migration_id, digest)
			values ($1, $2, $3)`, packID, migration.ID, migration.digest); err != nil {
			return err
		}
	}
	return nil
}

// renameItemProgress moves the learner rows of a pack's renamed lessons and
// checkpoints onto their new IDs, with the merge rules of a course move. It runs
// after the pack's rows are written and before the retired ones are archived,
// so it checks the pack owns both sides rather than that the source is archived.
func renameItemProgress(ctx context.Context, tx pgx.Tx, packID string, migration extensionCourseMigration) error {
	previous := make([]string, 0, len(migration.Items))
	current := make([]string, 0, len(migration.Items))
	for _, item := range migration.Items {
		previous = append(previous, item.From)
		current = append(current, item.To)
	}
	var invalid bool
	if err := tx.QueryRow(ctx, courseProgressMappings+`
		select exists (
			select 1 from moves
			left join public.items source on source.id = moves.previous
			left join public.items target on target.id = moves.current
			where target.extension_pack_id is distinct from $3 or target.course_id is distinct from $4
			   or target.archived_at is not null
			   or (source.id is not null and (
					source.extension_pack_id is distinct from $3 or source.kind is distinct from target.kind
			   ))
		)`, previous, current, packID, migration.CourseID).Scan(&invalid); err != nil {
		return err
	}
	if invalid {
		return fmt.Errorf("renamed items must be the pack's own items of the same kind")
	}
	draftPrevious := append([]string(nil), previous...)
	draftCurrent := append([]string(nil), current...)
	for _, draft := range migration.Drafts {
		draftPrevious = append(draftPrevious, draft.From)
		draftCurrent = append(draftCurrent, draft.To)
	}
	for _, statement := range courseProgressDraftUpdates {
		if _, err := tx.Exec(ctx, courseProgressMappings+statement, draftPrevious, draftCurrent); err != nil {
			return err
		}
	}
	for _, statement := range courseProgressItemUpdates {
		if _, err := tx.Exec(ctx, courseProgressMappings+statement, previous, current); err != nil {
			return err
		}
	}
	_, err := tx.Exec(ctx, courseProgressMappings+`
		update public.course_enrollments set last_item_id = moves.current
		from moves where course_enrollments.course_id = $3 and course_enrollments.last_item_id = moves.previous`,
		previous, current, migration.CourseID)
	return err
}

func (r *Repository) ConfigureExtensionCourseAliases(ctx context.Context, path string) error {
	catalog, digest, err := readExtensionCatalog(path)
	if err != nil {
		return err
	}
	var installed string
	if err := r.db.Pool().QueryRow(ctx, `select digest from public.extension_catalog_state`).Scan(&installed); err != nil {
		return err
	}
	if installed != digest {
		return fmt.Errorf("course routes do not match the applied extension catalog")
	}
	items, courses := map[string]string{}, map[string]string{}
	for _, pack := range catalog.Packs {
		for _, migration := range pack.Migrations {
			switch migration.Kind {
			case "move-course-progress":
				courses[migration.SourceCourseID] = migration.CourseID
			case "rename-items":
			default:
				continue
			}
			for _, item := range migration.Items {
				items[item.From] = item.To
			}
			for _, draft := range migration.Drafts {
				items[draft.From] = draft.To
			}
		}
	}
	itemalias.SetCourseAliases(items, courses)
	return nil
}
