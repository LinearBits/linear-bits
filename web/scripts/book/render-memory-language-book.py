#!/usr/bin/env python3
"""Build the visual field guide and its reusable, accessible vector diagrams."""
import argparse
import base64
import html
import io
import json
import math
import re
from pathlib import Path
from xml.etree import ElementTree as ET

from PIL import Image as PILImage, ImageDraw, ImageFont
from pypdf import PdfReader
from reportlab.graphics import renderSVG
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (BaseDocTemplate, Flowable, Frame, Image, KeepInFrame,
    PageBreak, PageTemplate, Paragraph, Spacer, Table, TableStyle)
from reportlab.platypus.tableofcontents import TableOfContents

from book_diagrams import concept_diagram, problem_diagram
from book_rules import build_rule_reference, iter_rule_leaves, normalize_rule_text

PAGE = (612, 792)
MARGIN = 36
WIDTH = PAGE[0] - MARGIN * 2
INK = colors.HexColor('#25302e')
TEAL = colors.HexColor('#377647')
BLUE = colors.HexColor('#336a99')
PINK = colors.HexColor('#b44173')
GOLD = colors.HexColor('#d99224')
PAPER = colors.HexColor('#fffdf7')
MUTED = colors.HexColor('#52645f')
RULE = colors.HexColor('#dbe6ed')
HAND_FONT = Path(__file__).parent / 'fonts/Excalifont-Regular.ttf'
for name in ['Book', 'Book-Bold', 'Book-Italic', 'Book-BoldItalic']:
    pdfmetrics.registerFont(TTFont(name, str(HAND_FONT)))
pdfmetrics.registerFontFamily('Book', normal='Book', bold='Book-Bold', italic='Book-Italic', boldItalic='Book-BoldItalic')
STYLES = {
    'body': ParagraphStyle('body', fontName='Book', fontSize=11.8, leading=16, textColor=INK, spaceAfter=8),
    'small': ParagraphStyle('small', fontName='Book', fontSize=10.5, leading=14.5, textColor=INK, spaceAfter=7),
    'title': ParagraphStyle('title', fontName='Book-Bold', fontSize=26, leading=32, textColor=INK, spaceAfter=19),
    'h2': ParagraphStyle('h2', fontName='Book-Bold', fontSize=21, leading=26, textColor=INK, spaceBefore=8, spaceAfter=16),
    'h3': ParagraphStyle('h3', fontName='Book-Bold', fontSize=13, leading=18, textColor=BLUE, spaceBefore=11, spaceAfter=7, keepWithNext=True),
    'kicker': ParagraphStyle('kicker', fontName='Book-Bold', fontSize=9, leading=13, textColor=BLUE, spaceAfter=9, keepWithNext=True),
    'quote': ParagraphStyle('quote', fontName='Book-Bold', fontSize=12, leading=17, textColor=INK, spaceAfter=0),
    'highlight': ParagraphStyle('highlight', fontName='Book-Bold', fontSize=11, leading=15, textColor=INK, spaceAfter=0),
    'cue-meaning': ParagraphStyle('cue-meaning', fontName='Book-Bold', fontSize=11, leading=15, textColor=TEAL,
        backColor=colors.HexColor('#edf3df'), borderPadding=4, spaceAfter=10),
    'code': ParagraphStyle('code', fontName='Courier', fontSize=9.2, leading=11.8, textColor=INK),
}


def normalize(value):
    return str(value).translate(str.maketrans({'–': '-', '—': '-', '‑': '-', '−': '-', '→': '->', '←': '<-', '↔': '<->', '²': '^2', '³': '^3', 'ⁿ': '^n', '…': '...', '\u00a0': ' '}))


def inline(value):
    value = html.escape(normalize(value), quote=False)
    value = re.sub(r'`([^`]+)`', r'<font name="Courier" size="9.4" backColor="#e8efee">\1</font>', value)
    value = re.sub(r'\*\*([^*]+)\*\*', r'<font color="#377647">\1</font>', value)
    value = re.sub(r'(?<!\*)\*([^*]+)\*(?!\*)', r'<i>\1</i>', value)
    value = re.sub(r'\[([^\]]+)\]\((https?://[^)]+)\)', r'<link href="\2" color="#17625d">\1</link>', value)
    return value


def para(value, style='body'):
    return Paragraph(inline(value), STYLES[style])


def scribble(c, x, y, width, color=GOLD, amplitude=1.6):
    c.saveState()
    c.setStrokeColor(color)
    c.setLineWidth(1.5)
    c.setLineCap(1)
    path = c.beginPath()
    path.moveTo(x, y)
    for i in range(1, max(2, int(width / 3)) + 1):
        dx = min(width, i * 3)
        path.lineTo(x + dx, y + math.sin(dx / 7) * amplitude)
    c.drawPath(path)
    c.restoreState()


def sketch_box(c, x, y, width, height, color=GOLD, fill=None):
    c.saveState()
    c.setStrokeColor(color)
    c.setLineWidth(1.2)
    if fill:
        c.setFillColor(fill)
    c.roundRect(x, y, width, height, 10, stroke=1, fill=bool(fill))
    c.setLineWidth(.4)
    c.roundRect(x + 1.8, y - .7, width - 2.7, height + 1.5, 9, stroke=1, fill=0)
    c.restoreState()


