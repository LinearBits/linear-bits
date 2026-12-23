package admin

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
)

const maxPlanTemplateItems = 500

// CatalogCacheInvalidator drops the in-memory public catalog snapshot after
// plan-template changes. *content.Handler supplies this narrow interface.
type CatalogCacheInvalidator interface {
	InvalidateCatalogCache()
}

// PlanTemplatesInvalidator drops a memoized published-template list (the prep
// handler's) so an admin template write is visible on this replica at once
// instead of after that cache's TTL.
type PlanTemplatesInvalidator interface {
	InvalidatePlanTemplates()
}

var (
	planTemplateIDPattern = regexp.MustCompile(`^[a-z0-9]+(?:-[a-z0-9]+)*$`)
	hexAccentPattern      = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)
)

type adminPlanTemplateStats struct {
	ItemCount        int `json:"itemCount"`
	ResolvedCount    int `json:"resolvedCount"`
	UnresolvedCount  int `json:"unresolvedCount"`
	EstimatedMinutes int `json:"estimatedMinutes"`
	Easy             int `json:"easy"`
	Medium           int `json:"medium"`
	Hard             int `json:"hard"`
}

type adminPlanTemplateItem struct {
	ItemID           string `json:"itemId"`
	Position         int    `json:"position"`
	Resolved         bool   `json:"resolved"`
	Title            string `json:"title,omitempty"`
	Kind             string `json:"kind,omitempty"`
	Difficulty       string `json:"difficulty,omitempty"`
	EstimatedMinutes int    `json:"estimatedMinutes,omitempty"`
}

type adminPlanTemplate struct {
	ID                  string                  `json:"id"`
	Title               string                  `json:"title"`
	Tagline             string                  `json:"tagline"`
	Icon                string                  `json:"icon"`
	Accent              *string                 `json:"accent"`
	TargetMinutes       *int                    `json:"targetMinutes"`
	SortOrder           int                     `json:"sortOrder"`
	IsFreeSet           bool                    `json:"isFreeSet"`
	Status              string                  `json:"status"`
	PublishedAt         *time.Time              `json:"publishedAt"`
	ArchivedAt          *time.Time              `json:"archivedAt"`
	CreatedAt           time.Time               `json:"createdAt"`
	UpdatedAt           time.Time               `json:"updatedAt"`
	Version             int64                   `json:"version"`
	ReferencedPlanCount int                     `json:"referencedPlanCount"`
	Stats               adminPlanTemplateStats  `json:"stats"`
	Items               []adminPlanTemplateItem `json:"items"`
	UnresolvedItemIDs   []string                `json:"unresolvedItemIds"`
}

type planTemplateInput struct {
	ID              string   `json:"id"`
	Title           string   `json:"title"`
	Tagline         string   `json:"tagline"`
	Icon            string   `json:"icon"`
	Accent          *string  `json:"accent"`
	TargetMinutes   *int     `json:"targetMinutes"`
	SortOrder       int      `json:"sortOrder"`
	ItemIDs         []string `json:"itemIds"`
	ExpectedVersion int64    `json:"expectedVersion"`
}

type planTemplateVersionInput struct {
	ExpectedVersion int64 `json:"expectedVersion"`
}

type planTemplateOrderEntry struct {
	ID      string `json:"id"`
	Version int64  `json:"version"`
}

type planTemplateOrderInput struct {
	Items []planTemplateOrderEntry `json:"items"`
}

type planTemplateQuerier interface {
	Query(context.Context, string, ...any) (pgx.Rows, error)
	QueryRow(context.Context, string, ...any) pgx.Row
}

type planTemplateScanner interface {
	Scan(...any) error
}

func planTemplateStatus(publishedAt, archivedAt *time.Time) string {
	if archivedAt != nil {
		return "archived"
	}
	if publishedAt != nil {
		return "published"
	}
	return "draft"
}

