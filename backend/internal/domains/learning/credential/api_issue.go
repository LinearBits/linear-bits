package credential

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

func (h *Handler) handleAttestInterview(w http.ResponseWriter, r *http.Request) {
	// This is an interview write registered on a foreign handler, so the
	// interview package's route table cannot see it. Attesting MINTS a durable,
	// signed, publicly verifiable credential — strictly more consequential than
	// PATCH /api/interviews/{id}, which internal/interview already closes — so
	// it is neither a read nor a drain step and dies with the product.
	// internal/credential/release_flags_test.go pins that decision over every
	// route Register mounts.
	if !h.requireInterviewEnabled(w, r) {
		return
	}
	host, ok := h.signedIn(w, r)
	if !ok {
		return
	}
	if code, message := h.issuanceAvailable(); code != 0 {
		httputil.WriteErr(w, code, message)
		return
	}
	interviewID := strings.TrimSpace(r.PathValue("id"))
	// The id is the credential's subject key, and the UUID parser accepts
	// other spellings (uppercase, other separators) of one session: keyed raw,
	// each spelling minted a separate credential for the same interview.
	if iid, ok := database.ResourceUUID(interviewID); ok {
		interviewID = database.PgUUIDString(iid)
	}
	var body struct {
		HolderProfileID string `json:"holderProfileId"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxRequestBodyBytes)).Decode(&body); err != nil && !errors.Is(err, io.EOF) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	holderID := strings.TrimSpace(body.HolderProfileID)
	if holderID == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "holderProfileId required")
		return
	}
	holderUID, err := database.ParseUUID(holderID)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid holderProfileId")
		return
	}
	// Participant ids are stored canonical (lowercase); compare and issue on
	// the same form.
	holderID = database.PgUUIDString(holderUID)
	// The host is always an evidenced participant of their own session, so the
	// participant check below cannot catch a host naming themselves. The public
	// credential does not show who attested, so a self-attestation would read as
	// an independent interviewer's rubric scores.
	if strings.EqualFold(holderID, strings.TrimSpace(host.ID)) {
		httputil.WriteErr(w, http.StatusConflict, "an interviewer cannot attest their own interview")
		return
	}
	// Server-chosen: a client contentVersion made every new value a separate
	// credential, so one interview could mint any number of them.
	const version = "interview"

	in, timeline, found, err := h.repo.GetInterviewForAttest(r.Context(), interviewID, host.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if !found {
		// Host must own an ended session; ambiguous to avoid leaking existence.
		httputil.WriteErr(w, http.StatusConflict, "no ended interview session to attest")
		return
	}
	if !holderIsInterviewParticipant(holderID, in.ParticipantProfileIDs) {
		// Fail closed: no (or insufficient) participant evidence, or holder
		// is not among evidenced participants — never mint for arbitrary UUIDs.
		httputil.WriteErr(w, http.StatusConflict, "holder was not a participant of this interview")
		return
	}
	in.ContentVersion = version
	in.TimelineDigest = sha256Hex(timeline)

	attester := host.ID
	cred, code, msg := h.issue(r.Context(), issueRequest{
		holderProfileID:   holderID,
		attesterProfileID: &attester,
		subjectKind:       SubjectInterview,
		subjectID:         interviewID,
		contentVersion:    version,
		bundle:            interviewBundle(*in),
	})
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	// The public page names the candidate and shows the host's rubric scores,
	// so its locator goes only to the candidate: they find it in their own
	// GET /api/credentials and decide whether to share it.
	hostView := *cred
	hostView.PublicSlug = ""
	hostView.VerifyPath = ""
	httputil.WriteJSON(w, http.StatusOK, hostView)
}

// holderIsInterviewParticipant is true only when holderID appears in evidenced
// participant ids. An empty evidence set rejects (fail closed).
func holderIsInterviewParticipant(holderID string, participants []string) bool {
	if holderID == "" || len(participants) == 0 {
		return false
	}
	for _, id := range participants {
		if id == holderID {
			return true
		}
	}
	return false
}

type issueRequest struct {
	holderProfileID   string
	attesterProfileID *string
	subjectKind       string
	subjectID         string
	contentVersion    string
	bundle            map[string]any
}

// issue hashes a built evidence bundle and asks the repository to resolve and
// lock the persisted identity before invoking the signer. Returns an (http code,
// message) pair; code is 0 on success.
func (h *Handler) issue(ctx context.Context, req issueRequest) (*Credential, int, string) {
	// Defense in depth for every present and future issuance caller. Route-level
	// checks stay in place so quiesced requests stop before evidence collection.
	if code, message := h.issuanceAvailable(); code != 0 {
		return nil, code, message
	}
	hash, err := evidenceHash(req.bundle)
	if err != nil {
		return nil, http.StatusInternalServerError, "canonicalize failed"
	}
	credentialID, err := newUUIDv4()
	if err != nil {
		return nil, http.StatusInternalServerError, "id generation failed"
	}
	slug, err := database.NewSessionToken()
	if err != nil {
		return nil, http.StatusInternalServerError, "slug generation failed"
	}
	issuedAt := time.Now().UTC()
	cred, err := h.repo.Issue(ctx, IssueParams{
		HolderProfileID:   req.holderProfileID,
		AttesterProfileID: req.attesterProfileID,
		SubjectKind:       req.subjectKind,
		SubjectID:         req.subjectID,
		ContentVersion:    req.contentVersion,
		Bundle:            req.bundle,
		EvidenceHash:      hash,
		ProposedIdentity: IssueIdentity{
			CredentialID: credentialID,
			PublicSlug:   slug,
			IssuedAt:     issuedAt,
		},
		Sign: func(identity IssueIdentity) (IssueSignature, error) {
			claims := signedClaims(
				identity.CredentialID, identity.PublicSlug, req.holderProfileID,
				req.subjectKind, req.subjectID, req.contentVersion, identity.IssuedAt,
				hex.EncodeToString(hash), req.bundle,
			)
			payload, canonicalErr := canonicalJSON(claims)
			if canonicalErr != nil {
				return IssueSignature{}, canonicalErr
			}
			jws, signingErr := h.signer.SignCompactJWS(payload)
			if signingErr != nil {
				return IssueSignature{}, signingErr
			}
			return IssueSignature{JWS: jws, SigningKeyID: h.signer.KID()}, nil
		},
	})
	if errors.Is(err, ErrCredentialRevoked) {
		return nil, http.StatusConflict, "credential revoked"
	}
	if err != nil {
		slog.ErrorContext(ctx, "credential issue failed", "subject_kind", req.subjectKind, "error", err)
		return nil, http.StatusInternalServerError, "issue failed"
	}
	if h.events != nil && cred != nil {
		_ = domainevents.PublishDurable(ctx, h.events, domainevents.CredentialIssued, req.holderProfileID, domainevents.CredentialIssuedPayload{
			CredentialID: cred.ID,
			SubjectKind:  cred.SubjectKind,
			SubjectID:    cred.SubjectID,
			PublicSlug:   cred.PublicSlug,
			Revoked:      false,
		})
	}
	return cred, 0, ""
}

type credentialsListResponse struct {
	Credentials []Credential `json:"credentials"`
}

type credentialStatusResponse struct {
	Status string `json:"status"`
}

type tokenMetadataAttribute struct {
	TraitType string `json:"trait_type"`
	Value     string `json:"value"`
}

type tokenMetadataResponse struct {
	Name        string                   `json:"name"`
	Description string                   `json:"description"`
	ExternalURL string                   `json:"external_url"`
	Attributes  []tokenMetadataAttribute `json:"attributes"`
}

func (h *Handler) handleList(w http.ResponseWriter, r *http.Request) {
	p, ok := h.signedIn(w, r)
	if !ok {
		return
	}
	list, err := h.repo.List(r.Context(), p.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, credentialsListResponse{Credentials: list})
}

func (h *Handler) handleRevoke(w http.ResponseWriter, r *http.Request) {
	p, ok := h.signedIn(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	var body struct {
		Reason string `json:"reason"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxRequestBodyBytes)).Decode(&body); err != nil && !errors.Is(err, io.EOF) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	reason := strings.TrimSpace(strings.ReplaceAll(body.Reason, "\x00", ""))
	if len(reason) > maxRevokeReasonLen {
		// Back off to a rune boundary: half a character is invalid UTF-8 and
		// Postgres would reject the revoke outright.
		cut := maxRevokeReasonLen
		for cut > 0 && !utf8.RuneStart(reason[cut]) {
			cut--
		}
		reason = reason[:cut]
	}
	revoked, found, err := h.repo.Revoke(r.Context(), id, p.ID, reason)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "revoke failed")
		return
	}
	if !found {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if h.events != nil && revoked != nil {
		// The holder, not the caller: an attester may revoke what they attested.
		_ = domainevents.PublishDurable(r.Context(), h.events, domainevents.CredentialIssued, revoked.HolderProfileID, domainevents.CredentialIssuedPayload{
			CredentialID: revoked.ID,
			SubjectKind:  revoked.SubjectKind,
			SubjectID:    revoked.SubjectID,
			PublicSlug:   revoked.PublicSlug,
			Revoked:      true,
		})
	}
	httputil.WriteJSON(w, http.StatusOK, credentialStatusResponse{Status: StatusRevoked})
}