def ribbon(c, label, x, y, color=TEAL, size=10):
    width = pdfmetrics.stringWidth(label, 'Book', size) + 27
    c.saveState()
    c.setFillColor(color)
    path = c.beginPath()
    path.moveTo(x, y)
    path.lineTo(x + width - 10, y + .7)
    path.lineTo(x + width, y + 10)
    path.lineTo(x + width - 10, y + 20)
    path.lineTo(x, y + 19)
    path.close()
    c.drawPath(path, stroke=0, fill=1)
    c.setFillColor(colors.white)
    c.setFont('Book', size)
    c.drawString(x + 9, y + 5.5, label)
    c.restoreState()


class Note(Flowable):
    def __init__(self, value, width=WIDTH, label='REMEMBER THIS', color=TEAL, style='quote'):
        super().__init__()
        self.width, self.label, self.color = width, label, color
        self.body = para(value, style)

    def wrap(self, available_width, available_height):
        self.width = min(self.width, available_width)
        _, self.body_height = self.body.wrap(self.width - 28, available_height)
        self.height = self.body_height + 48
        return self.width, self.height

    def draw(self):
        tint = colors.HexColor('#fff5d9') if self.color == GOLD else colors.HexColor('#f0f5e9')
        sketch_box(self.canv, 0, 0, self.width, self.height, self.color, tint)
        ribbon(self.canv, self.label, 13, self.height - 29, self.color)
        self.body.drawOn(self.canv, 14, 10)


class Label(Flowable):
    def __init__(self, text, color=TEAL):
        super().__init__()
        self.text, self.color = text, color
        self.width, self.height = WIDTH, 25
        self.keepWithNext = True

    def draw(self):
        ribbon(self.canv, self.text, 0, 4, self.color)


def callout(value, width=WIDTH, label='REMEMBER THIS', color=TEAL):
    return Note(value, width, label, color)


def highlight(value, width=WIDTH):
    return Note(value, width, 'WATCH OUT', GOLD, 'highlight')


def image_watermark(canvas, x, y, width, compact=False, cover=False):
    canvas.saveState()
    canvas.setFillAlpha(0.20 if cover else 0.12)
    canvas.setFillColor(PAPER if cover else INK)
    canvas.setFont('Book-Bold', 5.4 if compact else 7)
    canvas.drawRightString(x + width - 9, y + 8, 'LINEARBITS  /  MEMORY LANGUAGE')
    canvas.restoreState()


class PhotoFrame(Flowable):
    def __init__(self, path, width=WIDTH, height=382, viewport=None):
        super().__init__()
        self.width, self.height = width, height
        with PILImage.open(path) as source:
            source = source.convert('RGB')
            stream = io.BytesIO()
            source.save(stream, format='JPEG', quality=92)
        stream.seek(0)
        self.photo = Image(stream)
        self.viewport = viewport or (0, 0, source.width, source.height)
        vx, vy, view_width, view_height = self.viewport
        if min(vx, vy) < 0 or min(view_width, view_height) <= 0 or vx + view_width > source.width or vy + view_height > source.height:
            raise ValueError(f'Illustration viewport is outside the source: {path}')
        self.scale = min((width - 14) / view_width, (height - 14) / view_height)
        self.source_height = source.height
        self.photo.drawWidth = source.width * self.scale
        self.photo.drawHeight = source.height * self.scale

    def draw(self):
        c = self.canv
        sketch_box(c, 0, 0, self.width, self.height, colors.HexColor('#b4c4bf'), colors.white)
        vx, vy, vw, vh = self.viewport
        view_width, view_height = vw * self.scale, vh * self.scale
        x = (self.width - view_width) / 2
        y = (self.height - view_height) / 2
        c.saveState()
        clip = c.beginPath()
        clip.rect(x, y, view_width, view_height)
        c.clipPath(clip, stroke=0)
        self.photo.drawOn(c, x - vx * self.scale, y - (self.source_height - vy - vh) * self.scale)
        c.restoreState()
        c.saveState()
        c.setFillColor(colors.HexColor('#ecd7a3'))
        c.setFillAlpha(.70)
        for tx in [15, self.width - 53]:
            c.saveState()
            c.translate(tx, self.height - 5)
            c.rotate(-8 if tx == 15 else 7)
            c.rect(0, 0, 38, 10, fill=1, stroke=0)
            c.restoreState()
        c.restoreState()
        image_watermark(c, x, y, view_width, self.width < 300)


