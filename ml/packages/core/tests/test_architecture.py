"""Self-contained architecture and hygiene gates for the LinearML workspace."""

from __future__ import annotations

import ast
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
MAX_LOC = 600

# Shrink-only baselines for legacy >600 LOC Python files; lower or delete as files shrink.
FILE_SIZE_RATCHETS: dict[str, int] = {}

EXCLUDED_DIRS = {".venv", "__pycache__", ".git", ".runtime", ".pytest_cache", ".mypy_cache"}
COMPOSITION_SERVICES = {"gateway"}


def _iter_workspace_python_files() -> list[Path]:
    files: list[Path] = []
    for base_name in ("packages", "services"):
        base = ROOT / base_name
        if not base.is_dir():
            continue
        for path in sorted(base.rglob("*.py")):
            if any(part in EXCLUDED_DIRS for part in path.parts):
                continue
            files.append(path)
    return files


def _package_identity(rel: Path) -> tuple[str, str]:
    # rel starts with ("packages" | "services", "<name>", ...)
    return rel.parts[0], rel.parts[1]


def _resolve_internal_imports(
    path: Path, src_root: Path, mod_to_file: dict[str, Path]
) -> set[Path]:
    rel = path.relative_to(src_root)
    pkg_parts = list(rel.parts[:-1])

    tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
    deps: set[Path] = set()
    for node in ast.walk(tree):
        candidates: list[str] = []
        if isinstance(node, ast.Import):
            candidates = [alias.name for alias in node.names]
        elif isinstance(node, ast.ImportFrom):
            if node.level == 0 and node.module:
                candidates = [node.module]
                candidates.extend(f"{node.module}.{alias.name}" for alias in node.names)
            elif node.level > 0:
                trim = len(pkg_parts) - (node.level - 1)
                if trim < 0:
                    continue
                base = pkg_parts[:trim]
                if node.module:
                    full_mod = ".".join([*base, *node.module.split(".")])
                    candidates = [full_mod]
                    candidates.extend(f"{full_mod}.{alias.name}" for alias in node.names)
                else:
                    candidates.extend(".".join([*base, alias.name]) for alias in node.names)
        for cand in candidates:
            target = mod_to_file.get(cand)
            if target is not None and target != path:
                deps.add(target)
    return deps


def _tarjan_sccs(nodes: list[Path], adj: dict[Path, set[Path]]) -> list[list[Path]]:
    index = 0
    indices: dict[Path, int] = {}
    lowlink: dict[Path, int] = {}
    on_stack: set[Path] = set()
    stack: list[Path] = []
    sccs: list[list[Path]] = []

    def strong_connect(v: Path) -> None:
        nonlocal index
        indices[v] = index
        lowlink[v] = index
        index += 1
        stack.append(v)
        on_stack.add(v)

        for w in sorted(adj.get(v, ())):
            if w not in indices:
                strong_connect(w)
                lowlink[v] = min(lowlink[v], lowlink[w])
            elif w in on_stack:
                lowlink[v] = min(lowlink[v], indices[w])

        if lowlink[v] == indices[v]:
            comp: list[Path] = []
            while True:
                w = stack.pop()
                on_stack.remove(w)
                comp.append(w)
                if w == v:
                    break
            if len(comp) > 1:
                comp.reverse()
                sccs.append(comp)

    for v in nodes:
        if v not in indices:
            strong_connect(v)
    return sccs


def test_package_boundaries_and_isolation() -> None:
    """Core never imports services; non-gateway services never import peer services."""
    violations: list[str] = []
    for path in _iter_workspace_python_files():
        rel = path.relative_to(ROOT)
        kind, pkg = _package_identity(rel)
        tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
        for node in ast.walk(tree):
            modules: list[str] = []
            if isinstance(node, ast.Import):
                modules = [alias.name for alias in node.names]
            elif isinstance(node, ast.ImportFrom) and node.module and node.level == 0:
                modules = [node.module]
            for mod in modules:
                top = mod.split(".")[0]
                if not top.startswith("linearml_"):
                    continue
                target_pkg = top.removeprefix("linearml_")
                if target_pkg == pkg:
                    continue
                if kind == "packages" and pkg == "core":
                    violations.append(f"{rel.as_posix()} imports service package {mod}")
                elif pkg in COMPOSITION_SERVICES:
                    continue
                elif target_pkg != "core":
                    violations.append(
                        f"{rel.as_posix()} imports peer service package {mod} "
                        "(only linearml_core allowed)"
                    )
    assert not violations, "Cross-package boundary violations:\n  " + "\n  ".join(violations)


