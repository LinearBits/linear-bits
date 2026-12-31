package app

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/app/internalapi"
	"github.com/LinearBits/linear-bits/internal/domains/career/calendly"
	"github.com/LinearBits/linear-bits/internal/domains/career/company"
	"github.com/LinearBits/linear-bits/internal/domains/career/interview"
	"github.com/LinearBits/linear-bits/internal/domains/career/resume"
	"github.com/LinearBits/linear-bits/internal/domains/career/voiceclone"
	"github.com/LinearBits/linear-bits/internal/domains/collab/canvas"
	"github.com/LinearBits/linear-bits/internal/domains/collab/collab"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/credential"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/domains/learning/techskills"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/media/storage"
	"github.com/LinearBits/linear-bits/internal/platform/runtimeconfig"
	"github.com/LinearBits/linear-bits/shared/aispend"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
	"github.com/LinearBits/linear-bits/shared/mail"
	"github.com/LinearBits/linear-bits/shared/safe"
)

type collabCareerBundle struct {
	interviewHandler  *interview.Handler
	collabHandler     *collab.Handler
	canvasHandler     *canvas.Handler
	calendlyHandler   *calendly.Handler
	voicecloneHandler *voiceclone.Handler
	resumeHandler     *resume.Handler
	jobsHub           *jobsBridge
	companyHandler    *company.Handler
	unwind            func()
}