func validatePlanTemplateInput(in *planTemplateInput, creating bool) error {
	if in == nil {
		return errors.New("template is required")
	}
	in.ID = strings.TrimSpace(strings.ToLower(in.ID))
	in.Title = strings.TrimSpace(in.Title)
	in.Tagline = strings.TrimSpace(in.Tagline)
	in.Icon = strings.TrimSpace(in.Icon)
	if creating {
		if len(in.ID) < 2 || len(in.ID) > 80 || !planTemplateIDPattern.MatchString(in.ID) {
			return errors.New("id must be a 2-80 character lowercase slug")
		}
	} else if in.ID != "" {
		return errors.New("id cannot be changed")
	}
	if in.Title == "" || utf8.RuneCountInString(in.Title) > 160 {
		return errors.New("title is required and must be at most 160 characters")
	}
	if utf8.RuneCountInString(in.Tagline) > 500 {
		return errors.New("tagline must be at most 500 characters")
	}
	if in.Icon == "" {
		in.Icon = "BookMarked"
	}
	if len(in.Icon) > 64 {
		return errors.New("icon must be at most 64 characters")
	}
	if in.Accent != nil {
		accent := strings.TrimSpace(*in.Accent)
		if accent == "" {
			in.Accent = nil
		} else if !hexAccentPattern.MatchString(accent) {
			return errors.New("accent must be a six-digit hex color")
		} else {
			in.Accent = &accent
		}
	}
	if in.TargetMinutes != nil && (*in.TargetMinutes <= 0 || *in.TargetMinutes > 10080) {
		return errors.New("targetMinutes must be between 1 and 10080")
	}
	if in.SortOrder < -1000000 || in.SortOrder > 1000000 {
		return errors.New("sortOrder must be between -1000000 and 1000000")
	}
	if len(in.ItemIDs) > maxPlanTemplateItems {
		return fmt.Errorf("itemIds cannot contain more than %d entries", maxPlanTemplateItems)
	}
	seen := make(map[string]bool, len(in.ItemIDs))
	for i := range in.ItemIDs {
		in.ItemIDs[i] = strings.TrimSpace(in.ItemIDs[i])
		if in.ItemIDs[i] == "" {
			return fmt.Errorf("itemIds[%d] cannot be empty", i)
		}
		if len(in.ItemIDs[i]) > 200 {
			return fmt.Errorf("itemIds[%d] is too long", i)
		}
		if seen[in.ItemIDs[i]] {
			return fmt.Errorf("itemIds contains duplicate %q", in.ItemIDs[i])
		}
		seen[in.ItemIDs[i]] = true
	}
	if !creating && in.ExpectedVersion <= 0 {
		return errors.New("expectedVersion is required")
	}
	return nil
}

func planTemplateAuditState(t *adminPlanTemplate) json.RawMessage {
	if t == nil {
		return nil
	}
	itemIDs := make([]string, len(t.Items))
	for i := range t.Items {
		itemIDs[i] = t.Items[i].ItemID
	}
	raw, _ := json.Marshal(map[string]any{
		"id": t.ID, "title": t.Title, "tagline": t.Tagline, "icon": t.Icon,
		"accent": t.Accent, "targetMinutes": t.TargetMinutes, "sortOrder": t.SortOrder,
		"isFreeSet": t.IsFreeSet, "status": t.Status, "version": t.Version,
		"itemIds": itemIDs, "unresolvedItemIds": t.UnresolvedItemIDs,
	})
	return raw
}

func planTemplateItemIDs(t *adminPlanTemplate) []string {
	if t == nil {
		return nil
	}
	ids := make([]string, len(t.Items))
	for i := range t.Items {
		ids[i] = t.Items[i].ItemID
	}
	return ids
}

func equalPlanTemplateItemIDs(left, right []string) bool {
	if len(left) != len(right) {
		return false
	}
	for i := range left {
		if left[i] != right[i] {
			return false
		}
	}
	return true
}