class CoverFrame(Flowable):
    def __init__(self, path, rule_count, illustrated_count, version):
        super().__init__()
        self.width, self.height = WIDTH, 700
        self.photo = PhotoFrame(path, width=WIDTH - 20, height=330)
        self.rule_count = rule_count
        self.illustrated_count = illustrated_count
        self.version = version

    def draw(self):
        c = self.canv
        ribbon(c, 'THE SCRIBBLE FIELD GUIDE', 0, 673, BLUE, 11)
        c.setFillColor(INK)
        c.setFont('Book', 51)
        c.drawString(0, 612, 'MEMORY')
        c.drawString(0, 552, 'LANGUAGE')
        scribble(c, 2, 540, 345, GOLD, 3)
        c.setFont('Book', 16)
        c.drawString(0, 506, 'Read the scene. Recover the code.')
        self.photo.drawOn(c, 10, 155)
        for x, label, color in [(0, '01  SEE', TEAL), (181, '02  INFER', BLUE), (362, '03  REBUILD', PINK)]:
            ribbon(c, label, x, 114, color, 11)
        c.setFillColor(INK)
        c.setFont('Book', 11)
        c.drawString(0, 85, 'Find the evidence.')
        c.drawString(181, 85, 'Explain the decision.')
        c.drawString(362, 85, 'Write it from memory.')
        scribble(c, 0, 60, WIDTH, BLUE, .7)
        c.setFont('Book', 11)
        c.drawString(0, 37, f'16 foundations   /   {self.rule_count} rule sections   /   12 Go labs')
        c.setFont('Book', 8)
        c.setFillColor(MUTED)
        c.drawString(0, 12, f'{self.illustrated_count} ILLUSTRATED CUES  /  LINEARBITS  /  VISUAL GRAMMAR {self.version}')


class Heading(Paragraph):
    def __init__(self, text, key, level=0, style='title', toc=True):
        super().__init__(inline(text), STYLES[style])
        self.key, self.level, self.label, self.toc = key, level, normalize(text), toc
        self.keepWithNext = True

    def draw(self):
        super().draw()
        if self.style.fontSize > 15:
            scribble(self.canv, 0, -5, min(155, self.width * .45), GOLD)


class EntryAnchor(Flowable):
    def __init__(self, key):
        super().__init__()
        self.key = key
        self.width = self.height = 0

    def draw(self):
        self.canv.bookmarkPage(self.key)
        self.canv._doctemplate.entry_pages[self.key] = self.canv.getPageNumber()


class BookDoc(BaseDocTemplate):
    def __init__(self, target):
        super().__init__(str(target), pagesize=PAGE, leftMargin=MARGIN, rightMargin=MARGIN,
            topMargin=42, bottomMargin=42, title='Memory Language - Scribble Field Guide',
            author='Ahmed Abdelmaaboud', subject='Visual grammar and twelve tested Go algorithm labs', pageCompression=1)
        self.entry_pages = {}
        self.heading_pages = {}
        self.current_section = 'READ THE SCENE. RECOVER THE CODE.'
        frame = Frame(MARGIN, 42, WIDTH, 708, leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)
        self.addPageTemplates(PageTemplate(id='book', frames=frame, onPage=self.paper, onPageEnd=self.footer))

    def paper(self, c, doc):
        c.saveState()
        c.setFillColor(PAPER)
        c.rect(0, 0, *PAGE, fill=1, stroke=0)
        c.setStrokeColor(RULE)
        c.setLineWidth(.35)
        for y in range(48, 755, 24):
            c.line(0, y, PAGE[0], y)
        c.setStrokeColor(colors.HexColor('#eed1c8'))
        c.setLineWidth(.65)
        c.line(25, 38, 25, 762)
        c.saveState()
        c.setFillColor(TEAL)
        c.setFillAlpha(.045)
        c.translate(PAGE[0] / 2, PAGE[1] / 2)
        c.rotate(32)
        c.setFont('Book', 62)
        c.drawCentredString(0, 0, 'LINEARBITS')
        c.restoreState()
        c.restoreState()

    def footer(self, c, doc):
        if doc.page == 1:
            return
        c.saveState()
        c.setFillColor(MUTED)
        c.setFont('Book', 7)
        c.drawString(MARGIN, 770, 'MEMORY LANGUAGE  /  FIELD NOTES')
        label = self.current_section
        while pdfmetrics.stringWidth(label, 'Book', 7) > 265:
            label = label[:-5] + '...'
        c.drawRightString(PAGE[0] - MARGIN, 770, label)
        c.setFont('Book', 7.5)
        c.drawString(MARGIN, 19, 'LINEARBITS  /  SEE. INFER. REBUILD.')
        c.setFillColor(colors.HexColor('#f8d96f'))
        c.roundRect(PAGE[0] - MARGIN - 30, 12, 30, 20, 6, fill=1, stroke=0)
        c.setFillColor(INK)
        c.setFont('Book', 10)
        c.drawCentredString(PAGE[0] - MARGIN - 15, 18, str(doc.page))
        c.restoreState()

    def afterFlowable(self, flowable):
        if isinstance(flowable, Heading):
            self.current_section = ' '.join(flowable.label.upper().split())
            self.heading_pages[flowable.key] = self.page
            self.canv.bookmarkPage(flowable.key)
            self.canv.addOutlineEntry(flowable.label, flowable.key, level=flowable.level)
            if flowable.toc:
                self.notify('TOCEntry', (flowable.level, flowable.label, self.page, flowable.key))


class BookContents(TableOfContents):
    def wrap(self, available_width, available_height):
        result = super().wrap(available_width, available_height)
        positions = []
        row = 0
        for level, *_ in self._lastEntries:
            row += bool(self.getLevelStyle(level).spaceBefore)
            positions.append(row)
            row += 1
        spans = [('NOSPLIT', (0, positions[index]), (-1, positions[index + 1]))
                 for index in range(len(self._lastEntries) - 1)
                 if self._lastEntries[index + 1][0] > self._lastEntries[index][0]]
        self._table.setStyle(TableStyle(spans))
        return result


