// 3.12: 아트월의 띄운 하부장·벽난로 자리·구역 경계 세로 조명, 틀만 보기(틀 도면), 아치 책장·계단형 책장·A자 선반·ㄱ자 책상
const { load, suite } = require('./lib/harness');
const { D, DD, App } = load();
const T = suite('unit_more');
const { ok, near } = T;
const mk = (kind, p) => ({ kind, name: '시험', p: { ...D.KINDS[kind].defaults, ...p }, parts: [] });
const pre = (kind, i) => mk(kind, D.KINDS[kind].presets[i][1]);
const named = (B, re) => B.parts.filter((q) => re.test(q.n));
const clash = (B, keep = () => true) => {
  const bx = B.parts.filter((q) => q.s === 'box' && !q.hd && !q.soft && !q.wire && !q.ghost && q.role !== 'lite' && !D.tilted(q) && keep(q)), out = [];
  for (let a = 0; a < bx.length; a++) for (let c = a + 1; c < bx.length; c++) { const p = bx[a], q = bx[c]; if (Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x) > 0.6 && Math.min(p.y + p.d, q.y + q.d) - Math.max(p.y, q.y) > 0.6 && Math.min(p.z + p.h, q.z + q.h) - Math.max(p.z, q.z) > 0.6) out.push(`${p.n}/${q.n}`); }
  return out;
};
const K = D.KINDS.artwall;

/* ── 띄운 하부장 ── */
{
  const el = pre('artwall', 9), B = D.build(el), b = D.bom(el), o = B.art.ops.find((x) => x.t === 'cab'), cab = named(B, /^하부장 (천판|지판|옆판|칸막이|뒤판|문짝)$/);
  ok('new presets go after the old nine', K.presets.length === 11 && /하부장/.test(K.presets[9][0]) && /벽난로/.test(K.presets[10][0]) && /꺾인/.test(K.presets[8][0]));
  ok('the floating cabinet is listed with the openings', !!o && o.x === 600 && o.w === 2400 && o.s === 250 && o.h === 350 && B.labels.some((l) => l.text === '하부장 2400'));
  ok('a body of top, bottom, two sides, dividers and a back, with five doors', named(B, /^하부장 천판$/).length === 1 && named(B, /^하부장 지판$/).length === 1 && named(B, /^하부장 옆판$/).length === 2 && named(B, /^하부장 칸막이$/).length === 2 && named(B, /^하부장 뒤판$/).length === 1 && named(B, /^하부장 문짝$/).length === 5);
  ok('it hangs in front of the wall, flush against it', cab.every((q) => q.y + q.d <= 0.05 && q.y >= -400 - 0.05 && q.x >= 600 - 0.05 && q.x + q.w <= 3000 + 0.05 && q.z >= 250 - 0.05 && q.z + q.h <= 600 + 0.05) && B.min[1] === -400 && near(B.size.d, 400 + 150, 0.1));
  ok('its parts do not run into each other', clash(B, (q) => /^하부장 (천판|지판|옆판|칸막이|뒤판|문짝)$/.test(q.n)).length === 0);
  const doors = named(B, /^하부장 문짝$/);
  ok('doors sit at the front, open on hinges and pair up left–right', doors.every((q) => q.door && q.an && q.an.t === 'door' && q.y === -400 && q.d === 18) && doors.map((q) => q.an.dir).join() === '-1,1,-1,1,-1' && D.movable(el).doors === true);
  const dv = named(B, /^하부장 칸막이$/).map((q) => q.x + q.w / 2).sort((a, c) => a - c), edge = (j) => (doors[j].x + doors[j].w + doors[j + 1].x) / 2;
  ok('dividers stand where a pair of doors meets the next pair', near(dv[0], edge(1), 0.2) && near(dv[1], edge(3), 0.2));
  ok('the wall is not opened for it: no extra king studs or headers', named(B, /^킹스터드/).length === named(D.build(mk('artwall', { ...K.presets[9][1], ops: [K.presets[9][1].ops[0]] })), /^킹스터드/).length && named(B, /^헤더/).length === 2);
  const rails = named(B, /^하부장 받침목$/);
  ok('backing rails go into the front frame row at two heights', rails.length >= 8 && rails.every((q) => q.y === 9 && q.fr) && [...new Set(rails.map((q) => q.z))].sort((a, c) => a - c).join() === '290,530');
  const slats = named(B, /^템바 살$/);
  ok('slats stop at the cabinet instead of running behind it', slats.length > 72 && !slats.some((q) => Math.min(q.x + q.w, 3000) - Math.max(q.x, 600) > 1 && Math.min(q.z + q.h, 600) - Math.max(q.z, 250) > 1));
  ok('hardware: hinges, push latches and wall brackets', b.hw.some((h) => /^경첩/.test(h.n) && h.q === D.hingesFor(344) * 5) && b.hw.some((h) => /푸시 래치/.test(h.n) && h.q === 5) && b.hw.some((h) => /하부장 벽 고정/.test(h.n) && h.q === 12));
  ok('a light line under it when asked', B.parts.some((q) => q.role === 'lite' && !q.halo && q.a[2] === 244 && q.a[0] === 620 && q.b[0] === 2980));
  ok('the cut list has its panels, doors in the chosen colour', b.panels.some((r) => r.n === '하부장 문짝' && r.q === 5 && r.fin === '화이트') && b.panels.some((r) => r.n === '하부장 뒤판' && r.t === 4.8) && B.spec.some((t) => /^하부장: 합판 18T · 화이트/.test(t)));
  const n = (w, cnt) => named(D.build(mk('artwall', { ops: [{ t: 'cab', w, x: 300, ...(cnt ? { n: cnt } : {}) }] })), /^하부장 문짝$/);
  ok('door count follows the width unless given', n(1800).length === 4 && n(600).length === 1 && n(600)[0].an.dir === -1 && n(1800, 3).length === 3 && n(3000).length === 6);
  const over = D.build(mk('artwall', { ops: [{ t: 'tv', w: 1500, h: 900, s: 800, x: 1000 }, { t: 'cab', w: 1800, h: 400, s: 900, x: 900 }] }));
  ok('a cabinet placed over the TV recess is left out with a note', over.art.ops.length === 1 && over.info.some((r) => /겹치는/.test(r[2])));
  const A = App.designAsm.layout(el), front = Math.min(...A.L.B.parts.filter((q) => /^하부장/.test(q.n) && q.role === 'panel').map((q) => q.y)), frame = Math.min(...A.L.B.parts.filter((q) => q.n === '샛기둥').map((q) => q.y));
  ok('in the assembly drawing it comes off with the finish layer', A.wall && front < frame - 300 && A.tags.length === A.rows.length);
}

