package resumekit

import (
	"archive/zip"
	"bytes"
	"errors"
	"fmt"
	"html"
	"io"
	"math"
	"path/filepath"
	"regexp"
	"strings"
	"unicode/utf8"
)

const (
	maxDOCXDocumentXMLBytes = 8 << 20 // 8 MiB zip-bomb guard
	maxPDFStreams           = 256
)

// ErrOversizedDocument reports that an archive document XML entry exceeded the safety cap.
var ErrOversizedDocument = errors.New("document exceeds maximum allowed size")

var (
	emailRe = regexp.MustCompile(`(?i)\b[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}\b`)
	phoneRe = regexp.MustCompile(`(?:\+\d{1,3}[\s\-.]*)?(?:\(?\d{2,4}\)?[\s\-.]+\d{3}[\s\-.]+\d{4}|\(?\d{3}\)?[\s\-.]+\d{3}[\s\-.]+\d{4})`)
	urlRe   = regexp.MustCompile(`(?i)\b(?:https?://|www\.)[^\s<>"']+|(?:linkedin|github|gitlab)\.com/[^\s<>"']+`)
	// Role — Company | dates  OR  Company — Role | dates
	expHeaderRe  = regexp.MustCompile(`(?i)^(.{2,80}?)(?:\s*—\s*|\s*--\s*|\s+[-–]\s+|\s+@\s+|\s*\|\s*)(.{2,80}?)(?:\s*[|·•]\s*(.+))?$`)
	dateRangeRe  = regexp.MustCompile(`(?i)\b((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{4}|\d{4})\s*(?:[-–—]+|to)\s*((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{4}|\d{4}|present|current|now)\b`)
	yearRangeRe  = regexp.MustCompile(`^\d{4}\s*[-–—]\s*\d{4}$`)
	cityStateRe  = regexp.MustCompile(`\b([A-Z][a-zA-Z .'-]{1,28},\s*(?:[A-Z]{2}|[A-Z][a-zA-Z ]{2,20})|Remote)\b`)
	rtfCtrlRe    = regexp.MustCompile(`\\[a-zA-Z]+-?\d* ?|\{|\}`)
	rtfBreakRe   = regexp.MustCompile(`\\(?:par|line)\b ?`)
	rtfTabRe     = regexp.MustCompile(`\\tab\b ?`)
	multiSpaceRe = regexp.MustCompile(`[ \t]{2,}`)
)

// ExtractFallbackText extracts plain text from PDF, DOCX, ODT, RTF, HTML, Markdown, or TXT bytes
// when the Python extraction service is unreachable. Output that reads as
// binary noise rather than words is refused, so a parser never fills a
// résumé with font tables or glyph ids.
func ExtractFallbackText(filename string, data []byte) (string, error) {
	text, err := extractFallbackText(filename, data)
	if err != nil {
		return "", err
	}
	if !looksLikeReadableText(text) {
		return "", fmt.Errorf("%w in %s (it may be a scan, an image, or use an unsupported font encoding)", ErrUnreadableDocument, filepath.Base(filename))
	}
	return text, nil
}

func extractFallbackText(filename string, data []byte) (string, error) {
	if len(data) == 0 {
		return "", fmt.Errorf("empty file")
	}

	ext := strings.ToLower(filepath.Ext(filename))
	switch ext {
	case ".docx":
		return extractDOCXText(data)
	case ".odt":
		return extractODTText(data)
	case ".pdf":
		return extractPDFText(data)
	case ".html", ".htm":
		return strings.TrimSpace(stripXMLText(string(data))), nil
	case ".rtf":
		return extractRTFText(string(data)), nil
	case ".txt", ".md", ".markdown":
		if !utf8.Valid(data) {
			return extractPrintableText(data), nil
		}
		return strings.TrimSpace(string(data)), nil
	default:
		if bytes.HasPrefix(bytes.TrimSpace(data), []byte("%PDF-")) {
			return extractPDFText(data)
		}
		if bytes.HasPrefix(data, []byte("PK\x03\x04")) {
			if txt, err := extractDOCXText(data); err == nil && txt != "" {
				return txt, nil
			} else if errors.Is(err, ErrOversizedDocument) {
				return "", err
			}
			if txt, err := extractODTText(data); err == nil && txt != "" {
				return txt, nil
			} else if errors.Is(err, ErrOversizedDocument) {
				return "", err
			}
		}
		txt := extractPrintableText(data)
		if txt == "" {
			return "", fmt.Errorf("unsupported or empty file content")
		}
		return txt, nil
	}
}

