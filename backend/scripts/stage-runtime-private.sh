#!/bin/sh
set -eu

source_root=${1:?Private input directory required}
runtime_root=${2:?Runtime output directory required}
studio_source="$source_root/youtube-studio"
studio_runtime="$runtime_root/youtube-studio"

mkdir -p "$runtime_root/books" "$runtime_root/memory-language" "$studio_runtime/data"

book="$source_root/books/problem-memory-rooms.pdf.gz"
if [ -f "$book" ]; then
  gzip -d -c "$book" > "$runtime_root/books/problem-memory-rooms.pdf"
fi
frequency="$source_root/company-interviews/frequency.json"
if [ -f "$frequency" ]; then
  mkdir -p "$runtime_root/company-interviews"
  cp "$frequency" "$runtime_root/company-interviews/"
fi
if [ -d "$source_root/memory-language/review-2026-10-24" ]; then
  cp -R "$source_root/memory-language/review-2026-10-24" "$runtime_root/memory-language/"
fi
for path in index.html css js assets; do
  if [ -e "$studio_source/$path" ]; then
    cp -R "$studio_source/$path" "$studio_runtime/"
  fi
done
if [ -f "$studio_source/data/editorial-scripts.json" ]; then
  cp "$studio_source/data/editorial-scripts.json" "$studio_runtime/data/"
fi
for document in "$studio_source"/data/source_docs/*.md; do
  [ -f "$document" ] || continue
  mkdir -p "$studio_runtime/data/source_docs"
  cp "$document" "$studio_runtime/data/source_docs/"
done
