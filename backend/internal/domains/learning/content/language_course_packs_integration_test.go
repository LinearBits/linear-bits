//go:build integration

package content

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"reflect"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/dbtest"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestLanguageCoursePacksAdoptLegacyProgress(t *testing.T) {
	ctx := context.Background()
	t.Setenv("PLATFORM_ADMIN_EMAIL", "language-pack-test@localhost.example")
	t.Setenv("PLATFORM_ADMIN_DOMAIN", "localhost.example")
	// Adoption and upgrades change ownership of canonical course IDs for the entire catalog.
	pool, err := pgxpool.NewWithConfig(ctx, dbtest.ScratchConfig(t, "language_pack_test"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	if err := database.SeedContent(ctx, pool); err != nil {
		t.Fatal(err)
	}
	repo := TestRepository(database.NewDB(pool))
	catalogPath := filepath.Join("..", "..", "..", "..", "packs", "catalog.json")
	catalog, _, err := readExtensionCatalog(catalogPath)
	if err != nil {
		t.Fatal(err)
	}
	var profileID string
	if err := pool.QueryRow(ctx, `insert into public.profiles
		(id, display_name, avatar_seed, is_anonymous, is_test)
		values (gen_random_uuid(), 'Language pack test', 'course-pack', true, true) returning id::text`).Scan(&profileID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _, _ = pool.Exec(ctx, "delete from public.profiles where id = $1", profileID) })

	type expectedCourse struct {
		packID, courseID, lessonID, checkpointID string
		trackSummary                             string
		lesson                                   *ContentItem
		study                                    map[string]any
		checkpoint                               *ContentCheckpoint
		// Browse lists every chapter but the trailing checkpoint topic.
		topicCount int
	}
	var expected []expectedCourse
	for _, pack := range catalog.Packs {
		if languagePackCourseID(pack.ID) == "" {
			continue
		}
		course := pack.Courses[0]
		packLesson := course.Topics[0].Lessons[0]
		lessonID := packLesson.ID
		checkpointTopic := course.Topics[len(course.Topics)-1]
		packCheckpoint := checkpointTopic.Checkpoints[0]
		checkpointID := packCheckpoint.ID
		legacyBody, err := extensionLessonBody(packLesson)
		if err != nil {
			t.Fatal(err)
		}
		legacyCheckpoint, err := extensionCheckpointPayload(packCheckpoint)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := pool.Exec(ctx, `insert into public.courses (id, title, summary, icon, sort_order)
			values ($1, $2, $3, 'Braces', 100) on conflict (id) do nothing`,
			course.ID, course.Title, course.Summary); err != nil {
			t.Fatal(err)
		}
		for topicIndex, topic := range []extensionTopic{course.Topics[0], checkpointTopic} {
			if _, err := pool.Exec(ctx, `insert into public.topics (id, course_id, title, summary, sort_order)
				values ($1, $2, $3, $4, $5) on conflict (id) do nothing`,
				topic.ID, course.ID, topic.Title, topic.Summary, topicIndex); err != nil {
				t.Fatal(err)
			}
		}
		if _, err := pool.Exec(ctx, `insert into public.items
			(id, course_id, topic_id, kind, title, summary, sort_order, lesson_body, content_version, learning_objectives, prereqs, skill_ids, curriculum_role, required_for_completion, published_at)
			values ($1, $2, $3, 'reading', $4, $5, 0, $6, $7, $8, $9, $10, 'core', true, now())
			on conflict (id) do nothing`,
			lessonID, course.ID, course.Topics[0].ID, packLesson.Title, packLesson.Summary, legacyBody,
			packLesson.ContentVersion, nonNilStrings(packLesson.LearningObjectives), nonNilStrings(packLesson.Prereqs), nonNilStrings(packLesson.SkillIDs)); err != nil {
			t.Fatal(err)
		}
		if _, err := pool.Exec(ctx, `insert into public.items
			(id, course_id, topic_id, kind, title, summary, sort_order, lesson_body, content_version, pass_pct, learning_objectives, prereqs, skill_ids, curriculum_role, required_for_completion, published_at)
			values ($1, $2, $3, 'quiz', $4, $5, 0, $6, $7, 100, $8, $9, $10, 'assessment', true, now())
			on conflict (id) do nothing`,
			checkpointID, course.ID, checkpointTopic.ID, packCheckpoint.Title, packCheckpoint.Summary, legacyCheckpoint,
			packCheckpoint.ContentVersion, nonNilStrings(packCheckpoint.LearningObjectives), nonNilStrings(packCheckpoint.Prereqs), nonNilStrings(packCheckpoint.SkillIDs)); err != nil {
			t.Fatal(err)
		}
		if _, err := pool.Exec(ctx, `update public.items set lesson_body = lesson_body || '{"operatorNote":"Retain existing edit"}'
			where id = $1`, lessonID); err != nil {
			t.Fatal(err)
		}
		lesson, err := repo.PublicContentItemByID(ctx, lessonID)
		if err != nil || lesson == nil {
			t.Fatalf("legacy lesson %s is unavailable: %v", lessonID, err)
		}
		study := map[string]any{}
		if err := addExtensionLessonBook(study, packLesson); err != nil {
			t.Fatal(err)
		}
		if study["lessonBook"] == nil {
			t.Fatalf("published lesson %s needs course-owned study assets", lessonID)
		}
		item, err := repo.PublicContentItemByID(ctx, checkpointID)
		if err != nil {
			t.Fatal(err)
		}
		checkpoint, ok := checkpointFromItem(item)
		if !ok {
			t.Fatalf("legacy checkpoint %s is unavailable", checkpointID)
		}
		if _, err := pool.Exec(ctx, `insert into public.lesson_reads (profile_id, item_id, read_at)
			values ($1, $2, '2026-01-01T00:00:00Z')`, profileID, lessonID); err != nil {
			t.Fatal(err)
		}
		if _, err := pool.Exec(ctx, `insert into public.assessment_results
			(profile_id, checkpoint_id, best_pct, attempts, passed_at, updated_at)
			values ($1, $2, 100, 2, '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')`, profileID, checkpointID); err != nil {
			t.Fatal(err)
		}
		expected = append(expected, expectedCourse{pack.ID, course.ID, lessonID, checkpointID, pack.TrackSummary, lesson, study, checkpoint, len(course.Topics) - 1})
	}
	if len(expected) != 3 {
		t.Fatalf("expected three published language packs, got %d", len(expected))
	}
	for range 2 {
		if err := repo.ApplyExtensionCatalog(ctx, catalogPath); err != nil {
			t.Fatal(err)
		}
	}
	taxonomy, err := repo.loadBrowseTaxonomy(ctx, false)
	if err != nil {
		t.Fatal(err)
	}
	for _, pack := range catalog.Packs {
		for _, course := range pack.Courses {
			problemCount := 0
			for _, topic := range course.Topics {
				for _, problem := range topic.Problems {
					problemCount++
					spec, err := repo.contentPackDoodles(ctx, problem.ID)
					if err != nil || len(spec.raw) == 0 || spec.code != problem.Solutions[0].Code {
						t.Fatalf("pack %s problem %s has no matching published doodles: %v", pack.ID, problem.ID, err)
					}
					item, err := repo.PublicContentItemByID(ctx, problem.ID)
					if err != nil || item == nil || item.TopicID != topic.ID || item.RequiredForCompletion {
						t.Fatalf("pack %s practice %s has wrong curriculum placement: %v", pack.ID, problem.ID, err)
					}
				}
			}
			if problemCount == 0 {
				t.Fatalf("pack %s course %s has no problems", pack.ID, course.ID)
			}
		}
	}
	for _, course := range expected {
		owner, err := repo.ExtensionPackOwner(ctx, "courses", course.courseID)
		if err != nil || owner != course.packID {
			t.Fatalf("course %s owner = %q, %v", course.courseID, owner, err)
		}
		found := false
		for _, track := range taxonomy.Tracks {
			if track.ID == course.courseID {
				found = len(track.CategoryIDs) == course.topicCount && track.Summary == course.trackSummary
				if !found {
					t.Logf("track %s: %d categories (want %d), summary %q (want %q)",
						track.ID, len(track.CategoryIDs), course.topicCount, track.Summary, course.trackSummary)
				}
			}
		}
		if !found {
			t.Fatalf("course %s lost its original browse track or topics", course.courseID)
		}
		lesson, err := repo.PublicContentItemByID(ctx, course.lessonID)
		if err != nil || lesson == nil ||
			!reflect.DeepEqual(lesson.Prereqs, course.lesson.Prereqs) ||
			!reflect.DeepEqual(lesson.SkillIDs, course.lesson.SkillIDs) {
			t.Fatalf("published lesson changed during adoption: %s, %v", course.lessonID, err)
		}
		before, after := map[string]json.RawMessage{}, map[string]json.RawMessage{}
		if err := json.Unmarshal(course.lesson.LessonBody, &before); err != nil {
			t.Fatal(err)
		}
		if err := json.Unmarshal(lesson.LessonBody, &after); err != nil {
			t.Fatal(err)
		}
		for key, value := range course.study {
			var got any
			var want any
			written, err := json.Marshal(value)
			if err != nil {
				t.Fatal(err)
			}
			if json.Unmarshal(written, &want) != nil || json.Unmarshal(after[key], &got) != nil ||
				!reflect.DeepEqual(want, got) {
				t.Fatalf("lesson %s lost pack-owned %s during adoption", course.lessonID, key)
			}
			delete(before, key)
			delete(after, key)
		}
		if !reflect.DeepEqual(before, after) {
			t.Fatalf("adoption changed existing lesson content for %s", course.lessonID)
		}
		item, err := repo.PublicContentItemByID(ctx, course.checkpointID)
		if err != nil {
			t.Fatal(err)
		}
		if checkpoint, ok := checkpointFromItem(item); !ok || !reflect.DeepEqual(checkpoint, course.checkpoint) {
			t.Fatalf("checkpoint changed during adoption: %s", course.checkpointID)
		}
		var hasRead, passed bool
		if err := pool.QueryRow(ctx, `select
			exists (select 1 from public.lesson_reads where profile_id = $1 and item_id = $2 and read_at = '2026-01-01T00:00:00Z'),
			exists (select 1 from public.assessment_results where profile_id = $1 and checkpoint_id = $3
				and best_pct = 100 and attempts = 2 and passed_at = '2026-01-01T00:00:00Z')`,
			profileID, course.lessonID, course.checkpointID).Scan(&hasRead, &passed); err != nil || !hasRead || !passed {
			t.Fatalf("learning evidence for %s lost: %v", course.courseID, err)
		}
	}

	for index := range catalog.Packs {
		pack := &catalog.Packs[index]
		if languagePackCourseID(pack.ID) == "" {
			continue
		}
		pack.Version = "2.0.0"
		course := &pack.Courses[0]
		course.Topics = append(course.Topics, extensionTopic{
			ID:    pack.ID + "-new-chapter",
			Title: "New chapter",
			Browse: &extensionTopicBrowse{
				Title: "New chapter", Summary: "A chapter shipped by the pack", Icon: "BookOpen",
			},
			Lessons: []extensionLesson{{
				ID: pack.ID + "-new-reading", Title: "New reading", ContentVersion: "1.0.0",
				Blocks: []json.RawMessage{json.RawMessage(`{"kind":"prose","text":"Read this release."}`)},
			}},
		})
	}
	payload, err := json.Marshal(catalog)
	if err != nil {
		t.Fatal(err)
	}
	updatedCatalog := filepath.Join(t.TempDir(), "updated-catalog.json")
	envelope := fmt.Sprintf(`{"digest":"%x","catalog":%s}`, sha256.Sum256(payload), payload)
	if err := os.WriteFile(updatedCatalog, []byte(envelope), 0600); err != nil {
		t.Fatal(err)
	}
	if err := repo.ApplyExtensionCatalog(ctx, updatedCatalog); err != nil {
		t.Fatal(err)
	}
	taxonomy, err = repo.loadBrowseTaxonomy(ctx, false)
	if err != nil {
		t.Fatal(err)
	}
	for _, course := range expected {
		found := false
		for _, track := range taxonomy.Tracks {
			if track.ID == course.courseID {
				for _, chapter := range track.CategoryIDs {
					found = found || chapter == course.packID+"-new-chapter"
				}
			}
		}
		if !found {
			t.Fatalf("pack %s did not publish its new chapter in Browse", course.packID)
		}
		lesson, err := repo.PublicContentItemByID(ctx, course.packID+"-new-reading")
		if err != nil || lesson == nil || lesson.CourseID != course.courseID {
			t.Fatalf("pack %s did not publish its new reading: %v", course.packID, err)
		}
	}
}