/* ── 벽난로 자리 ── */
{
  const el = pre('artwall', 10), B = D.build(el), b = D.bom(el), o = B.art.ops.find((x) => x.t === 'fire');
  ok('the fireplace recess is framed like any opening', !!o && named(B, /^벽난로 자리 옆판$/).length === 2 && named(B, /^벽난로 자리 (위판|바닥판|뒤판)$/).length === 3 && named(B, /^헤더/).filter((q) => q.w === 1218).length === 2 && named(B, /^창대 받침$/).filter((q) => q.w === 1218).length === 2);
  const unit = named(B, /^전기 벽난로$/)[0], glow = named(B, /^벽난로 불빛$/)[0];
  ok('a dark glass unit with a glow sits inside it', !!unit && unit.role === 'fix' && unit.gl && unit.x > o.x && unit.x + unit.w < o.x + o.w && unit.z > o.s && unit.y > 9 && !!glow && glow.hd && glow.c === '#ff9a3c');
  ok('the unit and a socket are counted as bought items', b.hw.some((h) => h.n === '전기 벽난로 (매립형)' && h.q === 1) && b.hw.some((h) => /^콘센트/.test(h.n) && h.q === 1) && !b.panels.some((r) => /전기 벽난로/.test(r.n)));
  ok('TV above, fireplace below: both stay', B.art.ops.length === 2 && B.info.some((r) => r[0] === '개구부·선반' && /TV 1 · 벽난로 1/.test(r[2])));
  const thin = D.build(mk('artwall', { T: 150, ops: [{ t: 'fire', w: 1200, h: 450, s: 300 }] }));
  ok('a shallow wall warns that the unit needs 150–200 mm', thin.info.some((r) => r[0] === '알림' && /150~200/.test(r[2])) && !B.info.some((r) => r[0] === '알림' && /150~200/.test(r[2])));
  ok('no arch, shelves or lights inside it', D.build(mk('artwall', { T: 250, ops: [{ t: 'fire', w: 1200, h: 450, s: 300, head: 'round', n: 3, led: 'inner' }] })).parts.every((q) => q.role !== 'lite' && q.s !== 'arc' && !/선반/.test(q.n)));
  ok('the frame drawing gets the rough openings', B.frameChain.x.join() === '0,1141,1191,2409,2459,3600' && B.frameChain.z.join() === '0,291,759,1141,1919,2400');
}

