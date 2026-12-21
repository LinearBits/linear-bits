package entitlementkit

const Unlimited = -1

// Meter entitlement keys.
const (
	MeterJobApplies         = "job_applies"
	MeterAIRequests         = "ai_requests"
	MeterResumeSlots        = "resume_slots"
	MeterResumeExports      = "resume_exports"
	MeterHostedResumeDrafts = "hosted_resume_drafts"
	MeterSemanticMatches    = "semantic_matches"
	MeterSavedSearches      = "saved_searches"
	// MeterLearnTokens is the monthly allowance a free account spends to unlock
	// individual premium surfaces. Paid plans resolve it to Unlimited.
	MeterLearnTokens = "learn_tokens"
	// MeterSandboxRuns is the daily allowance of sandbox code runs a Free
	// account holds (migration 279). Paid plans resolve it to Unlimited.
	MeterSandboxRuns = "sandbox_runs"
	// MeterDebugTraces is a per-period allowance of sandbox debug traces for
	// accounts without code_execution (migration 299). Free holds 0 until an
	// operator offers a taster; paid plans resolve it to Unlimited.
	MeterDebugTraces = "debug_traces"
	// MeterPrintablePacks counts printable study packs built per period.
	MeterPrintablePacks = "printable_pack_exports"
	// MeterTimedAssessments counts timed mock assessments started per period.
	MeterTimedAssessments = "timed_assessment_starts"
	// MeterInterviewBoards caps the active interview / collaboration boards a
	// host keeps (migration 305), including boards linked to personal rooms
	// or bookings.
	MeterInterviewBoards = "interview_boards"
	// MeterBookingLinks caps the active scheduling links an owner keeps
	// (migration 300): a standing count, not a ledger.
	MeterBookingLinks = "booking_links"
	// MeterBoardGuests caps the guests a host approves into one board at once
	// (migration 301): a standing count per session.
	MeterBoardGuests = "board_guests"
	// MeterCertificateClaims counts certificates claimed per period for
	// accounts without Personalization (migration 301).
	MeterCertificateClaims = "certificate_claims"
	// MeterStreakFreezes counts monthly streak-freeze shields in the learner's
	// local calendar month (public.learning_streak_freezes).
	MeterStreakFreezes = "streak_freezes"
	// MeterTrackedJobs counts the jobs a member adds or applies to per period in
	// Linear Jobs, each job once.
	MeterTrackedJobs = "tracked_jobs"
)

// AllMeters is every meter entitlement this service knows about, and the list
// admin/dev-unlock resolution grants as Unlimited. Keep it in step with the
// constants above: a meter missing here is a meter an ADMIN gets no allowance
// for, and one missing from knownMeterKey is a meter whose nil-amount admin
// grant is misread as a boolean feature unlock.
var AllMeters = []string{
	MeterJobApplies, MeterAIRequests, MeterResumeSlots, MeterResumeExports, MeterHostedResumeDrafts,
	MeterSemanticMatches, MeterSavedSearches, MeterLearnTokens, MeterSandboxRuns,
	MeterDebugTraces, MeterPrintablePacks, MeterTimedAssessments, MeterInterviewBoards,
	MeterBookingLinks, MeterBoardGuests, MeterCertificateClaims, MeterStreakFreezes,
	MeterTrackedJobs,
}

