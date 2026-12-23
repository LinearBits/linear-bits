package learning

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"sort"
	"strings"
	"time"
)

const sceneBookSchemaVersion = 1

type sceneBookDoc struct {
	SchemaVersion int             `json:"schemaVersion"`
	SourceDigest  string          `json:"sourceDigest"`
	TopicCount    int             `json:"topicCount"`
	SceneCount    int             `json:"sceneCount"`
	Topics        json.RawMessage `json:"topics"`
}

// sceneTopic keeps entries as RawMessage. The service reads only identity and
// display metadata for retirement filtering; the full authored payload stays
// opaque so new prose fields round-trip without a matching Go struct change.
type sceneTopic struct {
	ID      string            `json:"id"`
	Title   string            `json:"title"`
	Blurb   string            `json:"blurb"`
	Entries []json.RawMessage `json:"entries"`
}

// sceneTopicSummary counts problems with at least one visible scene without
// shipping any scene content in the topic rail.
type sceneTopicSummary struct {
	ID     string `json:"id"`
	Title  string `json:"title"`
	Blurb  string `json:"blurb"`
	Scenes int    `json:"scenes"`
}

type sceneEntryMetadata struct {
	Problem struct {
		ID    string `json:"id"`
		Title string `json:"title"`
	} `json:"problem"`
	Samples []sceneSampleMetadata `json:"samples"`
}

type sceneSampleMetadata struct {
	ID      string `json:"id"`
	Title   string `json:"title"`
	Trigger string `json:"trigger"`
	Story   string `json:"story"`
	Art     struct {
		Kind string `json:"kind"`
		Src  string `json:"src"`
	} `json:"art"`
	MotifIDs []string `json:"motifIds"`
}

type sceneCatalogProblem struct {
	TopicID      string
	TopicTitle   string
	ProblemID    string
	ProblemTitle string
	Samples      []sceneSampleMetadata
}

type memorySceneRetirement struct {
	TopicID        string
	ProblemID      string
	SceneID        string
	DeletedAt      time.Time
	DeletedByID    *string
	DeletedByEmail *string
}

type memorySceneAuditContext struct {
	ActorProfileID string
	ActorEmail     string
	ActorRole      string
	IP             string
	UserAgent      string
	RequestID      string
	Reason         string
	// Action is the audit verb for a retire/restore: "unpublish"/"publish".
	Action string
}

type memorySceneOverride struct {
	TopicID        string
	ProblemID      string
	SceneID        string
	Source         string
	Title          string
	Trigger        string
	Story          string
	ArtSrc         *string
	MotifIDs       []string
	Version        int64
	CreatedAt      time.Time
	UpdatedAt      time.Time
	UpdatedByID    *string
	UpdatedByEmail *string
}

// memorySceneDisplayRow is one admin display-order/default overlay row from
// public.memory_scene_display. Orthogonal to memorySceneOverride (content) and
// memorySceneRetirement (hide/show): a problem can have a display row for a
// scene it has never otherwise customized.
type memorySceneDisplayRow struct {
	TopicID        string
	ProblemID      string
	SceneID        string
	SortOrder      *int
	IsDefault      bool
	Version        int64
	UpdatedAt      time.Time
	UpdatedByID    *string
	UpdatedByEmail *string
}

type memorySceneState struct {
	Retirements []memorySceneRetirement
	Overrides   []memorySceneOverride
	Display     []memorySceneDisplayRow
	Reactions   map[string]map[string]memorySceneReactionSummary
}

type sceneBookState struct {
	topicByID   map[string]*sceneTopic
	topicIndex  []sceneTopicSummary
	problemByID map[string]sceneCatalogProblem
	problems    []sceneCatalogProblem
	assets      []adminMemorySceneAsset
	assetBySrc  map[string]adminMemorySceneAsset
}

type memorySceneStore interface {
	ListMemorySceneState(context.Context) (memorySceneState, error)
	ListMemorySceneStateForTopic(context.Context, string) (memorySceneState, error)
	RetireMemoryScene(
		context.Context,
		string,
		string,
		string,
		memorySceneAuditContext,
	) (bool, error)
	RestoreMemoryScene(
		context.Context,
		string,
		string,
		string,
		memorySceneAuditContext,
	) (bool, error)
	CreateMemoryScene(
		ctx context.Context,
		override memorySceneOverride,
		published bool,
		audit memorySceneAuditContext,
	) (memorySceneOverride, error)
	UpdateMemoryScene(
		context.Context,
		memorySceneOverride,
		memorySceneOverride,
		int64,
		memorySceneAuditContext,
	) (memorySceneOverride, error)
	ReorderMemorySceneDisplay(
		ctx context.Context,
		topicID string,
		problemID string,
		items []memorySceneDisplayOrderItem,
		audit memorySceneAuditContext,
	) error
	SaveDefaultMemoryScene(
		ctx context.Context,
		topicID string,
		problemID string,
		sceneID string,
		expectedVersion int64,
		audit memorySceneAuditContext,
	) error
}

