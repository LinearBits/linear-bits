package voiceclone

import (
	"context"
	"errors"
	"time"
)

const (
	maxSampleBytes        int64 = 15 << 20
	maxSourceAudioBytes   int64 = 50 << 20
	multipartHeadroom     int64 = 512 << 10
	maxScriptRunes              = 5_000
	maxProfileNameRunes         = 120
	minSampleDurationMS         = 6_000
	maxSampleDurationMS         = 30_000
	maxActiveJobsPerOwner       = 2
)

var (
	ErrInvalidID          = errors.New("invalid id")
	ErrModelNotReady      = errors.New("voice model not ready")
	ErrTooManyActiveJobs  = errors.New("too many active voice jobs")
	ErrTooManyProfiles    = errors.New("voice profile limit reached")
	errFFprobeUnavailable = errors.New("ffprobe is unavailable")
	errInvalidAudio       = errors.New("audio stream is invalid")
)

type VoiceProfile struct {
	ID           string
	OwnerKey     string
	Name         string
	SamplePath   string
	ArtifactPath string
	DurationMS   *int
	SampleMIME   string
	Status       string
	Error        string
	// ConsentVersion and ConsentAt record the consent statement the owner
	// agreed to on upload; profiles from before migration 357 have neither.
	ConsentVersion string
	ConsentAt      *time.Time
	CreatedAt      time.Time
	UpdatedAt      time.Time
}

type VoiceJob struct {
	ID              string
	OwnerKey        string
	ProfileID       string
	Mode            string
	Text            string
	SourceAudioPath string
	OutputPath      string
	OutputMIME      string
	Status          string
	Error           string
	CreatedAt       time.Time
	UpdatedAt       time.Time
}

type CloneRequest struct {
	ProfileID   string `json:"profile_id"`
	SamplePath  string `json:"sample_path"`
	ArtifactDir string `json:"artifact_dir"`
}

type CloneResult struct {
	ArtifactPath string `json:"artifact_path"`
	DurationMS   int    `json:"duration_ms"`
	EmbeddingDim int    `json:"embedding_dim"`
}

type DubRequest struct {
	JobID           string  `json:"job_id"`
	Mode            string  `json:"mode"`
	ArtifactPath    string  `json:"artifact_path"`
	Text            string  `json:"text"`
	SourceAudioPath *string `json:"source_audio_path"`
	OutputPath      string  `json:"output_path"`
	Language        string  `json:"language"`
}

type DubResult struct {
	OutputPath string `json:"output_path"`
	DurationMS int    `json:"duration_ms"`
	MIME       string `json:"mime"`
}

type VoiceML interface {
	Clone(context.Context, CloneRequest) (CloneResult, error)
	Dub(context.Context, DubRequest) (DubResult, error)
}
