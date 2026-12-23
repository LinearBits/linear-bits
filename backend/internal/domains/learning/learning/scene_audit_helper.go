package learning

import (
	"context"
	"encoding/json"

	platformaudit "github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func insertLearningAuditTx(
	ctx context.Context,
	exec platformaudit.Executor,
	actorProfileID, actorEmail, actorRole string,
	ip, userAgent, requestID string,
	action, resource, recordID, summary string,
	before, after json.RawMessage,
) error {
	var actor *identitykit.Profile
	if actorProfileID != "" || actorEmail != "" || actorRole != "" {
		actor = &identitykit.Profile{
			ID:        actorProfileID,
			Email:     actorEmail,
			AdminRole: actorRole,
		}
	}
	var ipPtr *string
	if ip != "" {
		ipPtr = &ip
	}
	meta := platformaudit.RequestMeta{
		IPAddress: ipPtr,
		UserAgent: userAgent,
		RequestID: requestID,
	}
	return platformaudit.InsertWithMeta(ctx, exec, actor, meta, action, resource, recordID, summary, before, after)
}
