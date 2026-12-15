package company

import (
	"strings"
	"unicode"
)

// sanitizeTopic turns control characters into spaces and collapses whitespace,
// so a topic cannot inject headers into the alert subject and carries no NUL
// for the lead's text column to refuse.
func sanitizeTopic(topic string) string {
	topic = strings.Map(func(r rune) rune {
		if unicode.IsControl(r) {
			return ' '
		}
		return r
	}, topic)
	topic = strings.Join(strings.Fields(topic), " ")
	topic = strings.TrimSpace(topic)
	if topic == "" {
		return "general"
	}
	return topic
}

// sanitizeName turns control characters (CR/LF and the rest) into spaces and
// collapses whitespace, so a name cannot start new lines in the operator alert
// that look like its Email or Topic fields.
func sanitizeName(name string) string {
	name = strings.Map(func(r rune) rune {
		if unicode.IsControl(r) {
			return ' '
		}
		return r
	}, name)
	return strings.Join(strings.Fields(name), " ")
}
