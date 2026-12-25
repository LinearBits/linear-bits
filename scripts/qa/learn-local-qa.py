#!/usr/bin/env python3
"""
Local Learn QA against a running stack (make start): test accounts, certifications, admin reads.

Does not start services. Writes session cookies to /tmp/lb-qa-cookies.env for learn-workflow-audit.
Test passwords: set SEED_TEST_USER_PASSWORD in backend/.env (test1..test20); admin uses PLATFORM_ADMIN_PASSWORD.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
import uuid
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BACKEND_ENV = ROOT / "backend" / ".env"
API = os.environ.get("QA_API", "http://127.0.0.1:8070")
APP_ORIGIN = os.environ.get("QA_APP", "http://localhost:4321")
DEFAULT_COOKIE_DIR = Path(tempfile.mkdtemp(prefix="lb-qa-cookies-"))
os.chmod(DEFAULT_COOKIE_DIR, 0o700)
COOKIE_ENV = Path(os.environ.get("QA_COOKIE_ENV", str(DEFAULT_COOKIE_DIR / "cookies.env")))

ADMIN_MODULES = [
    ("content", "/api/admin/learn/free-set"),
    ("pages", "/api/admin/pages?_start=0&_end=5"),
    ("interview", "/api/admin/scheduling/bookings?_start=0&_end=5"),
    ("feedback", "/api/admin/feedback?_start=0&_end=5"),
    ("users", "/api/admin/users?_start=0&_end=5"),
    ("billing", "/api/admin/metrics"),
    ("billing-catalog", "/api/admin/billing/catalog"),
    ("database", "/api/admin/resources"),
    ("config", "/api/admin/config/site"),
    ("flags", "/api/admin/feature-flags"),
    ("templates", "/api/admin/templates"),
    ("comps", "/api/admin/comps"),
    ("access", "/api/admin/access"),
]

CERT_IDS = ("dsa-foundations", "dsa-practitioner", "dsa-master")
COURSES_FOR_SEED = (
    "database",
    "sliding-window",
    "greedy",
    "tries",
    "prefix-sum",
    "heaps",
)


def load_env_var(path: Path, key: str) -> str | None:
    if not path.is_file():
        return None
    for line in path.read_text().splitlines():
        if line.startswith(f"{key}="):
            return line.split("=", 1)[1].strip().strip('"').strip("'")
    return None


def database_url() -> str:
    url = os.environ.get("DATABASE_URL") or load_env_var(BACKEND_ENV, "DATABASE_URL")
    if not url:
        sys.exit("DATABASE_URL not set and missing from backend/.env")
    return url


def test_password() -> str:
    pw = os.environ.get("SEED_TEST_USER_PASSWORD") or load_env_var(BACKEND_ENV, "SEED_TEST_USER_PASSWORD")
    if not pw:
        sys.exit(
            "SEED_TEST_USER_PASSWORD is required in backend/.env for test1@test20 logins "
            "(see docs/DEVELOPMENT.md). Restart the Pad API after setting it."
        )
    return pw


def psql(sql: str) -> str:
    url = database_url()
    out = subprocess.run(
        ["psql", url, "-v", "ON_ERROR_STOP=1", "-t", "-A", "-c", sql],
        capture_output=True,
        text=True,
        check=False,
    )
    if out.returncode != 0:
        raise RuntimeError(out.stderr.strip() or out.stdout.strip())
    return out.stdout.strip()


def login(email: str, password: str) -> str:
    payload = json.dumps({"identifier": email, "password": password}).encode()
    req = urllib.request.Request(
        f"{API}/api/auth/login",
        data=payload,
        method="POST",
        headers={"Content-Type": "application/json", "Origin": APP_ORIGIN},
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        cookies = resp.headers.get_all("Set-Cookie") or []
    for chunk in cookies:
        if chunk.startswith("linear_pad_session="):
            return chunk.split(";", 1)[0].split("=", 1)[1]
    raise RuntimeError(f"no session cookie for {email}")


def api(cookie: str | None, path: str, method: str = "GET", body=None, expect=None):
    headers = {"Accept": "application/json", "Origin": APP_ORIGIN}
    data = None
    if body is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(body).encode()
    if cookie:
        headers["Cookie"] = f"linear_pad_session={cookie}"
    req = urllib.request.Request(f"{API}{path}", data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            text = resp.read().decode()
            status = resp.status
    except urllib.error.HTTPError as e:
        status = e.code
        text = e.read().decode()
    parsed = None
    if text:
        try:
            parsed = json.loads(text)
        except json.JSONDecodeError:
            parsed = text[:200]
    if expect is not None and status not in (expect if isinstance(expect, tuple) else (expect,)):
        raise RuntimeError(f"{method} {path} -> {status} (want {expect}): {parsed}")
    return status, parsed


def profile_id(email: str) -> str:
    safe = email.replace("'", "''")
    return psql(f"SELECT id FROM identity.users WHERE lower(email)=lower('{safe}');")


def seed_cert_evidence(pid: str) -> None:
    psql(
        f"""
        DELETE FROM learn.credentials WHERE profile_id='{pid}' AND subject_kind='certification';
        DELETE FROM learn.problem_progress WHERE profile_id='{pid}';
        DELETE FROM learn.lesson_reads WHERE profile_id='{pid}';
        DELETE FROM learn.assessment_results WHERE profile_id='{pid}';
        DELETE FROM learn.learning_daily_completions WHERE profile_id='{pid}';
        DELETE FROM learn.problem_attempts WHERE profile_id='{pid}';
        """
    )

    problems = psql(
        """
        SELECT coalesce(nullif(problem_id,''), id)
        FROM learn.items
        WHERE kind='problem' AND archived_at IS NULL AND published_at IS NOT NULL
        LIMIT 260;
        """
    ).splitlines()
    if len(problems) < 250:
        raise RuntimeError(f"need 250 problems, found {len(problems)}")
    now = datetime.now(timezone.utc)
    batch = []
    for i, problem in enumerate(problems[:250]):
        passed_at = (now - timedelta(days=i % 45)).isoformat()
        batch.append(f"('{pid}','{problem.replace(chr(39), chr(39)*2)}',true,'1.0.0','{passed_at}')")
    psql(
        "INSERT INTO learn.problem_progress (profile_id, problem_id, run_passed, run_passed_version, run_passed_at) VALUES "
        + ",".join(batch)
        + " ON CONFLICT (profile_id, problem_id) DO UPDATE SET run_passed=EXCLUDED.run_passed,"
        " run_passed_version=EXCLUDED.run_passed_version, run_passed_at=EXCLUDED.run_passed_at;"
    )

    for course_id in COURSES_FOR_SEED:
        rows = psql(
            f"""
            SELECT i.id, i.kind, coalesce(i.problem_id,''), coalesce(i.content_version,'1'), coalesce(i.pass_pct,100)
            FROM learn.items i
            WHERE i.course_id='{course_id}' AND i.archived_at IS NULL AND i.published_at IS NOT NULL
              AND coalesce(i.curriculum_role, case when i.kind='reading' then 'core'
                when i.kind='quiz' then 'assessment' else 'core' end) <> 'reference';
            """
        )
        for line in rows.splitlines():
            if not line.strip():
                continue
            item_id, kind, problem, version, pass_pct = line.split("|")
            item_id = item_id.replace("'", "''")
            if kind == "reading":
                psql(
                    f"INSERT INTO learn.lesson_reads (profile_id, item_id, read_at) VALUES "
                    f"('{pid}','{item_id}', now()) ON CONFLICT DO NOTHING;"
                )
            elif kind == "quiz":
                psql(
                    f"INSERT INTO learn.assessment_results (profile_id, checkpoint_id, best_pct, attempts, passed_at) "
                    f"VALUES ('{pid}','{item_id}', {pass_pct}, 1, now()) "
                    f"ON CONFLICT (profile_id, checkpoint_id) DO UPDATE SET best_pct=EXCLUDED.best_pct, passed_at=now();"
                )
            elif kind == "problem":
                version = version.replace("'", "''")
                psql(
                    f"INSERT INTO learn.problem_progress (profile_id, problem_id, run_passed, run_passed_version, run_passed_at) "
                    f"VALUES ('{pid}','{item_id}', true, '{version}', now()) "
                    f"ON CONFLICT (profile_id, problem_id) DO UPDATE SET run_passed=true, "
                    f"run_passed_version=EXCLUDED.run_passed_version, run_passed_at=now();"
                )

    for d in psql(
        "SELECT challenge_date::text FROM learn.learning_daily_challenges ORDER BY challenge_date;"
    ).splitlines():
        if d:
            psql(
                f"INSERT INTO learn.learning_daily_completions (challenge_date, profile_id, item_id) "
                f"VALUES ('{d}', '{pid}', '') ON CONFLICT DO NOTHING;"
            )

    base = date.today() - timedelta(days=35)
    for offset in range(35):
        day = base + timedelta(days=offset)
        read_at = datetime(day.year, day.month, day.day, 12, 0, tzinfo=timezone.utc).isoformat()
        aid = str(uuid.uuid4())
        psql(
            f"INSERT INTO learn.problem_attempts (id, profile_id, problem_id, kind, correct, detail, created_at) "
            f"VALUES ('{aid}', '{pid}', 'binary-search', 'learning_event', true, "
            f"'{{\"fsrsGrade\":3}}'::jsonb, '{read_at}');"
        )

    for n in range(100):
        aid = str(uuid.uuid4())
        psql(
            f"INSERT INTO learn.problem_attempts (id, profile_id, problem_id, kind, correct, detail, created_at) "
            f"VALUES ('{aid}', '{pid}', 'binary-search', 'learning_event', true, "
            f"'{{\"fsrsGrade\":3}}'::jsonb, now() - interval '{n} hours');"
        )


def main() -> int:
    admin_pw = load_env_var(BACKEND_ENV, "PLATFORM_ADMIN_PASSWORD")
    if not admin_pw:
        sys.exit("PLATFORM_ADMIN_PASSWORD missing in backend/.env")
    pw_test = test_password()

    failures: list[str] = []
    results: list[str] = []

    def ok(msg: str):
        results.append(msg)
        print(f"OK  {msg}")

    def fail(msg: str):
        failures.append(msg)
        print(f"FAIL {msg}")

    psql(
        """
        INSERT INTO billing.accounts (user_id, plan_id, subscription_status, current_period_end)
        SELECT id, 'free', 'none', NULL FROM identity.users WHERE lower(email)='test1@linearbits.com'
        ON CONFLICT (user_id) DO UPDATE SET
          plan_id=EXCLUDED.plan_id,
          subscription_status=EXCLUDED.subscription_status,
          current_period_end=EXCLUDED.current_period_end;
        INSERT INTO billing.accounts (
          user_id, plan_id, subscription_status, billing_interval, billing_price_book, current_period_end
        )
        SELECT id, 'pro', 'active', 'month', 'standard', now() + interval '30 days'
        FROM identity.users WHERE lower(email)='test2@linearbits.com'
        ON CONFLICT (user_id) DO UPDATE SET
          plan_id=EXCLUDED.plan_id,
          subscription_status=EXCLUDED.subscription_status,
          billing_interval=EXCLUDED.billing_interval,
          billing_price_book=EXCLUDED.billing_price_book,
          current_period_end=EXCLUDED.current_period_end;
        """
    )

    try:
        c_free = login("test1@linearbits.com", pw_test)
        c_pro = login("test2@linearbits.com", pw_test)
        c_admin = login("admin@linearbits.com", admin_pw)
        ok("test1 / test2 / admin login")
    except Exception as e:
        fail(f"login: {e}")
        return 1

    for label, cookie, plan in (("test1", c_free, "free"), ("test2", c_pro, "pro")):
        st, me = api(cookie, "/api/auth/me")
        if st != 200 or me.get("plan_id") != plan:
            fail(f"{label} plan: {st} {me.get('plan_id')}")
        else:
            ok(f"{label} is {plan}")

    st, me = api(c_admin, "/api/auth/me")
    if st != 200 or not (me.get("is_admin") or me.get("admin_role") == "owner"):
        fail("admin is not owner")
    else:
        ok("admin is owner")

    for role, cookie in (("free", c_free), ("pro", c_pro)):
        bad = [p for _m, p in ADMIN_MODULES if api(cookie, p)[0] not in (401, 403)]
        if bad:
            fail(f"{role} reached admin paths: {bad[:3]}")
        else:
            ok(f"{role} denied all admin reads")

    bad_reads = [m for m, p in ADMIN_MODULES if api(c_admin, p)[0] != 200]
    if bad_reads:
        fail(f"admin reads failed: {bad_reads}")
    else:
        ok("admin read all 13 modules")

    st, delivery = api(c_admin, "/api/admin/templates")
    mail_on = bool(isinstance(delivery, dict) and delivery.get("delivery", {}).get("configured"))
    if mail_on:
        ok("mail delivery configured (workflow admin-comps will skip; comps covered by go test in learn-local-qa.sh)")
    else:
        ok("mail delivery off (workflow admin-comps can run)")

    st, rules = api(c_pro, "/api/certifications/rules")
    if st != 200 or not rules.get("certifications"):
        fail(f"cert rules: {st}")
    else:
        ok(f"certification catalog ({len(rules['certifications'])} tracks)")

    try:
        seed_cert_evidence(profile_id("test2@linearbits.com"))
        ok("seeded test2 server-side cert evidence")
    except Exception as e:
        fail(f"cert seed: {e}")

    st, rewards = api(c_pro, "/api/learning/rewards")
    ev = rewards.get("evidence") if isinstance(rewards, dict) else None
    if st == 200 and ev:
        ok(
            "rewards evidence: "
            f"attested={ev.get('attestedSolves')} courses={ev.get('coursesCompleted')} "
            f"bestStreak={ev.get('bestStudyDayStreak')} dailies={ev.get('dailyCompletions')} "
            f"reviews={ev.get('reviewReps')}"
        )
    else:
        fail(f"rewards API: {st}")

    for cert_id in CERT_IDS:
        st, body = api(c_pro, f"/api/certifications/{cert_id}/claim", method="POST")
        if st == 200 and isinstance(body, dict) and body.get("publicSlug"):
            ok(f"claimed {cert_id}")
        else:
            fail(f"claim {cert_id}: {st} {body}")

    st, creds = api(c_pro, "/api/credentials")
    if st == 200 and isinstance(creds, dict):
        rows = creds.get("credentials") or []
        if len(rows) >= len(CERT_IDS):
            ok(f"credentials vault ({len(rows)} certification credentials)")
        else:
            fail(f"credentials vault expected >={len(CERT_IDS)}, got {len(rows)}")
    else:
        fail(f"credentials: {st}")

    api(c_free, "/api/certifications/dsa-foundations/claim", method="POST", expect=402)
    ok("free blocked from cert claim (402)")

    cookie_text = (
        "\n".join(
            [
                "LEARN_WORKFLOW_DISPOSABLE=true",
                f"LEARN_WORKFLOW_BASE_URL={APP_ORIGIN}/",
                f"LEARN_WORKFLOW_API_URL={API}/",
                "LEARN_WORKFLOW_ASSET_URL=http://127.0.0.1:4390/",
                "LEARN_WORKFLOW_HOCUSPOCUS_URL=ws://localhost:8070/collab",
                f"LEARN_WORKFLOW_FREE_SESSION_COOKIE={c_free}",
                f"LEARN_WORKFLOW_PRO_SESSION_COOKIE={c_pro}",
                f"LEARN_WORKFLOW_ADMIN_SESSION_COOKIE={c_admin}",
            ]
        )
        + "\n"
    )
    COOKIE_ENV.parent.mkdir(parents=True, exist_ok=True)
    fd = os.open(COOKIE_ENV, os.O_WRONLY | os.O_CREAT | os.O_TRUNC | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as fh:
        fh.write(cookie_text)
    os.chmod(COOKIE_ENV, 0o600)
    ok(f"workflow cookies -> {COOKIE_ENV}")

    print("\n--- summary ---")
    print(f"passed: {len(results)}, failed: {len(failures)}")
    for f in failures:
        print(f"  - {f}")
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
