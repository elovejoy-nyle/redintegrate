"""Extract board geometry from a .kicad_pcb into compact JSON for the viewer.

Output: outline segments, footprints (ref, value, side, bbox, pads with
absolute centre/size/rotation/shape, silkscreen lines) and copper tracks.
Coordinates are millimetres in board space (y down), rounded to 0.01.
"""
import sys, json, math, re

def tokenize(s):
    i, n = 0, len(s)
    while i < n:
        c = s[i]
        if c in ' \t\r\n':
            i += 1
        elif c in '()':
            yield c; i += 1
        elif c == '"':
            j = i + 1; buf = []
            while s[j] != '"':
                if s[j] == '\\': buf.append(s[j + 1]); j += 2
                else: buf.append(s[j]); j += 1
            yield ('s', ''.join(buf)); i = j + 1
        else:
            j = i
            while j < n and s[j] not in ' \t\r\n()': j += 1
            yield ('a', s[i:j]); i = j

def parse(s):
    stack = [[]]
    for t in tokenize(s):
        if t == '(':
            stack.append([])
        elif t == ')':
            x = stack.pop(); stack[-1].append(x)
        else:
            stack[-1].append(t[1])
    return stack[0][0]

def kids(node, name):
    return [k for k in node[1:] if isinstance(k, list) and k and k[0] == name]

def kid(node, name):
    k = kids(node, name)
    return k[0] if k else None

def nums(node):
    return [float(x) for x in node[1:] if isinstance(x, str) and re.match(r'^-?[\d.]+$', x)]

def rot(x, y, deg):
    # KiCad rotates footprint-local coords by -angle in screen space (y down)
    a = math.radians(-deg)
    return x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a)

r2 = lambda v: round(v, 2)

pcb = parse(open(sys.argv[1], encoding='utf-8').read())
out = {'outline': [], 'fps': [], 'tracks': {'F': [], 'B': []}, 'vias': [],
       'nets': {int(n[1]): n[2] for n in kids(pcb, 'net')}}

for g in pcb[1:]:
    if not isinstance(g, list) or g[0] not in ('gr_line', 'gr_arc', 'gr_rect', 'gr_circle'):
        continue
    layer = kid(g, 'layer')
    if not layer or layer[1] != 'Edge.Cuts':
        continue
    if g[0] == 'gr_line':
        s, e = nums(kid(g, 'start')), nums(kid(g, 'end'))
        out['outline'].append(['L', *map(r2, s), *map(r2, e)])
    elif g[0] == 'gr_rect':
        s, e = nums(kid(g, 'start')), nums(kid(g, 'end'))
        out['outline'].append(['R', *map(r2, s), *map(r2, e)])
    elif g[0] == 'gr_arc':
        s, m, e = nums(kid(g, 'start')), nums(kid(g, 'mid')), nums(kid(g, 'end'))
        out['outline'].append(['A', *map(r2, s), *map(r2, m), *map(r2, e)])

for f in kids(pcb, 'footprint'):
    at = nums(kid(f, 'at')); fx, fy = at[0], at[1]; fr = at[2] if len(at) > 2 else 0
    side = 'B' if kid(f, 'layer')[1].startswith('B') else 'F'
    ref = val = ''
    for p in kids(f, 'property'):
        if p[1] == 'Reference': ref = p[2]
        if p[1] == 'Value': val = p[2]
    for t in kids(f, 'fp_text'):
        if t[1] == 'reference': ref = t[2]
        if t[1] == 'value': val = t[2]
    pads = []
    xs, ys = [], []
    for p in kids(f, 'pad'):
        pat = nums(kid(p, 'at')); px, py = pat[0], pat[1]; pr = pat[2] if len(pat) > 2 else fr
        sz = nums(kid(p, 'size'))
        dx, dy = rot(px, py, fr)
        ax, ay = fx + dx, fy + dy
        net = kid(p, 'net')
        pads.append([str(p[1]), r2(ax), r2(ay), r2(sz[0]), r2(sz[1]), r2(pr), p[3][:2],
                     int(net[1]) if net else 0, p[2][:2]])
        hx, hy = sz[0] / 2, sz[1] / 2
        xs += [ax - hx, ax + hx]; ys += [ay - hy, ay + hy]
    silk = []
    for ln in kids(f, 'fp_line'):
        layer = kid(ln, 'layer')
        if not layer or 'SilkS' not in layer[1] and 'CrtYd' not in layer[1]:
            continue
        s, e = nums(kid(ln, 'start')), nums(kid(ln, 'end'))
        a = rot(s[0], s[1], fr); b = rot(e[0], e[1], fr)
        pts = [r2(fx + a[0]), r2(fy + a[1]), r2(fx + b[0]), r2(fy + b[1])]
        if 'CrtYd' in layer[1]:
            xs += [pts[0], pts[2]]; ys += [pts[1], pts[3]]
        else:
            silk.append(pts)
    if not xs:
        xs, ys = [fx - 1, fx + 1], [fy - 1, fy + 1]
    out['fps'].append({'r': ref, 'v': val, 's': side, 'x': r2(fx), 'y': r2(fy),
                       'b': [r2(min(xs)), r2(min(ys)), r2(max(xs)), r2(max(ys))],
                       'p': pads, 'k': silk})

