package learning

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"
)

type learningAIProviderIdentity struct {
	Provider string
	Model    string
	BYOK     bool
}

type learningAIBindableProvider interface {
	Bind(context.Context, string) (LearningAIProvider, learningAIProviderIdentity, error)
}

type learningAIReplyMetadata struct {
	Key         [32]byte
	ContentHash [32]byte
	PolicyHash  [32]byte
	Identity    learningAIProviderIdentity
	Shared      bool
}

type learningAIStoredReply struct {
	ID            string
	OwnerID       string
	Key           [32]byte
	ContentHash   [32]byte
	PolicyHash    [32]byte
	ItemID        string
	Mode          string
	HintLevel     int
	PolicyVersion string
	Provider      string
	Model         string
	Text          string
	UpdatedAt     time.Time
}

type learningAIReplyStore interface {
	LookupLearningAIReply(context.Context, string, [32]byte, bool) (learningAIStoredReply, string, bool, error)
}

type learningAICacheHitFinalizer interface {
	FinalizeLearningAICacheHit(context.Context, LearningAIAuditRecord) error
}

type learningAISharedReplyLeaseStore interface {
	AcquireLearningAISharedReplyLease(context.Context, [32]byte) (func(), error)
}

type learningAIHistoryStore interface {
	ListLearningAIHistory(context.Context, string, string, [32]byte, string, [32]byte, int) ([]learningAIStoredReply, error)
	DeleteLearningAIHistory(context.Context, string, string) error
	ClearLearningAIHistory(context.Context, string) error
}

var learningAISharedModes = map[string]bool{
	"concept_explanation": true,
	"worked_example":      true,
	"invariant_check":     true,
	"edge_case_probe":     true,
	"complexity_coach":    true,
	"approach_compare":    true,
	"review_brief":        true,
	"study_plan":          true,
}

func learningAIContentHash(citations []LearningAICitation) [32]byte {
	type source struct{ ID, Title, URL, Text, CompactText string }
	material := make([]source, 0, len(citations))
	for _, citation := range citations {
		material = append(material, source{
			ID: citation.ID, Title: citation.Title, URL: citation.URL, Text: citation.Text,
			CompactText: citation.CompactText,
		})
	}
	encoded, _ := json.Marshal(material)
	return sha256.Sum256(encoded)
}

func learningAIPolicyHashFor(base string, policies map[string]string) [32]byte {
	modes := make([]string, 0, len(policies))
	for mode := range policies {
		modes = append(modes, mode)
	}
	sort.Strings(modes)
	entries := make([][2]string, 0, len(modes))
	for _, mode := range modes {
		policy := base
		if extra := policies[mode]; extra != "" {
			policy = base + " " + extra
		}
		entries = append(entries, [2]string{mode, policy})
	}
	encoded, _ := json.Marshal(struct {
		Version string
		Entries [][2]string
	}{LearningAIPolicyVersion, entries})
	return sha256.Sum256(encoded)
}

var learningAIPolicyHashValue = learningAIPolicyHashFor(learningAIBaseSystemPolicy, learningAIModePolicies)

func learningAIPolicyHash() [32]byte {
	return learningAIPolicyHashValue
}

func learningAIReplyMetadataFor(
	req LearningAIRequest,
	citations []LearningAICitation,
	identity learningAIProviderIdentity,
) learningAIReplyMetadata {
	shared := !identity.BYOK && req.HintLevel == 0 &&
		strings.TrimSpace(req.Prompt) == "" && learningAISharedModes[req.Mode]
	contentHash := learningAIContentHash(citations)
	policyHash := learningAIPolicyHash()
	material := struct {
		ContentHash   [32]byte
		PolicyVersion string
		PolicyHash    [32]byte
		Mode          string
		OutputBudget  int
		HintLevel     int
		Prompt        string
		Provider      string
		Model         string
		OwnerScope    string
	}{
		ContentHash: contentHash, PolicyVersion: LearningAIPolicyVersion, PolicyHash: policyHash,
		Mode: req.Mode, OutputBudget: learningAIOutputBudget(req.Mode),
		HintLevel: req.HintLevel, Prompt: strings.TrimSpace(req.Prompt),
		Provider: identity.Provider, Model: identity.Model,
	}
	if !shared {
		material.OwnerScope = req.OwnerID
	}
	encoded, _ := json.Marshal(material)
	return learningAIReplyMetadata{
		Key: sha256.Sum256(encoded), ContentHash: contentHash, PolicyHash: policyHash,
		Identity: identity, Shared: shared,
	}
}

func learningAIHistoryID(ownerID string, key [32]byte) string {
	seed := append([]byte(ownerID+"\x00"), key[:]...)
	return uuid.NewSHA1(uuid.NameSpaceOID, seed).String()
}

func learningAIStoredReplyFor(req LearningAIRequest, response LearningAIResponse) learningAIStoredReply {
	meta := req.cacheMetadata
	return learningAIStoredReply{
		ID: response.HistoryID, OwnerID: req.OwnerID, Key: meta.Key,
		ContentHash: meta.ContentHash, PolicyHash: meta.PolicyHash, ItemID: req.ItemID, Mode: req.Mode, HintLevel: req.HintLevel,
		PolicyVersion: response.PolicyVersion, Provider: response.Audit.Provider,
		Model: meta.Identity.Model, Text: response.Text,
		UpdatedAt: response.Audit.RequestedAt,
	}
}