/* ── 구역 경계의 세로 조명 ── */
{
  const el = pre('artwall', 10), B = D.build(el), b = D.bom(el), runs = B.parts.filter((q) => q.role === 'lite' && !q.halo);
  ok('a light line runs up each marked boundary, above the skirting', runs.length === 2 && runs.map((q) => q.a[0]).join() === '900,2700' && runs.every((q) => q.a[0] === q.b[0] && q.a[1] === -6 && q.a[2] === 100 && q.b[2] === 2380));
  ok('channels and metres are counted', b.hw.some((h) => /라인조명 매립 채널/.test(h.n) && h.q === 2) && !!b.lite && near(b.lite.lines.filter((l) => l.unit === 'm').reduce((t, l) => Math.max(t, l.qty), 0), 4.6, 0.31));
  const cut = D.build(mk('artwall', { base: 80, zones: [{ t: 'paint', w: 1800, led: '1' }, { t: 'paint', w: 0 }], ops: [{ t: 'tv', w: 1500, h: 900, s: 800, x: 1050 }] })).parts.filter((q) => q.role === 'lite' && !q.halo);
  ok('where the boundary crosses an opening the line is cut', cut.length === 2 && cut[0].a[2] === 100 && cut[0].b[2] === 770 && cut[1].a[2] === 1730 && cut[1].b[2] === 2380);
  const bend = D.build(mk('artwall', { base: 0, zones: [{ t: 'slat', w: 2300, chev: -1000, led: '1' }, { t: 'paint', w: 0 }] })).parts.filter((q) => q.role === 'lite' && !q.halo);
  ok('it follows a bent boundary', bend.length === 2 && near(bend[0].a[0], 2300 - (1000 * 20) / 1200, 0.11) && bend[0].a[2] === 20 && bend[0].b[0] === 1300 && bend[0].b[2] === 1200 && bend[1].a[0] === 1300 && near(bend[1].b[0], 2300 - (1000 * 20) / 1200, 0.11));
  ok('the last zone has no right boundary to light; “none” means none', D.build(mk('artwall', { zones: [{ t: 'paint', w: 1800 }, { t: 'paint', w: 0, led: '1' }] })).parts.every((q) => q.role !== 'lite') && D.build(mk('artwall', { zones: [{ t: 'paint', w: 1800, led: '' }, { t: 'paint', w: 0 }] })).parts.every((q) => q.role !== 'lite'));
}

/* ── 틀만 보기 (틀 도면) ── */
{
  const el = pre('artwall', 0), B = D.build(el), cab = pre('cabinet', 0), gate = pre('gate', 1), G = D.build(gate);
  ok('walls and gates say they have an inner frame; furniture does not', B.frame === true && G.frame === true && !D.build(cab).frame && /@450/.test(B.frameNote) && /가로대 1200마다/.test(B.frameNote));
  ok('every frame bar and the linings of openings are marked, boards and finish are not', B.parts.filter((q) => q.role === 'bar').every((q) => q.fr) && named(B, /^TV 자리/).every((q) => q.fr) && named(B, /^(바탕판|템바 살|벽면|걸레받이|TV)$/).every((q) => !q.fr) && G.parts.filter((q) => q.role === 'bar').every((q) => q.fr) && G.parts.filter((q) => q.role === 'panel').every((q) => !q.fr));
  App.current.designFrame = false;
  const L0 = DD.layout(el), O0 = DD.outlines(el);
  ok('off by default: everything is drawn', !DD.frameOn(el) && DD.visNow(el) === null && !L0.frameMode && DD.chain(L0, 'x').join() === '0,900,1050,2550,2700,3600');
  ok('with the finish on, a tap on a slat finds the slat', DD.hit(el, { x: 120, y: -1000 }, 0, 'front').part.n === '템바 살');
  App.current.designFrame = true;
  const L1 = DD.layout(el), vis = DD.visNow(el);
  ok('on: only for designs with a frame', DD.frameOn(el) && DD.frameOn(gate) && !DD.frameOn(cab) && !DD.frameOn({ kind: 'model', p: {} }) && L1.frameMode && !DD.layout(cab).frameMode);
  ok('only the frame and the wall outline stay visible', typeof vis === 'function' && B.parts.filter(vis).every((q) => q.fr || q.wire) && B.parts.filter(vis).some((q) => q.wire) && B.parts.filter(vis).filter((q) => q.role === 'bar').length === B.parts.filter((q) => q.role === 'bar').length);
  ok('dimensions switch to the rough openings', DD.chain(L1, 'x').join() === '0,1041,2559,3600' && DD.chain(L1, 'z').join() === '0,791,1709,2400');
  ok('a tap between studs finds nothing; on a stud, the stud', DD.hit(el, { x: 120, y: -1000 }, 0, 'front').part === null && DD.hit(el, { x: 465, y: -1000 }, 0, 'front').part.n === '샛기둥' && DD.hitAll(el, { x: 120, y: -1000 }, 'front').length === 0);
  ok('the title lines say it is a frame drawing', /^틀 도면/.test(DD.specLines(L1, 4000)[0]) && DD.specLines(L1, 4000).join(' ').includes('@450') && /^마감사양/.test(DD.specLines(L0, 4000)[0]));
  const O1 = DD.outlines(el);
  ok('DXF and outlines ignore the screen setting', O1.lines.length === O0.lines.length && JSON.stringify(O1.chains) === JSON.stringify(O0.chains));
  ok('opening labels stay, the cabinet label goes', B.labels.every((l) => l.fr) && D.build(pre('artwall', 9)).labels.filter((l) => !l.fr).map((l) => l.text).join() === '하부장 2400');
  App.current.designFrame = false;
}

