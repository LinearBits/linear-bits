package content

import (
	"context"
	"testing"
)

func TestFreeLanguagesStayPythonWhileTheFirstReadIsInFlight(t *testing.T) {
	h := NewHandler(nil, nil)
	started, release := make(chan struct{}), make(chan struct{})
	WithFreeSolutionLanguages(func(context.Context) []string {
		close(started)
		<-release
		return []string{"python", "java"}
	})(h)
	done := make(chan bool)
	go func() { done <- h.IsFreeLanguage(context.Background(), "java") }()
	<-started
	if h.IsFreeLanguage(context.Background(), "go") || h.IsFreeLanguage(context.Background(), "java") {
		t.Error("a Pro language was free before the first read answered")
	}
	if !h.IsFreeLanguage(context.Background(), "python") {
		t.Error("Python must stay free while the first read is in flight")
	}
	close(release)
	if !<-done {
		t.Error("the configured language must be free once the read answers")
	}
}

func TestFreeLanguagesFallBackToPythonWhenTheSourceIsEmpty(t *testing.T) {
	h := NewHandler(nil, nil, WithFreeSolutionLanguages(func(context.Context) []string { return nil }))
	if h.IsFreeLanguage(context.Background(), "go") || !h.IsFreeLanguage(context.Background(), "python") {
		t.Error("an empty configuration must leave only Python free")
	}
}
