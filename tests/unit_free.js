// 3.13: 어느 방향으로든 돌리기(rm), 90°씩은 축 바꾸기, 뒤집기, 다각형의 둥근 꼭짓점(rv)·휜 변(bw)
const { load, suite } = require('./lib/harness');
const { D } = load();
const T = suite('unit_free');
const { ok, near } = T;
/** 고친 값을 합침 (undefined는 지움 — 화면의 update와 같게) */
const ap = (q, patch) => { const o = { ...q, ...patch }; Object.keys(o).forEach((k) => { if (o[k] === undefined) delete o[k]; }); return o; };
const cen = (q) => [q.x + q.w / 2, q.y + q.d / 2, q.z + q.h / 2];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const avg = (P) => [0, 1, 2].map((k) => P.reduce((s, p) => s + p[k], 0) / P.length);
const near3 = (a, b, tol = 0.05) => [0, 1, 2].every((k) => Math.abs(a[k] - b[k]) <= tol);
const shelf = { id: 'sh', s: 'box', n: '선반', m: 'ply18', x: 0, y: 0, z: 300, w: 600, d: 250, h: 18 };
const free = (parts) => ({ kind: 'free', name: '시험', p: {}, parts });

/* ── 회전 행렬 기초 ── */
{
  ok('planeRot gives a proper rotation; a mirror is not one', D.isRot(D.planeRot('y', 30)) && D.isRot(D.planeRot('z', -73)) && !D.isRot([1, 0, 0, 0, 1, 0, 0, 0, -1]) && !D.isRot([1, 0, 0, 0, 2, 0, 0, 0, 1]));
  ok('front view: +30 turns X toward Z (counter-clockwise on screen)', near3(D.apply3(D.planeRot('y', 30), [1, 0, 0]), [Math.cos(Math.PI / 6), 0, 0.5], 1e-9));
  ok('top view: +90 turns X into Y', near3(D.apply3(D.planeRot('z', 90), [1, 0, 0]), [0, 1, 0], 1e-9));
  const one = D.asSingle(D.planeRot('z', 45)), two = D.asSingle(D.mul3(D.planeRot('y', 30), D.planeRot('z', 45)));
  ok('asSingle: one axis → { ra, rd }, none → null, two → false', one && one.ra === 'z' && one.rd === 45 && D.asSingle([1, 0, 0, 0, 1, 0, 0, 0, 1]) === null && two === false);
  const P = D.signedPerm(D.planeRot('z', 90));
  ok('signedPerm reads a quarter turn as an axis swap, other angles as none', P && P.p.join() === '1,0,2' && P.sg.join() === '1,-1,1' && D.signedPerm(D.planeRot('z', 30)) === null);
}

/* ── 상자 돌리기 ── */
{
  let q = ap(shelf, D.rotateBy(shelf, 'y', 30));
  ok('one axis on a box stays a simple tilt (ra·rd), no matrix', q.ra === 'y' && q.rd === 30 && !q.rm && q.w === 600 && q.h === 18);
  const q90 = ap(q, D.rotateBy(q, 'y', 60));
  ok('reaching 90° swaps the sizes instead of tilting, centre kept', !q90.ra && !q90.rm && q90.w === 18 && q90.h === 600 && q90.d === 250 && near3(cen(q90), cen(shelf)));
  q = ap(q, D.rotateBy(q, 'z', 45));
  ok('a second axis makes a rotation matrix (cut sizes kept)', D.rotated(q) && D.isRot(q.rm) && !q.ra && !q.rd && q.w === 600 && q.d === 250 && q.h === 18 && D.turned(q));
  const C = D.corners(q);
  ok('rotated corners keep the centre and the board’s edge lengths', near3(avg(C), cen(shelf), 0.01) && near(dist(C[0], C[1]), 600, 0.01) && near(dist(C[0], C[3]), 250, 0.01) && near(dist(C[0], C[4]), 18, 0.01));
  ok('both axes show in the corners (it leans and turns)', Math.max(...C.map((c) => c[1])) - Math.min(...C.map((c) => c[1])) > 300 && Math.max(...C.map((c) => c[2])) - Math.min(...C.map((c) => c[2])) > 250);
  const back = ap(ap(q, D.rotateBy(q, 'z', -45)), {});
  const flat = ap(back, D.rotateBy(back, 'y', -30));
  ok('turning back the same way returns a plain board in its place', !D.turned(flat) && flat.w === 600 && flat.d === 250 && flat.h === 18 && near3(cen(flat), cen(shelf)));
  ok('a whole turn is nothing', Object.keys(D.rotateBy(shelf, 'x', 0)).length === 0);
  const H = D.hexes(q);
  ok('hexes of a rotated board are its rotated corners', H.length === 1 && H[0].every((p, i) => near3(p, C[i], 1e-6)));
  const F = D.solidFaces(q);
  ok('six outward faces with unit normals', F.length === 6 && F.every((f) => near(Math.hypot(...f.n), 1, 1e-6)) && F.every((f) => { const m = avg(f.pts), c = cen(shelf); return (m[0] - c[0]) * f.n[0] + (m[1] - c[1]) * f.n[1] + (m[2] - c[2]) * f.n[2] > 0; }));
}

