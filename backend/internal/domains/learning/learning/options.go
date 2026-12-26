package learning

import (
	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
)

// HandlerOption configures optional Handler collaborators at construction time.
type HandlerOption func(*Handler)

// WithFeatureGate installs the global operator kill-switch layer. Billing
// entitlements remain a separate, additional check.
func WithFeatureGate(flags featureflags.Gate) HandlerOption {
	return func(h *Handler) { h.flags = flags }
}

// WithEventBus wires the domain event bus for learning progress events.
func WithEventBus(bus *domainevents.Bus) HandlerOption {
	return func(h *Handler) { h.events = bus }
}

// WithEntitlementEngine wires AI daily quota to the ai_requests meter.
func WithEntitlementEngine(e entitlementEngine) HandlerOption {
	return func(h *Handler) { h.applyEntitlementEngine(e) }
}

// WithActivityDayStore wires the per-learner activity-day recorder.
func WithActivityDayStore(s ActivityDayStore) HandlerOption {
	return func(h *Handler) { h.activityDays = s }
}

// WithWalletMailer wires the "you are out of tokens" notice mailer.
func WithWalletMailer(m WalletMailer) HandlerOption {
	return func(h *Handler) { h.walletMailer = m }
}

// WithCheckpointGradeKeyLoader wires server-side checkpoint grading keys.
func WithCheckpointGradeKeyLoader(loader CheckpointGradeKeyLoader) HandlerOption {
	return func(h *Handler) { h.checkpointKeys = loader }
}

// WithAIItemGate wires the catalog paywall gate for AI tutor requests.
func WithAIItemGate(gate LearningAIItemGate) HandlerOption {
	return func(h *Handler) { h.aiItemGate = gate }
}

// WithProblemGate wires the catalog paywall gate for problem-scoped writes.
func WithProblemGate(gate LearningProblemGate) HandlerOption {
	return func(h *Handler) { h.problemGate = gate }
}

// WithRecallDojoProblemLoader wires the problem loader for Recall Dojo drills.
func WithRecallDojoProblemLoader(loader RecallDojoProblemLoader) HandlerOption {
	return func(h *Handler) { h.recallDojoProblems = loader }
}

// WithMemoryRoomItemGate wires the catalog paywall bridge for memory rooms.
func WithMemoryRoomItemGate(gate MemoryRoomItemGate) HandlerOption {
	return func(h *Handler) { h.memoryRoomItems = gate }
}

// WithRunQuotaMeter overrides the daily sandbox-run quota meter.
func WithRunQuotaMeter(m runQuotaMeter) HandlerOption {
	return func(h *Handler) { h.runQuota = m }
}

// RepositoryOption configures optional Repository collaborators at construction time.
type RepositoryOption func(*Repository)

// WithFreeSet installs the curated free set as the daily-challenge pool source.
func WithFreeSet(set FreeSet) RepositoryOption {
	return func(r *Repository) { r.freeSet = set }
}

// WithSceneImageStorage wires shared object storage for Scene Book image uploads.
func WithSceneImageStorage(store SceneImageStorage) RepositoryOption {
	return func(r *Repository) { r.sceneImages = store }
}

// AIGatewayOption configures optional collaborators on SafeLearningAIGateway.
type AIGatewayOption func(*SafeLearningAIGateway)

// WithSafetyStore wires persistent AI safety/quota bookkeeping.
func WithSafetyStore(store LearningAISafetyStore) AIGatewayOption {
	return func(g *SafeLearningAIGateway) { g.safetyStore = store }
}

// WithLimitResolver overrides the fixed dailyLimit per owner (from entitlement grants).
func WithLimitResolver(fn aiLimitResolver) AIGatewayOption {
	return func(g *SafeLearningAIGateway) { g.limitResolver = fn }
}

// WithMeterSpender spends against the entitlement ai_requests meter when set.
func WithMeterSpender(fn aiMeterSpender) AIGatewayOption {
	return func(g *SafeLearningAIGateway) { g.meterSpender = fn }
}

// WithMeterRefunder refunds a spent ai_requests unit when the provider fails or
// the response is withheld.
func WithMeterRefunder(fn aiMeterRefunder) AIGatewayOption {
	return func(g *SafeLearningAIGateway) { g.meterRefunder = fn }
}

// WithMeterRemaining reads the entitlement meter balance for fallback responses
// that do not reserve a request.
func WithMeterRemaining(fn aiMeterRemaining) AIGatewayOption {
	return func(g *SafeLearningAIGateway) { g.meterRemaining = fn }
}
