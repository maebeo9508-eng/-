// 설계 엔진의 새 모양: 기울인 상자(ra·rd), 다른 면의 다각형·띠(ax), 가늘어지는 막대(tp), 마감재 수량(fin), 부재표 비고(nt)
const { load, suite } = require('./lib/harness');
const { D, DD } = load();
const T = suite('unit_engine');
const { ok, near } = T;
const free = (parts, p = {}) => ({ id: 't', kind: 'free', name: '시험', p, parts });
const ext = (q, k) => { const c = D.corners(q); return [Math.min(...c.map((p) => p[k])), Math.max(...c.map((p) => p[k]))]; };
const vol = (h) => { // 육면체의 부호 있는 부피: 여섯 면(바깥을 보는 차례)의 삼각형으로 — 구석 차례가 상자와 같으면 +
  const F = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
  const tri = (a, b, c) => a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  return F.reduce((t, f) => t + tri(h[f[0]], h[f[1]], h[f[2]]) + tri(h[f[0]], h[f[2]], h[f[3]]), 0) / 6;
};

/* ── 기울인 상자 ── */
{
  const q = D.cleanPart({ id: 'a', s: 'box', n: '사선 선반', m: 'ply18', x: 0, y: 0, z: 0, w: 400, d: 200, h: 18, ra: 'y', rd: 45 }, 0);
  ok('a tilted board keeps its cut size and angle', q.w === 400 && q.d === 200 && q.h === 18 && q.ra === 'y' && q.rd === 45, JSON.stringify(q));
  const ex = ext(q, 0), ez = ext(q, 2), ey = ext(q, 1), half = (400 + 18) / 2 * Math.SQRT1_2;
  ok('rotating about Y leaves the depth alone', near(ey[0], 0) && near(ey[1], 200));
  ok('a 45° board spans (L + t)·cos45 both ways about its centre', near(ex[0], 200 - half, 0.5) && near(ex[1], 200 + half, 0.5) && near(ez[0], 9 - half, 0.5) && near(ez[1], 9 + half, 0.5), `${ex} ${ez}`);
  const c = D.corners(q);
  ok('positive angle lifts the right end (counter-clockwise in the front view)', c[1][2] > c[0][2] + 250 && c[1][0] > c[0][0], JSON.stringify(c.slice(0, 2)));
  ok('the rotated box is still a proper box (right handed, same volume)', near(vol(D.hexes(q)[0]), 400 * 200 * 18, 5));
  const el = free([q]), B = D.build(el);
  ok('overall size follows the rotated corners', near(B.size.w, 2 * half, 0.6) && near(B.size.h, 2 * half, 0.6) && near(B.size.d, 200), JSON.stringify(B.size));
  const row = D.bom(el).panels[0];
  ok('cut list keeps the true board size and notes the tilt', row.l === 400 && row.w === 200 && row.t === 18 && /기울여 붙임 45°/.test(row.nt), JSON.stringify(row));
  ok('CSV row carries the note', D.bomRows(el).some((r) => r[0] === '판재' && /기울여 붙임 45°/.test(r[7])));
  const L = DD.layout(el), front = DD.orthoShapes(L, 'front')[0].poly, top = DD.orthoShapes(L, 'top')[0].poly;
  ok('front view draws the tilted outline (4 corners, not the bounding square)', front.length === 4 && Math.abs(front[0][1] - front[1][1]) > 5, JSON.stringify(front));
  ok('top view draws a rectangle of the bounding width', top.length === 4 && near(Math.max(...top.map((p) => p[0])) - Math.min(...top.map((p) => p[0])), 2 * half, 0.6));
  ok('isometric view shows the faces turned toward the viewer', DD.isoFaces(DD.layout(free([{ ...q, rd: 30 }]))).length === 3 && DD.isoFaces(L).length >= 2);
  const x = D.cleanPart({ s: 'box', n: '등받이', m: 'ply18', x: 0, y: 0, z: 0, w: 400, d: 18, h: 300, ra: 'x', rd: -12 }, 0), cx = D.corners(x);
  ok('rotating about X tilts in the side view (top leans back for a negative angle)', near(ext(x, 0)[0], 0) && near(ext(x, 0)[1], 400) && cx[4][1] > cx[0][1] + 40, JSON.stringify([cx[0], cx[4]]));
  const z = D.cleanPart({ s: 'box', n: '모서리 판', m: 'ply18', x: 0, y: 0, z: 0, w: 600, d: 18, h: 700, ra: 'z', rd: 30 }, 0);
  ok('rotating about Z turns the plan (height unchanged)', near(ext(z, 2)[0], 0) && near(ext(z, 2)[1], 700) && ext(z, 1)[1] - ext(z, 1)[0] > 300);
  ok('angle is normalised to (−180, 180] and tiny angles are dropped', D.cleanPart({ s: 'box', m: 'ply18', w: 100, d: 100, h: 18, ra: 'y', rd: 405 }, 0).rd === 45 && D.cleanPart({ s: 'box', m: 'ply18', w: 100, d: 100, h: 18, ra: 'y', rd: 0.01 }, 0).rd === undefined && D.cleanPart({ s: 'box', m: 'ply18', w: 100, d: 100, h: 18, ra: 'q', rd: 30 }, 0).rd === undefined);
  ok('a tilted board cannot also be a door', D.cleanPart({ s: 'box', m: 'ply18', w: 400, d: 18, h: 600, ra: 'y', rd: 20, mv: 'dl' }, 0).mv === undefined && D.cleanPart({ s: 'box', m: 'ply18', w: 400, d: 18, h: 600, mv: 'dl' }, 0).mv === 'dl');
}

