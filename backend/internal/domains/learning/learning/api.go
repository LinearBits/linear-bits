package learning

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	resumeopenai "github.com/LinearBits/linear-bits/shared/llm"
	"golang.org/x/sync/singleflight"
)

// ErrNoValidAttempts is returned when every attempt in a batch had a bad id.
var ErrNoValidAttempts = errors.New("no valid attempt ids")

// ErrAttemptConflict rejects an idempotency-key replay with different data.
var ErrAttemptConflict = errors.New("attempt id conflicts with existing attempt")

const (
	maxProgressPush     = 5000
	maxReviewsPush      = 5000
	maxMistakesPush     = 5000
	defaultSyncGetCap   = 1500
	maxAttemptsBatch    = 500
	maxAttemptDuration  = 24 * 60 * 60 * 1000
	maxNotesPush        = 2000
	maxDraftsPush       = 2000
	maxBookmarks        = 5000
	maxProblemTagItems  = 2000
	maxTagsPerItem      = 12
	maxProblemTagLength = 32
	maxEnrollments      = 500
	maxReadsPush        = 5000
	maxAssessmentsPush  = 2000
	maxActivityDays     = 400
	maxNoteBody         = 50_000
	// The learner's free-form pad note (SCRATCH_PAD_ITEM_ID in Learn's notes
	// store). It names no catalog item, so the item-lock filter must not drop it.
	scratchPadItemID = "my-scratch-pad"
	maxDraftCode     = 65_536
	maxLearningID    = 200
	defaultLimit     = 50
	maxLimit         = 200
	// review_schedule.reps is client-supplied and merged with greatest(), so an
	// inflated value still latches on the schedule row. learn-review-100 no
	// longer sums those reps (it counts graded attempts), but the schedule
	// counter is still bounded so a crafted push cannot blow int4 analytics.
	maxReviewReps     = 10_000
	maxReviewInterval = 36_500
	// Mass-minting new schedule rows at reps:1 used to forge review evidence
	// volume; cap brand-new problemIds per sync/import.
	maxNewReviewCardsPerSync = 50
	// problem_progress counters latch via greatest() on sync; bound them so a
	// crafted PUT cannot blow int4 analytics or invent an unbounded streak.
	maxProgressCounter = 10_000
	// maxDojoProgressRows bounds the distinct dojo:<gameId> aggregate rows one
	// account may hold. Those ids name no catalog problem, so the catalog gate
	// cannot bound them the way it bounds every other progress row; this does.
	// The most the web client can emit is one row per catalog Dojo game (59 in
	// web/src/content/dojo/dojoRegistry.ts) plus one per authored problem
	// Dojo in each of the problem:, problem-game: and problem-arcade: families
	// (381 authored plugins, the same set recall_dojos.json is generated from):
	// 59 + 3*381 = 1202. The ceiling leaves the authored set room to nearly triple
	// before a learner who has played everything could meet it, because a silent
	// drop at the cap is the very failure this namespace's gate exemption fixed.
	maxDojoProgressRows = 4096
	// One calendar day's study-action count. The column is int4 and the value is
	// client-supplied, so it is clamped rather than narrowed blindly. The upsert
	// takes greatest(stored, incoming), so PUT and guest import share this one
	// cap: no real day of study produces more study events than this.
	maxActivityDayCount = 200
	maxSyncClockSkew    = 5 * time.Minute
	// Client-supplied clocks older than this fall back to ingest time so a
	// forged year-2000 occurredAt cannot poison FSRS sequencing.
	maxEventOccurredPast = 48 * time.Hour
)

func requireSignedIn(p *identitykit.Profile) (int, string) {
	if p == nil || p.IsAnonymous || strings.TrimSpace(p.ID) == "" {
		return http.StatusUnauthorized, "sign in required"
	}
	return 0, ""
}

