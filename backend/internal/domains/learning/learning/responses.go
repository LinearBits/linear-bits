package learning

import (
	"encoding/json"
	"time"
)

type coachingSharesResponse struct {
	Shares []LearnerSharing `json:"shares"`
}

type coachingEducatorsResponse struct {
	Educators []CoachingPeer `json:"educators"`
}

type coachingLearnersResponse struct {
	Learners []CoachingPeer `json:"learners"`
}

type similarItemsResponse struct {
	Items []SimilarItemDTO `json:"items"`
}

type dailyCompleteResponse struct {
	Date        string               `json:"date"`
	ItemID      string               `json:"itemId"`
	Completed   bool                 `json:"completed"`
	AlreadyDone bool                 `json:"alreadyDone"`
	Streak      int                  `json:"streak"`
	BestStreak  int                  `json:"bestStreak"`
	TotalDays   int                  `json:"totalDays"`
	CompletedAt *time.Time           `json:"completedAt,omitempty"`
	History     []DailyCompletionDTO `json:"history"`
}

type echoesUnavailableResponse struct {
	ContractVersion int    `json:"contractVersion"`
	PolicyVersion   string `json:"policyVersion"`
	Source          string `json:"source"`
	Hits            []any  `json:"hits"`
	Clusters        []any  `json:"clusters"`
}

type enrollmentsResponse struct {
	Enrollments []EnrollmentDTO `json:"enrollments"`
}

type enrollmentResponse struct {
	Enrollment EnrollmentDTO `json:"enrollment"`
}

type fsrsGradeResponse struct {
	OK     bool          `json:"ok"`
	Card   ReviewCardDTO `json:"card"`
	Rating int           `json:"rating"`
}

type fsrsParamsResponse struct {
	ContractVersion int       `json:"contractVersion"`
	PolicyVersion   string    `json:"policyVersion"`
	W               []float64 `json:"w"`
	Scope           string    `json:"scope"`
	Source          string    `json:"source"`
}

type itemIDsResponse struct {
	ItemIDs []string `json:"itemIds"`
}

type problemTagsResponse struct {
	Items []ProblemTagDTO `json:"items"`
}

type misconceptionsResponse struct {
	ContractVersion int                    `json:"contractVersion"`
	ItemID          string                 `json:"itemId"`
	PolicyVersion   string                 `json:"policyVersion"`
	Clusters        []MisconceptionCluster `json:"clusters"`
}

type mistakeJournalListResponse struct {
	Entries  []MistakeEntry `json:"entries"`
	DueCount int            `json:"dueCount"`
}

type mistakeEntryResponse struct {
	Entry MistakeEntry `json:"entry"`
}

type deletedResponse struct {
	Deleted bool `json:"deleted"`
}

type mlUnavailableResponse struct {
	Available bool   `json:"available"`
	Reason    string `json:"reason"`
}

type mlResultResponse struct {
	Available bool            `json:"available"`
	Module    string          `json:"module"`
	Result    json.RawMessage `json:"result"`
}

type mlModelsResponse struct {
	Available bool            `json:"available"`
	Models    json.RawMessage `json:"models"`
}

type mlAnomaliesResponse struct {
	Available   bool             `json:"available"`
	Days        int              `json:"days"`
	From        string           `json:"from"`
	To          string           `json:"to"`
	Metrics     []map[string]any `json:"metrics"`
	Unavailable []map[string]any `json:"unavailable"`
}

type notesListResponse struct {
	Notes      []NoteDTO          `json:"notes"`
	Tombstones []NoteTombstoneDTO `json:"tombstones"`
}

type notesWriteResponse struct {
	Notes      []NoteDTO          `json:"notes"`
	Tombstones []NoteTombstoneDTO `json:"tombstones"`
	Rejected   []rejectedRow      `json:"rejected"`
}

type draftsListResponse struct {
	Drafts     []CodeDraftDTO          `json:"drafts"`
	Tombstones []CodeDraftTombstoneDTO `json:"tombstones"`
}

type draftsWriteResponse struct {
	Drafts     []CodeDraftDTO          `json:"drafts"`
	Tombstones []CodeDraftTombstoneDTO `json:"tombstones"`
	Rejected   []rejectedRow           `json:"rejected"`
}

type signInRequiredMeterResponse struct {
	Error  string `json:"error"`
	Reason string `json:"reason"`
	Key    string `json:"key"`
}

type assessmentResultResponse struct {
	Result AssessmentResultDTO `json:"result"`
}

type prereqAuditResponse struct {
	ContractVersion int                `json:"contractVersion"`
	PolicyVersion   string             `json:"policyVersion"`
	Edges           []PrereqEdgeReport `json:"edges"`
	Suggestions     []PrereqSuggestion `json:"suggestions"`
	WeakCount       int                `json:"weakCount"`
	SampleSize      int                `json:"sampleSize"`
	SampleTruncated bool               `json:"sampleTruncated"`
}

type problemStatsResponse struct {
	Stats     []ProblemStatsDTO `json:"stats"`
	Truncated bool              `json:"truncated"`
}

type problemVerificationsResponse struct {
	Verifications []publicProblemVerification `json:"verifications"`
}

type progressWriteResponse struct {
	Problems []ProblemProgressDTO       `json:"problems"`
	Rejected []rejectedRow              `json:"rejected"`
	Applied  []AppliedProgressIncrement `json:"applied"`
}

type attemptsLockedResponse struct {
	OK       bool          `json:"ok"`
	Locked   []string      `json:"locked"`
	Rejected []rejectedRow `json:"rejected"`
}

type attemptsWriteResponse struct {
	OK         bool          `json:"ok"`
	Conflicted []string      `json:"conflicted"`
	Locked     []string      `json:"locked"`
	Rejected   []rejectedRow `json:"rejected"`
}