func extractDOCXText(data []byte) (string, error) {
	zr, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		return "", fmt.Errorf("invalid docx zip: %w", err)
	}
	var docXML []byte
	for _, f := range zr.File {
		if f.Name == "word/document.xml" {
			rc, err := f.Open()
			if err != nil {
				return "", err
			}
			docXML, err = io.ReadAll(io.LimitReader(rc, maxDOCXDocumentXMLBytes+1))
			_ = rc.Close()
			if err != nil {
				return "", err
			}
			if len(docXML) > maxDOCXDocumentXMLBytes {
				return "", fmt.Errorf("%w: docx word/document.xml exceeds %d bytes", ErrOversizedDocument, maxDOCXDocumentXMLBytes)
			}
			break
		}
	}
	if len(docXML) == 0 {
		return "", fmt.Errorf("docx missing word/document.xml")
	}
	out := strings.TrimSpace(stripXMLText(string(docXML)))
	if out == "" {
		return "", fmt.Errorf("no text extracted from docx")
	}
	return out, nil
}

func extractODTText(data []byte) (string, error) {
	zr, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		return "", fmt.Errorf("invalid odt zip: %w", err)
	}
	var contentXML []byte
	for _, f := range zr.File {
		if f.Name == "content.xml" {
			rc, err := f.Open()
			if err != nil {
				return "", err
			}
			contentXML, err = io.ReadAll(io.LimitReader(rc, maxDOCXDocumentXMLBytes+1))
			_ = rc.Close()
			if err != nil {
				return "", err
			}
			if len(contentXML) > maxDOCXDocumentXMLBytes {
				return "", fmt.Errorf("%w: odt content.xml exceeds %d bytes", ErrOversizedDocument, maxDOCXDocumentXMLBytes)
			}
			break
		}
	}
	if len(contentXML) == 0 {
		return "", fmt.Errorf("odt missing content.xml")
	}
	out := strings.TrimSpace(stripXMLText(string(contentXML)))
	if out == "" {
		return "", fmt.Errorf("no text extracted from odt")
	}
	return out, nil
}

func extractRTFText(s string) string {
	// Whole control words only: a plain prefix replace turned \pard (in nearly
	// every RTF paragraph) into a newline plus a stray "d", and \tabs into "s".
	s = rtfBreakRe.ReplaceAllString(s, "\n")
	s = rtfTabRe.ReplaceAllString(s, " ")
	cleaned := rtfCtrlRe.ReplaceAllString(s, " ")
	var lines []string
	for _, line := range strings.Split(cleaned, "\n") {
		line = strings.Join(strings.Fields(line), " ")
		if line != "" {
			lines = append(lines, line)
		}
	}
	return strings.Join(lines, "\n")
}

func stripXMLText(s string) string {
	var text strings.Builder
	var tag strings.Builder
	inTag := false
	for _, r := range s {
		switch {
		case r == '<':
			inTag = true
			tag.Reset()
		case r == '>' && inTag:
			inTag = false
			name := strings.TrimSuffix(strings.TrimSpace(tag.String()), "/")
			if i := strings.IndexAny(name, " \t\r\n"); i >= 0 {
				name = name[:i]
			}
			switch strings.ToLower(name) {
			case "w:br", "/w:p", "/w:tr", "text:p", "/text:p", "text:h", "/text:h", "br", "/p", "/div", "/li", "/tr":
				text.WriteByte('\n')
			default:
				text.WriteByte(' ')
			}
		case inTag:
			tag.WriteRune(r)
		default:
			text.WriteRune(r)
		}
	}

	var out strings.Builder
	for _, line := range strings.Split(html.UnescapeString(text.String()), "\n") {
		line = strings.Join(strings.Fields(line), " ")
		if line == "" {
			continue
		}
		if out.Len() > 0 {
			out.WriteByte('\n')
		}
		out.WriteString(line)
	}
	return out.String()
}

func extractPrintableText(data []byte) string {
	var buf bytes.Buffer
	for _, b := range data {
		if (b >= 32 && b <= 126) || b == '\n' || b == '\t' || b == '\r' {
			buf.WriteByte(b)
		} else if b == 0 {
			buf.WriteByte(' ')
		}
	}
	cleaned := multiSpaceRe.ReplaceAllString(buf.String(), " ")
	return strings.TrimSpace(cleaned)
}