class IndexItem(Flowable):
    def __init__(self, entry):
        super().__init__()
        self.entry = entry
        self.label = Paragraph(inline(entry['title']), ParagraphStyle('index-label', parent=STYLES['small'], fontSize=10, leading=13.5))

    def wrap(self, available_width, available_height):
        self.width = available_width
        _, self.height = self.label.wrap(available_width - 27, available_height)
        return self.width, self.height

    def draw(self):
        self.label.drawOn(self.canv, 0, 0)
        key = 'entry-' + self.entry['key']
        page = self.canv._doctemplate.entry_pages[key]
        self.canv.setFont('Book', 8.7)
        self.canv.setFillColor(TEAL)
        self.canv.drawRightString(self.width, 2, str(page))
        self.canv.linkRect('', key, (0, 0, self.width, self.height), relative=1, thickness=0)


def reference_index(entries):
    entries = sorted(entries, key=lambda entry: entry['title'].lower())
    rows = [[IndexItem(entry) for entry in entries[i:i + 2]] for i in range(0, len(entries), 2)]
    if len(rows[-1]) == 1:
        rows[-1].append('')
    table = Table(rows, colWidths=[WIDTH / 2] * 2, hAlign='LEFT')
    table.setStyle(TableStyle([('VALIGN', (0, 0), (-1, -1), 'TOP'), ('TOPPADDING', (0, 0), (-1, -1), 1), ('BOTTOMPADDING', (0, 0), (-1, -1), 1), ('LEFTPADDING', (0, 0), (-1, -1), 0), ('RIGHTPADDING', (0, 0), (-1, -1), 12)]))
    return table


class WritingArea(Flowable):
    def __init__(self, height, label):
        super().__init__()
        self.width, self.height, self.label = WIDTH, height, label

    def draw(self):
        c = self.canv
        sketch_box(c, 0, 0, WIDTH, self.height, BLUE, PAPER)
        c.setFont('Book', 11)
        c.setFillColor(MUTED)
        c.drawString(12, self.height - 20, self.label)
        c.setStrokeColor(RULE)
        for y in range(18, int(self.height) - 33, 24):
            c.line(12, y, WIDTH - 12, y)


