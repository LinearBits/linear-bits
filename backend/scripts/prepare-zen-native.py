#!/usr/bin/env python3
"""Prepare the pinned Zen binding without Rust LTO metadata rejected by Go."""

import base64
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import platform
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import urllib.request
import zipfile


BACKEND = Path(__file__).resolve().parents[1]
MODULE = "github.com/gorules/zen-go"
VERSION = "v0.20.0"
MODULE_SUM = "h1:B9HR0XOuuyD+o3uzasSvSKRtyMHrwEaakrDKZRhZbDc="
MOD_SUM = "h1:RHp/vbjHxB6fz9o3WJ+rz9FfvImw9ioD4bWKgnZVJxM="
ARCHIVES = {
    "darwin_amd64": "9941c50c619858dc126cdff26504085ddc05f9c168e44f37466b54c6a698373d",
    "darwin_arm64": "39ae5a93c8554454579c8f86c30d33e3bdc796f063e19131e58a9c3db71ddbd1",
    "linux_amd64": "f2fc064726126fc9e7ba096b0efba66011d8f6a24a4172e465c568a036426579",
    "linux_arm64": "92e547a84a98214999bdfa2dd0263b042e0602b9876e06032fbec46e3ccb68bf",
}
LLVM_VERSION = "1.95.0"
LLVM_DATE = "2026-04-16"
LLVM = {
    "darwin_arm64": ("aarch64-apple-darwin", "f3cf1f1532b31d39fa9f5bf67fd0388766e66d26db856c607eb4d855e957104e"),
    "darwin_amd64": ("x86_64-apple-darwin", "6e1eb11c58114797b28f65a7924d1c2248bf7e50b568e1e00e4b6282f1a89dd3"),
    "linux_arm64": ("aarch64-unknown-linux-gnu", "6ddb95a935eb75683890e284117dedb2e9d0e6cb51876dfa9ca884332c966370"),
    "linux_amd64": ("x86_64-unknown-linux-gnu", "037d534bb21bf1d833bb9ef6e2304878ecc5cc04176b6674a90a73fa7a4ac0b1"),
}


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def run(*args, **kwargs):
    return subprocess.check_output(args, text=True, **kwargs).strip()


def safe_path(name):
    path = PurePosixPath(name)
    if path.is_absolute() or ".." in path.parts or "\\" in name:
        raise ValueError(f"Unsafe archive path: {name}")
    return path


def file_hashes(directory):
    return {p.relative_to(directory).as_posix(): digest(p)
            for p in sorted(directory.rglob("*")) if p.is_file() and p.name != ".prepared.json"}


def ready(directory, expected):
    try:
        record = json.loads((directory / ".prepared.json").read_text())
        return record["inputs"] == expected and record["files"] == file_hashes(directory)
    except (OSError, ValueError, KeyError):
        return False


def publish(stage, destination, expected):
    (stage / ".prepared.json").write_text(json.dumps({
        "inputs": expected, "files": file_hashes(stage),
    }, indent=2, sort_keys=True) + "\n")
    # A complete immutable generation is linked atomically, including after interruption.
    link = destination.parent / (stage.name + ".link")
    link.symlink_to(os.path.relpath(stage, destination.parent), target_is_directory=True)
    if destination.exists() and not destination.is_symlink() and destination.is_dir():
        shutil.rmtree(destination)
    os.replace(link, destination)


def llvm_tools(cache, host):
    triple, checksum = LLVM[host]
    expected = {"llvm_tools": LLVM_VERSION, "sha256": checksum}
    destination = cache / "llvm-tools"
    relative_bin = Path(f"llvm-tools-{LLVM_VERSION}-{triple}/llvm-tools-preview/lib/rustlib/{triple}/bin")
    if ready(destination, expected):
        return destination / relative_bin
    archive = cache / f"llvm-tools-{triple}.tar.xz"
    if not archive.exists() or digest(archive) != checksum:
        url = f"https://static.rust-lang.org/dist/{LLVM_DATE}/llvm-tools-{LLVM_VERSION}-{triple}.tar.xz"
        with tempfile.NamedTemporaryFile(dir=cache, suffix=".download", delete=False) as download:
            partial = Path(download.name)
            try:
                with urllib.request.urlopen(url, timeout=120) as response:
                    shutil.copyfileobj(response, download)
                download.flush()
                if digest(partial) != checksum:
                    raise ValueError("LLVM tools download checksum mismatch")
                os.replace(partial, archive)
            finally:
                partial.unlink(missing_ok=True)
    stage = Path(tempfile.mkdtemp(prefix="llvm-", dir=cache))
    try:
        with tarfile.open(archive) as bundle:
            for member in bundle:
                relative = safe_path(member.name)
                path = stage / relative
                if member.isdir():
                    path.mkdir(parents=True, exist_ok=True)
                elif member.isfile():
                    path.parent.mkdir(parents=True, exist_ok=True)
                    with bundle.extractfile(member) as source, path.open("wb") as output:
                        shutil.copyfileobj(source, output)
                    path.chmod(0o755 if member.mode & 0o111 else 0o644)
                else:
                    raise ValueError(f"Unexpected LLVM archive member: {member.name}")
        for name in ("llvm-objcopy", "llvm-objdump"):
            run(str(stage / relative_bin / name), "--version")
        publish(stage, destination, expected)
    except BaseException:
        shutil.rmtree(stage)
        raise
    return destination / relative_bin


