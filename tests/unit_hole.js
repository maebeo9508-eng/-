// 3.17: 판에 구멍 뚫기 (원·네모) — 3D 띠, 돌리기·뒤집기·축 바꾸기, 부재표, 네모 판·원판 바꾸기, 그림(정면·숨은선·입체·DXF)
const { load, suite } = require('./lib/harness');
const { D, DD } = load();
const T = suite('unit_hole');
const { ok, near } = T;
const ap = (q, patch) => { const o = { ...q, ...patch }; Object.keys(o).forEach((k) => { if (o[k] === undefined) delete o[k]; }); return o; };
const free = (parts) => ({ kind: 'free', name: '시험', p: {}, parts });
const cen = (q) => [q.x + q.w / 2, q.y + q.d / 2, q.z + q.h / 2];
/** 구멍 가운데의 절대 자리 [u, v] (그 판의 면 두 축) */
const absC = (q) => D.holesAbs(q).map((h) => [Math.round(h.u * 10) / 10, Math.round(h.v * 10) / 10]);
/** 띠(육면체)들의 넓이 합 — 윤곽 넓이에서 구멍 넓이를 뺀 것과 같아야 함 */
const stripArea = (S) => S.reduce((s, [xa, xb, ba, bb, ta, tb]) => s + ((xb - xa) * (ta - ba + (tb - bb))) / 2, 0);

// 앞을 보는 판 (정면도에 윤곽): 가로 600 × 높이 400, 두께 18 (y). 원 Ø60은 가운데, 네모 100×40 R10은 왼쪽 아래
const top = { id: 'p', s: 'poly', n: '구멍판', m: 'ply18', x: 0, y: 0, z: 0, w: 600, d: 18, h: 400, pts: [[0, 0], [600, 0], [600, 400], [0, 400]], pg: true, hl: [{ k: 'c', u: 300, v: 200, w: 60 }, { k: 'r', u: 120, v: 80, w: 100, h: 40, r: 10 }] };

