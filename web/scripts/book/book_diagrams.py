"""Instructional vectors shared by the reader PDF and downloadable SVGs."""
import math
import re
from pathlib import Path as FilePath
from reportlab.graphics.shapes import Drawing, Rect, Circle, Line, Polygon, PolyLine, String, Path
from reportlab.lib.colors import HexColor, white
from reportlab.pdfbase.pdfmetrics import registerFont, stringWidth
from reportlab.pdfbase.ttfonts import TTFont
INK = HexColor('#25302e')
TEAL = HexColor('#377647')
GOLD = HexColor('#d99224')
PAPER = HexColor('#fffdf7')
MINT = HexColor('#eef4e9')
SAND = HexColor('#fff0c7')
RULE = HexColor('#dbe6ed')
MUTED = HexColor('#53645f')
BLUE = HexColor('#336a99')
PINK = HexColor('#b44173')
registerFont(TTFont('Excalifont', str(FilePath(__file__).parent / 'fonts/Excalifont-Regular.ttf')))
FONT, BOLD = ('Excalifont', 'Excalifont')
WIDTH, HEIGHT = (1000, 420)
PANEL_W = 304

def _ascii(value):
    return str(value).replace('→', '->').replace('←', '<-').replace('−', '-').replace('–', '-').replace('×', 'x').replace('…', '...')

def _text(d, x, y, value, size=20, color=INK, bold=False, anchor='start'):
    d.add(String(x, y, _ascii(value), fontName=BOLD if bold else FONT, fontSize=size, fillColor=color, textAnchor=anchor))

def _wrap(d, x, y, value, width, size=19, color=MUTED, leading=25, bold=False):
    font = BOLD if bold else FONT
    lines = []
    for paragraph in _ascii(value).split('\n'):
        line = ''
        for word in paragraph.split():
            candidate = f'{line} {word}'.strip()
            if line and stringWidth(candidate, font, size) > width:
                lines.append(line)
                line = word
            else:
                line = candidate
        lines.append(line)
    for line in lines:
        _text(d, x, y, line, size, color, bold)
        y -= leading
    return y

def _rect(d, x, y, w, h, fill=PAPER, stroke=RULE, radius=10, sw=1.4):
    inset = sw / 2
    x, y, w, h = x + inset, y + inset, w - sw, h - sw
    radius = min(radius, w / 4, h / 4)
    d.add(Rect(x, y, w, h, rx=radius, ry=radius, fillColor=PAPER if fill == white else fill, strokeColor=None))
    if stroke is None:
        return
    wave = min(0.85, w / 120, h / 60)
    outline = Path(fillColor=None, strokeColor=stroke, strokeWidth=sw, strokeLineCap=1, strokeLineJoin=1)
    outline.moveTo(x + radius, y)
    outline.curveTo(x + w * .34, y + wave, x + w * .7, y + wave, x + w - radius, y)
    outline.curveTo(x + w - radius * .3, y, x + w, y + radius * .35, x + w, y + radius)
    outline.curveTo(x + w - wave, y + h * .36, x + w - wave, y + h * .68, x + w, y + h - radius)
    outline.curveTo(x + w, y + h - radius * .3, x + w - radius * .4, y + h, x + w - radius, y + h)
    outline.curveTo(x + w * .66, y + h - wave, x + w * .3, y + h - wave, x + radius, y + h)
    outline.curveTo(x + radius * .35, y + h, x, y + h - radius * .4, x, y + h - radius)
    outline.curveTo(x + wave, y + h * .66, x + wave, y + h * .3, x, y + radius)
    outline.curveTo(x, y + radius * .3, x + radius * .35, y, x + radius, y)
    outline.closePath()
    d.add(outline)

def _arrow(d, x1, y1, x2, y2, color=TEAL, width=3, dashed=False):
    angle = math.atan2(y2 - y1, x2 - x1)
    length, spread = (min(10, math.hypot(x2 - x1, y2 - y1) * .4), 0.5)
    bend = min(.9, math.hypot(x2 - x1, y2 - y1) / 80)
    middle_x = (x1 + x2) / 2 - math.sin(angle) * bend
    middle_y = (y1 + y2) / 2 + math.cos(angle) * bend
    d.add(PolyLine([x1, y1, middle_x, middle_y, x2, y2], fillColor=None, strokeColor=color, strokeWidth=width, strokeLineCap=1, strokeLineJoin=1, strokeDashArray=[6, 5] if dashed else None))
    d.add(PolyLine([x2 - length * math.cos(angle - spread), y2 - length * math.sin(angle - spread), x2, y2, x2 - length * math.cos(angle + spread), y2 - length * math.sin(angle + spread)], fillColor=None, strokeColor=color, strokeWidth=width, strokeLineCap=1, strokeLineJoin=1))

def _route(d, points, color=TEAL, width=3, dashed=False):
    flat = [coordinate for point in points for coordinate in point]
    d.add(PolyLine(flat, fillColor=None, strokeColor=color, strokeWidth=width, strokeDashArray=[6, 5] if dashed else None))
    _arrow(d, *points[-2], *points[-1], color=color, width=width, dashed=dashed)

def _pill(d, x, y, label, fill=MINT, color=TEAL, w=None, size=19):
    label = _ascii(label)
    width = w or stringWidth(label, BOLD, size) + 28
    _rect(d, x, y, width, 35, fill, fill, 8)
    _text(d, x + width / 2, y + 11, label, size, color, True, 'middle')
    return width

