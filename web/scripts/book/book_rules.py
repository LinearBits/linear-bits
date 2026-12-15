"""Complete, paginated canonical rules with source-leaf validation helpers."""

import html
import re
import unicodedata
from pathlib import Path

import reportlab
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.pdfmetrics import Font
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import CondPageBreak, Flowable, PageBreak, Paragraph, Spacer


INK = colors.HexColor('#25352d')
GREEN = colors.HexColor('#377647')
BLUE = colors.HexColor('#2b6490')
MUTED = colors.HexColor('#596e68')
RULE = colors.HexColor('#cbdcd6')
PAPER = colors.HexColor('#fffdf5')

EMOJI_NAMES = {
    '🦡': '(badger)', '🦖': '(dinosaur)', '🐢': '(tortoise)',
    '🎒': '(backpack)', '🕵': '(detective)', '🧶': '(yarn)',
    '👧': '(girl)', '🥾': '(boot)', '🍩': '(doughnut)',
    '⛓': '(chain)', '💪': '(strength)', '🧙': '(wizard)',
}
NORMALIZED_GLYPHS = str.maketrans({
    '–': '-', '—': '-', '‑': '-', '−': '-', '→': '->', '←': '<-',
    '↔': '<->', '⇒': '=>', '≤': '<=', '≥': '>=', '²': '^2',
    '³': '^3', 'ⁿ': '^n', '…': '...', '′': "'", '’': "'", '‘': "'",
    '“': '"', '”': '"', '\u00a0': ' ', '\ufe0f': '',
    'α': 'alpha',
})
DISPLAY_GLYPHS = str.maketrans({
    'α': 'alpha', '′': "'", 'ⁿ': '^n', '→': '->', '←': '<-',
    '↔': '<->', '⇒': '=>',
})
INLINE = re.compile(
    r'(?P<code>`[^`\n]+`)|'
    r'(?P<link>\[[^\]\n]+\]\((?:https?://|#)[^)\n]+\))|'
    r'(?P<strong>\*\*[^\n]+?\*\*)|'
    r'(?P<italic>(?<!\w)_[^_\n]+_(?!\w)|(?<!\*)\*[^*\n]+\*(?!\*))'
)
SECTION_REFERENCE = re.compile(r'§\s*(\d+[a-z]?(?:\.\d+)*)')


def _display_text(value):
    text = str(value).replace('\ufe0f', '').translate(DISPLAY_GLYPHS)
    for character, name in EMOJI_NAMES.items():
        text = text.replace(character, name)
    return re.sub(r'\\([*_`|\[\]\\])', r'\1', text)


def _plain_markdown(value):
    text = str(value)
    result = []
    position = 0
    for match in INLINE.finditer(text):
        result.append(text[position:match.start()])
        token = match.group()
        if match.lastgroup == 'code':
            result.append(token[1:-1])
        elif match.lastgroup == 'link':
            result.append(_plain_markdown(token[1:token.index('](')]))
        elif match.lastgroup == 'strong':
            result.append(_plain_markdown(token[2:-2]))
        else:
            result.append(_plain_markdown(token[1:-1]))
        position = match.end()
    result.append(text[position:])
    return ''.join(result)


def normalize_rule_text(value):
    """Compare source and PDF text, ignoring Markdown, spacing and glyph variants.

    Case, typographic quotes/dashes/arrows, superscripts and compatibility forms
    are normalized; roster emoji become the explicit names printed in the PDF.
    Code identifiers, numeric bounds, section signs and inequality meanings remain.
    """
    text = _plain_markdown(_display_text(value)).translate(NORMALIZED_GLYPHS)
    text = unicodedata.normalize('NFKC', text)
    return ' '.join(text.split()).casefold()


