#!/usr/bin/env python3
import argparse
import copy
import hashlib
import html
import importlib.util
import json
import math
import re
import sys
from pathlib import Path

from pypdf import PdfReader
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.platypus import Flowable, PageBreak, Paragraph
from reportlab.platypus.doctemplate import IndexingFlowable

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
spec = importlib.util.spec_from_file_location('field_guide', HERE.parent / 'render-memory-language-book.py')
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
W, H = base.WIDTH, 708
INK, GREEN, BLUE, GOLD, PINK = base.INK, base.TEAL, base.BLUE, base.GOLD, base.PINK
MUTED = base.MUTED
BODY = ParagraphStyle('review-body', fontName='Book', fontSize=11.2, leading=14.9, textColor=INK)
SMALL = ParagraphStyle('review-small', parent=BODY, fontSize=9.8, leading=13)
TINY = ParagraphStyle('review-tiny', parent=BODY, fontSize=8.4, leading=11)
MONO = ParagraphStyle('review-example', fontName='Courier', fontSize=8.6, leading=11.4, textColor=INK)
CODE_SIZE, CODE_LEADING, CODE_X = 9.1, 12.1, 33
CODE_WIDTH = W - CODE_X - 12
CODE_CHARS = int(CODE_WIDTH / pdfmetrics.stringWidth('M', 'Courier', CODE_SIZE))
TRANSLATE = str.maketrans({'–':'-', '—':'-', '‑':'-', '−':'-', '→':'->', '←':'<-', '↔':'<->',
    '⇒':'=>', '≤':'<=', '≥':'>=', '≠':'!=', '∈':' in ', '∉':' not in ', '∞':'infinity',
    'Σ':'Sigma', 'σ':'sigma', 'α':'alpha', 'θ':'theta',
    'Θ':'Theta', 'Ω':'Omega', 'ε':'epsilon', 'λ':'lambda', '×':' x ', '÷':' / ',
    '…':'...', '“':'"', '”':'"', '‘':"'", '’':"'", '\u00a0':' ', '\u202f':' ', '\u2009':' ',
    '⌊':'floor(', '⌋':')', '⌈':'ceil(', '⌉':')', '√':'sqrt', '∑':'sum', '∅':'empty',
    '✓':'yes', '✗':'no', '∧':' AND ', '∨':' OR ', '¬':'NOT ', '⊕':' XOR ', '∗':'*',
    'Δ':'delta ', 'ᵢ':'_i', '₂':'_2', '↺':'loop to', '⇄':'<->', '∩':' intersect ', '⊇':' contains '})
SUPERSCRIPTS = str.maketrans('⁰¹²³⁴⁵⁶⁷⁸⁹ⁿ', '0123456789n')


def clean(value):
    value = re.sub(r'[⁰¹²³⁴⁵⁶⁷⁸⁹ⁿ]+', lambda m: '^' + m.group().translate(SUPERSCRIPTS), str(value))
    return value.translate(TRANSLATE)


def paragraph(text, style=BODY):
    text = html.escape(clean(text), quote=False)
    text = re.sub(r'\*\*(.+?)\*\*', r'<font color="#377647">\1</font>', text)
    text = re.sub(r'`([^`]+)`', r'<font name="Courier" size="9">\1</font>', text)
    return Paragraph(text.replace('\n', '<br/>'), style)


def text_height(text, width=W, style=BODY):
    return paragraph(text, style).wrap(width, 10000)[1]


def put(c, text, y, width=W, style=BODY, x=0):
    item = paragraph(text, style)
    _, height = item.wrap(width, 10000)
    if y - height < -0.1:
        raise ValueError(f'Text overflow: {text[:100]}')
    item.drawOn(c, x, y - height)
    return y - height


def title_style(size=24):
    return ParagraphStyle('review-title', parent=BODY, fontSize=size, leading=size * 1.2)


def label(c, text, y, color=BLUE):
    width = min(W, pdfmetrics.stringWidth(text, 'Book', 9.4) + 28)
    c.setFillColor(color)
    p = c.beginPath()
    p.moveTo(0, y)
    p.lineTo(width - 9, y)
    p.lineTo(width, y - 9)
    p.lineTo(width - 9, y - 18)
    p.lineTo(0, y - 18)
    p.close()
    c.drawPath(p, fill=1, stroke=0)
    c.setFillColor(colors.white)
    c.setFont('Book', 9.4)
    c.drawString(8, y - 12, text)
    return y - 24


