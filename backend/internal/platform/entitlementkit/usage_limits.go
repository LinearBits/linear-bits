package entitlementkit

// UsageLimitSurface tells the admin console what a meter actually limits and
// whether this service enforces it, so an operator never tunes a number that
// nothing reads.
type UsageLimitSurface struct {
	Surface  string
	Enforced bool
	// Countable meters cap things a member owns (a standing count, no reset),
	// rather than things they use per period.
	Countable bool
}

var usageLimitSurfaces = map[string]UsageLimitSurface{
	MeterSandboxRuns: {
		Surface:  "Hosted Run, Run All, and verified Submit (POST /api/learning/run-token) share this allowance.",
		Enforced: true,
	},
	MeterDebugTraces: {
		Surface:  "Hosted debug traces (POST /api/learning/run-token) have their own allowance.",
		Enforced: true,
	},
	MeterAIRequests: {
		Surface:  "AI coach replies (/api/learning/ai). Pro uses its allowance; above 0 on Free opens a coach taster without Pro.",
		Enforced: true,
	},
	MeterBookingLinks: {
		Surface:   "Active scheduling links an owner publishes (Scheduling → event types). Links kept after a downgrade stay live; new ones are refused.",
		Enforced:  true,
		Countable: true,
	},
	MeterPrintablePacks: {
		Surface:  "Print / save-as-PDF study packs from plans. Re-printing the same pack in one period is free.",
		Enforced: true,
	},
	MeterTimedAssessments: {
		Surface:  "Starting a timed mock assessment. Restarting the same plan in one period is free.",
		Enforced: true,
	},
	MeterInterviewBoards: {
		Surface:   "Active interview and collaboration boards, including those linked to personal rooms or bookings. Ending a board frees the slot.",
		Enforced:  true,
		Countable: true,
	},
	MeterLearnTokens: {
		Surface:  "Learn token wallet. Spent only by active token prices (Billing Catalog → Token prices).",
		Enforced: true,
	},
	MeterBoardGuests: {
		Surface:   "Guests a host approves into one interview or study board. Kicking a guest frees the seat; the relay's 10-seat room still caps every plan.",
		Enforced:  true,
		Countable: true,
	},
	MeterCertificateClaims: {
		Surface:  "Claiming a certification award. Pro is unlimited; above 0 on Free claims without Pro. Re-claiming the same award in one period is free.",
		Enforced: true,
	},
	MeterStreakFreezes: {
		Surface:   "Monthly streak-freeze shields counted in the learner's local calendar month (/api/learning/streak-freezes). Free defaults to 1/mo, Pro to 4/mo.",
		Enforced:  true,
		Countable: true,
	},
	MeterTrackedJobs: {
		Surface:  "Jobs: a job added to the pipeline or applied to, once per job per period, from the web app, Job Companion or MCP. AI Apply submissions spend job_applies instead.",
		Enforced: true,
	},
	MeterJobApplies:         {Surface: "Jobs service: auto-apply credits (granted per billing cycle by Stripe sync)."},
	MeterResumeSlots:        {Surface: "Jobs service: stored resumes.", Countable: true},
	MeterResumeExports:      {Surface: "Jobs service: resume exports."},
	MeterHostedResumeDrafts: {Surface: "Jobs: hosted job-specific résumé drafts, when the pilot is enabled.", Enforced: true},
	MeterSemanticMatches:    {Surface: "Jobs service: semantic job matches."},
	MeterSavedSearches:      {Surface: "Jobs service: saved job searches.", Countable: true},
}

// UsageLimitSurfaceFor describes meterKey for the admin console. Unknown
// meters read as not enforced.
func UsageLimitSurfaceFor(meterKey string) UsageLimitSurface {
	return usageLimitSurfaces[meterKey]
}
