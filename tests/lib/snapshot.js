// 설계물 하나의 ‘모습’을 글자로: 부재(자리·크기·모양)·부재표·그림 윤곽·3D 상자. 고친 뒤에도 옛 설계가 그대로인지 견줄 때 씀.
const crypto = require('crypto');
const r = (v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v);
const norm = (v) => {
  if (Array.isArray(v)) return v.map(norm);
  if (v && typeof v === 'object') { const o = {}; Object.keys(v).sort().forEach((k) => { if (k === 'id' || k === 'dr') return; o[k] = norm(v[k]); }); return o; }
  return r(v);
};
const hash = (v) => crypto.createHash('sha1').update(JSON.stringify(v)).digest('hex').slice(0, 16);

/** el: { kind, name, p, parts } → { size, parts(개수), partsHash, names, bom, hw, info, spec, outline, boxes } */
function snap(D, DD, el) {
  const B = D.build(el);
  const parts = norm(B.parts);
  const names = {};
  B.parts.forEach((q) => { const k = `${q.role}|${q.s}|${q.n}|${q.m}`; names[k] = (names[k] || 0) + 1; });
  const out = { size: norm(B.size), min: norm(B.min), n: parts.length, parts: hash(parts), names, hw: norm(B.hw || []), info: norm(B.info || []), spec: B.spec || [], labels: hash(norm(B.labels || [])), chain: norm(B.chain || null) };
  out.bom = D.bomRows(el).map((row) => row.slice(0, 8).map(r)); // 앞의 여덟 열 (아홉째 ‘기호’는 3.11에서 더한 것 — unit_asm이 따로 봄)
  out.cost = D.cost(el).lines.map((l) => [l.key, l.qty, l.unit]);
  if (DD && B.parts.length) {
    const O = DD.outlines(el);
    out.outline = { n: O.lines.length, h: hash(O.lines.map((l) => [l.view, l.n, l.pts.map((p) => [r(p[0]), r(p[1])])])), chains: norm(O.chains) };
  }
  const boxes = D.toBoxes(B.parts);
  out.boxes = { n: boxes.length, h: hash(boxes.map((b) => [(b.corners || [b.min, b.max]).map((c) => c.map(r)), b.color.map(r), b.alpha == null ? null : r(b.alpha), !!b.metal, b.group])) };
  const open = D.toBoxes(B.parts, { open: 1, explode: 0.5 });
  out.open = hash(open.map((b) => (b.corners || [b.min, b.max]).map((c) => c.map(r))));
  return out;
}
module.exports = { snap, norm, hash };