def iter_rule_leaves(grammar):
    """Yield (stable_id, raw_text) for every source title and textual AST leaf."""
    yield 'grammar/title', f'{grammar["title"]} — {grammar["version"]}'

    def walk(blocks, prefix):
        for index, block in enumerate(blocks):
            key = f'{prefix}/block/{index}'
            if 'text' in block:
                yield key, block['text']
            if block['kind'] == 'list':
                for item_index, item in enumerate(block['items']):
                    item_key = f'{key}/item/{item_index}'
                    yield item_key, item['text']
                    yield from walk(item.get('children', []), item_key)
            elif block['kind'] == 'table':
                for column, cell in enumerate(block['header']):
                    yield f'{key}/header/{column}', cell
                for row_index, row in enumerate(block['rows']):
                    for column, cell in enumerate(row):
                        yield f'{key}/row/{row_index}/cell/{column}', cell

    yield from walk(grammar['intro'], 'intro')
    for section in grammar['sections']:
        key = f'section/{section["id"]}'
        title = section['title']
        if section.get('number'):
            title = f'{section["number"]}. {title}'
        yield f'{key}/title', title
        yield from walk(section['blocks'], key)


def _register_fonts():
    fonts = Path(reportlab.__file__).parent / 'fonts'
    if 'ReferenceSymbols' not in pdfmetrics.getRegisteredFontNames():
        pdfmetrics.registerFont(TTFont('ReferenceSymbols', str(fonts / 'Vera.ttf')))
        pdfmetrics.registerFont(Font('ReferenceMono', 'Courier', 'WinAnsiEncoding'))
        pdfmetrics.registerFontFamily('ReferenceSymbols', normal='ReferenceSymbols',
                                      bold='ReferenceSymbols', italic='ReferenceSymbols',
                                      boldItalic='ReferenceSymbols')
        pdfmetrics.registerFontFamily('ReferenceMono', normal='ReferenceMono',
                                      bold='ReferenceMono', italic='ReferenceMono',
                                      boldItalic='ReferenceMono')


def _font_text(value, default_font='Book'):
    text = _display_text(value)
    default = pdfmetrics.getFont(default_font)
    supported = getattr(default.face, 'charToGlyph', None)
    result = []
    for character in text:
        escaped = html.escape(character, quote=False)
        if supported is not None:
            fallback = not character.isspace() and ord(character) not in supported
        else:
            try:
                character.encode('cp1252')
                fallback = False
            except UnicodeEncodeError:
                fallback = True
        result.append(f'<font name="ReferenceSymbols">{escaped}</font>' if fallback else escaped)
    return ''.join(result)


def _reference_key(number, section_ids):
    while number:
        key = number.replace('.', '-')
        if key in section_ids:
            return 'rules-' + key
        if '.' not in number:
            break
        number = number.rsplit('.', 1)[0]
    return None


def _text_markup(value, section_ids):
    parts = []
    position = 0
    for match in SECTION_REFERENCE.finditer(value):
        parts.append(_font_text(value[position:match.start()]))
        text = _font_text(match.group())
        key = _reference_key(match.group(1), section_ids)
        parts.append(f'<link href="#{key}" color="#2b6490">{text}</link>' if key else text)
        position = match.end()
    parts.append(_font_text(value[position:]))
    return ''.join(parts)


def _markup(value, section_ids):
    text = str(value)
    parts = []
    position = 0
    for match in INLINE.finditer(text):
        parts.append(_text_markup(text[position:match.start()], section_ids))
        token = match.group()
        if match.lastgroup == 'code':
            code = _font_text(token[1:-1], 'ReferenceMono')
            parts.append(f'<font name="ReferenceMono" size="9.8" color="#285449">{code}</font>')
        elif match.lastgroup == 'link':
            label, url = token[1:-1].split('](', 1)
            label = _markup(label, section_ids)
            if url.startswith('http'):
                parts.append(f'<link href="{html.escape(url, quote=True)}" color="#2b6490">{label}</link>')
            else:
                parts.append(label)
        elif match.lastgroup == 'strong':
            parts.append(f'<font color="#377647">{_markup(token[2:-2], section_ids)}</font>')
        else:
            parts.append(_markup(token[1:-1], section_ids))
        position = match.end()
    parts.append(_text_markup(text[position:], section_ids))
    return ''.join(parts)


class RuleSeparator(Flowable):
    def __init__(self, space=9):
        super().__init__()
        self.height = space

    def wrap(self, width, height):
        self.width = width
        return width, self.height

    def draw(self):
        self.canv.setStrokeColor(RULE)
        self.canv.setLineWidth(.45)
        self.canv.line(0, self.height / 2, self.width, self.height / 2)


