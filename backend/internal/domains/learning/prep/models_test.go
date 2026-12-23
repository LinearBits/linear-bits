package prep

import (
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/learning/prep/sqlcgen"
)

func TestPrepPlanFromFullRowDecodesItems(t *testing.T) {
	plan, err := prepPlanFromFullRow(sqlcgen.ListFullPrepPlansRow{
		ID:             "p1",
		OwnerProfileID: "owner",
		Title:          "Graphs",
		Notes:          "keep going",
		Origin:         "template",
		Items:          []byte(`[{"itemId":"two-sum","position":0,"completed":true}]`),
	})
	if err != nil {
		t.Fatal(err)
	}
	if plan.ID != "p1" || plan.Title != "Graphs" || plan.Notes != "keep going" {
		t.Fatalf("header=%+v", plan)
	}
	if len(plan.Items) != 1 || plan.Items[0].ItemID != "two-sum" || !plan.Items[0].Completed {
		t.Fatalf("items=%+v", plan.Items)
	}
}

func TestPrepPlanFromFullRowEmptyItems(t *testing.T) {
	plan, err := prepPlanFromFullRow(sqlcgen.ListFullPrepPlansRow{
		ID: "empty", Title: "Empty", Items: []byte(`[]`),
	})
	if err != nil {
		t.Fatal(err)
	}
	if plan.Items == nil || len(plan.Items) != 0 {
		t.Fatalf("items=%+v", plan.Items)
	}
}
