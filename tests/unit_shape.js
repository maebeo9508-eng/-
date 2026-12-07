// 네모가 아닌 가구: 나무 모양 책장, 벌집 선반, 사다리 선반, 의자·벤치·스툴, 테이블의 상판·다리 모양, 둥근 모서리 카운터
const { load, suite } = require('./lib/harness');
const { D, DD } = load();
const T = suite('unit_shape');
const { ok, near } = T;
const mk = (kind, p = {}) => ({ kind, name: kind, p: { ...D.KINDS[kind].defaults, ...p }, parts: [] });
const named = (B, re) => B.parts.filter((q) => re.test(q.n));
const ext = (q, k) => { const c = D.corners(q); return [Math.min(...c.map((p) => p[k])), Math.max(...c.map((p) => p[k]))]; };
const finite = (B) => B.parts.every((q) => [q.x, q.y, q.z, q.w, q.d, q.h, ...(q.a || []), ...(q.b || [])].every((v) => v == null || Number.isFinite(v)));

/* ── 나무 모양 책장 ── */
{
  const el = mk('treeshelf'), B = D.build(el), b = D.bom(el), long = named(B, /긴 팔/), short = named(B, /짧은 팔/);
  ok('tree shelf: five long arms and five short arms, tilted ±45°', long.length === 5 && short.length === 5 && long.every((q) => q.ra === 'y' && Math.abs(q.rd) === 45 && q.w === 420 && q.h === 18) && short.every((q) => Math.abs(q.rd) === 45 && q.w === 230));
  ok('arms alternate sides', long.map((q) => Math.sign(q.rd)).join() === '1,-1,1,-1,1');
  ok('each short arm meets its long arm at a right angle', long.every((q, i) => q.rd * short[i].rd < 0));
  ok('overall height is the asked height and it stands on the floor', B.size.h === 1500 && near(B.min[2], 0) && near(B.min[0], 0) && B.size.d === 220);
  ok('the lowest arm clears the base board (short arm corner dips t·sin45 below the meeting point)', Math.min(...long.concat(short).map((q) => ext(q, 2)[0])) >= 18 + 25 && Math.min(...long.map((q) => ext(q, 2)[0])) >= 18 + 39.9);
  ok('spine at the back, arms in front of it', named(B, /기둥판/)[0].y === 202 && long.every((q) => q.y === 0 && q.d === 202));
  ok('cut list keeps arm sizes and notes the tilt', b.panels.some((r) => /긴 팔/.test(r.n) && r.l === 420 && r.w === 202 && r.q === 5 && /기울여 붙임 45°/.test(r.nt)) && b.panels.some((r) => /짧은 팔/.test(r.n) && r.l === 230 && r.q === 5));
  const one = D.build(mk('treeshelf', { alt: false, S: 0 }));
  ok('one-sided, no short arms', named(one, /긴 팔/).every((q) => q.rd === 45) && named(one, /짧은 팔/).length === 0);
  ok('too many tiers for the height is reported', D.build(mk('treeshelf', { H: 600, tiers: 12 })).info[0][1] === '확인');
  ok('front view draws tilted outlines; isometric draws without errors', DD.orthoShapes(DD.layout(el), 'front').filter((s) => /팔/.test(s.q.n)).every((s) => s.poly.length === 4 && Math.abs(s.poly[0][1] - s.poly[1][1]) > 3) && DD.isoFaces(DD.layout(el)).length > 20);
}
/* ── 벌집 선반 ── */
{
  const el = mk('hexshelf'), B = D.build(el), b = D.bom(el);
  ok('3 × 2 honeycomb shares boards between neighbours (27 instead of 36)', B.parts.length === 27 && B.parts.filter((q) => !q.ra).length === 9 && B.parts.filter((q) => q.rd === 60).length === 9 && B.parts.filter((q) => q.rd === -60).length === 9);
  ok('it hangs at the asked height', near(B.min[2], 900) && near(B.min[0], 0));
  ok('one cut size for every board, mitre noted', b.panels.length === 2 && b.panels.every((r) => /30° 사선/.test(r.nt)) && b.panels.reduce((t, r) => t + r.q, 0) === 27);
  ok('a single cell is six boards', D.build(mk('hexshelf', { cols: 1, rows: 1 })).parts.length === 6);
}
/* ── 사다리 선반 ── */
{
  const el = mk('ladder'), B = D.build(el), sides = named(B, /옆판/), shelves = named(B, /^선반$/);
  ok('ladder shelf: two trapezoid side panels drawn in the side view', sides.length === 2 && sides.every((q) => q.s === 'poly' && q.ax === 'x' && q.w === 18 && q.d === 450 && q.h === 1800 && q.pts.length === 4));
  ok('shelves get shallower going up and never stick out of the sloped front', shelves.length === 4 && shelves.every((q, i) => !i || q.d < shelves[i - 1].d) && shelves.every((q) => q.y >= ((450 - 180) * (q.z + q.h)) / 1800 - 0.2 && near(q.y + q.d, 450)));
  ok('side view shows the slope', DD.orthoShapes(DD.layout(el), 'side').some((s) => /옆판/.test(s.q.n) && new Set(s.poly.map((p) => Math.round(p[0]))).size === 3));
  const rl = D.build(mk('ladder', D.KINDS.ladder.presets[1][1]));
  ok('leaning style uses two slanted rails that stay within floor and height', named(rl, /레일/).length === 2 && named(rl, /레일/).every((q) => q.s === 'bar') && rl.min[2] >= -0.05 && rl.size.h <= 1900.2, JSON.stringify([rl.min, rl.size]));
}
/* ── 의자·벤치·스툴 ── */
{
  const st = D.build(mk('seat')), legs = named(st, /^다리$/);
  ok('stool: round seat, four splayed tapered legs of equal length', st.parts[0].s === 'rnd' && st.parts[0].full && legs.length === 4 && legs.every((q) => q.s === 'bar' && q.tp === 0.7) && new Set(legs.map((q) => Math.round(D.lenOf(q) * 10))).size === 1);
  ok('legs spread outward toward the floor and touch it', legs.every((q) => Math.hypot(q.b[0] - 170, q.b[1] - 170) > Math.hypot(q.a[0] - 170, q.a[1] - 170) + 40) && near(st.min[2], 0, 0.1) && st.size.h === 450);
  const s3 = D.build(mk('seat', { legsN: 3 }));
  ok('three-legged stool has three equal legs and a foot ring', named(s3, /^다리$/).length === 3 && named(s3, /발 받침/).length === 3 && D.bom(mk('seat', { legsN: 3 })).bars.filter((r) => r.n === '다리').length === 1);
  const ch = mk('seat', D.KINDS.seat.presets[4][1]), C = D.build(ch), back = named(C, /등판/)[0];
  ok('chair: back posts lean back and the back board is tilted about X', named(C, /등받이 기둥/).length === 2 && named(C, /등받이 기둥/).every((q) => q.b[1] > q.a[1] + 40) && back.ra === 'x' && back.rd === -12 && C.size.h === 850);
  ok('bench: rounded-corner seat with an H stretcher', (() => { const Bn = D.build(mk('seat', D.KINDS.seat.presets[3][1])); return Bn.parts[0].s === 'rnd' && !Bn.parts[0].full && Bn.parts[0].r === 20 && named(Bn, /가로대/).length === 3 && Bn.size.w === 1200; })());
  ok('cut list calls the legs slanted and tapered', (() => { const r = D.bom(mk('seat')).bars.find((x) => x.n === '다리'); return r.q === 4 && r.slant && r.taper === 0.7; })());
}
/* ── 테이블: 상판·다리 모양 ── */
{
  const K = D.KINDS.table;
  ok('a plain table is built exactly as before (no shape, straight legs)', JSON.stringify(D.build(mk('table')).parts.map((q) => [q.s, q.n, q.x, q.y, q.z, q.w, q.d, q.h])) === JSON.stringify(D.build({ kind: 'table', name: 't', p: { W: 1200, D: 600, H: 720, top: 'ply18', leg: 'sq40', inset: 30, apron: true, stretcher: false }, parts: [] }).parts.map((q) => [q.s, q.n, q.x, q.y, q.z, q.w, q.d, q.h])));
  const rd = D.build(mk('table', K.presets[4][1]));
  ok('round table on a cross base: ellipse top, column, two crosses', rd.parts[0].s === 'rnd' && rd.parts[0].full && named(rd, /가운데 기둥/).length === 1 && named(rd, /십자 받침/).length === 4 && rd.size.w === 900 && rd.size.h === 740);
  const hx = D.build(mk('table', K.presets[6][1]));
  ok('hexagon table: plan polygon top, splayed tapered legs inside the footprint', hx.parts[0].s === 'poly' && hx.parts[0].ax === 'z' && hx.parts[0].pts.length === 6 && named(hx, /^다리$/).every((q) => q.s === 'bar' && q.tp === 0.65) && hx.size.w === 1200 && near(hx.min[0], 0) && near(hx.min[2], 0, 0.1));
  const xl = D.build(mk('table', K.presets[7][1]));
  ok('X legs cross at both ends and stay between floor and top', named(xl, /X자 다리/).length === 4 && named(xl, /가로대 \(가운데\)/).length === 1 && near(xl.min[2], 0, 0.1) && xl.size.h === 750);
  const nd = D.build(mk('table', K.presets[5][1]));
  ok('rounded-corner top keeps its radius; splayed legs may reach past the top without breaking the origin', nd.parts[0].s === 'rnd' && nd.parts[0].r === 80 && nd.min[0] >= -0.05 && nd.min[1] >= -0.05);
  ok('taper legs stand straight', named(D.build(mk('table', K.presets[8][1])), /^다리$/).every((q) => q.a[0] === q.b[0] && q.a[1] === q.b[1] && q.tp === 0.55));
  ok('old presets keep their place in the list', K.presets[0][0] === '책상 1200' && K.presets[3][0] === '소파 테이블' && K.presets[8][0].startsWith('사이드 테이블') && K.presets[11][0].startsWith('콘솔') && K.presets.length === 13);
}
/* ── 둥근 모서리 카운터 ── */
{
  const K = D.KINDS.counter, el = mk('counter', K.presets[3][1]), B = D.build(el), b = D.bom(el);
  ok('rounded counter keeps the 2400 × 700 × 1050 footprint', B.size.w === 2400 && B.size.d === 700 && B.size.h === 1050 && near(B.min[0], 0) && near(B.min[1], 0));
  ok('two bent corner panels standing up, with fan ribs behind them', named(B, /둥근 앞판/).length === 2 && named(B, /둥근 앞판/).every((q) => q.s === 'arc' && q.ax === 'z') && named(B, /곡면 리브/).length === 6);
  ok('top and worktop follow the curve (plan polygons)', named(B, /윗판/)[0].s === 'poly' && named(B, /윗판/)[0].ax === 'z' && named(B, /작업대/)[0].ax === 'z');
  ok('floor wash light: the front floats 60 above the floor with an LED run under it', named(B, /^앞판$/)[0].z === 60 && B.parts.some((q) => q.role === 'lite') && b.lite && b.lite.lines.length > 0);
  ok('bent plywood is cut by curve length', b.panels.some((r) => /둥근 앞판/.test(r.n) && r.cut === 'bend' && near(r.l, 471, 2) && r.q === 2));
  ok('a square counter is unchanged', JSON.stringify(D.build(mk('counter')).parts) === JSON.stringify(D.build({ kind: 'counter', name: 'c', p: { W: 1800, D: 600, H: 1050, mat: 'lpm18', work: 720, topD: 300, shelf: true }, parts: [] }).parts));
}
/* ── 모두: 숫자가 깨지지 않고 그림·3D가 만들어짐 ── */
['treeshelf', 'hexshelf', 'ladder', 'seat', 'table', 'counter', 'gate', 'artwall'].forEach((k) => {
  const bad = D.KINDS[k].presets.map(([name, p]) => { const el = mk(k, p), B = D.build(el); try { DD.outlines(el); D.toBoxes(B.parts, { open: 1, explode: 0.5 }); D.bomRows(el); D.cost(el); } catch (e) { return `${name}: ${e.message}`; } return finite(B) && B.parts.length ? null : name; }).filter(Boolean);
  ok(`${k}: every preset builds, draws and lists`, !bad.length, bad.join(' | '));
});
T.done();