class RuleDirectoryItem(Flowable):
    def __init__(self, section, summary, styles, section_ids):
        super().__init__()
        self.key = 'rules-' + section['id']
        self.indent = 12 if section['level'] == 3 else 0
        label = section['title']
        if section.get('number'):
            label = f'{section["number"]}. {label}'
        self.title = Paragraph(_markup(label, section_ids), styles['directory-title'])
        self.summary = Paragraph(_markup(summary, section_ids), styles['directory-summary']) if summary else None

    def wrap(self, width, height):
        self.width = width
        text_width = width - self.indent - 32
        _, self.title_height = self.title.wrap(text_width, height)
        self.summary_height = self.summary.wrap(text_width, height)[1] if self.summary else 0
        self.height = self.title_height + self.summary_height + 5
        return width, self.height

    def draw(self):
        self.title.drawOn(self.canv, self.indent, self.height - self.title_height)
        if self.summary:
            self.summary.drawOn(self.canv, self.indent, 5)
        page = self.canv._doctemplate.heading_pages.get(self.key)
        if page is not None:
            self.canv.setFillColor(BLUE)
            self.canv.setFont('Book', 10.3)
            self.canv.drawRightString(self.width, self.height - 11, str(page))
        self.canv.linkRect('', self.key, (self.indent, 0, self.width, self.height), relative=1, thickness=0)


def _summary_map(summaries):
    if isinstance(summaries, dict):
        if 'sections' in summaries:
            return _summary_map(summaries['sections'])
        return {key: value if isinstance(value, str) else value.get('summary', '')
                for key, value in summaries.items()}
    return {item['id']: item.get('summary', '') for item in summaries}