// Feature flag keys (match billing.Feature* strings).
const (
	FlagCanvas           = "canvas"
	FlagVideoCreatives   = "video_creatives"
	FlagLearn            = "learn"
	FlagGames            = "games"
	FlagDojo             = "dojo"
	FlagPlans            = "plans"
	FlagResumes          = "resumes"
	FlagJobtrace         = "jobtrace"
	FlagAutoApply        = "auto_apply"
	FlagAIResume         = "ai_resume"
	FlagUnlimitedAI      = "unlimited_ai"
	FlagPrioritySupport  = "priority_support"
	FlagNewFeatures      = "new_features"
	FlagPremiumContent   = "premium_content"
	FlagProblemScenes    = "problem_scenes"
	FlagDebugTrace       = "debug_trace"
	FlagMemorization     = "memorization"
	FlagExtraSolutions   = "extra_solutions"
	FlagScheduling       = "scheduling"
	FlagPrintablePacks   = "printable_packs"
	FlagTimedAssessments = "timed_assessments"
	FlagPersonalization  = "personalization"
	FlagCodeExecution    = "code_execution"
	FlagCompanyLoops     = "company_loops"
	FlagDepthRooms       = "depth_rooms"
)

// AllFlags is every flag entitlement this service knows about, and the list
// admin/dev-unlock resolution grants wholesale.
//
// It lives next to the constants deliberately. resolveAdmin used to carry its
// own literal copy, which silently fell two keys behind billing.Feature* —
// printable_packs and timed_assessments — so an ADMIN was refused two features
// every Pro subscriber holds. billing.TestFeatureKeysMatchEntitlementFlags
// fails the build if the two lists diverge again.
var AllFlags = []string{
	FlagCanvas, FlagVideoCreatives, FlagLearn, FlagGames, FlagDojo, FlagPlans, FlagResumes,
	FlagJobtrace, FlagAutoApply, FlagAIResume, FlagUnlimitedAI,
	FlagPrioritySupport, FlagNewFeatures, FlagPremiumContent, FlagProblemScenes,
	FlagDebugTrace, FlagMemorization, FlagExtraSolutions, FlagScheduling,
	FlagPrintablePacks, FlagTimedAssessments, FlagPersonalization,
	FlagCodeExecution, FlagCompanyLoops, FlagDepthRooms,
}

// Token action keys seeded in billing.token_prices (migration 240).
const (
	TokenActionProblemUnlock   = "problem_unlock"
	TokenActionDojoSession     = "dojo_session"
	TokenActionTimedAssessment = "timed_assessment"
	TokenActionCodeRun         = "code_run"
	TokenActionDebugTrace      = "debug_trace"
)

// Token unlock target kinds, used as billing.grants.content_ref_type so the
// unlock resolves through the same Resolved.Content path as a purchase.
//
// TokenTargetRun is the odd one out and deliberately so: a run buys ONE
// execution, not standing access, so its actions debit the meter without
// writing a grant row. SpendForUnlock refuses them and SpendForAction refuses
// every other kind, because the two failure modes are opposite and both bad —
// an unlock that debits without granting, and a consumable that grants
// unlimited re-use for the rest of the period.
const (
	TokenTargetProblem    = "problem"
	TokenTargetDojo       = "dojo"
	TokenTargetAssessment = "assessment"
	TokenTargetRun        = "run"
)

type UnlockHint struct {
	Locked              bool   `json:"locked"`
	RequiredEntitlement string `json:"required_entitlement,omitempty"`
	RequiredOfferID     string `json:"required_offer_id,omitempty"`
	MinPlan             string `json:"min_plan,omitempty"`
	Preview             bool   `json:"preview,omitempty"`
	// RequiresAuth marks a denial that a free ACCOUNT clears: the FE renders a
	// sign-in prompt instead of an upgrade prompt. Only set on the synthetic
	// guest positional gate.
	RequiresAuth bool `json:"requires_auth,omitempty"`
	// Access names the fidelity the viewer still gets despite the denial.
	// AccessRead means the body stays readable while spoilers, drills and
	// paid artifacts are withheld; empty means nothing is served.
	Access string `json:"access,omitempty"`
}

// AccessRead is the UnlockHint.Access value for a readable denial: statement,
// narrative, pattern name and front illustration are served; solutions,
// complexity, quiz, hidden tests and every drill are withheld.
const AccessRead = "read"

// Readable reports whether the denial still serves a readable body.
func (h UnlockHint) Readable() bool {
	return h.Access == AccessRead
}