def section(c, heading, text, y, color=BLUE, style=BODY):
    y = label(c, heading, y, color)
    return put(c, text, y, style=style) - 9


def section_height(text, style=BODY):
    return 24 + text_height(text, style=style) + 9


def stripped_title_prefix(text, problem):
    text = text.strip()
    for prefix in [problem['title'] + ': ', 'For ' + problem['title'] + ', ']:
        if text.startswith(prefix):
            return text[len(prefix):]
    return text


def example_text(problem):
    case = problem['cases'][0]
    value = case['input'].strip()
    try:
        value = json.dumps(json.loads(value), ensure_ascii=False, separators=(',', ':'))
    except (ValueError, TypeError):
        value = re.sub(r'\s+', ' ', value)
    return f"Input: {value}\nIllustrated outcome: {case['output'].strip()}"


def problem_header(c, problem, subtitle):
    y = H
    y = put(c, f"{problem['ordinal']:03d} / {problem['groupTitle'].upper()} / {subtitle}", y, style=TINY) - 10
    size = 24 if len(problem['title']) < 65 else 21
    y = put(c, problem['title'], y, style=title_style(size)) - 12
    base.scribble(c, 0, y + 4, min(200, W * .4), GOLD)
    y = put(c, f"{problem['difficulty']}   |   {problem['pattern']}", y, style=SMALL) - 14
    return y


class PageMap(IndexingFlowable):
    def __init__(self, doc):
        super().__init__()
        self.doc = doc
        self.width = self.height = 0

    def beforeBuild(self):
        self.previous = copy.deepcopy(self.doc.locations)
        self.doc.previous_locations = self.previous
        self.doc.locations = {}
        self.doc.code_boxes = []

    def isSatisfied(self):
        return self.previous == self.doc.locations

    def draw(self):
        pass


class ReviewDoc(base.BookDoc):
    def __init__(self, path):
        super().__init__(path)
        self.title = 'Problem Memory Rooms - The Complete Scribble Review Book'
        self.subject = 'All catalog problems, their memory rooms, complete Go snippets and review notes'
        self.locations = {}
        self.previous_locations = {}
        self.code_boxes = []

    def footer(self, c, doc):
        if doc.page == 1:
            return
        c.saveState()
        c.setFillColor(MUTED)
        c.setFont('Book', 7)
        c.drawString(base.MARGIN, 770, 'PROBLEM MEMORY ROOMS / REVIEW BOOK')
        value = clean(self.current_section)
        while pdfmetrics.stringWidth(value, 'Book', 7) > 258:
            value = value[:-5] + '...'
        c.drawRightString(base.PAGE[0] - base.MARGIN, 770, value)
        c.setFont('Book', 7)
        c.drawString(base.MARGIN, 19, 'LINEARBITS / LOOK. RECALL. REBUILD.')
        c.setFillColor(colors.HexColor('#f8d96f'))
        c.roundRect(base.PAGE[0] - base.MARGIN - 36, 12, 36, 20, 6, fill=1, stroke=0)
        c.setFillColor(INK)
        c.setFont('Book', 10)
        c.drawCentredString(base.PAGE[0] - base.MARGIN - 18, 18, str(doc.page))
        c.restoreState()

    def afterFlowable(self, flowable):
        if not isinstance(flowable, ReviewPage):
            return
        self.current_section = flowable.running_title
        if flowable.key:
            self.locations[flowable.key] = self.page
            self.canv.bookmarkPage(flowable.key)
            self.canv.addOutlineEntry(clean(flowable.outline_title), flowable.key, flowable.level)


class ReviewPage(Flowable):
    def __init__(self, key='', title='', level=0):
        super().__init__()
        self.width, self.height = W, H
        self.key, self.outline_title, self.level = key, title, level
        self.running_title = title