def build_rule_reference(grammar, summaries, heading_factory):
    """Return every canonical rule, with summaries and a linked section directory."""
    _register_fonts()
    summary_by_id = _summary_map(summaries)
    section_ids = {section['id'] for section in grammar['sections']}
    body = ParagraphStyle('reference-body', fontName='Book', fontSize=10.3, leading=14,
                          textColor=INK, spaceAfter=6, splitLongWords=False,
                          allowWidows=False, allowOrphans=False)
    styles = {
        'body': body,
        'subheading': ParagraphStyle('reference-subheading', parent=body, fontSize=12,
                                    leading=16, textColor=BLUE, spaceBefore=8,
                                    spaceAfter=6, keepWithNext=True),
        'summary': ParagraphStyle('reference-summary', parent=body, textColor=GREEN,
                                 backColor=colors.HexColor('#edf3e7'), borderPadding=6,
                                 spaceBefore=3, spaceAfter=14),
        'field': ParagraphStyle('reference-field', parent=body, leftIndent=10),
        'record': ParagraphStyle('reference-record', parent=body, textColor=GREEN,
                                spaceBefore=5, keepWithNext=True),
        'directory-title': ParagraphStyle('reference-directory-title', parent=body,
                                         textColor=BLUE, leading=14, spaceAfter=0),
        'directory-summary': ParagraphStyle('reference-directory-summary', parent=body,
                                           textColor=MUTED, leading=13.8, spaceAfter=0),
        'code': ParagraphStyle('reference-code', fontName='ReferenceMono', fontSize=9.8,
                               leading=13.3, leftIndent=9, rightIndent=9, textColor=INK,
                               spaceAfter=0, backColor=colors.HexColor('#f2f6f7'),
                               borderPadding=3, splitLongWords=False,
                               allowWidows=False, allowOrphans=False),
    }

    def paragraph(value, style='body'):
        return Paragraph(_markup(value, section_ids), styles[style])

    def keep_short_record(record, header=None):
        height = sum(item.wrap(540, 10000)[1] + item.getSpaceBefore() + item.getSpaceAfter()
                     for item in record)
        content = [header, *record] if header is not None else record
        if height <= 250:
            for item in content[:-1]:
                item.keepWithNext = True
        return content

    def render_blocks(blocks, depth=0):
        flowables = []
        for block_index, block in enumerate(blocks):
            kind = block['kind']
            if kind == 'paragraph':
                text = paragraph(block['text'])
                if (len(block['text']) <= 160 and block_index + 1 < len(blocks)
                        and blocks[block_index + 1]['kind'] in ('code', 'list')):
                    text.keepWithNext = True
                flowables.append(text)
            elif kind == 'heading':
                flowables.append(paragraph(block['text'], 'subheading'))
            elif kind == 'quote':
                flowables.append(paragraph(block['text'], 'summary'))
            elif kind == 'rule':
                flowables.append(RuleSeparator())
            elif kind == 'list':
                style = ParagraphStyle('reference-list', parent=body,
                                       leftIndent=13 + depth * 12, firstLineIndent=-11)
                for index, item in enumerate(block['items'], 1):
                    if item.get('checked') is not None:
                        prefix = '[x]' if item['checked'] else '[ ]'
                    else:
                        prefix = f'{index}.' if block['ordered'] else '-'
                    flowables.append(Paragraph(_markup(prefix + ' ' + item['text'], section_ids), style))
                    flowables.extend(render_blocks(item.get('children', []), depth + 1))
            elif kind == 'table':
                headers = block['header']
                header = paragraph(' · '.join(headers), 'subheading')
                if not block['rows']:
                    flowables.append(header)
                for row_index, row in enumerate(block['rows']):
                    record = []
                    if len(row) == 2:
                        record.append(paragraph(row[0], 'record'))
                        record.append(paragraph(row[1], 'field'))
                    else:
                        for index, cell in enumerate(row):
                            if index == 0:
                                record.append(paragraph(cell, 'record'))
                            else:
                                label = headers[index] if index < len(headers) else f'Field {index + 1}'
                                record.append(paragraph(f'**{label}:** {cell}', 'field'))
                    record.append(RuleSeparator(5))
                    flowables.extend(keep_short_record(record, header if row_index == 0 else None))
            elif kind == 'code':
                lines = []
                for line in block['text'].split('\n'):
                    indentation = len(line) - len(line.lstrip(' '))
                    content = '&#160;' * indentation + _font_text(line[indentation:], 'ReferenceMono')
                    lines.append(Paragraph(content or '&#160;', styles['code']))
                opening_count = len(lines) if len(lines) <= 4 else 3
                opening = [Spacer(1, 5), *lines[:opening_count]]
                for line in opening[:-1]:
                    line.keepWithNext = True
                flowables.extend(opening)
                flowables.extend(lines[opening_count:])
                flowables.append(Spacer(1, 10))
            else:
                raise ValueError('Unsupported canonical grammar block: ' + kind)
        return flowables

    story = [
        PageBreak(),
        heading_factory('Complete Memory Language rules', 'rules', level=0, style='title', toc=True),
        paragraph('The foundations explain the ideas. This reference preserves the complete canonical grammar, including its limits, exceptions, authoring examples and review checks.'),
        paragraph('Use the linked directory or PDF bookmarks to find a rule. Green summaries orient you; the source text beneath them is the authority. Section references link back to the relevant rule. Historical amendments are labeled at the end.'),
        paragraph(f'Canonical source: `{grammar.get("sourcePath", "docs/memory-room-grammar.md")}` · {grammar["version"]}'),
        paragraph('Rule directory', 'subheading'),
    ]
    for section in grammar['sections']:
        story.append(RuleDirectoryItem(section, summary_by_id.get(section['id'], ''), styles, section_ids))
    story.extend([
        PageBreak(),
        heading_factory('The canonical grammar', 'rules-intro', level=1, style='h2', toc=False),
        paragraph(f'{grammar["title"]} — {grammar["version"]}', 'subheading'),
        *render_blocks(grammar['intro']),
    ])
    for section in grammar['sections']:
        if section['level'] == 2:
            story.extend([CondPageBreak(360), RuleSeparator(12)])
        title = _plain_markdown(section['title'])
        if section.get('number'):
            title = f'{section["number"]}. {title}'
        story.append(heading_factory(title, 'rules-' + section['id'],
                                     level=1 if section['level'] == 2 else 2,
                                     style='h2', toc=False))
        if section['id'] == 'amendment-log':
            story.append(paragraph('Historical notes: these entries record how the grammar evolved. The current rules above govern new rooms.', 'summary'))
        if summary_by_id.get(section['id']):
            story.append(paragraph(summary_by_id[section['id']], 'summary'))
        story.extend(render_blocks(section['blocks']))
    return story
