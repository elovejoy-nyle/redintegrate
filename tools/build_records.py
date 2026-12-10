#!/usr/bin/env python3
"""Sort flat EOL tester records into one folder per board and build the pages.

    python3 tools/build_records.py SOURCE_DIR [SOURCE_DIR ...] --out records
        [--map viewer/map.json] [--site https://elovejoy-nyle.github.io/redintegrate]
        [--tidy]

SOURCE_DIR is searched recursively for NYL-<serial>[-r<n>].md / .json (the
tester's flat ledger, or an old flat records/ folder). For each board it writes

    records/NYL-000001/md/*.md          copies of the reports
    records/NYL-000001/json/*.json
    records/NYL-000001/summary.json     every attempt, parsed, for the board page
    records/NYL-000001/README.md        latest result, readable on github.com
    records/NYL-000001/index.html       the board page (loads viewer/app.js)

and at the top: records/boards.json, records/README.md, records/index.html.
--tidy removes old flat NYL-* files left directly in records/ or records/json/
once their copies are in the board folders. Nothing else is ever deleted.
"""
import argparse, json, os, re, shutil, sys
from datetime import datetime
try:
    from zoneinfo import ZoneInfo
    EASTERN = ZoneInfo('America/New_York')
except Exception:          # no tz database: fall back to the raw UTC stamp
    EASTERN = None


def eastern(stamp):
    """'2026-12-09T21:10:34Z' -> '2026-12-09 16:10' (Eastern, follows daylight saving)."""
    if not stamp or EASTERN is None:
        return stamp or ''
    try:
        return datetime.fromisoformat(stamp.replace('Z', '+00:00')).astimezone(EASTERN).strftime('%Y-%m-%d %H:%M')
    except ValueError:
        return stamp
from collections import defaultdict

NAME = re.compile(r'^(NYL-\d+)(?:-r(\d+))?\.(md|json)$')
DAC_ROW = re.compile(r'^(/dac/voltage_setpoint) @ (\d+)V$')
BOARD_REV = 'V1.4'   # records don't carry a board revision yet


def find_files(sources):
    found = defaultdict(dict)  # (serial, attempt) -> {'md': path, 'json': path}
    for src in sources:
        for root, _, files in os.walk(src):
            for f in files:
                m = NAME.match(f)
                if m:
                    found[(m.group(1), int(m.group(2) or 1))][m.group(3)] = os.path.join(root, f)
    return found


def md_tables(text):
    """Yield (heading, rows) for each markdown table, rows as lists of cells."""
    heading, rows = '', []
    for line in text.splitlines() + ['']:
        if line.startswith('#'):
            heading = line.lstrip('#').strip()
        if line.startswith('|'):
            cells = [c.strip() for c in line.strip().strip('|').split('|')]
            if not all(set(c) <= set('-: ') for c in cells):
                rows.append(cells)
        elif rows:
            yield heading, rows
            rows = []


def status(cell):
    c = cell.replace('*', '').strip().upper()
    return 'p' if c in ('OK', 'PASS') else 'f' if c == 'FAIL' else 'n'


def parse_md(text):
    a = {'verdict': (re.search(r'Verdict:\s*(\w+)', text) or [None, '?'])[1].upper(),
         'steps': [], 'rows': []}
    for heading, rows in md_tables(text):
        head = [h.lower() for h in rows[0]]
        if head[:2] == ['field', 'value']:
            info = {r[0]: r[1] for r in rows[1:] if len(r) >= 2}
            a.update(started=info.get('Started (UTC)', ''), finished=info.get('Finished (UTC)', ''),
                     fw=info.get('Control FW') or info.get('Firmware loaded', ''),
                     iot_fw=info.get('IoT FW', ''), mac=info.get('Control MAC', ''))
        elif head[:2] == ['step', 'result']:
            a['steps'] = [[r[0], status(r[1]), r[2] if len(r) > 2 else ''] for r in rows[1:]]
        elif head[:1] == ['channel']:
            step = heading.split(' — ')[0]
            for r in rows[1:]:
                r += [''] * (5 - len(r))
                a['rows'].append({'step': step, 'ch': r[0], 'm': r[1], 'e': r[2], 's': status(r[3]), 'n': r[4]})
    return a