def test_no_circular_src_imports() -> None:
    """Every workspace package src tree must remain a strict DAG."""
    src_roots: list[Path] = []
    for base_name in ("packages", "services"):
        base = ROOT / base_name
        if not base.is_dir():
            continue
        for member in sorted(base.iterdir()):
            src_dir = member / "src"
            if src_dir.is_dir():
                src_roots.append(src_dir)

    mod_to_file: dict[str, Path] = {}
    root_by_file: dict[Path, Path] = {}
    for src_root in src_roots:
        for path in sorted(src_root.rglob("*.py")):
            if any(part in EXCLUDED_DIRS for part in path.parts):
                continue
            rel = path.relative_to(src_root)
            mod = (
                ".".join(rel.parts[:-1])
                if rel.name == "__init__.py"
                else ".".join([*rel.parts[:-1], rel.stem])
            )
            mod_to_file[mod] = path
            root_by_file[path] = src_root

    nodes = sorted(mod_to_file.values())
    adj = {path: _resolve_internal_imports(path, root_by_file[path], mod_to_file) for path in nodes}
    sccs = _tarjan_sccs(nodes, adj)
    formatted = [
        " -> ".join(p.relative_to(ROOT).as_posix() for p in comp)
        + f" -> {comp[0].relative_to(ROOT).as_posix()}"
        for comp in sccs
    ]
    assert not formatted, "Circular imports detected:\n  " + "\n  ".join(formatted)


def test_file_size_ratchet() -> None:
    """Enforce 600 LOC ceiling for new files and shrink-only baselines for legacy files."""
    files = _iter_workspace_python_files()
    rel_map = {path.relative_to(ROOT).as_posix(): path for path in files}
    violations: list[str] = []

    for rel, path in sorted(rel_map.items()):
        text = path.read_text(encoding="utf-8")
        loc = 0 if text == "" else len(text.splitlines())
        baseline = FILE_SIZE_RATCHETS.get(rel)
        if baseline is None:
            if loc > MAX_LOC:
                violations.append(f"{rel}: {loc} LOC exceeds {MAX_LOC} limit")
        else:
            if loc <= MAX_LOC:
                violations.append(f"{rel}: {loc} <= {MAX_LOC} LOC (remove from FILE_SIZE_RATCHETS)")
            elif loc > baseline:
                violations.append(f"{rel}: {loc} LOC exceeds ratchet ceiling {baseline}")

    for grandfathered in sorted(FILE_SIZE_RATCHETS):
        if grandfathered not in rel_map:
            violations.append(f"{grandfathered}: missing (remove from FILE_SIZE_RATCHETS)")

    assert not violations, "File size ratchet violations:\n  " + "\n  ".join(violations)


def test_no_structlog_print_or_legacy_error_envelopes_in_src() -> None:
    """Service and core src code must avoid structlog, bare print(), and legacy ok:False errors."""
    violations: list[str] = []
    for path in _iter_workspace_python_files():
        rel = path.relative_to(ROOT)
        if "src" not in rel.parts or "tests" in rel.parts:
            continue
        source = path.read_text(encoding="utf-8")
        tree = ast.parse(source, filename=str(path))
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                for alias in node.names:
                    if alias.name == "structlog" or alias.name.startswith("structlog."):
                        violations.append(f"{rel.as_posix()}: imports structlog")
            elif isinstance(node, ast.ImportFrom) and node.module:
                if node.module == "structlog" or node.module.startswith("structlog."):
                    violations.append(f"{rel.as_posix()}: imports from {node.module}")
            elif (
                isinstance(node, ast.Call)
                and isinstance(node.func, ast.Name)
                and node.func.id == "print"
            ):
                violations.append(f"{rel.as_posix()}:{node.lineno}: bare print() call")
            elif isinstance(node, ast.Dict):
                keys = {
                    k.value: v
                    for k, v in zip(node.keys, node.values, strict=False)
                    if isinstance(k, ast.Constant) and isinstance(k.value, str)
                }
                ok_val = keys.get("ok")
                if "error" in keys and isinstance(ok_val, ast.Constant) and ok_val.value is False:
                    violations.append(
                        f"{rel.as_posix()}:{node.lineno}: legacy {{'ok': False, 'error': ...}}"
                    )
    assert not violations, "Python standard violations:\n  " + "\n  ".join(violations)
