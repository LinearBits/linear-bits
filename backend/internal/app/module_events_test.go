package app

import (
	"context"
	"sync/atomic"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
)

// A module subscribes from its factory and receives core events through
// ModuleDeps.Events; Service.Close drains the bus before closing modules.
func TestModuleFactorySubscribesThroughModuleDeps(t *testing.T) {
	swapModuleRegistry(t)

	var solved atomic.Int32
	RegisterModuleFactory("streaks", func(deps ModuleDeps) (Module, error) {
		domainevents.Subscribe(deps.Events, domainevents.ProblemVerified, "streaks",
			func(context.Context, domainevents.Event[domainevents.ProblemVerifiedPayload]) { solved.Add(1) })
		return &stubModule{name: "streaks"}, nil
	})

	bus := domainevents.New(domainevents.Options{})
	mods, err := buildRegisteredModules(ModuleDeps{Events: bus}, nil)
	if err != nil {
		t.Fatal(err)
	}
	svc := &Service{modules: mods, events: bus}

	domainevents.Publish(bus, domainevents.ProblemVerified, "p1", domainevents.ProblemVerifiedPayload{ProblemID: "two-sum"})
	svc.Close()

	if solved.Load() != 1 {
		t.Fatalf("module received %d events, want 1 delivered before Close returned", solved.Load())
	}
	if !mods[0].(*stubModule).closed {
		t.Fatal("module was not closed")
	}
	domainevents.Publish(bus, domainevents.ProblemVerified, "p1", domainevents.ProblemVerifiedPayload{})
	bus.Wait()
	if solved.Load() != 1 {
		t.Fatal("a closed service must not deliver more events")
	}
}

func TestNilEventBusIgnoresModuleSubscriptions(t *testing.T) {
	deps := ModuleDeps{}
	domainevents.Subscribe(deps.Events, domainevents.AccountCreated, "x",
		func(context.Context, domainevents.Event[domainevents.AccountCreatedPayload]) {})
}
