package learning

import (
	"bytes"
	"crypto/sha256"
	_ "embed"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"log/slog"
	"sort"
	"strings"
	"sync"
)

//go:embed recall_dojos.json
var recallDojoJSON []byte

type RecallDojoOption struct {
	ID    string `json:"id"`
	Label string `json:"label"`
}

type RecallDojoLevel struct {
	ID          string             `json:"id"`
	Kind        string             `json:"kind"`
	Title       string             `json:"title"`
	Objective   string             `json:"objective"`
	Prompt      string             `json:"prompt"`
	Options     []RecallDojoOption `json:"options"`
	AnswerID    string             `json:"answerId"`
	Explanation string             `json:"explanation"`
}

type RecallDojoDescriptor struct {
	GameID          string   `json:"gameId"`
	PluginID        string   `json:"pluginId"`
	Title           string   `json:"title"`
	Summary         string   `json:"summary"`
	Concept         string   `json:"concept"`
	Difficulty      string   `json:"difficulty"`
	Tags            []string `json:"tags"`
	LevelCount      int      `json:"levelCount"`
	Group           string   `json:"group"`
	TimeComplexity  string   `json:"timeComplexity"`
	SpaceComplexity string   `json:"spaceComplexity"`
}

// RecallDojoDefinition contains server-only grading fields. Handlers must use an
// explicit public projection rather than serializing this type to learners.
type RecallDojoDefinition struct {
	ContentVersion string               `json:"contentVersion"`
	Descriptor     RecallDojoDescriptor `json:"descriptor"`
	Levels         []RecallDojoLevel    `json:"levels"`
}

type recallDojoExportRow struct {
	ContentVersion string          `json:"contentVersion"`
	Definition     json.RawMessage `json:"definition"`
}

type recallDojoExport struct {
	SchemaVersion   int             `json:"schemaVersion"`
	SourceDigest    string          `json:"sourceDigest"`
	DefinitionCount int             `json:"definitionCount"`
	Definitions     json.RawMessage `json:"definitions"`
}

type recallDojoCatalogState struct {
	once           sync.Once
	source         []byte
	catalog        map[string]RecallDojoDefinition
	byAssessment   map[string]string
	assessmentKeys map[string]string
	checkpointIDs  []string
	pluginIDs      []string
	err            error
}

func compactRecallDojoDigest(raw json.RawMessage) (string, error) {
	var compact bytes.Buffer
	if err := json.Compact(&compact, raw); err != nil {
		return "", err
	}
	digest := sha256.Sum256(compact.Bytes())
	return hex.EncodeToString(digest[:]), nil
}

func decodeRecallDojoCatalog(raw []byte) (map[string]RecallDojoDefinition, error) {
	var document recallDojoExport
	if err := json.Unmarshal(raw, &document); err != nil {
		return nil, err
	}
	if document.SchemaVersion != 1 || document.DefinitionCount < 1 {
		return nil, fmt.Errorf("unsupported or empty Recall Dojo catalog")
	}
	digest, err := compactRecallDojoDigest(document.Definitions)
	if err != nil || digest != document.SourceDigest {
		return nil, fmt.Errorf("recall dojo catalog digest mismatch")
	}
	var rows []recallDojoExportRow
	if err := json.Unmarshal(document.Definitions, &rows); err != nil {
		return nil, err
	}
	if len(rows) != document.DefinitionCount {
		return nil, fmt.Errorf("recall dojo catalog count mismatch")
	}
	catalog := make(map[string]RecallDojoDefinition, len(rows))
	for _, row := range rows {
		digest, err := compactRecallDojoDigest(row.Definition)
		if err != nil || digest != row.ContentVersion {
			return nil, fmt.Errorf("recall dojo content version mismatch")
		}
		var definition RecallDojoDefinition
		if err := json.Unmarshal(row.Definition, &definition); err != nil {
			return nil, err
		}
		definition.ContentVersion = row.ContentVersion
		if err := validateRecallDojoDefinition(definition); err != nil {
			return nil, err
		}
		if _, duplicate := catalog[definition.Descriptor.PluginID]; duplicate {
			return nil, fmt.Errorf("duplicate Recall Dojo plugin identity")
		}
		catalog[definition.Descriptor.PluginID] = definition
	}
	return catalog, nil
}

