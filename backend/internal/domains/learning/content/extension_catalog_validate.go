package content

import (
	"encoding/json"
	"fmt"
	"strings"
)

var (
	extensionDifficulties      = map[string]bool{"Easy": true, "Medium": true, "Hard": true}
	extensionSolutionLanguages = map[string]bool{"go": true, "java": true, "python": true}
)

// validateExtensionCatalog checks everything ApplyExtensionCatalog would
// otherwise discover halfway through its transaction, without a database. The
// API applies the catalog at startup and refuses to start on an error, so the
// committed catalog runs through this in a unit test before it can ship.
func validateExtensionCatalog(catalog extensionCatalog) error {
	_, err := extensionCatalogRows(catalog)
	return err
}

func extensionCatalogRows(catalog extensionCatalog) (extensionActiveRows, error) {
	packIDs := make(map[string]bool, len(catalog.Packs))
	for _, pack := range catalog.Packs {
		if !extensionID.MatchString(pack.ID) || packIDs[pack.ID] || pack.Version == "" || len(pack.Courses) == 0 {
			return nil, fmt.Errorf("invalid or repeated extension pack %q", pack.ID)
		}
		packIDs[pack.ID] = true
	}
	// A pack owns every ID under ext-<pack-id>-, so pack "foo" would also own
	// "foo-bar"'s namespace. Refuse the pair instead of letting order decide.
	for a := range packIDs {
		for b := range packIDs {
			if strings.HasPrefix(b, a+"-") {
				return nil, fmt.Errorf("extension packs %q and %q overlap: ext-%s- is a prefix of ext-%s-", a, b, a, b)
			}
		}
	}
	active := extensionActiveRows{}
	for _, pack := range catalog.Packs {
		if err := validateExtensionPack(active, pack); err != nil {
			return nil, fmt.Errorf("pack %s: %w", pack.ID, err)
		}
	}
	return active, nil
}

func validateExtensionPack(active extensionActiveRows, pack extensionPack) error {
	track := "ext-" + pack.ID
	prefix := track + "-"
	legacyID := languagePackCourseID(pack.ID)
	if legacyID != "" {
		if len(pack.Courses) != 1 || pack.Courses[0].ID != legacyID {
			return fmt.Errorf("expected one course with published ID %s", legacyID)
		}
		track = legacyID
	}
	if err := active.claim("browse_tracks", track, track, pack.Title); err != nil {
		return err
	}
	claim := func(table, id, title string) error {
		return active.claim(table, id, extensionCoursePrefix(pack.ID, id), title)
	}
	prereqs := map[string][]string{}
	for _, course := range pack.Courses {
		if err := claim("courses", course.ID, course.Title); err != nil {
			return err
		}
		if legacyID == "" {
			if err := claim("browse_categories", course.ID, course.Title); err != nil {
				return err
			}
		}
		for _, topic := range course.Topics {
			if err := claim("topics", topic.ID, topic.Title); err != nil {
				return err
			}
			if topic.Browse != nil {
				if legacyID == "" {
					return fmt.Errorf("topic %s cannot specify a legacy browse category", topic.ID)
				}
				if err := claim("browse_categories", topic.ID, topic.Browse.Title); err != nil {
					return err
				}
			}
			for _, lesson := range topic.Lessons {
				if err := claim("items", lesson.ID, lesson.Title); err != nil {
					return err
				}
				if _, err := extensionLessonBody(lesson); err != nil {
					return err
				}
				prereqs[lesson.ID] = lesson.Prereqs
			}
			for _, problem := range topic.Problems {
				if err := active.claim("problems", problem.ID, prefix, problem.Title); err != nil {
					return err
				}
				if err := active.claim("items", problem.ID, prefix, problem.Title); err != nil {
					return err
				}
				if err := validateExtensionProblem(prefix, problem); err != nil {
					return err
				}
				prereqs[problem.ID] = problem.Prereqs
			}
			for _, checkpoint := range topic.Checkpoints {
				if err := claim("items", checkpoint.ID, checkpoint.Title); err != nil {
					return err
				}
				if _, err := extensionCheckpointPayload(checkpoint); err != nil {
					return err
				}
				prereqs[checkpoint.ID] = checkpoint.Prereqs
			}
		}
	}
	if err := validateCourseMigrations(pack); err != nil {
		return err
	}
	return checkExtensionPrereqs(prereqs)
}