/* ── 아치 책장 ── */
{
  const el = pre('archcase', 0), B = D.build(el), b = D.bom(el), arcs = B.parts.filter((q) => q.s === 'arc'), sides = named(B, /^옆판$/);
  ok('two sides up to the spring line and a top of three bent layers', sides.length === 2 && sides.every((q) => q.h === 1403) && arcs.length === 3 && arcs.every((q) => q.t === 5 && /3겹/.test(q.nt)) && B.size.w === 800 && near(B.size.h, 1800, 0.11) && B.size.d === 300);
  const top = (q) => Math.max(...D.outline2(q).map((p) => p[1]));
  ok('the layers nest: each one sits on the one inside it', near(top(arcs[0]), 1403 + 382 + 5, 0.11) && near(top(arcs[1]), top(arcs[0]) + 5, 0.11) && near(top(arcs[2]), 1800, 0.11) && D.arcLen(arcs[0]) < D.arcLen(arcs[1]) && D.arcLen(arcs[1]) < D.arcLen(arcs[2]));
  ok('the inside of the arch lines up with the inside of the sides', near(Math.min(...arcs[0].pts.map((p) => p[0])) + arcs[0].x, 18, 0.11) && near(D.arcLen(arcs[0]), Math.PI * 382, 2));
  const sh = named(B, /^선반/), lid = named(B, /^선반 \(아치 밑\)$/)[0];
  ok('shelves are evenly spaced, the top one closes the half-moon', sh.length === 4 && !!lid && near(lid.z + lid.h, 1403, 0.11) && near(sh.map((q) => q.z).sort((a, c) => a - c)[1] - sh.map((q) => q.z).sort((a, c) => a - c)[0], (1403 - 78) / 4, 0.11));
  const back = named(B, /^뒤판/)[0];
  ok('the back is one sheet cut to the arch', back.s === 'poly' && back.y === 300 - 4.8 && near(top(back), 1800, 0.11) && b.panels.some((r) => /^뒤판/.test(r.n) && r.cut === 'curve' && r.l === 1800 && r.w === 800));
  ok('the cut list has three bent strips with their curved lengths', b.panels.filter((r) => r.cut === 'bend').length === 3 && b.panels.filter((r) => r.cut === 'bend').every((r) => r.t === 5 && r.l > 1190 && r.l < 1240 && r.w === 295.2) && b.sheets.some((s) => /휨합판/.test(s.mat)));
  ok('nothing collides', clash(B).length === 0, clash(B).join(','));
  const low = D.build(pre('archcase', 2)), la = low.parts.filter((q) => q.s === 'arc');
  ok('a low arch rises a quarter of the width', near(low.size.h, 1200, 0.11) && low.info[0][1] === '안쪽 폭 964 × 높이 241 mm' && named(low, /^옆판$/)[0].h === 1200 - 241 - 15 && la.length === 3);
  ok('no shelves leaves one tall space; too short says so', named(D.build(mk('archcase', { shelves: 0 })), /^선반/).length === 0 && D.build(mk('archcase', { W: 1200, H: 900 })).info[0][0] === '치수' && D.build(mk('archcase', { W: 1200, H: 900 })).parts.length === 0);
  ok('it draws and explodes', DD.outlines(el).lines.filter((l) => l.view === 'front').length >= 12 && D.toBoxes(B.parts).length > 60 && App.designAsm.layout(el).tags.length === App.designAsm.layout(el).rows.length);
}