// Store is the data access surface for learner state.
type Store interface {
	ListProgress(ctx context.Context, ownerID string, limit int) ([]ProblemProgressDTO, error)
	UpsertProgress(ctx context.Context, ownerID string, items []ProblemProgressDTO) ([]ProblemProgressDTO, error)
	// InsertAttempts commits the attempts it can and returns the ids it could
	// not — an id already stored against different data. See Repository.InsertAttempts.
	InsertAttempts(ctx context.Context, ownerID string, items []AttemptDTO) ([]string, error)
	ListMistakes(ctx context.Context, ownerID string, limit int) ([]AttemptDTO, error)
	ListReviews(ctx context.Context, ownerID string, limit int) ([]ReviewCardDTO, error)
	ListDueReviews(ctx context.Context, ownerID string, at time.Time, limit int) ([]ReviewCardDTO, error)
	UpsertReviews(ctx context.Context, ownerID string, cards []ReviewCardDTO) ([]ReviewCardDTO, error)
	ListNotes(ctx context.Context, ownerID string, limit int) ([]NoteDTO, error)
	UpsertNotes(ctx context.Context, ownerID string, notes []NoteDTO) ([]NoteDTO, error)
	DeleteNote(ctx context.Context, ownerID, itemID, kind string, deletedAt time.Time) (bool, error)
	ListDrafts(ctx context.Context, ownerID string, limit int) ([]CodeDraftDTO, error)
	UpsertDrafts(ctx context.Context, ownerID string, drafts []CodeDraftDTO) ([]CodeDraftDTO, error)
	DeleteDraft(ctx context.Context, ownerID, itemID, language string, deletedAt time.Time) (bool, error)
	ListBookmarks(ctx context.Context, ownerID string, limit int) ([]string, error)
	MergeBookmarks(ctx context.Context, ownerID string, itemIDs []string) ([]string, error)
	ListProblemTags(ctx context.Context, ownerID string, limit int) ([]ProblemTagDTO, error)
	// ReplaceProblemTags reads the stored set under the per-owner set lock and
	// writes build(existing) in the same transaction. A build error rolls back
	// without writing and is returned as is.
	ReplaceProblemTags(ctx context.Context, ownerID string, build func(existing []ProblemTagDTO) ([]ProblemTagDTO, error)) ([]ProblemTagDTO, error)
	ListEnrollments(ctx context.Context, ownerID string, limit int) ([]EnrollmentDTO, error)
	UpsertEnrollments(ctx context.Context, ownerID string, items []EnrollmentDTO) ([]EnrollmentDTO, error)
	ListReads(ctx context.Context, ownerID string, limit int) ([]LessonReadDTO, error)
	UpsertReads(ctx context.Context, ownerID string, items []LessonReadDTO) ([]LessonReadDTO, error)
	DeleteRead(ctx context.Context, ownerID, itemID string, deletedAt time.Time) (bool, error)
	PublishedReadingIDs(ctx context.Context, itemIDs []string) (map[string]struct{}, error)
	ListAssessments(ctx context.Context, ownerID string, limit int) ([]AssessmentResultDTO, error)
	GetAssessmentForGrade(ctx context.Context, ownerID, checkpointID string) (*AssessmentResultDTO, error)
	UpsertAssessments(ctx context.Context, ownerID string, items []AssessmentResultDTO) ([]AssessmentResultDTO, error)
	ListActivity(ctx context.Context, ownerID string, limit int) ([]ActivityDayDTO, error)
	UpsertActivity(ctx context.Context, ownerID string, items []ActivityDayDTO) ([]ActivityDayDTO, error)
}

type pagedNoteStore interface {
	ListNotesPage(context.Context, string, *collectionCursor, int) ([]NoteDTO, error)
}

type noteArchiveStore interface {
	UpdateNoteArchived(ctx context.Context, ownerID, itemID, kind string, archived bool) (*time.Time, bool, error)
}

type pagedDraftStore interface {
	ListDraftsPage(context.Context, string, *collectionCursor, int) ([]CodeDraftDTO, error)
}

type statePageCursor struct {
	At time.Time
	ID string
}

type pagedProgressStore interface {
	ListProgressPage(context.Context, string, *statePageCursor, int) ([]ProblemProgressDTO, error)
}

type pagedMistakesStore interface {
	ListMistakesPage(context.Context, string, *statePageCursor, int) ([]AttemptDTO, error)
}

type pagedReviewsStore interface {
	ListReviewsPage(context.Context, string, *statePageCursor, int) ([]ReviewCardDTO, error)
}

