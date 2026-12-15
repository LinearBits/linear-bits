package prep

import (
	"context"
	"errors"
	"reflect"
	"testing"
)

func TestNewRepository(t *testing.T) {
	repo := NewRepository(nil)
	if repo == nil {
		t.Errorf("expected non-nil repository")
	}
}

func TestMergePrepPlanItemsPreservesOrReplacesCompletionByPatchPresence(t *testing.T) {
	current := []PrepPlanItem{
		{ItemID: "one", Position: 0, Completed: true},
		{ItemID: "two", Position: 1},
	}

	items, err := mergePrepPlanItems(current, []string{"two", "one"}, nil)
	if err != nil {
		t.Fatal(err)
	}
	want := []PrepPlanItem{
		{ItemID: "two", Position: 0},
		{ItemID: "one", Position: 1, Completed: true},
	}
	if !reflect.DeepEqual(items, want) {
		t.Fatalf("preserved=%+v want=%+v", items, want)
	}

	items, err = mergePrepPlanItems(current, nil, map[string]bool{"two": true})
	if err != nil {
		t.Fatal(err)
	}
	want = []PrepPlanItem{
		{ItemID: "one", Position: 0},
		{ItemID: "two", Position: 1, Completed: true},
	}
	if !reflect.DeepEqual(items, want) {
		t.Fatalf("replaced=%+v want=%+v", items, want)
	}

	_, err = mergePrepPlanItems(current, nil, map[string]bool{"missing": true})
	if !errors.Is(err, errCompletedItemNotInPlan) {
		t.Fatalf("err=%v", err)
	}
}

func TestAppendPrepPlanItemsPreservesProgressAndIsIdempotent(t *testing.T) {
	current := []PrepPlanItem{{ItemID: "first", Position: 0, Completed: true}}
	want := []PrepPlanItem{
		{ItemID: "first", Position: 0, Completed: true},
		{ItemID: "second", Position: 1},
		{ItemID: "third", Position: 2},
	}
	merged, err := appendPrepPlanItems(current, []string{"first", "second", "third"})
	if err != nil || !reflect.DeepEqual(merged, want) {
		t.Fatalf("merged=%+v err=%v want=%+v", merged, err, want)
	}
	again, err := appendPrepPlanItems(merged, []string{"first", "second", "third"})
	if err != nil || !reflect.DeepEqual(again, want) {
		t.Fatalf("again=%+v err=%v want=%+v", again, err, want)
	}
}

func TestGetPrepPlanMalformedIDIsAbsence(t *testing.T) {
	repo := NewRepository(nil)
	plan, err := repo.GetPrepPlan(
		context.Background(),
		"local-03355958-e0b1-4202-9d0d-3d1894d88a71",
		"00000000-0000-0000-0000-000000000001",
	)
	if err != nil {
		t.Fatalf("expected nil error for malformed plan id, got %v", err)
	}
	if plan != nil {
		t.Fatalf("expected nil plan for malformed plan id")
	}
}

func TestUpdateDeletePrepPlanMalformedIDIsAbsence(t *testing.T) {
	repo := NewRepository(nil)
	ctx := context.Background()
	owner := "00000000-0000-0000-0000-000000000001"
	localID := "local-03355958-e0b1-4202-9d0d-3d1894d88a71"

	plan, ok, err := repo.UpdatePrepPlan(ctx, localID, owner, nil, nil, nil, nil)
	if err != nil || ok || plan != nil {
		t.Fatalf("update: want (nil, false, nil), got (%v, %v, %v)", plan, ok, err)
	}
	deleted, err := repo.DeletePrepPlan(ctx, localID, owner)
	if err != nil || deleted {
		t.Fatalf("delete: want (false, nil), got (%v, %v)", deleted, err)
	}
}
