package credential

import (
	"context"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgtype"
)

type Repository struct{ db *database.DB }

func NewRepository(db *database.DB) *Repository { return &Repository{db: db} }

// problemEvidenceQuery reads the learner's progress row for a problem under
// either of its ids. A verified run latches under the catalog item id the runner
// challenged, while client-pushed rows use the canonical problem id, and ~21
// catalog items carry a problem_id distinct from their own id. The row holding
// an unassisted verified run wins, then any verified run; the requested id
// breaks ties.
const problemEvidenceQuery = `
		with ids as (
		  select $2::text as id
		  union select i.id from public.items i where nullif(i.problem_id, '') = $2
		  union select nullif(i.problem_id, '') from public.items i where i.id = $2
		)
		select pp.run_passed, pp.run_passed_assisted, coalesce(pp.run_passed_version, ''),
		       pp.run_passed_at, pp.run_passed_source_sha256, pp.run_passed_judge_bundle_sha256
		from public.problem_progress pp
		where pp.profile_id = $1 and pp.problem_id in (select id from ids where id is not null)
		order by pp.run_passed desc, pp.run_passed_assisted asc,
		         pp.run_passed_at desc nulls last, (pp.problem_id = $2) desc
		limit 1`

// GetProblemEvidence reads the strict issuance-gate subset from problem_progress.
// Returns (nil, false, nil) when the learner has no progress row for the problem.
func (r *Repository) GetProblemEvidence(ctx context.Context, profileID, problemID string) (*ProblemEvidenceInput, bool, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, false, err
	}
	var (
		runPassed, assisted bool
		runPassedVer        string
		runPassedAt         pgtype.Timestamptz
		source, bundle      []byte
	)
	err = r.db.Pool().QueryRow(ctx, problemEvidenceQuery, uid, problemID).Scan(
		&runPassed, &assisted, &runPassedVer, &runPassedAt, &source, &bundle,
	)
	if database.IsNoRows(err) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	in := &ProblemEvidenceInput{
		ProblemID:         problemID,
		RunPassed:         runPassed,
		RunPassedAssisted: runPassed && assisted,
		RunPassedVersion:  runPassedVer,
	}
	if len(source) > 0 {
		in.SourceSHA256 = hex.EncodeToString(source)
	}
	if len(bundle) > 0 {
		in.JudgeBundleSHA256 = hex.EncodeToString(bundle)
	}
	if runPassedAt.Valid {
		t := runPassedAt.Time
		in.RunPassedAt = &t
	}
	return in, true, nil
}

// GetInterviewForAttest loads an ended interview session owned by the attesting
// host, returning the timeline bytes so the caller can digest them. An id that is
// not a UUID is a session that is not theirs: it comes from the URL.
func (r *Repository) GetInterviewForAttest(ctx context.Context, interviewID, hostProfileID string) (*InterviewEvidenceInput, []byte, bool, error) {
	iid, ok := database.ResourceUUID(interviewID)
	if !ok {
		return nil, nil, false, nil
	}
	hid, err := database.ParseUUID(hostProfileID)
	if err != nil {
		return nil, nil, false, err
	}
	const q = `
		select title, status, canvas_locked, recommendation, rubric, timeline,
		       created_at, ended_at, owner_profile_id
		from public.interview_sessions
		where id = $1 and owner_profile_id = $2`
	var (
		title, status, recommendation string
		canvasLocked                  bool
		rubric, timeline              []byte
		createdAt, endedAt            pgtype.Timestamptz
		ownerID                       pgtype.UUID
	)
	err = r.db.Pool().QueryRow(ctx, q, iid, hid).Scan(
		&title, &status, &canvasLocked, &recommendation, &rubric, &timeline,
		&createdAt, &endedAt, &ownerID,
	)
	if database.IsNoRows(err) {
		return nil, nil, false, nil
	}
	if err != nil {
		return nil, nil, false, err
	}
	if status != "ended" || !endedAt.Valid {
		// Attestations are only meaningful for a concluded session.
		return nil, nil, false, nil
	}
	participants, err := r.interviewParticipants(ctx, iid, ownerID)
	if err != nil {
		return nil, nil, false, err
	}
	in := &InterviewEvidenceInput{
		InterviewID:           interviewID,
		Title:                 title,
		CanvasLocked:          canvasLocked,
		Recommendation:        recommendation,
		RubricScores:          rubricScores(rubric),
		ParticipantProfileIDs: participants,
	}
	end := endedAt.Time
	in.EndedAt = &end
	if createdAt.Valid {
		in.DurationSecs = int64(end.Sub(createdAt.Time).Seconds())
		if in.DurationSecs < 0 {
			in.DurationSecs = 0
		}
	}
	return in, timeline, true, nil
}

