package learning

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"net/http"
	"os"
	"sync"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// CompanyFrequencyReportDTO is one dated interview report behind a score.
type CompanyFrequencyReportDTO struct {
	SourceID   string `json:"sourceId"`
	CompanyID  string `json:"companyId"`
	Label      string `json:"label"`
	ReportedAt string `json:"reportedAt,omitempty"`
}

// CompanyFrequencyDTO is one problem's exact company signal.
type CompanyFrequencyDTO struct {
	CompanyCount     int                         `json:"companyCount"`
	Score            int                         `json:"score"`
	Tier             string                      `json:"tier"`
	ReportCount      int                         `json:"reportCount"`
	LatestReportedAt string                      `json:"latestReportedAt,omitempty"`
	Recency          string                      `json:"recency"`
	Reports          []CompanyFrequencyReportDTO `json:"reports"`
}

// CompanyFrequencyResponse is the payload for GET /api/learning/company-frequency.
// Available is false where the licensed dataset is not installed.
type CompanyFrequencyResponse struct {
	Available    bool                           `json:"available"`
	MaxCompanies int                            `json:"maxCompanies"`
	Aliases      map[string]string              `json:"aliases"`
	Items        map[string]CompanyFrequencyDTO `json:"items"`
}

// companyFrequencyData reads the generated dataset once. A missing or broken
// file is tried again on the next request.
type companyFrequencyData struct {
	mu     sync.Mutex
	loaded *CompanyFrequencyResponse
	path   func() string
}

func companyFrequencyPath() string {
	return config.PrivateAsset("private/company-interviews/frequency.json", "backend/private/company-interviews/frequency.json")
}

func (d *companyFrequencyData) load() (CompanyFrequencyResponse, error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	if d.loaded != nil {
		return *d.loaded, nil
	}
	path := d.path
	if path == nil {
		path = companyFrequencyPath
	}
	raw, err := os.ReadFile(path())
	if errors.Is(err, fs.ErrNotExist) {
		return CompanyFrequencyResponse{Aliases: map[string]string{}, Items: map[string]CompanyFrequencyDTO{}}, nil
	}
	if err != nil {
		return CompanyFrequencyResponse{}, err
	}
	var data CompanyFrequencyResponse
	if err := json.Unmarshal(raw, &data); err != nil {
		return CompanyFrequencyResponse{}, fmt.Errorf("parse company frequency data: %w", err)
	}
	if data.MaxCompanies < 1 || len(data.Items) == 0 {
		return CompanyFrequencyResponse{}, errors.New("company frequency data is empty")
	}
	if data.Aliases == nil {
		data.Aliases = map[string]string{}
	}
	data.Available = true
	d.loaded = &data
	return data, nil
}

func (h *Handler) registerCompanyFrequencyRoutes(mux httproute.Router) {
	// The handler owns the plan check; the route guard only knows saved learning.
	free := httproute.With(mux, httproute.Access(httproute.Delegated), httproute.Free())
	free.HandleFunc("GET /api/learning/company-frequency", h.learnGated(h.handleGetCompanyFrequency))
}

func (h *Handler) handleGetCompanyFrequency(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	w.Header().Add("Vary", "Cookie")
	viewer := h.optionalViewer(r)
	if viewer == nil || viewer.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return
	}
	hasPro, code, msg := h.viewerHasCompanyLoops(r.Context(), viewer)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if !hasPro {
		httputil.WriteErr(w, http.StatusForbidden, "pro required for exact company frequency")
		return
	}
	data, err := h.companyFrequency.load()
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "company frequency unavailable")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, data)
}