/* ── 고리와 띠 ── */
{
  const R = D.holeRings(top);
  ok('two holes, both inside and apart', R.length === 2 && R.every((r) => r.ok));
  ok('a round hole is a 40-gon of the asked diameter', R[0].ring.length === D.HOLE_N && R[0].ring.every(([x, y]) => near(Math.hypot(x - 300, y - 200), 30, 0.01)));
  const rr = R[1].ring, xs = rr.map((p) => p[0]), ys = rr.map((p) => p[1]);
  ok('a rectangular hole spans w × h around its centre', near(Math.min(...xs), 70, 0.01) && near(Math.max(...xs), 170, 0.01) && near(Math.min(...ys), 60, 0.01) && near(Math.max(...ys), 100, 0.01));
  const holeA = D.polyArea(R[0].ring) + D.polyArea(rr), S = D.polyStrips(D.outline2(top), D.holes2(top));
  ok('3D strips leave the holes empty (area = board − holes)', near(stripArea(S), 600 * 400 - holeA, 1), `${stripArea(S)} vs ${600 * 400 - holeA}`);
  ok('a board without holes is one strip as before', D.polyStrips(D.outline2(ap(top, { hl: undefined }))).length === 1);
  const B = D.build(free([top])), q = B.parts[0];
  ok('build keeps the holes of a user board', Array.isArray(q.hl) && q.hl.length === 2 && q.hl[0].w === 60 && q.hl[1].r === 10);
  ok('the model has more pieces than a plain board and stays inside it', D.hexes(q).length > 4 && D.hexes(q).flat().every((p) => p[0] >= -0.01 && p[0] <= 600.01 && p[2] >= -0.01 && p[2] <= 400.01));
  const out = ap(top, { hl: [{ k: 'c', u: 590, v: 200, w: 60 }, { k: 'c', u: 300, v: 200, w: 80 }, { k: 'c', u: 320, v: 200, w: 40 }] }), Ro = D.holeRings(out);
  ok('a hole crossing the edge or overlapping an earlier hole is left out', !Ro[0].ok && Ro[1].ok && !Ro[2].ok && D.holes2(out).length === 1);
  const cl = D.cleanHoles([{ k: 'c', u: 1, v: 2, w: 1 }, { k: 'r', u: 5, v: 5, w: 50, h: 30, r: 99, a: 370 }, { k: 'c', u: 'x', v: 1, w: 9 }, null]);
  ok('stored holes are cleaned (sizes, radius, angle, bad ones dropped)', cl.length === 2 && cl[0].w === 2 && cl[1].r === 15 && cl[1].a === 10, JSON.stringify(cl));
  ok('more than 20 holes are cut to 20', D.cleanHoles(Array.from({ length: 30 }, (_, i) => ({ k: 'c', u: i, v: 0, w: 5 }))).length === 20);
}
/* ── 돌리기·뒤집기·축 바꾸기: 구멍이 판과 같이 움직임 ── */
{
  const c0 = cen(top), t90 = ap(top, D.rotateBy(top, 'y', 90));
  ok('turning a board 90° in its face turns its holes about the centre', t90.w === 400 && t90.h === 600 && t90.hl.length === 2 && absC(t90)[0].join() === `${c0[0]},${c0[2]}` && absC(t90)[1].join() === '420,20', JSON.stringify(absC(t90)));
  ok('a rectangular hole turns with it (angle +90)', t90.hl[1].a === 90 && t90.hl[1].w === 100);
  const f = ap(top, D.flipBy(top, 'front', 'h'));
  ok('flipping left–right mirrors the holes', absC(f)[1].join() === '480,80' && absC(f)[0].join() === '300,200');
  const fv = ap(top, D.flipBy(top, 'front', 'v'));
  ok('flipping up–down mirrors the holes', absC(fv)[1].join() === '120,320');
  const lay = ap(top, D.rotateBy(top, 'x', 90)); // 앞을 보던 판을 눕힘 → 평면도에 윤곽
  ok('laying the board down moves the outline and holes to the top face', lay.ax === 'z' && lay.hl.length === 2 && near(lay.d, 400) && near(lay.h, 18) && D.holes2(lay).length === 2);
  const R2 = D.holeRings(lay);
  ok('after laying down the holes still sit inside the board', R2.every((r) => r.ok) && near(D.polyArea(R2[0].ring), D.polyArea(D.holeRings(top)[0].ring), 0.5));
  const back = ap(lay, D.rotateBy(lay, 'x', -90));
  ok('turning back gives the same holes', back.hl.length === 2 && absC(back).join() === absC(top).join() && !back.ax);
  const t30 = ap(top, D.rotateBy(top, 'y', 30)), R3 = D.holeRings(t30);
  ok('turning 30° in the face keeps holes inside (rect hole angle 30)', R3.every((r) => r.ok) && t30.hl[1].a === 30);
}
/* ── 부재표 ── */
{
  const b = D.bom(free([top, { ...top, id: 'p2', hl: undefined }]));
  const withH = b.panels.find((r) => r.hd), plain = b.panels.find((r) => !r.hd);
  ok('a board with holes gets its own row with the hole sizes', withH && plain && withH.q === 1 && plain.q === 1 && withH.hd === 'Ø60, 100×40 R10', JSON.stringify(b.panels));
  ok('the note says 구멍', D.panelNote(withH).includes('구멍 Ø60, 100×40 R10'));
  const two = D.bom(free([ap(top, { hl: [{ k: 'c', u: 100, v: 100, w: 35 }, { k: 'c', u: 500, v: 100, w: 35 }] })]));
  ok('same holes are counted (Ø35 ×2)', two.panels[0].hd === 'Ø35 ×2');
  const rows = D.bomRows(free([top]));
  ok('the cut list row carries the hole note', rows.some((r) => r[0] === '판재' && /구멍 Ø60/.test(r[7])));
  ok('a drawn rectangle reads as a plain board (no 다각형 note)', !/다각형/.test(D.panelNote(withH)));
}
/* ── 네모 판·원판을 구멍 낼 수 있는 판으로 ── */
{
  const shelf = { id: 'sh', s: 'box', n: '선반', m: 'ply18', x: 0, y: 0, z: 300, w: 600, d: 250, h: 18 };
  const P = D.holeable(shelf), q = ap(shelf, P);
  ok('a flat shelf becomes a rectangle drawn on the top face', q.s === 'poly' && q.ax === 'z' && q.pg && q.w === 600 && q.d === 250 && q.h === 18 && q.x === 0 && q.z === 300 && q.pts.length === 4);
  const b0 = D.bom(free([shelf])).panels[0], b1 = D.bom(free([q])).panels[0];
  ok('its cut list row is the same as the box', b0.l === b1.l && b0.w === b1.w && b0.t === b1.t && b1.cut === '' && !D.panelNote(b1));
  const side = { id: 'sd', s: 'box', n: '옆판', m: 'ply18', x: 0, y: 0, z: 0, w: 18, d: 300, h: 700 };
  ok('a side board becomes a rectangle on the side face', D.holeable(side).ax === 'x');
  const rt = { id: 'rt', s: 'rnd', n: '원탁', m: 'ply18', x: 0, y: 0, z: 700, w: 800, d: 800, h: 24, ax: 'z', full: true, r: 0 };
  const rq = ap(rt, D.holeable(rt));
  ok('a round top becomes a rounded rectangle that is a circle', rq.s === 'poly' && rq.ax === 'z' && rq.rv.every((r) => r === 400) && !('full' in rq) && near(D.polyArea(D.outline2(rq)), Math.PI * 400 * 400, Math.PI * 400 * 400 * 0.01));
  ok('rounded corners carry over', ap({ ...rt, full: false, r: 50 }, D.holeable({ ...rt, full: false, r: 50 })).rv.join() === '50,50,50,50');
  ok('an oval, a turned board or a bar cannot take holes', D.holeable({ ...rt, d: 600 }) === null && D.holeable({ ...shelf, ra: 'y', rd: 20 }) === null && D.holeable({ s: 'bar', a: [0, 0, 0], b: [0, 0, 100] }) === null);
  ok('a polygon is already fine', JSON.stringify(D.holeable(top)) === '{}');
}
/* ── 그림: 정면(윤곽을 마주 봄)은 구멍 고리, 평면·측면은 숨은선, 입체도는 구멍과 속벽, DXF ── */
{
  const el = free([top]), L = DD.layout(el), f = DD.orthoShapes(L, 'front').find((s) => s.q.id === 'p');
  ok('front view: the board carries two hole rings', f && Array.isArray(f.holes) && f.holes.length === 2 && f.holes[0].length === D.HOLE_N && !f.hid);
  const tp = DD.orthoShapes(L, 'top').find((s) => s.q.id === 'p'), sd = DD.orthoShapes(L, 'side').find((s) => s.q.id === 'p');
  ok('top and side views: two hidden lines per hole across the thickness', tp.hid && tp.hid.length === 4 && !tp.holes && sd.hid && sd.hid.length === 4);
  const tx = tp.hid.map(([a, b]) => Math.round(a[0] * 10) / 10).sort((a, b) => a - b), spanY = tp.hid.map(([a, b]) => Math.abs(a[1] - b[1]));
  const fx = f.poly.map((p) => p[0]), x0 = Math.min(...fx);
  ok('the hidden lines sit at the hole edges (x 70·170·270·330) and span the 18 thickness', tx.map((x) => Math.round(x - x0)).join() === '70,170,270,330' && spanY.every((v) => near(v, 18, 0.01)), JSON.stringify(tx));
  const iso = DD.isoFaces(L).filter((s) => s.q.id === 'p'), face = iso.find((s) => s.holes);
  ok('isometric: the front face has the holes and the inner walls are drawn just before it', face && face.holes.length === 2 && iso.some((s) => !s.holes && s.key < face.key && s.key > face.key - 0.01));
  const lay = ap(top, D.rotateBy(top, 'x', 90)), Ll = DD.layout(free([lay]));
  ok('a board laid down shows its holes in the top view', (DD.orthoShapes(Ll, 'top')[0].holes || []).length === 2 && (DD.orthoShapes(Ll, 'front')[0].hid || []).length === 4 && DD.isoFaces(Ll).some((s) => s.holes && s.holes.length === 2));
  const O = DD.outlines(el);
  ok('DXF: hole rings closed, hidden lines open', O.lines.filter((l) => l.hole && l.view === 'front').length === 2 && O.lines.filter((l) => l.hid && l.open).length === 8 && O.lines.filter((l) => l.hole && l.view === 'iso').length === 2);
  const tilt = ap(top, D.rotateBy(top, 'z', 20)), Lt = DD.layout(free([tilt]));
  ok('a board turned out of its face still shows holes where it faces the view', !!tilt.rm && (DD.orthoShapes(Lt, 'front')[0].holes || []).length === 2 && DD.isoFaces(Lt).some((s) => s.holes));
  const asm = require('./lib/harness').load(), ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ width: 10 })), set: (t, k, v) => { t[k] = v; return true; } });
  let threw = null;
  try { asm.DD.drawSheet(ctx, free([top]), { px: 1, view: 'all' }); asm.App.designAsm && asm.App.designAsm.draw(ctx, free([top]), { px: 1 }); } catch (e) { threw = e; }
  ok('the sheet and the assembly drawing paint holes without errors', !threw, threw && threw.stack);
  const plain = DD.orthoShapes(DD.layout(free([ap(top, { hl: undefined })])), 'front')[0];
  ok('a board without holes draws as before (no holes, no hidden lines)', !('holes' in plain) && !('hid' in plain));
}

