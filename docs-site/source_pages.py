import os
import posixpath
import subprocess
from collections import Counter
from pathlib import Path, PurePosixPath
from urllib.parse import quote, unquote, urlsplit, urlunsplit

from markdown.extensions import Extension
from markdown.treeprocessors import Treeprocessor
from mkdocs.exceptions import PluginError
from mkdocs.structure.files import File


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BY_PAGE = {"index.md": "docs-site/content/index.md", "project-overview.md": "README.md"}
PAGE_BY_SOURCE = {source: uri for uri, source in SOURCE_BY_PAGE.items()}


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
            md.treeprocessors.register(processor, "linear_pad_repository_links", 2)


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

    logo = ROOT / "web/public/apple-touch-icon.png"
    files.append(File.generated(config, "assets/linear-pad.png", abs_src_path=str(logo)))
    outputs = Counter(file.dest_uri for file in files.documentation_pages())
    duplicate_outputs = sorted(uri for uri, count in outputs.items() if count > 1)
    if duplicate_outputs:
        raise PluginError(f"Documentation pages share an output path: {', '.join(duplicate_outputs)}")
    config.extra["repository_links"].files = {file.src_uri for file in files}
    return files


def on_page_markdown(markdown, page, config, files):
    config.extra["repository_links"].page_uri = page.file.src_uri


def on_serve(server, config, builder):
    for uri in source_pages(config.nav):
        if uri != "index.md":
            server.watch(str(ROOT / SOURCE_BY_PAGE.get(uri, uri)))
    return server