class Cover(ReviewPage):
    def __init__(self, data):
        super().__init__('cover', 'The complete problem review book')
        self.data = data

    def draw(self):
        c = self.canv
        y = put(c, 'LINEARBITS / THE SCRIBBLE COLLECTION', H - 10, style=SMALL) - 30
        y = put(c, 'Problem\nMemory Rooms', y, style=title_style(45)) - 22
        y = put(c, 'Remember the room. Recover the code.', y, style=title_style(20)) - 26
        graph = next(p for p in self.data['problems'] if p['groupId'] == 'graphs')
        dp = next(p for p in self.data['problems'] if p['groupId'] == 'dynamic-programming')
        for x, problem in [(0, graph), (W / 2 + 7, dp)]:
            frame = base.PhotoFrame(problem['room']['path'], width=W / 2 - 7, height=157)
            frame.drawOn(c, x, y - 157)
        y -= 184
        y = put(c, 'Graphs first. Dynamic Programming next.', y, style=title_style(18)) - 22
        y = put(c, f"{self.data['catalogCount']} problems  /  {len(self.data['groups'])} topic groups\nComplete Go snippets  /  Room cues  /  Review notes", y, style=BODY) - 23
        base.scribble(c, 0, y, W, BLUE)
        y -= 24
        put(c, 'A complete reference with a two-day fast-review route.\nEvery problem has its own room, invariant and deciding edge case.', y, style=BODY)
        put(c, 'PRIVATE STUDY EDITION / LOCAL EXPORT', 30, style=TINY)


class Guide(ReviewPage):
    def __init__(self, data):
        super().__init__('review-route', 'Your two-day review route')
        self.data = data

    def draw(self):
        c = self.canv
        y = put(c, 'Your two-day review route', H, style=title_style(27)) - 24
        groups = self.data['groups']
        total = 0
        splits = []
        for g in groups[:-1]:
            total += g['count']
            splits.append((abs(total - self.data['catalogCount'] / 2), total, g))
        _, split, group = min(splits, key=lambda item: item[0])
        next_group = groups[groups.index(group) + 1]
        y = section(c, 'DAY 1 / FIRST HALF', f"Problems 001-{split:03d}: Graphs through {group['title']}. Begin with Graphs, then Dynamic Programming. At two minutes per problem, this is about {split * 2 // 60} hours {split * 2 % 60} minutes of focused review.", y, GREEN)
        second = self.data['catalogCount'] - split
        y = section(c, 'DAY 2 / SECOND HALF', f"Problems {split + 1:03d}-{self.data['catalogCount']:03d}: {next_group['title']} through {groups[-1]['title']}. Allow about {second * 2 // 60} hours {second * 2 % 60} minutes at the same pace. Revisit the entries you marked as uncertain.", y, BLUE)
        y = section(c, 'THE TWO-MINUTE LOOP', '1. Look at the room and name the method.\n2. Say the invariant and the deciding edge case.\n3. Cover the code, then reconstruct its update order.\n4. Reveal the solution and mark Ready, Revisit or Rebuild.\nTake a break after roughly 45-50 problems.', y, PINK)
        y = section(c, 'READ EACH SPREAD', 'The first page is the recall card. The following page or pages contain the complete canonical Go snippet and its boundary notes. Long code stays readable on continuation pages. Line numbers refer to the original snippet; small continuation marks indicate a visually wrapped line.', y, GOLD)
        y = section(c, 'FOLLOW THE ACTUAL CODE', 'Examples reproduce the catalog\'s illustrated outcomes. Go snippets retain the source helpers and signatures; some rely on platform types or harness imports. Complexity labels and input assumptions are stated alongside the solution. Room notes clarify specific differences between an existing painting and the displayed algorithm.', y, GREEN)
        put(c, 'Use the linked topic directory, chapter checklists and alphabetical index to jump to an entry. Problems with similar titles remain separate when the catalog gives them different IDs.', y, style=SMALL)


def linked_row(c, doc, title, key, y, detail='', number=None):
    label_text = f'{number:03d}  {title}' if number is not None else title
    height = max(19, text_height(label_text, W - 90, SMALL) + 6)
    put(c, label_text, y, width=W - 90, style=SMALL)
    target = doc.previous_locations.get(key)
    c.setFont('Book', 9)
    c.setFillColor(GREEN)
    c.drawRightString(W, y - 10, str(target) if target else '--')
    if detail:
        c.setFillColor(MUTED)
        c.setFont('Book', 8)
        c.drawRightString(W - 35, y - 10, detail)
    c.linkRect('', key, (0, y - height, W, y + 2), relative=1, thickness=0)
    c.setStrokeColor(base.RULE)
    c.setLineWidth(.35)
    c.line(0, y - height + 3, W, y - height + 3)
    return y - height


