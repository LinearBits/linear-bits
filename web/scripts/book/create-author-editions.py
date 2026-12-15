#!/usr/bin/env python3
import hashlib
import argparse
import io
import json
import math
import os
import re
import subprocess
import tempfile
from datetime import datetime
from pathlib import Path

from pypdf import PdfReader, PdfWriter
from pypdf.generic import NameObject
from reportlab.lib import colors
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = ROOT / 'output/pdf'
SCRATCH = ROOT / 'web/tmp/pdfs/author-editions'
AUTHOR = 'Ahmed Abdelmaaboud'
PAGE = (612, 792)
INK = colors.HexColor('#25302e')
BLUE = colors.HexColor('#336a99')
GREEN = colors.HexColor('#377647')
PINK = colors.HexColor('#b44173')
GOLD = colors.HexColor('#d99224')
PAPER = colors.HexColor('#fffdf7')
RULE = colors.HexColor('#dbe6ed')
MUTED = colors.HexColor('#52645f')
pdfmetrics.registerFont(TTFont('AuthorHand', str(HERE / 'fonts/Excalifont-Regular.ttf')))


def wave(c, x, y, width, color=GOLD, amplitude=1.6):
    c.setStrokeColor(color)
    c.setLineWidth(1.3)
    path = c.beginPath()
    for i in range(121):
        xx = x + width * i / 120
        yy = y + amplitude * math.sin(i * math.pi / 10)
        if i == 0:
            path.moveTo(xx, yy)
        else:
            path.lineTo(xx, yy)
    c.drawPath(path)


def text(c, value, x, y, size, color=INK):
    c.setFillColor(color)
    c.setFont('AuthorHand', size)
    c.drawString(x, y, value)


def ribbon(c, label, x, y, color, size=10.5):
    width = pdfmetrics.stringWidth(label, 'AuthorHand', size) + 27
    c.setFillColor(color)
    p = c.beginPath()
    p.moveTo(x, y)
    p.lineTo(x + width - 9, y)
    p.lineTo(x + width, y - 10)
    p.lineTo(x + width - 9, y - 20)
    p.lineTo(x, y - 20)
    p.close()
    c.drawPath(p, fill=1, stroke=0)
    text(c, label, x + 9, y - 14, size, colors.white)


def background(c):
    c.setFillColor(PAPER)
    c.rect(0, 0, *PAGE, fill=1, stroke=0)
    c.setStrokeColor(RULE)
    c.setLineWidth(.4)
    for y in range(48, 770, 24):
        c.line(0, y, 612, y)
    c.setStrokeColor(colors.HexColor('#f0c1b7'))
    c.line(25, 30, 25, 762)
    c.saveState()
    c.setFillColor(MUTED)
    c.setFillAlpha(.045)
    c.translate(306, 396)
    c.rotate(34)
    c.setFont('AuthorHand', 62)
    c.drawCentredString(0, 0, 'LINEARBITS')
    c.restoreState()


def frame(c, raw, x, y, width, height):
    im = ImageReader(io.BytesIO(raw))
    iw, ih = im.getSize()
    scale = min((width - 12) / iw, (height - 12) / ih)
    dw, dh = iw * scale, ih * scale
    dx, dy = x + (width - dw) / 2, y + (height - dh) / 2
    c.setFillColor(colors.HexColor('#ffffff'))
    c.setStrokeColor(colors.HexColor('#b6c8c2'))
    c.setLineWidth(1)
    c.roundRect(x, y, width, height, 9, fill=1, stroke=1)
    c.drawImage(im, dx, dy, dw, dh)
    for tx, angle in [(x + 25, -7), (x + width - 46, 7)]:
        c.saveState()
        c.translate(tx, y + height + 1)
        c.rotate(angle)
        c.setFillColor(colors.HexColor('#efdfb4'))
        c.setFillAlpha(.78)
        c.rect(-8, -6, 39, 10, fill=1, stroke=0)
        c.restoreState()
    c.saveState()
    c.setFillColor(INK)
    c.setFillAlpha(.18)
    c.setFont('AuthorHand', 6.7)
    c.drawRightString(dx + dw - 7, dy + 8, 'LINEARBITS / MEMORY LANGUAGE')
    c.restoreState()


def cover_images(page):
    result = []
    xobjects = page['/Resources']['/XObject']
    for operands, operator in page.get_contents().operations:
        if operator == b'Do':
            obj = xobjects[operands[0]].get_object()
            if obj.get('/Subtype') == '/Image':
                assert '/DCTDecode' in str(obj.get('/Filter'))
                result.append(obj.get_data())
    return result