/* ── 3.17: 종이 도면의 H 번호 · 부재표의 구멍 자리 표 ── */
{
  const lay = { id: 't', s: 'poly', n: '상판', m: 'ply18', x: 0, y: 0, z: 720, w: 1200, d: 600, h: 24, ax: 'z', pg: true, pts: [[0, 0], [1200, 0], [1200, 600], [0, 600]], hl: [{ k: 'c', u: 1100, v: 500, w: 60 }, { k: 'c', u: 1250, v: 300, w: 80 }] };
  const door = { ...top, id: 'd', n: '문짝', hl: [{ k: 'r', u: 560, v: 200, w: 120, h: 30, r: 15, a: 90 }] };
  const side = { id: 's', s: 'poly', n: '옆판', m: 'ply18', x: 0, y: 0, z: 0, w: 18, d: 500, h: 700, ax: 'x', pg: true, pts: [[0, 0], [500, 0], [500, 700], [0, 700]], hl: [{ k: 'r', u: 250, v: 100, w: 160, h: 40, r: 20, a: 30 }] };
  const B = D.build(free([lay, door, side])), L = D.holeList(B);
  ok('the hole list numbers only holes that are cut, part by part', L.length === 3 && L.map((x) => `${x.no}:${x.q.id}:${x.i}`).join() === '1:t:0,2:d:0,3:s:0', JSON.stringify(L.map((x) => [x.no, x.q.id, x.i])));
  ok('…with the two board ends it is measured from (lying: left · front, standing: left · bottom, side: front · bottom)', L[0].view === 'top' && L[0].ends.join() === '왼쪽,앞' && L[0].u === 1100 && L[0].v === 500 && L[1].view === 'front' && L[1].ends.join() === '왼쪽,아래' && L[2].view === 'side' && L[2].ends.join() === '앞,아래');
  ok('hole labels: Ø, a 90° slot as seen (30×120), other angles noted', D.holeLabel(L[0].h) === 'Ø60' && D.holeLabel(L[1].h) === '30×120 R15' && D.holeLabel(L[2].h) === '160×40 R20 · 30°', [L[0], L[1], L[2]].map((x) => D.holeLabel(x.h)).join(' | '));
  const rows = D.bom(free([lay, door, side])).panels;
  ok('cut list rows carry the holes per piece (hn)', rows.find((r) => r.n === '상판').hn === 1 && rows.find((r) => r.n === '문짝').hn === 1 && rows.every((r) => !!r.hd === !!r.hn));
  const fills = [], ctx = new Proxy({}, { get: (t, k) => (k === 'fillText' ? (s) => fills.push(String(s)) : k in t ? t[k] : () => ({ width: 10 })), set: (t, k, v) => { t[k] = v; return true; } });
  DD.drawSheet(ctx, free([lay, door, side]), { px: 1, view: 'all', paper: true });
  ok('paper drawing tags each cut hole H1…H3 (in its facing view)', ['H1', 'H2', 'H3'].every((t) => fills.includes(t)) && !fills.includes('H4'), JSON.stringify(fills.filter((t) => /^H\d/.test(t))));
  fills.length = 0;
  DD.drawSheet(ctx, free([lay, door, side]), { px: 1, view: 'all' });
  ok('…the screen drawing has no tags (kept clean)', !fills.some((t) => /^H\d/.test(t)));
}

T.done();