// interviewParticipants returns the profile UUIDs evidenced as having joined the
// session: the owner plus everyone recorded by the collab authorizer. The brief
// is deliberately not consulted — it is host-authored JSON, so a host could
// PATCH any candidateProfileId onto it and mint a credential for that stranger.
func (r *Repository) interviewParticipants(ctx context.Context, sessionID, owner pgtype.UUID) ([]string, error) {
	seen := map[string]struct{}{}
	var out []string
	add := func(id string) {
		id = strings.TrimSpace(id)
		if id == "" {
			return
		}
		if _, ok := seen[id]; ok {
			return
		}
		seen[id] = struct{}{}
		out = append(out, id)
	}
	if owner.Valid {
		add(owner.String())
	}
	rows, err := r.db.Pool().Query(ctx,
		`select profile_id::text from public.interview_participants where session_id = $1 and admission_status = 'approved'`,
		sessionID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		add(id)
	}
	return out, rows.Err()
}

// IssueIdentity contains the exact database row identity covered by a credential
// signature. On re-issue the repository supplies the persisted ID, current slug,
// and original issuance time; RotateSlug may change the locator afterward.
type IssueIdentity struct {
	CredentialID string
	PublicSlug   string
	IssuedAt     time.Time
}

type IssueSignature struct {
	JWS          string
	SigningKeyID string
}

// IssueParams carries evidence plus a signer callback. The repository invokes
// Sign inside the transaction only after it has locked and resolved the exact
// identity that will be persisted.
type IssueParams struct {
	HolderProfileID   string
	AttesterProfileID *string
	SubjectKind       string
	SubjectID         string
	ContentVersion    string
	Bundle            map[string]any
	EvidenceHash      []byte
	ProposedIdentity  IssueIdentity
	Sign              func(IssueIdentity) (IssueSignature, error)
}

// ErrCredentialRevoked refuses to re-sign a revoked credential: a revocation
// (by the holder or an operator) is final, and a re-issue left the row
// revoked anyway.
var ErrCredentialRevoked = errors.New("credential revoked")