class Directory(ReviewPage):
    def __init__(self, groups):
        super().__init__('topic-directory', 'Topic directory')
        self.groups = groups

    def draw(self):
        c, doc = self.canv, self.canv._doctemplate
        y = put(c, 'Topic directory', H, style=title_style(28)) - 22
        y = put(c, 'Graphs and Dynamic Programming lead the book. Remaining groups follow alphabetically; each group runs Easy, Medium, Hard, then title. Every row is a link.', y, style=BODY) - 20
        for index, group in enumerate(self.groups, 1):
            y = linked_row(c, doc, f"{index:02d}. {group['title']}", 'group-' + group['id'], y, f"{group['count']} rooms") - 4
        put(c, 'Two-day route: page 2. Every problem also appears in the alphabetical index at the end.', 35, style=SMALL)


def chunk_index(problems, available_height=550):
    chunks, current, height = [], [], 0
    for p in problems:
        item_height = max(19, text_height(f"{p['ordinal']:03d}  {p['title']}", W - 90, SMALL) + 6)
        if current and height + item_height > available_height:
            chunks.append(current)
            current, height = [], 0
        current.append(p)
        height += item_height
    if current:
        chunks.append(current)
    if len(chunks) > 1:
        tail = chunks[-2] + chunks[-1]
        heights = [max(19, text_height(f"{p['ordinal']:03d}  {p['title']}", W - 90, SMALL) + 6) for p in tail]
        total = sum(heights)
        candidates = [(abs(total - 2 * sum(heights[:i])), i) for i in range(1, len(tail))
                      if max(sum(heights[:i]), sum(heights[i:])) <= available_height]
        split = min(candidates)[1]
        chunks[-2:] = [tail[:split], tail[split:]]
    return chunks


class GroupDirectory(ReviewPage):
    def __init__(self, group, problems, part, parts):
        key = 'group-' + group['id'] if part == 1 else ''
        super().__init__(key, group['title'])
        self.group, self.problems, self.part, self.parts = group, problems, part, parts

    def draw(self):
        c, doc = self.canv, self.canv._doctemplate
        y = label(c, f"{self.group['count']} PROBLEMS / CHECKLIST {self.part} OF {self.parts}", H, GREEN)
        y = put(c, self.group['title'], y - 4, style=title_style(31)) - 18
        y = put(c, 'Say the invariant before opening the solution.\nE = Easy   M = Medium   H = Hard', y, style=SMALL) - 18
        for p in self.problems:
            y = linked_row(c, doc, p['title'], 'problem-' + p['id'], y,
                           p['difficulty'][0], p['ordinal'])
        put(c, 'Mark your recall on each problem page: Ready / Revisit / Rebuild.', 22, style=SMALL)


class RecallPage(ReviewPage):
    def __init__(self, problem):
        super().__init__('problem-' + problem['id'], f"{problem['ordinal']:03d}. {problem['title']}", 1)
        self.p = problem
        self.running_title = problem['groupTitle'] + ' / ' + problem['title']
        self.task = problem['statements'][0]
        self.cue = problem['room']['solutionCue']
        if problem.get('roomNote'):
            self.cue += '\n' + problem['roomNote']
        self.invariant = stripped_title_prefix(problem['training']['invariant'], problem)
        self.example = example_text(problem)
        size = 24 if len(problem['title']) < 65 else 21
        top = H - 11 - 10 - text_height(problem['title'], style=title_style(size)) - 12 - text_height(f"{problem['difficulty']}   |   {problem['pattern']}", style=SMALL) - 14
        notes = sum(section_height(v) for v in [self.task, self.cue, self.invariant])
        self.example_on_recall = top - notes - section_height(self.example, MONO) - 36 >= 185
        if self.example_on_recall:
            notes += section_height(self.example, MONO)
        self.image_height = min(292, top - notes - 38)
        if self.image_height < 178:
            raise ValueError(f"Recall page too dense for readable room art: {problem['id']} ({self.image_height})")

    def draw(self):
        c = self.canv
        y = problem_header(c, self.p, 'RECALL THE ROOM')
        frame = base.PhotoFrame(self.p['room']['path'], width=W, height=self.image_height)
        frame.drawOn(c, 0, y - self.image_height)
        y -= self.image_height + 12
        y = section(c, 'THE TASK', self.task, y, BLUE)
        y = section(c, 'READ THE ROOM', self.cue, y, GREEN)
        y = section(c, 'KEEP THIS TRUE', self.invariant, y, PINK)
        if self.example_on_recall:
            y = section(c, 'ONE EXAMPLE', self.example, y, GOLD, MONO)
        c.setFillColor(MUTED)
        c.setFont('Book', 8.6)
        c.drawString(0, 2, '[ ] Ready     [ ] Revisit     [ ] Rebuild')
        c.setFont('Book', 6.2)
        c.drawRightString(W, 3, self.p['id'])
        c.linkRect('', 'code-' + self.p['id'], (0, 0, W, 18), relative=1, thickness=0)


