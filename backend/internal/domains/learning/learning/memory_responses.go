package learning

import "encoding/json"

type memoryCardsListResponse struct {
	Cards      []ProblemMemoryCardDTO   `json:"cards"`
	Tombstones []MemoryCardTombstoneDTO `json:"tombstones"`
}

type memoryCardsOnlyResponse struct {
	Cards []ProblemMemoryCardDTO `json:"cards"`
}

type memoryCardsLockedResponse struct {
	Cards    []ProblemMemoryCardDTO `json:"cards"`
	Rejected []map[string]string    `json:"rejected"`
}

type memoryCardsWriteResponse struct {
	Cards      []ProblemMemoryCardDTO   `json:"cards"`
	Rejected   []map[string]string      `json:"rejected"`
	Tombstones []MemoryCardTombstoneDTO `json:"tombstones"`
}

type rejectedErrorResponse struct {
	Error    string              `json:"error"`
	Rejected []map[string]string `json:"rejected"`
}

type memoryLanguageProgressResponse struct {
	Progress MemoryLanguageProgressDTO `json:"progress"`
}

type adminMemoryRoomOverridesResponse struct {
	Overrides []adminMemoryRoomOverride `json:"overrides"`
}

type adminMemoryRoomOverrideResponse struct {
	Override adminMemoryRoomOverride `json:"override"`
}

type publicMemoryRoomOverridesResponse struct {
	Overrides []publicMemoryRoomOverride `json:"overrides"`
}

type publicMemoryRoomAnnotationsResponse struct {
	Annotations []publicMemoryRoomAnnotation `json:"annotations"`
}

type adminMemoryRoomAnnotationsResponse struct {
	Annotations []adminMemoryRoomAnnotation `json:"annotations"`
}

type adminMemoryRoomAnnotationResponse struct {
	Annotation adminMemoryRoomAnnotation `json:"annotation"`
}

type memoryRoomBookResponse struct {
	ItemID            string            `json:"itemId"`
	Spec              json.RawMessage   `json:"spec"`
	Summary           json.RawMessage   `json:"summary"`
	ReferencedLexicon memoryRoomLexicon `json:"referencedLexicon"`
}

type memoryRoomStudyRejectedResponse struct {
	Error    string                     `json:"error"`
	Rejected []memoryRoomStudyRejection `json:"rejected"`
}

type memoryRoomStudyWriteResponse struct {
	Applied  map[string]int             `json:"applied"`
	Rejected []memoryRoomStudyRejection `json:"rejected"`
}

type memoryRoomChoicesOnlyResponse struct {
	Choices []MemoryRoomChoiceDTO `json:"choices"`
}

type memoryRoomChoicesWriteResponse struct {
	Choices  []MemoryRoomChoiceDTO `json:"choices"`
	Rejected []map[string]string   `json:"rejected"`
}

type memoryScenePreferencesOnlyResponse struct {
	Preferences []MemoryScenePreferenceDTO `json:"preferences"`
}

type memoryScenePreferencesWriteResponse struct {
	Preferences []MemoryScenePreferenceDTO `json:"preferences"`
	Rejected    []map[string]string        `json:"rejected"`
}

type sceneImageResponse struct {
	Image adminMemorySceneUpload `json:"image"`
}

type adminMemoryScenesTotals struct {
	Problems int `json:"problems"`
	Active   int `json:"active"`
	Deleted  int `json:"deleted"`
}

type adminMemoryScenesResponse struct {
	Problems []adminMemorySceneProblem `json:"problems"`
	Assets   []adminMemorySceneAsset   `json:"assets"`
	Uploads  []adminMemorySceneUpload  `json:"uploads"`
	Totals   adminMemoryScenesTotals   `json:"totals"`
}

type adminMemoryScenePublishResponse struct {
	OK        bool `json:"ok"`
	Changed   bool `json:"changed"`
	Published bool `json:"published"`
}

type sceneTopicsResponse struct {
	Topics         []sceneTopicSummary `json:"topics"`
	SceneAllowance sceneAllowance      `json:"sceneAllowance"`
}

type sceneTopicDetailResponse struct {
	ID             string            `json:"id"`
	Title          string            `json:"title"`
	Blurb          string            `json:"blurb"`
	Entries        []json.RawMessage `json:"entries"`
	SceneAllowance sceneAllowance    `json:"sceneAllowance"`
}

type adminMemorySceneCreateResponse struct {
	OK        bool  `json:"ok"`
	Version   int64 `json:"version"`
	Published bool  `json:"published"`
}

type adminMemorySceneUpdateResponse struct {
	OK      bool  `json:"ok"`
	Version int64 `json:"version"`
}
