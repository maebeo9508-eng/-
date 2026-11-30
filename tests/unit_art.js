// 아트월·게이트: 틀(샛기둥·킹스터드·헤더·크리플·가로대), 바탕판, 구역 마감(살·타일·몰딩·패널)과 개구부 따내기, 수량
const { load, suite } = require('./lib/harness');
const { D, DD } = load();
const T = suite('unit_art');
const { ok, near } = T;
const K = D.KINDS.artwall, AW = D.artwall;
const mk = (p) => ({ kind: 'artwall', name: '시험', p: { ...K.defaults, ...p }, parts: [] });
const named = (B, re) => B.parts.filter((q) => re.test(q.n));
const fin = (el, re) => D.bom(el).fin.find((x) => re.test(x.n));
const overlap = (a, b) => a.x < b.x + b.w - 0.5 && a.x + a.w > b.x + 0.5 && a.z < b.z + b.h - 0.5 && a.z + a.h > b.z + 0.5;

/* ── 자르기 도구 ── */
{
  const sq = [[0, 0], [100, 0], [100, 100], [0, 100]];
  ok('clipHalf keeps the inside half', near(D.polyArea(AW.clipHalf(sq, 1, 0, 40)), 4000, 0.01) && near(D.polyArea(AW.clipHalf(sq, 1, 1, 100)), 5000, 0.01));
  const hole = { x0: 30, x1: 70, z0: 20, z1: 60, top: [[30, 60], [70, 60]] };
  const left = AW.subtract(sq, hole);
  ok('subtracting a rectangle leaves four convex pieces with the right area', left.length === 4 && near(left.reduce((t, P) => t + D.polyArea(P), 0), 10000 - 1600, 0.01));
  const arch = { x0: 30, x1: 70, z0: 0, z1: 60, top: [[30, 40], [40, 55], [50, 60], [60, 55], [70, 40]] };
  const a2 = AW.subtract(sq, arch), cut = 40 * 40 + 2 * ((40 + 55) / 2) * 10 + 2 * ((55 + 60) / 2) * 10 - 40 * 40; // 개구부 넓이 = 윗선 아래
  ok('an arched opening from the floor is cut along its top line', near(a2.reduce((t, P) => t + D.polyArea(P), 0), 10000 - (2 * ((40 + 55) / 2) * 10 + 2 * ((55 + 60) / 2) * 10), 0.01) && a2.every((P) => P.length >= 3), `${a2.length} ${cut}`);
  ok('a far-away opening changes nothing', AW.subtract(sq, { x0: 200, x1: 300, z0: 0, z1: 50, top: [[200, 50], [300, 50]] }).length === 1);
}

/* ── 기본 벽: 틀과 바탕판 ── */
{
  const el = mk({ W: 3600, H: 2400, T: 45, base: 0 }), B = D.build(el), b = D.bom(el);
  const studs = named(B, /^샛기둥$/), xs = [...new Set(studs.map((q) => q.x))].sort((a, c) => a - c);
  ok('a thin wall has one row of studs, every 450 plus the end and the sheet joints', studs.length === xs.length && xs[0] === 0 && xs[xs.length - 1] === 3570 && xs.includes(450) && xs.includes(1205) && xs.includes(2425) && studs.every((q) => q.h === 2340 && q.z === 30), JSON.stringify(xs));
  ok('studs never overlap each other', xs.every((x, i) => !i || x - xs[i - 1] >= 27));
  ok('bottom and top plates run the full length', named(B, /밑깔도리/).length === 1 && named(B, /밑깔도리/)[0].w === 3600 && named(B, /윗깔도리/)[0].z === 2370);
  const nog = named(B, /가로대/);
  ok('one row of noggins at mid height between the studs', nog.length === xs.length - 1 && nog.every((q) => near(q.z, 1185, 1) && q.w > 20));
  const cov = named(B, /^바탕판$/);
  ok('three substrate sheets of 1200 × 2400, kept out of the drawing but in the cut list', cov.length === 3 && cov.every((q) => q.w === 1200 && q.h === 2400 && q.ghost) && b.sheets.some((s) => /합판 9T/.test(s.mat) && s.count === 3));
  ok('the wall face is drawn instead (soft colour) with one outline', B.parts.some((q) => q.n === '벽면' && q.soft && q.hd && q.d === 9) && B.parts.filter((q) => q.wire).length === 1);
  ok('overall size is the wall itself: one row of 30 studs + 9 board = 39 deep, and the note says so', B.size.w === 3600 && B.size.h === 2400 && B.size.d === 39 && /틀 한 줄이라 넣은 두께 45보다 얇음/.test(B.info[0][2]) && !/얇음/.test(D.build(mk({ T: 39 })).info[0][2]));
  ok('thick walls get a front and a back row tied together', named(D.build(mk({ T: 150 })), /연결대/).length > 6 && named(D.build(mk({ T: 150 })), /^샛기둥$/).length === 2 * named(D.build(mk({ T: 45 })), /^샛기둥$/).length);
  ok('paint area = wall area', near(fin(el, /퍼티·도장/).q, 8.64, 0.01));
  ok('the old 3D depth order flag is set for layered walls', B.depthSort === 'y');
}