func openCollabAndCareer(
	ctx context.Context,
	db *database.DB,
	cfg config.Config,
	authSvc *auth.Handler,
	profileRepo *profile.Repository,
	learningRepo *learning.Repository,
	credentialRepo *credential.Repository,
	entEngine *entitlement.Engine,
	mailSvc *mail.Service,
	aiGuard *aispend.Guard,
	hostedDraftSpendGuard *aispend.AccountGuard,
	techskillsHandler *techskills.Handler,
	billingHandler *billing.Handler,
	lateProfile *lateProfileHooks,
	lateHub *lateRoomHub,
	callbacks *callbackGroup,
	events *domainevents.Bus,
	flags featureflags.Gate,
	limitsReader *runtimeconfig.Reader,
	mediaStore storage.Storage,
	erpHiring jobcontract.ERPHiring,
	fed *internalapi.Federation,
) (*collabCareerBundle, error) {
	interviewRepo := interview.NewRepository(
		db,
		interview.WithYjsHooks(
			collab.DeleteDocumentByNameTx,
			func(ctx context.Context, cutoff time.Time) ([]string, error) {
				return collab.ActiveDocumentNamesSince(ctx, db, cutoff)
			},
		),
		interview.WithBookedSessionLookup(calendly.ListConfirmedBookingSessionIDs),
	)
	var interviewHandler *interview.Handler
	calendlyRepo := newCalendlyRepository(db,
		calendly.WithInterviewEndedHook(func(ctx context.Context, sessionID, roomCode string) {
			if interviewHandler == nil {
				return
			}
			callbacks.Go("calendly.interview_revoke", func() {
				revokeCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
				defer cancel()
				interviewHandler.RevokeAndEjectSession(revokeCtx, sessionID, roomCode, true)
			})
		}),
		calendly.WithBoardProvisioner(func(ctx context.Context, tx pgx.Tx, bookingID, ownerID, title string, limit int) (string, error) {
			id, err := interview.ProvisionBookingBoard(ctx, tx, bookingID, ownerID, title, limit)
			if errors.Is(err, interview.ErrBoardLimitReached) {
				return "", calendly.ErrBoardLimitReached
			}
			return id, err
		}),
	)

	collabOpts := []collab.HandlerOption{
		collab.WithFeatureGate(flags),
		collab.WithProtectedDocNames(interviewRepo.ListActiveBookedDocNames),
		collab.WithRoomStore(collab.NewRoomStore(db, collab.WithRoomClaimGuards(roomClaimGuards()))),
		collab.WithRoomAccess(lateHub),
		collab.WithRoomCloser(lateHub),
		collab.WithRelayRevokeURL(lateHub.relayRevokeURL),
	}
	if profileRepo != nil {
		collabOpts = append(collabOpts, collab.WithProfileStatusChecker(func(ctx context.Context, profileID string) (bool, bool, error) {
			p, err := profileRepo.ProfileByID(ctx, profileID)
			if err != nil {
				return false, false, err
			}
			if p == nil {
				return false, false, nil
			}
			return p.AccountStatus == "" || p.AccountStatus == "active", p.IsAnonymous, nil
		}))
	}
	collabHandler := collab.NewHandler(authSvc, collabInterviewAdapter{repo: interviewRepo}, collabOpts...)

	interviewHandler = interview.NewHandler(interviewRepo, authSvc,
		interview.WithFeatureGate(flags),
		interview.WithEntitlementEngine(entEngine),
		interview.WithDocumentRevoker(collabHandler),
		interview.WithRoomEjector(lateHub),
		interview.WithParticipantLimits(func(ctx context.Context) (int, int) {
			limits := limitsReader.Limits(ctx)
			return limits.InterviewMaxPendingJoinRequests, limits.InterviewMaxRosterRows
		}),
	)

	voicecloneRepo := voiceclone.NewRepository(db)
	voiceStorage, err := voiceclone.NewStorageFromEnv()
	if err != nil {
		return nil, fmt.Errorf("voice clone storage: %w", err)
	}
	if err := voiceclone.RecoverInterruptedWork(ctx, voicecloneRepo, voiceStorage); err != nil {
		return nil, fmt.Errorf("voice clone recovery: %w", err)
	}
	voicecloneHandler := voiceclone.NewHandlerWithContext(
		ctx,
		voicecloneRepo,
		authSvc,
		voiceclone.NewExternalClientFromEnv(),
		voiceStorage,
	)

	resumeHandler := resume.NewHandler(authSvc, resume.NewPythonParserClientFromEnv(), meteredOpenAIClient(aiGuard, "resume-ai"), flags)
	jobsHub, err := openJobsSubsystem(
		db,
		cfg,
		authSvc,
		profileRepo,
		learningRepo,
		credentialRepo,
		entEngine,
		mailSvc,
		meteredOpenAIClient(aiGuard, "jobs-ai"),
		hostedDraftSpendGuard,
		techskillsHandler,
		flags,
		withJobsFileStore(mediaStore),
		withJobsERPHiring(erpHiring),
	)
	if err != nil {
		voicecloneHandler.Close()
		return nil, err
	}
	var remoteJobsOwns interface {
		OwnsApplication(ctx context.Context, ownerID, applicationID string) (bool, error)
		OwnsJob(ctx context.Context, ownerID, jobID string) (bool, error)
	}
	if !jobsHub.Mounted() && fed != nil && fed.Jobs != nil {
		remoteJobsOwns = fed.Jobs
	}
	calendlyHandler := calendly.NewHandler(calendlyRepo, authSvc, profileRepo, calendly.NewNotifierFromEnv(mailSvc),
		calendly.WithFeatureGate(flags),
		calendly.WithEventBus(events),
		calendly.WithInterviewCreator(calendlyInterviewAdapter{repo: interviewRepo}),
		calendly.WithEntitlementEngine(entEngine),
		calendly.WithLinkTargetVerifier(calendlyLinkOwnership{
			jobs:       jobsHub,
			remoteJobs: remoteJobsOwns,
			interviews: interviewRepo,
		}),
	)
	if lateProfile != nil {
		lateProfile.closer = jobsAccountExport{Repository: profileRepo, jobs: jobsHub}
	}

	return &collabCareerBundle{
		interviewHandler: interviewHandler,
		collabHandler:    collabHandler,
		canvasHandler: canvas.NewHandler(
			NewCanvasRepository(db),
			authSvc,
			canvas.WithDocumentEvictor(collabHandler.EvictDocument),
			canvas.WithMaxCanvases(func(ctx context.Context) int {
				return limitsReader.Limits(ctx).CanvasMaxPerProfile
			}),
		),
		calendlyHandler:   calendlyHandler,
		voicecloneHandler: voicecloneHandler,
		resumeHandler:     resumeHandler,
		jobsHub:           jobsHub,
		companyHandler:    company.NewHandler(company.NewNotifierFromEnv(mailSvc), company.NewLeadStore(db)),
		unwind: func() {
			voicecloneHandler.Close()
		},
	}, nil
}