func (h *Handler) handleRotateSlug(w http.ResponseWriter, r *http.Request) {
	p, ok := h.signedIn(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	slug, err := database.NewSessionToken()
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "slug generation failed")
		return
	}
	cred, found, err := h.repo.RotateSlug(r.Context(), id, p.ID, slug)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "rotate failed")
		return
	}
	if !found {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, cred)
}

func (h *Handler) handlePublic(w http.ResponseWriter, r *http.Request) {
	slug := r.PathValue("slug")
	if slug == "" || len(slug) > 128 || !utf8.ValidString(slug) || strings.ContainsRune(slug, 0) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	pc, found, err := h.repo.GetPublic(r.Context(), slug)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if !found {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	if pc.Status != StatusIssued {
		// A verifier that only checks the signature would accept a revoked
		// credential as valid, so the proof itself is withheld; the revocation
		// is still reported so /verify can explain what happened.
		pc.JWS = ""
		pc.Anchor = nil
		// Revoking is how a holder withdraws a credential, so the shared link
		// stops naming them or showing their evidence.
		pc.Holder = PublicHolder{}
		pc.Evidence = map[string]any{}
	} else if h.signer != nil {
		if err := h.signer.VerifyPersistedCredential(pc); err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "credential trust record unavailable")
			return
		}
	} else if config.IsProduction() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "credential verifier unavailable")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, pc)
}