/* ── 개구부: 킹스터드·트리머·헤더·창대·크리플 ── */
{
  const el = mk({ W: 3600, T: 150, zones: [{ t: 'paint', w: 0 }], ops: [{ t: 'pass', w: 1200, h: 2100, s: 0, x: 600, head: 'flat' }, { t: 'niche', w: 600, h: 900, s: 900, x: 2400, head: 'flat', n: 2 }] });
  const B = D.build(el), front = (q) => q.y === 9;
  const kings = named(B, /킹스터드/).filter(front).map((q) => q.x).sort((a, c) => a - c);
  ok('king studs stand outside the trimmers of the passage and beside the niche', JSON.stringify(kings) === JSON.stringify([531, 1839, 2361, 3009]), JSON.stringify(kings));
  const trims = named(B, /트리머/).filter(front);
  ok('trimmers carry the header at both sides of the passage', trims.length === 2 && trims.map((q) => q.x).sort((a, c) => a - c).join() === '561,1809' && trims.every((q) => near(q.z + q.h, 2109, 1)), JSON.stringify(trims.map((q) => [q.x, q.z, q.h])));
  const heads = named(B, /^헤더/).filter(front);
  ok('a 1200 passage gets a doubled header, the niche a single one', heads.filter((q) => q.x === 591).length === 2 && heads.filter((q) => q.x === 2391).length === 1 && heads.every((q) => q.h === 30));
  ok('the niche has a sill and cripples above and below', named(B, /창대/).filter(front).length === 1 && named(B, /크리플/).filter(front).some((q) => q.z + q.h <= 870) && named(B, /크리플/).filter(front).some((q) => q.z >= 1830));
  const holes = [{ x: 591, w: 1218, z: 0, h: 2109 }, { x: 2391, w: 618, z: 891, h: 918 }];
  const frame = B.parts.filter((q) => q.role === 'bar' && !/헤더|창대|트리머|킹스터드|연결대/.test(q.n));
  ok('no stud, plate or noggin crosses an opening', frame.every((q) => !holes.some((hh) => overlap(q, hh))), JSON.stringify(frame.filter((q) => holes.some((hh) => overlap(q, hh))).map((q) => [q.n, q.x, q.z, q.w, q.h]).slice(0, 3)));
  ok('the bottom plate stops at the passage', named(B, /밑깔도리/).filter(front).length === 2);
  const cov = named(B, /^바탕판$/);
  ok('substrate boards leave both openings clear', cov.every((q) => !overlap(q, { x: 600, w: 1200, z: 0, h: 2100 }) && !overlap(q, { x: 2400, w: 600, z: 900, h: 900 })));
  ok('niche lining: sides, top, bottom, back and two shelves', named(B, /니치 옆판/).length === 2 && named(B, /니치 위판/).length === 1 && named(B, /니치 바닥판/).length === 1 && named(B, /니치 뒤판/).length === 1 && named(B, /니치 선반/).length === 2);
  ok('niche shelves are evenly spaced inside it', (() => { const s = named(B, /니치 선반/).map((q) => q.z).sort((a, c) => a - c); return s[0] > 900 && s[1] < 1800 && near(s[0] - 900, 1800 - 24 - s[1], 25); })());
  ok('openings are labelled on the front view', (B.labels || []).map((l) => l.text).join() === '통로 1200,니치 600');
  ok('arched niche adds bent plywood and ribs', (() => { const B2 = D.build(mk({ T: 250, ops: [{ t: 'niche', w: 700, h: 1700, s: 300, head: 'round', n: 3 }] })); return named(B2, /아치 안쪽/).length === 1 && named(B2, /아치 리브/).length === 2 && named(B2, /니치 위판/).length === 0; })());
  ok('openings without a position are spread evenly; overlapping ones are dropped with a note', (() => { const B3 = D.build(mk({ ops: [{ t: 'niche', w: 600, h: 600, s: 900 }, { t: 'niche', w: 600, h: 600, s: 900 }] })); const B4 = D.build(mk({ ops: [{ t: 'niche', w: 600, h: 600, s: 900, x: 500 }, { t: 'tv', w: 1500, h: 900, s: 800, x: 700 }] })); return B3.labels.length === 2 && named(B3, /니치 옆판/).some((q) => near(q.x + q.w, 800, 1)) && B4.labels.length === 1 && B4.info.some((r) => /겹치는/.test(r[2])); })());
}