def _base(title, identity, kind, trace=()):
    d = Drawing(WIDTH, HEIGHT)
    _rect(d, 0, 0, WIDTH, HEIGHT, PAPER, RULE, 18)
    _text(d, 24, HEIGHT - 37, title, 23, INK, True)
    d.add(Line(24, HEIGHT - 54, WIDTH - 24, HEIGHT - 54, strokeColor=RULE, strokeWidth=1.2))
    d.add(PolyLine([24, HEIGHT - 56, 51, HEIGHT - 54, 78, HEIGHT - 57, 105, HEIGHT - 54, 132, HEIGHT - 56], strokeColor=GOLD, strokeWidth=2.5, strokeLineCap=1, fillColor=None))
    object.__setattr__(d, 'diagram_metadata', {'id': identity, 'kind': kind, 'title': title, 'description': '. '.join(trace), 'trace': list(trace)})
    return d

def _panels(d, titles, traces=None):
    frames = []
    for i, title in enumerate(titles):
        title_size = min(19, 19 * (PANEL_W - 32) / stringWidth(title, BOLD, 19))
        if title_size < 17:
            raise ValueError(f'Diagram frame title is too wide: {title}')
        x = 20 + i * 328
        _rect(d, x, 22, PANEL_W, 326, white, RULE, 12)
        accent = (TEAL, BLUE, PINK)[i % 3]
        _text(d, x + 16, 318, title, title_size, accent, True)
        d.add(PolyLine([x + 16, 309, x + 56, 308, x + 93, 310], fillColor=None, strokeColor=accent, strokeWidth=2, strokeLineCap=1))
        if traces:
            d.add(Line(x + 16, 113, x + PANEL_W - 16, 113, strokeColor=RULE, strokeWidth=1))
            _wrap(d, x + 16, 88, traces[i], PANEL_W - 32, 18, INK, 23)
        frames.append(x)
    return frames

def _cells(d, labels, x, y, width=260, highlights=(), indexes=None, cell_h=48, font=21):
    gap = 7
    cell_w = (width - gap * (len(labels) - 1)) / len(labels)
    if cell_w < 23:
        raise ValueError('Too many cells for a readable diagram')
    centers = []
    for i, label in enumerate(labels):
        left = x + i * (cell_w + gap)
        fill = SAND if i in highlights else MINT
        _rect(d, left, y, cell_w, cell_h, fill, GOLD if i in highlights else RULE, 7)
        _text(d, left + cell_w / 2, y + cell_h / 2 - 7, label, font, INK, i in highlights, 'middle')
        if indexes is not None:
            _text(d, left + cell_w / 2, y - 23, indexes[i], 16, MUTED, anchor='middle')
        centers.append(left + cell_w / 2)
    return centers

def _node(d, x, y, value, selected=False, radius=22, fill=None):
    d.add(Circle(x, y, radius, fillColor=fill or (SAND if selected else MINT), strokeColor=GOLD if selected else TEAL, strokeWidth=2))
    _text(d, x, y - 7, value, 21, INK, True, 'middle')

def _chain(d, labels, x, y, width=245, highlights=(), reverse=False, nil=True):
    items = len(labels) + (1 if nil else 0)
    gap = width / max(1, items - 1)
    xs = [x + i * gap for i in range(items)]
    for i in range(len(labels) - 1):
        a, b = (xs[i + 1] - 20, xs[i] + 20) if reverse else (xs[i] + 20, xs[i + 1] - 20)
        _arrow(d, a, y, b, y)
    for i, value in enumerate(labels):
        _node(d, xs[i], y, value, i in highlights, radius=18)
    if nil:
        _arrow(d, xs[-2] + 20, y, xs[-1] - 17, y)
        _text(d, xs[-1], y - 6, 'nil', 18, MUTED, anchor='middle')
    return xs

def _graph(d, labels, edges, x, y, active=(), done=(), annotations=None, chosen_edges=()):
    if len(labels) != 4:
        raise ValueError('The graph teaching frame expects four vertices')
    positions = [(x + 38, y + 82), (x + 143, y + 126), (x + 143, y + 38), (x + 247, y + 82)]
    for a, b in edges:
        ax, ay = positions[a]
        bx, by = positions[b]
        angle = math.atan2(by - ay, bx - ax)
        chosen = (a, b) in chosen_edges
        _arrow(d, ax + 24 * math.cos(angle), ay + 24 * math.sin(angle), bx - 25 * math.cos(angle), by - 25 * math.sin(angle), GOLD if chosen else RULE, 4 if chosen else 2)
    for i, (px, py) in enumerate(positions):
        _node(d, px, py, labels[i], i in active, fill=TEAL if i in done else None)
        if i in done:
            _text(d, px, py - 7, labels[i], 21, white, True, 'middle')
        if annotations:
            _text(d, px, py - 42, annotations[i], 16, MUTED, anchor='middle')

def _queue(d, values, x, y, label='queue'):
    _text(d, x, y + 47, label, 17, MUTED)
    if values:
        _cells(d, values, x, y, min(250, 54 * len(values)), [0], cell_h=34, font=19)
    else:
        _text(d, x, y + 10, 'empty', 19, MUTED)

