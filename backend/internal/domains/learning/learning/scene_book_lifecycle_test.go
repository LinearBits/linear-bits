package learning

import (
	"encoding/json"
	"strings"
	"testing"
)

type sceneBookTestSample struct {
	ID string `json:"id"`
}

type sceneBookTestEntry struct {
	Problem struct {
		ID string `json:"id"`
	} `json:"problem"`
	Samples []sceneBookTestSample `json:"samples"`
}

type sceneBookTestTopic struct {
	ID      string               `json:"id"`
	Title   string               `json:"title"`
	Blurb   string               `json:"blurb"`
	Entries []sceneBookTestEntry `json:"entries"`
}

func sceneBookTestTopics() []sceneBookTestTopic {
	entry := sceneBookTestEntry{Samples: []sceneBookTestSample{{ID: "scene-a"}, {ID: "scene-b"}, {ID: "scene-c"}}}
	entry.Problem.ID = "two-sum"
	return []sceneBookTestTopic{{
		ID: "arrays", Title: "Arrays", Blurb: "Array scenes",
		Entries: []sceneBookTestEntry{entry},
	}}
}

func encodeSceneBookTestDocument(
	t *testing.T,
	topics []sceneBookTestTopic,
	mutate func(*sceneBookDoc),
) []byte {
	t.Helper()
	rawTopics, err := json.Marshal(topics)
	if err != nil {
		t.Fatal(err)
	}
	digest, err := sceneBookDigest(rawTopics)
	if err != nil {
		t.Fatal(err)
	}
	sceneCount := 0
	for _, topic := range topics {
		sceneCount += len(topic.Entries)
	}
	doc := sceneBookDoc{
		SchemaVersion: sceneBookSchemaVersion,
		SourceDigest:  digest,
		TopicCount:    len(topics),
		SceneCount:    sceneCount,
		Topics:        rawTopics,
	}
	if mutate != nil {
		mutate(&doc)
	}
	body, err := json.Marshal(doc)
	if err != nil {
		t.Fatal(err)
	}
	return body
}

func TestParseSceneBookLifecycleContract(t *testing.T) {
	topics := sceneBookTestTopics()
	state, err := parseSceneBook(encodeSceneBookTestDocument(t, topics, nil))
	if err != nil {
		t.Fatal(err)
	}
	if len(state.topicByID) != 1 || len(state.problemByID) != 1 || len(state.problems) != 1 {
		t.Fatalf("state inventory topics=%d problem map=%d problems=%d", len(state.topicByID), len(state.problemByID), len(state.problems))
	}
}

func TestParseSceneBookRejectsLifecycleDrift(t *testing.T) {
	tests := []struct {
		name         string
		mutateTopics func([]sceneBookTestTopic) []sceneBookTestTopic
		mutateDoc    func(*sceneBookDoc)
		want         string
	}{
		{name: "schema", mutateDoc: func(doc *sceneBookDoc) { doc.SchemaVersion++ }, want: "schema version"},
		{name: "digest", mutateDoc: func(doc *sceneBookDoc) { doc.SourceDigest = "stale" }, want: "stale lifecycle identity"},
		{name: "topic count", mutateDoc: func(doc *sceneBookDoc) { doc.TopicCount++ }, want: "metadata says"},
		{name: "scene count", mutateDoc: func(doc *sceneBookDoc) { doc.SceneCount++ }, want: "metadata says"},
		{
			name:         "empty inventory",
			mutateTopics: func([]sceneBookTestTopic) []sceneBookTestTopic { return nil },
			want:         "no topics",
		},
		{
			name: "duplicate topic",
			mutateTopics: func(topics []sceneBookTestTopic) []sceneBookTestTopic {
				duplicate := sceneBookTestTopics()[0]
				duplicate.Entries[0].Problem.ID = "three-sum"
				return append(topics, duplicate)
			},
			want: "duplicate scene topic id",
		},
		{
			name: "empty topic",
			mutateTopics: func(topics []sceneBookTestTopic) []sceneBookTestTopic {
				topics[0].Entries = nil
				return topics
			},
			want: "has no entries",
		},
		{
			name: "duplicate problem",
			mutateTopics: func(topics []sceneBookTestTopic) []sceneBookTestTopic {
				duplicate := sceneBookTestTopics()[0]
				duplicate.ID = "hashing"
				return append(topics, duplicate)
			},
			want: "duplicate scene problem id",
		},
		{
			name: "too many samples",
			mutateTopics: func(topics []sceneBookTestTopic) []sceneBookTestTopic {
				topics[0].Entries[0].Samples = append(
					topics[0].Entries[0].Samples, sceneBookTestSample{ID: "scene-d"},
				)
				return topics
			},
			want: "maximum 3",
		},
		{
			name: "duplicate sample",
			mutateTopics: func(topics []sceneBookTestTopic) []sceneBookTestTopic {
				topics[0].Entries[0].Samples[2].ID = "scene-a"
				return topics
			},
			want: "blank or duplicate sample id",
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			topics := sceneBookTestTopics()
			if tc.mutateTopics != nil {
				topics = tc.mutateTopics(topics)
			}
			_, err := parseSceneBook(encodeSceneBookTestDocument(t, topics, tc.mutateDoc))
			if err == nil || !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("error=%v, want substring %q", err, tc.want)
			}
		})
	}
}

func TestValidateSceneBook(t *testing.T) {
	if err := ValidateSceneBook(); err != nil {
		t.Fatal(err)
	}
}

func TestParseSceneBookAllowsSelectedSampleRemovals(t *testing.T) {
	for _, count := range []int{0, 2} {
		topics := sceneBookTestTopics()
		topics[0].Entries[0].Samples = topics[0].Entries[0].Samples[:count]
		state, err := parseSceneBook(encodeSceneBookTestDocument(t, topics, nil))
		if err != nil {
			t.Fatalf("%d samples: %v", count, err)
		}
		if got := len(state.problemByID["two-sum"].Samples); got != count {
			t.Fatalf("%d samples: parsed %d", count, got)
		}
	}
}
