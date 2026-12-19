import os
import posixpath
import re
import subprocess
from collections import Counter
from pathlib import Path, PurePosixPath
from urllib.parse import quote, unquote, urlsplit, urlunsplit

from markdown.extensions import Extension
from markdown.treeprocessors import Treeprocessor
from mkdocs.exceptions import PluginError
from mkdocs.structure.files import File

from diagrams import (
    frontend_layers_svg,
    hero_sampled_line_svg,
    ml_workspace_svg,
    platform_topology_svg,
)


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BY_PAGE = {"index.md": "docs-site/content/index.md", "project-overview.md": "README.md"}
PAGE_BY_SOURCE = {source: uri for uri, source in SOURCE_BY_PAGE.items()}

MOUNTED_ASSETS = {
    "assets/brand/mark.svg": "docs/brand/linear-bits-mark.svg",
    "assets/brand/lockup.svg": "docs/brand/linear-bits-lockup.svg",
    "assets/fonts/outfit.woff2": "web/public/fonts/files/outfit-latin-normal-200-700.woff2",
    "assets/fonts/dm-sans.woff2": "web/public/fonts/files/dm-sans-latin-normal-400.woff2",
    "assets/fonts/space-mono-400.woff2": "web/public/fonts/files/space-mono-latin-normal-400.woff2",
    "assets/fonts/space-mono-700.woff2": "web/public/fonts/files/space-mono-latin-normal-700.woff2",
    "assets/fonts/ibm-plex-mono-400.woff2": "web/public/fonts/files/ibm-plex-mono-latin-normal-400.woff2",
    "assets/fonts/ibm-plex-mono-500.woff2": "web/public/fonts/files/ibm-plex-mono-latin-normal-500.woff2",
    "assets/fonts/ibm-plex-mono-600.woff2": "web/public/fonts/files/ibm-plex-mono-latin-normal-600.woff2",
    "assets/showcase/platform-home.png": "docs/screenshots/platform-home.png",
    "assets/showcase/problems.png": "docs/showcase/problems.png",
    "assets/showcase/atlas.png": "docs/showcase/atlas.png",
    "assets/showcase/learn-map.png": "docs/screenshots/learn-map.png",
    "assets/showcase/narrow.png": "docs/showcase/narrow.png",
    "assets/showcase/cover.svg": "docs/showcase/cover.svg",
    "assets/showcase/board.svg": "docs/showcase/board.svg",
    "assets/showcase/book.svg": "docs/showcase/book.svg",
    "assets/showcase/code.svg": "docs/showcase/code.svg",
    "assets/showcase/play.svg": "docs/showcase/play.svg",
    "assets/showcase/steps.svg": "docs/showcase/steps.svg",
    "assets/showcase/workflow.svg": "docs/showcase/workflow.svg",
}


def source_pages(navigation):
    for item in navigation:
        for target in item.values():
            if isinstance(target, list):
                yield from source_pages(target)
            else:
                yield target


def public_navigation(navigation, allowed):
    selected = []
    for item in navigation:
        for title, target in item.items():
            if isinstance(target, list):
                children = public_navigation(target, allowed)
                if children:
                    selected.append({title: children})
            elif target in allowed:
                selected.append({title: target})
    return selected


def check_export_attributes(paths):
    try:
        result = subprocess.run(
            ["git", "check-attr", "-z", "--stdin", "export-ignore"],
            cwd=ROOT,
            input="\0".join([*paths, ""]).encode(),
            capture_output=True,
            check=True,
        )
    except subprocess.CalledProcessError as error:
        raise PluginError("Build the public documentation from a Git checkout.") from error

    records = result.stdout.decode().split("\0")[:-1]
    excluded = [records[index] for index in range(0, len(records), 3) if records[index + 2] == "set"]
    if excluded:
        raise PluginError(f"Public documentation includes export-ignored files: {', '.join(excluded)}")


