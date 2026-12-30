package credential

import (
	"context"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

type Repository struct {
	db         *database.DB
	interviews InterviewEvidencePort
	catalog    CatalogAliasPort
	progress   ProgressEvidencePort
	profiles   ProfilePort
}

func NewRepository(db *database.DB, opts ...RepositoryOption) *Repository {
	r := &Repository{db: db}
	for _, opt := range opts {
		if opt != nil {
			opt(r)
		}
	}
	return r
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
	defer func() { _ = tx.Rollback(ctx) }()

	var evidenceID pgtype.UUID
	const upsertEvidence = `
		insert into learn.credential_evidence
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
	//nolint:gosec // G101: SQL query string, not a credential.
	const selectCredential = `
		select id::text, public_slug, status, attested_by_profile_id, issued_at, revoked_at
		from learn.credentials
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
			update learn.credentials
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
			insert into learn.credentials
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

//nolint:gosec // G101: SQL query string, not a credential.
const credentialColumns = `
		select c.id::text, c.subject_kind, ce.subject_id, ce.content_version, c.status,
		       c.public_slug, c.signing_key_id, c.attested_by_profile_id, c.issued_at, c.revoked_at
		from learn.credentials c
		join learn.credential_evidence ce on ce.id = c.evidence_id`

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
		       ce.evidence, c.profile_id::text,
		       ca.merkle_root, ca.tx_hash, ca.status, ca.chain_id, cal.leaf_index, cal.proof
		from learn.credentials c
		join learn.credential_evidence ce on ce.id = c.evidence_id
		left join learn.credential_anchor_leaves cal
		  on cal.credential_id = c.id and cal.evidence_hash = ce.evidence_hash
		left join learn.credential_anchors ca on ca.id = cal.anchor_id
		where c.public_slug = $1`
	var (
		pc           PublicCredential
		credentialID string
		issuedAt     pgtype.Timestamptz
		revokedAt    pgtype.Timestamptz
		evidenceHash []byte
		evidenceRaw  []byte
		holderID     string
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
		&evidenceRaw, &holderID,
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
	if r.profiles == nil {
		return nil, false, errors.New("credential profile port not configured")
	}
	holder, err := r.profiles.PublicHolderByID(ctx, holderID)
	if err != nil {
		return nil, false, err
	}
	if holder == nil {
		return nil, false, nil
	}
	pc.Holder = PublicHolder{DisplayName: holder.DisplayName, Username: holder.Username}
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
		update learn.credentials c
		set status = 'revoked', revoked_at = now(), revocation_reason = $3
		from learn.credential_evidence ce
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
		update learn.credentials c
		set public_slug = $3
		from learn.credential_evidence ce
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