GO_TOKENS = re.compile(r'//[^\n]*|/\*[\s\S]*?\*/|"(?:\\.|[^"\\])*"|`[^`]*`|\'(?:\\.|[^\'\\])*\'|\b(?:break|case|chan|const|continue|default|defer|else|fallthrough|for|func|go|goto|if|import|interface|map|package|range|return|select|struct|switch|type|var|int|int64|bool|string|byte|rune|float64|nil|true|false|make|len|append|cap|copy|delete)\b|\b\d+(?:\.\d+)?\b')


def code_rows(code):
    expanded = code.expandtabs(4)
    character_colors = [INK] * len(expanded)
    for match in GO_TOKENS.finditer(expanded):
        token = match.group()
        color = MUTED if token.startswith(('//', '/*')) else GREEN if token.startswith(('"', "'", '`')) else GOLD if token[0].isdigit() else BLUE
        character_colors[match.start():match.end()] = [color] * (match.end() - match.start())
    rows, offset = [], 0
    for number, line in enumerate(expanded.split('\n'), 1):
        line_colors = character_colors[offset:offset + len(line)]
        offset += len(line) + 1
        if not line:
            rows.append({'line': number, 'continued': False, 'text': '', 'colors': []})
            continue
        cursor = 0
        while cursor < len(line):
            end = min(cursor + CODE_CHARS, len(line))
            if end < len(line):
                candidates = [i + 1 for i in range(cursor + CODE_CHARS // 2, end) if line[i] in ' ,;']
                if candidates:
                    end = candidates[-1]
            rows.append({'line': number, 'continued': cursor > 0, 'text': line[cursor:end], 'colors': line_colors[cursor:end]})
            cursor = end
    return rows


class CodePage(ReviewPage):
    def __init__(self, problem, rows, part, show_notes=False, example=None):
        super().__init__('code-' + problem['id'] if part == 1 else '', 'Go solution', 2)
        self.p, self.rows, self.part = problem, rows, part
        self.show_notes, self.example = show_notes, example
        self.running_title = problem['title'] + f' / GO {part}'

    @staticmethod
    def note_height(problem, example=None):
        guard = stripped_title_prefix(problem['training']['guardrail'], problem)
        height = section_height(guard, SMALL) + text_height(f"Time: {problem['time']}   |   Space: {problem['space']}", style=SMALL) + 18
        if example:
            height += section_height(example, MONO)
        return height

    def draw(self):
        c, doc = self.canv, self.canv._doctemplate
        y = problem_header(c, self.p, f'GO SOLUTION / {self.part:02d}')
        if self.rows:
            box_height = len(self.rows) * CODE_LEADING + 16
            c.setFillColor(colors.HexColor('#f4f7f4'))
            c.setStrokeColor(colors.HexColor('#cbd9cf'))
            c.setLineWidth(.6)
            c.roundRect(0, y - box_height, W, box_height, 6, fill=1, stroke=1)
            c.setStrokeColor(colors.HexColor('#d5dfd8'))
            c.line(CODE_X - 8, y - box_height + 6, CODE_X - 8, y - 6)
            baseline = y - CODE_LEADING
            for row in self.rows:
                c.setFont('Courier', 7.4)
                c.setFillColor(MUTED)
                c.drawRightString(CODE_X - 13, baseline + .2, '.' if row['continued'] else str(row['line']))
                c.setFont('Courier', CODE_SIZE)
                cursor = 0
                while cursor < len(row['text']):
                    end = cursor + 1
                    while end < len(row['text']) and row['colors'][end] == row['colors'][cursor]:
                        end += 1
                    c.setFillColor(row['colors'][cursor])
                    c.drawString(CODE_X + cursor * CODE_SIZE * .6, baseline, row['text'][cursor:end])
                    cursor = end
                doc.code_boxes.append({'id': self.p['id'], 'page': doc.page, 'line': row['line'],
                    'continued': row['continued'], 'text': row['text'],
                    'bbox': [base.MARGIN + CODE_X - 1, base.PAGE[1] - (42 + baseline + CODE_SIZE + 1), base.MARGIN + W - 10, base.PAGE[1] - (42 + baseline - 2)]})
                baseline -= CODE_LEADING
            y -= box_height + 16
        if self.show_notes:
            y = section(c, 'WATCH THE BOUNDARY', stripped_title_prefix(self.p['training']['guardrail'], self.p), y, GOLD, SMALL)
            y = put(c, f"Time: {self.p['time']}   |   Space: {self.p['space']}", y, style=SMALL) - 15
            if self.example:
                y = section(c, 'ONE EXAMPLE', self.example, y, BLUE, MONO)
            if y > 170:
                y = label(c, 'YOUR RECALL / HIDE THE CODE', y - 18, BLUE)
                for prompt in ['State to keep:', 'Update to repeat:', 'Condition to stop:']:
                    y = put(c, prompt, y, style=SMALL) - 28
                    c.setStrokeColor(base.RULE)
                    c.setLineWidth(.5)
                    c.line(0, y + 10, W, y + 10)
        c.setFillColor(MUTED)
        c.setFont('Book', 8)
        c.drawString(0, 3, 'Cover the code. Rebuild the state, update and stopping rule.')
        c.linkRect('', 'problem-' + self.p['id'], (0, 0, W, 17), relative=1, thickness=0)


def make_code_pages(problem, example):
    rows = code_rows(problem['code'])
    size = 24 if len(problem['title']) < 65 else 21
    top = H - 11 - 10 - text_height(problem['title'], style=title_style(size)) - 12 - text_height(f"{problem['difficulty']}   |   {problem['pattern']}", style=SMALL) - 14
    capacity = int((top - 35) / CODE_LEADING)
    note_height = CodePage.note_height(problem, example)
    final_capacity = max(0, int((top - note_height - 47) / CODE_LEADING))
    pages = []
    page_count = max(1, math.ceil((len(rows) - final_capacity) / capacity) + 1)
    source_lines = problem['code'].splitlines()
    for part in range(1, page_count):
        remaining_pages = page_count - part + 1
        count = min(capacity, math.ceil((len(rows) + capacity - final_capacity) / remaining_pages))
        last = next((i for i in range(count - 1, -1, -1) if rows[i]['text'].strip()), None)
        if last is not None:
            line = rows[last]['line']
            original = source_lines[line - 1].strip()
            if re.match(r'func\b', original) and original.endswith('{'):
                first = next(i for i, row in enumerate(rows[:count]) if row['line'] == line)
                if first > 0 and len(rows) - first <= capacity * (remaining_pages - 2) + final_capacity:
                    count = first
        pages.append(CodePage(problem, rows[:count], len(pages) + 1))
        rows = rows[count:]
    if len(rows) > final_capacity:
        raise ValueError(f"Code notes overflow: {problem['id']}")
    pages.append(CodePage(problem, rows, len(pages) + 1, True, example))
    return pages


class AlphabeticalPage(ReviewPage):
    def __init__(self, problems, part, parts):
        super().__init__('alphabetical-index' if part == 1 else '', 'Alphabetical problem index')
        self.problems, self.part, self.parts = problems, part, parts

    def draw(self):
        c, doc = self.canv, self.canv._doctemplate
        y = put(c, 'Alphabetical problem index', H, style=title_style(26)) - 17
        y = put(c, f'Part {self.part} of {self.parts}. Tap any title to open its recall page.', y, style=SMALL) - 18
        for p in self.problems:
            y = linked_row(c, doc, p['title'], 'problem-' + p['id'], y, p['difficulty'][0], p['ordinal'])


def apply_editorial(data):
    problems = {p['id']: p for p in data['problems']}
    applied = {}
    paths = [HERE / name for name in ['graph-editorial-notes.json', 'dp-editorial-notes.json', 'editorial-a.json', 'editorial-b.json', 'editorial-c.json']]
    for path in paths:
        if not path.exists():
            continue
        notes = json.loads(path.read_text())
        if 'overrides' in notes:
            notes = notes['overrides']
        for id_, changes in notes.items():
            if id_ not in problems:
                raise ValueError(f'Unknown editorial ID: {id_}')
            p = problems[id_]
            for field, value in changes.items():
                if field in ('invariant', 'guardrail', 'nextMove', 'proof'):
                    p['training'][field] = value
                elif field in ('pattern', 'recipe', 'time', 'space', 'roomNote', 'summary'):
                    p[field] = value
                else:
                    raise ValueError(f'Unknown editorial field: {field}')
            applied[id_] = sorted(set(applied.get(id_, [])) | set(changes))
    return applied


def build(data_path, output, sample=False):
    data = json.loads(data_path.read_text())
    applied = apply_editorial(data)
    if sample:
        choices = [data['problems'][0], next(p for p in data['problems'] if p['groupId'] == 'dynamic-programming'),
            max(data['problems'], key=lambda p: len(p['title'])),
            max(data['problems'], key=lambda p: len(p['code'].splitlines())),
            max(data['problems'], key=lambda p: len(p['statements'][0])),
            max(data['problems'], key=lambda p: len(p['cases'][0]['input']))]
        ids = {p['id'] for p in choices}
        data['problems'] = [p for p in data['problems'] if p['id'] in ids]
        data['catalogCount'] = len(data['problems'])
        data['groups'] = [dict(g, count=sum(p['groupId'] == g['id'] for p in data['problems'])) for g in data['groups'] if any(p['groupId'] == g['id'] for p in data['problems'])]
    for ordinal, p in enumerate(data['problems'], 1):
        p['ordinal'] = ordinal
    output.parent.mkdir(parents=True, exist_ok=True)
    doc = ReviewDoc(output)
    story = [PageMap(doc)]
    def add(page):
        if len(story) > 1:
            story.append(PageBreak())
        story.append(page)
    add(Cover(data))
    add(Guide(data))
    add(Directory(data['groups']))
    for group in data['groups']:
        problems = [p for p in data['problems'] if p['groupId'] == group['id']]
        chunks = chunk_index(problems)
        for i, chunk in enumerate(chunks, 1):
            add(GroupDirectory(group, chunk, i, len(chunks)))
        for p in problems:
            recall = RecallPage(p)
            add(recall)
            for page in make_code_pages(p, None if recall.example_on_recall else recall.example):
                add(page)
    chunks = chunk_index(sorted(data['problems'], key=lambda p: (p['title'].casefold(), p['id'])), 590)
    for i, chunk in enumerate(chunks, 1):
        add(AlphabeticalPage(chunk, i, len(chunks)))
    doc.multiBuild(story, maxPasses=4)
    reader = PdfReader(output)
    page_ids = {p.indirect_reference.idnum for p in reader.pages}
    for n, page in enumerate(reader.pages, 1):
        value = page.extract_text() or ''
        if not value.startswith('LINEARBITS\n'):
            raise ValueError(f'Missing page watermark: {n}')
        if '\x00' in value or '\ufffd' in value or '\u25a0' in value:
            raise ValueError(f'Unsupported glyph on page {n}')
        for item in page.get('/Annots', []):
            dest = item.get_object().get('/Dest')
            if isinstance(dest, list) and dest[0].idnum not in page_ids:
                raise ValueError(f'Broken internal link on page {n}')
    ids = [p['id'] for p in data['problems']]
    if len(set(ids)) != data['catalogCount']:
        raise ValueError('Problem catalog coverage mismatch')
    manifest = {'problemCount': len(ids), 'pageCount': len(reader.pages), 'sample': sample,
        'pdfSha256': hashlib.sha256(output.read_bytes()).hexdigest(), 'groups': data['groups'],
        'editorialOverrides': applied, 'locations': doc.locations,
        'problems': [{'id': p['id'], 'ordinal': p['ordinal'], 'title': p['title'], 'group': p['groupId'],
            'recallPage': doc.locations['problem-' + p['id']], 'codePage': doc.locations['code-' + p['id']],
            'codeSha256': p['codeSha256'], 'roomSha256': p['room']['sha256']} for p in data['problems']],
        'sourceSha256': hashlib.sha256(data_path.read_bytes()).hexdigest()}
    output.with_suffix('.manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    qa = data_path.parent / ('sample-code-boxes.json' if sample else 'code-boxes.json')
    qa.write_text(json.dumps(doc.code_boxes) + '\n')
    print(json.dumps({'pdf': str(output), 'pages': len(reader.pages), 'problems': len(ids), 'codeRows': len(doc.code_boxes)}))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--data', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--sample', action='store_true')
    args = parser.parse_args()
    build(args.data, args.output, args.sample)