class RepositoryLinks(Treeprocessor):
    def __init__(self, md, page_uri, files, repository, ref):
        super().__init__(md)
        self.page_uri = page_uri
        self.files = files
        self.repository = repository
        self.ref = ref

    def run(self, tree):
        for element in tree.iter():
            for attribute in ("href", "src"):
                value = element.get(attribute)
                if value:
                    element.set(attribute, self.resolve(value, attribute))

    def resolve(self, value, attribute):
        parts = urlsplit(value)
        if parts.scheme or parts.netloc or not parts.path:
            return value

        page_directory = posixpath.dirname(self.page_uri)
        source_uri = SOURCE_BY_PAGE.get(self.page_uri, self.page_uri)
        source_directory = posixpath.dirname(source_uri)
        if parts.path.startswith("/"):
            target = posixpath.normpath(unquote(parts.path).lstrip("/"))
        else:
            target = posixpath.normpath(posixpath.join(source_directory, unquote(parts.path)))

        target_uri = PAGE_BY_SOURCE.get(target, target)
        if target_uri in self.files:
            path = posixpath.relpath(target_uri, page_directory or ".")
            return urlunsplit(("", "", quote(path), parts.query, parts.fragment))

        target_parts = PurePosixPath(target).parts
        if target_parts[:2] == ("..", "linear-apps"):
            sibling_path = PurePosixPath(*target_parts[2:])
            kind = "blob" if sibling_path.suffix else "tree"
            return urlunsplit((
                "https", "github.com", f"/LinearBits/linear-apps/{kind}/HEAD/{quote(str(sibling_path))}",
                parts.query, parts.fragment,
            ))

        source = (ROOT / target).resolve()
        if not source.is_relative_to(ROOT) or not source.exists():
            return value

        path = source.relative_to(ROOT).as_posix()
        if source.is_dir():
            kind = "tree"
        else:
            kind = "raw" if attribute == "src" else "blob"
        destination = urlsplit(f"{self.repository}/{kind}/{quote(self.ref, safe='')}/{quote(path)}")
        return destination._replace(query=parts.query, fragment=parts.fragment).geturl()


class RepositoryLinksExtension(Extension):
    def __init__(self, repository, ref):
        super().__init__()
        self.repository = repository
        self.ref = ref
        self.page_uri = None
        self.files = set()

    def extendMarkdown(self, md):
        if self.page_uri is not None:
            processor = RepositoryLinks(md, self.page_uri, self.files, self.repository, self.ref)
            md.treeprocessors.register(processor, "linearbits_repository_links", 2)


def _replace_known_diagrams(html, page_uri):
    if page_uri == "docs/ARCHITECTURE.md":
        def swap_arch(match):
            block = match.group(0)
            if "linearbits-app (root Dockerfile" in block and "Hocuspocus /collab" in block:
                return platform_topology_svg()
            if "flowchart BT" in block and "domain/learn" in block:
                return frontend_layers_svg()
            return block

        html = re.sub(
            r'<div class="language-[a-z0-9_-]+ highlight"><pre>.*?</pre></div>',
            swap_arch,
            html,
            flags=re.DOTALL,
        )
    elif page_uri == "ml/docs/architecture.md":
        def swap_ml(match):
            block = match.group(0)
            if "flowchart LR" in block and "linearml-core" in block:
                return ml_workspace_svg()
            return block

        html = re.sub(
            r'<div class="language-[a-z0-9_-]+ highlight"><pre>.*?</pre></div>',
            swap_ml,
            html,
            flags=re.DOTALL,
        )
    return html


def _rewrite_project_overview_assets(html, page_dest_uri):
    dest_dir = posixpath.dirname(page_dest_uri) or "."
    asset_prefix = posixpath.relpath("assets/showcase", dest_dir)
    html = re.sub(
        r'(href|src|srcset)="docs/showcase/([^"]+)"',
        lambda m: f'{m.group(1)}="{asset_prefix}/{m.group(2)}"',
        html,
    )
    html = re.sub(
        r'(href|src|srcset)="https://github\.com/LinearBits/linear-bits/(?:raw|blob)/[^/]+/docs/showcase/([^"]+)"',
        lambda m: f'{m.group(1)}="{asset_prefix}/{m.group(2)}"',
        html,
    )
    return html


