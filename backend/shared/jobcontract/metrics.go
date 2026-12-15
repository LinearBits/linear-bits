package jobcontract

// CareerValue is a member's Jobs progress, shown in billing's value prompts.
type CareerValue struct {
	TrackedApplications int `json:"trackedApplications"`
	Interviewing        int `json:"interviewing"`
	Offers              int `json:"offers"`
	Resumes             int `json:"resumes"`
}

// DashboardMetrics is the Jobs share of the admin dashboard KPIs: tracked
// boards, visible active jobs, pipeline rows, and minutes since the freshest
// poll of a poll-enabled board (nil when none is polled).
type DashboardMetrics struct {
	Companies        int      `json:"companies"`
	ActiveJobs       int      `json:"activeJobs"`
	Applications     int      `json:"applications"`
	PollStaleMinutes *float64 `json:"pollStaleMinutes"`
}

// ResendWebhookEventsTable is where the Jobs module records Resend delivery
// webhooks; the admin webhook view reads it when it exists.
const ResendWebhookEventsTable = JobsSchema + ".resend_webhook_events"
