# Piston code execution engine — wraps the upstream image so it has a
# healthcheck for the Linode host or docker compose.
#
# IMPORTANT: Piston's isolate-based sandbox needs `--privileged` (cgroups,
# seccomp) to run untrusted code. Railway does not grant privileged containers
# (confirmed with Railway support, 2026 — no ETA before their VM-based runtime
# ships), so this image cannot execute code when deployed there today. It is
# kept here for self-hosting on a VPS or any Docker host that allows
# privileged containers. The learning-hub reaches it through its bounded
# same-origin proxy — see linear-services/piston/README.md.
FROM ghcr.io/engineer-man/piston@sha256:2f66b7456189c4d713aa986d98eccd0b6ee16d26c7ec5f21b30e942756fd127a

EXPOSE 2000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -q -T 3 -O /dev/null http://127.0.0.1:2000/api/v2/runtimes || exit 1