// lateRoomHub forwards realtime hub hooks bound after Service.Open.
type lateRoomHub struct {
	mu        sync.RWMutex
	ejector   interview.RoomEjector
	access    collab.RoomAccessLookup
	closer    collab.RoomCloser
	revokeURL func() string
}

// HubAttached reports whether BindRoomHub has run. Without a hub nothing issues
// room codes, so a caller must not be asked to hold one.
func (l *lateRoomHub) HubAttached() bool {
	l.mu.RLock()
	defer l.mu.RUnlock()
	return l.ejector != nil
}

func (l *lateRoomHub) EjectByPID(roomCode, pid string) bool {
	l.mu.RLock()
	e := l.ejector
	l.mu.RUnlock()
	if e == nil {
		return false
	}
	return e.EjectByPID(roomCode, pid)
}

func (l *lateRoomHub) Unban(roomCode, pid string) {
	l.mu.RLock()
	e := l.ejector
	l.mu.RUnlock()
	if u, ok := e.(interface{ Unban(roomCode, pid string) }); ok {
		u.Unban(roomCode, pid)
	}
}

func (l *lateRoomHub) HostPID(roomCode string) (string, bool) {
	l.mu.RLock()
	e := l.ejector
	l.mu.RUnlock()
	if lookup, ok := e.(interview.RoomHostLookup); ok {
		return lookup.HostPID(roomCode)
	}
	return "", false
}

func (l *lateRoomHub) IssuedTo(roomCode string) (string, bool) {
	l.mu.RLock()
	e := l.ejector
	l.mu.RUnlock()
	if issuer, ok := e.(interview.RoomCodeIssuer); ok {
		return issuer.IssuedTo(roomCode)
	}
	return "", false
}

func (l *lateRoomHub) SeatZeroOccupied(code string) (string, bool, bool) {
	l.mu.RLock()
	e := l.ejector
	l.mu.RUnlock()
	if seatCheck, ok := e.(interface {
		SeatZeroOccupied(code string) (pid string, occupied, live bool)
	}); ok {
		return seatCheck.SeatZeroOccupied(code)
	}
	if lookup, ok := e.(interview.RoomHostLookup); ok {
		host, live := lookup.HostPID(code)
		return host, host != "", live
	}
	return "", false, false
}

func (l *lateRoomHub) RoomAccess(code, pid string) (string, bool, json.RawMessage, bool) {
	l.mu.RLock()
	a := l.access
	l.mu.RUnlock()
	if a == nil {
		return "", false, nil, false
	}
	return a.RoomAccess(code, pid)
}

func (l *lateRoomHub) EjectOthers(code, keep string) int {
	l.mu.RLock()
	c := l.closer
	l.mu.RUnlock()
	if c == nil {
		return 0
	}
	return c.EjectOthers(code, keep)
}

func (l *lateRoomHub) relayRevokeURL() string {
	l.mu.RLock()
	fn := l.revokeURL
	l.mu.RUnlock()
	if fn == nil {
		return ""
	}
	return fn()
}

