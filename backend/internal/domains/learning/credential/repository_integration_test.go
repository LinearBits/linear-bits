package credential

import (
	"bytes"
	"context"
	"encoding/hex"
	"encoding/json"
	"errors"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestIssueReusesPersistedIdentityAfterSlugRotationPostgres(t *testing.T) {
	repository, profileID := credentialIntegrationRepository(t)
	signer := newTestSigner(t)
	ctx := t.Context()

	firstID, err := newUUIDv4()
	if err != nil {
		t.Fatal(err)
	}
	firstSlug, err := database.NewSessionToken()
	if err != nil {
		t.Fatal(err)
	}
	firstIdentity := IssueIdentity{
		CredentialID: firstID,
		PublicSlug:   firstSlug,
		IssuedAt:     time.Date(2026, 8, 24, 12, 0, 0, 0, time.UTC),
	}
	firstBundle := map[string]any{
		"passed": true, "attempts": int64(1),
	}
	firstParams := signedIssueParams(t, signer, profileID, firstIdentity, firstBundle)
	first, err := repository.Issue(ctx, firstParams)
	if err != nil {
		t.Fatal(err)
	}
	firstLeaf := credentialLeaf(first.ID, firstParams.EvidenceHash)
	firstAnchorID, err := repository.SaveAnchor(ctx, firstLeaf, 8453, nil, []anchorLeaf{{
		credentialID: first.ID,
		evidenceHash: firstParams.EvidenceHash,
		index:        0,
		proofHex:     []string{},
	}})
	if err != nil {
		t.Fatal(err)
	}
	anchorIDs := []string{firstAnchorID}
	t.Cleanup(func() {
		cleanupCtx, cleanupCancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cleanupCancel()
		for _, anchorID := range anchorIDs {
			_, _ = repository.db.Pool().Exec(cleanupCtx, `delete from public.credential_anchors where id = $1::uuid`, anchorID)
		}
	})
	anchored, found, err := repository.GetPublic(ctx, firstSlug)
	if err != nil || !found {
		t.Fatalf("get anchored credential found=%t err=%v", found, err)
	}
	assertPublicAnchorVerifies(t, anchored)
	if _, err := repository.Issue(ctx, firstParams); err != nil {
		t.Fatalf("reissue unchanged evidence: %v", err)
	}
	stillAnchored, found, err := repository.GetPublic(ctx, firstSlug)
	if err != nil || !found {
		t.Fatalf("get unchanged reissue found=%t err=%v", found, err)
	}
	assertPublicAnchorVerifies(t, stillAnchored)

	rotatedSlug, err := database.NewSessionToken()
	if err != nil {
		t.Fatal(err)
	}
	rotated, found, err := repository.RotateSlug(ctx, first.ID, profileID, rotatedSlug)
	if err != nil || !found {
		t.Fatalf("rotate slug found=%t err=%v", found, err)
	}
	if rotated.PublicSlug != rotatedSlug {
		t.Fatalf("rotated slug=%q want=%q", rotated.PublicSlug, rotatedSlug)
	}

	secondID, err := newUUIDv4()
	if err != nil {
		t.Fatal(err)
	}
	secondSlug, err := database.NewSessionToken()
	if err != nil {
		t.Fatal(err)
	}
	secondBundle := map[string]any{
		"passed": true, "attempts": int64(2),
	}
	secondParams := signedIssueParams(t, signer, profileID, IssueIdentity{
		CredentialID: secondID,
		PublicSlug:   secondSlug,
		IssuedAt:     firstIdentity.IssuedAt.Add(24 * time.Hour),
	}, secondBundle)
	second, err := repository.Issue(ctx, secondParams)
	if err != nil {
		t.Fatal(err)
	}
	if second.ID != first.ID || second.PublicSlug != rotatedSlug || !second.IssuedAt.Equal(first.IssuedAt) {
		t.Fatalf("reissued identity=%+v first=%+v rotatedSlug=%q", second, first, rotatedSlug)
	}
	if second.ID == secondID || second.PublicSlug == secondSlug {
		t.Fatal("reissue persisted a proposed identity instead of the locked credential identity")
	}

	public, found, err := repository.GetPublic(ctx, rotatedSlug)
	if err != nil || !found {
		t.Fatalf("get reissued credential found=%t err=%v", found, err)
	}
	if err := signer.VerifyPersistedCredential(public); err != nil {
		t.Fatalf("reissued credential does not match persisted record: %v", err)
	}
	if public.Anchor != nil {
		t.Fatal("reissued credential served stale anchor membership")
	}
	var membershipCount int
	if err := repository.db.Pool().QueryRow(ctx, `
		select count(*) from public.credential_anchor_leaves where credential_id = $1::uuid`,
		second.ID,
	).Scan(&membershipCount); err != nil {
		t.Fatal(err)
	}
	if membershipCount != 1 {
		t.Fatalf("historical anchor memberships=%d want=1", membershipCount)
	}
	var historicalEvidenceHash []byte
	if err := repository.db.Pool().QueryRow(ctx, `
		select evidence_hash
		from public.credential_anchor_leaves
		where anchor_id = $1::uuid and credential_id = $2::uuid`,
		firstAnchorID, second.ID,
	).Scan(&historicalEvidenceHash); err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(historicalEvidenceHash, firstParams.EvidenceHash) {
		t.Fatal("reissue did not retain the original evidence revision membership")
	}

	pending, err := repository.PendingForAnchor(ctx, 1000)
	if err != nil {
		t.Fatal(err)
	}
	pendingCurrent := false
	for _, candidate := range pending {
		if candidate.credentialID == second.ID && bytes.Equal(candidate.evidenceHash, secondParams.EvidenceHash) {
			pendingCurrent = true
			break
		}
	}
	if !pendingCurrent {
		t.Fatal("reissued credential with current evidence is not eligible for anchoring")
	}

	// A legacy/pre-fix membership has no evidence revision. Seed a separate old
	// root because the revisioned historical membership above remains immutable.
	var legacyAnchorID string
	if err := repository.db.Pool().QueryRow(ctx, `
		insert into public.credential_anchors (merkle_root, chain_id, status, leaf_count)
		values ($1, 8453, 'pending', 1)
		returning id::text`, firstLeaf,
	).Scan(&legacyAnchorID); err != nil {
		t.Fatal(err)
	}
	anchorIDs = append(anchorIDs, legacyAnchorID)
	if _, err := repository.db.Pool().Exec(ctx, `
		insert into public.credential_anchor_leaves (anchor_id, credential_id, leaf_index, proof)
		values ($1::uuid, $2::uuid, 0, '[]'::jsonb)`, legacyAnchorID, second.ID); err != nil {
		t.Fatal(err)
	}
	stalePublic, found, err := repository.GetPublic(ctx, rotatedSlug)
	if err != nil || !found {
		t.Fatalf("get stale-membership credential found=%t err=%v", found, err)
	}
	if stalePublic.Anchor != nil {
		t.Fatal("public response exposed a proof that does not verify current evidence")
	}
	// Migration 195 leaves pre-fix memberships explicitly unproven (NULL revision)
	// while retaining their historical roots. Such rows must not block anchoring
	// the current revision, including during a rolling deploy where an old worker
	// can still insert a legacy-shaped row.
	const repairMigration = "004_learning_and_content"
	var migrationApplied, revisionColumnExists, originalRootRetained, legacyUnproven bool
	if err := repository.db.Pool().QueryRow(ctx, `
		select exists (select 1 from public.schema_migrations where version = $1),
		       exists (
		         select 1 from information_schema.columns
		         where table_schema = 'public'
		           and table_name = 'credential_anchor_leaves'
		           and column_name = 'evidence_hash'
		       ),
		       exists (select 1 from public.credential_anchors where id = $2::uuid),
		       exists (
		         select 1 from public.credential_anchor_leaves
		         where anchor_id = $2::uuid and credential_id = $3::uuid and evidence_hash is null
		       )`,
		repairMigration, legacyAnchorID, second.ID,
	).Scan(&migrationApplied, &revisionColumnExists, &originalRootRetained, &legacyUnproven); err != nil {
		t.Fatal(err)
	}
	if !migrationApplied || !revisionColumnExists || !originalRootRetained || !legacyUnproven {
		t.Fatalf(
			"repair applied=%t column=%t rootRetained=%t legacyUnproven=%t",
			migrationApplied, revisionColumnExists, originalRootRetained, legacyUnproven,
		)
	}
	pending, err = repository.PendingForAnchor(ctx, 1000)
	if err != nil {
		t.Fatal(err)
	}
	pendingCurrent = false
	for _, candidate := range pending {
		if candidate.credentialID == second.ID && bytes.Equal(candidate.evidenceHash, secondParams.EvidenceHash) {
			pendingCurrent = true
			break
		}
	}
	if !pendingCurrent {
		t.Fatal("legacy unproven membership blocked current evidence anchoring eligibility")
	}
	// Even a row falsely labelled as the current revision is not surfaced unless
	// its proof actually folds the current leaf to the stored root.
	if _, err := repository.db.Pool().Exec(ctx, `
		update public.credential_anchor_leaves
		set evidence_hash = $3
		where anchor_id = $1::uuid and credential_id = $2::uuid`,
		legacyAnchorID, second.ID, secondParams.EvidenceHash,
	); err != nil {
		t.Fatal(err)
	}
	mismatchedProof, found, err := repository.GetPublic(ctx, rotatedSlug)
	if err != nil || !found {
		t.Fatalf("get mismatched-proof credential found=%t err=%v", found, err)
	}
	if mismatchedProof.Anchor != nil {
		t.Fatal("public response exposed revision-labelled membership with a mismatched proof")
	}
	if _, err := repository.db.Pool().Exec(ctx, `
		update public.credential_anchor_leaves
		set evidence_hash = null
		where anchor_id = $1::uuid and credential_id = $2::uuid`,
		legacyAnchorID, second.ID,
	); err != nil {
		t.Fatal(err)
	}

	// Simulate a worker that selected the old hash before reissue and only now
	// attempts to persist its batch. Transactional revalidation must reject it.
	if _, err := repository.SaveAnchor(ctx, firstLeaf, 8453, nil, []anchorLeaf{{
		credentialID: second.ID,
		evidenceHash: firstParams.EvidenceHash,
		index:        0,
		proofHex:     []string{},
	}}); err == nil {
		t.Fatal("stale pre-reissue anchor candidate was persisted")
	}

	// Regression: a stale candidate must abort BEFORE the root ever reaches
	// chain.Submit. Publishing first and validating after would waste an
	// already-submitted root and the batch's other candidates on every reissue
	// race, since a Merkle root cannot un-commit a leaf after the fact.
	staleChain := &fakeChainAnchorer{tx: []byte("should never be used")}
	if _, err := repository.SaveAnchor(ctx, firstLeaf, 8453, staleChain, []anchorLeaf{{
		credentialID: second.ID,
		evidenceHash: firstParams.EvidenceHash,
		index:        0,
		proofHex:     []string{},
	}}); err == nil {
		t.Fatal("stale pre-reissue anchor candidate was persisted")
	}
	if staleChain.submitted != nil {
		t.Fatal("chain.Submit was called for a batch that failed revalidation")
	}

	secondLeaf := credentialLeaf(second.ID, secondParams.EvidenceHash)
	secondAnchorID, err := repository.SaveAnchor(ctx, secondLeaf, 8453, nil, []anchorLeaf{{
		credentialID: second.ID,
		evidenceHash: secondParams.EvidenceHash,
		index:        0,
		proofHex:     []string{},
	}})
	if err != nil {
		t.Fatalf("re-anchor current evidence: %v", err)
	}
	anchorIDs = append(anchorIDs, secondAnchorID)
	reanchored, found, err := repository.GetPublic(ctx, rotatedSlug)
	if err != nil || !found {
		t.Fatalf("get re-anchored credential found=%t err=%v", found, err)
	}
	assertPublicAnchorVerifies(t, reanchored)
	if reanchored.Anchor.LeafHex != hex.EncodeToString(secondLeaf) {
		t.Fatalf("re-anchored leaf=%s want=%s", reanchored.Anchor.LeafHex, hex.EncodeToString(secondLeaf))
	}
	var legacyCount, historicalCount, currentCount int
	if err := repository.db.Pool().QueryRow(ctx, `
		select count(*) filter (where evidence_hash is null),
		       count(*) filter (where evidence_hash = $2),
		       count(*) filter (where evidence_hash = $3)
		from public.credential_anchor_leaves
		where credential_id = $1::uuid`,
		second.ID, firstParams.EvidenceHash, secondParams.EvidenceHash,
	).Scan(&legacyCount, &historicalCount, &currentCount); err != nil {
		t.Fatal(err)
	}
	if legacyCount != 1 || historicalCount != 1 || currentCount != 1 {
		t.Fatalf(
			"coexisting memberships legacy=%d historical=%d current=%d",
			legacyCount, historicalCount, currentCount,
		)
	}
	payload, _, err := signer.VerifyCompactJWS(public.JWS)
	if err != nil {
		t.Fatal(err)
	}
	var claims struct {
		CredentialID string `json:"credentialId"`
		PublicSlug   string `json:"publicSlug"`
		IssuedAt     string `json:"issuedAt"`
	}
	if err := json.Unmarshal(payload, &claims); err != nil {
		t.Fatal(err)
	}
	if claims.CredentialID != second.ID || claims.PublicSlug != second.PublicSlug || claims.IssuedAt != isoSeconds(&second.IssuedAt) {
		t.Fatalf("signed identity=%+v persisted=%+v", claims, second)
	}
	if _, found, err := repository.GetPublic(ctx, firstSlug); err != nil || found {
		t.Fatalf("original slug still resolves found=%t err=%v", found, err)
	}
}

func assertPublicAnchorVerifies(t *testing.T, public *PublicCredential) {
	t.Helper()
	if public == nil || public.Anchor == nil {
		t.Fatal("public credential has no anchor proof")
	}
	root, err := hex.DecodeString(public.Anchor.MerkleRoot)
	if err != nil {
		t.Fatal(err)
	}
	proof := make([][]byte, len(public.Anchor.Proof))
	for i, siblingHex := range public.Anchor.Proof {
		proof[i], err = hex.DecodeString(siblingHex)
		if err != nil {
			t.Fatal(err)
		}
	}
	leaf := credentialLeaf(public.credentialID, mustDecodeHex(t, public.EvidenceHashHex))
	if !verifyMerkleProof(leaf, proof, root) {
		t.Fatal("public anchor does not prove the current persisted evidence hash")
	}
}

func mustDecodeHex(t *testing.T, value string) []byte {
	t.Helper()
	decoded, err := hex.DecodeString(value)
	if err != nil {
		t.Fatal(err)
	}
	return decoded
}

func TestFindHeldMatchesOneSubjectAtOneVersionPostgres(t *testing.T) {
	repository, profileID := credentialIntegrationRepository(t)
	signer := newTestSigner(t)
	ctx := t.Context()
	id, err := newUUIDv4()
	if err != nil {
		t.Fatal(err)
	}
	slug, err := database.NewSessionToken()
	if err != nil {
		t.Fatal(err)
	}
	issued, err := repository.Issue(ctx, signedIssueParams(t, signer, profileID, IssueIdentity{
		CredentialID: id, PublicSlug: slug, IssuedAt: time.Date(2026, 9, 1, 8, 0, 0, 0, time.UTC),
	}, map[string]any{"passed": true}))
	if err != nil {
		t.Fatal(err)
	}
	held, found, err := repository.FindHeld(ctx, profileID, SubjectProblem, "credential-reissue-integration", "v1")
	if err != nil || !found {
		t.Fatalf("FindHeld found=%t err=%v", found, err)
	}
	if held.ID != issued.ID || held.PublicSlug != issued.PublicSlug || !held.IssuedAt.Equal(issued.IssuedAt) || held.ProfileID != profileID {
		t.Fatalf("held=%+v issued=%+v", held, issued)
	}
	for _, miss := range [][3]string{
		{SubjectProblem, "credential-reissue-integration", "v2"},
		{SubjectProblem, "another-problem", "v1"},
		{SubjectCertification, "credential-reissue-integration", "v1"},
	} {
		if _, found, err := repository.FindHeld(ctx, profileID, miss[0], miss[1], miss[2]); err != nil || found {
			t.Fatalf("FindHeld(%v) found=%t err=%v", miss, found, err)
		}
	}
}

func credentialIntegrationRepository(t *testing.T) (*Repository, string) {
	t.Helper()
	databaseURL := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if databaseURL == "" {
		t.Skip("TEST_DATABASE_URL is not configured")
	}
	ctx, cancel := context.WithTimeout(t.Context(), 45*time.Second)
	t.Cleanup(cancel)
	pool, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	var profileID string
	if err := pool.QueryRow(ctx, `
		insert into public.profiles (display_name, is_anonymous)
		values ('Credential reissue integration test', false)
		returning id::text`).Scan(&profileID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		cleanupCtx, cleanupCancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cleanupCancel()
		_, _ = pool.Exec(cleanupCtx, `delete from public.profiles where id = $1::uuid`, profileID)
	})
	return TestRepository(database.NewDB(pool)), profileID
}

