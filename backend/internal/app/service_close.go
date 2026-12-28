package app

import (
	"context"
	"log/slog"

	"github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/platform/observability"
)

// Shutdown stops background loops, the event bus, modules and the database.
// Each step takes its own timeout or the time ctx has left, whichever is less.
func (s *Service) Shutdown(ctx context.Context) {
	if s == nil {
		return
	}
	if s.stopBackground != nil {
		s.stopBackground()
	}
	if s.callbacks != nil {
		s.callbacks.CloseAndWait()
	}
	// Drain queued domain events before closing the embedded ERP runtime and DB
	// pools so subscribers complete against live dependencies.
	s.events.Close(timeWithin(ctx, EventDrainTimeout))
	s.waitForWorkers(timeWithin(ctx, WorkerDrainTimeout))
	if s.erp.Mounted() {
		erpCtx, erpCancel := context.WithTimeout(ctx, ERPCloseTimeout)
		if err := s.erp.Close(erpCtx); err != nil {
			slog.WarnContext(erpCtx, "app: erp close failed", "error", err)
		}
		erpCancel()
	}
	if s.collab != nil {
		collabCtx, collabCancel := context.WithTimeout(ctx, collabCloseTimeout)
		s.collab.Close(collabCtx)
		collabCancel()
	}
	s.jobs.Close()
	if s.voiceclone != nil {
		s.voiceclone.Close()
	}
	if s.auth != nil {
		s.auth.Close()
	}
	if s.telemetryUnwind != nil {
		s.telemetryUnwind()
	} else if s.backendErrors != nil {
		observability.SetErrorSink(nil)
		s.backendErrors.Close()
	}
	closeModules(s.modules)
	if s.platform != nil {
		s.platform.CloseERPSync()
		s.platform.CloseTelemetryLogs(timeWithin(ctx, admin.TelemetryLogDrainTimeout))
	}
	s.jobsPrivacy.Close()
	if s.catalogWG != nil {
		s.catalogWG.Wait()
	}
	if s.entEngine != nil {
		s.entEngine.Wait()
	}
	if s.flags != nil {
		s.flags.Wait()
	}
	s.db.Close()
}