// BindRoomHub lets REST kick eject live relay peers, and lets the collab token
// minter read a live room's host, spectators and lock (collab.RoomAccessLookup)
// so view-only peers get read-only relay connections.
func (s *Service) BindRoomHub(ejector interview.RoomEjector) {
	if s == nil {
		return
	}
	if s.roomHub != nil {
		s.roomHub.mu.Lock()
		s.roomHub.ejector = ejector
		if rooms, ok := ejector.(collab.RoomAccessLookup); ok {
			s.roomHub.access = rooms
		} else {
			s.roomHub.access = nil
		}
		if closer, ok := ejector.(collab.RoomCloser); ok {
			s.roomHub.closer = closer
		} else {
			s.roomHub.closer = nil
		}
		s.roomHub.mu.Unlock()
	}
	if events, ok := ejector.(roomEvents); ok && s.collab != nil {
		events.OnKick(func(code, pid string) {
			s.roomKicked(code, pid)
		})
		events.OnBoardPolicy(s.collab.RoomPolicyChanged)
	}
}

// callbackGroup gates async hook goroutines so Shutdown stops accepting new
// work before waiting for in-flight callbacks to drain (preventing WaitGroup
// reuse panics and writes racing db.Close).
type callbackGroup struct {
	mu     sync.RWMutex
	closed bool
	wg     sync.WaitGroup
}

func (g *callbackGroup) Go(name string, fn func()) {
	if g == nil {
		safe.GoFunc(name, fn)
		return
	}
	g.mu.RLock()
	if g.closed {
		g.mu.RUnlock()
		return
	}
	g.wg.Add(1)
	g.mu.RUnlock()
	safe.GoFunc(name, func() {
		defer g.wg.Done()
		fn()
	})
}

func (g *callbackGroup) CloseAndWait() {
	if g == nil {
		return
	}
	g.mu.Lock()
	g.closed = true
	g.mu.Unlock()
	g.wg.Wait()
}

func (s *Service) roomKicked(code, pid string) {
	if s.interview != nil {
		s.callbacks.Go("app.room_kicked", func() {
			base := s.backgroundCtx
			if base == nil {
				base = context.Background()
			}
			ctx, cancel := context.WithTimeout(context.WithoutCancel(base), 5*time.Second)
			defer cancel()
			if handled, err := s.interview.KickParticipantByRoomCode(ctx, code, pid); err != nil {
				slog.Warn("app: persisting interview hub kick failed", "error", err)
				return
			} else if handled {
				return
			}
			s.collab.RoomKicked(code, pid)
		})
		return
	}
	s.collab.RoomKicked(code, pid)
}

// roomEvents is the realtime hub's hook surface for the room records.
type roomEvents interface {
	OnKick(func(code, pid string))
	OnBoardPolicy(func(code, host string, locked bool))
}

// CollabRoomAdmission gates /ws joins for a room that is not an interview's
// by its board record.
func (s *Service) CollabRoomAdmission(
	ctx context.Context, roomCode, profileID string, claim bool,
) (owner, refusal string, err error) {
	if s == nil || s.collab == nil {
		return "", "", nil
	}
	return s.collab.RoomAdmission(ctx, roomCode, profileID, claim)
}

// CollabRoomAdmissionInfo extends CollabRoomAdmission with members-only and
// stored lock state so reopened board rooms keep server-side enforcement.
func (s *Service) CollabRoomAdmissionInfo(
	ctx context.Context, roomCode, profileID string, claim bool,
) (owner, refusal string, membersOnly, locked bool, err error) {
	if s == nil || s.collab == nil {
		return "", "", false, false, nil
	}
	return s.collab.RoomAdmissionInfo(ctx, roomCode, profileID, claim)
}

// InterviewRoomAdmission gates /ws joins for active interview rooms and names
// the interview's owner, who holds the room's host seat.
func (s *Service) InterviewRoomAdmission(
	ctx context.Context, roomCode, profileID string,
) (allowed bool, isInterview bool, owner string, err error) {
	if s == nil || s.interview == nil {
		return true, false, "", nil
	}
	return s.interview.AdmissionForRoom(ctx, roomCode, profileID)
}
