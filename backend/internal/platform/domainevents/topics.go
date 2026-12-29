package domainevents

// Core topics. Adding a topic or a payload field is compatible; renaming or
// removing one breaks subscribers and needs a deprecation cycle documented in
// docs/EXTENDING.md. Payloads carry identifiers only, never email addresses,
// source code, or other personal data; subscribers read what they need from
// the database.

// AccountCreatedPayload describes a newly created member account.
type AccountCreatedPayload struct {
	// Method is "password" or "provider" (OAuth, phone, or wallet sign-in).
	Method string
}

// AttemptRecordedPayload describes one learning attempt stored for a learner.
type AttemptRecordedPayload struct {
	AttemptID string
	ItemID    string
	// Kind is "quiz", "reassemble", "recall", or "learning_event" (which
	// includes review grades).
	Kind    string
	Correct bool
}

// ProblemVerifiedPayload describes a hosted run that passed and was verified.
type ProblemVerifiedPayload struct {
	ProblemID      string
	Language       string
	ContentVersion string
}

// LessonCompletedPayload describes a structured lesson marked complete.
type LessonCompletedPayload struct {
	LessonID string
	CourseID string
}

// CourseCompletedPayload describes a server-verified course completion.
type CourseCompletedPayload struct {
	CourseID string
}

// CredentialIssuedPayload describes a verifiable credential issued or revoked
// for a learner. Carries identifiers only (no PII).
type CredentialIssuedPayload struct {
	CredentialID string
	SubjectKind  string
	SubjectID    string
	PublicSlug   string
	Revoked      bool
}

// BookingChangedPayload describes a scheduling appointment lifecycle change.
type BookingChangedPayload struct {
	BookingID          string
	EventTypeID        string
	Action             string // "created", "canceled", "rescheduled"
	InterviewSessionID string
	// ChangeID names this change; a redelivered event carries the same one.
	ChangeID string
}

// TicketRepliedPayload describes a reply posted to a unified support/feedback ticket.
type TicketRepliedPayload struct {
	TicketID   string
	CommentID  string
	AuthorRole string // "operator", "reporter"
}

// ERPDomainEventPayload describes an event forwarded from the embedded ERP
// domain bus. Carries identifiers only (no PII).
type ERPDomainEventPayload struct {
	EventType string
	TenantID  string
	CompanyID string
	EntityID  string
}

var (
	// AccountCreated fires when a sign-up creates an account, as soon as the
	// account is committed. Signing in, linking another provider, and accounts
	// seeded at startup do not fire it.
	AccountCreated = NewTopic[AccountCreatedPayload]("account.created")
	// AttemptRecorded fires for each attempt stored through
	// POST /api/progress/attempts and for each review grade. Attempts refused
	// as malformed, locked, or conflicting are not published. An exact retry of
	// a stored attempt is accepted and published again: dedupe by AttemptID.
	AttemptRecorded = NewTopic[AttemptRecordedPayload]("learning.recorded")
	// ProblemVerified fires when a hosted run result is accepted as a verified
	// pass. A replayed result is not republished, but a learner who solves the
	// same problem again produces another event.
	ProblemVerified = NewTopic[ProblemVerifiedPayload]("problem.verified")
	// LessonCompleted fires when a learner records a completed lesson read.
	LessonCompleted = NewTopic[LessonCompletedPayload]("lesson.completed")
	// CourseCompleted fires when a course enrollment latches verified completion.
	CourseCompleted = NewTopic[CourseCompletedPayload]("course.completed")
	// CredentialIssued fires when a verifiable credential is issued or revoked.
	CredentialIssued = NewTopic[CredentialIssuedPayload]("credential.issued")
	// BookingChanged fires when a scheduling booking is created, rescheduled, or canceled.
	BookingChanged = NewTopic[BookingChangedPayload]("booking.changed")
	// TicketReplied fires when an operator or reporter posts a reply to a ticket.
	TicketReplied = NewTopic[TicketRepliedPayload]("ticket.replied")
	// ERPDomainEvent fires when the embedded Linear ERP domain bus publishes an event.
	ERPDomainEvent = NewTopic[ERPDomainEventPayload]("erp.domain_event")
)

// DurableTopics are the core topics a business process depends on, so they are
// published with PublishDurable and relayed at-least-once by the Outbox. The
// rest stay best-effort: AttemptRecorded and ProblemVerified are high-volume
// signals a subscriber can rebuild from the database, BookingChanged has its
// own transactional outbox in the scheduling module, and ERPDomainEvent is
// forwarded from a bus that is itself durable.
func DurableTopics(o *Outbox) {
	RegisterDurable(o, AccountCreated)
	RegisterDurable(o, CredentialIssued)
	RegisterDurable(o, TicketReplied)
	RegisterDurable(o, LessonCompleted)
	RegisterDurable(o, CourseCompleted)
}