def _room_sentence():
    d = _base('A room keeps seven jobs separate', 'room-sentence', 'concept')
    names = [('SETTING', 'Structure'), ('ANCHOR + ACTION', 'Technique'), ('DATA', 'Input + target'), ('CONSEQUENCE', 'Benefit + harm'), ('ODDITY', 'Turning point'), ('RUG', 'Difficulty'), ('ENVIRONMENT', 'Runtime family')]
    for i, (name, meaning) in enumerate(names):
        x = 22 + i * 245 if i < 4 else 143 + (i - 4) * 245
        y = 195 if i < 4 else 38
        _rect(d, x, y, 230, 135, white, RULE, 12)
        _text(d, x + 14, y + 105, name, 17, TEAL, True)
        if i == 0:
            for j in range(3):
                _rect(d, x + 14 + j * 27, y + 31, 23, 43, MINT, TEAL, 4)
        elif i == 1:
            _node(d, x + 32, y + 50, '2', radius=15)
            _arrow(d, x + 49, y + 50, x + 64, y + 50)
            _node(d, x + 82, y + 50, '7', True, radius=15)
        elif i == 2:
            _cells(d, ['2', '7', '11'], x + 13, y + 32, 93, cell_h=43, font=17)
        elif i == 3:
            _rect(d, x + 12, y + 44, 31, 23, MINT, TEAL, 4)
            _arrow(d, x + 44, y + 55, x + 68, y + 72, TEAL, 2)
            _arrow(d, x + 44, y + 55, x + 68, y + 34, GOLD, 2)
            _text(d, x + 77, y + 67, '+', 21, TEAL, True)
            _text(d, x + 77, y + 28, '-', 21, GOLD, True)
        elif i == 4:
            for cx in [x + 41, x + 69]:
                d.add(Circle(cx, y + 51, 23, fillColor=None, strokeColor=GOLD, strokeWidth=4))
        elif i == 5:
            for n in range(3):
                _rect(d, x + 14 + n * 7, y + 21 + n * 7, 88 - n * 14, 66 - n * 14, None, TEAL, 3, 2)
        else:
            for j in range(3):
                px = x + 24 + j * 30
                _arrow(d, px, y + 23, px, y + 62, TEAL, 2)
        _wrap(d, x + 118, y + 60, meaning, 99, 17, INK, 20)
    return d

def _evidence():
    d = _base('Observe -> infer -> implement', 'evidence-inference-code', 'concept')
    xs = _panels(d, ['1  EVIDENCE', '2  RELATIONSHIP', '3  CODE CONSEQUENCE'])
    x = xs[0]
    _rect(d, x + 29, 192, 91, 80, MINT, TEAL, 8)
    _rect(d, x + 43, 205, 63, 52, None, TEAL, 6)
    _rect(d, x + 160, 205, 63, 52, SAND, GOLD, 6)
    _arrow(d, x + 150, 232, x + 118, 232)
    _wrap(d, x + 20, 157, 'Matching request + finished result. Rework stays untouched.', 264, 20, INK)
    x = xs[1]
    _pill(d, x + 40, 222, 'same key', w=222)
    _pill(d, x + 40, 170, 'saved answer', w=222)
    _wrap(d, x + 20, 124, 'The requested result already exists.', 264, 20, INK)
    x = xs[2]
    _rect(d, x + 25, 203, 253, 68, MINT, TEAL, 10)
    _text(d, x + 151, 228, 'LOOK UP THE KEY', 19, TEAL, True, 'middle')
    _arrow(d, x + 151, 194, x + 151, 156)
    _pill(d, x + 30, 112, 'hit: return saved result', w=244, size=18)
    _wrap(d, x + 20, 78, 'Not enough evidence for DP.', 264, 18, MUTED)
    return d

def _signals():
    d = _base('Difficulty is not runtime or elapsed time', 'independent-signals', 'concept')
    xs = _panels(d, ['CATALOG DIFFICULTY', 'GROWTH OF WORK', 'OBSERVED WAIT'])
    x = xs[0]
    for n in range(3):
        _rect(d, x + 52 + n * 10, 174 + n * 10, 200 - n * 20, 101 - n * 20, None, TEAL, 4, 3)
    _text(d, x + 152, 131, '3 stripes = Hard', 22, INK, True, 'middle')
    _wrap(d, x + 22, 85, 'Count borders. Ignore hue.', 260, 19)
    x = xs[1]
    for j in range(5):
        px = x + 59 + j * 44
        _arrow(d, px, 186, px, 251, TEAL, 3)
        d.add(Line(px, 220, px - 12, 232, strokeColor=TEAL, strokeWidth=3))
    _text(d, x + 152, 131, 'O(n): linear work', 22, INK, True, 'middle')
    _wrap(d, x + 22, 85, 'Keep variables and assumptions.', 260, 19)
    x = xs[2]
    d.add(Circle(x + 152, 224, 49, fillColor=PAPER, strokeColor=GOLD, strokeWidth=4))
    d.add(Line(x + 152, 224, x + 152, 257, strokeColor=INK, strokeWidth=3))
    d.add(Line(x + 152, 224, x + 178, 210, strokeColor=INK, strokeWidth=3))
    _text(d, x + 152, 131, 'A long interval', 22, INK, True, 'middle')
    _wrap(d, x + 22, 85, 'No growth class follows.', 260, 19)
    return d

