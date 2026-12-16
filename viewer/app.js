// HPC repair records: board list (records/index.html) and per-board view (records/NYL-xxxxxx/index.html).
// Data: records/boards.json, records/<serial>/summary.json, viewer/board.json (PCB layout), viewer/map.json (test -> parts).
{
const BASE = new URL('.', document.currentScript.src);           // .../viewer/
const app = document.getElementById('app');
const page = document.body.dataset.page;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const getJson = url => fetch(url).then(r => { if (!r.ok) throw new Error(`${url} (${r.status})`); return r.json(); });
// Times shown in Eastern (follows daylight saving), as "2026-12-09 16:10", no zone label.
const EASTERN = new Intl.DateTimeFormat('en-CA', {timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'});
const when = s => { if (!s) return ''; const d = new Date(s); if (isNaN(d)) return s;
  const p = Object.fromEntries(EASTERN.formatToParts(d).map(x => [x.type, x.value])); return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`; };
const short = s => s.replace(/^Testing /, '').replace(/ \(load confirm\)/, '');
// Part value to show; none for test points (TP12 says enough; their values are just "TP" / "TestPoint_mid").
const partVal = (ref, v) => /^TP\d/.test(ref) ? '' : v || '';
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const recordsUrl = new URL('../records/', BASE).href;

function bar(extra) {
  return `<header class="bar"><div class="bar-in"><a class="brand" href="${recordsUrl}">Nyle HPC <span>·</span> Repair records</a>
    <nav>${extra || ''}<a href="${recordsUrl}">All boards</a><a href="${new URL('../', BASE).href}">Test map</a></nav></div></header>`;
}
function fail(err) { app.innerHTML = bar() + `<main class="page"><p class="loading">Couldn't load the records: ${esc(err.message)}. Serve the repo over http (GitHub Pages or python3 -m http.server); opening the file from disk won't load data.</p></main>`; }

// ---------------- Board list ----------------
function indexPage(boards) {
  let filter = 'all', sort = {k: 'tested', d: -1};
  try { const saved = JSON.parse(localStorage.getItem('hpc-board-sort')); if (saved?.k) sort = saved; } catch {}
  const FIRST = {serial: 1, verdict: 1, latest: -1, attempts: -1, tested: -1};   // first-click direction per column
  const cmp = (a, b) => { const x = a[sort.k], y = b[sort.k];
    return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y))) * sort.d || a.serial.localeCompare(b.serial); };
  const failing = boards.filter(b => b.verdict !== 'PASS').length;
  app.innerHTML = bar() + `<main class="page">
    <h1>HPC board records</h1>
    <div class="stats">
      <div class="stat"><b>${boards.length}</b><span>boards tested</span></div>
      <div class="stat"><b class="p">${boards.length - failing}</b><span>passing on latest attempt</span></div>
      <div class="stat"><b class="f">${failing}</b><span>failing on latest attempt</span></div>
    </div>
    <div class="filters">
      <input class="search" id="q" type="search" placeholder="Find a board, e.g. 6790 or NYL-000001" aria-label="Find a board">
      <div class="seg" role="group" aria-label="Show">
        <button type="button" data-f="all" class="on">All</button><button type="button" data-f="fail">Failing</button><button type="button" data-f="pass">Passing</button>
      </div>
    </div>
    <div style="overflow-x:auto"><table><thead><tr>
      <th><button type="button" class="sort" data-k="serial">Board</button></th>
      <th><button type="button" class="sort" data-k="verdict">Verdict</button></th>
      <th class="num"><button type="button" class="sort" data-k="latest">Latest</button></th>
      <th class="num hide-s"><button type="button" class="sort" data-k="attempts">Attempts</button></th>
      <th class="hide-s"><button type="button" class="sort" data-k="tested">Last tested</button></th>
      <th>Failing in latest</th></tr></thead><tbody id="rows"></tbody></table></div>
    <p class="count" id="count"></p></main>`;
  const q = document.getElementById('q'), rows = document.getElementById('rows'), count = document.getElementById('count');
  const render = () => {
    const t = q.value.trim().toLowerCase().replace(/^nyl-?0*/, '');
    const hit = boards.filter(b => (filter === 'all' || (filter === 'fail') === (b.verdict !== 'PASS')) &&
      (!t || b.serial.toLowerCase().replace(/^nyl-0*/, '').includes(t)));
    hit.sort(cmp);
    app.querySelectorAll('.sort').forEach(b => { const on = b.dataset.k === sort.k;
      b.closest('th').setAttribute('aria-sort', on ? (sort.d > 0 ? 'ascending' : 'descending') : 'none');
      b.dataset.arrow = on ? (sort.d > 0 ? '▲' : '▼') : ''; });
    const shown = hit.slice(0, 500);
    rows.innerHTML = shown.map(b => `<tr class="link" data-s="${esc(b.serial)}">
      <td class="nw"><a href="${esc(b.serial)}/" class="ref">${esc(b.serial)}</a></td>
      <td><span class="badge ${b.verdict === 'PASS' ? '' : 'f'}">${esc(b.verdict)}</span></td>
      <td class="num">r${b.latest}</td><td class="num hide-s">${b.attempts}</td><td class="hide-s nw">${esc(when(b.tested))}</td>
      <td>${b.fail_steps.length ? esc(b.fail_steps.map(short).join(', ')) : '<span style="color:var(--mute)">–</span>'}</td></tr>`).join('')
      || `<tr><td colspan="6" class="empty">No board matches that.</td></tr>`;
    count.textContent = hit.length > shown.length ? `Showing ${shown.length} of ${hit.length}. Search to narrow it down.` : plural(hit.length, 'board');
  };
  q.addEventListener('input', render);
  app.querySelector('thead').addEventListener('click', e => { const b = e.target.closest('.sort'); if (!b) return;
    sort = sort.k === b.dataset.k ? {k: sort.k, d: -sort.d} : {k: b.dataset.k, d: FIRST[b.dataset.k]};
    try { localStorage.setItem('hpc-board-sort', JSON.stringify(sort)); } catch {}
    render(); });
  app.querySelector('.seg').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    filter = b.dataset.f; app.querySelectorAll('.seg button').forEach(x => x.classList.toggle('on', x === b)); render();
  });
  rows.addEventListener('click', e => { const tr = e.target.closest('tr[data-s]'); if (tr && !e.target.closest('a')) location.href = tr.dataset.s + '/'; });
  render();
}

// ---------------- PCB drawing ----------------
const NS = 'http://www.w3.org/2000/svg';
const f2 = v => Math.round(v * 100) / 100;
const rot = (x, y, deg) => { const a = -deg * Math.PI / 180; return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]; };
const el = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
function padPath(p) {
  const [, x, y, w, h, r, shape] = p;
  if (shape === 'ci') { const rr = w / 2; return `M${f2(x - rr)} ${y}a${rr} ${rr} 0 1 0 ${f2(rr * 2)} 0a${rr} ${rr} 0 1 0 ${f2(-rr * 2)} 0Z`; }
  const c = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([a, b]) => rot(a, b, r));
  return 'M' + c.map(([a, b]) => `${f2(x + a)} ${f2(y + b)}`).join('L') + 'Z';
}

function makeBoard(host, B) {
  const xs = B.outline.flatMap(o => [o[1], o[3]]), ys = B.outline.flatMap(o => [o[2], o[4]]);
  const BOX = [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
  host.style.aspectRatio = `${BOX[2]} / ${BOX[3]}`;
  const svg = el('svg', {viewBox: BOX.join(' '), preserveAspectRatio: 'xMidYMid meet', role: 'img', 'aria-label': 'Board layout'});
  host.prepend(svg);
  const fpBy = {}, tracksBy = new Map(), viasBy = new Map();
  for (const f of B.fps) fpBy[f.r] = f;
  for (const s of ['F', 'B']) for (const t of B.tracks[s]) { if (!tracksBy.has(t[5])) tracksBy.set(t[5], []); tracksBy.get(t[5]).push(t); }
  for (const v of B.vias) { if (!viasBy.has(v[3])) viasBy.set(v[3], []); viasBy.get(v[3]).push(v); }

  const g = el('g', {});
  g.appendChild(el('rect', {x: BOX[0], y: BOX[1], width: BOX[2], height: BOX[3], rx: 1.5, fill: '#0f5238'}));
  for (const side of ['B', 'F']) {
    const byW = {};
    for (const t of B.tracks[side]) (byW[t[4]] ||= []).push(`M${t[0]} ${t[1]}L${t[2]} ${t[3]}`);
    for (const w in byW) g.appendChild(el('path', {d: byW[w].join(''), stroke: side === 'F' ? '#2f8a5e' : '#1d6646', 'stroke-width': w, 'stroke-linecap': 'round', fill: 'none'}));
  }
  g.appendChild(el('path', {d: B.vias.map(v => `M${f2(v[0] - v[2] / 2)} ${v[1]}a${v[2] / 2} ${v[2] / 2} 0 1 0 ${v[2]} 0a${v[2] / 2} ${v[2] / 2} 0 1 0 ${-v[2]} 0Z`).join(''), fill: '#c9a24a'}));
  const pads = [], silk = [];
  for (const f of B.fps) { for (const p of f.p) pads.push(padPath(p)); for (const s of f.k) silk.push(`M${s[0]} ${s[1]}L${s[2]} ${s[3]}`); }
  g.appendChild(el('path', {d: silk.join(''), stroke: '#e9efe9', 'stroke-width': .15, fill: 'none', opacity: .7}));
  g.appendChild(el('path', {d: pads.join(''), fill: '#d6ad55'}));
  const hl = el('g', {}), hit = el('g', {}), labels = el('g', {'font-family': 'JetBrains Mono, monospace', 'font-weight': 500});
  for (const f of B.fps) { const [x0, y0, x1, y1] = f.b; hit.appendChild(el('rect', {x: x0, y: y0, width: f2(x1 - x0), height: f2(y1 - y0), fill: 'transparent', 'data-r': f.r})); }
  svg.append(g, hl, hit, labels);

  let view = BOX.slice(), anim = 0;
  const setView = v => { view = v; svg.setAttribute('viewBox', v.map(f2).join(' ')); labels.setAttribute('font-size', f2(Math.max(v[2] / 70, .9))); };
  const fit = (b, minW = 18, minH = 12) => {
    const r = host.clientWidth / Math.max(host.clientHeight, 1);
    let w = Math.max(b[2] - b[0], minW), h = Math.max(b[3] - b[1], minH); const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
    w *= 1.35; h *= 1.35; if (w / h < r) w = h * r; else h = w / r;
    return [cx - w / 2, cy - h / 2, w, h];
  };
  const zoomTo = target => {
    cancelAnimationFrame(anim);
    const from = view.slice(), t0 = performance.now(), dur = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 420;
    const step = now => { const k = dur ? Math.min((now - t0) / dur, 1) : 1, e = 1 - Math.pow(1 - k, 3);
      setView(from.map((v, i) => v + (target[i] - v) * e)); if (k < 1) anim = requestAnimationFrame(step); };
    anim = requestAnimationFrame(step);
  };

  // paths: [{parts:{ref:role}, nets:[], pin:[ref,pad]|null, color}]
  let lastPaths = [], lastWide = false;
  function show(paths, wide = false) {
    lastPaths = paths; lastWide = wide;
    hl.replaceChildren(); labels.replaceChildren();
    paths = paths.filter(p => Object.keys(p.parts).length);
    if (!paths.length) { zoomTo(BOX); return; }
    hl.appendChild(el('rect', {x: BOX[0] - 2000, y: BOX[1] - 2000, width: BOX[2] + 4000, height: BOX[3] + 4000, fill: '#04130d', opacity: .3}));   // dims the rest of the board; lower = lighter
    let bb = [1e9, 1e9, -1e9, -1e9];
    const partColor = {}, pins = [];
    for (const p of paths) {
      const nd = [], vd = [];
      for (const n of p.nets) {
        for (const t of tracksBy.get(n) || []) nd.push(`M${t[0]} ${t[1]}L${t[2]} ${t[3]}`);
        for (const v of viasBy.get(n) || []) vd.push(`M${f2(v[0] - .5)} ${v[1]}a.5 .5 0 1 0 1 0a.5 .5 0 1 0 -1 0Z`);
      }
      hl.appendChild(el('path', {d: nd.join(''), stroke: p.color, 'stroke-width': .9, 'stroke-linecap': 'round', fill: 'none', opacity: .9}));
      hl.appendChild(el('path', {d: vd.join(''), fill: p.color}));
      for (const [ref, role] of Object.entries(p.parts)) if (!partColor[ref] || p.color === '#ff3b41') partColor[ref] = [p.color, role];
      if (p.pin) pins.push(p.pin);
    }
    for (const [ref, [color, role]] of Object.entries(partColor)) {
      const f = fpBy[ref]; if (!f) continue;
      const [x0, y0, x1, y1] = f.b;
      hl.appendChild(el('path', {d: f.p.map(padPath).join(''), fill: role === 'conn' ? '#d9c27a' : color, opacity: role === 'conn' ? .75 : 1}));
      hl.appendChild(el('rect', {x: x0 - .4, y: y0 - .4, width: f2(x1 - x0 + .8), height: f2(y1 - y0 + .8), rx: .5, fill: 'none', stroke: role === 'conn' ? '#ffffff' : color, 'stroke-width': role === 'ic' ? .5 : .3}));
      bb = [Math.min(bb[0], x0), Math.min(bb[1], y0), Math.max(bb[2], x1), Math.max(bb[3], y1)];
    }
    for (const [ref, pad] of pins) {
      const p = fpBy[ref]?.p.find(q => q[0] === pad); if (!p) continue;
      hl.appendChild(el('path', {d: padPath(p), fill: '#ffffff'}));
      hl.appendChild(el('circle', {cx: p[1], cy: p[2], r: Math.max(p[3], p[4]) * .9 + .6, fill: 'none', stroke: '#ffffff', 'stroke-width': .35}));
    }
    const target = wide ? fit(bb, 60, 36) : fit(bb), fs = Math.max(target[2] / 70, .9), placed = [];
    const order = {ic: 0, conn: 1, key: 2}, many = paths.length > 1;
    for (const [ref, [, role]] of Object.entries(partColor).sort((a, b) => order[a[1][1]] - order[b[1][1]])) {
      if (many && role === 'key') continue;
      const f = fpBy[ref]; if (!f) continue;
      const pin = pins.length === 1 && pins[0][0] === ref ? '.P' + pins[0][1] : '';
      const text = ref + pin, w = text.length * fs * .62, cx = (f.b[0] + f.b[2]) / 2;
      for (const y of [f.b[1] - fs * .35, f.b[3] + fs * 1.05]) {
        const r = [cx - w / 2, y - fs, cx + w / 2, y + fs * .2];
        if (placed.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) continue;
        placed.push(r);
        const t = el('text', {x: f2(cx), y: f2(y), 'text-anchor': 'middle', fill: role === 'conn' ? '#ffffff' : '#ffd9db', stroke: '#000', 'stroke-width': '.25em', 'paint-order': 'stroke'});
        t.textContent = text; labels.appendChild(t); break;
      }
    }
    zoomTo(target);
  }

  // part tooltip, wheel zoom, drag pan
  const tip = host.querySelector('.tip');
  const toSvg = (cx, cy) => { const r = svg.getBoundingClientRect(), s = Math.max(view[2] / r.width, view[3] / r.height);
    return [view[0] + view[2] / 2 + (cx - r.left - r.width / 2) * s, view[1] + view[3] / 2 + (cy - r.top - r.height / 2) * s, s]; };
  let drag = null;
  svg.addEventListener('pointermove', e => {
    if (drag) { const s = toSvg(e.clientX, e.clientY)[2]; setView([drag.v[0] - (e.clientX - drag.x) * s, drag.v[1] - (e.clientY - drag.y) * s, view[2], view[3]]); tip.style.display = 'none'; return; }
    const r = e.target.dataset?.r; if (!r) { tip.style.display = 'none'; return; }
    const br = host.getBoundingClientRect();
    tip.innerHTML = `<span class="ref">${esc(r)}</span> ${esc(partVal(r, fpBy[r].v))}`; tip.style.display = 'block';
    tip.style.left = Math.min(e.clientX - br.left + 14, br.width - 180) + 'px'; tip.style.top = (e.clientY - br.top + 14) + 'px';
  });
  svg.addEventListener('pointerleave', () => { tip.style.display = 'none'; });
  svg.addEventListener('pointerdown', e => { cancelAnimationFrame(anim); drag = {x: e.clientX, y: e.clientY, v: view.slice()}; host.classList.add('drag'); svg.setPointerCapture(e.pointerId); });
  svg.addEventListener('pointerup', () => { drag = null; host.classList.remove('drag'); });
  svg.addEventListener('wheel', e => { e.preventDefault(); cancelAnimationFrame(anim);
    const [x, y] = toSvg(e.clientX, e.clientY), k = Math.exp(e.deltaY * .0015);
    const w = Math.min(Math.max(view[2] * k, 8), BOX[2] * 1.6), h = w * view[3] / view[2];
    setView([x - (x - view[0]) * w / view[2], y - (y - view[1]) * h / view[3], w, h]); }, {passive: false});
  // Expand: board fills the window; Esc or the button closes it.
  const exp = host.querySelector('.expand');
  const setBig = on => { host.classList.toggle('big', on); document.body.classList.toggle('board-big', on);
    if (exp) { exp.textContent = on ? 'Close' : 'Expand'; exp.setAttribute('aria-pressed', on); }
    requestAnimationFrame(() => show(lastPaths, lastWide)); };
  exp?.addEventListener('click', () => setBig(!host.classList.contains('big')));
  addEventListener('keydown', e => { if (e.key === 'Escape' && host.classList.contains('big')) setBig(false); });
  return {show, fpBy, nets: B.nets};
}

// ---------------- Board page ----------------
const RED = '#ff3b41', BLUE = '#4f9bff';
function boardPage(sum, B, MAP) {
  const byCh = Object.fromEntries(MAP.map(m => [m.ch, m]));
  const atts = sum.attempts;
  let cur = atts.length - 1, onlyFails = true, pinned = null, found = null;

  app.innerHTML = bar() + `<main class="page">
    <div class="head"><h1>${esc(sum.serial)}</h1><span id="badge"></span></div>
    <p class="meta" id="meta"></p>
    <div class="strip" id="strip" aria-label="Attempts"></div>
    <div class="diag" id="diag"></div>
    <div class="work">
      <section class="stage" aria-label="Board">
        <div class="board" id="board"><div class="tools"><button type="button" id="all">All failures</button><button type="button" class="expand" aria-pressed="false">Expand</button></div><div class="tip"></div></div>
        <div class="legend"><span><i style="background:${RED}"></i>Failing parts and traces</span><span><i style="background:${BLUE}"></i>Passing channel (on hover)</span><span><i style="background:#fff;border:1px solid var(--line)"></i>Connector pin</span><span><i style="background:#ffd84a"></i>Searched part</span></div>
        <div class="detail" id="detail" aria-live="polite"></div>
      </section>
      <aside class="side">
        <input class="search" id="q" type="search" placeholder="Find a part or pin: U7, J1, J25.P8, TP205" aria-label="Find a part or pin">
        <div class="seg" role="group" aria-label="Show channels"><button type="button" data-o="1" class="on">Failing only</button><button type="button" data-o="0">All channels</button></div>
        <div id="list"></div>
      </aside>
    </div></main>`;
  const pcb = makeBoard(document.getElementById('board'), B);
  const $ = id => document.getElementById(id);

  const pathFor = (name, st) => { const m = byCh[name]; return m ? {parts: m.parts, nets: m.nets, pin: m.pin, color: st === 'f' ? RED : BLUE} : null; };
  const failsOf = a => Object.entries(a.ch).filter(([, v]) => v[0] === 'f').map(([k]) => k);
  const overview = () => { const a = atts[cur]; pcb.show(failsOf(a).map(n => pathFor(n, 'f')).filter(Boolean)); detail(null); };
  // Part search: "J1", "TP205", "U7", or a pin "J25.P8" / "J25.8".
  const YEL = '#ffd84a';
  const isPower = n => !pcb.nets[n] || /^(GND|[+-])/.test(pcb.nets[n]);
  function lookup(q) {
    const m = q.trim().toUpperCase().match(/^([A-Z]+\d+)(?:\.P?([A-Z0-9]+))?$/);
    const f = m && pcb.fpBy[m[1]]; if (!f) return null;
    const pad = m[2] ? f.p.find(p => p[0].toUpperCase() === m[2]) : null;
    const pads = pad ? [pad] : f.p.length <= 4 ? f.p : [];     // pins, test points and small parts show their copper
    const nets = [...new Set(pads.map(p => p[7]))].filter(n => n && !isPower(n));
    const ref = m[1], role = ref.startsWith('J') ? 'conn' : ref.startsWith('U') ? 'ic' : 'key';
    const sel = {ref, pin: pad ? [ref, pad[0]] : null, parts: {[ref]: role}, nets, netNames: [...new Set(pads.map(p => pcb.nets[p[7]]).filter(Boolean))]};
    sel.tests = MAP.filter(t => nets.some(n => t.nets.includes(n)) || (sel.pin ? !!(t.pin && t.pin[0] === ref && t.pin[1] === pad[0]) : !!t.parts[ref])).map(t => t.ch);
    return sel;
  }
  const showFound = () => { pcb.show([{parts: found.parts, nets: found.nets, pin: found.pin, color: YEL}], true); foundDetail(); };
  function foundDetail() {
    const a = atts[cur], f = pcb.fpBy[found.ref], label = found.ref + (found.pin ? '.P' + found.pin[1] : '');
    const rows = found.tests.map(t => { const v = a.ch[t] || ['n', '', '']; return `<dd><span class="dot ${v[0]}"></span> ${esc(t)} — ${v[0] === 'f' ? 'FAIL' : v[0] === 'p' ? 'pass' : 'not measured'}${v[1] ? ' · ' + esc(v[1]) : ''}</dd>`; });
    $('detail').innerHTML = `<h2 class="ref">${esc(label)}</h2><p class="sub">${esc([partVal(found.ref, f.v), plural(f.p.length, 'pad')].filter(Boolean).join(' · '))}</p><dl>
      ${found.netNames.length ? `<dt>Net</dt><dd class="ref">${esc(found.netNames.join(', '))}</dd>` : ''}
      <dt>Tests</dt>${rows.length ? rows.join('<dt></dt>') : '<dd>Not used by any tester check</dd>'}</dl>`;
  }
  const idle = () => pinned ? showCh(pinned) : found ? showFound() : overview();
  const showCh = name => { const v = atts[cur].ch[name]; const p = pathFor(name, v?.[0]); pcb.show(p ? [p] : []); detail(name); };

  function detail(name) {
    const a = atts[cur], d = $('detail');
    if (!name) {
      const n = failsOf(a).length;
      d.innerHTML = `<h2>${n ? `${plural(n, 'channel')} failing` : 'Everything passed'}</h2><p class="sub">Attempt r${a.a}${a.started ? ' · ' + esc(when(a.started)) : ''}. Hover a channel to zoom to its parts.</p>`;
      return;
    }
    const v = a.ch[name] || ['n', '', '', ''], m = byCh[name] || {};
    d.innerHTML = `<h2>${esc(name)} <span class="badge ${v[0] === 'p' ? '' : v[0]}">${v[0] === 'p' ? 'PASS' : v[0] === 'f' ? 'FAIL' : 'NOT MEASURED'}</span></h2>
      <p class="sub">${esc(m.step || '')}</p><dl>
      ${v[1] ? `<dt>Measured</dt><dd>${esc(v[1])}</dd>` : ''}${v[2] ? `<dt>Expected</dt><dd>${esc(v[2])}</dd>` : ''}
      ${m.conn ? `<dt>Connector</dt><dd class="ref">${esc(m.conn)}</dd>` : ''}${m.ics ? `<dt>ICs</dt><dd>${esc(m.ics)}</dd>` : ''}
      ${m.key && m.key !== '-' ? `<dt>Key parts</dt><dd>${esc(m.key)}</dd>` : ''}${m.note ? `<dt>Note</dt><dd>${esc(m.note)}</dd>` : ''}</dl>`;
  }

  function diag() {
    const a = atts[cur], fails = failsOf(a), out = [];
    if (fails.length) {
      const count = {};
      for (const f of fails) for (const [r, role] of Object.entries(byCh[f]?.parts || {})) if (role === 'ic') count[r] = (count[r] || 0) + 1;
      const top = Object.entries(count).filter(([, n]) => n >= 2).sort((x, y) => y[1] - x[1]).slice(0, 2);
      if (top.length) out.push(`<div class="note">${top.map(([r, n]) => `<b class="ref">${esc(r)}</b>${partVal(r, pcb.fpBy[r]?.v) ? ` (${esc(partVal(r, pcb.fpBy[r]?.v))})` : ''} is in <b>${n} of ${fails.length}</b> failures`).join('; ')}. <button type="button" data-ic="${esc(top[0][0])}">Show on board</button></div>`);
      else out.push(`<div class="note">${plural(fails.length, 'failing channel')}, no single IC in common.</div>`);
    } else out.push(`<div class="note ok"><b>Passed.</b> Every measured channel was within limits.</div>`);
    if (cur > 0) {
      const p = atts[cur - 1], now = new Set(fails), before = new Set(failsOf(p));
      const broke = [...now].filter(x => !before.has(x)), fixed = [...before].filter(x => !now.has(x));
      out.push(`<div class="note ${broke.length ? '' : 'ok'}"><b>Since r${p.a}:</b> ${!broke.length && !fixed.length ? (now.size ? 'same channels failing.' : 'same result, all passing.') :
        [broke.length ? `newly failing: ${esc(broke.join(', '))}` : '', fixed.length ? `now passing: ${esc(fixed.join(', '))}` : ''].filter(Boolean).join('. ') + '.'}</div>`);
    }
    $('diag').innerHTML = out.join('');
  }

  function list() {
    const a = atts[cur], steps = [...new Set(MAP.map(m => m.step))];
    const html = steps.map(step => {
      const chans = MAP.filter(m => m.step === step && a.ch[m.ch] && (found ? found.tests.includes(m.ch) : (!onlyFails || a.ch[m.ch][0] === 'f')));
      if (!chans.length) return '';
      const nf = MAP.filter(m => m.step === step && a.ch[m.ch]?.[0] === 'f').length;
      return `<div class="group"><h3><span>${esc(short(step))}</span><span>${nf ? `${nf} failing` : 'pass'}</span></h3>${chans.map(m => {
        const v = a.ch[m.ch];
        return `<button type="button" class="row ${v[0] === 'f' ? 'f' : ''}${pinned === m.ch ? ' on' : ''}" data-c="${esc(m.ch)}"><span class="dot ${v[0]}"></span><span>${esc(m.ch)}</span><span class="v">${esc(v[1])}</span>${v[2] ? `<span class="e">expected ${esc(v[2])}</span>` : ''}</button>`;
      }).join('')}</div>`;
    }).join('');
    $('list').innerHTML = html || `<div class="group"><p class="empty">${found ? `No tester check uses ${esc(found.ref + (found.pin ? '.P' + found.pin[1] : ''))}. It's highlighted on the board.` : 'No failing channels in this attempt. Switch to All channels to browse them.'}</p></div>`;
  }

  function render() {
    const a = atts[cur];
    $('badge').innerHTML = `<span class="badge ${a.verdict === 'PASS' ? '' : 'f'}">${esc(a.verdict)}</span>`;
    $('meta').innerHTML = esc(`Attempt r${a.a} of ${atts.length}${a.started ? ' · ' + when(a.started) : ''}${a.fw ? ' · control FW ' + a.fw : ''} · board ${sum.board_rev} · `) +
      (a.files?.md ? `<a href="${new URL('report.html', BASE).href}?r=${encodeURIComponent(a.files.md.split('/').pop().replace(/\.md$/, ''))}">test report r${a.a}</a>` : 'summary only (no detailed report)');
    $('strip').innerHTML = `<span>Attempts</span>` + atts.map((x, i) => `<button type="button" class="${x.verdict === 'PASS' ? '' : 'f'}${i === cur ? ' on' : ''}" data-i="${i}" title="r${x.a} ${esc(x.verdict)} ${esc(when(x.started))}" aria-label="Attempt r${x.a}, ${esc(x.verdict)}">${x.a}</button>`).join('');
    diag(); list(); idle();
  }

  $('strip').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { cur = +b.dataset.i; pinned = null; render(); } });
  $('diag').addEventListener('click', e => { const b = e.target.closest('[data-ic]'); if (!b) return; const ic = b.dataset.ic;
    pcb.show(failsOf(atts[cur]).filter(n => byCh[n]?.parts[ic]).map(n => pathFor(n, 'f'))); });
  $('all').addEventListener('click', () => { pinned = null; found = null; $('q').value = ''; list(); overview(); });
  $('q').addEventListener('input', e => { found = lookup(e.target.value); pinned = null; list(); idle(); });
  app.querySelector('.seg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
    onlyFails = b.dataset.o === '1'; app.querySelectorAll('.seg button').forEach(x => x.classList.toggle('on', x === b)); list(); });
  const L = $('list');
  L.addEventListener('mouseover', e => { const r = e.target.closest('.row'); if (r) showCh(r.dataset.c); });
  L.addEventListener('focusin', e => { const r = e.target.closest('.row'); if (r) showCh(r.dataset.c); });
  L.addEventListener('mouseleave', idle);
  L.addEventListener('click', e => { const r = e.target.closest('.row'); if (!r) return; pinned = pinned === r.dataset.c ? null : r.dataset.c; list(); idle();
    if (innerWidth <= 960) $('board').scrollIntoView({behavior: 'smooth', block: 'start'}); });
  render();
}

// ---------------- Test report (viewer/report.html?r=NYL-000001-r27) ----------------
// Renders the tester's markdown report. Reports use only headings, pipe tables, **bold** and plain lines;
// underscores are snake_case channel names, never italics.
function reportPage(id, md) {
  const serial = id.slice(0, 10), att = id.match(/-r(\d+)$/)?.[1] || '1';   // first attempt has no -r suffix
  const boardUrl = new URL(`../records/${serial}/`, BASE).href, rawUrl = new URL(`../records/${serial}/md/${id}.md`, BASE).href;
  const word = s => s.replace(/\*\*/g, '').trim();
  const res = s => { const w = word(s).toUpperCase(); return w === 'FAIL' || w === 'FAILED' ? 'f' : w === 'PASS' || w === 'OK' ? 'p' : ''; };
  const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  const badge = (w, small) => `<span class="badge${res(w) === 'f' ? ' f' : res(w) === 'p' ? '' : ' n'}${small ? ' sm' : ''}">${esc(word(w))}</span>`;
  const cells = l => l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
  const isTime = s => /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(s);
  const out = []; let verdict = '', title = `Test report ${serial}`;
  const lines = md.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (!l.trim()) continue;
    let m;
    if ((m = l.match(/^(#{1,4})\s+(.*)$/))) {
      if (m[1].length === 1) { title = m[2]; continue; }
      const t = m[2].match(/^(.*?)\s+—\s+(PASS|FAIL|ok)$/i);
      out.push(`<h${m[1].length}>${t ? `${inline(t[1])} ${badge(t[2], 1)}` : inline(m[2])}</h${m[1].length}>`);
    } else if (l.trim().startsWith('|')) {
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) rows.push(cells(lines[i++]));
      i--;
      const head = rows[0], body = rows.slice(1).filter(r => !r.every(c => /^:?-+:?$/.test(c)));
      if (head.length === 2 && /^field$/i.test(head[0])) {          // report header: key/value card
        out.push(`<dl class="facts">${body.map(([k, v]) => isTime(v)
          ? `<div><dt>${esc(k.replace(/\s*\(UTC\)/, ''))}</dt><dd>${esc(when(v))}</dd></div>`
          : `<div><dt>${esc(k)}</dt><dd class="${/MAC/.test(k) ? 'ref' : ''}">${inline(v)}</dd></div>`).join('')}</dl>`);
        continue;
      }
      const ri = head.findIndex(h => /^result$/i.test(h));
      const num = head.map(h => /^(measured|expected)$/i.test(h));
      out.push(`<div class="tw"><table class="rt"><thead><tr>${head.map((h, j) => `<th${num[j] ? ' class="num"' : ''}>${inline(h)}</th>`).join('')}</tr></thead><tbody>${
        body.map(r => `<tr${ri >= 0 && res(r[ri]) === 'f' ? ' class="f"' : ''}>${r.map((c, j) =>
          j === ri ? `<td class="nw">${res(c) ? `<span class="dot ${res(c) === 'f' ? 'f' : ''}"></span> ` : ''}${esc(word(c))}</td>`
          : `<td${num[j] ? ' class="num"' : j === 0 ? ' class="nw"' : ''}>${isTime(c) ? esc(when(c)) : inline(c)}</td>`).join('')}</tr>`).join('')
      }</tbody></table></div>`);
    } else if ((m = l.match(/^\*\*Verdict:\s*(\w+)\*\*\s*(.*)$/))) {
      verdict = badge(m[1]) + (m[2] ? ` <span class="meta">${inline(m[2].replace(/^⚠️\s*/, ''))}</span>` : '');
    } else out.push(`<p>${inline(l)}</p>`);
  }
  document.title = `${serial} r${att} · test report`;
  app.innerHTML = bar(`<a href="${boardUrl}">${esc(serial)}</a>`) + `<main class="page report">
    <p class="crumb"><a href="${boardUrl}">← ${esc(serial)} repair page</a></p>
    <div class="head"><h1>${esc(serial)} <span class="att">r${esc(att)}</span></h1>${verdict}</div>
    <p class="meta">${inline(title)} · <a href="${rawUrl}">raw .md</a></p>
    ${out.join('\n')}</main>`;
}

if (page === 'report') {
  const id = new URLSearchParams(location.search).get('r') || '';
  if (!/^NYL-\d{6}(-r\d+)?$/.test(id)) fail(new Error(`no report named "${id}"`));
  else fetch(new URL(`../records/${id.slice(0, 10)}/md/${id}.md`, BASE))
    .then(r => { if (!r.ok) throw new Error(`report ${id} (${r.status})`); return r.text(); })
    .then(md => reportPage(id, md)).catch(fail);
}
else if (page === 'index') getJson('boards.json').then(indexPage).catch(fail);
else if (page === 'board') Promise.all([getJson('summary.json'), getJson(new URL('board.json', BASE)), getJson(new URL('map.json', BASE))])
  .then(([s, b, m]) => boardPage(s, b, m)).catch(fail);
}