func validateRecallDojoDefinition(definition RecallDojoDefinition) error {
	descriptor := definition.Descriptor
	if descriptor.PluginID == "" || descriptor.PluginID != strings.ToLower(strings.TrimSpace(descriptor.PluginID)) ||
		descriptor.GameID != "problem:"+descriptor.PluginID || descriptor.LevelCount != 5 || len(definition.Levels) != 5 {
		return fmt.Errorf("invalid Recall Dojo identity or level count")
	}
	for _, value := range []string{descriptor.Title, descriptor.Summary, descriptor.Concept, descriptor.TimeComplexity, descriptor.SpaceComplexity} {
		if strings.TrimSpace(value) == "" {
			return fmt.Errorf("incomplete Recall Dojo descriptor")
		}
	}
	if descriptor.Difficulty != "Easy" && descriptor.Difficulty != "Medium" && descriptor.Difficulty != "Hard" {
		return fmt.Errorf("invalid Recall Dojo difficulty")
	}
	if descriptor.Group != "curated" && descriptor.Group != "imported" && descriptor.Group != "prep" {
		return fmt.Errorf("invalid Recall Dojo group")
	}
	kinds := [...]string{"recognize", "invariant", "move", "guardrail", "proof"}
	for index, level := range definition.Levels {
		if level.Kind != kinds[index] || level.ID != descriptor.GameID+":"+level.Kind || len(level.Options) != 4 {
			return fmt.Errorf("invalid Recall Dojo stage identity or options")
		}
		for _, value := range []string{level.Title, level.Objective, level.Prompt, level.Explanation} {
			if strings.TrimSpace(value) == "" {
				return fmt.Errorf("incomplete Recall Dojo stage")
			}
		}
		ids := make(map[string]bool, len(level.Options))
		for _, option := range level.Options {
			if !strings.HasPrefix(option.ID, level.ID+":option:") || option.ID == level.ID+":option:" || strings.TrimSpace(option.Label) == "" || ids[option.ID] {
				return fmt.Errorf("invalid Recall Dojo answer option")
			}
			ids[option.ID] = true
		}
		if !ids[level.AnswerID] {
			return fmt.Errorf("recall dojo answer is not a listed option")
		}
	}
	return nil
}

func (s *recallDojoCatalogState) load() {
	s.once.Do(func() {
		raw := s.source
		if raw == nil {
			raw = recallDojoJSON
		}
		catalog, err := decodeRecallDojoCatalog(raw)
		if err != nil {
			// The catalog stays empty, which every Recall Dojo route reports as "no
			// dojo for this problem". Say why, once, where an operator will see it.
			s.err = err
			s.pluginIDs = nil
			slog.Error("learning: embedded Recall Dojo catalog did not validate; Recall Dojo is unavailable", "error", err)
			return
		}
		ids := make([]string, 0, len(catalog))
		checkpoints := make([]string, 0, len(catalog))
		byAssessment := make(map[string]string, len(catalog))
		assessmentKeys := make(map[string]string, len(catalog))
		for id, definition := range catalog {
			ids = append(ids, id)
			key := recallDojoAssessmentID(&definition)
			checkpoints = append(checkpoints, key)
			byAssessment[key] = id
			assessmentKeys[id] = key
		}
		sort.Strings(ids)
		s.pluginIDs = ids
		s.catalog = catalog
		s.byAssessment = byAssessment
		s.assessmentKeys = assessmentKeys
		s.checkpointIDs = checkpoints
	})
}

func (s *recallDojoCatalogState) lookup(pluginID string) (*RecallDojoDefinition, bool) {
	s.load()
	definition, found := s.catalog[strings.ToLower(strings.TrimSpace(pluginID))]
	if !found {
		return nil, false
	}
	definition.Descriptor.Tags = append([]string(nil), definition.Descriptor.Tags...)
	definition.Levels = append([]RecallDojoLevel(nil), definition.Levels...)
	for index := range definition.Levels {
		definition.Levels[index].Options = append([]RecallDojoOption(nil), definition.Levels[index].Options...)
	}
	return &definition, true
}

func (s *recallDojoCatalogState) allPluginIDs() []string {
	s.load()
	if s.catalog == nil {
		return nil
	}
	return append([]string(nil), s.pluginIDs...)
}

// ValidateRecallDojoCatalog validates the embedded catalog directly without
// caching state at package scope.
func ValidateRecallDojoCatalog() error {
	_, err := decodeRecallDojoCatalog(recallDojoJSON)
	return err
}

func RecallDojoPluginIDs() []string {
	var state recallDojoCatalogState
	return state.allPluginIDs()
}

// LookupRecallDojo returns a private copy so response redaction cannot mutate
// the answer key used by another request or the grading handler.
func LookupRecallDojo(pluginID string) (*RecallDojoDefinition, bool) {
	var state recallDojoCatalogState
	return state.lookup(pluginID)
}
