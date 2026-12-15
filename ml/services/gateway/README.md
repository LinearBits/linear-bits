# LinearBits Python gateway

The gateway mounts Pad and Resume by default. It exposes `/healthz` and
aggregates each enabled service at `/readyz`.

The Docker image installs the locked Pad and Resume dependencies. The release
stager packages committed source for the gateway. It excludes local model
artifacts.

For local use, install optional Hub, News, or Voice services with the
corresponding gateway extra and add the service name to
`LINEAR_ML_GATEWAY_SERVICES`. Install a development Voice fixture only when
testing audio operations.
