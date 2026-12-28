package content

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	maxContentImportRows    = 100
	maxContentImportSummary = 2000
)

type contentImportRow struct {
	Type       string `json:"type"`
	ID         string `json:"id"`
	Title      string `json:"title"`
	CourseID   string `json:"courseId,omitempty"`
	TopicID    string `json:"topicId,omitempty"`
	Summary    string `json:"summary,omitempty"`
	Difficulty string `json:"difficulty,omitempty"`
	SortOrder  *int   `json:"sortOrder,omitempty"`
	// Access is a problem row's tier: "pro" or "free". When omitted, Easy
	// problems default to "free" and Medium/Hard problems default to "pro".
	Access string `json:"access,omitempty"`
	index  int
	item   ItemInput
}

type contentImportFailure struct {
	row int
	err error
}

func (f *contentImportFailure) Error() string { return fmt.Sprintf("row %d: %v", f.row, f.err) }
func (f *contentImportFailure) Unwrap() error { return f.err }

func validImportID(id string) bool {
	return id != "" && len(id) <= 200 && storableID(id) && !strings.ContainsAny(id, "/?# \t\r\n")
}

func normalizeContentImport(rows []contentImportRow) ([]contentImportRow, error) {
	if len(rows) == 0 || len(rows) > maxContentImportRows {
		return nil, fmt.Errorf("provide 1 to %d rows", maxContentImportRows)
	}
	seen := map[string]bool{}
	for index := range rows {
		row := &rows[index]
		row.index = index + 1
		rawID, rawTitle := strings.TrimSpace(row.ID), strings.TrimSpace(row.Title)
		if rawTitle == "" || utf8.RuneCountInString(rawTitle) > 300 ||
			!validImportID(rawID) || !storableID(rawTitle) || !storableID(row.Summary) {
			return nil, &contentImportFailure{row.index, errors.New("id and title must be valid and within their length limits")}
		}
		if utf8.RuneCountInString(row.Summary) > maxContentImportSummary {
			return nil, &contentImportFailure{row.index, fmt.Errorf("summary must be at most %d characters", maxContentImportSummary)}
		}
		rawCourseID, rawTopicID := strings.TrimSpace(row.CourseID), strings.TrimSpace(row.TopicID)
		if (rawCourseID != "" && !validImportID(rawCourseID)) || (rawTopicID != "" && !validImportID(rawTopicID)) {
			return nil, &contentImportFailure{row.index, errors.New("parent ids must be valid and at most 200 bytes")}
		}
		row.Type = strings.TrimSpace(row.Type)
		row.ID = rawID
		row.Title = rawTitle
		row.CourseID = rawCourseID
		row.TopicID = rawTopicID
		if row.SortOrder != nil && (*row.SortOrder < -2147483648 || *row.SortOrder > 2147483647) {
			return nil, &contentImportFailure{row.index, errors.New("sortOrder must be a 32-bit integer")}
		}
		key := row.Type + ":" + row.ID
		if seen[key] {
			return nil, &contentImportFailure{row.index, errors.New("id is repeated in this file")}
		}
		seen[key] = true
		switch row.Type {
		case "course":
			if row.CourseID != "" || row.TopicID != "" || row.Difficulty != "" || row.Access != "" {
				return nil, &contentImportFailure{row.index, errors.New("course rows cannot set courseId, topicId, difficulty, or access")}
			}
		case "topic":
			if row.CourseID == "" || row.TopicID != "" || row.Difficulty != "" || row.Access != "" || !storableID(row.CourseID) {
				return nil, &contentImportFailure{row.index, errors.New("topic rows need courseId and cannot set topicId, difficulty, or access")}
			}
		case "problem":
			if row.CourseID == "" || row.TopicID == "" || !storableID(row.CourseID) || !storableID(row.TopicID) {
				return nil, &contentImportFailure{row.index, errors.New("problem rows need courseId and topicId")}
			}
			difficulty := strings.TrimSpace(row.Difficulty)
			if difficulty == "" {
				difficulty = "Medium"
			}
			kind, role, version := "problem", "core", "1"
			required := true
			row.item = ItemInput{
				ID: row.ID, CourseID: row.CourseID, TopicID: &row.TopicID,
				ProblemID: &row.ID, CreateProblem: true, Kind: &kind,
				Title: &row.Title, Summary: &row.Summary, Difficulty: &difficulty,
				SortOrder: row.SortOrder, CurriculumRole: &role,
				RequiredForCompletion: &required, ContentVersion: &version,
				SkillIDs: []string{}, LearningObjectives: []string{},
			}
			if err := normalizeItemInput(&row.item, row.ID); err != nil {
				return nil, &contentImportFailure{row.index, err}
			}
			row.Difficulty = *row.item.Difficulty
			access, err := resolveNewProblemAccess(row.Access, row.Difficulty)
			if err != nil {
				return nil, &contentImportFailure{row.index, err}
			}
			row.Access = access
		default:
			return nil, &contentImportFailure{row.index, errors.New("type must be course, topic, or problem")}
		}
	}
	return rows, nil
}

type contentImporter interface {
	ImportContent(context.Context, *identitykit.Profile, *http.Request, []contentImportRow) error
}

func (h *Handler) handleAdminContentImport(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	decoder := json.NewDecoder(r.Body)
	var raw json.RawMessage
	var body struct {
		Rows []contentImportRow `json:"rows"`
	}
	err := decoder.Decode(&raw)
	if err == nil {
		var trailing any
		if next := decoder.Decode(&trailing); !errors.Is(next, io.EOF) {
			err = errors.New("trailing json")
		}
	}
	if err == nil {
		raw, err = database.JSONBSafe(raw)
	}
	if err == nil {
		strict := json.NewDecoder(bytes.NewReader(raw))
		strict.DisallowUnknownFields()
		err = strict.Decode(&body)
	}
	if err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "request too large")
		} else {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid import json")
		}
		return
	}
	rows, err := normalizeContentImport(body.Rows)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	importer, ok := h.repo.(contentImporter)
	if !ok {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "content import unavailable")
		return
	}
	if err := importer.ImportContent(r.Context(), actor, r, rows); err != nil {
		var rowFailure *contentImportFailure
		if errors.As(err, &rowFailure) {
			switch {
			case errors.Is(err, errItemPlacement):
				httputil.WriteErr(w, http.StatusBadRequest, rowFailure.Error())
				return
			case uniqueViolation(err):
				httputil.WriteErr(w, http.StatusConflict, fmt.Sprintf("row %d: id already exists", rowFailure.row))
				return
			case foreignKeyViolation(err):
				httputil.WriteErr(w, http.StatusBadRequest, fmt.Sprintf("row %d: referenced course or topic does not exist", rowFailure.row))
				return
			}
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "content import failed")
		return
	}
	h.invalidatePaywalls()
	httputil.WriteJSON(w, http.StatusCreated, map[string]int{"created": len(rows)})
}