def parse_json(path):
    d = json.load(open(path))
    a = {'verdict': d.get('verdict', '?').upper(), 'started': d.get('started_utc', ''),
         'finished': d.get('finished_utc', ''), 'fw': d.get('control_fw', ''),
         'iot_fw': d.get('iot_fw', ''), 'mac': d.get('mac_control', ''), 'rows': [],
         'steps': [[s['name'], 'p' if s.get('passed') else 'f', s.get('detail', '')] for s in d.get('steps', [])]}
    return a


def channel_status(a, chmap):
    """Per tested channel (as named in map.json): [status, measured, expected, note]."""
    out = {}
    rows = defaultdict(list)
    for r in a['rows']:
        m = DAC_ROW.match(r['ch'])
        rows[m.group(1) + ' @ 2/5/8V' if m else r['ch']].append(r)
    steps = {s[0]: s for s in a['steps']}
    for c in chmap:
        name, step = c['ch'], steps.get(c['step'])
        if name in rows:
            rs = rows[name]
            st = 'f' if any(r['s'] == 'f' for r in rs) else 'p' if all(r['s'] == 'p' for r in rs) else 'n'
            if len(rs) == 1:
                out[name] = [st, rs[0]['m'], rs[0]['e'], rs[0]['n']]
            else:
                # e.g. the 0-10V output: one row per setpoint -> "plc 4.59 · 4.76 · 5.11" vs "2 · 5 · 8 V"
                plc = [r['m'].split('plc')[-1].strip() for r in rs]
                sps = [r['ch'].split('@')[-1].strip().rstrip('V') for r in rs]
                out[name] = [st, 'plc ' + ' · '.join(plc), ' · '.join(sps) + ' V (±10%)', rs[0]['n']]
        elif step is None:
            continue
        elif c['step'] in ('Connecting to DUT', 'Entering test mode'):
            out[name] = [step[1], step[2], '', '']
        else:
            # No per-channel row (older JSON-only records, or a step that aborted).
            detail = step[2]
            fails = re.search(r'(?:fails|FAILED):\s*([^;]*)', detail)
            counted = re.search(r'\d+/\d+', detail)
            if step[1] == 'p':
                out[name] = ['p', '', '', '']
            elif fails and name in fails.group(1).split():
                out[name] = ['f', '', '', '']
            elif counted:
                out[name] = ['p', '', '', '']
            else:
                out[name] = ['n', '', '', detail[:120]]
    return out


def md_escape(s):
    return str(s).replace('|', '\\|')