def _algorithm_scene():
    d = _base('From checked execution to a readable scene', 'algorithm-to-scene', 'concept')
    xs = _panels(d, ['1  TRACE THE REFERENCE', '2  STATE THE INVARIANT', '3  STAGE THE DECISION'])
    x = xs[0]
    _cells(d, ['2', '7', '11', '15'], x + 21, 223, 262, [0, 1])
    _text(d, x + 151, 172, 'target 9: 2 + 7', 22, INK, True, 'middle')
    _wrap(d, x + 20, 120, 'Two distinct indices. Check the result first.', 264, 19)
    x = xs[1]
    _pill(d, x + 55, 224, 'earlier map: 2 -> 0', w=194, size=18)
    _arrow(d, x + 152, 214, x + 152, 176)
    _text(d, x + 152, 142, 'At 7, ask for 2.', 22, INK, True, 'middle')
    _wrap(d, x + 20, 97, 'Lookup precedes insertion.', 264, 19)
    x = xs[2]
    for j in range(3):
        _rect(d, x + 51, 181 + j * 30, 144, 27, MINT, TEAL, 3)
    d.add(Circle(x + 179, 225, 36, fillColor=None, strokeColor=GOLD, strokeWidth=5))
    d.add(Line(x + 205, 199, x + 242, 162, strokeColor=GOLD, strokeWidth=7))
    _wrap(d, x + 20, 120, 'Cabinet + lens. Put the decisive lookup in focus.', 264, 19)
    return d

def _recall():
    d = _base('Attempt first. Reveal after the attempt.', 'recall-loop', 'concept')
    titles = ['PROBLEM CUE', 'REBUILD THE ROOM', 'RECOVER THE RULE', 'CHECK AND REPAIR']
    for i, title in enumerate(titles):
        x = 20 + i * 245
        _rect(d, x, 97, 225, 244, white, RULE, 12)
        _text(d, x + 112, 308, title, 16, TEAL, True, 'middle')
        if i == 0:
            _rect(d, x + 70, 192, 86, 86, MINT, TEAL, 6)
            _text(d, x + 113, 224, '?', 39, TEAL, True, 'middle')
        elif i == 1:
            for j in range(3):
                _rect(d, x + 39 + j * 52, 194, 42, 68, None, TEAL, 3)
        elif i == 2:
            _cells(d, ['old', 'new'], x + 35, 209, 154, [1], font=19)
            _arrow(d, x + 69, 183, x + 161, 183)
        else:
            _text(d, x + 112, 220, 'trace + test', 23, INK, True, 'middle')
        _wrap(d, x + 20, 149, ['Start with the task, not its picture.', 'Name setting, anchor, oddity.', 'Explain the invariant and update.', 'Fix the first missing link.'][i], 185, 18, INK, 23)
        if i < 3:
            _arrow(d, x + 225, 236, x + 245, 236, GOLD, 3)
    _route(d, [(887, 95), (887, 61), (133, 61), (133, 95)], TEAL, 2)
    _text(d, 510, 35, 'Retest on a fresh small input, with the notes closed.', 20, TEAL, True, 'middle')
    return d

def _alias():
    d = _base('Shared identity and independent copies', 'alias-vs-copy', 'concept')
    for x, title in [(22, 'ONE OBJECT / TWO REFERENCES'), (510, 'TWO SEPARATE OBJECTS')]:
        _rect(d, x, 25, 468, 326, white, RULE, 12)
        _text(d, x + 22, 316, title, 20, TEAL, True)
    for x in [99, 289]:
        _pill(d, x, 250, 'ref', w=90)
    _rect(d, 143, 157, 190, 63, SAND, GOLD, 14)
    _text(d, 238, 180, 'one mutable value', 19, INK, True, 'middle')
    _arrow(d, 144, 244, 195, 223)
    _arrow(d, 334, 244, 281, 223)
    _wrap(d, 44, 110, 'A change through either handle reaches the same object.', 422, 21, INK)
    for x, label, fill in [(547, 'changed copy', SAND), (783, 'unchanged', MINT)]:
        _pill(d, x + 33, 250, 'ref', w=90)
        _rect(d, x, 157, 184, 63, fill, GOLD if fill == SAND else TEAL, 14)
        _text(d, x + 92, 180, label, 19, INK, True, 'middle')
        _arrow(d, x + 78, 244, x + 78, 223)
    _wrap(d, 532, 110, 'The shown change stays local. Nested objects need their own check.', 422, 21, INK)
    return d

def _directions():
    d = _base('DP direction and retained state', 'dp-directions', 'concept')
    xs = _panels(d, ['TOP-DOWN', 'BOTTOM-UP', 'ROLLING STORAGE'])
    x = xs[0]
    _node(d, x + 150, 266, 'n', True)
    _node(d, x + 84, 180, 'n-1')
    _node(d, x + 220, 180, 'n-2')
    _arrow(d, x + 134, 243, x + 98, 205)
    _arrow(d, x + 168, 243, x + 204, 205)
    _wrap(d, x + 20, 125, 'Ask for a state. Solve missing dependencies; reuse saved answers.', 264, 19, INK)
    x = xs[1]
    _cells(d, ['0', '1', '2', '3'], x + 22, 214, 260, [2, 3])
    _arrow(d, x + 61, 186, x + 241, 186)
    _wrap(d, x + 20, 134, 'Start at base cases. Complete dependencies before the next state.', 264, 19, INK)
    x = xs[2]
    _cells(d, ['3', '5'], x + 61, 246, 182, [0, 1])
    _arrow(d, x + 150, 235, x + 150, 203)
    _cells(d, ['5', '8'], x + 61, 145, 182, [1])
    _wrap(d, x + 20, 98, '3 + 5 = 8; retain only the next live pair.', 264, 19, INK)
    return d