/* ── 다른 면의 다각형 (육각 상판, 사다리꼴 옆판) ── */
{
  const hex = Array.from({ length: 6 }, (_, i) => [300 + 300 * Math.cos((i * Math.PI) / 3), 260 + 300 * Math.sin((i * Math.PI) / 3)]);
  const top = D.polyOn('z', '육각 상판', 'ply18', hex, 700, 18, { pg: true });
  ok('a plan polygon is extruded upward', top.ax === 'z' && near(top.z, 700) && near(top.h, 18) && near(top.w, 600) && near(top.d, 519.6, 0.2), JSON.stringify(top));
  const c = D.cleanPart({ ...top, id: 'h' }, 0);
  ok('cleaning keeps the plane, outline and polygon flag', c.ax === 'z' && c.pts.length === 6 && c.pg === true && near(c.h, 18) && near(c.w, 600));
  const hs = D.hexes(c);
  ok('3D pieces are right-handed boxes spanning the thickness', hs.length >= 2 && hs.every((h) => vol(h) > 0 && near(Math.min(...h.map((p) => p[2])), 700) && near(Math.max(...h.map((p) => p[2])), 718)));
  ok('3D pieces add up to the hexagon area', near(hs.reduce((t, h) => t + vol(h), 0), D.polyArea(D.outline2(c)) * 18, 5));
  const el = free([c]), L = DD.layout(el);
  ok('top view shows the six-sided outline, front view its bounding box', DD.orthoShapes(L, 'top')[0].poly.length === 6 && DD.orthoShapes(L, 'front')[0].poly.length === 4);
  const iso = DD.isoFaces(L);
  ok('isometric view shows the top face and the near edges', iso.length >= 3 && iso.some((f) => f.poly.length === 6));
  const row = D.bom(el).panels[0];
  ok('cut list: bounding rectangle × sheet thickness, cut as a polygon', row.l === 600 && near(row.w, 519.6, 0.2) && row.t === 18 && row.cut === 'poly', JSON.stringify(row));
  ok('CSV says it is cut along the polygon', D.bomRows(el).some((r) => /다각형/.test(r[7])));
  const side = D.polyOn('x', '사다리꼴 옆판', 'ply18', [[0, 0], [400, 0], [400, 1800], [300, 1800]], 0, 18, { pg: true });
  ok('a side-view polygon is extruded along X', side.ax === 'x' && near(side.w, 18) && near(side.d, 400) && near(side.h, 1800), JSON.stringify(side));
  const L2 = DD.layout(free([{ ...side, id: 's' }]));
  ok('side view shows the trapezoid, front view a thin rectangle', DD.orthoShapes(L2, 'side')[0].poly.length === 4 && Math.abs(DD.orthoShapes(L2, 'side')[0].poly[3][0] - DD.orthoShapes(L2, 'side')[0].poly[0][0]) > 100 && DD.orthoShapes(L2, 'front')[0].poly.length === 4);
  ok('side polygon pieces are right-handed', D.hexes(side).every((h) => vol(h) > 0));
  ok('polyOn with the front plane is the old poly()', JSON.stringify(D.polyOn('y', 'a', 'ply9', [[0, 0], [100, 0], [50, 80]], 5, 9)) === JSON.stringify(D.poly('a', 'ply9', [[0, 0], [100, 0], [50, 80]], 5, 9)));
}

