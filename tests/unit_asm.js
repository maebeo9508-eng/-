// 3.11: 부품 기호(부재표 줄마다 A, B, C…)와 조립도(벌려 놓은 그림), 서랍·아래 선반 달린 테이블, 판재 의자, 아트월의 꺾인 경계·구역/개구부 표시
const { load, suite } = require('./lib/harness');
const { D, DD, App } = load();
const T = suite('unit_asm');
const { ok, near } = T;
const ASM = App.designAsm;
const mk = (kind, p, parts = []) => ({ kind, name: '시험', p: { ...D.KINDS[kind].defaults, ...p }, parts });
const pre = (kind, i) => mk(kind, D.KINDS[kind].presets[i][1]);
const named = (B, re) => B.parts.filter((q) => re.test(q.n));
const boxesClash = (B) => {
  const bx = B.parts.filter((q) => q.s === 'box' && !q.hd && q.role !== 'lite' && !D.tilted(q)), out = [];
  for (let a = 0; a < bx.length; a++) for (let c = a + 1; c < bx.length; c++) { const p = bx[a], q = bx[c]; if (Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x) > 0.6 && Math.min(p.y + p.d, q.y + q.d) - Math.max(p.y, q.y) > 0.6 && Math.min(p.z + p.h, q.z + q.h) - Math.max(p.z, q.z) > 0.6) out.push(`${p.n}/${q.n}`); }
  return out;
};

/* ── 부품 기호 ── */
{
  ok('tag names run A…Z, AA, AB…', D.tagName(0) === 'A' && D.tagName(25) === 'Z' && D.tagName(26) === 'AA' && D.tagName(27) === 'AB' && D.tagName(701) === 'ZZ' && D.tagName(702) === 'AAA');
  const el = pre('cabinet', 0), B = D.build(el), b = D.bom(el), all = [...b.panels, ...b.bars, ...b.tops];
  ok('every cut-list row gets its own letter, panels first, then bars, then tops', all.length >= 5 && all.every((r, i) => r.tag === D.tagName(i)) && new Set(all.map((r) => r.tag)).size === all.length);
  ok('each part knows the letter of its row', b.tags.length === B.parts.length && B.parts.every((q, i) => { const r = all.find((x) => x.tag === b.tags[i]); return q.role === 'panel' || q.role === 'bar' || q.role === 'slab' ? !!r && r.n === q.n : b.tags[i] === ''; }));
  ok('the per-part letters stay out of the plain data', !Object.keys(b).includes('tags') && !JSON.stringify(b).includes('"tags"'));
  const rows = D.bomRows(el);
  ok('the CSV keeps its eight columns and adds the letter as the ninth', rows.every((r) => r.length === 9) && rows[0][8] === '기호' && rows[0][7] === '비고' && rows.filter((r) => r[0] === '판재').every((r) => /^[A-Z]+$/.test(r[8])) && rows.filter((r) => /합계/.test(r[0])).every((r) => r[8] === ''));
  const t = pre('table', 0), tb = D.bom(t);
  ok('bars are lettered after panels', tb.panels[0].tag === 'A' && tb.bars[0].tag === 'B' && D.bomRows(t).filter((r) => r[0] === '각재·파이프').every((r) => /^[A-Z]+$/.test(r[8])));
  const kit = pre('kitchen', 0), kb = D.bom(kit);
  ok('a countertop row is lettered last', !kb.tops.length || kb.tops[kb.tops.length - 1].tag === D.tagName(kb.panels.length + kb.bars.length + kb.tops.length - 1));
}