type Handler struct {
	repo               Store
	auth               identitykit.Authenticator
	events             *domainevents.Bus
	aiGateway          *SafeLearningAIGateway
	aiMCP              LearningAIMCPBridge
	aiGrounding        LearningAIGroundingStore
	aiItemGate         LearningAIItemGate
	problemGate        LearningProblemGate
	padML              PadMLClient
	engine             entitlementEngine
	flags              featureflags.Gate
	checkpointKeys     CheckpointGradeKeyLoader
	recallDojoProblems RecallDojoProblemLoader
	// Minimum spacing between graded attempts at the same checkpoint; see
	// gradeAttemptCooldown.
	gradeCooldown time.Duration
	gradeAttempts gradeThrottle
	// now pins the clock for date-dependent routes in tests; nil is time.Now.
	now func() time.Time
	// Ed25519 challenge/result bridge for one-time, server-judged run evidence.
	// Nil is a rolling-deploy-safe disabled state; its routes fail closed.
	runAttestationV2 *runAttestationV2
	// Daily run ceilings (run_ceiling.go). Nil store = not enforced.
	runMints   RunMintStore
	runCeiling runCeilingLimits
	// Cached embedded-catalog snapshot shared by the similar-items rankers.
	embeddedItems embeddedCatalogCache
	// Lazily parsed embedded books owned by this Handler instance.
	depthRooms  depthRoomBookCache
	memoryRooms memoryRoomBookCache
	recallDojos recallDojoCatalogState
	sceneBook   sceneBookCache
	// Exact company scores and report dates, read from the private dataset.
	companyFrequency companyFrequencyData
	// TTL cache for GET /api/learning/mastery responses.
	masteryCache        masteryResponseCache
	recommendationCache recommendationResponseCache
	// Catalog-item paywall bridge for the memory-room read path, so a room
	// whose problem is already free opens without problem_scenes.
	memoryRoomItems MemoryRoomItemGate
	// Daily cap for /api/learning/ml insights and tools.
	mlGatewayMeter       padMLProfileMeter
	rewardsEvidenceCache struct {
		mu       sync.Mutex
		versions ownerGenerations
		byOwner  map[string]rewardsEvidenceCacheEntry
		pruner   cachePruner
		flights  singleflight.Group
	}
	publicMemoryRoomAnnotationCache publicMemoryRoomPayloadCache[publicMemoryRoomAnnotation]
	// Learner scene topics merged with admin scene state; see scenes_topic_cache.go.
	sceneTopics                   sceneTopicCache
	publicMemoryRoomOverrideCache publicMemoryRoomPayloadCache[publicMemoryRoomOverride]
	// Replay cache for guest-import Idempotency-Key.
	guestImportOnce   sync.Once
	guestImportReplay *guestImportReplayCache
	// Secret shared with the learning hub's sandbox proxy, so this API can mint
	// the short-lived run token the proxy demands — after charging the meter.
	// Empty disables minting rather than minting unsigned; see run_token_api.go.
	runnerSessionSecret string
	// Daily sandbox-run allowance for Free accounts; see run_quota.go.
	runQuota runQuotaMeter
	// Activity days for every signed-in learner; see activity_days.go.
	activityDays ActivityDayStore
	// Sends the "you are out of tokens" notice; nil disables it. See wallet_mail.go.
	walletMailer WalletMailer
	// notifications tracks wallet mail sent after the response.
	notifications sync.WaitGroup
}

func (h *Handler) requireReleaseFeature(w http.ResponseWriter, r *http.Request, key featureflags.Key) bool {
	if featureflags.Enabled(r.Context(), h.flags, key) {
		return true
	}
	w.Header().Set("Retry-After", "60")
	httputil.WriteErr(w, http.StatusServiceUnavailable, "feature temporarily unavailable")
	return false
}

func NewHandler(repo Store, auth identitykit.Authenticator, opts ...HandlerOption) *Handler {
	var gwOpts []AIGatewayOption
	if safetyStore, ok := repo.(LearningAISafetyStore); ok {
		gwOpts = append(gwOpts, WithSafetyStore(safetyStore))
	}
	gateway := NewSafeLearningAIGateway(nil, 20, gwOpts...)
	h := &Handler{
		repo: repo, auth: auth, aiGateway: gateway,
		gradeCooldown: gradeAttemptCooldown,
	}
	for _, opt := range opts {
		if opt != nil {
			opt(h)
		}
	}
	return h
}

