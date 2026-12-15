package admin

import (
	"bytes"
	"encoding/json"
	"fmt"
	"strings"
	"time"
)

const (
	maxPageBlockDepth = 32
	maxPageBlockCount = 5000
)

type pageInputError struct {
	message string
}

func (e *pageInputError) Error() string { return e.message }

func pageInputErrorf(format string, args ...any) error {
	return &pageInputError{message: fmt.Sprintf(format, args...)}
}

type pageBlockSpec struct {
	allowsChildren bool
}

var pageBlockSpecs = map[string]pageBlockSpec{
	"hero":        {},
	"text":        {},
	"cta":         {},
	"featureGrid": {},
	"faq":         {},
	"codeSnippet": {},
	"image":       {},
	"container":   {allowsChildren: true},
}

type pageUpdateInput struct {
	Slug              *string         `json:"slug"`
	Title             *string         `json:"title"`
	Summary           *string         `json:"summary"`
	Content           json.RawMessage `json:"content"`
	ExpectedUpdatedAt *time.Time      `json:"expected_updated_at"`
}

type pageRevisionInput struct {
	ExpectedUpdatedAt *time.Time `json:"expected_updated_at"`
}

func (in pageRevisionInput) expectedUpdatedAt() (time.Time, error) {
	if in.ExpectedUpdatedAt == nil || in.ExpectedUpdatedAt.IsZero() {
		return time.Time{}, pageInputErrorf("missing required page field: expected_updated_at")
	}
	return *in.ExpectedUpdatedAt, nil
}

func (in pageUpdateInput) fullPageInput() (pageInput, error) {
	missing := make([]string, 0, 5)
	if in.Slug == nil {
		missing = append(missing, "slug")
	}
	if in.Title == nil {
		missing = append(missing, "title")
	}
	if in.Summary == nil {
		missing = append(missing, "summary")
	}
	if len(in.Content) == 0 {
		missing = append(missing, "content")
	}
	if in.ExpectedUpdatedAt == nil || in.ExpectedUpdatedAt.IsZero() {
		missing = append(missing, "expected_updated_at")
	}
	if len(missing) != 0 {
		return pageInput{}, pageInputErrorf("missing required page fields: %s", strings.Join(missing, ", "))
	}
	return pageInput{
		Slug:              *in.Slug,
		Title:             *in.Title,
		Summary:           *in.Summary,
		Content:           in.Content,
		ExpectedUpdatedAt: *in.ExpectedUpdatedAt,
	}, nil
}

func validatePageContent(content json.RawMessage) error {
	document, err := decodePageObject(content, "page content")
	if err != nil {
		return err
	}

	versionRaw, ok := document["version"]
	if !ok {
		return fmt.Errorf("page content version is required")
	}
	var version int
	if err := json.Unmarshal(versionRaw, &version); err != nil || version != 1 {
		return fmt.Errorf("page content version must be 1")
	}

	rootRaw, ok := document["root"]
	if !ok || rawJSONIsNull(rootRaw) {
		return fmt.Errorf("page content root must be an array")
	}
	var roots []json.RawMessage
	if err := json.Unmarshal(rootRaw, &roots); err != nil {
		return fmt.Errorf("page content root must be an array")
	}

	seenIDs := make(map[string]struct{})
	blockCount := 0
	for i, raw := range roots {
		if err := validatePageBlock(raw, fmt.Sprintf("root[%d]", i), 1, &blockCount, seenIDs); err != nil {
			return err
		}
	}
	return nil
}

func validatePageBlock(
	raw json.RawMessage,
	path string,
	depth int,
	blockCount *int,
	seenIDs map[string]struct{},
) error {
	if depth > maxPageBlockDepth {
		return fmt.Errorf("page content exceeds maximum block depth of %d", maxPageBlockDepth)
	}
	*blockCount = *blockCount + 1
	if *blockCount > maxPageBlockCount {
		return fmt.Errorf("page content exceeds maximum block count of %d", maxPageBlockCount)
	}

	block, err := decodePageObject(raw, path)
	if err != nil {
		return err
	}
	id, err := requiredPageString(block, "id", path)
	if err != nil {
		return err
	}
	if _, exists := seenIDs[id]; exists {
		return fmt.Errorf("duplicate page block id %q", id)
	}
	seenIDs[id] = struct{}{}
	pluginID, err := requiredPageString(block, "pluginId", path)
	if err != nil {
		return err
	}
	spec, ok := pageBlockSpecs[pluginID]
	if !ok {
		return fmt.Errorf("%s uses unsupported pluginId %q", path, pluginID)
	}

	dataRaw, ok := block["data"]
	if !ok {
		return fmt.Errorf("%s data is required", path)
	}
	if _, err := decodePageObject(dataRaw, path+" data"); err != nil {
		return err
	}

	childrenRaw, ok := block["children"]
	if !ok {
		return nil
	}
	if !spec.allowsChildren {
		return fmt.Errorf("%s pluginId %q does not support children", path, pluginID)
	}
	if rawJSONIsNull(childrenRaw) {
		return fmt.Errorf("%s children must be an array", path)
	}
	var children []json.RawMessage
	if err := json.Unmarshal(childrenRaw, &children); err != nil {
		return fmt.Errorf("%s children must be an array", path)
	}
	for i, child := range children {
		if err := validatePageBlock(
			child,
			fmt.Sprintf("%s.children[%d]", path, i),
			depth+1,
			blockCount,
			seenIDs,
		); err != nil {
			return err
		}
	}
	return nil
}

func decodePageObject(raw json.RawMessage, label string) (map[string]json.RawMessage, error) {
	if len(raw) == 0 || rawJSONIsNull(raw) {
		return nil, fmt.Errorf("%s must be a JSON object", label)
	}
	var object map[string]json.RawMessage
	if err := json.Unmarshal(raw, &object); err != nil || object == nil {
		return nil, fmt.Errorf("%s must be a JSON object", label)
	}
	return object, nil
}

func requiredPageString(object map[string]json.RawMessage, key, label string) (string, error) {
	raw, ok := object[key]
	if !ok {
		return "", fmt.Errorf("%s %s is required", label, key)
	}
	var value string
	if err := json.Unmarshal(raw, &value); err != nil || strings.TrimSpace(value) == "" {
		return "", fmt.Errorf("%s %s must be a non-empty string", label, key)
	}
	return strings.TrimSpace(value), nil
}

func rawJSONIsNull(raw json.RawMessage) bool {
	return bytes.Equal(bytes.TrimSpace(raw), []byte("null"))
}
