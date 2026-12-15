package resumekit

// MaxPDFStreams exposes the PDF stream cap for boundary tests.
const MaxPDFStreams = maxPDFStreams

// ExtractPDFText exposes the raw PDF text extractor for handler tests.
func ExtractPDFText(data []byte) (string, error) {
	return extractPDFText(data)
}

// Truncate exposes the text truncation helper for handler tests.
func Truncate(s string, max int) string {
	return truncate(s, max)
}