func (h *Handler) ConfigureAI(
	grounding LearningAIGroundingStore,
	profiles LearningAIProfileStore,
	fallback *resumeopenai.Client,
	dailyLimit int,
) {
	h.aiGrounding = grounding
	var gwOpts []AIGatewayOption
	if safetyStore, ok := h.repo.(LearningAISafetyStore); ok {
		gwOpts = append(gwOpts, WithSafetyStore(safetyStore))
	}
	h.aiGateway = NewSafeLearningAIGateway(
		newConfiguredLearningAIProviderWithMCP(profiles, fallback, h.aiMCP),
		dailyLimit,
		gwOpts...,
	)
	// This replaces the gateway WithEntitlementEngine wired its limit resolver and
	// meter spender onto, so re-apply them here. Without this, calling
	// ConfigureAI after WithEntitlementEngine — which is the order internal/app
	// uses — left per-plan AI quota and ai_requests metering silently inert.
	h.applyEntitlementEngine(h.engine)
}

// ConfigurePlatformFallbacks attaches ordered server-side chat clients
// (OpenAI -> Anthropic -> Gemini) so AI Coach keeps working regardless of
// which platform LLM environment key is configured.
func (h *Handler) ConfigurePlatformFallbacks(fallbacks []*resumeopenai.Client) {
	if h.aiGateway != nil {
		if cfgProv, ok := h.aiGateway.provider.(*configuredLearningAIProvider); ok && cfgProv != nil {
			cfgProv.fallbacks = fallbacks
		}
	}
}

// ConfigureAIMCP attaches the host MCP bridge so AI Coach can consult internal
// and user-connected external MCP tools when requested.
func (h *Handler) ConfigureAIMCP(bridge LearningAIMCPBridge) {
	h.aiMCP = bridge
	if h.aiGateway != nil {
		if cfgProv, ok := h.aiGateway.provider.(*configuredLearningAIProvider); ok && cfgProv != nil {
			cfgProv.mcp = bridge
		}
	}
}

// learnGated refuses a route while the `learn` kill switch is off.
//
// The flag was client-only: flipping it in /admin/flags hid the SPA routes and
// left every endpoint below serving, so the one control an operator has during
// a learning incident stopped nothing. Applied at registration and spelled out
// per route, so the gate is visible where the route is declared and
// TestLearnKillSwitchCoversEveryLearnerRoute can walk Register and fail on one
// that ships without it.
//
// The registerXRoutes helpers apply the same wrapper at their registration
// sites. Sub-feature checks (memory_rooms, scenes, run_attestation, …) remain
// additional gates, never substitutes for the product-wide switch.
func (h *Handler) learnGated(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !h.requireReleaseFeature(w, r, featureflags.Learn) {
			return
		}
		next(w, r)
	}
}

