package learning

import (
	"encoding/json"
	"testing"
)

func TestPublicSceneEntryNamesActivePlatformDefault(t *testing.T) {
	input := []json.RawMessage{rawSceneEntry("demo-problem", "scene-a", "scene-b")}
	for _, tc := range []struct {
		name   string
		state  memorySceneState
		wantID string
	}{
		{name: "none"},
		{name: "sample", state: memorySceneState{Display: []memorySceneDisplayRow{{ProblemID: "demo-problem", SceneID: "scene-b", IsDefault: true}}}, wantID: "scene-b"},
		{name: "front", state: memorySceneState{Display: []memorySceneDisplayRow{{ProblemID: "demo-problem", SceneID: platformFrontSceneID, IsDefault: true}}}, wantID: platformFrontSceneID},
		{name: "retired sample", state: memorySceneState{
			Display:     []memorySceneDisplayRow{{ProblemID: "demo-problem", SceneID: "scene-b", IsDefault: true}},
			Retirements: []memorySceneRetirement{{ProblemID: "demo-problem", SceneID: "scene-b"}},
		}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			entries, err := activeSceneEntries(input, tc.state)
			if err != nil {
				t.Fatal(err)
			}
			var entry struct {
				PlatformDefaultSceneID string `json:"platformDefaultSceneId"`
			}
			if err := json.Unmarshal(entries[0], &entry); err != nil {
				t.Fatal(err)
			}
			if entry.PlatformDefaultSceneID != tc.wantID {
				t.Fatalf("public default=%q, want %q", entry.PlatformDefaultSceneID, tc.wantID)
			}
		})
	}
}