func signedIssueParams(
	t *testing.T,
	signer *Signer,
	profileID string,
	identity IssueIdentity,
	bundle map[string]any,
) IssueParams {
	t.Helper()
	hash, err := evidenceHash(bundle)
	if err != nil {
		t.Fatal(err)
	}
	return IssueParams{
		HolderProfileID:  profileID,
		SubjectKind:      SubjectProblem,
		SubjectID:        "credential-reissue-integration",
		ContentVersion:   "v1",
		Bundle:           bundle,
		EvidenceHash:     hash,
		ProposedIdentity: identity,
		Sign: func(actual IssueIdentity) (IssueSignature, error) {
			claims := signedClaims(
				actual.CredentialID, actual.PublicSlug, profileID, SubjectProblem,
				"credential-reissue-integration", "v1", actual.IssuedAt,
				hex.EncodeToString(hash), bundle,
			)
			payload, err := canonicalJSON(claims)
			if err != nil {
				return IssueSignature{}, err
			}
			jws, err := signer.SignCompactJWS(payload)
			if err != nil {
				return IssueSignature{}, err
			}
			return IssueSignature{JWS: jws, SigningKeyID: signer.KID()}, nil
		},
	}
}

// A revoked credential used to be re-signed in place and handed back still
// revoked; Issue now refuses it before signing.
func TestIssueRefusesARevokedCredentialPostgres(t *testing.T) {
	repository, profileID := credentialIntegrationRepository(t)
	signer := newTestSigner(t)
	ctx := t.Context()
	id, err := newUUIDv4()
	if err != nil {
		t.Fatal(err)
	}
	slug, err := database.NewSessionToken()
	if err != nil {
		t.Fatal(err)
	}
	params := signedIssueParams(t, signer, profileID, IssueIdentity{
		CredentialID: id, PublicSlug: slug, IssuedAt: time.Date(2026, 9, 1, 8, 0, 0, 0, time.UTC),
	}, map[string]any{"passed": true})
	issued, err := repository.Issue(ctx, params)
	if err != nil {
		t.Fatal(err)
	}
	if revoked, ok, err := repository.Revoke(ctx, issued.ID, profileID, "withdrawn"); err != nil || !ok || revoked.HolderProfileID != profileID {
		t.Fatalf("revoke = %+v ok=%t err=%v, want the holder %s", revoked, ok, err, profileID)
	}
	signed := false
	sign := params.Sign
	params.Sign = func(identity IssueIdentity) (IssueSignature, error) {
		signed = true
		return sign(identity)
	}
	if _, err := repository.Issue(ctx, params); !errors.Is(err, ErrCredentialRevoked) || signed {
		t.Fatalf("re-issue of revoked credential err=%v signed=%t, want ErrCredentialRevoked before signing", err, signed)
	}
}