for t in kids(pcb, 'segment'):
    s, e, w = nums(kid(t, 'start')), nums(kid(t, 'end')), nums(kid(t, 'width'))[0]
    layer = kid(t, 'layer')[1]
    if layer in ('F.Cu', 'B.Cu'):
        out['tracks'][layer[0]].append([r2(s[0]), r2(s[1]), r2(e[0]), r2(e[1]), r2(w), int(kid(t, 'net')[1])])
for v in kids(pcb, 'via'):
    a = nums(kid(v, 'at')); sz = nums(kid(v, 'size'))[0]
    out['vias'].append([r2(a[0]), r2(a[1]), r2(sz), int(kid(v, 'net')[1])])

# ---- known schematic label errors: the copper is right, the net names are not.
# (ref, pad, correct net). The pad and the copper that runs from it (track
# segments and vias, joined end to end) move to the correct net. The walk stops at
# pads already on that net. It fails if it reaches a pad that is still on the old
# net, so it can never relabel the rest of that net. Once the schematic is fixed
# the pad is already on the correct net and the fix does nothing.
NET_FIXES = [
    # J12.P4 (res_d02 / HGBV, K10.4) is labelled N_120VAC_RES_DO_2_HGBV in
    # digitalout_1.kicad_sch, which KiCad merges into N_120_VAC. It is the 2 mm
    # L-side track J12.P4 -> K10.4.
    ('J12', '4', 'L_120VAC_RES_DO_2_HGBV'),
]
net_id = {name: i for i, name in out['nets'].items()}
near = lambda x1, y1, x2, y2: abs(x1 - x2) < 0.05 and abs(y1 - y2) < 0.05
on_pad = lambda x, y, p: abs(x - p[1]) <= max(p[3], p[4]) / 2 and abs(y - p[2]) <= max(p[3], p[4]) / 2
for ref, pad_name, name in NET_FIXES:
    new = net_id[name]
    pad = next(p for f in out['fps'] if f['r'] == ref for p in f['p'] if p[0] == pad_name)
    old = pad[7]
    if old == new:
        continue
    others = [(f['r'], p) for f in out['fps'] for p in f['p'] if p is not pad and p[7] in (old, new)]
    pad[7] = new
    moved, todo = 0, [(pad[1], pad[2], pad)]
    while todo:
        x, y, start_pad = todo.pop()
        for segs in out['tracks'].values():
            for s in segs:
                if s[5] != old:
                    continue
                ends = [(s[0], s[1]), (s[2], s[3])]
                hit = [i for i, (ex, ey) in enumerate(ends)
                       if (on_pad(ex, ey, start_pad) if start_pad else near(ex, ey, x, y))]
                if not hit:
                    continue
                s[5] = new; moved += 1
                ex, ey = ends[1 - hit[0]]
                stop = [(r, p) for r, p in others if on_pad(ex, ey, p)]
                if any(p[7] == old for r, p in stop):
                    sys.exit(f'NET_FIXES {ref}.P{pad_name}: copper reaches {stop[0][0]}.P{stop[0][1][0]}, '
                             f'still on {out["nets"][old]}; fix not applied')
                if not stop:
                    todo.append((ex, ey, None))
        for v in out['vias']:
            if v[3] == old and not start_pad and near(v[0], v[1], x, y):
                v[3] = new; moved += 1
                todo.append((v[0], v[1], None))
    print(f'net fix: {ref}.P{pad_name} + {moved} track/via pieces {out["nets"][old]} -> {name}')

json.dump(out, open(sys.argv[2], 'w'), separators=(',', ':'))
print(len(out['fps']), 'footprints', len(out['outline']), 'outline',
      {k: len(v) for k, v in out['tracks'].items()}, 'tracks')
