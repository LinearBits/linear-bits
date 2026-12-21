package voiceclone

import (
	"context"
	"log/slog"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/observability"
)

const (
	maxConcurrentVoiceProcesses = 2
	maxPendingVoiceProcesses    = 16
	voiceProcessTimeout         = 30 * time.Minute
	terminalUpdateTimeout       = 5 * time.Second
)

type backgroundProcessor struct {
	pending chan struct{}
	active  chan struct{}

	ctx    context.Context
	cancel context.CancelFunc
	mu     sync.Mutex
	closed bool
	wg     sync.WaitGroup
}

func newBackgroundProcessor(parent context.Context) *backgroundProcessor {
	if parent == nil {
		parent = context.Background()
	}
	ctx, cancel := context.WithCancel(parent)
	return &backgroundProcessor{
		pending: make(chan struct{}, maxPendingVoiceProcesses),
		active:  make(chan struct{}, maxConcurrentVoiceProcesses),
		ctx:     ctx,
		cancel:  cancel,
	}
}

func (p *backgroundProcessor) submit(
	run func(context.Context),
	onPanic func(context.Context, any),
) bool {
	if p == nil {
		return false
	}
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.closed {
		return false
	}
	select {
	case p.pending <- struct{}{}:
	default:
		return false
	}
	p.wg.Add(1)
	go func() {
		defer p.wg.Done()
		defer func() {
			<-p.pending
			if recovered := recover(); recovered != nil {
				slog.Error("voiceclone: background panic", "panic", recovered)
				observability.CapturePanic(recovered, map[string]string{
					"worker": "voiceclone.background",
					"source": "panic",
				})
				if onPanic != nil {
					runPanicHandler(onPanic, recovered)
				}
			}
		}()
		select {
		case p.active <- struct{}{}:
		case <-p.ctx.Done():
			// Still respect the active semaphore when unwinding cancelled jobs
			// so shutdown cannot launch all queued jobs simultaneously.
			p.active <- struct{}{}
		}
		defer func() { <-p.active }()
		if p.ctx.Err() != nil {
			run(p.ctx)
			return
		}
		ctx, cancel := context.WithTimeout(p.ctx, voiceProcessTimeout)
		defer cancel()
		run(ctx)
	}()
	return true
}

func (p *backgroundProcessor) Close() {
	if p == nil {
		return
	}
	p.mu.Lock()
	if !p.closed {
		p.closed = true
		p.cancel()
	}
	p.mu.Unlock()
	p.wg.Wait()
}

func runPanicHandler(handler func(context.Context, any), recovered any) {
	defer func() {
		if nested := recover(); nested != nil {
			slog.Error("voiceclone: panic callback failed", "panic", nested)
		}
	}()
	ctx, cancel := terminalUpdateContext()
	defer cancel()
	handler(ctx, recovered)
}

func terminalUpdateContext() (context.Context, context.CancelFunc) {
	return context.WithTimeout(context.Background(), terminalUpdateTimeout)
}
