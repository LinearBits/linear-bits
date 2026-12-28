package main

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"regexp"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/internal/platform/config"
)

type routeMap struct {
	RouteCount int          `json:"routeCount"`
	Routes     []routeEntry `json:"routes"`
}

type routeEntry struct {
	Method  string `json:"method"`
	Pattern string `json:"pattern"`
	Source  string `json:"source"`
}

type missingRoute struct {
	Method         string `json:"method"`
	Pattern        string `json:"pattern"`
	MatchedPattern string `json:"matchedPattern"`
}

type result struct {
	ExpectedRoutes   int            `json:"expectedRoutes"`
	CheckedRoutes    int            `json:"checkedRoutes"`
	ActiveRoutes     int            `json:"activeRoutes"`
	TransportRoutes  int            `json:"transportRoutes"`
	MissingRoutes    []missingRoute `json:"missingRoutes"`
	CheckedAt        string         `json:"checkedAt"`
	CompositionValid bool           `json:"compositionValid"`
}

var pathVariable = regexp.MustCompile(`\{[^}]+\}`)

func main() {
	if len(os.Args) != 3 {
		fatal(fmt.Errorf("usage: route-mount-check ROUTE_MAP OUTPUT_JSON"))
	}
	//nolint:gosec // G703: CLI tool input path from os.Args.
	encoded, err := os.ReadFile(os.Args[1])
	if err != nil {
		fatal(err)
	}
	var manifest routeMap
	if err := json.Unmarshal(encoded, &manifest); err != nil {
		fatal(err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	service, err := app.Open(ctx, config.Load())
	if err != nil {
		fatal(fmt.Errorf("open service: %w", err))
	}
	if service == nil || !service.Enabled() {
		fatal(fmt.Errorf("service persistence is not enabled"))
	}
	defer service.Close()

	mux := http.NewServeMux()
	service.Register(mux)
	checked, active, transport := 0, 0, 0
	missing := make([]missingRoute, 0)
	for _, route := range manifest.Routes {
		if strings.HasPrefix(route.Source, "internal/transport/http/") {
			transport++
			continue
		}
		checked++
		path := pathVariable.ReplaceAllStringFunc(route.Pattern, func(variable string) string {
			if strings.HasSuffix(variable, "...}") {
				return "mount/probe"
			}
			return "mount-probe"
		})
		request := httptest.NewRequestWithContext(ctx, route.Method, "http://local.invalid"+path, nil)
		_, matched := mux.Handler(request)
		expected := route.Method + " " + route.Pattern
		if matched == expected {
			active++
			continue
		}
		missing = append(missing, missingRoute{Method: route.Method, Pattern: route.Pattern, MatchedPattern: matched})
	}
	output := result{
		ExpectedRoutes: manifest.RouteCount, CheckedRoutes: checked, ActiveRoutes: active,
		TransportRoutes: transport, MissingRoutes: missing, CheckedAt: time.Now().UTC().Format(time.RFC3339Nano),
		CompositionValid: active == checked && checked+transport == manifest.RouteCount,
	}
	resultBytes, err := json.MarshalIndent(output, "", "  ")
	if err != nil {
		fatal(err)
	}
	//nolint:gosec // G703: CLI tool output path from os.Args.
	if err := os.WriteFile(os.Args[2], append(resultBytes, '\n'), 0o600); err != nil {
		fatal(err)
	}
	if !output.CompositionValid {
		fatal(fmt.Errorf("runtime route composition missing %d of %d service routes", checked-active, checked))
	}
	fmt.Printf("runtime route composition active: %d service routes + %d transport routes\n", active, transport)
}

func fatal(err error) {
	fmt.Fprintln(os.Stderr, err)
	os.Exit(1)
}
