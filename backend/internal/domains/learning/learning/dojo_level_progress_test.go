package learning

import (
	"context"
	"encoding/json"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func TestDojoLevelProgressKeepsBestResultsFromDifferentDevices(t *testing.T) {
	pool := softLatchTestPool(t)
	ctx := context.Background()
	owner := softLatchTestOwner(t, pool, "Dojo level progress merge")
	repo := TestRepository(database.NewDB(pool))
	const gameID = "dojo:two-pointers"
	write := func(levels string) error {
		_, err := repo.UpsertProgress(ctx, owner, []ProblemProgressDTO{{
			ProblemID: gameID, Attempts: 1, Correct: 3, DojoLevels: json.RawMessage(levels),
		}})
		return err
	}
	results := make(chan error, 2)
	go func() { results <- write(`{"tp-01":{"stars":3,"bestMoves":5}}`) }()
	go func() {
		results <- write(`{"tp-01":{"stars":2,"bestMoves":4},"tp-02":{"stars":3,"bestMoves":0},"invalid":{"stars":4,"bestMoves":1}}`)
	}()
	for range 2 {
		if err := <-results; err != nil {
			t.Fatal(err)
		}
	}
	// Old clients still send summaries. A summary must never erase details.
	if err := write(""); err != nil {
		t.Fatal(err)
	}
	const exact = `{"tp-01":{"stars":3,"bestMoves":4},"tp-02":{"stars":3,"bestMoves":0}}`
	for name, read := range map[string]func() ([]ProblemProgressDTO, error){
		"page": func() ([]ProblemProgressDTO, error) { return repo.ListProgressPage(ctx, owner, nil, 5) },
		"before": func() ([]ProblemProgressDTO, error) {
			return repo.ListProgressBefore(ctx, owner, time.Now().Add(time.Minute), 5)
		},
		"by ID": func() ([]ProblemProgressDTO, error) { return repo.ListProgressByIDs(ctx, owner, []string{gameID}) },
	} {
		t.Run(name, func(t *testing.T) {
			rows, err := read()
			if err != nil || len(rows) != 1 {
				t.Fatalf("got %v, err %v", rows, err)
			}
			var got, want map[string]struct {
				Stars     int `json:"stars"`
				BestMoves int `json:"bestMoves"`
			}
			if json.Unmarshal(rows[0].DojoLevels, &got) != nil || json.Unmarshal([]byte(exact), &want) != nil {
				t.Fatalf("invalid level data %s", rows[0].DojoLevels)
			}
			if len(got) != len(want) || got["tp-01"] != want["tp-01"] || got["tp-02"] != want["tp-02"] {
				t.Fatalf("got %v, want %v", got, want)
			}
		})
	}
	ordinary, err := repo.UpsertProgress(ctx, owner, []ProblemProgressDTO{{
		ProblemID: "two-sum", Attempts: 1, Correct: 1, DojoLevels: json.RawMessage(exact),
	}})
	if err != nil || len(ordinary) != 1 || len(ordinary[0].DojoLevels) != 0 {
		t.Fatalf("ordinary progress carried Dojo results: %v, err %v", ordinary, err)
	}
}
