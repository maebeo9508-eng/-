/* 설계 — 조립도: 부재를 벌려 놓은 입체 그림에 부품 기호(A, B, C…)를 붙이고 옆에 부품표를 둠.
   기호는 부재표(집계·PDF·CSV의 ‘기호’)와 같은 글자 — 재단한 판에 기호를 적어 두고 이 그림대로 맞춤.
   - 가구: 가운데에서 바깥으로 벌림 (3D 보기의 ‘벌려 보기’와 같은 셈), 문짝·서랍 앞판은 앞으로 더
   - 벽(아트월·게이트처럼 앞뒤로 겹겹인 것): 켜마다 앞뒤로만 벌림 (마감 → 바탕판 → 틀 → 뒤판)
   화면의 ‘조립’ 그림(design-draw의 'asm')과 설계도면 PDF의 조립도 쪽(design-out)이 함께 씀 */
(function () {
  'use strict';
  const App = (window.App = window.App || {});
  const D = App.design;
  if (!D) return;
  const DD = () => App.designDraw;
  const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans KR", sans-serif';
  const INK = '#2b3138', MUTE = '#6b7680', TAG = '#0b7285';
  const ISO_K = 0.72, C30 = 0.866;
  const fmt = (v) => DD().fmt(v);
  const cache = new WeakMap(); // build(el)의 결과 → 조립도 배치
  const cenOf = (q) => { const c = D.corners(q); return q.pc || [0, 1, 2].map((k) => c.reduce((t, p) => t + p[k], 0) / c.length); };
  const shift = (q, o) => (q.s === 'bar' ? { ...q, a: q.a.map((v, i) => v + o[i]), b: q.b.map((v, i) => v + o[i]) } : { ...q, x: q.x + o[0], y: q.y + o[1], z: q.z + o[2] });

  /** 부품표의 줄: [{ tag, n(이름), mat, size(글), q(수량), unit }] — 판재 → 각재·파이프 → 상판 (부재표와 같은 차례) */
  function rows(el) {
    const b = D.bom(el);
    return [
      ...b.panels.map((r) => ({ tag: r.tag, n: r.n, mat: r.mat, size: `${fmt(r.l)} × ${fmt(r.w)} × ${fmt(r.t)}`, q: r.q, unit: '장', note: r.cut === 'poly' ? '다각형' : r.cut === 'curve' ? '곡선' : r.cut === 'bend' ? '휨' : r.nt || '' })),
      ...b.bars.map((r) => ({ tag: r.tag, n: r.n, mat: r.mat, size: `길이 ${fmt(r.len)}`, q: r.q, unit: '개', note: r.taper ? '테이퍼' : r.slant ? '비스듬히' : r.nt || '' })),
      ...b.tops.map((r) => ({ tag: r.tag, n: r.n, mat: r.mat, size: `${fmt(r.l)} × ${fmt(r.w)} × ${fmt(r.t)}`, q: r.q, unit: '개', note: '' })),
    ];
  }

  /** 벌려 놓은 배치. 돌려주는 값: { L(입체 그림용 배치: design-draw의 layout과 같은 꼴), w, h(그림 크기 mm), tags: [{ tag, x, y }](풍선 자리, 종이 mm), rows, wall } */
  function layout(el) {
    const B = D.build(el);
    const hit = cache.get(B);
    if (hit) return hit;
    const tags = D.bom(el).tags || [];
    // 그릴 부재: 빛·윤곽선·손잡이는 빼고, 부재표에만 있는 판(아트월의 바탕판 — 화면에는 색 입힌 겉이 대신 그려짐)은 여기서는 그림
    const list = B.parts.map((q, i) => ({ q: q.ghost ? { ...q, ghost: false } : q, tag: tags[i] || '' })).filter(({ q }) => !q.halo && !q.wire && !q.hd);
    const b0 = D.bounds(list.length ? list.map((x) => x.q) : B.parts), cen = [0, 1, 2].map((k) => (b0.min[k] + b0.max[k]) / 2);
    const big = Math.max(b0.max[0] - b0.min[0], b0.max[1] - b0.min[1], b0.max[2] - b0.min[2], 1);
    const ys = (q) => { const c = D.corners(q).map((p) => p[1]); return [Math.min(...c), Math.max(...c)]; };
    const frame = B.depthSort === 'y' ? list.filter(({ q }) => q.role === 'bar') : [];
    const wall = frame.length > 0;
    let off;
    if (wall) { // 벽: 마감(0) → 틀에 붙는 바탕판(1) → 틀과 그 속의 상자(2) → 뒤판(3), 켜마다 앞뒤로만 벌림
      const fy0 = Math.min(...frame.map(({ q }) => ys(q)[0])), fy1 = Math.max(...frame.map(({ q }) => ys(q)[1]));
      const groupOf = (q) => { const [y0, y1] = ys(q), yc = (y0 + y1) / 2; return q.role === 'bar' || (yc > fy0 && yc < fy1) ? 2 : yc >= fy1 ? 3 : y1 >= fy0 - 1.5 && !q.soft ? 1 : 0; };
      const used = [...new Set(list.map(({ q }) => groupOf(q)))].sort((a, c) => a - c), gap = Math.max(220, Math.min(560, big * 0.14)), mid = (used.length - 1) / 2;
      off = (q) => [0, (used.indexOf(groupOf(q)) - mid) * gap, 0];
    } else {
      off = (q) => {
        const pc = cenOf(q), fv = q.door || q.front ? (q.an && (q.an.v || q.an.out)) || [0, -1] : [0, 0]; // 문짝·앞판은 보는 쪽으로 더
        return [(pc[0] - cen[0]) * 0.6 + fv[0] * 260, (pc[1] - cen[1]) * 0.6 + fv[1] * 260, (pc[2] - cen[2]) * 0.45];
      };
    }
    const moved = list.map(({ q, tag }) => ({ q: shift(q, off(q)), tag, src: q }));
    const b = D.bounds(moved.map((x) => x.q)), s = { w: Math.max(1, b.max[0] - b.min[0]), d: Math.max(1, b.max[1] - b.min[1]), h: Math.max(1, b.max[2] - b.min[2]) };
    const w = (s.w + s.d) * C30 * ISO_K, h = (s.h + (s.w + s.d) * 0.5) * ISO_K;
    const L = { B: { ...B, parts: moved.map((x) => x.q) }, s, G: 0, min: b.min, lift: 0, views: { iso: { x: 0, y: -h, w, h, name: '조립도' } } };
    const P = (c) => { const x = c[0] - b.min[0], y = c[1] - b.min[1], z = c[2] - b.min[2]; return [(x + y) * C30 * ISO_K, -(z + (y - x) * 0.5 + s.w * 0.5) * ISO_K]; };
    // 풍선: 기호마다 하나 — 그 기호의 부재 가운데 보는 쪽에 가장 가까운 것(다른 부재에 덜 가림)의 가운데. 겹치면 그 부재의 긴 방향으로 비킴
    const R = Math.max(big, w, h) / 46, seen = new Map();
    moved.forEach((m) => { if (!m.tag) return; const c = cenOf(m.q), key = c[0] - c[1] + c[2], cur = seen.get(m.tag); if (!cur || key > cur.key) seen.set(m.tag, { key, m }); });
    const marks = [];
    [...seen.entries()].sort((a, b) => b[1].key - a[1].key).forEach(([tag, { m }]) => {
      const cs = D.corners(m.q), c = cenOf(m.q);
      // 긴 방향: 구석들 가운데 가장 먼 두 끝면의 가운데를 잇는 선
      const ext = [0, 1, 2].map((k) => Math.max(...cs.map((p) => p[k])) - Math.min(...cs.map((p) => p[k]))), ax = ext.indexOf(Math.max(...ext));
      const along = (t) => { const p = c.slice(); p[ax] += ext[ax] * t; return P(p); };
      const cand = [0, 0.28, -0.28, 0.42, -0.42, 0.14, -0.14].map(along);
      const free = cand.find((p) => marks.every((k) => Math.hypot(k.x - p[0], k.y - p[1]) > R * 2.3)) || cand[0];
      marks.push({ tag, x: free[0], y: free[1], n: m.src.n });
    });
    const out = { L, w, h, r: R, tags: marks, rows: rows(el), wall };
    cache.set(B, out);
    return out;
  }

  /** 부품표 한 줄의 글 */
  const rowText = (r) => `${r.n} · ${r.size}${r.note ? ` (${r.note})` : ''}`;
  /** 그림 + 부품표가 차지하는 네모 (종이 mm). 부품표는 그림 아래에 그림 폭만큼 (줄이 많으면 두세 단), 글 크기는 그림 폭에 맞춤 */
  const COL = 13.2; // 부품표 한 단의 폭 (줄 높이의 몇 배)
  function rect(el, o = {}) {
    const A = layout(el);
    if (o.legend === false || !A.rows.length) return { x: 0, y: -A.h, w: A.w, h: A.h, A, u: 0, lw: 0, cols: 0, per: 0 };
    const n = A.rows.length, cols = Math.min(3, Math.ceil(n / 10)), per = Math.ceil(n / cols);
    const lw = Math.max(A.w, A.h * 0.6), u = lw / (COL * cols + 0.8 * (cols - 1)); // 한 줄의 높이
    const lh = u * (per + 1.9), gap = u * 0.9;
    return { x: 0, y: -A.h, w: Math.max(A.w, lw), h: A.h + gap + lh, A, u, lw, cols, per, ly: gap };
  }

  /** 조립도를 그림. ctx에는 종이 좌표(mm) 변환이 걸려 있어야 함. o: { px(1화면픽셀 = 몇 mm), legend(false면 그림만) } */
  function draw(ctx, el, o = {}) {
    const px = o.px || 1, Rc = rect(el, o), A = Rc.A;
    if (!A.L.B.parts.length) return Rc;
    const mix = (hex, t) => { const v = parseInt(String(hex).replace('#', ''), 16) || 0, f = (c) => Math.round(t >= 0 ? c + (255 - c) * t : c * (1 + t)); return `rgb(${f((v >> 16) & 255)},${f((v >> 8) & 255)},${f(v & 255)})`; };
    ctx.save();
    ctx.lineJoin = 'round'; ctx.setLineDash([]);
    DD().isoFaces(A.L).forEach(({ q, poly, shade, soft, outline, holes }) => {
      const base = q.c || (D.mat(q.m) || {}).color || '#cccccc', led = q.role === 'led', lite = q.role === 'lite';
      ctx.beginPath(); poly.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath();
      if (holes) holes.forEach((R) => { R.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); }); // 구멍 (3.17)
      if (outline) { ctx.lineWidth = 1.1 * px; ctx.strokeStyle = INK; ctx.stroke(); return; }
      ctx.fillStyle = lite ? '#fab005' : led ? mix('#27313d', shade * 0.5) : mix(base, 0.35 + shade);
      if (holes) ctx.fill('evenodd'); else ctx.fill();
      ctx.lineWidth = (soft ? 0.7 : 1) * px; ctx.strokeStyle = soft ? ctx.fillStyle : lite ? '#e67700' : INK; ctx.stroke();
    });
    // 풍선 (부품 기호): 화면에서 너무 작아지지 않게 9픽셀은 지킴
    const r = Math.max(A.r, 9 * px);
    A.tags.forEach((t) => {
      ctx.beginPath(); ctx.arc(t.x, t.y, r, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.lineWidth = Math.max(1.6 * px, r * 0.13); ctx.strokeStyle = TAG; ctx.stroke();
      ctx.fillStyle = TAG; ctx.font = `800 ${r * (t.tag.length > 1 ? 0.92 : 1.2)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(t.tag, t.x, t.y + r * 0.06);
    });
    // 부품표 (그림 아래): 기호 · 이름 · 재단 치수 · 수량
    if (Rc.u) {
      const u = Rc.u, x0 = 0, y0 = Rc.ly, lw = Rc.lw, cw = u * COL, line = Math.max(px, u * 0.03);
      ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      ctx.fillStyle = INK; ctx.font = `800 ${u * 0.62}px ${FONT}`; ctx.fillText('부품표', x0, y0 + u * 0.55);
      ctx.fillStyle = MUTE; ctx.font = `500 ${u * 0.44}px ${FONT}`; ctx.textAlign = 'right'; ctx.fillText('기호 · 이름 · 재단 치수(mm) · 수량 — 집계·부재표의 기호와 같음', x0 + lw, y0 + u * 0.6, lw - u * 3.2);
      ctx.fillStyle = INK; ctx.fillRect(x0, y0 + u * 1.12, lw, Math.max(px, u * 0.05));
      A.rows.forEach((row, i) => {
        const cx = x0 + Math.floor(i / Rc.per) * (cw + u * 0.8), y = y0 + u * (1.75 + (i % Rc.per)), rr = u * 0.37;
        ctx.beginPath(); ctx.arc(cx + rr + u * 0.05, y, rr, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.lineWidth = Math.max(px, u * 0.05); ctx.strokeStyle = TAG; ctx.stroke();
        ctx.fillStyle = TAG; ctx.font = `800 ${rr * (row.tag.length > 1 ? 0.95 : 1.25)}px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText(row.tag, cx + rr + u * 0.05, y + rr * 0.06);
        ctx.textAlign = 'right'; ctx.fillStyle = INK; ctx.font = `700 ${u * 0.5}px ${FONT}`;
        const qt = `${row.q}${row.unit}`, qw = ctx.measureText(qt).width;
        ctx.fillText(qt, cx + cw, y);
        ctx.textAlign = 'left'; ctx.font = `500 ${u * 0.5}px ${FONT}`;
        let t = rowText(row);
        const room = cw - u * 1.05 - qw - u * 0.35;
        if (ctx.measureText(t).width > room) { while (t.length > 2 && ctx.measureText(`${t}…`).width > room) t = t.slice(0, -1); t += '…'; }
        ctx.fillText(t, cx + u * 1.0, y);
        ctx.fillStyle = 'rgba(43,49,56,0.16)'; ctx.fillRect(cx, y + u * 0.5 - line / 2, cw, line);
      });
    }
    ctx.restore();
    return Rc;
  }

  App.designAsm = { layout, rect, draw, rows, rowText };
})();