def make_cover(kind, images, illustrated_count=None, version=None):
    buffer = io.BytesIO()
    c = canvas.Canvas(buffer, pagesize=PAGE, pageCompression=1)
    background(c)
    is_guide = kind == 'guide'
    ribbon(c, 'THE SCRIBBLE FIELD GUIDE' if is_guide else 'THE SCRIBBLE REVIEW BOOK', 36, 748, BLUE, 10.5)
    text(c, 'BOOK 01' if is_guide else 'BOOK 02', 525, 734, 8.3, MUTED)
    text(c, 'MEMORY' if is_guide else 'Problem', 36, 674, 51 if is_guide else 45)
    text(c, 'LANGUAGE' if is_guide else 'Memory Rooms', 36, 618, 51 if is_guide else 45)
    wave(c, 38, 601, 350 if is_guide else 410)
    text(c, 'Read the scene. Recover the code.' if is_guide else 'Remember the room. Recover the code.', 36, 573, 16.5)
    if is_guide:
        frame(c, images[0], 101, 251, 410, 301)
        for x, color, title, caption in [
            (36, GREEN, '01  SEE', 'Find the evidence.'),
            (218, BLUE, '02  INFER', 'Explain the decision.'),
            (400, PINK, '03  REBUILD', 'Write it from memory.'),
        ]:
            ribbon(c, title, x, 226, color, 10)
            text(c, caption, x, 190, 10.8)
    else:
        assert len(images) == 2
        frame(c, images[0], 36, 377, 261, 171)
        frame(c, images[1], 315, 377, 261, 171)
        text(c, 'Graphs first. Dynamic Programming next.', 36, 340, 17)
        text(c, '381 problems / 21 topic groups', 36, 306, 11.7)
        text(c, 'Complete Go snippets / Room cues / Review notes', 36, 288, 11.3)
        wave(c, 36, 269, 540, BLUE, 1.2)
        text(c, 'A complete reference with a two-day fast-review route.', 36, 245, 11.1)
        text(c, 'Every problem has its own room, invariant and deciding edge case.', 36, 227, 10.3)
    text(c, 'WRITTEN BY', 36, 153, 9.2, BLUE)
    text(c, AUTHOR, 36, 121, 26)
    wave(c, 38, 109, 204, GOLD, 1.05)
    text(c, '16 foundations / 34 rule sections / 12 Go labs' if is_guide else 'The complete problem review book', 36, 80, 10.7)
    text(c, f'{illustrated_count} ILLUSTRATED CUES / VISUAL GRAMMAR {version}' if is_guide else 'PRIVATE STUDY EDITION / LOCAL COPY', 36, 50, 8.4, MUTED)
    c.save()
    return PdfReader(io.BytesIO(buffer.getvalue()))


def make_footer():
    buffer = io.BytesIO()
    c = canvas.Canvas(buffer, pagesize=PAGE, pageCompression=1)
    c.setFont('AuthorHand', 8.1)
    c.setFillColor(MUTED)
    c.drawRightString(520, 19, AUTHOR)
    c.save()
    return PdfReader(io.BytesIO(buffer.getvalue()))


def page_targets(reader):
    pages = {p.indirect_reference.idnum: i for i, p in enumerate(reader.pages, 1)}
    links = []
    for i, page in enumerate(reader.pages, 1):
        for ref in page.get('/Annots', []):
            annot = ref.get_object()
            dest = annot.get('/Dest')
            if isinstance(dest, list):
                assert dest[0].idnum in pages, (i, 'broken link')
                links.append((i, pages[dest[0].idnum], tuple(float(v) for v in annot['/Rect'])))
    outlines = []
    def walk(items, level=0):
        for entry in items:
            if isinstance(entry, list):
                walk(entry, level + 1)
            else:
                page = reader.get_destination_page_number(entry)
                assert page is not None and 0 <= page < len(reader.pages)
                outlines.append((level, entry.title, page + 1))
    walk(reader.outline)
    return links, outlines


def image_fingerprints(page):
    xobjects = page.get('/Resources', {}).get('/XObject', {})
    return sorted(hashlib.sha256(obj.get_object().get_data()).hexdigest()
                  for obj in xobjects.values() if obj.get_object().get('/Subtype') == '/Image')