// ParseLocalHeuristics extracts structured resume fields and diagnostics using deterministic section/entity heuristics.
func ParseLocalHeuristics(rawText string) (*ResumeMapping, map[string]any) {
	text := strings.ReplaceAll(rawText, "\r\n", "\n")
	text = strings.TrimSpace(text)
	header := contactHeaderRegion(text)

	contact := ContactInfo{
		Name:     pickContactName(text),
		Email:    firstMatch(emailRe, header),
		Phone:    extractPhone(header),
		Location: firstMatch(cityStateRe, header),
		Links:    uniqueNonEmpty(urlRe.FindAllString(header, 8)),
	}
	if contact.Email == "" {
		contact.Email = firstMatch(emailRe, text)
	}
	if contact.Phone == "" {
		contact.Phone = extractPhone(text)
	}
	if contact.Location == "" {
		contact.Location = firstMatch(cityStateRe, text)
	}
	if len(contact.Links) == 0 {
		contact.Links = uniqueNonEmpty(urlRe.FindAllString(text, 8))
	}

	sections, recognizedSections := splitResumeSections(text)
	summary := strings.TrimSpace(sections["summary"])
	if summary == "" {
		summary = fallbackSummary(text, contact.Name)
	}

	headline := pickHeadline(header, contact.Name)
	skills := parseSkillsSection(sections["skills"], text)
	experience := parseExperienceSection(sections["experience"])
	projects := parseProjectsSection(sections["projects"])
	education := parseEducationSection(sections["education"])
	certifications := parseListSection(sections["certifications"])

	mapping := &ResumeMapping{
		Contact:        contact,
		Headline:       headline,
		Summary:        summary,
		Skills:         skills,
		Experience:     experience,
		Education:      education,
		Projects:       projects,
		Certifications: certifications,
	}

	var missingFields []string
	if mapping.Contact.Name == "" {
		missingFields = append(missingFields, "name")
	}
	if mapping.Contact.Email == "" {
		missingFields = append(missingFields, "email")
	}
	if mapping.Contact.Phone == "" {
		missingFields = append(missingFields, "phone")
	}
	if len(mapping.Experience) == 0 {
		missingFields = append(missingFields, "experience")
	}
	if len(mapping.Skills) == 0 {
		missingFields = append(missingFields, "skills")
	}
	if len(mapping.Education) == 0 {
		missingFields = append(missingFields, "education")
	}

	presentCount := 6 - len(missingFields)
	confidence := math.Round((0.45+float64(presentCount)*0.08)*100) / 100
	if confidence > 0.94 {
		confidence = 0.94
	}

	diagnostics := map[string]any{
		"confidence":         confidence,
		"recognizedSections": recognizedSections,
		"missingFields":      missingFields,
		"warnings":           []string{},
	}

	return mapping, diagnostics
}

func contactHeaderRegion(text string) string {
	var lines []string
	for _, line := range strings.Split(text, "\n") {
		line = strings.TrimSpace(line)
		if line == "" {
			continue
		}
		if _, ok := classifySectionHeader(line); ok && len(lines) > 0 {
			break
		}
		lines = append(lines, line)
		if len(lines) >= 10 {
			break
		}
	}
	return strings.Join(lines, "\n")
}

func pickContactName(text string) string {
	for _, line := range strings.Split(text, "\n") {
		line = strings.TrimSpace(line)
		if line == "" {
			continue
		}
		if _, ok := classifySectionHeader(line); ok {
			continue
		}
		if emailRe.MatchString(line) || extractPhone(line) != "" || urlRe.MatchString(line) {
			continue
		}
		words := strings.Fields(line)
		if len(words) >= 2 && len(words) <= 5 && len([]rune(line)) <= 55 && !strings.ContainsAny(line, ":;{}[]()0123456789|_/") {
			return line
		}
	}
	return ""
}

func pickHeadline(header, name string) string {
	for _, line := range strings.Split(header, "\n") {
		line = strings.TrimSpace(line)
		if line == "" || line == name {
			continue
		}
		if emailRe.MatchString(line) || extractPhone(line) != "" || urlRe.MatchString(line) {
			continue
		}
		if looksLikeRole(line) && len([]rune(line)) <= 80 {
			return line
		}
	}
	return ""
}

func fallbackSummary(text, name string) string {
	var lines []string
	for _, line := range strings.Split(text, "\n") {
		line = strings.TrimSpace(line)
		if line == "" || line == name {
			continue
		}
		if _, ok := classifySectionHeader(line); ok {
			if len(lines) > 0 {
				break
			}
			continue
		}
		if emailRe.MatchString(line) || extractPhone(line) != "" || urlRe.MatchString(line) {
			continue
		}
		if len(strings.Fields(line)) >= 8 {
			lines = append(lines, line)
		}
		if len(lines) >= 3 {
			break
		}
	}
	return strings.Join(lines, " ")
}