/* ── 계단형 책장 ── */
{
  const el = pre('stairshelf', 0), B = D.build(el), b = D.bom(el), v = named(B, /^세로판$/).sort((p, q) => p.x - q.x), u = (1600 - 18) / 4;
  ok('five uprights stepping up to the right', v.length === 5 && v.map((q) => q.h).join() === [u + 18, 2 * u + 18, 3 * u + 18, 1600, 1600].join() && v[0].x === 0 && v[4].x === 1600 - 18 && B.size.w === 1600 && B.size.h === 1600 && B.size.d === 300);
  ok('ten equal cubbies: bottoms, shelves and a top on every step', named(B, /^지판$/).length === 4 && named(B, /^천판 \(단\)$/).length === 4 && named(B, /^선반$/).length === 6 && B.info[0][1] === '10칸' && named(B, /^(지판|선반|천판 \(단\))$/).every((q) => near(q.w, (1600 - 5 * 18) / 4, 0.01)));
  const tops = named(B, /^천판 \(단\)$/).sort((p, q) => p.x - q.x);
  ok('each step top is flush with the upright on its low side', tops.every((q, i) => near(q.z + q.h, v[i].h, 0.11)));
  ok('thin backs behind every column; boards stop in front of them', named(B, /^뒤판$/).length === 4 && named(B, /^뒤판$/).every((q) => q.y === 295.2 && q.d === 4.8) && named(B, /^선반$/).every((q) => q.d === 295.2));
  ok('nothing collides', clash(B).length === 0, clash(B).join(','));
  const left = D.build(pre('stairshelf', 2)), lv = named(left, /^세로판$/).sort((p, q) => p.x - q.x);
  ok('the other hand: tallest at the left, open back, full depth', lv[0].h === 2100 && lv[lv.length - 1].h < 400 && named(left, /^뒤판$/).length === 0 && named(left, /^선반$/).every((q) => q.d === 300) && left.info[0][1] === '21칸' && clash(left).length === 0);
  ok('too many columns for the width says so', D.build(mk('stairshelf', { W: 700, cols: 8 })).parts.length === 0 && D.build(mk('stairshelf', { W: 700, cols: 8 })).info[0][0] === '치수');
  ok('the cut list groups equal boards', b.panels.some((r) => r.n === '선반' && r.q === 6) && b.panels.some((r) => r.n === '세로판' && r.l === 1600 && r.q === 2) && b.bars.length === 0);
}