def _boundaries():
    d = _base('One interval, two positions, or two sequences?', 'window-vs-pointers', 'concept')
    xs = _panels(d, ['ONE WINDOW', 'TWO POSITIONS', 'TWO SEQUENCES'])
    x = xs[0]
    cs = _cells(d, ['a', 'b', 'c', 'd', 'e'], x + 20, 216, 264, [1, 2, 3])
    _rect(d, cs[1] - 27, 207, cs[3] - cs[1] + 54, 66, None, GOLD, 8, 3)
    _wrap(d, x + 20, 152, 'One maintained range. State describes everything inside.', 264, 20, INK)
    x = xs[1]
    cs = _cells(d, ['2', '5', '8', '11'], x + 20, 216, 264, [0, 3])
    _arrow(d, cs[0], 176, cs[0], 207)
    _arrow(d, cs[-1], 176, cs[-1], 207)
    _text(d, cs[0], 151, 'L', 20, TEAL, True, 'middle')
    _text(d, cs[-1], 151, 'R', 20, TEAL, True, 'middle')
    _wrap(d, x + 20, 110, 'Separate positions on one sequence.', 264, 20, INK)
    x = xs[2]
    _cells(d, ['1', '3', '5'], x + 40, 236, 223, [1])
    _cells(d, ['2', '4', '6'], x + 40, 158, 223, [0])
    _wrap(d, x + 20, 108, 'One active index per sequence; each advances independently.', 264, 20, INK)
    return d

def _rollback():
    d = _base('Choose -> explore -> restore every local change', 'rollback', 'concept')
    xs = _panels(d, ['PARENT CHECKPOINT', 'EXPLORE ONE CHILD', 'SAME CHECKPOINT'])
    for i, x in enumerate(xs):
        _cells(d, ['1', '2'] if i == 1 else ['1'], x + 47, 224, 210 if i == 1 else 87, [1] if i == 1 else [])
        _pill(d, x + 30, 156, 'used = {1, 2}' if i == 1 else 'used = {1}', w=242)
        _wrap(d, x + 20, 109, ['Save the state siblings must share.', 'Update path and used-set together.', 'Undo both before the next sibling.'][i], 264, 20, INK)
    return d
CONCEPTS = {'room-sentence': _room_sentence, 'evidence-inference-code': _evidence, 'independent-signals': _signals, 'algorithm-to-scene': _algorithm_scene, 'recall-loop': _recall, 'alias-vs-copy': _alias, 'dp-directions': _directions, 'window-vs-pointers': _boundaries, 'rollback': _rollback}

def concept_diagram(key: str) -> Drawing:
    if key not in CONCEPTS:
        raise ValueError(f'Unknown concept diagram: {key}')
    return CONCEPTS[key]()

def _two_sum(d, e, data):
    labels = data['labels']
    values = list(map(int, labels))
    target = int(re.search('target\\s*=\\s*(-?\\d+)', e['example']['input']).group(1))
    a, b = data['highlight']
    if not a < b or values[a] + values[b] != target:
        raise ValueError('Two Sum highlight must contain distinct indices adding to target')
    xs = _panels(d, ['1  LOOK UP, THEN SAVE', '2  FIND THE COMPLEMENT', '3  RETURN TWO INDICES'], data['trace'])
    for i, x in enumerate(xs):
        _cells(d, labels, x + 21, 224, 262, [a] if i == 0 else [a, b], indexes=list(range(len(labels))))
    _pill(d, xs[0] + 28, 137, f'need {target - values[a]}; map empty', w=249, size=18)
    _pill(d, xs[1] + 32, 137, f'map: {values[a]} -> index {a}', w=240, size=18)
    _pill(d, xs[2] + 59, 137, f'indices {a}, {b}', w=183, size=21)

def _stock(d, e, data):
    values = list(map(int, data['labels']))
    buy, sell = data['highlight']
    if not buy < sell or values[sell] - values[buy] != max((values[j] - values[i] for i in range(len(values)) for j in range(i + 1, len(values))), default=0):
        raise ValueError('Stock highlight must be an optimal buy-before-sell pair')
    xs = _panels(d, ['1  KEEP THE EARLIER LOW', '2  CONSIDER A LATER SALE', '3  KEEP THE BEST PROFIT'], data['trace'])
    for i, x in enumerate(xs):
        _cells(d, data['labels'], x + 20, 231, 264, [buy] if i == 0 else [buy, sell], indexes=list(range(len(values))), font=19)
    _pill(d, xs[0] + 61, 141, f'min = {values[buy]}', w=182)
    _pill(d, xs[1] + 27, 141, f'{values[sell]} - {values[buy]} = {values[sell] - values[buy]}', w=250)
    _pill(d, xs[2] + 42, 141, f'best = {values[sell] - values[buy]}', w=220)

def _product(d, e, data):
    values = list(map(int, data['labels']))
    before = []
    after = [1] * len(values)
    p = 1
    for v in values:
        before.append(p)
        p *= v
    p = 1
    for i in range(len(values) - 1, -1, -1):
        after[i] = p
        p *= values[i]
    output = [a * b for a, b in zip(before, after)]
    xs = _panels(d, ['1  PREFIX PRODUCTS', '2  SUFFIX PRODUCTS', '3  MULTIPLY BOTH SIDES'], data['trace'])
    for x, row in zip(xs, [before, after, output]):
        _cells(d, row, x + 21, 208, 262, [2] if len(row) > 2 else [], indexes=list(range(len(row))))
    _arrow(d, xs[0] + 45, 274, xs[0] + 260, 274)
    _arrow(d, xs[1] + 260, 274, xs[1] + 45, 274)
    _text(d, xs[0] + 152, 143, 'left to right', 19, MUTED, anchor='middle')
    _text(d, xs[1] + 152, 143, 'right to left', 19, MUTED, anchor='middle')
    at = min(2, len(values) - 1)
    _text(d, xs[2] + 152, 143, f'{before[at]} x {after[at]} = {output[at]}', 23, TEAL, True, 'middle')

