package voiceclone

import (
	"bytes"
	"context"
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"mime"
	"os"
	"os/exec"
	"strconv"
	"strings"
	"time"
)

const audioProbeTimeout = 15 * time.Second

// The duration fallback decodes untrusted uploads. It decodes at most one
// second past the sample limit, at a fixed 16 kHz mono (about 1 MiB of WAV),
// and only two at a time; a longer file still measures as too long.
const (
	estimateDecodeSeconds = maxSampleDurationMS/1_000 + 1
	estimateOutputBytes   = 4 << 20
)

var audioDecodeSlots = make(chan struct{}, 2)

type audioType struct {
	MIME      string
	Extension string
}

func normalizeAudio(data []byte, declared string) (audioType, error) {
	var detected audioType
	switch {
	case len(data) >= 12 && bytes.Equal(data[:4], []byte("RIFF")) && bytes.Equal(data[8:12], []byte("WAVE")):
		detected = audioType{MIME: "audio/wav", Extension: ".wav"}
	case len(data) >= 3 && bytes.Equal(data[:3], []byte("ID3")),
		len(data) >= 2 && data[0] == 0xff && data[1]&0xe0 == 0xe0:
		detected = audioType{MIME: "audio/mpeg", Extension: ".mp3"}
	case len(data) >= 12 && bytes.Equal(data[4:8], []byte("ftyp")):
		detected = audioType{MIME: "audio/mp4", Extension: ".m4a"}
	case len(data) >= 4 && bytes.Equal(data[:4], []byte{0x1a, 0x45, 0xdf, 0xa3}):
		detected = audioType{MIME: "audio/webm", Extension: ".webm"}
	case len(data) >= 4 && bytes.Equal(data[:4], []byte("OggS")):
		detected = audioType{MIME: "audio/ogg", Extension: ".ogg"}
	default:
		return audioType{}, errors.New("unsupported audio type; use WAV, MP3, M4A, WebM, or OGG")
	}

	declared, _, _ = mime.ParseMediaType(strings.TrimSpace(declared))
	declared = strings.ToLower(declared)
	if declared == "" || declared == "application/octet-stream" {
		return detected, nil
	}
	if !declaredMatchesAudioType(declared, detected.MIME) {
		return audioType{}, errors.New("file contents do not match the declared audio type")
	}
	return detected, nil
}

func declaredMatchesAudioType(declared, detected string) bool {
	switch detected {
	case "audio/wav":
		return declared == "audio/wav" || declared == "audio/x-wav" || declared == "audio/wave"
	case "audio/mpeg":
		return declared == "audio/mpeg" || declared == "audio/mp3"
	case "audio/mp4":
		// Browsers often label M4A/AAC microphone captures as video/mp4.
		return declared == "audio/mp4" || declared == "audio/x-m4a" || declared == "video/mp4"
	case "audio/webm":
		// MediaRecorder may report video/webm for audio-only Opus WebM.
		return declared == "audio/webm" || declared == "video/webm"
	case "audio/ogg":
		return declared == "audio/ogg" || declared == "application/ogg"
	default:
		return false
	}
}

func wavDurationMS(data []byte) (int, error) {
	if len(data) < 12 || !bytes.Equal(data[:4], []byte("RIFF")) || !bytes.Equal(data[8:12], []byte("WAVE")) {
		return 0, errors.New("not a WAV file")
	}
	var byteRate uint32
	var dataBytes uint32
	for offset := 12; offset+8 <= len(data); {
		chunkID := string(data[offset : offset+4])
		chunkSize := binary.LittleEndian.Uint32(data[offset+4 : offset+8])
		start := offset + 8
		end64 := int64(start) + int64(chunkSize)
		if end64 > int64(len(data)) {
			return 0, errors.New("truncated WAV chunk")
		}
		end := int(end64)
		switch chunkID {
		case "fmt ":
			if chunkSize < 16 {
				return 0, errors.New("invalid WAV format chunk")
			}
			byteRate = binary.LittleEndian.Uint32(data[start+8 : start+12])
		case "data":
			dataBytes = chunkSize
		}
		if byteRate > 0 && dataBytes > 0 {
			break
		}
		offset = end + int(chunkSize&1)
	}
	if byteRate == 0 || dataBytes == 0 {
		return 0, errors.New("WAV is missing audio data")
	}
	duration := int((int64(dataBytes)*1000 + int64(byteRate)/2) / int64(byteRate))
	if duration <= 0 {
		return 0, fmt.Errorf("invalid WAV duration")
	}
	return duration, nil
}

func validSampleDuration(durationMS int) bool {
	return durationMS >= minSampleDurationMS && durationMS <= maxSampleDurationMS
}

type ffprobeMedia struct {
	Streams []struct {
		CodecType string `json:"codec_type"`
		Duration  string `json:"duration"`
	} `json:"streams"`
	Format struct {
		Duration string `json:"duration"`
	} `json:"format"`
}