/* ── 구역 마감 ── */
{
  // 템바: 살 폭 30 · 사이 20 → 900 구역에 18개, 니치를 지나는 살은 위아래로 잘림
  const el = mk({ T: 150, base: 0, zones: [{ t: 'slat', w: 900, a: 30, b: 20, c: 'oak' }, { t: 'paint', w: 0 }], ops: [{ t: 'niche', w: 300, h: 600, s: 900, x: 300, head: 'flat' }] }), B = D.build(el);
  const slats = named(B, /템바 살/);
  ok('slats: 18 positions in a 900 zone, split around the niche', fin(el, /템바 살 30×20/).q === 18 && slats.length === 18 + 6 && slats.every((q) => q.role === 'fix' && q.d === 20 && q.y === -20 && q.w === 30), `${slats.length}`);
  ok('no slat covers the niche', slats.every((q) => !overlap(q, { x: 300, w: 300, z: 900, h: 600 })));
  ok('slats stay inside their zone', slats.every((q) => q.x >= 0 && q.x + q.w <= 900.5));
  ok('slat total length is reported', /모두 [\d.]+m/.test(fin(el, /템바 살/).note));
  // 비스듬한 경계: 살이 사선으로 잘려 다각형이 됨
  const B2 = D.build(mk({ T: 45, base: 0, zones: [{ t: 'slat', w: 2000, a: 30, b: 20, lean: -700 }, { t: 'paint', w: 0 }] }));
  ok('a slanted boundary cuts slats at an angle (polygons) and shortens them', named(B2, /템바 살/).some((q) => q.s === 'poly') && named(B2, /템바 살/).some((q) => q.h < 2000) && named(B2, /템바 살/).every((q) => q.x + q.w <= 2000.5));
  // 타일
  const t1 = mk({ T: 45, base: 0, zones: [{ t: 'tile', w: 0, a: 600, b: 600 }] }), n1 = fin(t1, /^타일 600×600/);
  ok('square tiles: 6 × 4 whole tiles on 3600 × 2400 (with 3 mm joints the last column and row are cut), 10% spare', n1 && n1.u === '장' && n1.q === Math.ceil(24 * 1.1) && /24장/.test(n1.note), JSON.stringify(n1));
  ok('tile adhesive is counted by area', near(fin(t1, /타일 본드/).q, 8.5, 0.2));
  const br = D.build(mk({ T: 45, base: 0, zones: [{ t: 'brick', w: 0, a: 200, b: 60 }] }));
  ok('brick tiles are laid with a half offset on alternate rows', (() => { const r0 = named(br, /브릭 타일/).filter((q) => q.z === 0).map((q) => q.x).sort((a, c) => a - c), r1 = named(br, /브릭 타일/).filter((q) => near(q.z, 63, 0.1)).map((q) => q.x).sort((a, c) => a - c); return r0[1] === 203 && near(r1[1], 101.5, 0.1); })());
  const hx = mk({ W: 3000, T: 45, zones: [{ t: 'hex', w: 1300, a: 200, edge: 'right', c: 'gray' }, { t: 'paint', w: 0 }] }), Bh = D.build(hx), full = mk({ W: 3000, T: 45, zones: [{ t: 'hex', w: 1300, a: 200, edge: 'full' }, { t: 'paint', w: 0 }] });
  const hexes = named(Bh, /육각 타일/);
  ok('hexagon tiles are six-sided pieces in a few tones', hexes.some((q) => q.s === 'poly' && q.pts.length === 6) && new Set(hexes.map((q) => q.c)).size === 3);
  ok('a scattering edge drops tiles toward that side and lets a few spill past the zone', fin(hx, /육각 타일/).q < fin(full, /육각 타일/).q && hexes.some((q) => q.x + q.w > 1300) && named(D.build(full), /육각 타일/).every((q) => q.x + q.w <= 1300.5));
  ok('the same wall always scatters the same way', JSON.stringify(D.build(hx).parts.length) === JSON.stringify(D.build(mk(hx.p)).parts.length));
  // 웨인스코팅
  const wn = mk({ W: 3000, T: 45, zones: [{ t: 'wains', w: 0, c: 'ivory' }], crown: 60 }), Bw = D.build(wn), mold = named(Bw, /웨인스코팅 몰딩/);
  ok('full wainscot: four frames of four strips', mold.length === 16 && fin(wn, /웨인스코팅 몰딩/).u === 'm' && fin(wn, /웨인스코팅 몰딩/).q > 20);
  ok('base and crown mouldings are counted by length', near(fin(wn, /걸레받이/).q, 3.2, 0.11) && near(fin(wn, /천장 몰딩/).q, 3.2, 0.11));
  const dd = mk({ T: 45, zones: [{ t: 'brick', w: 0, a: 200, b: 60, dado: 900 }], dadoFin: 'dgray', base: 100 }), Bd = D.build(dd);
  ok('a dado puts wainscot below 900 with a rail, and the chosen finish above', named(Bd, /허리 몰딩/).length >= 1 && named(Bd, /웨인스코팅 몰딩/).every((q) => q.z + q.h <= 900) && named(Bd, /브릭 타일/).every((q) => q.z >= 950 - 0.5) && /다크 그레이/.test(fin(dd, /퍼티·도장/).n));
  ok('frames step around a niche', (() => { const Bn = D.build(mk({ W: 3000, T: 150, zones: [{ t: 'wains', w: 0 }], ops: [{ t: 'niche', w: 600, h: 700, s: 900, x: 1200 }] })); return named(Bn, /웨인스코팅 몰딩/).every((q) => !overlap(q, { x: 1200, w: 600, z: 900, h: 700 })); })());
  // 큰 패널: 재단하는 판
  const pn = mk({ T: 45, base: 0, zones: [{ t: 'panel', w: 0, a: 600, c: 'oak' }] }), bp = D.bom(pn);
  ok('big panels are real cut boards with 5 mm joints', bp.panels.some((r) => r.n === '마감 패널' && r.q === 6 && near(r.w, (3600 - 25) / 6, 0.2) && /오크/.test(r.mat)), JSON.stringify(bp.panels.filter((r) => r.n === '마감 패널')));
  // 루바·선반
  const lv = mk({ T: 45, base: 0, zones: [{ t: 'board', w: 0, a: 110, c: 'maple' }], ops: [{ t: 'shelf', w: 1000, s: 1300, n: 2, x: 300, dp: 220 }] }), Bl = D.build(lv);
  ok('tongue-and-groove boards are counted by area; floating shelves stick out in front', fin(lv, /루바 12T × 110/).u === '㎡' && named(Bl, /무지주 선반/).length === 2 && named(Bl, /무지주 선반/).every((q) => q.y === -220 && q.d === 220) && named(Bl, /선반 받침목/).length >= 4 && D.bom(lv).hw.some((h) => /무지주 선반 브래킷/.test(h.n) && h.q === 6));
  ok('boards are cut where a shelf goes through', named(Bl, /루바 널/).every((q) => !named(Bl, /무지주 선반/).some((s2) => overlap(q, s2))));
  // 간접조명
  const ld = mk({ ledWall: 'around', ledType: 'cob24', ledK: '3000' }), bl = D.bom(ld);
  ok('cove lighting all round: four runs and their lips', bl.lite && bl.lite.lines.length > 0 && named(D.build(ld), /간접조명 턱/).length === 4);
  ok('too many pieces are capped with a note instead of freezing', (() => { const Bc = D.build(mk({ W: 12000, H: 5000, T: 45, zones: [{ t: 'tile', w: 0, a: 40, b: 30 }] })); return Bc.parts.length < 4600 && Bc.info.some((r) => /일부만/.test(r[2])); })());
}