type recallDojoResponse struct {
	ProblemID      string                  `json:"problemId"`
	PluginID       string                  `json:"pluginId"`
	GameID         string                  `json:"gameId"`
	Title          string                  `json:"title"`
	Summary        string                  `json:"summary"`
	ContentVersion string                  `json:"contentVersion"`
	Levels         []recallDojoPublicLevel `json:"levels"`
	Progress       recallDojoProgress      `json:"progress"`
}

type recallDojoGradeResponse struct {
	ProblemID       string             `json:"problemId"`
	PluginID        string             `json:"pluginId"`
	GameID          string             `json:"gameId"`
	ContentVersion  string             `json:"contentVersion"`
	LevelID         string             `json:"levelId"`
	OptionID        string             `json:"optionId"`
	Correct         bool               `json:"correct"`
	CorrectOptionID string             `json:"correctOptionId"`
	Explanation     string             `json:"explanation"`
	Progress        recallDojoProgress `json:"progress"`
	Saved           *bool              `json:"saved,omitempty"`
}

type tokenPriceChangedResponse struct {
	Error string `json:"error"`
	Cost  int    `json:"cost"`
}

type insufficientTokensResponse struct {
	Error   string `json:"error"`
	Cost    int    `json:"cost"`
	Balance int    `json:"balance"`
}

type tokenUnlockResponse struct {
	OK              bool       `json:"ok"`
	ActionKey       string     `json:"action_key,omitempty"`
	TargetID        string     `json:"target_id"`
	Cost            int        `json:"cost"`
	Balance         *int       `json:"balance,omitempty"`
	Unlimited       bool       `json:"unlimited"`
	AlreadyUnlocked bool       `json:"already_unlocked"`
	ExpiresAt       *time.Time `json:"expires_at,omitempty"`
}

type reviewsWriteResponse struct {
	Cards         []ReviewCardDTO `json:"cards"`
	LockedPending []string        `json:"lockedPending"`
}

type reviewsListResponse struct {
	Cards []ReviewCardDTO `json:"cards"`
}

type rewardsRecomputeResponse struct {
	XPAwarded    int              `json:"xpAwarded"`
	Unlocked     []string         `json:"unlocked"`
	XP           int              `json:"xp"`
	Level        int              `json:"level"`
	Achievements []AchievementDTO `json:"achievements"`
	RecentXP     []XPEventDTO     `json:"recentXp"`
	Evidence     *RewardEvidence  `json:"evidence,omitempty"`
}

type runChallengeV2Response struct {
	Challenge     string         `json:"challenge"`
	ExpiresAt     string         `json:"expiresAt"`
	PolicyVersion string         `json:"policyVersion"`
	Quota         map[string]any `json:"quota"`
}

type verifyRunV2Response struct {
	OK             bool   `json:"ok"`
	ProblemID      string `json:"problemId"`
	ContentVersion string `json:"contentVersion"`
	PolicyVersion  string `json:"policyVersion"`
	Language       string `json:"language"`
	SourceSHA256   string `json:"sourceSha256"`
	RunPassed      bool   `json:"runPassed"`
	Replayed       bool   `json:"replayed"`
	Assisted       bool   `json:"assisted"`
}

type runCeilingResponse struct {
	Error    string    `json:"error"`
	Reason   string    `json:"reason"`
	Scope    string    `json:"scope"`
	ResetsAt time.Time `json:"resets_at"`
}

type runAccountChangedResponse struct {
	Error  string `json:"error"`
	Reason string `json:"reason"`
}

type runTokenExpiredResponse struct {
	Error  string `json:"error"`
	Reason string `json:"reason"`
	Action string `json:"action"`
}

type runTokenResponse struct {
	Token     string    `json:"token"`
	ExpiresAt time.Time `json:"expires_at"`
	Action    string    `json:"action"`
	Cost      int       `json:"cost"`
	Balance   int       `json:"balance"`
	Unlimited bool      `json:"unlimited"`
	Replayed  bool      `json:"replayed"`
}

type runSignInRequiredResponse struct {
	Error  string `json:"error"`
	Reason string `json:"reason"`
	Action string `json:"action"`
}

type runProRequiredResponse struct {
	Error     string `json:"error"`
	Reason    string `json:"reason"`
	Action    string `json:"action"`
	Feature   string `json:"feature"`
	MinPlan   string `json:"min_plan"`
	ProblemID string `json:"problem_id,omitempty"`
}

type runQuotaUnlimitedResponse struct {
	Unlimited    bool `json:"unlimited"`
	DebugAllowed bool `json:"debug_allowed"`
}

type lessonReadsResponse struct {
	Reads      []LessonReadDTO          `json:"reads"`
	Tombstones []LessonReadTombstoneDTO `json:"tombstones"`
}

type lessonReadsOnlyResponse struct {
	Reads []LessonReadDTO `json:"reads"`
}

type assessmentsResponse struct {
	Results                   []AssessmentResultDTO `json:"results"`
	CompletedRecallProblemIDs []string              `json:"completedRecallProblemIds"`
}

type assessmentsOnlyResponse struct {
	Results []AssessmentResultDTO `json:"results"`
}

type activityDaysResponse struct {
	Days []ActivityDayDTO `json:"days"`
}

type activityDaysWriteResponse struct {
	Days     []ActivityDayDTO `json:"days"`
	Rejected []rejectedRow    `json:"rejected"`
}

type submissionResponse struct {
	Submission SubmissionDTO `json:"submission"`
}

type syncedRecordsResponse struct {
	Records []SyncedRecordDTO `json:"records"`
}

type typeAlongProgressResponse struct {
	Progress []TypeAlongProgressDTO `json:"progress"`
}
