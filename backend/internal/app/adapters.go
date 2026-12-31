package app

import (
	"context"
	"strings"

	"github.com/LinearBits/linear-bits/internal/domains/career/interview"
	"github.com/LinearBits/linear-bits/internal/domains/collab/collab"
	"github.com/LinearBits/linear-bits/realtime/hub"
)

// BindRoomHub finds the hub's RoomAccess through a runtime interface
// assertion; this keeps a signature drift from silently switching off
// read-only collab connections.
var _ collab.RoomAccessLookup = (*hub.Hub)(nil)

// collabInterviewAdapter lets the collab token minter authorize interview
// documents, exposing only the ownership and guest-link fields it needs.
type collabInterviewAdapter struct{ repo *interview.Repository }

func (a collabInterviewAdapter) InterviewDoc(ctx context.Context, sessionID string) (*collab.InterviewDoc, error) {
	// The repository already reports a malformed id or a missing row as (nil,
	// nil), so anything left here is a real failure. Reporting it as a miss would
	// make a database outage look like revoked collab access.
	// The lean read: the relay re-checks every live connection through here.
	sess, err := a.repo.GetInterviewSessionAccess(ctx, sessionID)
	if err != nil {
		return nil, err
	}
	if sess == nil {
		return nil, nil
	}
	doc := collab.InterviewDoc{
		GuestToken:       sess.GuestToken,
		GuestLinkEnabled: sess.GuestLinkEnabled,
		CanvasLocked:     sess.CanvasLocked,
		Status:           sess.Status,
	}
	if sess.OwnerProfileID != nil {
		doc.OwnerProfileID = *sess.OwnerProfileID
	}
	// Keyed the way the /ws handler keys the hub room a client joins with it.
	if sess.RoomCode != nil {
		doc.RoomCode = hub.NormalizeRoomCode(*sess.RoomCode)
	}
	return &doc, nil
}

func (a collabInterviewAdapter) RoomCodeSession(ctx context.Context, doc string) (string, string, bool, error) {
	sess, err := a.roomCodeSession(ctx, doc)
	if err != nil || sess == nil {
		return "", "", false, err
	}
	owner := ""
	if sess.OwnerProfileID != nil {
		owner = *sess.OwnerProfileID
	}
	return sess.ID, owner, sess.Status == "active", nil
}

// roomCodeSession is the session holding doc as its room code, whatever its
// status, or nil.
func (a collabInterviewAdapter) roomCodeSession(ctx context.Context, doc string) (*interview.InterviewSession, error) {
	// Only a name made purely of room-code characters can be a room code;
	// NormalizeRoomCode would otherwise strip "-" and "_" and match a different code.
	code := hub.NormalizeRoomCode(doc)
	if code == "" || code != strings.ToUpper(doc) {
		return nil, nil
	}
	return a.repo.GetInterviewSessionAccessByRoomCodeAny(ctx, code)
}

func (a collabInterviewAdapter) RecordParticipant(ctx context.Context, sessionID, profileID, role string) error {
	return a.repo.RecordParticipant(ctx, sessionID, profileID, role)
}

func (a collabInterviewAdapter) ParticipantAdmission(ctx context.Context, sessionID, profileID string) (string, error) {
	p, err := a.repo.GetParticipant(ctx, sessionID, profileID)
	if err != nil {
		return "", err
	}
	if p == nil {
		return "", nil
	}
	return p.AdmissionStatus, nil
}

// calendlyInterviewAdapter lets the calendly reserve path provision interview
// sessions through the interview repository, exposing only the session id.
type calendlyInterviewAdapter struct{ repo *interview.Repository }

func (a calendlyInterviewAdapter) CreateInterviewSession(ctx context.Context, ownerID, title string) (string, error) {
	sess, err := a.repo.CreateInterviewSession(ctx, ownerID, title, "interview")
	if err != nil {
		return "", err
	}
	return sess.ID, nil
}

func (a calendlyInterviewAdapter) CreateInterviewSessionForBooking(ctx context.Context, bookingID, ownerID, title string) (string, error) {
	return a.repo.CreateInterviewSessionForBooking(ctx, bookingID, ownerID, title)
}

// calendlyLinkOwnership verifies booking link targets belong to the caller:
// interview sessions through the interview repository, Jobs jobs and
// applications through jobs (same database).
type calendlyLinkOwnership struct {
	jobs       *jobsBridge
	remoteJobs interface {
		OwnsApplication(ctx context.Context, ownerID, applicationID string) (bool, error)
		OwnsJob(ctx context.Context, ownerID, jobID string) (bool, error)
	}
	interviews *interview.Repository
}

func (a calendlyLinkOwnership) OwnsApplication(ctx context.Context, ownerID, applicationID string) (bool, error) {
	if a.jobs != nil && a.jobs.Mounted() {
		return a.jobs.OwnsApplication(ctx, ownerID, applicationID)
	}
	if a.remoteJobs != nil {
		return a.remoteJobs.OwnsApplication(ctx, ownerID, applicationID)
	}
	return false, nil
}

func (a calendlyLinkOwnership) OwnsJob(ctx context.Context, ownerID, jobID string) (bool, error) {
	if a.jobs != nil && a.jobs.Mounted() {
		return a.jobs.OwnsJob(ctx, ownerID, jobID)
	}
	if a.remoteJobs != nil {
		return a.remoteJobs.OwnsJob(ctx, ownerID, jobID)
	}
	return false, nil
}

func (a calendlyLinkOwnership) OwnsInterviewSession(ctx context.Context, ownerID, sessionID string) (bool, error) {
	sess, err := a.interviews.GetInterviewSession(ctx, sessionID)
	if err != nil {
		return false, err
	}
	if sess == nil || sess.OwnerProfileID == nil {
		return false, nil
	}
	return *sess.OwnerProfileID == ownerID, nil
}