def blocks(items, width=WIDTH, depth=0):
    result = []
    for item in items:
        kind = item['kind']
        if kind == 'paragraph':
            if not re.fullmatch(r'\[\[diagram:[a-z-]+\]\]', item['text']):
                result.append(para(item['text']))
        elif kind == 'heading':
            result.append(Label(item['text'].upper(), PINK if item['text'].lower() == 'try it' else BLUE))
        elif kind == 'quote':
            result.extend([callout(item['text'], width), Spacer(1, 10)])
        elif kind == 'list':
            for n, child in enumerate(item['items'], 1):
                prefix = f'{n}.' if item['ordered'] else '-'
                style = ParagraphStyle('list', parent=STYLES['body'], leftIndent=12 + depth * 10, firstLineIndent=-10, spaceAfter=5)
                result.append(Paragraph(inline(prefix + ' ' + child['text']), style))
                result.extend(blocks(child.get('children', []), width, depth + 1))
        elif kind == 'table':
            rows = [item['header']] + item['rows']
            columns = len(rows[0])
            table = Table([[para(cell, 'small') for cell in row] for row in rows], colWidths=[width / columns] * columns, repeatRows=1, hAlign='LEFT')
            table.setStyle(TableStyle([('VALIGN', (0, 0), (-1, -1), 'TOP'), ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#e7efdc')), ('ROWBACKGROUNDS', (0, 1), (-1, -1), [PAPER, colors.HexColor('#f3f7f9')]), ('LINEBELOW', (0, 0), (-1, -1), .4, RULE), ('LEFTPADDING', (0, 0), (-1, -1), 7), ('RIGHTPADDING', (0, 0), (-1, -1), 7), ('TOPPADDING', (0, 0), (-1, -1), 7), ('BOTTOMPADDING', (0, 0), (-1, -1), 7)]))
            result.extend([table, Spacer(1, 9)])
        elif kind == 'code':
            result.append(code_block(item['text']))
    return result


def code_block(source):
    token = re.compile(r'("(?:\\.|[^"\\])*"|\b(?:func|type|struct|map|range|if|else|for|return|nil|true|false|make|len|append|var|const|int|bool|uint64)\b|\b\d+\b)')
    rendered = []
    for line in source.splitlines():
        parts = token.split(line)
        chunks = []
        for index, part in enumerate(parts):
            text = html.escape(part, quote=False).replace(' ', '&#160;')
            if index % 2:
                color = '#8d5c20' if part.startswith('"') or part.isdigit() else '#17625d'
                text = f'<font color="{color}">{text}</font>'
            chunks.append(text)
        rendered.append(''.join(chunks) or '&#160;')
    p = Paragraph('<br/>'.join(rendered), STYLES['code'])
    table = Table([[p]], colWidths=[WIDTH])
    table.setStyle(TableStyle([('BACKGROUND', (0, 0), (-1, -1), colors.HexColor('#f2f6f7')), ('BOX', (0, 0), (-1, -1), .8, BLUE), ('LINEBEFORE', (0, 0), (0, -1), 3, BLUE), ('LEFTPADDING', (0, 0), (-1, -1), 13), ('TOPPADDING', (0, 0), (-1, -1), 12), ('BOTTOMPADDING', (0, 0), (-1, -1), 12)]))
    return table


def scaled(drawing, width=WIDTH):
    factor = width / drawing.width
    drawing.scale(factor, factor)
    drawing.width *= factor
    drawing.height *= factor
    return drawing


def export_diagram(drawing, key, public):
    relative = f'/downloads/memory-language-diagrams/{key}.svg'
    target = public / relative.lstrip('/')
    target.parent.mkdir(parents=True, exist_ok=True)
    renderSVG.drawToFile(drawing, str(target))
    tree = ET.parse(target)
    root = tree.getroot()
    ns = '{http://www.w3.org/2000/svg}'
    metadata = drawing.diagram_metadata
    root.set('role', 'img')
    root.set('aria-labelledby', f'{key}-title {key}-description')
    title = ET.Element(ns + 'title', id=f'{key}-title')
    title.text = metadata.get('title', key.replace('-', ' ').title())
    description = ET.Element(ns + 'desc', id=f'{key}-description')
    def visible_labels(node):
        if hasattr(node, 'text'):
            yield str(node.text)
        for child in getattr(node, 'contents', []):
            yield from visible_labels(child)
    description.text = metadata.get('description') or '; '.join(visible_labels(drawing))
    root.insert(0, title)
    root.insert(1, description)
    definitions = ET.SubElement(root, ns + 'defs')
    style = ET.SubElement(definitions, ns + 'style', type='text/css')
    font = base64.b64encode(HAND_FONT.read_bytes()).decode('ascii')
    style.text = '@font-face{font-family:Excalifont;src:url(data:font/ttf;base64,' + font + ') format("truetype");}'
    ET.register_namespace('', 'http://www.w3.org/2000/svg')
    tree.write(target, encoding='utf-8', xml_declaration=True)
    return relative


def make_cover(source, path, rule_count, illustrated_count, version):
    cover = PILImage.new('RGB', (900, 1200), '#fffdf7')
    draw = ImageDraw.Draw(cover)
    title = ImageFont.truetype(str(HAND_FONT), 82)
    small = ImageFont.truetype(str(HAND_FONT), 23)
    for y in range(60, 1180, 36):
        draw.line((0, y, 900, y), fill='#dbe6ed', width=1)
    draw.line((37, 20, 37, 1180), fill='#eed1c8', width=2)
    draw.polygon([(63, 45), (575, 45), (592, 65), (575, 85), (63, 85)], fill='#336a99')
    draw.text((78, 51), 'THE SCRIBBLE FIELD GUIDE', font=small, fill='#ffffff')
    draw.text((62, 120), 'MEMORY\nLANGUAGE', font=title, fill='#25302e', spacing=6)
    draw.line([(65 + x, 325 + math.sin(x / 10) * 3) for x in range(570)], fill='#d99224', width=4)
    draw.text((64, 350), 'Read the scene. Recover the code.', font=small, fill='#25302e')
    with PILImage.open(source).convert('RGB') as photo:
        photo.thumbnail((750, 545))
        draw.rounded_rectangle((62, 402, 838, 964), radius=12, fill='white', outline='#b4c4bf', width=2)
        cover.paste(photo, ((900 - photo.width) // 2, 410 + (545 - photo.height) // 2))
    for x in (85, 750):
        draw.polygon([(x, 391), (x + 62, 400), (x + 60, 421), (x - 2, 412)], fill='#ecd7a3')
    for x, label, fill in [(65, '01  SEE', '#377647'), (331, '02  INFER', '#336a99'), (590, '03  REBUILD', '#b44173')]:
        draw.polygon([(x, 996), (x + 216, 996), (x + 230, 1016), (x + 216, 1036), (x, 1036)], fill=fill)
        draw.text((x + 12, 1002), label, font=small, fill='white')
    draw.text((64, 1080), f'16 foundations / {rule_count} rule sections / 12 Go labs', font=small, fill='#25302e')
    draw.text((64, 1140), f'{illustrated_count} ILLUSTRATED CUES / LINEARBITS / VISUAL GRAMMAR {version}', font=ImageFont.truetype(str(HAND_FONT), 17), fill='#52645f')
    cover.save(path, 'WEBP', quality=91)


def render(data, public, output, cover):
    entries = {entry['key']: entry for entry in data['entries']}
    illustrated_count = len(entries)
    viewports = json.loads((Path(__file__).parent / 'art-viewports.json').read_text())
    diagrams = []
    concepts = ['room-sentence', 'evidence-inference-code', 'independent-signals', 'algorithm-to-scene', 'recall-loop', 'alias-vs-copy', 'dp-directions', 'window-vs-pointers', 'rollback']
    for key in concepts:
        diagrams.append(export_diagram(concept_diagram(key), key, public))
    for example in data['examples']:
        diagrams.append(export_diagram(problem_diagram(example), example['id'], public))
    art = lambda key: public / entries[key]['art']['thumb'].lstrip('/')
    def art_frame(key, **options):
        viewport = viewports.get(key)
        path = public / entries[key]['art']['sheet'].lstrip('/') if viewport else art(key)
        return PhotoFrame(path, viewport=viewport, **options)
    make_cover(art('inference/cache-carrier'), cover, len(data['grammar']['sections']), illustrated_count, data['version'])
    story = [CoverFrame(art('inference/cache-carrier'), len(data['grammar']['sections']), illustrated_count, data['version']), PageBreak()]
    doc = BookDoc(output)
    story.extend([Heading('Open the room.\nRecover the code.', 'welcome'),
        para('VISUAL EDITION  /  GRAMMAR ' + data['version'], 'kicker'),
        callout('Read the picture. Explain the decision. Rebuild the algorithm.'), Spacer(1, 18),
        scaled(concept_diagram('evidence-inference-code')), Spacer(1, 20),
        para(f'Learn in 16 short foundations. Practise with 12 Go labs. Look up {illustrated_count} illustrated cues in the atlas and library.'),
        para('The complete rules reference includes every canonical section: room laws, casting, inference, authoring, prompt templates, QA and retrieval. Each section starts with a one-sentence summary.'),
        para('The scenes prompt memory. Labeled diagrams explain the steps; their labels are teaching aids, not room cues. Each tested Go 1.23-compatible lab states its contract, complexity and edge cases.'),
        para('Read a scene, explain the decision, then hide the solution and rebuild it. Use the contents, rules directory or illustrated index to jump straight to what you need.'), PageBreak(),
        Heading('Contents', 'contents', toc=False)])
    toc = BookContents()
    toc.tableStyle.add('TOPPADDING', (0, 0), (-1, -1), 1)
    toc.tableStyle.add('BOTTOMPADDING', (0, 0), (-1, -1), 1)
    toc.levelStyles = [ParagraphStyle('toc', parent=STYLES['body'], leading=17, spaceBefore=4, keepWithNext=True), ParagraphStyle('toc-sub', parent=STYLES['small'], leftIndent=12, leading=15, spaceBefore=1)]
    story.extend([toc, PageBreak()])
    chapter_art = ['setting/key-cabinet','inference/cache-carrier','setting/pantry-run','prop/map-bare-tag-vs-keyed-tag','beacon/greedy-grab','beacon/big-head','difficulty/hard','beacon/magnifying-glass','inference/order-matters','setting/ticket-hallway','beacon/rolled-sheet','beacon/two-windows','inference/undo-checkpoint','inference/shared-handle','beacon/re-link','inference/independent-copy']
    sections = data['manuscript']['sections']
    chapters = []
    for section in sections:
        if section['level'] == 2:
            chapters.append([section])
        elif chapters:
            chapters[-1].append(section)
    for number, group in enumerate(chapters, 1):
        chapter = group[0]
        first = list(chapter['blocks'])
        quotes = [item for section in group for item in section['blocks'] if item['kind'] == 'quote']
        paragraphs = [item for item in first if item['kind'] == 'paragraph' and not item['text'].startswith('[[diagram:')]
        intro = paragraphs[0] if paragraphs else None
        illustration = PhotoFrame(public / f'assets/memory-language/book-problems/{"two-sum" if number == 1 else "house-robber"}.webp', height=330) if number in (1, 8) else art_frame(chapter_art[number - 1], height=330)
        story.extend([para(f'FOUNDATION {number:02d}', 'kicker'), Heading(chapter['title'], 'chapter-' + chapter['id']), illustration, Spacer(1, 14)])
        if quotes:
            story.append(callout(quotes[0]['text']))
        if intro:
            story.extend([Spacer(1, 12), para(intro['text'])])
        story.extend([PageBreak(), para(f'{number:02d}  /  {chapter["title"]}', 'kicker')])
        lesson = []
        keys = [match.group(1) for section in group for item in section['blocks'] if item['kind'] == 'paragraph' for match in [re.fullmatch(r'\[\[diagram:([a-z-]+)\]\]', item['text'])] if match]
        if keys:
            lesson.extend([scaled(concept_diagram(keys[0]), width=500), Spacer(1, 13)])
        for index, section in enumerate(group):
            if index:
                lesson.append(Label(section['title'].upper(), PINK if section['title'].lower() == 'try it' else BLUE))
            remaining = [item for item in section['blocks'] if item is not intro and (not quotes or item is not quotes[0])]
            lesson.extend(blocks(remaining))
        story.append(KeepInFrame(WIDTH, 677, lesson, mode='shrink', hAlign='LEFT'))
        story.append(PageBreak())
    topics = [('arrays', 'Arrays', 'Store the invariant as you scan.'), ('linked-lists', 'Linked lists', 'Save the link before changing the chain.'), ('graphs', 'Graphs', 'Choose a frontier and mark the state precisely.'), ('dp', 'Dynamic programming', 'Define the state, then choose the dependency order.')]
    for n, (topic, title, promise) in enumerate(topics, 17):
        group = [example for example in data['examples'] if example['topic'] == topic]
        for index, example in enumerate(group):
            if index == 0:
                story.append(Heading(f'{n}. {title}', 'labs-' + topic, style='kicker'))
            story.extend([para(f'{title.upper()}  /  GO LAB {index + 1} OF 3', 'kicker'), Heading(example['title'], 'problem-' + example['id'], level=1, style='h2'), PhotoFrame(public / example['scene']['path'].lstrip('/'), height=220 if example['scene']['sceneNote'] else 235), Spacer(1, 8), *([para(example['scene']['sceneNote'], 'small')] if example['scene']['sceneNote'] else []), scaled(problem_diagram(example), width=500), Spacer(1, 8), callout(example['remember'])])
            story.extend([Spacer(1, 10), para('  →  '.join(f'**{step_number + 1}.** {step}' for step_number, step in enumerate(example['steps'])), 'small')])
            story.extend([PageBreak(), para(f'{example["title"].upper()}  /  REBUILD IN GO', 'kicker'), Label('RECOGNIZE IT'), para(example['task']), Label('TRACE IT', BLUE), para('**Trace:** `' + example['example']['input'] + '`  **Result:** `' + example['example']['output'] + '`')])
            source = (example['sharedCode'] + '\n\n' if example['sharedCode'] else '') + example['code']
            story.extend([Label('REBUILD IN GO', BLUE), code_block(source), Spacer(1, 12)])
            story.append(highlight('**Contract & edge cases:** ' + example['guard']))
            story.append(Spacer(1, 7))
            story.append(para(f'**Time:** {example["time"]}    **Extra space:** {example["space"]}', 'small'))
            story.append(PageBreak())
    story.extend([Heading('Inference atlas', 'atlas'), para('One visible relationship. One justified inference. Keep the deciding detail in view.'), scaled(concept_diagram('evidence-inference-code')), Spacer(1, 20), callout('Emotion supports the action. Physical evidence carries the inference.'), Spacer(1, 20), para('Each page keeps the observation, inference, code consequence and nearest alternative together. These cues deepen a scene; they do not replace its owner, setting, focal action or runtime environment.'), PageBreak()])
    for cue in data['showcase']['inferences']:
        key = 'inference/' + cue['id']
        story.extend([EntryAnchor('entry-' + key), para('INFERENCE ATLAS', 'kicker'), Heading(cue['name'], 'inference-' + cue['id'], level=1, style='h2', toc=False), art_frame(key, height=265), Spacer(1, 10), callout(cue['code'], label='CODE CONSEQUENCE', color=BLUE), Spacer(1, 10)])
        for label, field in [('See', 'observation'), ('Infer', 'inference'), ('Deciding detail', 'guard'), ('Nearest alternative', 'nearMiss')]:
            story.append(highlight(f'**{label}:** {cue[field]}') if field == 'guard' else para(f'**{label}:** {cue[field]}', 'small'))
            if field == 'guard':
                story.append(Spacer(1, 6))
        story.append(para('**To justify that alternative:** ' + cue['nearMissRequires'], 'small'))
        story.append(PageBreak())
    story.extend([Heading('Meet the cast', 'cast'), para('Owners bind a specific domain or technique. Humans can perform any owner-free beacon; their faces certify the action, not the algorithm.'), scaled(concept_diagram('room-sentence')), Spacer(1, 18), callout('Keep the identity stable. Let the action explain the technique.'), PageBreak()])
    for index, person in enumerate(data['cast']):
        story.extend([para(('OWNER' if person['owner'] else 'HUMAN PERFORMER') + '  /  ' + person['name'], 'kicker'), PhotoFrame(public / person['art'].lstrip('/'), height=225), Spacer(1, 8), para(person['role'], 'small'), Spacer(1, 12)])
        if index % 2 == 1 or index == len(data['cast']) - 1:
            story.append(PageBreak())
    story.extend([Heading('Illustrated cue library', 'library'), para('The shared grammar is the source of these cards. Each cue keeps its meaning and guard; the index links directly to every illustrated entry.'), scaled(concept_diagram('independent-signals')), Spacer(1, 20), callout('Decode each channel independently. Verify their combination against the code.'), PageBreak()])
    for category in data['categories']:
        group = [e for e in data['entries'] if e['category'] == category and e['kind'] != 'inference']
        if not group:
            continue
        story.extend([Heading(category, 'category-' + re.sub(r'\W+', '-', category.lower()), style='h2'), para(data['categoryRules'][category]['rule'], 'small')])
        for index, entry in enumerate(group):
            details = [EntryAnchor('entry-' + entry['key']), para(entry['kindLabel'], 'kicker'), para(entry['title'], 'h3'), para(entry['meaning'], 'cue-meaning')]
            details += [para('**' + fact['label'] + ':** ' + fact['value'], 'small') for fact in entry['facts'] if fact['label'].lower() != 'id' and normalize(fact['value']).strip().rstrip('.').lower() != normalize(entry['meaning']).strip().rstrip('.').lower()]
            card = Table([[art_frame(entry['key'], width=250, height=205), details]], colWidths=[263, WIDTH - 263], hAlign='LEFT')
            card.setStyle(TableStyle([('VALIGN', (0, 0), (-1, -1), 'TOP'), ('LEFTPADDING', (0, 0), (-1, -1), 0), ('RIGHTPADDING', (0, 0), (-1, -1), 7), ('TOPPADDING', (0, 0), (-1, -1), 8), ('BOTTOMPADDING', (0, 0), (-1, -1), 18), ('LINEBELOW', (0, 0), (-1, -1), .5, RULE)]))
            story.append(card)
        story.append(PageBreak())
    story.extend(build_rule_reference(data['grammar'], data['ruleSummaries'], Heading)[1:])
    story.append(PageBreak())
    story.extend([Heading('Draw your room', 'worksheet-draw'), para('Start with the code and its invariant. Build the scene only after the method is clear.'), WritingArea(300, 'Large scene frame'), Spacer(1, 12), WritingArea(80, 'Setting / focal action / one connected oddity'), Spacer(1, 12), WritingArea(80, 'Benefit / harm / people / visible causes / counterfactual'), Spacer(1, 12), WritingArea(65, 'Difficulty stripes / verified runtime environment'), PageBreak(), Heading('Recall and repair', 'worksheet-recall'), para('Close the notes. Recover the decision before looking at the code.'), WritingArea(135, 'What can I see? What follows? What code runs next?'), Spacer(1, 12), WritingArea(135, 'Invariant / boundary / empty or invalid input'), Spacer(1, 12), WritingArea(135, 'Nearest alternative / deciding visible detail'), Spacer(1, 12), WritingArea(110, 'Trace a tiny example and repair one weak cue'), PageBreak(), Heading('Illustrated index', 'index'), para('Every entry links to its illustrated page. Use the PDF bookmarks to jump between foundations, Go labs and reference sections.'), reference_index(data['entries']), PageBreak(), Heading('Make the next room yours', 'closing'), scaled(concept_diagram('recall-loop')), Spacer(1, 24), callout('A memorable scene brings back a decision you can explain.'), Spacer(1, 20), para('Trace one of the twelve Go labs. Hide the page, redraw the scene, and recover the invariant and update order. Then test an edge case and repair the part you could not explain.'), para('The source of truth remains the algorithm and its contract. The room helps you retrieve it.'), para('More rooms and the living guide: [linearbits.com/learn/memory-language](https://linearbits.com/learn/memory-language)', 'small')])
    doc.multiBuild(story)
    reader = PdfReader(output)
    page_ids = {page.indirect_reference.idnum for page in reader.pages}
    for number, page in enumerate(reader.pages, 1):
        text = page.extract_text() or ''
        if number > 1 and len(text.strip()) < 35:
            raise ValueError(f'Unexpected blank page: {number}')
        if '\ufffd' in text or '\u25a0' in text or '\x00' in text:
            raise ValueError(f'Unsupported glyph on page {number}')
        for annotation in page.get('/Annots', []):
            annotation = annotation.get_object()
            destination = annotation.get('/Dest')
            if destination and isinstance(destination, list) and destination[0].idnum not in page_ids:
                raise ValueError(f'Broken internal link on page {number}')
    for entry in data['entries']:
        page = doc.entry_pages.get('entry-' + entry['key'])
        if not page or normalize(entry['title']) not in normalize(reader.pages[page - 1].extract_text()):
            raise ValueError('Missing illustrated index destination: ' + entry['key'])
    toc_pages = reader.pages[doc.heading_pages['contents'] - 1:doc.heading_pages['chapter-1'] - 1]
    for number, (topic, title, _) in enumerate(topics, 17):
        first_lab = next(example['title'] for example in data['examples'] if example['topic'] == topic)
        for page in toc_pages:
            text = normalize(page.extract_text())
            if f'{number}. {title}' in text and normalize(first_lab) not in text:
                raise ValueError('Contents heading separated from its first lab: ' + title)
    all_text = '\n'.join(page.extract_text() or '' for page in reader.pages)
    for example in data['examples']:
        signature = next(line for line in example['code'].splitlines() if line.startswith('func '))
        if normalize(example['title']) not in normalize(all_text) or signature not in all_text:
            raise ValueError('Missing Go lab or source signature: ' + example['id'])
    rules_start = doc.heading_pages['rules']
    rules_end = doc.heading_pages['worksheet-draw'] - 1
    def reference_body(page):
        text = (page.extract_text() or '').removeprefix('LINEARBITS\n')
        body, separator, _ = text.rpartition('\nMEMORY LANGUAGE  /  FIELD NOTES\n')
        if not separator:
            raise ValueError('Missing expected running header while validating rules')
        return body
    rule_text = normalize_rule_text('\n'.join(reference_body(page) for page in reader.pages[rules_start - 1:rules_end]))
    compact_rules = re.sub(r'\s+', '', rule_text)
    rule_leaves = list(iter_rule_leaves(data['grammar']))
    if len(rule_leaves) != data['grammarCoverage']['leafCount']:
        raise ValueError('Grammar leaf inventory does not match the source inventory')
    missing = []
    for identity, source_text in rule_leaves:
        expected = re.sub(r'\s+', '', normalize_rule_text(source_text))
        if expected and expected not in compact_rules:
            missing.append((identity, source_text[:160]))
    if missing:
        raise ValueError('Canonical rules missing from rendered PDF: ' + json.dumps(missing[:15]))
    for section in data['grammar']['sections']:
        if 'rules-' + section['id'] not in doc.heading_pages:
            raise ValueError('Missing grammar section destination: ' + section['id'])
    return {'pageCount': len(reader.pages), 'diagrams': diagrams,
        'ruleReference': {'firstPage': rules_start, 'lastPage': rules_end,
            'sectionCount': len(data['grammar']['sections']), 'verifiedLeaves': len(rule_leaves)}}


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    for flag in ['data', 'public', 'pdf', 'cover', 'result']:
        parser.add_argument('--' + flag, type=Path, required=True)
    args = parser.parse_args()
    result = render(json.loads(args.data.read_text()), args.public, args.pdf, args.cover)
    args.result.write_text(json.dumps(result))
    print(f'Rendered {result["pageCount"]} pages and {len(result["diagrams"])} SVG diagrams.')
