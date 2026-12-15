#!/usr/bin/env python3
import argparse
import copy
import hashlib
import io
import importlib.util
import json
import re
import subprocess
from collections import Counter, defaultdict
from pathlib import Path

import pdfplumber
from PIL import Image
from pypdf import PdfReader

HERE = Path(__file__).resolve().parent
LEARN = HERE.parents[2]
EDITORIAL = ['graph-editorial-notes.json', 'dp-editorial-notes.json',
             'editorial-a.json', 'editorial-b.json', 'editorial-c.json']
AUDITS = ['dp-editorial-audit.json', 'editorial-a-audit.json',
          'editorial-b-audit.json', 'editorial-c-audit.json']


def sha(data):
    return hashlib.sha256(data).hexdigest()


def load(path):
    return json.loads(Path(path).read_text())


def display_cleaner():
    spec = importlib.util.spec_from_file_location('problem_review_display_contract', HERE / 'render.py')
    renderer = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(renderer)
    return renderer.clean


def source_contract(data_path):
    script = r'''
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const root=process.argv[1],data=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const req=require('module').createRequire(path.join(root,'package.json')),ts=req('typescript');
const cache=new Map();
function tree(file){if(!cache.has(file))cache.set(file,ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true));return cache.get(file)}
function value(file,name){const t=tree(file);for(const s of t.statements)if(ts.isVariableStatement(s))for(const d of s.declarationList.declarations)if(ts.isIdentifier(d.name)&&d.name.text===name)return d.initializer;throw Error(file+': '+name)}
const metaPath=path.join(root,'src/plugins/_generated/pluginMeta.ts');
const metas=JSON.parse(value(metaPath,'PLUGIN_META').getText(tree(metaPath)));
const hashes={};
for(const p of data.problems){let code;if(p.id.startsWith('imp-')||p.id.startsWith('prep-')){const name=p.id.startsWith('imp-')?'IMPORTED_DATA':'PREP_DATA';const list=JSON.parse(value(p.sourcePath,name).getText(tree(p.sourcePath)));code=list.find(x=>x.id===p.id)?.code;}else{const v=value(p.sourcePath,'goSolution');if(!ts.isNoSubstitutionTemplateLiteral(v)&&!ts.isStringLiteral(v))throw Error('Nonliteral Go '+p.id);code=v.text;}if(typeof code!=='string')throw Error('Missing Go '+p.id);hashes[p.id]=crypto.createHash('sha256').update(code).digest('hex');}
const collator=new Intl.Collator('en',{numeric:true,sensitivity:'base'}),rank={Easy:0,Medium:1,Hard:2};
const groups=['graphs','dynamic-programming',...data.groups.filter(g=>!['graphs','dynamic-programming'].includes(g.id)).sort((a,b)=>collator.compare(a.title,b.title)).map(g=>g.id)];
const order=[...data.problems].sort((a,b)=>groups.indexOf(a.groupId)-groups.indexOf(b.groupId)||rank[a.difficulty]-rank[b.difficulty]||collator.compare(a.title,b.title)||collator.compare(a.id,b.id)).map(p=>p.id);
console.log(JSON.stringify({ids:metas.map(p=>p.id),hashes,groups,order}));
'''
    result = subprocess.run(['node', '-e', script, str(LEARN), str(data_path.resolve())],
                            capture_output=True, text=True, check=True)
    return json.loads(result.stdout)


def watermark_states(page):
    state, stack, found = {'alpha': 1.0, 'size': 0.0}, [], []
    ext = page.get('/Resources', {}).get('/ExtGState', {})
    for args, op in page.get_contents().operations:
        if op == b'q':
            stack.append(state.copy())
        elif op == b'Q':
            state = stack.pop() if stack else {'alpha': 1.0, 'size': 0.0}
        elif op == b'gs':
            gs = ext.get(args[0], {})
            if hasattr(gs, 'get_object'):
                gs = gs.get_object()
            state['alpha'] = float(gs.get('/ca', state['alpha']))
        elif op == b'Tf':
            state['size'] = float(args[1])
        elif op in (b'Tj', b'TJ', b"'", b'"'):
            values = args[0] if op == b'TJ' else [args[-1]]
            text = ''.join(str(value) for value in values if isinstance(value, str))
            if text == 'LINEARBITS' and abs(state['size'] - 62) < .01:
                found.append(state.copy())
    return found


