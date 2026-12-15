package prep

import (
	"encoding/json"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/jackc/pgx/v5/pgtype"
)

// PrepPlan is a named, owner-held ordered collection of problem item ids.
type PrepPlan struct {
	ID               string          `json:"id"`
	OwnerProfileID   string          `json:"ownerProfileId"`
	Title            string          `json:"title"`
	Notes            string          `json:"notes"`
	Origin           string          `json:"origin"`
	SourceTemplateID string          `json:"sourceTemplateId,omitempty"`
	GenerationParams json.RawMessage `json:"generationParams,omitempty"`
	Items            []PrepPlanItem  `json:"items"`
	CreatedAt        time.Time       `json:"createdAt"`
	UpdatedAt        time.Time       `json:"updatedAt"`
	// ArchivedAt is set while the learner has the plan filed away. Archived
	// plans stay readable and restorable; they only leave the working list.
	// The single-plan read does not carry it.
	ArchivedAt *time.Time `json:"archivedAt,omitempty"`
}

// PrepPlanSummary is a lightweight row for list views (no items slice).
type PrepPlanSummary struct {
	ID     string `json:"id"`
	Title  string `json:"title"`
	Origin string `json:"origin"`
	// SourceTemplateID is the template this plan was started from, when it was.
	// Without it the list view cannot tell that a learner already has a copy of
	// a template, so "Start the Free Practice Plan" would mint a second plan on
	// every click instead of resuming the one they are partway through.
	SourceTemplateID string     `json:"sourceTemplateId,omitempty"`
	ItemCount        int        `json:"itemCount"`
	ItemIDs          []string   `json:"itemIds"`
	CompletedCount   int        `json:"completedCount"`
	UpdatedAt        time.Time  `json:"updatedAt"`
	ArchivedAt       *time.Time `json:"archivedAt,omitempty"`
}

// PrepPlanItem is one problem slot in an ordered plan.
type PrepPlanItem struct {
	ItemID    string `json:"itemId"`
	Position  int    `json:"position"`
	Completed bool   `json:"completed"`
	Locked    bool   `json:"locked,omitempty"`
}

func prepPlanFromHeader(row postgres.GetPrepPlanHeaderRow) PrepPlan {
	return PrepPlan{
		ID:               row.ID,
		OwnerProfileID:   row.OwnerProfileID,
		Title:            row.Title,
		Notes:            row.Notes,
		Origin:           row.Origin,
		SourceTemplateID: row.SourceTemplateID.String,
		GenerationParams: json.RawMessage(row.GenerationParams),
		CreatedAt:        database.PgTimestamptzTime(row.CreatedAt),
		UpdatedAt:        database.PgTimestamptzTime(row.UpdatedAt),
		ArchivedAt:       prepArchivedAt(row.ArchivedAt),
		Items:            []PrepPlanItem{},
	}
}

func prepPlanFromCreate(row postgres.CreatePrepPlanRow) PrepPlan {
	return PrepPlan{
		ID:               row.ID,
		OwnerProfileID:   row.OwnerProfileID,
		Title:            row.Title,
		Notes:            row.Notes,
		Origin:           row.Origin,
		SourceTemplateID: row.SourceTemplateID.String,
		GenerationParams: json.RawMessage(row.GenerationParams),
		CreatedAt:        database.PgTimestamptzTime(row.CreatedAt),
		UpdatedAt:        database.PgTimestamptzTime(row.UpdatedAt),
		Items:            []PrepPlanItem{},
	}
}

func prepPlanFromUpdate(row postgres.UpdatePrepPlanMetaRow) PrepPlan {
	return PrepPlan{
		ID:               row.ID,
		OwnerProfileID:   row.OwnerProfileID,
		Title:            row.Title,
		Notes:            row.Notes,
		Origin:           row.Origin,
		SourceTemplateID: row.SourceTemplateID.String,
		GenerationParams: json.RawMessage(row.GenerationParams),
		CreatedAt:        database.PgTimestamptzTime(row.CreatedAt),
		UpdatedAt:        database.PgTimestamptzTime(row.UpdatedAt),
		ArchivedAt:       prepArchivedAt(row.ArchivedAt),
	}
}

func prepPlanFromFullRow(row postgres.ListFullPrepPlansRow) (PrepPlan, error) {
	plan := PrepPlan{
		ID:               row.ID,
		OwnerProfileID:   row.OwnerProfileID,
		Title:            row.Title,
		Notes:            row.Notes,
		Origin:           row.Origin,
		SourceTemplateID: row.SourceTemplateID.String,
		GenerationParams: json.RawMessage(row.GenerationParams),
		CreatedAt:        database.PgTimestamptzTime(row.CreatedAt),
		UpdatedAt:        database.PgTimestamptzTime(row.UpdatedAt),
		ArchivedAt:       prepArchivedAt(row.ArchivedAt),
		Items:            []PrepPlanItem{},
	}
	if len(row.Items) > 0 && string(row.Items) != "null" {
		if err := json.Unmarshal(row.Items, &plan.Items); err != nil {
			return PrepPlan{}, err
		}
		if plan.Items == nil {
			plan.Items = []PrepPlanItem{}
		}
	}
	return plan, nil
}

func prepArchivedAt(t pgtype.Timestamptz) *time.Time {
	if !t.Valid {
		return nil
	}
	at := t.Time
	return &at
}

func prepItemsFromRows(rows []postgres.ListPrepPlanItemsRow) []PrepPlanItem {
	out := make([]PrepPlanItem, len(rows))
	for i, row := range rows {
		out[i] = PrepPlanItem{
			ItemID:    row.ItemID,
			Position:  int(row.Position),
			Completed: row.Completed,
		}
	}
	return out
}