func probeNonWAVAudio(ctx context.Context, data []byte, kind audioType, requireDuration bool) (int, error) {
	executable, err := exec.LookPath("ffprobe")
	if err != nil {
		return 0, fmt.Errorf("%w: install FFmpeg to validate non-WAV audio", errFFprobeUnavailable)
	}
	file, err := os.CreateTemp("", "linear-pad-voice-*"+kind.Extension)
	if err != nil {
		return 0, fmt.Errorf("prepare audio validation: %w", err)
	}
	path := file.Name()
	defer func() { _ = os.Remove(path) }()
	if _, err := file.Write(data); err != nil {
		_ = file.Close()
		return 0, fmt.Errorf("prepare audio validation: %w", err)
	}
	if err := file.Close(); err != nil {
		return 0, fmt.Errorf("prepare audio validation: %w", err)
	}

	probeCtx, cancel := context.WithTimeout(ctx, audioProbeTimeout)
	defer cancel()
	// FFmpeg 8.1+ ffprobe rejects -nostdin; nil Stdin already uses /dev/null.
	raw, err := runFFprobeJSON(probeCtx, executable, path, true)
	if err != nil {
		return 0, err
	}
	duration, err := parseFFprobeMedia(raw, requireDuration)
	if err == nil || !errors.Is(err, errInvalidAudio) {
		return duration, err
	}
	// Some browser captures omit the audio stream index until a broader probe.
	raw, retryErr := runFFprobeJSON(probeCtx, executable, path, false)
	if retryErr != nil {
		if probeCtx.Err() != nil {
			return 0, retryErr
		}
		return 0, err
	}
	return parseFFprobeMedia(raw, requireDuration)
}

func estimateAudioDurationMS(ctx context.Context, data []byte, kind audioType) (int, error) {
	ffmpeg, err := exec.LookPath("ffmpeg")
	if err != nil {
		return 0, errFFprobeUnavailable
	}
	ffprobe, err := exec.LookPath("ffprobe")
	if err != nil {
		return 0, errFFprobeUnavailable
	}
	source, err := os.CreateTemp("", "linear-pad-voice-est-*"+kind.Extension)
	if err != nil {
		return 0, err
	}
	sourcePath := source.Name()
	defer func() { _ = os.Remove(sourcePath) }()
	if _, err := source.Write(data); err != nil {
		_ = source.Close()
		return 0, err
	}
	if err := source.Close(); err != nil {
		return 0, err
	}

	wav, err := os.CreateTemp("", "linear-pad-voice-est-*.wav")
	if err != nil {
		return 0, err
	}
	wavPath := wav.Name()
	_ = wav.Close()
	defer func() { _ = os.Remove(wavPath) }()

	probeCtx, cancel := context.WithTimeout(ctx, audioProbeTimeout)
	defer cancel()
	select {
	case audioDecodeSlots <- struct{}{}:
		defer func() { <-audioDecodeSlots }()
	case <-probeCtx.Done():
		return 0, fmt.Errorf("%w: audio decoder busy", errInvalidAudio)
	}
	// Decode recovers duration for Chrome MediaRecorder WebM (Duration: N/A).
	command := exec.CommandContext(
		probeCtx,
		ffmpeg,
		"-v", "error",
		"-y",
		"-i", sourcePath,
		"-vn",
		"-t", strconv.Itoa(estimateDecodeSeconds),
		"-ac", "1",
		"-ar", "16000",
		"-c:a", "pcm_s16le",
		"-fs", strconv.Itoa(estimateOutputBytes),
		wavPath,
	)
	if out, err := command.CombinedOutput(); err != nil {
		if probeCtx.Err() != nil {
			return 0, fmt.Errorf("%w: ffmpeg timed out", errInvalidAudio)
		}
		return 0, fmt.Errorf("%w: ffmpeg rejected the file: %s", errInvalidAudio, strings.TrimSpace(string(out)))
	}
	raw, err := runFFprobeJSON(probeCtx, ffprobe, wavPath, true)
	if err != nil {
		return 0, err
	}
	return parseFFprobeMedia(raw, true)
}

func runFFprobeJSON(ctx context.Context, executable, path string, audioOnly bool) ([]byte, error) {
	args := []string{"-v", "error"}
	if audioOnly {
		args = append(args, "-select_streams", "a:0")
	}
	args = append(args,
		"-show_entries", "stream=codec_type,duration:format=duration",
		"-of", "json",
		path,
	)
	command := exec.CommandContext(ctx, executable, args...)
	raw, err := command.Output()
	if err != nil {
		if ctx.Err() != nil {
			return nil, fmt.Errorf("%w: ffprobe timed out", errInvalidAudio)
		}
		return nil, fmt.Errorf("%w: ffprobe rejected the file", errInvalidAudio)
	}
	return raw, nil
}

func parseFFprobeMedia(raw []byte, requireDuration bool) (int, error) {
	var media ffprobeMedia
	if err := json.Unmarshal(raw, &media); err != nil {
		return 0, fmt.Errorf("%w: unreadable ffprobe response", errInvalidAudio)
	}
	if len(media.Streams) == 0 || media.Streams[0].CodecType != "audio" {
		return 0, fmt.Errorf("%w: no audio stream", errInvalidAudio)
	}
	values := make([]string, 0, len(media.Streams)+1)
	values = append(values, media.Format.Duration)
	for _, stream := range media.Streams {
		values = append(values, stream.Duration)
	}
	for _, value := range values {
		seconds, err := strconv.ParseFloat(strings.TrimSpace(value), 64)
		if err != nil || seconds <= 0 || math.IsNaN(seconds) || math.IsInf(seconds, 0) {
			continue
		}
		milliseconds := math.Round(seconds * 1000)
		if milliseconds > float64(math.MaxInt64) {
			return 0, fmt.Errorf("%w: duration is too large", errInvalidAudio)
		}
		return int(milliseconds), nil
	}
	if requireDuration {
		return 0, fmt.Errorf("%w: duration is unavailable", errInvalidAudio)
	}
	return 0, nil
}