func validateExtensionProblem(prefix string, p extensionProblem) error {
	if !extensionDifficulties[p.Difficulty] {
		return fmt.Errorf("problem %s has difficulty %q; use Easy, Medium, or Hard", p.ID, p.Difficulty)
	}
	defaults := 0
	for _, animation := range p.Animations {
		if !strings.HasPrefix(animation.ID, prefix) || len(animation.ID) > 200 || !extensionID.MatchString(animation.ID) {
			return fmt.Errorf("invalid animation ID %q", animation.ID)
		}
		if animation.Default {
			defaults++
		}
	}
	if defaults != 1 {
		return fmt.Errorf("%s needs exactly one default animation", p.ID)
	}
	for _, solution := range p.Solutions {
		if !extensionSolutionLanguages[solution.Language] {
			return fmt.Errorf("%s has a solution in unsupported language %q", p.ID, solution.Language)
		}
		if strings.TrimSpace(solution.File) == "" || strings.TrimSpace(solution.Code) == "" {
			return fmt.Errorf("%s has an empty solution filename or body", p.ID)
		}
	}
	if len(p.Doodles) > 0 {
		if err := validateExtensionDoodles(p); err != nil {
			return err
		}
	}
	return nil
}

func validateExtensionDoodles(p extensionProblem) error {
	var spec struct {
		ItemID string `json:"itemId"`
		Title  string `json:"title"`
		Kicker string `json:"kicker"`
		Steps  []struct {
			Scene struct {
				Kind string `json:"kind"`
				Code string `json:"code"`
			} `json:"scene"`
		} `json:"steps"`
	}
	if len(p.Doodles) > maxExtensionLessonBookBytes ||
		json.Unmarshal(p.Doodles, &spec) != nil || spec.ItemID != p.ID ||
		strings.TrimSpace(spec.Title) == "" || strings.TrimSpace(spec.Kicker) == "" ||
		len(spec.Steps) < 5 || len(spec.Steps) > 12 || len(p.Solutions) == 0 {
		return fmt.Errorf("%s has invalid problem doodles", p.ID)
	}
	for index, step := range spec.Steps {
		if index == len(spec.Steps)-1 {
			if step.Scene.Kind != "code" || step.Scene.Code != p.Solutions[0].Code {
				return fmt.Errorf("%s doodles must end with the primary solution", p.ID)
			}
		} else if step.Scene.Kind == "code" || step.Scene.Kind == "" {
			return fmt.Errorf("%s has an invalid doodle scene", p.ID)
		}
	}
	return nil
}

// checkExtensionPrereqs requires every prerequisite to be another item of the
// same pack (declared anywhere in it) and the prerequisite graph to be acyclic:
// a cycle would leave every item on it locked for good.
func checkExtensionPrereqs(prereqs map[string][]string) error {
	for id, required := range prereqs {
		for _, prereq := range required {
			if _, ok := prereqs[prereq]; !ok || prereq == id {
				return fmt.Errorf("%s has prerequisite %q, which is not another item in this pack", id, prereq)
			}
		}
	}
	const (
		unvisited = iota
		visiting
		done
	)
	state := make(map[string]int, len(prereqs))
	var visit func(id string, path []string) error
	visit = func(id string, path []string) error {
		switch state[id] {
		case visiting:
			return fmt.Errorf("prerequisite cycle: %s", strings.Join(append(path, id), " -> "))
		case done:
			return nil
		}
		state[id] = visiting
		for _, prereq := range prereqs[id] {
			if err := visit(prereq, append(path, id)); err != nil {
				return err
			}
		}
		state[id] = done
		return nil
	}
	for id := range prereqs {
		if err := visit(id, nil); err != nil {
			return err
		}
	}
	return nil
}