def extract_module(stage, target, environment):
    # Explicit version plus an independent cwd avoids the not-yet-created local replacement.
    with tempfile.TemporaryDirectory(prefix="zen-module-download-") as outside:
        downloaded = json.loads(run("go", "mod", "download", "-json", f"{MODULE}@{VERSION}",
                                    cwd=outside, env=environment))
    if downloaded.get("Sum") != MODULE_SUM or downloaded.get("GoModSum") != MOD_SUM:
        raise ValueError("Zen module checksum differs from the pinned upstream release")
    with zipfile.ZipFile(downloaded["Zip"]) as archive:
        names = sorted(archive.namelist())
        content_sum = hashlib.sha256()
        for name in names:
            content_sum.update(f"{hashlib.sha256(archive.read(name)).hexdigest()}  {name}\n".encode())
        if "h1:" + base64.b64encode(content_sum.digest()).decode() != MODULE_SUM:
            raise ValueError("Zen module ZIP checksum mismatch")
        prefix = f"{MODULE}@{VERSION}/"
        for name in names:
            if not name.startswith(prefix):
                raise ValueError("Unexpected Zen module ZIP prefix")
            relative = safe_path(name[len(prefix):])
            if relative.suffix in (".a", ".lib") and relative != PurePosixPath(f"deps/{target}/libzen_ffi.a"):
                continue
            path = stage / relative
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(archive.read(name))


def prepare(backend=BACKEND):
    module_text = (backend / "go.mod").read_text()
    version = re.search(r"^go (\S+)$", module_text, re.MULTILINE).group(1)
    if not re.search(rf"^\s*(?:require\s+)?{re.escape(MODULE)} {re.escape(VERSION)}(?:\s|$)", module_text, re.MULTILINE):
        raise ValueError("Update the Zen preparation pins when changing the module version")
    environment = dict(os.environ, GOWORK="off", GOTOOLCHAIN="go" + version)
    with tempfile.TemporaryDirectory(prefix="zen-go-env-") as outside:
        target = "_".join(run("go", "env", "GOOS", "GOARCH", cwd=outside, env=environment).splitlines())
    host = platform.system().lower() + "_" + {"aarch64": "arm64", "x86_64": "amd64"}.get(platform.machine(), platform.machine())
    if target not in ARCHIVES or host not in LLVM:
        raise ValueError(f"Zen preparation is verified only for Darwin/Linux amd64/arm64 (host={host}, target={target})")
    cache = backend / "bin" / "zen-native"
    cache.mkdir(parents=True, exist_ok=True)
    destination = backend / "bin" / "zen-go"
    expected = {"format": 1, "module": MODULE, "version": VERSION, "sum": MODULE_SUM,
                "go_mod_sum": MOD_SUM, "target": target, "archive_sha256": ARCHIVES[target]}
    import fcntl

    with (cache / "prepare.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if ready(destination, expected):
            print(f"Zen {VERSION} {target} ready (verified cache)")
            return
        tools = llvm_tools(cache, host)
        stage = Path(tempfile.mkdtemp(prefix="module-", dir=cache))
        try:
            extract_module(stage, target, environment)
            native = stage / "deps" / target / "libzen_ffi.a"
            if digest(native) != ARCHIVES[target]:
                raise ValueError("Zen native archive checksum mismatch")
            sections = ("__LLVM,__bitcode", "__LLVM,__cmdline") if target.startswith("darwin") else (".llvmbc", ".llvmcmd")
            normalized = native.with_suffix(".normalized")
            run(str(tools / "llvm-objcopy"), *("--remove-section=" + section for section in sections), str(native), str(normalized))
            headers = run(str(tools / "llvm-objdump"), "--section-headers", str(normalized))
            if re.search(r"__bitcode|__cmdline|\.llvmbc|\.llvmcmd|\.gnu\.(?:debug)?lto_|\.llvm\.lto", headers):
                raise ValueError("Zen archive still contains unsupported LTO metadata")
            normalized.replace(native)
            publish(stage, destination, expected)
        except BaseException:
            shutil.rmtree(stage)
            raise
        print(f"Prepared Zen {VERSION} {target}: {native.stat().st_size} bytes; upstream sum {MODULE_SUM}")


if __name__ == "__main__":
    # An optional argument names another backend that pins the same Zen module (the ERP's).
    try:
        prepare(Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else BACKEND)
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        sys.exit(f"Zen native preparation failed: {error}")