// Issue upserts the frozen evidence row and inserts the signed credential in one
// transaction. Re-issuing for the same (holder, subject, version) refreshes the
// evidence to current state.
func (r *Repository) Issue(ctx context.Context, p IssueParams) (*Credential, error) {
	if p.Sign == nil {
		return nil, fmt.Errorf("credential signer is required")
	}
	bundleJSON, err := json.Marshal(p.Bundle)
	if err != nil {
		return nil, err
	}
	holderUID, err := database.ParseUUID(p.HolderProfileID)
	if err != nil {
		return nil, err
	}
	credUID, err := database.ParseUUID(p.ProposedIdentity.CredentialID)
	if err != nil {
		return nil, err
	}
	var attester pgtype.UUID
	if p.AttesterProfileID != nil {
		attester, err = database.ParseUUID(*p.AttesterProfileID)
		if err != nil {
			return nil, err
		}
	}

	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var evidenceID pgtype.UUID
	const upsertEvidence = `
		insert into public.credential_evidence
			(profile_id, subject_kind, subject_id, content_version, evidence, evidence_hash)
		values ($1, $2, $3, $4, $5::jsonb, $6)
		on conflict (profile_id, subject_kind, subject_id, content_version)
		do update set evidence = excluded.evidence, evidence_hash = excluded.evidence_hash
		returning id`
	if err = tx.QueryRow(ctx, upsertEvidence,
		holderUID, p.SubjectKind, p.SubjectID, p.ContentVersion, string(bundleJSON), p.EvidenceHash,
	).Scan(&evidenceID); err != nil {
		return nil, err
	}

	// The evidence upsert serializes issuers for this holder/subject/version. Lock
	// an existing credential before signing so a re-issue covers its persisted ID,
	// current slug (including RotateSlug), and original issued_at exactly.
	identity := p.ProposedIdentity
	identity.IssuedAt = identity.IssuedAt.UTC().Truncate(time.Second)
	var (
		storedStatus   string
		storedAttester pgtype.UUID
		issuedAt       pgtype.Timestamptz
		revokedAt      pgtype.Timestamptz
	)
	const selectCredential = `
		select id::text, public_slug, status, attested_by_profile_id, issued_at, revoked_at
		from public.credentials
		where profile_id = $1 and evidence_id = $2
		for update`
	existing := true
	err = tx.QueryRow(ctx, selectCredential, holderUID, evidenceID).Scan(
		&identity.CredentialID, &identity.PublicSlug, &storedStatus, &storedAttester, &issuedAt, &revokedAt,
	)
	if database.IsNoRows(err) {
		existing = false
	} else if err != nil {
		return nil, err
	}
	if existing {
		if storedStatus == StatusRevoked {
			return nil, ErrCredentialRevoked
		}
		identity.IssuedAt = database.PgTimestamptzTime(issuedAt)
	}
	signature, err := p.Sign(identity)
	if err != nil {
		return nil, fmt.Errorf("sign credential: %w", err)
	}
	if strings.TrimSpace(signature.JWS) == "" || strings.TrimSpace(signature.SigningKeyID) == "" {
		return nil, fmt.Errorf("credential signature is incomplete")
	}

	if existing {
		const updateCredential = `
			update public.credentials
			set jws = $2,
			    signing_key_id = $3,
			    attested_by_profile_id = coalesce($4, attested_by_profile_id)
			where id = $1
			returning attested_by_profile_id`
		if err = tx.QueryRow(ctx, updateCredential, identity.CredentialID, signature.JWS, signature.SigningKeyID, attester).Scan(&storedAttester); err != nil {
			return nil, err
		}
	} else {
		const insertCredential = `
			insert into public.credentials
				(id, profile_id, evidence_id, subject_kind, public_slug, jws, signing_key_id,
				 attested_by_profile_id, issued_at)
			values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
			returning status, attested_by_profile_id, issued_at, revoked_at`
		if err = tx.QueryRow(ctx, insertCredential,
			credUID, holderUID, evidenceID, p.SubjectKind, identity.PublicSlug, signature.JWS,
			signature.SigningKeyID, attester, pgtype.Timestamptz{Time: identity.IssuedAt, Valid: true},
		).Scan(&storedStatus, &storedAttester, &issuedAt, &revokedAt); err != nil {
			return nil, err
		}
		identity.IssuedAt = database.PgTimestamptzTime(issuedAt)
	}
	if err = tx.Commit(ctx); err != nil {
		return nil, err
	}

	out := &Credential{
		ID:             identity.CredentialID,
		ProfileID:      p.HolderProfileID,
		SubjectKind:    p.SubjectKind,
		SubjectID:      p.SubjectID,
		ContentVersion: p.ContentVersion,
		Status:         storedStatus,
		PublicSlug:     identity.PublicSlug,
		VerifyPath:     "/verify/" + identity.PublicSlug,
		SigningKeyID:   signature.SigningKeyID,
		IssuedAt:       identity.IssuedAt,
	}
	if storedAttester.Valid {
		value := storedAttester.String()
		out.AttestedBy = &value
	}
	if revokedAt.Valid {
		t := revokedAt.Time
		out.RevokedAt = &t
	}
	return out, nil
}

const credentialColumns = `
		select c.id::text, c.subject_kind, ce.subject_id, ce.content_version, c.status,
		       c.public_slug, c.signing_key_id, c.attested_by_profile_id, c.issued_at, c.revoked_at
		from public.credentials c
		join public.credential_evidence ce on ce.id = c.evidence_id`

func scanCredential(row interface{ Scan(...any) error }, profileID string) (Credential, error) {
	var (
		c         Credential
		attester  pgtype.UUID
		issuedAt  pgtype.Timestamptz
		revokedAt pgtype.Timestamptz
	)
	if err := row.Scan(
		&c.ID, &c.SubjectKind, &c.SubjectID, &c.ContentVersion, &c.Status,
		&c.PublicSlug, &c.SigningKeyID, &attester, &issuedAt, &revokedAt,
	); err != nil {
		return Credential{}, err
	}
	c.ProfileID = profileID
	c.VerifyPath = "/verify/" + c.PublicSlug
	c.IssuedAt = database.PgTimestamptzTime(issuedAt)
	if attester.Valid {
		s := attester.String()
		c.AttestedBy = &s
	}
	if revokedAt.Valid {
		t := revokedAt.Time
		c.RevokedAt = &t
	}
	return c, nil
}

