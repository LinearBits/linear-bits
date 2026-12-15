# Python service hub

The Hub provides a service catalog, fleet overview, readiness probes, and
Prometheus metrics. Run `make -C ml hub-serve` from the repository root.

Set `LINEAR_ML_HUB__API_KEY` for production access. Browser users can enter the
shared key in the operator console. Each service URL is configurable in the Hub
registry.

The former model-zoo, training inventory, and training status routes return
HTTP 410. Discovery and catalog endpoints remain available.