/* ── 게이트 ── */
{
  const G = D.KINDS.gate, el = { kind: 'gate', name: '게이트', p: { ...G.defaults }, parts: [] }, B = D.build(el), b = D.bom(el);
  ok('gate: two boxed columns and a beam, 3000 × 400 × 2400', B.size.w === 3000 && B.size.d === 412 && B.size.h === 2400 && named(B, /기둥 앞판/).length === 2 && named(B, /보 앞판/).length === 1 && named(B, /보 밑판/).length === 1);
  ok('columns are capped, mouldings framed on the front only', named(B, /기둥 윗판/).length === 2 && named(B, /장식 몰딩/).length === 8 && named(B, /장식 몰딩/).every((q) => q.y === -12));
  ok('veneer area and moulding length are counted', b.fin.some((x) => /겉 마감/.test(x.n) && x.u === '㎡' && x.q > 10) && b.fin.some((x) => /장식 몰딩/.test(x.n) && x.u === 'm'));
  const c2 = { kind: 'gate', name: 'g', p: { ...G.defaults, ...G.presets[1][1] }, parts: [] }, B2 = D.build(c2);
  ok('gate with a counter: top board, front and back panels, LED under the beam', named(B2, /카운터 상판/).length === 1 && named(B2, /카운터 앞판/).length === 1 && B2.parts.some((q) => q.role === 'lite') && B2.labels[0].text === '카운터 2900');
  ok('open top leaves the caps off', named(D.build({ kind: 'gate', name: 'g', p: { ...G.defaults, top: 'open' }, parts: [] }), /윗판/).length === 0);
}

