package observability

import (
	"context"
	"log/slog"
	"net/url"
	"runtime"
	"strings"
	"time"

	"go.opentelemetry.io/contrib/bridges/otelslog"
	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/attribute"
	"go.opentelemetry.io/otel/exporters/otlp/otlplog/otlploghttp"
	"go.opentelemetry.io/otel/exporters/otlp/otlpmetric/otlpmetrichttp"
	"go.opentelemetry.io/otel/metric"
	sdklog "go.opentelemetry.io/otel/sdk/log"
	sdkmetric "go.opentelemetry.io/otel/sdk/metric"
	"go.opentelemetry.io/otel/sdk/resource"
	semconv "go.opentelemetry.io/otel/semconv/v1.26.0"

	"github.com/LinearBits/linear-bits/internal/platform/config"
)

// OTelRuntime holds optional OTLP HTTP log and metric exporters (e.g.
// VictoriaLogs /insert/opentelemetry/v1/logs and VictoriaMetrics
// /opentelemetry/v1/metrics). Zero value is a safe no-op.
type OTelRuntime struct {
	LogHandler slog.Handler
	shutdowns  []func(context.Context) error
}

// Shutdown flushes and shuts down every configured OTel provider.
func (o *OTelRuntime) Shutdown(ctx context.Context) {
	if o == nil {
		return
	}
	for _, fn := range o.shutdowns {
		if fn != nil {
			_ = fn(ctx)
		}
	}
}

// InitOTel initializes optional OTLP HTTP log and metric export from cfg.
// Leaving endpoints empty returns a no-op runtime without network calls.
func InitOTel(ctx context.Context, cfg config.OTel) (*OTelRuntime, error) {
	out := &OTelRuntime{}
	if strings.TrimSpace(cfg.LogsEndpoint) == "" && strings.TrimSpace(cfg.MetricsEndpoint) == "" {
		return out, nil
	}

	attrs := []attribute.KeyValue{semconv.ServiceName(cfg.ServiceName)}
	if cfg.Environment != "" {
		attrs = append(attrs, semconv.DeploymentEnvironment(cfg.Environment))
	}
	res, err := resource.New(ctx, resource.WithAttributes(attrs...))
	if err != nil {
		return out, err
	}

	if ep := strings.TrimSpace(cfg.LogsEndpoint); ep != "" {
		u, err := url.Parse(ep)
		if err != nil {
			return out, err
		}
		opts := []otlploghttp.Option{otlploghttp.WithEndpointURL(ep)}
		if u.Scheme == "http" {
			opts = append(opts, otlploghttp.WithInsecure())
		}
		exp, err := otlploghttp.New(ctx, opts...)
		if err != nil {
			return out, err
		}
		lp := sdklog.NewLoggerProvider(
			sdklog.WithProcessor(sdklog.NewBatchProcessor(exp)),
			sdklog.WithResource(res),
		)
		out.LogHandler = otelslog.NewHandler(cfg.ServiceName, otelslog.WithLoggerProvider(lp))
		out.shutdowns = append(out.shutdowns, lp.Shutdown)
	}

	if ep := strings.TrimSpace(cfg.MetricsEndpoint); ep != "" {
		u, err := url.Parse(ep)
		if err != nil {
			out.Shutdown(ctx)
			return out, err
		}
		opts := []otlpmetrichttp.Option{otlpmetrichttp.WithEndpointURL(ep)}
		if u.Scheme == "http" {
			opts = append(opts, otlpmetrichttp.WithInsecure())
		}
		exp, err := otlpmetrichttp.New(ctx, opts...)
		if err != nil {
			out.Shutdown(ctx)
			return out, err
		}
		mp := sdkmetric.NewMeterProvider(
			sdkmetric.WithReader(sdkmetric.NewPeriodicReader(exp, sdkmetric.WithInterval(30*time.Second))),
			sdkmetric.WithResource(res),
		)
		otel.SetMeterProvider(mp)
		registerRuntimeMetrics(mp.Meter(cfg.ServiceName))
		out.shutdowns = append(out.shutdowns, mp.Shutdown)
	}

	return out, nil
}

func registerRuntimeMetrics(meter metric.Meter) {
	started := time.Now()
	goroutines, err1 := meter.Int64ObservableGauge("linearbits.runtime.goroutines")
	memAlloc, err2 := meter.Int64ObservableGauge("linearbits.runtime.mem_alloc_bytes")
	memSys, err3 := meter.Int64ObservableGauge("linearbits.runtime.mem_sys_bytes")
	uptime, err4 := meter.Float64ObservableGauge("linearbits.process.uptime_seconds")
	if err1 != nil || err2 != nil || err3 != nil || err4 != nil {
		return
	}
	_, _ = meter.RegisterCallback(func(_ context.Context, obs metric.Observer) error {
		var ms runtime.MemStats
		runtime.ReadMemStats(&ms)
		obs.ObserveInt64(goroutines, int64(runtime.NumGoroutine()))
		obs.ObserveInt64(memAlloc, int64(ms.Alloc))
		obs.ObserveInt64(memSys, int64(ms.Sys))
		obs.ObserveFloat64(uptime, time.Since(started).Seconds())
		return nil
	}, goroutines, memAlloc, memSys, uptime)
}
