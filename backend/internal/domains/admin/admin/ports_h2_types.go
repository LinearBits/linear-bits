package admin

import "time"

type H2TemplateItemInfo struct {
	ItemID           string
	Resolved         bool
	Title            string
	Kind             string
	Difficulty       string
	EstimatedMinutes int
}

type H2ContentCourse struct {
	ID        string
	Title     string
	Family    string
	Group     string
	SortOrder int
}

type H2ProblemPlacement struct {
	ProblemID           string
	ProblemTitle        string
	ProblemDifficulty   string
	ItemID              string
	CourseID            string
	CourseTitle         string
	TopicID             string
	TopicTitle          string
	EffectiveDifficulty string
}

type H2ReminderPrefView struct {
	OptedIn         bool
	Cadence         string
	Timezone        string
	QuietHoursStart *string
	QuietHoursEnd   *string
	OptedInAt       *time.Time
	OptedOutAt      *time.Time
	UpdatedAt       time.Time
}

type H2LifecycleMailRow struct {
	Kind   string
	SentAt time.Time
}

type H2OrbitCommentFilter struct {
	Like       string
	EntityType string
	Status     string
	ProfileID  string
}

type H2OrbitCommentRow struct {
	ID                 string
	EntityType         string
	EntityID           string
	ProfileID          *string
	Reaction           string
	Body               string
	CreatedAt          time.Time
	EditedAt           *time.Time
	DeletedAt          *time.Time
	DeletedByProfileID *string
}

type H2OrbitCommentStats struct {
	Total   int64
	Live    int64
	Deleted int64
	Last7d  int64
	Last30d int64
}

type H2OrbitTopEntity struct {
	EntityType string
	EntityID   string
	Comments   int64
	Reactions  int64
}

type H2ReactionRow struct {
	EntityType string
	EntityID   string
	Counts     map[string]int64
	Total      int64
	LastAt     *time.Time
}

type H2PlanTemplateStats struct {
	ItemCount        int
	ResolvedCount    int
	UnresolvedCount  int
	EstimatedMinutes int
	Easy             int
	Medium           int
	Hard             int
}

type H2PlanTemplateItem struct {
	ItemID           string
	Position         int
	Resolved         bool
	Title            string
	Kind             string
	Difficulty       string
	EstimatedMinutes int
}

type H2PlanTemplate struct {
	ID                  string
	Title               string
	Tagline             string
	Icon                string
	Accent              *string
	TargetMinutes       *int
	SortOrder           int
	IsFreeSet           bool
	PublishedAt         *time.Time
	ArchivedAt          *time.Time
	CreatedAt           time.Time
	UpdatedAt           time.Time
	Version             int64
	ReferencedPlanCount int
	Stats               H2PlanTemplateStats
	Items               []H2PlanTemplateItem
	UnresolvedItemIDs   []string
}

type H2PlanTemplateInput struct {
	ID            string
	Title         string
	Tagline       string
	Icon          string
	Accent        *string
	TargetMinutes *int
	SortOrder     int
}

type H2PlanTemplateOrderRow struct {
	ID        string
	Version   int64
	SortOrder int
}

type H2AcquisitionRow struct {
	ProfileID   string
	ActivatedAt time.Time
	RetainedD1  bool
	RetainedD7  bool
	RetainedD30 bool
}

type H2DailyReportActivity struct {
	ActiveLearners                     int
	Submissions                        int
	LearnerReportedAcceptedSubmissions int
	PracticeAttempts                   int
	CorrectAttempts                    int
}

type H2EnrollmentRow struct {
	CourseID   string
	Completed  bool
	Progress   float32
	EnrolledAt time.Time
	UpdatedAt  time.Time
}