// handleTokenMetadata serves ERC-721/5192-style token metadata so a deployed
// soulbound contract's tokenURI can point at /api/credentials/public/{slug}/metadata.
func (h *Handler) handleTokenMetadata(w http.ResponseWriter, r *http.Request) {
	slug := r.PathValue("slug")
	if slug == "" || len(slug) > 128 || !utf8.ValidString(slug) || strings.ContainsRune(slug, 0) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	pc, found, err := h.repo.GetPublic(r.Context(), slug)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if !found {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	// Same trust gate as /public/{slug}: never advertise "issued" for a row
	// whose signature no longer verifies.
	if pc.Status == StatusIssued {
		if h.signer != nil {
			if err := h.signer.VerifyPersistedCredential(pc); err != nil {
				httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "credential trust record unavailable")
				return
			}
		} else if config.IsProduction() {
			httputil.WriteErr(w, http.StatusServiceUnavailable, "credential verifier unavailable")
			return
		}
	}
	subject := map[string]string{
		SubjectProblem:       "Problem mastery",
		SubjectTrack:         "Track mastery",
		SubjectInterview:     "Interview attestation",
		SubjectCertification: "Certification award",
	}[pc.SubjectKind]
	if subject == "" {
		subject = pc.SubjectKind
	}
	externalURL := ""
	if base := strings.TrimRight(config.String("CREDENTIAL_VERIFY_BASE_URL"), "/"); base != "" {
		externalURL = base + "/verify/" + slug
	}
	attributes := []tokenMetadataAttribute{
		{TraitType: "Subject", Value: subject},
		{TraitType: "Item", Value: pc.SubjectID},
		{TraitType: "Content Version", Value: pc.ContentVersion},
		{TraitType: "Status", Value: pc.Status},
	}
	if pc.Status == StatusIssued {
		attributes = append(attributes, tokenMetadataAttribute{TraitType: "Evidence Hash", Value: pc.EvidenceHashHex})
		if pc.Anchor != nil {
			attributes = append(attributes, tokenMetadataAttribute{TraitType: "Anchor Status", Value: pc.Anchor.Status})
		}
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, tokenMetadataResponse{
		Name:        "LinearBits — " + subject + ": " + pc.SubjectID,
		Description: "Non-transferable proof-of-mastery credential issued by LinearBits. It attests reproducible evidence; verification is independent of any minted token.",
		ExternalURL: externalURL,
		Attributes:  attributes,
	})
}

func (h *Handler) handleJWKS(w http.ResponseWriter, _ *http.Request) {
	if h.signer == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "credential signing not configured")
		return
	}
	// Key status is an incident-response control; intermediaries must not retain a
	// compromised key after it moves from active to retired policy.
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, h.signer.JWKS())
}

func sha256Hex(b []byte) string {
	sum := sha256.Sum256(b)
	return hex.EncodeToString(sum[:])
}

func newUUIDv4() (string, error) {
	var b [16]byte
	if _, err := rand.Read(b[:]); err != nil {
		return "", err
	}
	b[6] = (b[6] & 0x0f) | 0x40 // version 4
	b[8] = (b[8] & 0x3f) | 0x80 // variant 10
	return fmt.Sprintf("%x-%x-%x-%x-%x", b[0:4], b[4:6], b[6:8], b[8:10], b[10:16]), nil
}
