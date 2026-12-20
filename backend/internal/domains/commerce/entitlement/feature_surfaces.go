package entitlement

import "github.com/LinearBits/linear-bits/internal/platform/entitlementkit"

// FeatureSurface tells the admin console what a feature flag opens, where its
// plan decision is checked, and what switching it off does, so an operator
// never moves a feature between plans without knowing who enforces it.
type FeatureSurface struct {
	// Module groups the row in the Pro features matrix (see FeatureModules).
	Module string `json:"module"`
	// Order sorts rows inside a module.
	Order int `json:"-"`
	// Surface is what the feature opens, in operator words.
	Surface string `json:"surface,omitempty"`
	// Enforcement is where the plan decision is checked: "api" (the server
	// refuses), "app" (the learner app hides or walls the surface; the data is
	// public anyway), "api+app", or "none" (sold as a label only, or owned by
	// another service).
	Enforcement string `json:"enforcement"`
	// Core features stay on the Free plan and cannot be switched off here.
	Core bool `json:"core,omitempty"`
	// OffMeans is what deactivating the entitlement row does: "open" lifts
	// the gate for everyone (the row is the policy's kill switch), "closed"
	// leaves no plan granting it.
	OffMeans string `json:"off_means,omitempty"`
	// ActiveLocked rows cannot be switched on or off from the matrix: their
	// row is a platform-wide policy switch with effects far beyond one gate.
	ActiveLocked string `json:"active_locked,omitempty"`
	// Meters are the usage limits that cap the feature per period.
	Meters []string `json:"meters,omitempty"`
}

// FeatureModule is one group in the Pro features matrix.
type FeatureModule struct {
	ID    string `json:"id"`
	Label string `json:"label"`
}

// FeatureModules is the matrix's grouping, in display order.
var FeatureModules = []FeatureModule{
	{ID: "library", Label: "Problem library"},
	{ID: "runner", Label: "Code runner"},
	{ID: "study", Label: "Study tools"},
	{ID: "saved", Label: "Saved learning"},
	{ID: "practice", Label: "Dojo & arcade"},
	{ID: "collab", Label: "Boards & scheduling"},
	{ID: "ai", Label: "AI"},
	{ID: "career", Label: "Career (Jobs)"},
	{ID: "perks", Label: "Membership perks"},
	{ID: "other", Label: "Other"},
}

// FeatureModuleRank orders a module id by FeatureModules; unknown ids sort last.
func FeatureModuleRank(module string) int {
	for i, m := range FeatureModules {
		if m.ID == module {
			return i
		}
	}
	return len(FeatureModules)
}