/* ── 막대·둥근 판·다각형 ── */
{
  const bar = { id: 'b', s: 'bar', n: '각재', m: 'sq50', a: [0, 0, 0], b: [1000, 0, 0] }, nb = D.rotateBy(bar, 'y', 90);
  ok('a bar turns its two ends about the middle', near3(nb.a, [500, 0, -500], 0.1) && near3(nb.b, [500, 0, 500], 0.1) && !nb.rm);
  const rnd = { id: 'r', s: 'rnd', n: '원판', m: 'ply18', x: 0, y: 0, z: 0, w: 600, d: 600, h: 18, ax: 'z', full: true, r: 0 }, r90 = ap(rnd, D.rotateBy(rnd, 'x', 90));
  ok('a round top stood up by 90° changes its round face (z → y), no matrix', r90.ax === 'y' && r90.w === 600 && r90.d === 18 && r90.h === 600 && !r90.rm);
  const r30 = ap(rnd, D.rotateBy(rnd, 'x', 30));
  ok('at 30° it keeps a matrix', D.rotated(r30) && r30.ax === 'z');
  const tri = { id: 't', s: 'poly', n: '세모 판', m: 'ply18', x: 0, y: 0, z: 0, w: 600, d: 18, h: 300, pts: [[0, 0], [600, 0], [300, 300]], pg: true };
  const t90 = ap(tri, D.rotateBy(tri, 'y', 90));
  ok('a polygon turned in its own face moves its points (no matrix)', !t90.rm && t90.w === 300 && t90.h === 600 && t90.pts.length === 3 && near3(cen(t90), cen(tri), 0.6));
  const tz = ap(tri, D.rotateBy(tri, 'z', 90));
  ok('turned 90° out of its face it moves to the side face (ax x)', tz.ax === 'x' && !tz.rm && tz.w === 18 && tz.d === 600 && tz.h === 300 && tz.pts.length === 3);
  const t30 = ap(tri, D.rotateBy(tri, 'z', 30));
  ok('at 30° out of its face it keeps a matrix and its outline', D.rotated(t30) && t30.pts.length === 3 && t30.w === 600);
  const sf = D.solidFaces(t30);
  ok('its solid: two caps and three sides', sf.length === 5);
}

/* ── 뒤집기 ── */
{
  const tri = { id: 't', s: 'poly', n: '세모', m: 'ply18', x: 0, y: 0, z: 0, w: 600, d: 18, h: 300, pts: [[0, 0], [600, 0], [100, 300]], bw: [-50, 0, 0] };
  const f = ap(tri, D.flipBy(tri, 'front', 'h'));
  ok('flipping a polygon left–right mirrors its points and its edge bends (the bulge stays below)', f.pts.some((p) => p[0] === 500 && p[1] === f.h) && f.bw.join() === '50,0,0' && f.z < -40 && f.z > -51, JSON.stringify(f));
  ok('flipping a plain board does nothing; through its thickness either', Object.keys(D.flipBy(shelf, 'front', 'h')).length === 0 && Object.keys(D.flipBy(tri, 'top', 'v')).length === 0);
  const tilt = ap(shelf, { ra: 'y', rd: 30 }), ft = D.flipBy(tilt, 'front', 'h');
  ok('flipping a tilted board mirrors the tilt', ft.ra === 'y' && ft.rd === -30);
  const bar = { id: 'b', s: 'bar', n: '각재', m: 'sq50', a: [0, 0, 0], b: [1000, 0, 400] }, fb = D.flipBy(bar, 'front', 'v');
  ok('a bar flips its ends', fb.a[2] === 400 && fb.b[2] === 0);
}