/* ── 조립도: 가구 ── */
{
  const el = pre('cabinet', 0), B = D.build(el), A = ASM.layout(el);
  ok('the assembly layout is cached while the design is unchanged', ASM.layout(el) === A && ASM.layout({ ...el, p: { ...el.p, W: 900 } }) !== A);
  ok('every row of the parts list has a balloon', A.rows.length === 7 && A.tags.length === A.rows.length && A.rows.every((r) => A.tags.some((t) => t.tag === r.tag)));
  ok('furniture spreads out in all three directions', !A.wall && A.L.s.w > B.size.w * 1.3 && A.L.s.d > B.size.d * 1.2 && A.L.s.h > B.size.h * 1.2);
  ok('balloons do not sit on top of each other', A.tags.every((a, i) => A.tags.every((c, j) => i === j || Math.hypot(a.x - c.x, a.y - c.y) > A.r * 2)), JSON.stringify(A.tags));
  ok('balloons lie inside the picture', A.tags.every((t) => t.x >= -A.r && t.x <= A.w + A.r && t.y <= A.r && t.y >= -A.h - A.r));
  ok('handles and light glow are left out, the panels all stay', A.L.B.parts.every((q) => !q.hd && !q.halo) && A.L.B.parts.filter((q) => q.role === 'panel').length === B.parts.filter((q) => q.role === 'panel').length);
  const doors = A.L.B.parts.filter((q) => q.door), src = B.parts.filter((q) => q.door);
  ok('doors come forward more than the body', doors.length === 2 && doors.every((q, i) => q.y < src[i].y - 250));
  const R = ASM.rect(el), R0 = ASM.rect(el, { legend: false });
  ok('the parts list goes under the picture, as wide as it', R.h > A.h + R.u * A.rows.length && near(R.w, Math.max(A.w, A.h * 0.6), 0.01) && R.cols === 1 && R0.h === A.h && R0.u === 0);
  ok('row text says name and cut size', ASM.rowText(A.rows[0]) === '옆판 · 850 × 525.2 × 18' && A.rows[0].q === 2 && A.rows[0].unit === '장');
  const tb = ASM.layout(pre('table', 6));
  ok('a hexagon table: top, legs and rails each get a letter', tb.rows.length === 4 && tb.tags.length === 4 && /다각형/.test(ASM.rowText(tb.rows[0])) && tb.rows[1].unit === '개' && /테이퍼/.test(ASM.rowText(tb.rows[1])));
  const empty = ASM.layout(mk('free', {}));
  ok('an empty design gives an empty layout without failing', empty.rows.length === 0 && empty.tags.length === 0 && ASM.rect(mk('free', {})).u === 0);
}

/* ── 조립도: 벽 (켜마다 앞뒤로) ── */
{
  const el = pre('artwall', 0), B = D.build(el), A = ASM.layout(el), parts = A.L.B.parts;
  const yr = (re, soft) => { const ys = parts.filter((q) => re.test(q.n) && (soft == null || !!q.soft === soft)).flatMap((q) => D.corners(q).map((c) => c[1])); return [Math.min(...ys), Math.max(...ys)]; };
  const slat = yr(/^템바 살$/), cover = yr(/^바탕판$/, false), frame = yr(/^샛기둥$/), box = yr(/^TV 자리 뒤판$/);
  ok('a wall is pulled apart front to back only', A.wall && near(A.L.s.w, B.size.w, 1) && near(A.L.s.h, B.size.h, 1) && A.L.s.d > B.size.d + 700);
  ok('layers in order: finish, base boards, frame', slat[1] < cover[0] - 200 && cover[1] < frame[0] - 200, JSON.stringify({ slat, cover, frame }));
  ok('the recessed TV box stays with the frame', box[0] >= frame[0] - 1 && box[1] <= frame[1] + 1);
  ok('the real base boards are drawn (on screen a painted skin stands in for them)', B.parts.some((q) => q.ghost && /^바탕판$/.test(q.n)) && parts.filter((q) => /^바탕판$/.test(q.n) && !q.ghost && !q.soft).length === B.parts.filter((q) => q.ghost && /^바탕판$/.test(q.n)).length);
  ok('every row has a balloon and many rows go in two columns', A.rows.length === 19 && A.tags.length === 19 && ASM.rect(el).cols === 2 && ASM.rect(el).per === 10);
  const both = mk('artwall', { ...D.KINDS.artwall.presets[0][1], sides: 'both' }), Ab = ASM.layout(both), back = Ab.L.B.parts.filter((q) => /^뒤판$/.test(q.n)).map((q) => q.y);
  ok('a wall covered on both faces gets a fourth layer behind the frame', back.length === 3 && Math.min(...back) > Math.max(...Ab.L.B.parts.filter((q) => /^샛기둥$/.test(q.n)).map((q) => q.y + q.d)) + 200);
  const g = ASM.layout(pre('gate', 0));
  ok('a gate also has letters for every row', g.rows.length >= 3 && g.tags.length === g.rows.length);
}