// List returns a holder's credentials, newest first.
func (r *Repository) List(ctx context.Context, profileID string) ([]Credential, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	rows, err := r.db.Pool().Query(ctx, credentialColumns+`
		where c.profile_id = $1
		order by c.issued_at desc
		limit 500`, uid)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Credential{}
	for rows.Next() {
		c, err := scanCredential(rows, profileID)
		if err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

// FindHeld returns the holder's credential for one subject at one content
// version: the row Issue would re-sign rather than mint.
func (r *Repository) FindHeld(ctx context.Context, profileID, subjectKind, subjectID, contentVersion string) (*Credential, bool, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, false, err
	}
	c, err := scanCredential(r.db.Pool().QueryRow(ctx, credentialColumns+`
		where ce.profile_id = $1 and ce.subject_kind = $2 and ce.subject_id = $3 and ce.content_version = $4
		  and c.profile_id = $1
		limit 1`, uid, subjectKind, subjectID, contentVersion), profileID)
	if database.IsNoRows(err) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	return &c, true, nil
}

// GetPublic loads the unauthenticated verification view by slug.
func (r *Repository) GetPublic(ctx context.Context, slug string) (*PublicCredential, bool, error) {
	const q = `
		select c.id::text, c.status, c.subject_kind, ce.subject_id, ce.content_version, c.issued_at,
		       c.revoked_at, c.signing_key_id, ce.evidence_hash, c.jws,
		       ce.evidence, p.id::text, p.display_name, p.username,
		       ca.merkle_root, ca.tx_hash, ca.status, ca.chain_id, cal.leaf_index, cal.proof
		from public.credentials c
		join public.credential_evidence ce on ce.id = c.evidence_id
		join public.profiles p on p.id = c.profile_id
		left join public.credential_anchor_leaves cal
		  on cal.credential_id = c.id and cal.evidence_hash = ce.evidence_hash
		left join public.credential_anchors ca on ca.id = cal.anchor_id
		where c.public_slug = $1`
	var (
		pc           PublicCredential
		credentialID string
		issuedAt     pgtype.Timestamptz
		revokedAt    pgtype.Timestamptz
		evidenceHash []byte
		evidenceRaw  []byte
		holderID     string
		displayName  string
		username     pgtype.Text
		merkleRoot   []byte
		txHash       []byte
		anchorStatus pgtype.Text
		chainID      pgtype.Int8
		leafIndex    pgtype.Int4
		proofRaw     []byte
	)
	err := r.db.Pool().QueryRow(ctx, q, slug).Scan(
		&credentialID, &pc.Status, &pc.SubjectKind, &pc.SubjectID, &pc.ContentVersion, &issuedAt,
		&revokedAt, &pc.SigningKeyID, &evidenceHash, &pc.JWS,
		&evidenceRaw, &holderID, &displayName, &username,
		&merkleRoot, &txHash, &anchorStatus, &chainID, &leafIndex, &proofRaw,
	)
	if database.IsNoRows(err) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	pc.EvidenceHashHex = hex.EncodeToString(evidenceHash)
	pc.credentialID = credentialID
	pc.holderProfileID = holderID
	pc.IssuedAt = database.PgTimestamptzTime(issuedAt)
	if revokedAt.Valid {
		t := revokedAt.Time
		pc.RevokedAt = &t
	}
	if len(evidenceRaw) > 0 {
		pc.Evidence, err = decodeCredentialEvidence(evidenceRaw)
		if err != nil {
			return nil, false, fmt.Errorf("decode persisted credential evidence: %w", err)
		}
	}
	pc.Holder = PublicHolder{DisplayName: displayName}
	if username.Valid {
		pc.Holder.Username = username.String
	}
	if len(merkleRoot) == 32 && anchorStatus.Valid {
		proofHex := []string{}
		proof := [][]byte{}
		validProof := len(proofRaw) == 0 || json.Unmarshal(proofRaw, &proofHex) == nil
		for _, siblingHex := range proofHex {
			sibling, decodeErr := hex.DecodeString(siblingHex)
			if decodeErr != nil || len(sibling) != 32 {
				validProof = false
				break
			}
			proof = append(proof, sibling)
		}
		leaf := credentialLeaf(credentialID, evidenceHash)
		// Defense in depth for records created before transactional invalidation was
		// introduced: never return membership that does not prove the current hash.
		if validProof && verifyMerkleProof(leaf, proof, merkleRoot) {
			anchor := &AnchorProof{
				Status:     anchorStatus.String,
				ChainID:    chainID.Int64,
				MerkleRoot: hex.EncodeToString(merkleRoot),
				LeafIndex:  int(leafIndex.Int32),
				LeafHex:    hex.EncodeToString(leaf),
				Proof:      proofHex,
			}
			if len(txHash) == 32 {
				anchor.TxHash = hex.EncodeToString(txHash)
			}
			pc.Anchor = anchor
		}
	}
	return &pc, true, nil
}

// Revoke marks a credential revoked. Either the holder or the attesting host may
// revoke; only 'issued' credentials transition. It returns the revoked
// credential's holder and subject, since the actor may be the attester. Returns
// false when no such credential is visible to the actor, which includes an id
// that is not a UUID: it comes from the URL, so it is client input rather than
// a server fault.
func (r *Repository) Revoke(ctx context.Context, id, actorProfileID, reason string) (*RevokedCredential, bool, error) {
	cid, ok := database.ResourceUUID(id)
	if !ok {
		return nil, false, nil
	}
	aid, err := database.ParseUUID(actorProfileID)
	if err != nil {
		return nil, false, err
	}
	var reasonArg pgtype.Text
	if reason != "" {
		reasonArg = pgtype.Text{String: reason, Valid: true}
	}
	const q = `
		update public.credentials c
		set status = 'revoked', revoked_at = now(), revocation_reason = $3
		from public.credential_evidence ce
		where c.id = $1 and ce.id = c.evidence_id
		  and c.status = 'issued'
		  and (c.profile_id = $2 or c.attested_by_profile_id = $2)
		returning c.id::text, c.profile_id::text, c.subject_kind, ce.subject_id, c.public_slug`
	var rc RevokedCredential
	err = r.db.Pool().QueryRow(ctx, q, cid, aid, reasonArg).Scan(
		&rc.ID, &rc.HolderProfileID, &rc.SubjectKind, &rc.SubjectID, &rc.PublicSlug)
	if database.IsNoRows(err) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	return &rc, true, nil
}

// RotateSlug issues a fresh public slug (holder only), invalidating shared links.
// An id that is not a UUID is a credential that does not exist, as in Revoke.
func (r *Repository) RotateSlug(ctx context.Context, id, holderProfileID, newSlug string) (*Credential, bool, error) {
	cid, ok := database.ResourceUUID(id)
	if !ok {
		return nil, false, nil
	}
	hid, err := database.ParseUUID(holderProfileID)
	if err != nil {
		return nil, false, err
	}
	const q = `
		update public.credentials c
		set public_slug = $3
		from public.credential_evidence ce
		where c.id = $1 and c.profile_id = $2 and ce.id = c.evidence_id
		returning c.id::text, c.subject_kind, ce.subject_id, ce.content_version, c.status,
		          c.public_slug, c.signing_key_id, c.attested_by_profile_id, c.issued_at, c.revoked_at`
	var (
		c         Credential
		attester  pgtype.UUID
		issuedAt  pgtype.Timestamptz
		revokedAt pgtype.Timestamptz
	)
	err = r.db.Pool().QueryRow(ctx, q, cid, hid, newSlug).Scan(
		&c.ID, &c.SubjectKind, &c.SubjectID, &c.ContentVersion, &c.Status,
		&c.PublicSlug, &c.SigningKeyID, &attester, &issuedAt, &revokedAt,
	)
	if database.IsNoRows(err) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	c.ProfileID = holderProfileID
	c.VerifyPath = "/verify/" + c.PublicSlug
	c.IssuedAt = database.PgTimestamptzTime(issuedAt)
	if attester.Valid {
		s := attester.String()
		c.AttestedBy = &s
	}
	if revokedAt.Valid {
		t := revokedAt.Time
		c.RevokedAt = &t
	}
	return &c, true, nil
}