/* ── 둥근 꼭짓점 · 휜 변 ── */
{
  const sq = [[0, 0], [1000, 0], [1000, 1000], [0, 1000]];
  const O = D.expandOutline(sq, [100, 0, 0, 0], null);
  ok('a rounded corner replaces the vertex with an arc that stays inside', O.length > 6 && O.every((p) => p[0] >= -1e-6 && p[1] >= -1e-6 && p[0] <= 1000 && p[1] <= 1000) && !O.some((p) => p[0] === 0 && p[1] === 0));
  ok('the arc meets both edges 100 away from the corner', O.some((p) => near(p[0], 0, 1e-6) && near(p[1], 100, 1e-6)) && O.some((p) => near(p[0], 100, 1e-6) && near(p[1], 0, 1e-6)));
  const big = D.expandOutline(sq, [5000, 0, 0, 0], null), dmin = Math.min(...big.map((p) => Math.hypot(p[0] - 500, p[1] - 500)));
  ok('a radius too big is cut to half the shorter edge', big.some((p) => near(p[0], 500, 1e-6) && near(p[1], 0, 1e-6)) && near(dmin, 0, 1e-6) === false);
  const bulge = D.expandOutline(sq, null, [-200, 0, 0, 0]), lowY = Math.min(...bulge.map((p) => p[1]));
  ok('a negative bend on a counter-clockwise outline bulges outward', near(lowY, -200, 0.5));
  ok('curvy: only real values count', D.curvy({ rv: [0, 0, 0] }) === false && D.curvy({ bw: [0.01, 0] }) === false && D.curvy({ rv: [0, 5] }) === true && D.curvy({ bw: [0, -3] }) === true);
  const P = D.polyOn('y', '판', 'ply18', sq, 0, 18, { bw: [-200, 0, 0, 0] });
  ok('the bounding box grows to hold the bulge; points stay control points', P.z === -200 && P.h === 1200 && P.w === 1000 && P.pts.length === 4 && P.pts[0][1] === 200);
  const o2 = D.outline2(P);
  ok('outline2 draws the curve', o2.length > 8 && near(Math.min(...o2.map((p) => p[1])), -200, 0.5));
}

/* ── 저장·정리 · 부재표 ── */
{
  const rm = D.mul3(D.planeRot('y', 30), D.planeRot('z', 45));
  const B = D.build(free([
    { ...shelf, rm },
    { ...shelf, id: 'i', rm: [1, 0, 0, 0, 1, 0, 0, 0, 1] },
    { ...shelf, id: 'm', rm: [1, 0, 0, 0, 1, 0, 0, 0, -1], ra: 'y', rd: 20 },
    { ...shelf, id: 'dv', rm, mv: 'dl' },
    { id: 'c', s: 'poly', n: '곡선 판', m: 'ply18', x: 0, y: 0, z: 0, w: 1000, d: 18, h: 1000, pts: [[0, 0], [1000, 0], [1000, 1000], [0, 1000]], rv: [0, 100, 0, 0], bw: [0, 0, -100, 0], pg: true },
    { id: 'bad', s: 'poly', n: '짝 안 맞음', m: 'ply18', x: 0, y: 0, z: 0, w: 500, d: 18, h: 500, pts: [[0, 0], [500, 0], [500, 500]], rv: [10, 10], pg: true },
    { id: 'p', s: 'poly', n: '다각 판', m: 'ply18', x: 0, y: 0, z: 0, w: 500, d: 18, h: 500, pts: [[0, 0], [500, 0], [250, 500]], pg: true },
  ]));
  const g = (id) => B.parts.find((q) => q.id === id);
  ok('a real rotation matrix is kept', g('sh') && D.rotated(g('sh')) && g('sh').rm.every((v, i) => near(v, rm[i], 1e-6)));
  ok('an unturned matrix is dropped; a mirror matrix is dropped and the tilt stays', !g('i').rm && !D.turned(g('i')) && !g('m').rm && g('m').ra === 'y' && g('m').rd === 20);
  ok('a turned board does not open like a door', !g('dv').mv);
  ok('rounding and bends are kept; a list of the wrong length is dropped', g('c').rv.join() === '0,100,0,0' && g('c').bw.join() === '0,0,-100,0' && g('c').h === 1100 && !g('bad').rv);
  const b = D.bom(free([{ ...shelf, rm }, { id: 'c', s: 'poly', n: '곡선 판', m: 'ply18', x: 0, y: 0, z: 0, w: 1000, d: 18, h: 1000, pts: [[0, 0], [1000, 0], [1000, 1000], [0, 1000]], rv: [0, 100, 0, 0], pg: true }, { id: 'p', s: 'poly', n: '다각 판', m: 'ply18', x: 0, y: 0, z: 0, w: 500, d: 18, h: 500, pts: [[0, 0], [500, 0], [250, 500]], pg: true }]));
  const rs = b.panels.find((r) => r.n === '선반'), rc = b.panels.find((r) => r.n === '곡선 판'), rp = b.panels.find((r) => r.n === '다각 판');
  ok('cut list: a rotated board keeps its cut size and says it is turned', rs && rs.l === 600 && rs.w === 250 && rs.t === 18 && /두 방향으로 돌림/.test(rs.nt), JSON.stringify(rs));
  ok('cut list: a rounded polygon is cut along a curve, a plain one as a polygon', rc && rc.cut === 'curve' && rp && rp.cut === 'poly', JSON.stringify([rc && rc.cut, rp && rp.cut]));
  ok('the build size follows the rotated corners', B.size.h > 300 && B.min[2] < 300);
}

T.done();