/* ── 그림 목록·자리 ── */
{
  const el = pre('cabinet', 0), L = DD.layout(el), R = ASM.rect(el);
  ok('“조립” is the sixth view', DD.VIEWS.join() === 'front,top,side,iso,all,asm');
  ok('its place is worked out only when asked and stays out of the four drawings', !Object.keys(L.views).includes('asm') && near(L.views.asm.w, R.w, 0.01) && near(L.views.asm.h, R.h, 0.01) && L.views.asm.y === R.y);
  ok('nothing can be picked in the assembly view', DD.hit(el, { x: 100, y: -100 }, 0, 'asm') === null && DD.hitAll(el, { x: 100, y: -100 }, 'asm').length === 0);
  ok('the old drawings are untouched by the new view', near(L.views.front.w, 800, 0.01) && near(L.views.iso.w, (800 + 550) * 0.866 * 0.72, 0.5));
}

/* ── 서랍·아래 선반이 달린 테이블 ── */
{
  const K = D.KINDS.table;
  const desk = pre('table', 9), B = D.build(desk), b = D.bom(desk), L = D.bar('wood45');
  ok('a desk with two drawers: fronts, boxes, a divider and the drawer frame', named(B, /^서랍 앞판$/).length === 2 && named(B, /^서랍 옆판$/).length === 4 && named(B, /^서랍 칸막이$/).length === 1 && named(B, /^옆 에이프런/).length === 2 && named(B, /^뒤 에이프런/).length === 1 && named(B, /^앞 가로대/).length === 1);
  ok('the drawer frame replaces the top rails', named(B, /^가로대/).length === 0 && named(B, /^다리$/).length === 4);
  ok('nothing runs into anything else', boxesClash(B).length === 0, boxesClash(B).join(','));
  const fr = named(B, /^서랍 앞판$/), legs = named(B, /^다리$/), xi = Math.min(...legs.map((q) => q.x)) + L.sw, x1 = Math.max(...legs.map((q) => q.x));
  ok('drawer fronts fill the space between the front legs, under the top', fr.every((q) => q.x > xi && q.x + q.w < x1 && near(q.z + q.h, B.size.h - 24 - 2, 0.2) && q.h === 120) && near(fr[0].w + fr[1].w + 18 + 6, x1 - xi, 0.2));
  ok('rails, handles and frame fixings are counted', b.hw.some((h) => /^서랍 레일 450mm/.test(h.n) && h.q === 2) && b.hw.some((h) => h.n === '손잡이' && h.q === 2) && b.hw.some((h) => /서랍 틀 고정/.test(h.n) && h.q === 10) && B.parts.filter((q) => q.hd).length === 2);
  ok('drawers open in the 3D view', D.movable(desk).drawers === 2 || D.movable(desk).drawers > 0);
  const push = D.build({ ...desk, p: { ...desk.p, handle: 'none' } });
  ok('no handles: push latches instead', push.hw.some((h) => /푸시 래치/.test(h.n) && h.q === 2) && !push.parts.some((q) => q.hd));
  const night = pre('table', 10), N = D.build(night), sh = named(N, /^아래 선반/)[0];
  ok('a nightstand: one drawer, a lower shelf, taper legs', named(N, /^서랍 앞판$/).length === 1 && !!sh && named(N, /^다리$/).every((q) => q.tp === 0.6) && N.size.w === 450 && N.size.d === 400 && N.size.h === 550);
  const P = D.outline2(sh), hx = sh.w - (Math.max(...P.map((p) => p[0])) - Math.min(...P.map((p) => p[0])));
  ok('the shelf is one board with the four leg corners cut out', sh.s === 'poly' && sh.ax === 'z' && sh.pts.length === 12 && sh.pg && hx === 0 && D.polyArea(P) < sh.w * sh.d - 4 * 20 * 20 && D.polyArea(P) > sh.w * sh.d * 0.9 && /따냄/.test(sh.nt));
  ok('the cut-list says the shelf is a polygon', D.bom(night).panels.some((r) => /^아래 선반/.test(r.n) && r.cut === 'poly' && /따냄/.test(r.nt)) && D.bom(night).hw.some((h) => /선반 고정 꺾쇠/.test(h.n) && h.q === 4));
  ok('the shelf sits where asked, below the drawer frame', near(D.build({ ...night, p: { ...night.p, shelfZ: 200 } }).parts.find((q) => /^아래 선반/.test(q.n)).z, 200, 0.1) && sh.z + sh.h < named(N, /^옆 에이프런/)[0].z - 100);
  const st = D.build(mk('table', { W: 1200, D: 600, H: 720, stretcher: true, shelf2: true }));
  ok('a lower shelf takes the place of the lower stretchers', named(st, /^아래 가로대/).length === 0 && named(st, /^아래 선반/).length === 1 && named(st, /^가로대/).length === 4);
  const hex = D.build(mk('table', { ...K.presets[6][1], drawers: 2, shelf2: true })), hex0 = D.build(pre('table', 6));
  ok('drawers are only for a square-cornered top on upright legs', hex.parts.length === hex0.parts.length && !K.fields.find((f) => f.k === 'drawers').when({ shape: 'hex' }) && K.fields.find((f) => f.k === 'drawers').when({ shape: 'rr', legs: 'taper' }) && !K.fields.find((f) => f.k === 'drawers').when({ legs: 'splay' }));
  const small = D.build(mk('table', { W: 500, D: 400, H: 550, drawers: 4 }));
  ok('too narrow for the drawers: says so and builds the plain table', small.info.some((r) => r[0] === '서랍' && /좁음/.test(r[1])) && named(small, /^서랍/).length === 0);
  ok('the rail choice hides when drawers take its place', !K.fields.find((f) => f.k === 'apron').when({ drawers: 2 }) && K.fields.find((f) => f.k === 'apron').when({ drawers: 0 }) && !K.fields.find((f) => f.k === 'stretcher').when({ shelf2: true }));
  const con = pre('table', 11), C = D.build(con);
  ok('a console: two drawers over a shelf, all inside the top', named(C, /^서랍 앞판$/).length === 2 && named(C, /^아래 선반/).length === 1 && boxesClash(C).length === 0 && C.min[0] >= -0.05 && C.min[1] >= -21 && C.size.h === 800);
  const A = ASM.layout(night);
  ok('its assembly drawing letters every row', A.rows.length === D.bom(night).panels.length + D.bom(night).bars.length && A.tags.length === A.rows.length);
}

