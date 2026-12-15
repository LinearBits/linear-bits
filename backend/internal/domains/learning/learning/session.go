package learning

import "github.com/LinearBits/linear-bits/internal/platform/sessionplan"

// Session wire types — aliased from platform/sessionplan so learning, prep,
// and app composition share one DTO definition without domain coupling.

type (
	SessionReasonCode       = sessionplan.SessionReasonCode
	SessionWarning          = sessionplan.SessionWarning
	SessionRequest          = sessionplan.SessionRequest
	SessionCandidate        = sessionplan.SessionCandidate
	SessionItemProgress     = sessionplan.SessionItemProgress
	SessionSignals          = sessionplan.SessionSignals
	SessionDraftItem        = sessionplan.SessionDraftItem
	SessionCategoryCoverage = sessionplan.SessionCategoryCoverage
	SessionDraft            = sessionplan.SessionDraft
)

const (
	SessionReasonWarmup        = sessionplan.SessionReasonWarmup
	SessionReasonOverdueReview = sessionplan.SessionReasonOverdueReview
	SessionReasonWeakSkill     = sessionplan.SessionReasonWeakSkill
	SessionReasonCoverage      = sessionplan.SessionReasonCoverage
	SessionReasonStretch       = sessionplan.SessionReasonStretch

	SessionWarningBudgetClamped   = sessionplan.SessionWarningBudgetClamped
	SessionWarningFocusUnknown    = sessionplan.SessionWarningFocusUnknown
	SessionWarningRelaxedRecent   = sessionplan.SessionWarningRelaxedRecent
	SessionWarningRelaxedLocked   = sessionplan.SessionWarningRelaxedLocked
	SessionWarningRelaxedMastered = sessionplan.SessionWarningRelaxedMastered
	SessionWarningFocusRelaxed    = sessionplan.SessionWarningFocusRelaxed
	SessionWarningUnderfilled     = sessionplan.SessionWarningUnderfilled
	SessionWarningOverflow        = sessionplan.SessionWarningOverflow
	SessionWarningPoolExhausted   = sessionplan.SessionWarningPoolExhausted
)