def _decorate_wide_tables(html):
    return re.sub(
        r"(<table>.*?</table>)",
        r'<div class="lb-table-wrap">\1</div>',
        html,
        flags=re.DOTALL,
    )


def on_config(config):
    audience = os.getenv("LINEAR_DOCS_AUDIENCE", "internal")
    if audience not in {"internal", "public"}:
        raise PluginError("LINEAR_DOCS_AUDIENCE must be internal or public.")

    if audience == "public":
        allowed = set(config.extra["public_pages"])
        unknown = allowed.difference(source_pages(config.nav))
        if unknown:
            raise PluginError(f"Public pages missing from navigation: {', '.join(sorted(unknown))}")
        config.nav = public_navigation(config.nav, allowed)
        check_export_attributes(sorted(SOURCE_BY_PAGE.get(uri, uri) for uri in allowed))

    extension = RepositoryLinksExtension(config.repo_url.rstrip("/"), os.getenv("GITHUB_SHA", "HEAD"))
    config.markdown_extensions.append(extension)
    config.extra["repository_links"] = extension
    config.extra["docs_audience"] = audience
    config.extra["available_pages"] = sorted(source_pages(config.nav))
    config.extra["lb_diagrams"] = {
        "hero": hero_sampled_line_svg(),
        "topology": platform_topology_svg(interactive=True),
    }
    return config


def on_files(files, config):
    pages = set(source_pages(config.nav))
    for file in list(files.documentation_pages()):
        if file.src_uri not in pages:
            files.remove(file)

    for uri in sorted(pages - {"index.md"}):
        source = (ROOT / SOURCE_BY_PAGE.get(uri, uri)).resolve()
        if not source.is_relative_to(ROOT) or not source.is_file():
            raise PluginError(f"Missing documentation source: {uri}")
        files.append(File.generated(config, uri, abs_src_path=str(source)))

    for dest_uri, repo_rel in MOUNTED_ASSETS.items():
        asset = (ROOT / repo_rel).resolve()
        if not asset.is_relative_to(ROOT) or not asset.is_file():
            raise PluginError(f"Missing documentation asset: {repo_rel}")
        files.append(File.generated(config, dest_uri, abs_src_path=str(asset)))

    outputs = Counter(file.dest_uri for file in files.documentation_pages())
    duplicate_outputs = sorted(uri for uri, count in outputs.items() if count > 1)
    if duplicate_outputs:
        raise PluginError(f"Documentation pages share an output path: {', '.join(duplicate_outputs)}")
    config.extra["repository_links"].files = {file.src_uri for file in files}
    config.extra["page_urls"] = {file.src_uri: file.url for file in files.documentation_pages()}
    return files


def on_page_markdown(markdown, page, config, files):
    config.extra["repository_links"].page_uri = page.file.src_uri


def on_page_content(html, page, config, files):
    html = _replace_known_diagrams(html, page.file.src_uri)
    if page.file.src_uri == "project-overview.md":
        html = _rewrite_project_overview_assets(html, page.file.dest_uri)
    return html


def on_page_context(context, page, config, nav):
    context["docs_audience"] = config.extra["docs_audience"]
    context["available_pages"] = set(config.extra["available_pages"])
    context["page_urls"] = config.extra["page_urls"]
    # Estimate reading time for inner documentation pages (skip homepage)
    if page.file.src_uri != "index.md" and page.content:
        words = len(re.findall(r"\b\w+\b", re.sub(r"<[^>]+>", " ", page.content)))
        context["reading_minutes"] = max(1, round(words / 220))
    return context


def on_serve(server, config, builder):
    for uri in source_pages(config.nav):
        if uri != "index.md":
            server.watch(str(ROOT / SOURCE_BY_PAGE.get(uri, uri)))
    server.watch(str(Path(__file__).resolve().parent / "diagrams.py"))
    server.watch(str(Path(__file__).resolve().parent / "overrides"))
    return server