def board_page(serial):
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{serial} · HPC repair records</title>
<link rel="stylesheet" href="../../viewer/app.css">
</head>
<body data-page="board" data-serial="{serial}">
<div id="app"><p class="loading">Loading {serial}…</p></div>
<script src="../../viewer/app.js"></script>
</body>
</html>
"""


INDEX_PAGE = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>HPC repair records</title>
<link rel="stylesheet" href="../viewer/app.css">
</head>
<body data-page="index">
<div id="app"><p class="loading">Loading boards…</p></div>
<script src="../viewer/app.js"></script>
</body>
</html>
"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('sources', nargs='+')
    ap.add_argument('--out', default='records')
    ap.add_argument('--map', default='viewer/map.json')
    ap.add_argument('--site', default='')
    ap.add_argument('--tidy', action='store_true')
    args = ap.parse_args()

    chmap = json.load(open(args.map))
    found = find_files(args.sources)
    boards = defaultdict(list)
    copied = set()
    for (serial, n), paths in sorted(found.items(), key=lambda kv: (kv[0][0], kv[0][1])):
        bdir = os.path.join(args.out, serial)
        for kind, src in paths.items():
            dst = os.path.join(bdir, kind, os.path.basename(src))
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            if os.path.abspath(src) != os.path.abspath(dst):
                shutil.copy2(src, dst)
            copied.add(os.path.basename(src))
        a = parse_md(open(paths['md'], encoding='utf-8').read()) if 'md' in paths else parse_json(paths['json'])
        a['a'] = n
        a['ch'] = channel_status(a, chmap)
        a['files'] = {k: f'{k}/{os.path.basename(v)}' for k, v in paths.items()}
        a.pop('rows', None)
        boards[serial].append(a)

    index = []
    for serial, atts in sorted(boards.items()):
        bdir = os.path.join(args.out, serial)
        atts.sort(key=lambda a: a['a'])
        json.dump({'serial': serial, 'board_rev': BOARD_REV, 'attempts': atts},
                  open(os.path.join(bdir, 'summary.json'), 'w'), separators=(',', ':'))
        open(os.path.join(bdir, 'index.html'), 'w').write(board_page(serial))
        last = atts[-1]
        fails = [k for k, v in last['ch'].items() if v[0] == 'f']
        fail_steps = [s[0] for s in last['steps'] if s[1] == 'f']
        index.append({'serial': serial, 'attempts': len(atts), 'latest': last['a'], 'verdict': last['verdict'],
                      'tested': last.get('started', ''), 'fails': len(fails), 'fail_steps': fail_steps,
                      'ever_passed': any(a['verdict'] == 'PASS' for a in atts)})

        web = f"{args.site.rstrip('/')}/records/{serial}/" if args.site else 'index.html'
        lines = [f'# {serial}', '',
                 f"**Latest: attempt {last['a']} — {last['verdict']}** · tested {eastern(last.get('started')) or '?'} · "
                 f"control FW {last.get('fw', '?')} · {len(atts)} attempt{'s' * (len(atts) != 1)}", '',
                 f'[Open the board view]({web}) to see the failing parts on the PCB.', '']
        if fails:
            lines += ['## Failing in the latest attempt', '', '| Channel | Measured | Expected |', '|---|---|---|']
            lines += [f'| {md_escape(k)} | {md_escape(last["ch"][k][1])} | {md_escape(last["ch"][k][2])} |' for k in fails]
            lines.append('')
        lines += ['## Attempts', '', '| Attempt | Verdict | Tested | Report |', '|---|---|---|---|']
        for a in reversed(atts):
            rep = a['files'].get('md') or a['files'].get('json')
            lines.append(f"| r{a['a']} | {a['verdict']} | {eastern(a.get('started'))} | [{os.path.basename(rep)}]({rep}) |")
        open(os.path.join(bdir, 'README.md'), 'w').write('\n'.join(lines) + '\n')

    index.sort(key=lambda b: b['tested'], reverse=True)
    json.dump(index, open(os.path.join(args.out, 'boards.json'), 'w'), separators=(',', ':'))
    open(os.path.join(args.out, 'index.html'), 'w').write(INDEX_PAGE)
    web_index = f"{args.site.rstrip('/')}/records/" if args.site else 'index.html'
    n_fail = sum(b['verdict'] != 'PASS' for b in index)
    lines = ['# HPC board records', '',
             f'{len(index)} boards · {len(index) - n_fail} passing · {n_fail} failing on their latest attempt. '
             f'[Searchable view with board diagrams]({web_index}).', '',
             '| Board | Latest | Verdict | Attempts | Tested | Failing steps |', '|---|---|---|---|---|---|']
    for b in sorted(index, key=lambda b: b['serial']):
        steps = ', '.join(s.replace('Testing ', '') for s in b['fail_steps']) or '–'
        lines.append(f"| [{b['serial']}]({b['serial']}/) | r{b['latest']} | {b['verdict']} | {b['attempts']} | "
                     f"{eastern(b['tested'])} | {md_escape(steps)} |")
    open(os.path.join(args.out, 'README.md'), 'w').write('\n'.join(lines) + '\n')

    if args.tidy:
        removed = 0
        for d in (args.out, os.path.join(args.out, 'json'), os.path.join(args.out, 'md')):
            if not os.path.isdir(d):
                continue
            for f in os.listdir(d):
                if NAME.match(f) and f in copied and os.path.isfile(os.path.join(d, f)):
                    os.remove(os.path.join(d, f)); removed += 1
            if d != args.out and not os.listdir(d):
                os.rmdir(d)
        print(f'tidy: removed {removed} old flat files')
    print(f'{len(index)} boards, {sum(len(v) for v in boards.values())} attempts written to {args.out}/')


if __name__ == '__main__':
    main()