/* ── A자 선반 ── */
{
  const el = pre('ashelf', 0), B = D.build(el), b = D.bom(el), legs = named(B, /^다리/), shelves = named(B, /^선반$/).sort((p, q) => p.z - q.z), cap = named(B, /^윗선반$/)[0];
  ok('four legs leaning together front to back', legs.length === 4 && legs.every((q) => q.s === 'bar' && q.a[0] === q.b[0] && Math.abs(q.a[1] - q.b[1]) > 100) && B.size.w === 900 && B.size.h === 1500 && near(B.size.d, 500, 1) && B.min.every((x) => Math.abs(x) < 0.05));
  const gapAt = (z) => { const f = legs.filter((q) => q.a[1] < 250)[0], k = legs.filter((q) => q.a[1] > 250)[0], at = (q) => q.a[1] + ((q.b[1] - q.a[1]) * (z - q.a[2])) / (q.b[2] - q.a[2]); return [at(f), at(k)]; };
  ok('they are mirror images about the middle', near(gapAt(0)[0] + gapAt(0)[1], gapAt(1400)[0] + gapAt(1400)[1], 0.2) && gapAt(1400)[1] - gapAt(1400)[0] < gapAt(100)[1] - gapAt(100)[0] - 200);
  ok('three shelves below a cap, shallower as they go up', shelves.length === 3 && shelves[0].d > shelves[1].d + 60 && shelves[1].d > shelves[2].d + 60 && !!cap && cap.z + cap.h === 1500 && cap.d === 230 && shelves.every((q) => q.w === 900 && q.x === 0));
  ok('each shelf fits between the legs at its top face', shelves.every((q) => { const [f, k] = gapAt(q.z + q.h); return q.y >= f + 22 && q.y + q.d <= k - 22; }));
  const rails = named(B, /^가로대 \(선반 받침\)$/);
  ok('two rails carry every shelf, one in each end frame', rails.length === 6 && shelves.every((s) => rails.filter((r) => near(r.z + r.h, s.z, 0.11)).length === 2) && rails.every((r) => r.x === 0 || r.x === 900 - 45));
  ok('legs are cut to the angle; rails are listed by length', b.bars.some((r) => /^다리/.test(r.n) && r.q === 4 && r.slant) && b.bars.filter((r) => /선반 받침/.test(r.n)).length === 3 && b.bars.filter((r) => /선반 받침/.test(r.n)).every((r) => r.q === 2));
  ok('shelves do not run into rails or each other', clash(B).length === 0, clash(B).join(','));
  const stand = D.build(pre('ashelf', 1));
  ok('a small plant stand keeps the same build', named(stand, /^선반$/).length === 2 && stand.size.h === 1000 && named(stand, /^다리/).length === 4);
}

/* ── ㄱ자 책상 ── */
{
  const KT = D.KINDS.table, el = pre('table', 12), B = D.build(el), b = D.bom(el), tops = named(B, /^상판/), legs = named(B, /^다리$/);
  ok('the corner desk is the thirteenth preset; older ones keep their place', KT.presets.length === 13 && /^ㄱ자/.test(KT.presets[12][0]) && /^콘솔/.test(KT.presets[11][0]) && KT.presets[0][0] === '책상 1200');
  ok('the top is two boards meeting in an L', tops.length === 2 && tops.every((q) => q.z === 696 && q.h === 24) && near(tops.reduce((t, q) => t + q.w * q.d, 0), 1600 * 600 + 600 * 800, 0.5) && B.size.w === 1600 && B.size.d === 1400 && B.size.h === 720);
  const inL = (x, y) => (y <= 600 && x >= 0 && x <= 1600) || (x <= 600 && y <= 1400 && y >= 0);
  ok('six legs under it, one at the inside corner', legs.length === 6 && legs.every((q) => inL(q.x, q.y) && inL(q.x + q.w, q.y + q.d) && q.h === 696) && legs.some((q) => q.x === 600 - 30 - 40 && q.y === 600 - 30 - 40));
  ok('six rails follow the outer and inner edges', named(B, /^가로대/).length === 6 && named(B, /^가로대/).every((q) => inL(q.x + q.w / 2, q.y + q.d / 2) && q.z + q.h === 696) && clash(B).length === 0);
  ok('hardware includes the joint between the two boards', b.hw.some((h) => /상판 이음/.test(h.n) && h.q === 2) && b.hw.some((h) => /다리 캡/.test(h.n) && h.q === 6));
  const x = D.build(mk('table', { ...KT.presets[12][1], legs: 'x' })), tp = D.build(mk('table', { ...KT.presets[12][1], legs: 'taper', leg: 'wood45', taper: 60 }));
  ok('leg styles that cannot stand under an L fall back to upright legs; taper works', named(x, /^다리$/).length === 6 && named(x, /^다리$/).every((q) => q.s === 'box') && named(tp, /^다리$/).length === 6 && named(tp, /^다리$/).every((q) => q.s === 'bar' && q.tp === 0.6));
  const F = KT.fields, w = (k, q) => { const f = F.find((y) => y.k === k); return !f.when || !!f.when(q); };
  ok('fields: wing sizes only for the L, no drawers or splay there', w('W2', { shape: 'ell' }) && w('D2', { shape: 'ell' }) && !w('W2', { shape: 'rect' }) && !w('drawers', { shape: 'ell' }) && !w('splay', { shape: 'ell', legs: 'splay' }) && w('splay', { shape: 'rect', legs: 'splay' }) && w('apron', { shape: 'ell', legs: 'x' }));
  ok('no rails when unticked', named(D.build(mk('table', { ...KT.presets[12][1], apron: false })), /^가로대/).length === 0);
}
T.done();
