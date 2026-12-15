package learning

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type memoryCardBatchGate struct {
	locked      map[string]bool
	batchCalls  int
	singleCalls int
	ids         []string
	owner       *identitykit.Profile
}

func (g *memoryCardBatchGate) ProblemLockedForProfile(context.Context, *identitykit.Profile, string) bool {
	g.singleCalls++
	return true
}

func (g *memoryCardBatchGate) ProblemsLockedForProfile(_ context.Context, owner *identitykit.Profile, ids []string) map[string]bool {
	g.batchCalls++
	g.ids = append([]string(nil), ids...)
	g.owner = owner
	return g.locked
}

func TestProblemMemoryCardsBatchChecksAccessWithoutLosingPartialWrites(t *testing.T) {
	for _, mixed := range []bool{false, true} {
		t.Run(fmt.Sprintf("mixed=%t", mixed), func(t *testing.T) {
			gate := &memoryCardBatchGate{locked: make(map[string]bool)}
			cards := make([]ProblemMemoryCardDTO, maxProblemMemoryCardsPush)
			for i := range cards {
				id := fmt.Sprintf("problem-%d", i)
				cards[i] = ProblemMemoryCardDTO{
					ProblemID: id,
					Personal: &ProblemMemoryPersonalDTO{
						Title: "Memory cue", Body: "Remember the sequence.",
						UpdatedAt: time.Date(2025, 3, 1, 0, 0, 0, 0, time.UTC),
					},
				}
				gate.locked[id] = false
			}
			wantAccepted, wantLookup := len(cards), len(cards)
			if mixed {
				cards[1].ProblemID = " problem-0 "
				cards[2].Personal.Title = ""
				gate.locked[cards[3].ProblemID] = true
				delete(gate.locked, cards[4].ProblemID)
				wantAccepted -= 4
				wantLookup -= 2
			}
			body, err := json.Marshal(map[string]any{"cards": cards})
			if err != nil {
				t.Fatal(err)
			}
			store := &memoryCardTestStore{}
			owner := &identitykit.Profile{ID: "learner-batch", IsAnonymous: false}
			handler := NewHandler(store, coachingTestAuth{profile: owner})
			handler.SetProblemGate(gate)
			mux := http.NewServeMux()
			handler.Register(mux)
			res := serveMemoryCards(t, mux, http.MethodPut, string(body))
			if res.Code != http.StatusOK {
				t.Fatalf("status=%d body=%s", res.Code, res.Body.String())
			}
			if gate.singleCalls != 0 || gate.batchCalls != 1 || len(gate.ids) != wantLookup || gate.owner != owner {
				t.Fatalf("access lookup: single=%d batch=%d ids=%d owner=%+v", gate.singleCalls, gate.batchCalls, len(gate.ids), gate.owner)
			}
			if len(store.cards) != wantAccepted || store.cards["problem-0"].Personal.Title != "Memory cue" {
				t.Fatalf("persisted %d cards, want %d", len(store.cards), wantAccepted)
			}
			var result struct {
				Rejected []map[string]string `json:"rejected"`
			}
			if err := json.Unmarshal(res.Body.Bytes(), &result); err != nil {
				t.Fatal(err)
			}
			if len(result.Rejected) != len(cards)-wantAccepted {
				t.Fatalf("rejected=%v", result.Rejected)
			}
			if mixed && (result.Rejected[0]["reason"] != "duplicate problemId" || result.Rejected[2]["reason"] != "this problem is locked" || result.Rejected[3]["reason"] != "this problem is locked") {
				t.Fatalf("rejection semantics changed: %v", result.Rejected)
			}
		})
	}
}