def author_edition(source, output, kind, report_path=None, cover_path=None):
    if source.resolve() == output.resolve():
        raise ValueError('Source and author edition must have different paths')
    output.parent.mkdir(parents=True, exist_ok=True)
    source_bytes = source.read_bytes()
    reader = PdfReader(io.BytesIO(source_bytes))
    original_targets = page_targets(reader)
    illustrated_count = None
    version = None
    if kind == 'guide':
        cover_text = reader.pages[0].extract_text() or ''
        match = re.search(r'(\d+)\s+ILLUSTRATED CUES', cover_text)
        version_match = re.search(r'VISUAL GRAMMAR\s+(v\d+\.\d+)', cover_text)
        if not match or not version_match:
            raise ValueError('The source cover must state the illustrated cue count and grammar version')
        illustrated_count = int(match.group(1))
        version = version_match.group(1)
    cover = make_cover(kind, cover_images(reader.pages[0]), illustrated_count, version)
    footer = make_footer()
    writer = PdfWriter()
    writer.clone_document_from_reader(reader)
    first = writer.pages[0]
    first.replace_contents(None)
    first[NameObject('/Resources')] = cover.pages[0]['/Resources'].clone(writer)
    first.replace_contents(cover.pages[0].get_contents())
    for page in writer.pages[1:]:
        page.merge_page(footer.pages[0])
        page.compress_content_streams()
    metadata = dict(reader.metadata or {})
    metadata.update({'/Author': AUTHOR, '/Subject': str(metadata.get('/Subject', '')) + '. Written by ' + AUTHOR + '.',
                     '/Keywords': AUTHOR + ', LinearBits, Memory Language, scribble book',
                     '/ModDate': datetime.now().astimezone().strftime("D:%Y%m%d%H%M%S%z")})
    writer.add_metadata(metadata)
    writer.write(output)
    result = PdfReader(output)
    assert len(result.pages) == len(reader.pages)
    assert result.metadata.author == AUTHOR
    assert page_targets(result) == original_targets
    assert image_fingerprints(result.pages[0]) == image_fingerprints(reader.pages[0])
    for i, (old, new) in enumerate(zip(reader.pages, result.pages), 1):
        value = (new.extract_text() or '').rstrip()
        assert AUTHOR in value, (i, 'missing author')
        assert 'LINEARBITS' in value, (i, 'missing watermark')
        assert not any(char in value for char in ['\x00', '\ufffd', '\u25a0']), (i, 'unsupported glyph')
        if i > 1:
            assert value.endswith(AUTHOR), (i, 'author footer position')
            assert value[:-len(AUTHOR)].rstrip() == (old.extract_text() or '').rstrip(), (i, 'body text changed')
            assert image_fingerprints(new) == image_fingerprints(old), (i, 'body imagery changed')
    report = {'author': AUTHOR, 'source': str(source), 'output': str(output), 'pages': len(result.pages),
              'sourceSha256': hashlib.sha256(source_bytes).hexdigest(), 'outputSha256': hashlib.sha256(output.read_bytes()).hexdigest(),
              'internalLinksPreserved': len(original_targets[0]), 'bookmarksPreserved': len(original_targets[1]),
              'allBodyTextPreserved': True, 'allArtworkPreserved': True, 'everyPageAuthorCredit': True,
              'everyPageWatermark': True, 'metadataAuthorVerified': True, 'sourceFileUnmodified': source.read_bytes() == source_bytes,
              'visualReview': 'pending'}
    if cover_path:
        with tempfile.TemporaryDirectory(prefix='book-cover-') as temporary:
            raster = Path(temporary) / 'cover'
            subprocess.run(['pdftoppm', '-f', '1', '-l', '1', '-singlefile', '-scale-to', '1400',
                            '-png', str(output), str(raster)], check=True, env=os.environ.copy())
            with Image.open(raster.with_suffix('.png')) as image:
                image.convert('RGB').save(cover_path, 'WEBP', quality=91)
    (report_path or output.with_suffix('.authorship-qa.json')).write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps(report), flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    for flag in ['source', 'output', 'report', 'cover']:
        parser.add_argument('--' + flag, type=Path)
    parser.add_argument('--kind', choices=['guide', 'review'], default='guide')
    args = parser.parse_args()
    if args.source or args.output:
        if not args.source or not args.output:
            parser.error('--source and --output must be provided together')
        author_edition(args.source, args.output, args.kind, args.report, args.cover)
    else:
        OUT.mkdir(parents=True, exist_ok=True)
        author_edition(OUT / 'memory-language-scribble-edition.pdf', OUT / 'memory-language-ahmed-abdelmaaboud.pdf', 'guide')
        author_edition(OUT / 'problem-memory-rooms-scribble-book.pdf', OUT / 'problem-memory-rooms-ahmed-abdelmaaboud.pdf', 'review')
