"""Open a scoped Railway Postgres tunnel for the existing snapshot gate."""

import json
import os
from pathlib import Path
import selectors
import signal
import subprocess
import sys
import time
from urllib.parse import parse_qsl, unquote, urlencode, urlsplit


class SnapshotConnectionError(RuntimeError):
    pass


def scoped_variables(scope, service, env):
    try:
        result = subprocess.run(
            ["railway", "variables", "list", *scope, "--service", service, "--json"],
            env=env,
            stdin=subprocess.DEVNULL,
            capture_output=True,
            check=True,
            timeout=60,
        )
        variables = json.loads(result.stdout)
        if not isinstance(variables, dict):
            raise ValueError
        return variables
    except (OSError, subprocess.SubprocessError, ValueError):
        raise SnapshotConnectionError("Could not resolve the scoped Railway database settings.") from None


def postgres_url(value):
    try:
        url = urlsplit(value)
        if (
            url.scheme not in {"postgres", "postgresql"} or not url.hostname
            or not url.username or not url.password or not url.path[1:]
            or url.port == 0 or url.fragment
        ):
            raise ValueError
        return url
    except (AttributeError, TypeError, ValueError):
        raise SnapshotConnectionError("A scoped Railway service has an invalid PostgreSQL URL.") from None


def database_identity(url):
    return unquote(url.path[1:]), unquote(url.username or "")


def wait_for_tunnel(process):
    deadline = time.monotonic() + 60
    buffer = b""
    with selectors.DefaultSelector() as selector:
        selector.register(process.stdout, selectors.EVENT_READ)
        while time.monotonic() < deadline:
            if not selector.select(max(0, deadline - time.monotonic())):
                break
            chunk = os.read(process.stdout.fileno(), 4096)
            if not chunk:
                break
            lines = (buffer + chunk).split(b"\n")
            buffer = lines.pop()
            if len(buffer) > 16384:
                break
            for line in lines:
                label, _, value = line.strip().partition(b":")
                if label == b"URL":
                    try:
                        return postgres_url(value.strip().decode("utf-8"))
                    except UnicodeDecodeError:
                        raise SnapshotConnectionError("Railway printed an invalid tunnel URL.") from None
    raise SnapshotConnectionError(
        "The scoped Railway tunnel did not become ready. Check CLI access and your registered SSH key."
    )


def stop_group(process, initial_signal):
    try:
        os.killpg(process.pid, initial_signal)
    except ProcessLookupError:
        process.wait()
        return
    # The shell can exit before its scratch cleanup child. Keep the tunnel
    # alive until every local database client has finished cleanup.
    deadline = time.monotonic() + 20
    while time.monotonic() < deadline:
        process.poll()
        try:
            os.killpg(process.pid, 0)
        except ProcessLookupError:
            return
        time.sleep(0.05)
    try:
        os.killpg(process.pid, signal.SIGKILL)
    except ProcessLookupError:
        pass
    process.wait()


def run_snapshot(root, scope, database_service, app_service):
    env = {
        name: value for name, value in os.environ.items()
        if not name.startswith("PG") and name not in {"BACKUP_DATABASE_URL", "DATABASE_URL"}
    }
    env["NO_COLOR"] = "1"
    database = postgres_url(scoped_variables(scope, database_service, env).get("DATABASE_URL"))
    app_settings = scoped_variables(scope, app_service, env)
    app = postgres_url(app_settings.get("DATABASE_URL"))
    owner = postgres_url(app_settings.get("OWNER_DATABASE_URL") or app_settings.get("DATABASE_URL"))
    endpoint = (database.hostname, database.port or 5432)
    if (
        not database.hostname.endswith(".railway.internal")
        or endpoint != (app.hostname, app.port or 5432)
        or endpoint != (owner.hostname, owner.port or 5432)
        or database_identity(app)[0] != database_identity(owner)[0]
    ):
        raise SnapshotConnectionError("The app and owner URLs must select the same scoped private database.")

    # Railway prints the service's default database credentials, which may differ
    # from the app owner's credentials. Keep all tunnel output private.
    tunnel = subprocess.Popen(
        ["railway", "connect", *scope, "--ssh", "--tunnel-only", "--", database_service],
        env=env,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        start_new_session=True,
    )
    try:
        address = wait_for_tunnel(tunnel)
        if (
            address.hostname != "127.0.0.1" or address.port is None
            or database_identity(address) != database_identity(database)
        ):
            raise SnapshotConnectionError("Railway returned a tunnel outside the scoped Postgres service.")
        query = parse_qsl(owner.query, keep_blank_values=True)
        if not any(name == "connect_timeout" for name, _ in query):
            query.append(("connect_timeout", "10"))
        userinfo, _, _ = owner.netloc.rpartition("@")
        source = owner._replace(netloc=f"{userinfo}@127.0.0.1:{address.port}", query=urlencode(query))
        env["BACKUP_DATABASE_URL"] = source.geturl()
        snapshot = subprocess.Popen(
            [
                "bash", "-c",
                'ROOT="$1"; shift; source "$ROOT/scripts/pre-deploy-database-gate.sh"; '
                'take_pre_deploy_snapshot railway-ssh "$@"',
                "railway-private-db-snapshot", str(root),
                str(endpoint[1]), *scope, "--service", database_service,
            ],
            env=env,
            start_new_session=True,
        )
        try:
            return snapshot.wait()
        except BaseException:
            stop_group(snapshot, signal.SIGTERM)
            raise
    finally:
        stop_group(tunnel, signal.SIGINT)
        tunnel.stdout.close()


def interrupted(_signum, _frame):
    raise KeyboardInterrupt


def main():
    if len(sys.argv) != 6 or not all(sys.argv[1:]):
        sys.exit("ERROR: Railway database snapshot requires an explicit repo, project, environment, database and app.")
    root, project, environment, database_service, app_service = sys.argv[1:]
    signal.signal(signal.SIGTERM, interrupted)
    try:
        return run_snapshot(
            Path(root), ["--project", project, "--environment", environment], database_service, app_service,
        )
    except SnapshotConnectionError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1
    except (OSError, subprocess.SubprocessError):
        print("ERROR: could not start the scoped Railway database snapshot.", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        return 130


if __name__ == "__main__":
    sys.exit(main())