func (h *Handler) Register(mux httproute.Router) {
	saved := httproute.With(mux, httproute.Entitlement(entitlementkit.FlagPersonalization))
	free := httproute.With(mux, httproute.Free())
	// Saving learning to the account is the Pro benefit; reading back what the
	// account already holds is not. A learner whose plan lapsed keeps owner-only
	// GETs of their progress, reviews, notes, drafts, enrollments, reads,
	// checkpoint results and type-along progress (docs/BILLING-ENGINE.md).
	free.HandleFunc("GET /api/progress", h.learnGated(h.handleGetProgress))
	saved.HandleFunc("PUT /api/progress", h.learnGated(h.handlePutProgress))
	saved.HandleFunc("POST /api/progress/attempts", h.learnGated(h.handlePostAttempts))
	saved.HandleFunc("GET /api/progress/mistakes", h.learnGated(h.handleGetMistakes))
	free.HandleFunc("GET /api/reviews", h.learnGated(h.handleGetReviews))
	saved.HandleFunc("PUT /api/reviews", h.learnGated(h.handlePutReviews))
	saved.HandleFunc("GET /api/reviews/due", h.learnGated(h.handleGetDueReviews))
	saved.HandleFunc("POST /api/reviews/grade", h.learnGated(h.handlePostReviewGrade))
	free.HandleFunc("GET /api/notes", h.learnGated(h.handleGetNotes))
	saved.HandleFunc("PUT /api/notes", h.learnGated(h.handlePutNotes))
	free.HandleFunc("DELETE /api/notes/{itemId}", h.learnGated(h.handleDeleteNote))
	saved.HandleFunc("POST /api/notes/{itemId}/archive", h.learnGated(h.handleArchiveNote))
	saved.HandleFunc("POST /api/notes/{itemId}/restore", h.learnGated(h.handleRestoreNote))
	free.HandleFunc("GET /api/drafts", h.learnGated(h.handleGetDrafts))
	saved.HandleFunc("PUT /api/drafts", h.learnGated(h.handlePutDrafts))
	free.HandleFunc("DELETE /api/drafts/{itemId}", h.learnGated(h.handleDeleteDraft))
	free.HandleFunc("GET /api/bookmarks", h.learnGated(h.handleGetBookmarks))
	// The full-list replace wiped bookmarks other devices saved; it answers 410.
	free.HandleFunc("PUT /api/bookmarks", h.learnGated(h.handlePutBookmarksRetired))
	free.HandleFunc("PATCH /api/bookmarks", h.learnGated(h.handlePatchBookmarks))
	free.HandleFunc("GET /api/problem-tags", h.learnGated(h.handleGetProblemTags))
	free.HandleFunc("PUT /api/problem-tags", h.learnGated(h.handlePutProblemTags))
	free.HandleFunc("PATCH /api/problem-tags", h.learnGated(h.handlePatchProblemTags))
	free.HandleFunc("GET /api/enrollments", h.learnGated(h.handleGetEnrollments))
	saved.HandleFunc("PUT /api/enrollments", h.learnGated(h.handlePutEnrollments))
	saved.HandleFunc("POST /api/enrollments/{courseId}/complete", h.learnGated(h.handleCompleteEnrollment))
	free.HandleFunc("GET /api/enrollments/{courseId}/evidence", h.learnGated(h.handleGetCourseEvidence))
	free.HandleFunc("GET /api/typealong-progress", h.learnGated(h.handleGetTypeAlongProgress))
	saved.HandleFunc("PUT /api/typealong-progress", h.learnGated(h.handlePutTypeAlongProgress))
	h.registerSyncedRecordRoutes(mux)
	free.HandleFunc("GET /api/reads", h.learnGated(h.handleGetReads))
	saved.HandleFunc("PUT /api/reads", h.learnGated(h.handlePutReads))
	free.HandleFunc("DELETE /api/reads/{itemId}", h.learnGated(h.handleDeleteRead))
	free.HandleFunc("GET /api/assessments", h.learnGated(h.handleGetAssessments))
	saved.HandleFunc("PUT /api/assessments", h.learnGated(h.handlePutAssessments))
	saved.HandleFunc("GET /api/activity", h.learnGated(h.handleGetActivity))
	saved.HandleFunc("PUT /api/activity", h.learnGated(h.handlePutActivity))
	// AI Coach & Pad ML personalization route policy table:
	//   POST   /api/learning/ai                learn + ai_coach + admin or ai_coach_customers + item entitlement + ai_requests quota
	//   GET    /api/learning/ai/history        learn + item entitlement (private owner read)
	//   DELETE /api/learning/ai/history[/{id}] learn + owner session (always allowed so learners can purge data even when ai_coach is off)
	//   GET    /api/learning/mastery           learn + owner session (attempt-derived statistics)
	//   GET    /api/learning/recommendations   learn + owner session (deterministic ranking)
	//   GET    /api/learning/fsrs-params       learn + owner session (built-in scheduler defaults)
	//   GET|POST /api/learning/echoes          learn + owner session
	free.HandleFunc("POST /api/learning/ai", h.learnGated(h.handleLearningAI))
	free.HandleFunc("GET /api/learning/ai/history", h.learnGated(h.handleLearningAIHistory))
	free.HandleFunc("DELETE /api/learning/ai/history", h.learnGated(h.handleClearLearningAIHistory))
	free.HandleFunc("DELETE /api/learning/ai/history/{id}", h.learnGated(h.handleDeleteLearningAIHistory))
	h.registerCoachChatRoutes(mux, free)
	saved.HandleFunc("GET /api/learning/mastery", h.learnGated(h.handleGetMastery))
	saved.HandleFunc("GET /api/learning/recommendations", h.learnGated(h.handleGetRecommendations))
	saved.HandleFunc("GET /api/learning/fsrs-params", h.learnGated(h.handleGetFsrsParams))
	saved.HandleFunc("GET /api/learning/memory-language-progress", h.learnGated(h.handleGetMemoryLanguageProgress))
	saved.HandleFunc("PUT /api/learning/memory-language-progress", h.learnGated(h.handlePutMemoryLanguageProgress))
	saved.HandleFunc("GET /api/learning/calibration", h.learnGated(h.handleGetCalibration))
	free.HandleFunc("GET /api/learning/similar", h.learnGated(h.handleGetSimilar))
	saved.HandleFunc("GET /api/learning/misconceptions", h.learnGated(h.handleGetMisconceptions))
	saved.HandleFunc("GET /api/learning/prereq-audit", h.learnGated(h.handleGetPrereqAudit))
	saved.HandleFunc("GET /api/learning/echoes", h.learnGated(h.handleGetEchoes))
	saved.HandleFunc("POST /api/learning/echoes", h.learnGated(h.handlePostEchoes))
	saved.HandleFunc("POST /api/learning/guest-import", h.learnGated(h.handleGuestImport))
	// Pad ML gateway route policy table (ml_gateway.go; unknown module = 404,
	// model outcomes answer 200 {available, module, result} | {available:false, reason}):
	//   POST /api/learning/ml/insights/{module}       learn + owner session + Pro personalization + mlGatewayMeter; server-injected evidence, allow-listed keys, 64 KiB
	//   POST /api/learning/ml/tools/{module}          learn + owner session + mlGatewayMeter (not Pro); allow-listed keys, 64 KiB
	//   GET  /api/learning/ml/staff/models            learn + admin tier (owner or granted admin)
	//   POST /api/learning/ml/staff/predict/{module}  learn + admin tier; raw pass-through, 256 KiB
	//   GET  /api/learning/ml/staff/anomalies         learn + platform owner (platform growth series)
	httproute.With(saved, httproute.PaidOperation("hosted model insights require Pro")).
		HandleFunc("POST /api/learning/ml/insights/{module}", h.learnGated(h.handleMLInsight))
	free.HandleFunc("POST /api/learning/ml/tools/{module}", h.learnGated(h.handleMLTool))
	free.HandleFunc("GET /api/learning/ml/staff/models", h.learnGated(h.handleMLStaffModels))
	free.HandleFunc("POST /api/learning/ml/staff/predict/{module}", h.learnGated(h.handleMLStaffPredict))
	free.HandleFunc("GET /api/learning/ml/staff/anomalies", h.learnGated(h.handleMLStaffAnomalies))
	h.registerSceneRoutes(mux, free, saved)
	h.registerSubmissionRoutes(mux)
	h.registerProblemStatsRoutes(mux)
	h.registerDailyChallengeRoutes(mux)
	h.registerRewardRoutes(mux)
	h.registerTrustRoutes(mux)
	h.registerRecallDojoRoutes(mux)
	h.registerRunAttestationV2Routes(mux)
	h.registerProblemMemoryCardRoutes(mux)
	h.registerMemoryRoomChoiceRoutes(mux)
	h.registerDepthRoomRoutes(free)
	h.registerMemoryRoomStudyRoutes(mux)
	h.registerMemoryRoomAdminRoutes(mux)
	h.registerContentMetadataRoutes(mux)
	h.registerProblemVerificationRoutes(mux)
	h.registerMemoryRoomAnnotationRoutes(mux)
	h.registerCoachingRoutes(mux)
	h.registerPremiumOperationRoutes(mux)
	h.registerTokenRoutes(mux)
	h.registerRunTokenRoutes(free)
	saved.HandleFunc("GET /api/learning/mistake-journal", h.learnGated(h.handleListMistakeJournal))
	saved.HandleFunc("POST /api/learning/mistake-journal", h.learnGated(h.handleCreateMistakeJournal))
	saved.HandleFunc("PATCH /api/learning/mistake-journal/{id}", h.learnGated(h.handleUpdateMistakeJournal))
	free.HandleFunc("DELETE /api/learning/mistake-journal/{id}", h.learnGated(h.handleDeleteMistakeJournal))
	free.HandleFunc("GET /api/learning/streak-freezes", h.learnGated(h.handleListStreakFreezes))
	free.HandleFunc("POST /api/learning/streak-freezes", h.learnGated(h.handleUseStreakFreeze))
	h.registerActivityDayRoutes(mux)
	h.registerTechPrepRoutes(mux)
	h.registerCompanyLoopRoutes(mux)
	h.registerCompanyFrequencyRoutes(mux)
	h.registerStudyListRoutes(mux)
}

