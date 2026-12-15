package credential

import "time"

// Subject kinds. problem, interview, and track (course clear) are issuable.
const (
	SubjectProblem       = "problem"
	SubjectTrack         = "track"
	SubjectInterview     = "interview"
	SubjectCertification = "certification"

	StatusIssued  = "issued"
	StatusRevoked = "revoked"

	schemaVersion  = "lb-cred/1"
	issuerID       = "linearbits"
	credentialType = "jws-ed25519"
)

// RevokedCredential is what a revoke changed: the holder is the one to tell,
// whoever (holder or attester) revoked it.
type RevokedCredential struct {
	ID              string
	HolderProfileID string
	SubjectKind     string
	SubjectID       string
	PublicSlug      string
}

// ProblemEvidenceInput is the strict DB subset the issuance gate reads. A problem
// credential is issuable only when RunPassed is true, the pass was not assisted
// (verified after the learner viewed the reference solution), and
// RunPassedVersion equals the requested content version. Client-pushed
// counters (attempts, streaks, mastered) are not evidence and are not read.
type ProblemEvidenceInput struct {
	ProblemID         string
	ContentVersion    string
	RunPassed         bool
	RunPassedAssisted bool
	RunPassedVersion  string
	RunPassedAt       *time.Time
	SourceSHA256      string // hex SHA-256 of the source the judge accepted; "" for older passes
	JudgeBundleSHA256 string // hex SHA-256 of the judge bundle that graded it; "" when unsigned
	TranscriptDigest  string // hex SHA-256 of the client move transcript; "" when absent
}

// TrackEvidenceInput is the aggregate evidence for a course/track credential,
// built from the learner's course evidence (learning/course_evidence.go, the
// rule course completion uses). It exists only when that evidence is complete.
type TrackEvidenceInput struct {
	TrackID        string
	ContentVersion string
	ClearedAt      *time.Time
	ItemCount      int
	// ItemDigests are stable sorted "kind:id:version" tokens, where version is
	// the content version the evidence was recorded at ("unrecorded" for
	// evidence older than version tracking).
	ItemDigests []string
	// AssistedItems lists, sorted, the problems completed only by a verified
	// run made after the learner viewed the reference solution.
	AssistedItems []string
}

// CourseEvidenceItem is one required item's verdict from the course evidence
// rule (mirrors learning.CourseEvidenceItem; this domain cannot import it).
type CourseEvidenceItem struct {
	ItemID          string
	Kind            string
	ContentVersion  string
	EvidenceVersion string
	Complete        bool
	Assisted        bool
}

// CourseEvidence is a learner's per-item course verdict.
type CourseEvidence struct {
	CourseID    string
	Complete    bool
	CompletedAt *time.Time
	Items       []CourseEvidenceItem
}

// InterviewEvidenceInput is assembled from an ended interview session owned by
// the attesting host. TimelineDigest + CanvasLocked are the anti-cheat signal.
// ParticipantProfileIDs are profile UUIDs evidenced on the session (owner plus
// any candidate/holder ids recorded on the brief); attestations may only bind
// a holder that appears here.
type InterviewEvidenceInput struct {
	InterviewID           string
	Title                 string
	ContentVersion        string
	CanvasLocked          bool
	Recommendation        string
	RubricScores          []int64
	TimelineDigest        string // hex SHA-256 of the raw timeline JSON
	DurationSecs          int64
	EndedAt               *time.Time
	ParticipantProfileIDs []string
}

// Credential is the stored, signed credential (owner-facing).
type Credential struct {
	ID             string     `json:"id"`
	ProfileID      string     `json:"profileId"`
	SubjectKind    string     `json:"subjectKind"`
	SubjectID      string     `json:"subjectId"`
	ContentVersion string     `json:"contentVersion"`
	Status         string     `json:"status"`
	PublicSlug     string     `json:"publicSlug"`
	VerifyPath     string     `json:"verifyPath"`
	SigningKeyID   string     `json:"signingKeyId"`
	AttestedBy     *string    `json:"attestedBy,omitempty"`
	IssuedAt       time.Time  `json:"issuedAt"`
	RevokedAt      *time.Time `json:"revokedAt,omitempty"`
}

// PublicCredential is the unauthenticated /verify/{slug} payload. It carries the
// self-contained JWS plus the minimal chosen handles needed to say who the
// credential is about. Active signatures verify against the standard JWKS keys;
// retired signatures additionally require a matching server-persisted record.
type PublicCredential struct {
	credentialID    string
	holderProfileID string
	Status          string         `json:"status"`
	SubjectKind     string         `json:"subjectKind"`
	SubjectID       string         `json:"subjectId"`
	ContentVersion  string         `json:"contentVersion"`
	IssuedAt        time.Time      `json:"issuedAt"`
	RevokedAt       *time.Time     `json:"revokedAt,omitempty"`
	SigningKeyID    string         `json:"signingKeyId"`
	EvidenceHashHex string         `json:"evidenceHashHex"`
	JWS             string         `json:"jws"`
	Holder          PublicHolder   `json:"holder"`
	Evidence        map[string]any `json:"evidence"`
	Anchor          *AnchorProof   `json:"anchor,omitempty"`
}

// AnchorProof is a credential tuple's Merkle inclusion proof against a published
// root. Legacy leaves bind only credentialId + evidenceHashHex, not the holder,
// subject, issued time, slug, or full JWS. Even a confirmed legacy proof therefore
// cannot independently establish full credential trust after a signing-key
// compromise; retired credentials require the server-persisted-record path.
type AnchorProof struct {
	Status     string   `json:"status"`
	ChainID    int64    `json:"chainId"`
	MerkleRoot string   `json:"merkleRootHex"`
	TxHash     string   `json:"txHashHex,omitempty"`
	LeafIndex  int      `json:"leafIndex"`
	LeafHex    string   `json:"leafHex"`
	Proof      []string `json:"proofHex"`
}

// PublicHolder exposes only user-chosen display handles, never PII.
type PublicHolder struct {
	DisplayName string `json:"displayName,omitempty"`
	Username    string `json:"username,omitempty"`
}