/* ── 그림 ── */
{
  const el = mk(K.presets[0][1]), L = DD.layout(el), front = DD.orthoShapes(L, 'front'), iso = DD.isoFaces(L);
  ok('front view never draws the hidden substrate boards', front.every((s2) => !s2.q.ghost) && front.some((s2) => s2.soft) && front.filter((s2) => s2.outline).length === 1);
  ok('the wall outline is drawn after the coloured faces and before the slats', (() => { const i = front.findIndex((s2) => s2.outline), lastSoft = front.map((s2) => !!s2.soft).lastIndexOf(true), firstSlat = front.findIndex((s2) => /템바/.test(s2.q.n)); return lastSoft < i && i < firstSlat; })());
  ok('isometric faces go back layer first', (() => { const ys = iso.map((f) => Math.min(...D.corners(f.q).map((c) => c[1]))); return ys.every((y, i) => !i || y <= ys[i - 1] + 1e-6); })());
  ok('3D boxes skip the hidden boards and the outline', D.toBoxes(D.build(el).parts).length === D.build(el).parts.reduce((t, q) => t + (q.ghost || q.wire ? 0 : D.hexes(q).length), 0));
  ok('every preset has a finish list and no warnings', K.presets.every(([, p]) => { const e = mk(p), B = D.build(e); return D.bom(e).fin.length >= 1 && !B.info.some((r) => r[0] === '알림'); }));
}
T.done();