def _reverse(d, e, data):
    labels = data['labels']
    xs = _panels(d, ['1  SAVE THE NEXT NODE', '2  TURN ONE LINK', '3  RETURN THE NEW HEAD'], data['trace'])
    _chain(d, labels, xs[0] + 43, 219, 225, [0, 1])
    _pill(d, xs[0] + 56, 145, f'next = {labels[1]}', w=191)
    x = xs[1]
    _text(d, x + 37, 212, 'nil', 18, MUTED, anchor='middle')
    _node(d, x + 105, 219, labels[0], True, radius=18)
    _arrow(d, x + 85, 219, x + 58, 219)
    _chain(d, labels[1:], x + 154, 219, 116, nil=True)
    _pill(d, x + 39, 145, 'saved next stays reachable', w=228, size=16)
    _chain(d, list(reversed(labels)), xs[2] + 43, 219, 225, [0])
    _pill(d, xs[2] + 70, 145, f'head = {labels[-1]}', w=165)

def _merge(d, e, data):
    labels = data['labels']
    edges = data['edges']
    targets = {b for a, b in edges}
    heads = [i for i in range(len(labels)) if i not in targets]
    if len(heads) != 2:
        raise ValueError('Merge diagram needs two disjoint input chains')
    successor = dict(edges)

    def follow(i):
        result = []
        while i is not None:
            result.append(labels[i])
            i = successor.get(i)
            if len(result) > len(labels):
                raise ValueError('Merge input contains a cycle')
        return result
    a, b = [follow(h) for h in heads]
    if a != sorted(a, key=int) or b != sorted(b, key=int):
        raise ValueError('Merge inputs must be sorted')
    output = sorted(a + b, key=int)
    xs = _panels(d, ['1  COMPARE HEADS', '2  ADVANCE THE CHOSEN', '3  KEEP THE SAME NODES'], data['trace'])
    _chain(d, a, xs[0] + 45, 253, 214, [0], nil=False)
    _chain(d, b, xs[0] + 45, 176, 214, [0], nil=False)
    remaining = [a[:], b[:]]
    chosen = []
    last = 0
    for _ in range(2):
        last = 0 if remaining[0] and (not remaining[1] or int(remaining[0][0]) <= int(remaining[1][0])) else 1
        chosen.append(remaining[last].pop(0))
    live_chain = chosen + remaining[last]
    positions = _chain(d, live_chain, xs[1] + 32, 254, 240, [0, 1], nil=False)
    _text(d, positions[1], 214, 'tail', 18, TEAL, True, 'middle')
    _text(d, xs[1] + 152, 290, 'existing Next links', 18, MUTED, anchor='middle')
    _text(d, xs[1] + 29, 158, 'a' if last else 'b', 18, MUTED)
    _chain(d, remaining[1 - last], xs[1] + 94, 164, 166, nil=False)
    _chain(d, output, xs[2] + 27, 233, 249, nil=False)
    _text(d, xs[2] + 152, 165, 'one sorted chain', 20, TEAL, True, 'middle')

def _cycle(d, e, data):
    labels = data['labels']
    edges = data['edges']
    successor = dict(edges)
    slow = fast = 0
    states = [(slow, fast)]
    for step in range(1, 4):
        slow = successor[slow]
        fast = successor[successor[fast]]
        if step in (1, 3):
            states.append((slow, fast))
    xs = _panels(d, ['START / IDENTITY ONLY', 'AFTER ONE UPDATE', 'AFTER THREE UPDATES'], data['trace'])
    for x, (slow, fast) in zip(xs, states):
        pos = [x + 41 + i * 73 for i in range(len(labels))]
        for a, b in edges:
            if b > a:
                _arrow(d, pos[a] + 20, 219, pos[b] - 20, 219)
            else:
                _route(d, [(pos[a], 196), (pos[a], 149), (pos[b], 149), (pos[b], 195)], GOLD)
        for i, label in enumerate(labels):
            _node(d, pos[i], 219, label, i in (slow, fast), radius=18)
        _pill(d, pos[slow] - 37, 260, 'S', w=33, size=18)
        _pill(d, pos[fast] + 4, 260, 'F', fill=SAND, color=INK, w=33, size=18)
        _arrow(d, pos[slow] - 20.5, 258, pos[slow] - 6, 241, TEAL, 2)
        _arrow(d, pos[fast] + 20.5, 258, pos[fast] + 6, 241, GOLD, 2)
    d.add(String(500, 5, 'S = one link per update; F = two. Compare node identity, not equal values.', fontName='Helvetica', fontSize=18, fillColor=MUTED, textAnchor='middle'))

def _bfs(d, e, data):
    xs = _panels(d, ['1  DISCOVER START', '2  EXPAND DISTANCE ZERO', '3  DISCOVER THE GOAL'], data['trace'])
    edges = data['edges']
    labels = data['labels']
    start = int(re.search('start\\s*=\\s*(\\d+)', e['example']['input']).group(1))
    goal = int(re.search('goal\\s*=\\s*(\\d+)', e['example']['input']).group(1))
    adj = {i: [] for i in range(len(labels))}
    for a, b in edges:
        adj[a].append(b)
    queue = [start]
    parent = {start: None}
    states = [(queue[:], dict(parent), set())]
    done = set()
    while queue and goal not in parent:
        node = queue.pop(0)
        done.add(node)
        for nxt in adj[node]:
            if nxt not in parent:
                parent[nxt] = node
                queue.append(nxt)
        states.append((queue[:], dict(parent), set(done)))
    if len(states) != 3:
        raise ValueError('BFS illustration requires the provided two-layer trace')
    for x, (q, p, finished) in zip(xs, states):
        _graph(d, labels, edges, x + 4, 153, active=q, done=finished, chosen_edges=[(a, b) for b, a in p.items() if a is not None])
        _queue(d, [labels[i] for i in q], x + 27, 126)