func sceneBookDigest(topics json.RawMessage) (string, error) {
	var compact bytes.Buffer
	if err := json.Compact(&compact, topics); err != nil {
		return "", fmt.Errorf("parse scene book topics: %w", err)
	}
	digest := sha256.Sum256(compact.Bytes())
	return fmt.Sprintf("%x", digest), nil
}

func parseSceneBook(body []byte) (sceneBookState, error) {
	var state sceneBookState
	var doc sceneBookDoc
	if err := json.Unmarshal(body, &doc); err != nil {
		return state, fmt.Errorf("parse scene book export: %w", err)
	}
	if doc.SchemaVersion != sceneBookSchemaVersion {
		return state, fmt.Errorf("scene book schema version %d, want %d", doc.SchemaVersion, sceneBookSchemaVersion)
	}
	digest, err := sceneBookDigest(doc.Topics)
	if err != nil {
		return state, err
	}
	if doc.SourceDigest != digest {
		return state, errors.New("scene book export has stale lifecycle identity")
	}
	var topics []sceneTopic
	if err := json.Unmarshal(doc.Topics, &topics); err != nil {
		return state, fmt.Errorf("parse scene book topics: %w", err)
	}
	if len(topics) == 0 {
		return state, errors.New("scene book has no topics")
	}
	if doc.TopicCount != len(topics) {
		return state, fmt.Errorf("scene book has %d topics, metadata says %d", len(topics), doc.TopicCount)
	}

	state.topicByID = make(map[string]*sceneTopic, len(topics))
	state.topicIndex = make([]sceneTopicSummary, 0, len(topics))
	state.problemByID = make(map[string]sceneCatalogProblem)
	state.problems = make([]sceneCatalogProblem, 0, doc.SceneCount)
	state.assetBySrc = make(map[string]adminMemorySceneAsset)
	sceneCount := 0
	for i := range topics {
		topic := &topics[i]
		topic.ID = strings.TrimSpace(topic.ID)
		if topic.ID == "" {
			return state, errors.New("scene book contains a topic without an id")
		}
		if _, exists := state.topicByID[topic.ID]; exists {
			return state, fmt.Errorf("duplicate scene topic id %q", topic.ID)
		}
		if len(topic.Entries) == 0 {
			return state, fmt.Errorf("scene topic %q has no entries", topic.ID)
		}
		state.topicByID[topic.ID] = topic
		state.topicIndex = append(state.topicIndex, sceneTopicSummary{
			ID: topic.ID, Title: topic.Title, Blurb: topic.Blurb,
			Scenes: len(topic.Entries),
		})
		sceneCount += len(topic.Entries)
		for _, raw := range topic.Entries {
			var entry sceneEntryMetadata
			if err := json.Unmarshal(raw, &entry); err != nil {
				return state, fmt.Errorf("parse scene entry in %q: %w", topic.ID, err)
			}
			entry.Problem.ID = strings.TrimSpace(entry.Problem.ID)
			if entry.Problem.ID == "" {
				return state, fmt.Errorf("scene entry in %q has no problem id", topic.ID)
			}
			if len(entry.Samples) > 3 {
				return state, fmt.Errorf("scene problem %q has %d samples, maximum 3", entry.Problem.ID, len(entry.Samples))
			}
			if _, exists := state.problemByID[entry.Problem.ID]; exists {
				return state, fmt.Errorf("duplicate scene problem id %q", entry.Problem.ID)
			}
			seenSamples := make(map[string]bool, len(entry.Samples))
			for j := range entry.Samples {
				entry.Samples[j].ID = strings.TrimSpace(entry.Samples[j].ID)
				if entry.Samples[j].ID == "" || seenSamples[entry.Samples[j].ID] {
					return state, fmt.Errorf("scene problem %q has a blank or duplicate sample id", entry.Problem.ID)
				}
				seenSamples[entry.Samples[j].ID] = true
				if src := strings.TrimSpace(entry.Samples[j].Art.Src); src != "" {
					state.assetBySrc[src] = adminMemorySceneAsset{
						Src: src, Label: entry.Samples[j].Title,
					}
				}
			}
			problem := sceneCatalogProblem{
				TopicID: topic.ID, TopicTitle: topic.Title,
				ProblemID: entry.Problem.ID, ProblemTitle: entry.Problem.Title,
				Samples: entry.Samples,
			}
			state.problemByID[problem.ProblemID] = problem
			state.problems = append(state.problems, problem)
		}
	}
	if doc.SceneCount != sceneCount {
		return state, fmt.Errorf("scene book has %d scenes, metadata says %d", sceneCount, doc.SceneCount)
	}
	state.assets = make([]adminMemorySceneAsset, 0, len(state.assetBySrc))
	for _, asset := range state.assetBySrc {
		state.assets = append(state.assets, asset)
	}
	sort.Slice(state.assets, func(i, j int) bool {
		return state.assets[i].Label < state.assets[j].Label
	})
	return state, nil
}