var featureSurfaces = map[string]FeatureSurface{
	entitlementkit.FlagLearn: {
		Module: "library", Order: 0, Core: true, Enforcement: "none",
		ActiveLocked: "Learn is the product; take it offline with the learn release flag in Feature Flags.",
		Surface:      "The Learn product itself. Release flags take it offline; plans always include it.",
	},
	entitlementkit.FlagPremiumContent: {
		Module: "library", Order: 1, Enforcement: "api+app", OffMeans: "closed",
		ActiveLocked: "Switching it off would take Pro problems away from paying members and open every memory room; mark problems free in Content access instead.",
		Surface:      "Problem library access for signed-in accounts (Easy, Medium & Hard; guests get Easy + the Free Practice Plan and read previews elsewhere), official solutions, quizzes, and Code Insights. Mid/Senior company loops use Company loops, and Depth Rooms use Depth rooms.",
	},
	entitlementkit.FlagExtraSolutions: {
		Module: "library", Order: 2, Enforcement: "api+app", OffMeans: "closed",
		Surface: "Solutions in every language beyond the free ones (Site Config → Solution languages), and multi-language replay.",
	},
	entitlementkit.FlagProblemScenes: {
		Module: "library", Order: 3, Enforcement: "app", OffMeans: "closed",
		Surface: "The Memory House walk and the Scene Book. Regular Memory Rooms stay open under this flag; Depth Rooms require the separate Depth rooms flag.",
	},
	entitlementkit.FlagDepthRooms: {
		Module: "library", Order: 4, Enforcement: "api+app", OffMeans: "closed",
		Surface: "Depth Rooms: the deep interactive half of Memory House with layered code overlays, facts, causal probes, and standalone comparison solutions.",
	},
	"problem_videos": {
		Module: "library", Order: 5, Enforcement: "none", OffMeans: "closed",
		Surface: "Retired by migration 167. Walkthrough videos are public assets and no gate reads this.",
	},
	entitlementkit.FlagCodeExecution: {
		Module: "runner", Order: 0, Enforcement: "api+app", OffMeans: "open",
		Meters:  []string{entitlementkit.MeterSandboxRuns},
		Surface: "Code runs for plans without a Sandbox runs allowance. A plan with an allowance runs on it either way. Switching the row off opens unmetered runs to everyone, guests included.",
	},
	entitlementkit.FlagDebugTrace: {
		Module: "runner", Order: 1, Enforcement: "api+app", OffMeans: "closed",
		Meters:  []string{entitlementkit.MeterDebugTraces},
		Surface: "Step-through Debug tracing in the runner (both hosted and browser-local JS). Hosted traces also check the Debug traces allowance.",
	},
	entitlementkit.FlagMemorization: {
		Module: "study", Order: 0, Enforcement: "app", OffMeans: "closed",
		Surface: "Spaced-repetition review queue, due counts and review reminders. Grading always records history so an upgrade starts with it.",
	},
	entitlementkit.FlagPlans: {
		Module: "study", Order: 1, Enforcement: "app", OffMeans: "closed",
		Surface: "Curated practice plans, company problem sets, custom session builder, saved plans, and Plan Runner. The 24-problem Free Practice Plan and Junior company playbooks stay open.",
	},
	entitlementkit.FlagPrintablePacks: {
		Module: "study", Order: 2, Enforcement: "api+app", OffMeans: "closed",
		Meters:  []string{entitlementkit.MeterPrintablePacks},
		Surface: "Printable / PDF study packs from plans, capped by the Printable packs allowance.",
	},
	entitlementkit.FlagTimedAssessments: {
		Module: "study", Order: 3, Enforcement: "api+app", OffMeans: "closed",
		Meters:  []string{entitlementkit.MeterTimedAssessments},
		Surface: "Timed mock assessments, capped by the Timed assessments allowance.",
	},
	entitlementkit.FlagCompanyLoops: {
		Module: "study", Order: 4, Enforcement: "api+app", OffMeans: "closed",
		Surface: "Mid and Senior company interview loop playbooks (rubrics, high-cut rationales, candidate tips, prep links), and Tech Prep timed interview drills & incident answers past the first per skill, and exact company frequency/recency scores, all checked by the API. Junior loops and basic company counts stay free.",
	},
	entitlementkit.FlagPersonalization: {
		Module: "saved", Order: 0, Enforcement: "api+app", OffMeans: "open",
		ActiveLocked: "This row is the free-learning policy switch: off would bring back guest sign-in walls, token spends and owner-only routes across Learn.",
		Meters:       []string{entitlementkit.MeterCertificateClaims, entitlementkit.MeterStreakFreezes},
		Surface:      "Saves notes, progress, drafts, plans, review history, Mistake Journal, ML insights, Tech Prep progress sync, preferences, and basic insights to the account. Without it, guests and Free accounts keep learning in their browser; bookmarks, tags, and appearance follow every account. Pro learners can still keep learning on one device. Verified credentials are a separate paid operation.",
	},
	entitlementkit.FlagDojo: {
		Module: "practice", Order: 0, Enforcement: "app", OffMeans: "closed",
		Surface: "Recall Dojo sessions on problems. They are retired in this build, so nothing live reads this flag today; every game, each problem's own game included, follows Games.",
	},
	entitlementkit.FlagGames: {
		Module: "practice", Order: 1, Enforcement: "app", OffMeans: "closed",
		Surface: "Game Dojos: the hub and every game, each problem's own game included.",
	},
	entitlementkit.FlagCanvas: {
		Module: "collab", Order: 0, Enforcement: "app", OffMeans: "closed",
		Meters:  []string{entitlementkit.MeterInterviewBoards, entitlementkit.MeterBoardGuests},
		Surface: "Collaboration and interview boards. Board and guest counts are capped by Usage limits.",
	},
	entitlementkit.FlagVideoCreatives: {
		Module: "collab", Order: 1, Enforcement: "api+app", OffMeans: "closed",
		Surface: "Video Creatives mode on the collaboration board, with account-owned scripts, rehearsal and publish preparation.",
	},
	entitlementkit.FlagScheduling: {
		Module: "collab", Order: 2, Enforcement: "app", OffMeans: "closed",
		Meters:  []string{entitlementkit.MeterBookingLinks},
		Surface: "Personal scheduling links and bookings. The app walls the page; the API enforces the Booking links allowance.",
	},
	entitlementkit.FlagUnlimitedAI: {
		Module: "ai", Order: 0, Enforcement: "none", OffMeans: "closed",
		Meters:  []string{entitlementkit.MeterAIRequests},
		Surface: "Legacy unlimited-AI label. The AI coach is metered by AI requests in Usage limits.",
	},
	entitlementkit.FlagAIResume: {
		Module: "career", Order: 3, Enforcement: "none", OffMeans: "closed",
		Surface: "AI resume tailoring in the Jobs app (enforced by the Jobs service).",
	},
	entitlementkit.FlagResumes: {
		Module: "career", Order: 0, Enforcement: "none", OffMeans: "closed",
		Surface: "Resume Studio in the Jobs app (enforced by the Jobs service).",
	},
	entitlementkit.FlagJobtrace: {
		Module: "career", Order: 1, Enforcement: "none", OffMeans: "closed",
		Surface: "Job tracker in the Jobs app (enforced by the Jobs service).",
	},
	entitlementkit.FlagAutoApply: {
		Module: "career", Order: 2, Enforcement: "api+app", OffMeans: "closed",
		Meters:  []string{entitlementkit.MeterJobApplies},
		Surface: "AI Apply in Jobs: the member picks the jobs, and AI Apply fills in each application and submits it after review, through the browser runner or by email. Requires Pro.",
	},
	entitlementkit.FlagPrioritySupport: {
		Module: "perks", Order: 0, Enforcement: "api", OffMeans: "closed",
		Surface: "Support threads are tagged priority for members who hold it.",
	},
	entitlementkit.FlagNewFeatures: {
		Module: "perks", Order: 1, Enforcement: "none", OffMeans: "closed",
		Surface: "Early access label on the pricing page.",
	},
}

// FeatureSurfaceFor describes a flag for the admin console. A flag this
// service has never heard of (an operator-made one) lands in "other" as a
// label until something reads it.
func FeatureSurfaceFor(key, serviceID string) FeatureSurface {
	if s, ok := featureSurfaces[key]; ok {
		return s
	}
	_ = serviceID
	return FeatureSurface{Module: "other", Enforcement: "none", OffMeans: "closed",
		Surface: "Not read by this service yet: a plan can include it, but nothing gates on it."}
}