def _islands(d, e, data):
    rows = data['labels']
    h = len(rows)
    w = len(rows[0])
    grid = [list(r) for r in rows]
    seen = set()
    components = []
    for r in range(h):
        for c in range(w):
            if grid[r][c] != '1' or (r, c) in seen:
                continue
            stack = [(r, c)]
            seen.add((r, c))
            component = []
            while stack:
                a, b = stack.pop()
                component.append((a, b))
                for nr, nc in [(a - 1, b), (a + 1, b), (a, b - 1), (a, b + 1)]:
                    if 0 <= nr < h and 0 <= nc < w and (grid[nr][nc] == '1') and ((nr, nc) not in seen):
                        seen.add((nr, nc))
                        stack.append((nr, nc))
            components.append(component)
    if len(components) != 3:
        raise ValueError('Island illustration expects the provided three-component trace')
    xs = _panels(d, ['1  DRAIN THE FIRST PATCH', '2  CONTINUE THE SCAN', '3  DRAIN THE LAST PATCH'], data['trace'])
    visited = set()
    for frame, x in enumerate(xs):
        current = set(components[frame])
        cell = min(35, 245 / w, 161 / h)
        left = x + (304 - w * cell) / 2
        for r in range(h):
            for c in range(w):
                point = (r, c)
                active = point in current
                past = point in visited
                fill = TEAL if active else MINT if past else SAND if rows[r][c] == '1' else PAPER
                _rect(d, left + c * cell, 292 - (r + 1) * cell, cell - 3, cell - 3, fill, RULE, 3)
                _text(d, left + (c + 0.5) * cell - 1.5, 292 - (r + 0.67) * cell, '0' if past or active else rows[r][c], 18, white if active else INK, active, 'middle')
        _text(d, x + 152, 127, f'count = {frame + 1}', 19, TEAL, True, 'middle')
        visited |= current

def _courses(d, e, data):
    labels = data['labels']
    edges = data['edges']
    degree = [0] * len(labels)
    for a, b in edges:
        degree[b] += 1
    q = [i for i, n in enumerate(degree) if n == 0]
    states = [(q[:], degree[:], set())]
    done = set()
    for group in [[0], [1, 2]]:
        for node in group:
            if node not in q:
                raise ValueError('Course trace schedules a blocked vertex')
            q.remove(node)
            done.add(node)
            for a, b in edges:
                if a == node:
                    degree[b] -= 1
                    if degree[b] == 0:
                        q.append(b)
        states.append((q[:], degree[:], set(done)))
    xs = _panels(d, ['1  ENQUEUE READY WORK', '2  COMPLETE COURSE 0', '3  RELEASE COURSE 3'], data['trace'])
    for x, (q, deg, done) in zip(xs, states):
        _graph(d, labels, edges, x + 4, 163, active=q, done=done, annotations=[f'in: {n}' for n in deg])
        _queue(d, [labels[i] for i in q], x + 25, 119, 'ready queue')

def _stairs(d, e, data):
    pairs = [tuple(map(int, label.split(':'))) for label in data['labels']]
    lookup = dict(pairs)
    if pairs[0] != (0, 1) or pairs[1] != (1, 1):
        raise ValueError('Stairs bases must be one empty way and one first-step way')
    for i, value in pairs[2:]:
        if value != lookup[i - 1] + lookup[i - 2]:
            raise ValueError('Stairs trace contradicts its recurrence')
    end = pairs[-1][0]
    xs = _panels(d, ['1  START FROM THE BASES', '2  KEEP THE LATEST PAIR', '3  COMPUTE, THEN ROLL'], data['trace'])
    for x, indices in zip(xs, [(0, 1), (end - 2, end - 1), (end - 1, end)]):
        _cells(d, [lookup[i] for i in indices], x + 55, 210, 193, [1], indexes=[f'ways[{i}]' for i in indices])
    _text(d, xs[0] + 152, 145, 'two live values', 21, TEAL, True, 'middle')
    _text(d, xs[1] + 152, 145, 'old values still intact', 19, TEAL, True, 'middle')
    _text(d, xs[2] + 152, 145, f'{lookup[end - 2]} + {lookup[end - 1]} = {lookup[end]}', 23, TEAL, True, 'middle')