/* ── 판재 의자 ── */
{
  const el = pre('seat', 5), B = D.build(el), b = D.bom(el), sides = named(B, /^옆판/), seat = named(B, /^좌판$/)[0], back = named(B, /^등판$/)[0];
  ok('two side frames, each one board cut to a profile seen from the side', sides.length === 2 && sides.every((q) => q.s === 'poly' && q.ax === 'x' && q.pts.length === 11 && q.pg && q.w === 18) && sides[0].x === 0 && near(sides[1].x, 450 - 18, 0.01));
  const P = D.outline2(sides[0]), zs = 450 - 18;
  ok('the profile has a front leg, a seat rail, a back leg that kicks back and a post up to the back height', Math.min(...P.map((p) => p[1])) === 0 && Math.max(...P.map((p) => p[1])) === 850 && P.filter((p) => p[1] === 0).length === 4 && P.some((p) => p[0] === 0 && p[1] === zs) && Math.max(...P.filter((p) => p[1] === 0).map((p) => p[0])) > 420 + 60 && Math.max(...P.filter((p) => p[1] === 850).map((p) => p[0])) > 420 + 60 + 60);
  ok('the seat lies on the side frames at seat height', seat.z === zs && seat.z + seat.h === 450 && seat.w === 450 && seat.d === 420);
  ok('the back board leans with the posts, between them', back.ra === 'x' && back.rd < -8 && back.rd > -16 && back.x === 18 && near(back.w, 450 - 36, 0.01) && back.z > 450 + 100);
  ok('rails tie the two sides together', named(B, /^좌판 받침/).length === 2 && named(B, /^가로대 \(아래\)$/).length === 1 && named(B, /^좌판 받침/).every((q) => q.x === 18 && near(q.w, 414, 0.01) && q.z + q.h === zs));
  ok('it stands on the floor inside its own footprint', B.min.every((v) => Math.abs(v) < 0.05) && B.size.h === 850 && B.size.w === 450 && B.size.d > 500 && B.size.d < 600);
  ok('the cut-list has the side frame as a polygon, twice', b.panels.some((r) => /^옆판/.test(r.n) && r.q === 2 && r.cut === 'poly' && r.l === 850) && b.bars.length === 0 && b.sheets.length === 1);
  const inPoly = (pt) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { if ((P[i][1] > pt[1]) !== (P[j][1] > pt[1]) && pt[0] < ((P[j][0] - P[i][0]) * (pt[1] - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; } return c; };
  const ends = (q) => { const cs = D.corners(q), cy = cs.reduce((t, c) => t + c[1], 0) / 8, cz = cs.reduce((t, c) => t + c[2], 0) / 8; return cs.filter((c) => Math.abs(c[0] - q.x) < 0.5).map((c) => [c[1] + Math.sign(cy - c[1]) * 0.6, c[2] + Math.sign(cz - c[2]) * 0.6]); };
  ok('every cross piece ends on the side frames, not in the open space under the seat', [...named(B, /^좌판 받침/), ...named(B, /^가로대/), back].every((q) => ends(q).length === 4 && ends(q).every(inPoly)), [...named(B, /^좌판 받침/), ...named(B, /^가로대/), back].map((q) => `${q.n}@${q.y},${q.z}`).join(' '));
  ok('no lower rail when unticked', named(D.build({ ...el, p: { ...el.p, stretcher: false } }), /^가로대/).length === 0);
  const bench = pre('seat', 6), Bn = D.build(bench);
  { const sd = named(Bn, /^옆판/)[0], Q = D.outline2(sd), inQ = (pt) => { let c = false; for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) { if ((Q[i][1] > pt[1]) !== (Q[j][1] > pt[1]) && pt[0] < ((Q[j][0] - Q[i][0]) * (pt[1] - Q[i][1])) / (Q[j][1] - Q[i][1]) + Q[i][0]) c = !c; } return c; };
    ok('the bench rail also meets its back legs', named(Bn, /^가로대/).every((q) => [[q.y + 0.6, q.z + 0.6], [q.y + q.d - 0.6, q.z + q.h - 0.6]].every(inQ))); }
  ok('the same frame makes a bench', Bn.size.w === 1100 && named(Bn, /^옆판/).every((q) => q.w === 24) && named(Bn, /^등판$/)[0].w === 1100 - 48);
  const F = D.KINDS.seat.fields, w = (k, q) => { const f = F.find((x) => x.k === k); return !f.when || !!f.when(q); };
  ok('fields follow the kind: no leg bar or splay for the board chair, side board and leg width instead', !w('leg', { type: 'ply' }) && !w('splay', { type: 'ply' }) && !w('taper', { type: 'ply' }) && w('side', { type: 'ply' }) && w('lw', { type: 'ply' }) && w('BH', { type: 'ply' }) && w('leg', { type: 'chair' }) && !w('side', { type: 'chair' }));
  ok('older seat presets keep their place', D.KINDS.seat.presets[0][0] === '둥근 스툴 (다리 4개)' && D.KINDS.seat.presets[4][0] === '의자 (기운 등받이)' && D.KINDS.seat.presets.length === 7);
  ok('3D boxes and drawings come out', D.toBoxes(B.parts).length > 20 && DD.outlines(el).lines.filter((l) => l.view === 'side' && /^옆판/.test(l.n)).every((l) => l.pts.length === 11));
}

/* ── 아트월: 꺾인 경계(<)와 구역·개구부 표시 ── */
{
  const K = D.KINDS.artwall, fin = (el, re) => D.bom(el).fin.find((x) => re.test(x.n));
  const el = pre('artwall', 8), B = D.build(el);
  ok('the chevron wall is the ninth preset, the older eight keep their place', K.presets.length === 11 && /꺾인/.test(K.presets[8][0]) && /^템바/.test(K.presets[0][0]) && /아치 통로/.test(K.presets[7][0]));
  ok('the boundary bends at mid height: [bottom, middle, top] offsets', JSON.stringify(B.art.zones.map((z) => [z.x0, z.x1, z.lo, z.ro])) === JSON.stringify([[0, 2300, [0, 0, 0], [0, -1000, 0]], [2300, 3600, [0, -1000, 0], [0, 0, 0]]]));
  ok('the painted side gains the triangle the slats give up', near(fin(el, /도장/).q, (1300 * 2400 + (1000 * 2400) / 2) / 1e6, 0.011), JSON.stringify(fin(el, /도장/)));
  const slats = B.parts.filter((q) => /^템바 살$/.test(q.n)), mid = slats.filter((q) => { const c = D.corners(q); return Math.min(...c.map((p) => p[2])) < 10 && Math.max(...c.map((p) => p[2])) > 2390; });
  ok('slats inside the bend are cut short above and below it, the rest run full height', slats.length > 46 && mid.length >= 25 && mid.length <= 27 && slats.every((q) => Math.max(...D.corners(q).map((p) => p[0])) <= 2300 + 0.5));
  ok('46 slats are still counted (pieces of one slat count once)', fin(el, /템바 살/).q === 46);
  const gt = D.build(mk('artwall', { ...K.presets[8][1], zones: [{ t: 'slat', w: 1300, a: 30, b: 20, chev: 800 }, { t: 'paint', w: 0 }] }));
  ok('a positive bend points the other way (>)', JSON.stringify(gt.art.zones[0].ro) === '[0,800,0]' && near(D.bom({ kind: 'artwall', p: { ...K.defaults, ...K.presets[8][1], zones: [{ t: 'slat', w: 1300, a: 30, b: 20, chev: 800 }, { t: 'paint', w: 0 }] }, parts: [] }).fin.find((x) => /도장/.test(x.n)).q, (2300 * 2400 - 400 * 2400) / 1e6, 0.011));
  const lean = D.build(mk('artwall', { zones: [{ t: 'slat', w: 1500, lean: 600 }, { t: 'paint', w: 0 }] }));
  ok('a plain slant is the same list with the middle half way', JSON.stringify(lean.art.zones[0].ro) === '[0,300,600]');
  ok('finish pieces remember their zone', B.parts.filter((q) => q.zi === 0 && /^템바 살$/.test(q.n)).length === slats.length && B.parts.filter((q) => q.zi === 1 && q.soft).length === 1 && B.parts.filter((q) => q.zi === 0 && q.soft).length === 2 && B.parts.filter((q) => q.role === 'bar').every((q) => q.zi == null));
  const tv = pre('artwall', 0), Bt = D.build(tv);
  ok('opening parts remember their opening, and the layout lists it', Bt.parts.filter((q) => q.oi === 0).length >= 5 && JSON.stringify(Bt.art.ops) === JSON.stringify([{ i: 0, t: 'tv', x: 1050, w: 1500, s: 800, h: 900, tier: 0 }]) && Bt.art.W === 3600 && Bt.art.H === 2400);
  const sh = D.build(mk('artwall', { ops: [{ t: 'shelf', w: 900, s: 1200, n: 3, gap: 300 }] }));
  ok('a three-tier shelf is three entries of one opening', sh.art.ops.length === 3 && sh.art.ops.every((o) => o.i === 0 && o.t === 'shelf') && sh.art.ops.map((o) => o.tier).join() === '0,1,2');
  ok('the 3.9.1-era fields still read: a zone without a bend has straight offsets', JSON.stringify(Bt.art.zones.map((z) => z.ro)) === '[[0,0,0],[0,0,0],[0,0,0]]' && Bt.art.zones.map((z) => z.x1 - z.x0).join() === '900,1800,900');
}
T.done();
