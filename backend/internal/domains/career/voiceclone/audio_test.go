package voiceclone

import (
	"context"
	"encoding/binary"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"testing"
)

func testWAV(durationMS int) []byte {
	const sampleRate = 8_000
	const byteRate = sampleRate
	dataSize := sampleRate * durationMS / 1_000
	data := make([]byte, 44+dataSize)
	copy(data[0:4], "RIFF")
	binary.LittleEndian.PutUint32(data[4:8], uint32(len(data)-8))
	copy(data[8:12], "WAVE")
	copy(data[12:16], "fmt ")
	binary.LittleEndian.PutUint32(data[16:20], 16)
	binary.LittleEndian.PutUint16(data[20:22], 1)
	binary.LittleEndian.PutUint16(data[22:24], 1)
	binary.LittleEndian.PutUint32(data[24:28], sampleRate)
	binary.LittleEndian.PutUint32(data[28:32], byteRate)
	binary.LittleEndian.PutUint16(data[32:34], 1)
	binary.LittleEndian.PutUint16(data[34:36], 8)
	copy(data[36:40], "data")
	binary.LittleEndian.PutUint32(data[40:44], uint32(dataSize))
	return data
}

func TestWAVDurationAndContentValidation(t *testing.T) {
	data := testWAV(7_500)
	kind, err := normalizeAudio(data, "audio/wav")
	if err != nil {
		t.Fatal(err)
	}
	if kind.MIME != "audio/wav" || kind.Extension != ".wav" {
		t.Fatalf("kind=%+v", kind)
	}
	duration, err := wavDurationMS(data)
	if err != nil {
		t.Fatal(err)
	}
	if duration != 7_500 {
		t.Fatalf("duration=%d", duration)
	}
	if _, err := normalizeAudio(data, "audio/mpeg"); err == nil {
		t.Fatal("WAV declared as MP3 was accepted")
	}
}

func TestNormalizeAudioRecognizesSupportedSignatures(t *testing.T) {
	tests := []struct {
		name string
		data []byte
		mime string
	}{
		{"mp3", []byte{'I', 'D', '3', 4, 0, 0}, "audio/mpeg"},
		{"m4a", []byte{0, 0, 0, 20, 'f', 't', 'y', 'p', 'M', '4', 'A', ' '}, "audio/mp4"},
		{"webm", []byte{0x1a, 0x45, 0xdf, 0xa3, 0}, "audio/webm"},
		{"ogg", []byte{'O', 'g', 'g', 'S', 0}, "audio/ogg"},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			got, err := normalizeAudio(test.data, "application/octet-stream")
			if err != nil {
				t.Fatal(err)
			}
			if got.MIME != test.mime {
				t.Fatalf("mime=%q want=%q", got.MIME, test.mime)
			}
		})
	}
	got, err := normalizeAudio(
		[]byte{0, 0, 0, 20, 'f', 't', 'y', 'p', 'M', '4', 'A', ' '},
		"video/mp4",
	)
	if err != nil {
		t.Fatal(err)
	}
	if got.MIME != "audio/mp4" {
		t.Fatalf("mime=%q", got.MIME)
	}
	if _, err := normalizeAudio(
		[]byte{0x1a, 0x45, 0xdf, 0xa3, 0},
		"video/webm",
	); err != nil {
		t.Fatal(err)
	}
}

func TestParseFFprobeMediaRequiresAudioAndDuration(t *testing.T) {
	duration, err := parseFFprobeMedia(
		[]byte(`{"streams":[{"codec_type":"audio","duration":"6.250"}],"format":{"duration":"6.300"}}`),
		true,
	)
	if err != nil {
		t.Fatal(err)
	}
	if duration != 6_300 {
		t.Fatalf("duration=%d", duration)
	}
	if _, err := parseFFprobeMedia([]byte(`{"streams":[],"format":{"duration":"6"}}`), true); !errors.Is(err, errInvalidAudio) {
		t.Fatalf("missing stream error=%v", err)
	}
	if _, err := parseFFprobeMedia(
		[]byte(`{"streams":[{"codec_type":"audio","duration":"N/A"}],"format":{"duration":"N/A"}}`),
		true,
	); !errors.Is(err, errInvalidAudio) {
		t.Fatalf("missing duration error=%v", err)
	}
}

func TestNonWAVProbeReportsMissingFFprobe(t *testing.T) {
	t.Setenv("PATH", t.TempDir())
	_, err := probeNonWAVAudio(
		context.Background(),
		[]byte{'I', 'D', '3', 4, 0, 0},
		audioType{MIME: "audio/mpeg", Extension: ".mp3"},
		true,
	)
	if !errors.Is(err, errFFprobeUnavailable) {
		t.Fatalf("error=%v", err)
	}
}

func TestProbeNonWAVAudioAcceptsWebMOnInstalledFFprobe(t *testing.T) {
	if _, err := exec.LookPath("ffprobe"); err != nil {
		t.Skip("ffprobe not installed")
	}
	if _, err := exec.LookPath("ffmpeg"); err != nil {
		t.Skip("ffmpeg not installed")
	}
	dir := t.TempDir()
	path := filepath.Join(dir, "sample.webm")
	command := exec.Command(
		"ffmpeg",
		"-y",
		"-f", "lavfi",
		"-i", "sine=frequency=440:duration=8",
		"-c:a", "libopus",
		"-f", "webm",
		path,
	)
	if out, err := command.CombinedOutput(); err != nil {
		t.Fatalf("ffmpeg: %v\n%s", err, out)
	}
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	duration, err := probeNonWAVAudio(context.Background(), data, audioType{MIME: "audio/webm", Extension: ".webm"}, true)
	if err != nil {
		t.Fatalf("probe: %v", err)
	}
	if duration < 7_500 || duration > 8_500 {
		t.Fatalf("duration=%d", duration)
	}
}

func TestEstimateDurationDecodesOnlyPastTheSampleLimit(t *testing.T) {
	if _, err := exec.LookPath("ffprobe"); err != nil {
		t.Skip("ffprobe not installed")
	}
	if _, err := exec.LookPath("ffmpeg"); err != nil {
		t.Skip("ffmpeg not installed")
	}
	path := filepath.Join(t.TempDir(), "long.webm")
	command := exec.Command(
		"ffmpeg",
		"-y",
		"-f", "lavfi",
		"-i", "sine=frequency=440:duration=120",
		"-c:a", "libopus",
		"-f", "webm",
		path,
	)
	if out, err := command.CombinedOutput(); err != nil {
		t.Fatalf("ffmpeg: %v\n%s", err, out)
	}
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	duration, err := estimateAudioDurationMS(context.Background(), data, audioType{MIME: "audio/webm", Extension: ".webm"})
	if err != nil {
		t.Fatalf("estimate: %v", err)
	}
	// Two minutes of audio still reads as too long, but only the first
	// estimateDecodeSeconds of it is decoded.
	if duration <= maxSampleDurationMS || duration > estimateDecodeSeconds*1_000+500 {
		t.Fatalf("duration=%d", duration)
	}
}
