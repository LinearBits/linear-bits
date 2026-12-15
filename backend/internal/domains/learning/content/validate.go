package content

import (
	"fmt"
	"strings"
)

func validateItemKind(kind string) error {
	switch kind {
	case "problem", "reading", "quiz":
		return nil
	default:
		return fmt.Errorf("kind must be problem, reading, or quiz")
	}
}

func validateDifficulty(d string) error {
	switch d {
	case "", "Easy", "Medium", "Hard":
		return nil
	default:
		return fmt.Errorf("difficulty must be Easy, Medium, or Hard")
	}
}

func validateCurriculumRole(role string) error {
	switch role {
	case "core", "practice", "reference", "assessment":
		return nil
	default:
		return fmt.Errorf("curriculumRole must be core, practice, reference, or assessment")
	}
}

func validateSolutionLanguage(lang string) error {
	switch lang {
	case "", "go", "python", "java", "typescript", "javascript", "cpp", "rust", "sql":
		return nil
	default:
		return fmt.Errorf("unsupported solution language")
	}
}

func normalizeOptionalKind(k *string) (*string, error) {
	if k == nil {
		return nil, nil
	}
	v := strings.TrimSpace(*k)
	if err := validateItemKind(v); err != nil {
		return nil, err
	}
	return &v, nil
}

func normalizeOptionalDifficulty(d *string) (*string, error) {
	if d == nil {
		return nil, nil
	}
	v := strings.TrimSpace(*d)
	if err := validateDifficulty(v); err != nil {
		return nil, err
	}
	if v == "" {
		return nil, nil
	}
	return &v, nil
}

func normalizeOptionalCurriculumRole(role *string) (*string, error) {
	if role == nil {
		return nil, nil
	}
	value := strings.TrimSpace(*role)
	if err := validateCurriculumRole(value); err != nil {
		return nil, err
	}
	return &value, nil
}

func normalizeStringList(values []string, field string, maxItems, maxLength int) ([]string, error) {
	if values == nil {
		return nil, nil
	}
	if len(values) > maxItems {
		return nil, fmt.Errorf("%s may contain at most %d entries", field, maxItems)
	}
	normalized := make([]string, 0, len(values))
	seen := make(map[string]struct{}, len(values))
	for _, raw := range values {
		value := strings.TrimSpace(raw)
		if value == "" {
			return nil, fmt.Errorf("%s entries must be non-empty", field)
		}
		if len(value) > maxLength {
			return nil, fmt.Errorf("%s entries may contain at most %d characters", field, maxLength)
		}
		if _, exists := seen[value]; exists {
			continue
		}
		seen[value] = struct{}{}
		normalized = append(normalized, value)
	}
	return normalized, nil
}

func validateQuestionChoices(choices []ContentChoice) error {
	if choices == nil {
		return nil // omit = leave unchanged on update
	}
	if len(choices) < 2 {
		return fmt.Errorf("at least two choices required")
	}
	correct := 0
	for _, c := range choices {
		if strings.TrimSpace(c.Label) == "" {
			return fmt.Errorf("choice labels must be non-empty")
		}
		if c.IsCorrect {
			correct++
		}
	}
	if correct < 1 {
		return fmt.Errorf("at least one choice must be correct")
	}
	return nil
}
