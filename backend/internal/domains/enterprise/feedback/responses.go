package feedback

import "time"

type feedbackListResponse struct {
	Rows  []Item `json:"rows"`
	Total int    `json:"total"`
}

type feedbackAssigneesResponse struct {
	Rows []Assignee `json:"rows"`
}

type feedbackCreatedResponse struct {
	OK         bool      `json:"ok"`
	ID         string    `json:"id"`
	Reference  string    `json:"reference"`
	Status     string    `json:"status"`
	CreatedAt  time.Time `json:"createdAt"`
	IsInternal bool      `json:"isInternal"`
}

type feedbackRowsResponse struct {
	Rows []Item `json:"rows"`
}

type feedbackMLUnavailableResponse struct {
	Available bool   `json:"available"`
	Reason    string `json:"reason"`
}

type feedbackMLTriageResponse struct {
	Available bool                        `json:"available"`
	Rows      map[string]TriageSuggestion `json:"rows"`
}

type feedbackMLDuplicatesResponse struct {
	Available bool                  `json:"available"`
	Matches   []DuplicateSuggestion `json:"matches"`
}

type feedbackTagCountsResponse struct {
	Rows []TagCount `json:"rows"`
}

type feedbackActivityResponse struct {
	Rows []Activity `json:"rows"`
}

type feedbackSavedRepliesResponse struct {
	Rows []SavedReply `json:"rows"`
}