def _coins(d, e, data):
    raw = re.search('coins\\s*=\\s*\\[([^]]+)\\]', e['example']['input']).group(1)
    coins = [int(v.strip()) for v in raw.split(',')]
    pairs = [tuple(map(int, label.split(':'))) for label in data['labels']]
    dp = dict(pairs)
    amount = pairs[-1][0]
    if any((c <= 0 for c in coins)) or dp[0] != 0:
        raise ValueError('Coin diagram requires positive coins and dp[0]=0')
    for n, value in pairs[1:]:
        expected = min((dp[n - c] + 1 for c in coins if c <= n and dp[n - c] >= 0), default=-1)
        if value != expected:
            raise ValueError('Coin trace contradicts the minimum-count recurrence')
    usable = [c for c in coins if c <= amount and dp[amount - c] >= 0]
    if not usable:
        raise ValueError('Coin illustration requires a reachable positive final amount')
    costs = [dp[amount - c] + 1 for c in usable]
    chosen = usable[costs.index(min(costs))]
    xs = _panels(d, ['1  READ A SOLVED STATE', '2  TRY EACH LAST COIN', '3  KEEP THE MINIMUM'], data['trace'])
    _cells(d, [n for n, v in pairs], xs[0] + 19, 251, 266, [amount - chosen], cell_h=32, font=17)
    _cells(d, [v for n, v in pairs], xs[0] + 19, 210, 266, [amount - chosen], cell_h=32, font=17)
    _text(d, xs[0] + 152, 150, f'dp[{amount - chosen}] = {dp[amount - chosen]}', 22, TEAL, True, 'middle')
    for j, (coin, cost) in enumerate(zip(usable, costs)):
        x = xs[1] + 36 + j * 88
        fill = TEAL if coin == chosen else RULE
        _rect(d, x, 161, 52, cost * 31, fill, fill, 5)
        _text(d, x + 26, 173 + cost * 31, cost, 22, INK, True, 'middle')
        _text(d, x + 26, 133, f'+{coin}', 18, MUTED, anchor='middle')
    _text(d, xs[2] + 152, 260, f'dp[{amount}] = {min(costs)}', 28, TEAL, True, 'middle')
    solution = []
    n = amount
    while n:
        coin = next((c for c in coins if c <= n and dp[n - c] >= 0 and dp[n - c] + 1 == dp[n]))
        solution.append(coin)
        n -= coin
    for j, coin in enumerate(solution):
        _node(d, xs[2] + 112 + j * 73, 191, coin, True)
    _text(d, xs[2] + 152, 140, 'minimum, not largest coin first', 16, MUTED, anchor='middle')

def _houses(d, e, data):
    values = list(map(int, data['labels']))
    best = [0]
    for i, v in enumerate(values):
        best.append(max(best[-1], v + (best[i - 1] if i else 0)))
    selected = set()
    i = len(values)
    while i:
        if best[i] == best[i - 1]:
            i -= 1
        else:
            selected.add(i - 1)
            i = max(0, i - 2)
    if selected != set(data['highlight']):
        raise ValueError('House highlights do not match the optimal nonadjacent set')
    frames = [len(values) - 3, len(values) - 2, len(values) - 1]
    xs = _panels(d, ['1  BUILD THE BEST PREFIX', '2  SKIP THE NEXT HOUSE', '3  TAKE WITH TWO-BACK'], data['trace'])
    for x, at in zip(xs, frames):
        _cells(d, values, x + 21, 221, 262, [j for j in selected if j <= at], indexes=list(range(len(values))), font=19)
        before = best[at]
        two_back = best[at - 1] if at else 0
        take = two_back + values[at]
        _text(d, x + 152, 153, f'max({before}, {two_back} + {values[at]}) = {max(before, take)}', 19, TEAL, True, 'middle')
PROBLEMS = {'two-sum': ('array', _two_sum), 'best-time-to-buy-sell-stock': ('array', _stock), 'product-except-self': ('array', _product), 'reverse-linked-list': ('linked-list', _reverse), 'merge-two-sorted-lists': ('linked-list', _merge), 'linked-list-cycle': ('linked-list', _cycle), 'unweighted-shortest-path': ('graph', _bfs), 'number-of-islands': ('grid', _islands), 'course-schedule': ('graph', _courses), 'climbing-stairs': ('dp', _stairs), 'coin-change': ('dp', _coins), 'house-robber': ('dp', _houses)}

def problem_diagram(example: dict) -> Drawing:
    identity = example.get('id')
    data = example.get('diagram', {})
    kind = data.get('kind')
    if kind not in {'array', 'linked-list', 'graph', 'grid', 'dp'}:
        raise ValueError(f'Unknown problem diagram kind: {kind}')
    if identity not in PROBLEMS:
        raise ValueError(f'Unknown problem diagram: {identity}')
    expected, render = PROBLEMS[identity]
    if expected != kind:
        raise ValueError(f'{identity} requires diagram kind {expected}, got {kind}')
    labels = data.get('labels')
    trace = data.get('trace')
    if not isinstance(labels, list) or not labels or (not all((isinstance(v, str) for v in labels))):
        raise ValueError('Diagram labels must be a nonempty string array')
    if not isinstance(trace, list) or len(trace) != 3 or (not all((isinstance(v, str) and v.strip() for v in trace))):
        raise ValueError('Problem diagrams require three provided trace steps')
    for index in data.get('highlight', []):
        if not isinstance(index, int) or not 0 <= index < len(labels):
            raise ValueError(f'Invalid highlight: {index}')
    for edge in data.get('edges', []):
        if len(edge) != 2 or not all((isinstance(i, int) and 0 <= i < len(labels) for i in edge)):
            raise ValueError(f'Invalid diagram edge: {edge}')
    if kind == 'grid' and (len({len(row) for row in labels}) != 1 or not all((re.fullmatch('[01]+', row) for row in labels))):
        raise ValueError('Island diagram requires a rectangular 0/1 grid')
    drawing = _base(example['title'], identity, kind, trace)
    render(drawing, example, data)
    object.__setattr__(drawing, 'diagram_metadata', {'id': identity, 'kind': kind, 'title': example['title'], 'description': '. '.join(trace), 'trace': list(trace), 'labels': list(labels), 'edges': [list(edge) for edge in data.get('edges', [])], 'highlight': list(data.get('highlight', []))})
    return drawing
