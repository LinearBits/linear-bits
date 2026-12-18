package resumekit

import (
	"archive/zip"
	"bytes"
	"errors"
	"strings"
	"testing"
)

func buildTestArchive(t *testing.T, entryName string, xmlPayload string) []byte {
	t.Helper()
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	w, err := zw.Create(entryName)
	if err != nil {
		t.Fatalf("zip create %s: %v", entryName, err)
	}
	if _, err := w.Write([]byte(xmlPayload)); err != nil {
		t.Fatalf("zip write %s: %v", entryName, err)
	}
	if err := zw.Close(); err != nil {
		t.Fatalf("zip close: %v", err)
	}
	return buf.Bytes()
}

func TestExtractFallbackTextRejectsOversizedDOCXAndODTEntries(t *testing.T) {
	// Valid small DOCX and ODT still extract cleanly.
	validDOCX := buildTestArchive(t, "word/document.xml", `<w:document><w:body><w:p>Jane Doe — Principal Engineer building distributed Go systems.</w:p></w:body></w:document>`)
	if txt, err := ExtractFallbackText("resume.docx", validDOCX); err != nil || !strings.Contains(txt, "Jane Doe") {
		t.Fatalf("expected valid docx extraction, got txt=%q err=%v", txt, err)
	}
	validODT := buildTestArchive(t, "content.xml", `<office:document-content><text:p>Jane Doe — Principal Engineer building distributed Go systems.</text:p></office:document-content>`)
	if txt, err := ExtractFallbackText("resume.odt", validODT); err != nil || !strings.Contains(txt, "Jane Doe") {
		t.Fatalf("expected valid odt extraction, got txt=%q err=%v", txt, err)
	}

	// Oversized XML payload (> 8 MiB) with multi-byte UTF-8 crossing the 8 MiB boundary must return ErrOversizedDocument.
	prefix := "<w:p>Jane Doe Senior Software Engineer "
	oversizedBody := prefix + strings.Repeat("é", (maxDOCXDocumentXMLBytes-len(prefix))/2+16) + "</w:p>"
	if len(oversizedBody) <= maxDOCXDocumentXMLBytes {
		t.Fatalf("test setup: oversizedBody len=%d <= %d", len(oversizedBody), maxDOCXDocumentXMLBytes)
	}

	oversizedDOCX := buildTestArchive(t, "word/document.xml", oversizedBody)
	if txt, err := ExtractFallbackText("resume.docx", oversizedDOCX); !errors.Is(err, ErrOversizedDocument) || txt != "" {
		t.Fatalf("expected ErrOversizedDocument for oversized DOCX, got txt_len=%d err=%v", len(txt), err)
	}

	oversizedODT := buildTestArchive(t, "content.xml", oversizedBody)
	if txt, err := ExtractFallbackText("resume.odt", oversizedODT); !errors.Is(err, ErrOversizedDocument) || txt != "" {
		t.Fatalf("expected ErrOversizedDocument for oversized ODT, got txt_len=%d err=%v", len(txt), err)
	}

	// Extensionless PK zip archive sniffing must also refuse oversized entries rather than falling back to printable noise.
	if txt, err := ExtractFallbackText("resume", oversizedDOCX); !errors.Is(err, ErrOversizedDocument) || txt != "" {
		t.Fatalf("expected ErrOversizedDocument for extensionless oversized DOCX zip, got txt_len=%d err=%v", len(txt), err)
	}
}