def rotated(char):
    matrix = char.get('matrix', (1, 0, 0, 1, 0, 0))
    return abs(matrix[1]) > .001 or abs(matrix[2]) > .001


def verify(args):
    data, manifest, boxes = load(args.data), load(args.manifest), load(args.code_boxes)
    problems = {p['id']: p for p in data['problems']}
    errors, warnings, checks = [], [], {}

    def check(condition, kind, detail):
        if not condition:
            errors.append({'kind': kind, 'detail': detail})
        return condition

    check(len(problems) == len(data['problems']) == data['catalogCount'] == 381, 'catalog', 'Expected 381 unique source IDs')
    contract = source_contract(args.data)
    check(set(contract['ids']) == set(problems) and len(contract['ids']) == 381, 'catalog', 'Export/source catalog ID sets differ')
    check(contract['groups'] == data['groupOrder'], 'order', 'Topic ordering differs from Graphs, DP, alphabetical')
    check(contract['order'] == [p['id'] for p in data['problems']], 'order', 'Source problems are not difficulty/title/ID sorted')
    group_counts = Counter(p['groupId'] for p in data['problems'])
    check(group_counts['graphs'] == 33 and group_counts['dynamic-programming'] == 29, 'order', 'Graphs/DP counts differ from 33/29')
    check([p['groupId'] for p in data['problems'][:62]] == ['graphs'] * 33 + ['dynamic-programming'] * 29, 'order', 'Graphs and DP do not lead the source catalog')
    for p in data['problems']:
        check(sha(p['code'].encode()) == p['codeSha256'] == contract['hashes'][p['id']], 'source-code', p['id'])
        path = Path(p['room']['path'])
        check(path.is_file() and sha(path.read_bytes()) == p['room']['sha256'], 'source-art', p['id'])
    source_matches = 0
    for entry in data['sources']:
        path = Path(entry['path'])
        actual = sha(path.read_bytes()) if path.is_file() else None
        source_matches += check(actual == entry['sha256'], 'source-hash', {'path': str(path), 'snapshotSha256': entry['sha256'], 'currentSha256': actual})
    checks.update(catalogProblems=381, sourceCodeHashes=381, sourceArtHashes=381,
                  sourceFileHashesChecked=len(data['sources']), sourceFileHashesMatched=source_matches)

    edited = copy.deepcopy(problems)
    applied, editorial_hashes = {}, {}
    for filename in EDITORIAL:
        path = HERE / filename
        if not check(path.exists(), 'editorial-file', filename):
            continue
        editorial_hashes[filename] = sha(path.read_bytes())
        changes = load(path)
        changes = changes.get('overrides', changes)
        for id_, fields in changes.items():
            if not check(id_ in edited, 'editorial-id', id_):
                continue
            for field, value in fields.items():
                target = edited[id_]['training'] if field in ('invariant', 'guardrail', 'nextMove', 'proof') else edited[id_]
                target[field] = value
            applied[id_] = sorted(set(applied.get(id_, [])) | set(fields))
    audited = list(load(HERE / 'graph-editorial-notes.json'))
    check(set(audited) == {p['id'] for p in data['problems'] if p['groupId'] == 'graphs'}, 'editorial-coverage', 'Graph notes do not cover exactly 33 graph IDs')
    for filename in AUDITS:
        path = HERE / filename
        if not check(path.exists(), 'editorial-audit', filename):
            continue
        audit = load(path)
        audited.extend(audit['auditedIds'])
        editorial_hashes[filename] = sha(path.read_bytes())
        for id_, value in audit.get('codeSha256ById', {}).items():
            check(id_ in problems and problems[id_]['codeSha256'] == value, 'editorial-code-drift', id_)
    check(len(audited) == len(set(audited)) == 381 and set(audited) == set(problems), 'editorial-coverage', {'count': len(audited), 'missing': sorted(set(problems) - set(audited))})
    check(manifest.get('editorialOverrides') == applied, 'editorial-drift', 'PDF manifest does not reflect the current editorial files')
    checks['editoriallyAuditedProblems'] = len(set(audited))

    selected_ids = [p['id'] for p in manifest['problems']]
    if args.sample:
        check(manifest.get('sample') and len(selected_ids) == 6, 'sample', 'Expected the six-problem sample')
        expected_ids = [id_ for id_ in contract['order'] if id_ in set(selected_ids)]
    else:
        check(not manifest.get('sample'), 'catalog', 'Full verification received a sample manifest')
        expected_ids = contract['order']
    check(selected_ids == expected_ids and len(set(selected_ids)) == len(selected_ids), 'pdf-catalog', 'Manifest ID coverage or order differs')
    check(manifest['problemCount'] == len(selected_ids), 'pdf-catalog', 'Manifest count differs')
    check(manifest['sourceSha256'] == sha(args.data.read_bytes()), 'manifest-source', 'Manifest data hash is stale')
    check(manifest['pdfSha256'] == sha(args.pdf.read_bytes()), 'manifest-pdf', 'Manifest PDF hash is stale')
    for ordinal, item in enumerate(manifest['problems'], 1):
        p = problems[item['id']]
        check(item['ordinal'] == ordinal and item['title'] == p['title'] and item['group'] == p['groupId'], 'manifest-problem', item['id'])
        check(item['codeSha256'] == p['codeSha256'] and item['roomSha256'] == p['room']['sha256'], 'manifest-hash', item['id'])

    clean = display_cleaner()

    def compact(value):
        value = clean(value)
        value = re.sub(r'\*\*(.+?)\*\*', r'\1', value)
        value = re.sub(r'`([^`]+)`', r'\1', value)
        return re.sub(r'\s+', '', value)

    def strip_title(value, p):
        for prefix in (p['title'] + ': ', 'For ' + p['title'] + ', '):
            if value.startswith(prefix):
                return value[len(prefix):]
        return value

    reader = PdfReader(args.pdf)
    check(len(reader.pages) == manifest['pageCount'], 'page-count', 'Manifest page count differs')
    ref_pages = {(p.indirect_reference.idnum, p.indirect_reference.generation): i for i, p in enumerate(reader.pages, 1)}
    named = reader.named_destinations

    def destination_page(dest):
        if isinstance(dest, str):
            dest = named.get(dest)
        if hasattr(dest, 'dest_array'):
            dest = dest.dest_array
        if not isinstance(dest, (list, tuple)) or not dest:
            return None
        target = dest[0]
        return ref_pages.get((getattr(target, 'idnum', None), getattr(target, 'generation', None)))

    outline_entries = []

    def walk_outline(items):
        for item in items:
            if isinstance(item, list):
                walk_outline(item)
            else:
                number = reader.get_destination_page_number(item)
                check(number is not None and 0 <= number < len(reader.pages), 'outline-target', str(item.get('/Title')))
                outline_entries.append((str(item.get('/Title')), None if number is None else number + 1))

    walk_outline(reader.outline)
    for item in manifest['problems']:
        check((clean(f"{item['ordinal']:03d}. {item['title']}"), item['recallPage']) in outline_entries, 'problem-outline', item['id'])
        check(('Go solution', item['codePage']) in outline_entries, 'code-outline', item['id'])

    boxes_by_page = defaultdict(list)
    reconstructed = defaultdict(lambda: defaultdict(list))
    for row in boxes:
        check(row['id'] in selected_ids and 1 <= row['page'] <= len(reader.pages), 'code-box', {'id': row['id'], 'page': row['page']})
        boxes_by_page[row['page']].append(row)
    recall_at = {p['recallPage']: p for p in manifest['problems']}
    page_texts, pdf_ids, image_ids, links = {}, [], set(), defaultdict(set)
    image_hashes = {}
    totals = Counter()
    with pdfplumber.open(args.pdf) as pdf:
        for page_number, page in enumerate(pdf.pages, 1):
            raw = reader.pages[page_number - 1]
            chars = [c for c in page.chars if not rotated(c)]
            text = page.filter(lambda obj: obj.get('object_type') != 'char' or not rotated(obj)).extract_text(x_tolerance=1, y_tolerance=3) or ''
            page_texts[page_number] = compact(text)
            if any(c['text'] in ('\x00', '\ufffd', '\u25a0') for c in page.chars):
                errors.append({'kind': 'glyph', 'detail': {'page': page_number}})
            bad_page = [c for c in chars if c['text'].strip() and (c['x0'] < -.5 or c['x1'] > page.width + .5 or c['top'] < -.5 or c['bottom'] > page.height + .5)]
            check(not bad_page, 'page-overflow', {'page': page_number, 'text': ''.join(c['text'] for c in bad_page)[:150]})
            bad_frame = [c for c in chars if c['text'].strip() and 35 <= c['top'] < 754 and (c['x0'] < 35 or c['x1'] > 577 or c['bottom'] > 753)]
            check(not bad_frame, 'frame-overflow', {'page': page_number, 'text': ''.join(c['text'] for c in bad_frame)[:150]})
            watermarks = watermark_states(raw)
            check(len(watermarks) == 1 and abs(watermarks[0]['alpha'] - .045) < 1e-6, 'watermark', {'page': page_number, 'states': watermarks})
            totals['watermarkedPages'] += len(watermarks)
            footer_ids = ''.join(c['text'] for c in chars if abs(c['size'] - 6.2) < .01)
            if footer_ids:
                check(footer_ids in selected_ids, 'pdf-id', {'page': page_number, 'id': footer_ids})
                pdf_ids.append(footer_ids)
                check(page_number in recall_at and recall_at[page_number]['id'] == footer_ids, 'recall-location', footer_ids)

            code_chars = [c for c in chars if 'Courier' in c['fontname'] and abs(c['size'] - 9.1) < .01]
            assigned = set()
            for row in boxes_by_page[page_number]:
                x0, top, x1, bottom = row['bbox']
                check(35 <= x0 < x1 <= 577 and 39 <= top < bottom <= 753, 'code-bounds', {'id': row['id'], 'page': page_number, 'line': row['line']})
                chosen = [(i, c) for i, c in enumerate(code_chars) if c['x0'] >= x0 - .02 and c['x1'] <= x1 + .02 and c['top'] >= top - .02 and c['bottom'] <= bottom + .02]
                chosen.sort(key=lambda item: item[1]['x0'])
                actual = ''.join(c['text'] for _, c in chosen)
                check(actual == row['text'], 'code-row', {'id': row['id'], 'page': page_number, 'line': row['line'], 'expected': row['text'], 'actual': actual})
                duplicate = [i for i, _ in chosen if i in assigned]
                check(not duplicate, 'code-overlap', {'page': page_number, 'line': row['line']})
                assigned.update(i for i, _ in chosen)
                reconstructed[row['id']][row['line']].append((row['continued'], actual))
                totals['codeRows'] += 1
            check(len(assigned) == len(code_chars), 'unaccounted-code', {'page': page_number, 'count': len(code_chars) - len(assigned)})
            totals['codeCharacters'] += len(code_chars)

            if page_number in recall_at:
                item = recall_at[page_number]
                p = problems[item['id']]
                check(len(page.images) == 1, 'recall-image-count', {'id': item['id'], 'count': len(page.images)})
                if page.images:
                    photo = page.images[0]
                    image_ids.add(photo['stream'].objid)
                    check(tuple(photo['srcsize']) == (p['room']['dimensions']['width'], p['room']['dimensions']['height']), 'recall-image-size', item['id'])
                    check(photo['x0'] >= 35 and photo['x1'] <= 577 and photo['top'] >= 42 and photo['bottom'] <= 750, 'recall-image-bounds', item['id'])
                    image_data = next((v.get_object().get_data() for v in raw['/Resources'].get('/XObject', {}).values() if v.idnum == photo['stream'].objid), None)
                    stream = io.BytesIO()
                    with Image.open(p['room']['path']) as original:
                        original.convert('RGB').save(stream, format='JPEG', quality=92)
                    check(image_data is not None and sha(image_data) == sha(stream.getvalue()), 'recall-image-source', item['id'])
                    image_hashes[item['id']] = sha(stream.getvalue())
                    collisions = [c for c in chars if c['text'].strip() and c['x0'] < photo['x1'] and c['x1'] > photo['x0'] and c['top'] < photo['bottom'] and c['bottom'] > photo['top'] and not (abs(c['size'] - 7) < .01 or abs(c['size'] - 5.4) < .01)]
                    check(not collisions, 'text-image-overlap', {'id': item['id'], 'text': ''.join(c['text'] for c in collisions)[:150]})

            for ref in raw.get('/Annots', []):
                annotation = ref.get_object()
                if annotation.get('/Subtype') != '/Link':
                    continue
                dest = annotation.get('/Dest')
                action = annotation.get('/A', {})
                if not dest and action.get('/S') == '/GoTo':
                    dest = action.get('/D')
                if dest:
                    target = destination_page(dest)
                    check(target is not None, 'link-target', {'page': page_number, 'destination': str(dest)})
                    links[page_number].add(target)
                    totals['internalLinks'] += 1
                    rect = list(map(float, annotation['/Rect']))
                    check(0 <= rect[0] < rect[2] <= page.width and 0 <= rect[1] < rect[3] <= page.height, 'link-bounds', page_number)
                    digits = ''.join(c['text'] for c in chars if abs(c['size'] - 9) < .01 and c['x0'] >= 540 and c['top'] >= page.height - rect[3] - 1 and c['bottom'] <= page.height - rect[1] + 1)
                    if digits:
                        check(digits.isdigit() and int(digits) == target, 'directory-page-number', {'page': page_number, 'printed': digits, 'target': target})
                        totals['directoryPageNumbers'] += 1
                elif action.get('/S') == '/URI':
                    check(str(action.get('/URI', '')).startswith(('https://', 'http://', 'mailto:')), 'external-link', page_number)
                    totals['externalLinks'] += 1
                else:
                    check(False, 'link-target', {'page': page_number, 'annotation': str(annotation)})
            page.close()

    check(pdf_ids == expected_ids, 'pdf-catalog', {'extracted': len(pdf_ids), 'expected': len(expected_ids), 'missing': sorted(set(expected_ids) - set(pdf_ids))})
    check(len(image_ids) == len(expected_ids) and len(set(image_hashes.values())) == len(expected_ids), 'unique-room-images', {'objects': len(image_ids), 'imageHashes': len(set(image_hashes.values()))})
    check(set(reconstructed) == set(expected_ids), 'code-coverage', 'Rendered code ID set differs')
    for item in manifest['problems']:
        id_, p = item['id'], edited[item['id']]
        expected_lines = p['code'].expandtabs(4).split('\n')
        lines = reconstructed[id_]
        check(sorted(lines) == list(range(1, len(expected_lines) + 1)), 'code-lines', id_)
        actual_lines = []
        for number in range(1, len(expected_lines) + 1):
            parts = lines.get(number, [])
            check(bool(parts) and not parts[0][0] and all(part[0] for part in parts[1:]), 'code-continuations', {'id': id_, 'line': number})
            actual_lines.append(''.join(part[1] for part in parts))
        check('\n'.join(actual_lines) == p['code'].expandtabs(4), 'full-code', id_)
        recall, code_page = item['recallPage'], item['codePage']
        check(code_page in links[recall] and recall in links[code_page], 'recall-code-navigation', id_)
        index_links = [page for page, targets in links.items() if recall in targets and page < recall or recall in targets and 'alphabetical' in page_texts.get(page, '').lower()]
        check(len(set(index_links)) >= 2, 'index-navigation', {'id': id_, 'indexPages': index_links})
        next_recall = min((x['recallPage'] for x in manifest['problems'] if x['recallPage'] > recall), default=len(reader.pages) + 1)
        spread = ''.join(page_texts[n] for n in range(recall, next_recall))
        recall_text = page_texts[recall]
        code_text = ''.join(page_texts[n] for n in range(code_page, next_recall))
        fields = {
            'title': (p['title'], recall_text), 'code-title': (p['title'], page_texts[code_page]),
            'task': (p['statements'][0], recall_text), 'pattern': (p['pattern'], recall_text),
            'room-cue': (p['room']['solutionCue'], recall_text),
            'invariant': (strip_title(p['training']['invariant'], p), recall_text),
            'guardrail': (strip_title(p['training']['guardrail'], p), code_text),
            'time': ('Time: ' + p['time'], code_text), 'space': ('Space: ' + p['space'], code_text),
            'example-output': (p['cases'][0]['output'].strip(), spread),
        }
        if p.get('roomNote'):
            fields['room-note'] = (p['roomNote'], recall_text)
        example = p['cases'][0]['input'].strip()
        try:
            example = json.dumps(json.loads(example), ensure_ascii=False, separators=(',', ':'))
        except (ValueError, TypeError):
            example = re.sub(r'\s+', ' ', example)
        fields['example-input'] = (example, spread)
        for field, (value, haystack) in fields.items():
            check(compact(value) in haystack, 'missing-text', {'id': id_, 'field': field, 'recallPage': recall})
            totals['textFieldsChecked'] += 1
    for key, number in manifest['locations'].items():
        check(1 <= number <= len(reader.pages), 'location-page', key)
        if key.startswith('problem-'):
            check(key[8:] in selected_ids, 'location-id', key)
    check(Counter(page for _, page in outline_entries) == Counter(manifest['locations'].values()), 'outline-coverage', 'Outline destination pages do not match all declared locations')
    checks.update(totals)
    checks.update(pdfProblems=len(pdf_ids), exactCodeProblems=len(reconstructed), uniqueRecallImageObjects=len(image_ids), bookmarks=len(outline_entries), pageCount=len(reader.pages))
    warnings.append('Structural verification complements visual page review; it does not prove algorithm correctness or assess illustration aesthetics.')
    return {'passed': not errors, 'pdfChecksPassed': not any(error['kind'] != 'source-hash' for error in errors),
            'sourceFreshnessPassed': source_matches == len(data['sources']),
            'sample': args.sample, 'checks': checks, 'errors': errors, 'warnings': warnings,
            'pdf': str(args.pdf.resolve()), 'pdfSha256': sha(args.pdf.read_bytes()),
            'dataSha256': sha(args.data.read_bytes()), 'manifestSha256': sha(args.manifest.read_bytes()),
            'codeBoxesSha256': sha(args.code_boxes.read_bytes()), 'editorialSha256': editorial_hashes,
            'verifierSha256': sha(Path(__file__).read_bytes()),
            'rendererSha256': sha((HERE / 'render.py').read_bytes()),
            'baseRendererSha256': sha((HERE.parent / 'render-memory-language-book.py').read_bytes()),
            'verifiedTextFields': ['title', 'pattern', 'task', 'room cue', 'room note', 'invariant', 'guardrail', 'complexity', 'first illustrated example'],
            'unprintedSourceFields': ['recipe', 'training.nextMove', 'training.proof']}


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    for name in ['data', 'pdf', 'manifest', 'code-boxes', 'report']:
        parser.add_argument('--' + name, required=True, type=Path)
    parser.add_argument('--sample', action='store_true')
    args = parser.parse_args()
    result = verify(args)
    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text(json.dumps(result, indent=2, ensure_ascii=False) + '\n')
    print(json.dumps({'passed': result['passed'], 'checks': result['checks'], 'errorCount': len(result['errors']), 'firstErrors': result['errors'][:12], 'report': str(args.report)}, indent=2))
    raise SystemExit(0 if result['passed'] else 1)
