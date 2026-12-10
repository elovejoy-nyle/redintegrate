"""Build the viewer's test map: for each tested channel, the parts to highlight
and the copper nets that join them, traced on the PCB's own pad/net data.

Inputs: board.json (from pcb_extract.py) and hpc_test_ic_map.csv.
Output: map.json  [{step, ch, conn, ics, key, note, parts:{ref:role}, pin:[ref,pad], nets:[ids]}]
"""
import json, csv, re, sys, collections

board = json.load(open(sys.argv[1]))
rows = list(csv.DictReader(open(sys.argv[2])))
nets = {int(k): v for k, v in board['nets'].items()}
by_net = collections.defaultdict(list)   # net id -> [(ref, pad)]
pads_of = collections.defaultdict(list)  # ref -> [(pad, net)]
val = {}
for f in board['fps']:
    val[f['r']] = f['v']
    for p in f['p']:
        if p[7]:
            by_net[p[7]].append((f['r'], p[0]))
        pads_of[f['r']].append((p[0], p[7]))

POWER = {'GND', '+3.3V', '+5V', '+12V', '+24V', 'L_120_VAC', 'N_120_VAC', 'L_24VAC', 'N_24VAC', 'RELAY_12V'}
is_power = lambda n: nets.get(n, '').split('/')[-1] in POWER or nets.get(n, '') in POWER
OPAMP = {'1': ['1', '2', '3'], '2': ['1', '2', '3'], '3': ['1', '2', '3'],
         '5': ['5', '6', '7'], '6': ['5', '6', '7'], '7': ['5', '6', '7']}

def kind(ref):
    m = re.match(r'[A-Z]+', ref)
    return m.group(0) if m else ''

def trace(start_nets):
    seen, parts, q = set(), set(), collections.deque(start_nets)
    while q:
        n = q.popleft()
        if not n or n in seen:
            continue
        seen.add(n)
        if is_power(n):
            continue
        for ref, pad in by_net[n]:
            k = kind(ref)
            parts.add(ref)
            if k in ('R', 'C', 'D', 'L', 'FB', 'F', 'TP', 'JP'):
                q.extend(net for p, net in pads_of[ref] if p != pad)
            elif val.get(ref, '').startswith('LM358') and pad in OPAMP:
                q.extend(net for p, net in pads_of[ref] if p in OPAMP[pad])
            elif k in ('Q', 'K'):
                q.extend(net for p, net in pads_of[ref])
    return seen - {n for n in seen if is_power(n)}, parts

def refs_in(text):
    return re.findall(r'\b([UKQR]\d+)\b', text or '')

out = []
for r in rows:
    conn = r['board_connector']
    m = re.match(r'(J\d+)\.P(\d+)', conn)
    pin = [m.group(1), m.group(2)] if m else None
    ics = refs_in(r['ics'])
    key = refs_in(r['key_parts'])
    parts = {}
    net_ids = set()
    if pin:
        start = [n for p, n in pads_of[pin[0]] if p == pin[1]]
        net_ids, _ = trace(start)
    elif r['channel'] == 'network link':
        pin = None
        net_ids = {n for p, n in pads_of['R7'] if n}
        parts['J16'] = 'conn'
    elif r['channel'].startswith('EEV'):
        j = 'J13' if 'EEV1' in r['channel'] else 'J14'
        parts[j] = 'conn'
        start = [n for p, n in pads_of[j] if n and not is_power(n)]
        net_ids, _ = trace(start)
    for ref in ics:
        parts[ref] = 'ic'
    for ref in key:
        parts.setdefault(ref, 'key')
    if pin:
        parts[pin[0]] = 'conn'
    out.append({'step': r['test_step'], 'ch': r['channel'], 'conn': conn,
                'ics': r['ics'], 'key': r['key_parts'], 'pwr': r['power_ic'], 'note': r['notes'],
                'parts': parts, 'pin': pin, 'nets': sorted(net_ids)})

missing = {ref for o in out for ref in o['parts'] if ref not in val}
json.dump(out, open(sys.argv[3], 'w'), separators=(',', ':'))
print(len(out), 'channels; parts not on board:', missing or 'none')
for o in out[:3] + out[16:18] + out[20:21] + out[31:33]:
    print(o['ch'], o['pin'], o['parts'], [nets[n] for n in o['nets']])