/* ── 다른 면의 휘는 띠 (둥근 카운터 앞판) ── */
{
  const C = Array.from({ length: 13 }, (_, i) => { const t = Math.PI - (Math.PI / 2) * (i / 12); return [300 + 300 * Math.cos(t), 300 - 300 * Math.sin(t)]; }); // 왼쪽 앞 모서리: (0, 300) → (300, 0)
  const arc = D.arcOn('z', '둥근 앞판', 'bend5', C, 0, 900, 5);
  ok('a plan arc becomes a bent strip standing up', arc.s === 'arc' && arc.ax === 'z' && near(arc.h, 900) && near(D.arcLen(arc), (Math.PI / 2) * 300, 2), JSON.stringify([arc.w, arc.d, arc.h]));
  ok('its pieces are right-handed and full height', D.hexes(arc).length === 12 && D.hexes(arc).every((h) => vol(h) > 0 && near(Math.max(...h.map((p) => p[2])) - Math.min(...h.map((p) => p[2])), 900)));
  const el = free([{ ...arc, id: 'r' }]), row = D.bom(el).panels[0];
  ok('cut list: curve length × height × thickness, bent', row.cut === 'bend' && near(row.l, 471.2, 2) && row.w === 900 && row.t === 5, JSON.stringify(row));
  ok('top view shows the curved band', DD.orthoShapes(DD.layout(el), 'top')[0].poly.length === 26);
}

/* ── 가늘어지는 막대 ── */
{
  const leg = D.cleanPart({ id: 'l', s: 'bar', n: '다리', m: 'wood45', a: [0, 0, 700], b: [0, 0, 0], tp: 0.6 }, 0), c = D.corners(leg);
  const wid = (pts) => Math.max(...pts.map((p) => p[0])) - Math.min(...pts.map((p) => p[0]));
  ok('a tapered bar is thinner at its far end', leg.tp === 0.6 && near(wid(c.slice(0, 4)), 45) && near(wid(c.slice(4)), 27), `${wid(c.slice(0, 4))} ${wid(c.slice(4))}`);
  const el = free([leg]), row = D.bom(el).bars[0];
  ok('cut list notes the taper and does not call a straight leg slanted', row.taper === 0.6 && row.slant === false && /테이퍼 60%/.test(D.barNote(row)) && !/비스듬히/.test(D.barNote(row)), JSON.stringify(row));
  const splay = D.cleanPart({ s: 'bar', n: '다리', m: 'wood45', a: [0, 0, 700], b: [80, 80, 0], tp: 0.6 }, 0);
  ok('a splayed tapered leg is both', D.bom(free([{ ...splay, id: 'x' }])).bars[0].slant === true);
  ok('a plain slanted bar is unchanged', D.bom(free([{ id: 'p', s: 'bar', n: '버팀대', m: 'sq50', a: [0, 0, 0], b: [500, 0, 700] }])).bars[0].slant === true);
  ok('taper outside 0.2–1 is ignored or clamped', D.cleanPart({ s: 'bar', m: 'wood45', a: [0, 0, 0], b: [0, 0, 100], tp: 1.5 }, 0).tp === undefined && D.cleanPart({ s: 'bar', m: 'wood45', a: [0, 0, 0], b: [0, 0, 100], tp: 0.05 }, 0).tp === 0.2);
}

/* ── 자재 ── */
ok('new stock: glulam boards and timber sections', ['gls18', 'gls24', 'gls30'].every((id) => D.sheet(id).id === id) && D.bar('wood2x2').sw === 38 && D.bar('wood3060').sh === 60 && D.bar('wood60').kgm > 1.5);
ok('old fallbacks are unchanged', D.sheet('nope').id === 'ply18' && D.bar('nope').id === 'sq50');
T.done();