// owner resolves the signed-in profile id, writing the appropriate error and
// returning ok=false when the caller is unauthenticated or anonymous.
func (h *Handler) owner(w http.ResponseWriter, r *http.Request) (string, bool) {
	p, ok := h.ownerProfile(w, r)
	if !ok {
		return "", false
	}
	return p.ID, true
}

func (h *Handler) ownerProfile(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	if h.auth == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "auth unavailable")
		return nil, false
	}
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return nil, false
	}
	if code, msg := requireSignedIn(p); code != 0 {
		httputil.WriteErr(w, code, msg)
		return nil, false
	}
	return p, true
}

func (h *Handler) contentViewer(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	p, ok := h.ownerProfile(w, r)
	if !ok {
		return nil, false
	}
	if !p.CanViewModule(identitykit.ModuleContent) {
		httputil.WriteErr(w, http.StatusForbidden, "forbidden")
		return nil, false
	}
	return p, true
}

// writeErr is httputil.LogAndWriteErrForRequest, kept as a short method so
// every learning handler's error path reads the same as it did calling
// httputil.LogAndWriteErr directly. See that function for what it adds
// (method/path/request_id) and why.
func (h *Handler) writeErr(w http.ResponseWriter, r *http.Request, err error, status int, publicMsg string, args ...any) {
	httputil.LogAndWriteErrForRequest(w, r, err, status, publicMsg, args...)
}

// storeOrUnavailable type-asserts h.repo to T, or writes a 503 and returns the
// zero value. Backs every feature's "does the store support this optional
// interface" accessor (coachingStore, dailyChallengeStore, rewardStore, …) —
// 9 of them were previously identical 7-line functions differing only in T
// and unavailableMsg.
func storeOrUnavailable[T any](h *Handler, w http.ResponseWriter, unavailableMsg string) (T, bool) {
	store, ok := h.repo.(T)
	if !ok {
		httputil.WriteErr(w, http.StatusServiceUnavailable, unavailableMsg)
		var zero T
		return zero, false
	}
	return store, true
}

// existingProgressForSoftLatch fetches only pushedIDs' existing progress rows
// (the fast path for the PUT /api/progress and guest-import soft-latch check)
// when the store supports it, instead of the caller's entire history — falls
// back to the full list otherwise (e.g. a test fake that only implements the
// base Store interface).
func (h *Handler) existingProgressForSoftLatch(
	ctx context.Context, owner string, pushedIDs []string,
) ([]ProblemProgressDTO, error) {
	type byIDsLister interface {
		ListProgressByIDs(ctx context.Context, ownerID string, problemIDs []string) ([]ProblemProgressDTO, error)
	}
	if lister, ok := h.repo.(byIDsLister); ok {
		return lister.ListProgressByIDs(ctx, owner, pushedIDs)
	}
	return h.repo.ListProgress(ctx, owner, maxProgressPush)
}

// existingReviewsForSoftLatch is existingProgressForSoftLatch's sibling for
// PUT /api/reviews and guest-import. pushedIDs should be every id in the
// push BEFORE the paywall filter drops any — handlePutReviews also uses the
// result to look up locked cards' stored state to echo back, which needs
// their rows present too, not just the still-unlocked ones.
func (h *Handler) existingReviewsForSoftLatch(
	ctx context.Context, owner string, pushedIDs []string,
) ([]ReviewCardDTO, error) {
	type byIDsLister interface {
		ListReviewsByIDs(ctx context.Context, ownerID string, problemIDs []string) ([]ReviewCardDTO, error)
	}
	if lister, ok := h.repo.(byIDsLister); ok {
		return lister.ListReviewsByIDs(ctx, owner, pushedIDs)
	}
	return h.repo.ListReviews(ctx, owner, maxReviewsPush)
}

// resolveReadLocks batches the item-paywall check shared by handlePutReads and
// guest_import_api.go's filterGuestImportReads. The catalog-id gate is the
// authority for learner state and fails closed if it is not wired.
func (h *Handler) resolveReadLocks(
	ctx context.Context, owner *identitykit.Profile, published map[string]struct{},
) (map[string]bool, error) {
	ids := make([]string, 0, len(published))
	for id := range published {
		ids = append(ids, id)
	}
	return h.itemLockVerdictsChecked(ctx, owner, ids)
}

// readLocked reports whether a read for itemID should be dropped by the
// paywall check: either it isn't a known-published id, or the batched lock
// check (resolveReadLocks) says it's hidden.
func readLocked(locked map[string]bool, itemID string) bool {
	isLocked, known := locked[itemID]
	return !known || isLocked
}
