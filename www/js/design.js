/* 설계: 가구·프레임·전광판을 치수(값)로 만들고 부재(판재·각재·파이프)와 재단표를 낸다. 화면은 design-ui.js, 그림은 design-draw.js.
   좌표(mm): X 폭(왼쪽→오른쪽), Y 깊이(앞 0 → 뒤), Z 높이(바닥 0 → 위)
   부재: 상자 { s:'box', n(이름), m(자재), role, x, y, z, w(X 길이), d(Y 길이), h(Z 길이), axis(막대의 길이 방향) }
           + 기울임 { ra:'x'|'y'|'z'(돌리는 축), rd(도) } — 가운데를 축으로 돌린 상자. w·d·h는 돌리기 전의 재단 치수 그대로 (사선 선반·등받이)
         비스듬한 막대 { s:'bar', n, m, role:'bar', a:[x,y,z], b:[x,y,z] } — 단면은 자재의 sw×sh. tp(0.2~1): 끝 b의 단면 비율 (가늘어지는 다리)
         다각형 판·휘는 띠 { s:'poly'|'arc', …, pts, ax } — ax: 윤곽이 놓인 면을 뚫고 가는 축. 'y'(기본, 앞에서 본 윤곽) · 'z'(위에서 본 윤곽: 육각 상판) · 'x'(옆에서 본 윤곽: 사다리꼴 옆판)
   설계물(도면 요소 type 'design'): { kind, name, p(값), parts(직접 넣은 부재) } */
(function () {
  'use strict';
  const App = (window.App = window.App || {});
  const r1 = (v) => Math.round(v * 10) / 10;
  const SHEET_W = 2440, SHEET_H = 1220, KERF = 3;

  /* ── 자재 ── */
  const SHEETS = [
    { id: 'ply18', name: '합판 18T', t: 18, color: '#d8b98a', dens: 600 },
    { id: 'ply15', name: '합판 15T', t: 15, color: '#d8b98a', dens: 600 },
    { id: 'ply12', name: '합판 12T', t: 12, color: '#d8b98a', dens: 600 },
    { id: 'ply9', name: '합판 9T', t: 9, color: '#dcc095', dens: 600 },
    { id: 'ply5', name: '합판 4.8T', t: 4.8, color: '#e0c79e', dens: 600 },
    { id: 'mdf18', name: 'MDF 18T', t: 18, color: '#c7a97f', dens: 720 },
    { id: 'mdf9', name: 'MDF 9T', t: 9, color: '#c7a97f', dens: 720 },
    { id: 'pb18', name: 'PB 18T', t: 18, color: '#cdbb97', dens: 650 },
    { id: 'lpm18', name: 'LPM 18T', t: 18, color: '#f2f1ec', dens: 680 },
    { id: 'lpm15', name: 'LPM 15T', t: 15, color: '#f2f1ec', dens: 680 },
    { id: 'acryl5', name: '아크릴 5T', t: 5, color: '#dcecf5', dens: 1190, alpha: 0.45 },
    { id: 'pvc5', name: '포맥스 5T', t: 5, color: '#f5f5f3', dens: 550 },
    { id: 'gyp95', name: '석고보드 9.5T', t: 9.5, color: '#efeee9', dens: 700, sw: 1800, sh: 900 }, // 원장 900 × 1800
    { id: 'bend5', name: '휨합판 5T', t: 5, color: '#e2cba0', dens: 520, bend: true },                // 곡면(아치 안쪽)에 휘어 붙이는 합판
    { id: 'gls18', name: '집성목 18T', t: 18, color: '#dcb785', dens: 500 },                            // 가구 상판·선반 (원목 집성판 1220 × 2440)
    { id: 'gls24', name: '집성목 24T', t: 24, color: '#dcb785', dens: 500 },
    { id: 'gls30', name: '집성목 30T', t: 30, color: '#dcb785', dens: 500 },
  ];
  const r2 = (v) => Math.round(v * 100) / 100;
  const steel = (sw, sh, t) => r2((sw * sh - (sw - 2 * t) * (sh - 2 * t)) * 7.85e-3 * 0.97); // kg/m (모서리 둥글림 어림)
  const BARS = [
    { id: 'sq30', name: '각파이프 30×30×1.6T', sw: 30, sh: 30, t: 1.6, metal: true, stock: 6000, color: '#8d949c' },
    { id: 'sq40', name: '각파이프 40×40×2.0T', sw: 40, sh: 40, t: 2.0, metal: true, stock: 6000, color: '#8d949c' },
    { id: 'sq50', name: '각파이프 50×50×2.3T', sw: 50, sh: 50, t: 2.3, metal: true, stock: 6000, color: '#8d949c' },
    { id: 'sq75', name: '각파이프 75×75×3.2T', sw: 75, sh: 75, t: 3.2, metal: true, stock: 6000, color: '#8d949c' },
    { id: 'sq100', name: '각파이프 100×100×3.2T', sw: 100, sh: 100, t: 3.2, metal: true, stock: 6000, color: '#8d949c' },
    { id: 'rc100', name: '각파이프 100×50×2.3T', sw: 50, sh: 100, t: 2.3, metal: true, stock: 6000, color: '#8d949c' },
    { id: 'pipe48', name: '원형 파이프 Ø48.6×2.3T (비계)', sw: 48.6, sh: 48.6, t: 2.3, metal: true, round: true, stock: 6000, color: '#9aa1a8' },
    { id: 'al30', name: '알루미늄 프로파일 30×30', sw: 30, sh: 30, kgm: 0.9, metal: true, stock: 6000, color: '#c3c8cd' },
    { id: 'al40', name: '알루미늄 프로파일 40×40', sw: 40, sh: 40, kgm: 1.6, metal: true, stock: 6000, color: '#c3c8cd' },
    { id: 'wood30', name: '각재 30×30', sw: 30, sh: 30, dens: 500, stock: 3600, color: '#c9a36b' },
    { id: 'wood45', name: '각재 45×45', sw: 45, sh: 45, dens: 500, stock: 3600, color: '#c9a36b' },
    { id: 'wood2x4', name: '구조목 38×89 (투바이포)', sw: 38, sh: 89, dens: 480, stock: 3600, color: '#d1ad78' },
    { id: 'rod25', name: '옷걸이 봉 Ø25', sw: 25, sh: 25, kgm: 0.6, metal: true, round: true, stock: 3000, color: '#b9bec4' },
    { id: 'wood2x2', name: '구조목 38×38 (투바이투)', sw: 38, sh: 38, dens: 480, stock: 3600, color: '#d1ad78' },
    { id: 'wood3060', name: '각재 30×60 (간주)', sw: 30, sh: 60, dens: 500, stock: 3600, color: '#c9a36b' },
    { id: 'wood60', name: '각재 60×60', sw: 60, sh: 60, dens: 500, stock: 3600, color: '#c9a36b' },
  ];
  BARS.forEach((b) => {
    if (b.kgm == null) b.kgm = b.t ? (b.round ? r2(Math.PI * (b.sw - b.t) * b.t * 7.85e-3) : steel(b.sw, b.sh, b.t)) : r2(((b.sw * b.sh) / 1e6) * b.dens);
  });
  const LED = { id: 'led', name: 'LED 캐비닛', color: '#12161c' };
  const sheet = (id) => SHEETS.find((s) => s.id === id) || SHEETS[0];
  const bar = (id) => BARS.find((b) => b.id === id) || BARS[2];
  /* LED 라인(스트립): 막대처럼 a→b 선분 부재. role 'lite', lt 종류·k 색온도·pf 프로파일·run 이어진 구간 (계산은 ledstrip.js) */
  const LITE = { id: 'ledline', name: 'LED 라인', color: '#ffcf7a', sw: 10, sh: 6 };
  const mat = (id) => SHEETS.find((s) => s.id === id) || BARS.find((b) => b.id === id) || (id === 'led' ? LED : id === 'ledline' ? LITE : null);
  const LS = () => App.ledstrip;
  /** LED 라인 부재들: 점들(절대 [x, y, z])을 잇는 선분마다 하나. sp: ledstrip.spec(p), run: 이어진 구간 이름 */
  function ledParts(pts, sp, run, n = 'LED 라인') {
    const out = [];
    for (let i = 0; i + 1 < pts.length; i++) {
      if (Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1], pts[i + 1][2] - pts[i][2]) < 1) continue;
      out.push({ s: 'bar', n, m: 'ledline', role: 'lite', a: pts[i].map(r1), b: pts[i + 1].map(r1), lt: sp.type, k: sp.k, pf: sp.prof, run, c: sp.color });
    }
    return out;
  }

  /* ── 부재 만들기 도우미 ── */
  const box = (n, m, x, y, z, w, d, h, o = {}) => ({ s: 'box', n, m, role: 'panel', x: r1(x), y: r1(y), z: r1(z), w: r1(w), d: r1(d), h: r1(h), ...o });
  /** 축을 따라 놓인 막대 (각재·파이프): axis 방향 길이 len, 단면은 자재의 sw×sh. 자리는 가장 작은 구석 */
  function rail(n, m, axis, x, y, z, len, o = {}) {
    const b = bar(m), sw = b.sw, sh = b.sh;
    // 세로대(z): 단면 sw(X) × sh(Y) · 가로대(x): 단면 sh(Z) × sw(Y) · 깊이 방향(y): 단면 sw(X) × sh(Z)
    const dims = axis === 'z' ? [sw, sh, len] : axis === 'x' ? [len, sw, sh] : [sw, len, sh];
    return { s: 'box', n, m, role: 'bar', axis, x: r1(x), y: r1(y), z: r1(z), w: r1(dims[0]), d: r1(dims[1]), h: r1(dims[2]), ...o };
  }
  const brace = (n, m, a, b, o = {}) => ({ s: 'bar', n, m, role: 'bar', a: a.map(r1), b: b.map(r1), ...o });

  /* ── 곡선·다각형 부재 (아치 벽·니치·아치문, 육각 상판, 사다리꼴 옆판) ──
     poly: 윤곽(다각형)을 한 축으로 민 판. { s: 'poly', x, y, z, w, d, h, pts: [[u, v]…], ax } — ax가 없으면 'y': 앞에서 본 윤곽을 Y로 d만큼 (윤곽 점은 (x + u, z + v))
     arc:  곡선을 따라 휘어 붙이는 띠(휨합판). { s: 'arc', x, y, z, w, d, h, t, pts, ax } — pts는 곡선(열린 선), 띠는 곡선의 왼쪽(왼→오른쪽으로 갈 때 위·바깥)으로 두께 t
     ax 'z': 위에서 본 윤곽(u = X, v = Y)을 Z로 밂 (상판) · ax 'x': 옆에서 본 윤곽(u = Y, v = Z)을 X로 밂 (옆판)
     둘 다 x·y·z·w·d·h(둘러싼 상자)를 가져서 옮기기·크기 계산·끌기는 상자와 같게 됨 */
  const PLANE = { x: [1, 2], y: [0, 2], z: [0, 1] }; // 윤곽이 놓인 면의 두 축 (u, v) — 미는 축은 나머지 하나
  /** 다각형·띠의 면 두 축과 미는 축: [u축, v축, 미는 축] */
  const planeOf = (q) => { const [ku, kv] = PLANE[q.ax] || PLANE.y; return [ku, kv, 3 - ku - kv]; };
  /** 면의 두 축 값과 미는 축 값 → 부재 좌표 [x, y, z] */
  const planePt = (ax, u, v, a) => { const [ku, kv] = PLANE[ax] || PLANE.y, p = [0, 0, 0]; p[ku] = u; p[kv] = v; p[3 - ku - kv] = a; return p; };
  function norm2(pts) {
    let mx = Infinity, mz = Infinity, Mx = -Infinity, Mz = -Infinity;
    pts.forEach(([u, v]) => { if (u < mx) mx = u; if (v < mz) mz = v; if (u > Mx) Mx = u; if (v > Mz) Mz = v; });
    return { pts: pts.map(([u, v]) => [r1(u - mx), r1(v - mz)]), ox: mx, oz: mz, w: r1(Mx - mx), h: r1(Mz - mz) };
  }
  /* ── 다각형의 둥근 모서리와 휜 변: rv(꼭짓점마다 반지름 mm) · bw(변 i = 점 i → i+1 마다 휘는 깊이 mm, 점 차례로 갈 때 왼쪽이 +).
     pts는 그대로 ‘조절점’이고, 그림·3D·넓이는 펼친 윤곽(expandOutline)으로 — 꼭짓점을 끌어도 둥근 모양이 따라감 ── */
  const curvy = (q) => !!q && ((Array.isArray(q.rv) && q.rv.some((r) => r > 0)) || (Array.isArray(q.bw) && q.bw.some((b) => Math.abs(b) > 0.05)));
  /** 변 A→B를 깊이 s만큼 휜 호의 가운데 점들 (끝점은 빼고). 깊이는 변 길이의 0.95배까지 */
  function bulgePts(A, B, s0) {
    const dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy);
    if (L < 1e-6 || Math.abs(s0) < 0.05) return [];
    const s = Math.max(-L * 0.95, Math.min(L * 0.95, s0)), nx = -dy / L, ny = dx / L, mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2;
    const R = (L * L / 4 + s * s) / (2 * Math.abs(s)), k = s - Math.sign(s) * R, cx = mx + nx * k, cy = my + ny * k;
    const TAU = Math.PI * 2, nm = (a) => ((a % TAU) + TAU) % TAU;
    const a0 = Math.atan2(A[1] - cy, A[0] - cx), ccw = nm(Math.atan2(B[1] - cy, B[0] - cx) - a0), dm = nm(Math.atan2(my + ny * s - cy, mx + nx * s - cx) - a0);
    const sweep = dm < ccw ? ccw : ccw - TAU, N = 2 * Math.max(2, Math.min(20, Math.ceil(Math.abs(sweep) / (Math.PI / 10)))); // 짝수: 호 꼭대기가 늘 점 하나 (둘러싼 네모가 정확히)
    const out = [];
    for (let i = 1; i < N; i++) { const a = a0 + (sweep * i) / N; out.push([cx + R * Math.cos(a), cy + R * Math.sin(a)]); }
    return out;
  }
  /** 꼭짓점 V(이웃 A·B)를 반지름 r로 둥글게 한 호 (두 접점 포함). 반지름은 양쪽 변의 반까지로 줄임 */
  function filletPts(A, V, B, r0) {
    const ax = A[0] - V[0], ay = A[1] - V[1], bx = B[0] - V[0], by = B[1] - V[1], la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
    if (la < 1e-6 || lb < 1e-6) return null;
    const u1 = [ax / la, ay / la], u2 = [bx / lb, by / lb], th = Math.acos(Math.max(-1, Math.min(1, u1[0] * u2[0] + u1[1] * u2[1])));
    if (th < 0.02 || th > Math.PI - 0.02) return null;
    let t = r0 / Math.tan(th / 2), r = r0;
    const tmax = Math.min(la, lb) * 0.5;
    if (t > tmax) { t = tmax; r = t * Math.tan(th / 2); }
    const T1 = [V[0] + u1[0] * t, V[1] + u1[1] * t], T2 = [V[0] + u2[0] * t, V[1] + u2[1] * t];
    const bl = Math.hypot(u1[0] + u2[0], u1[1] + u2[1]) || 1, dc = r / Math.sin(th / 2), C = [V[0] + ((u1[0] + u2[0]) / bl) * dc, V[1] + ((u1[1] + u2[1]) / bl) * dc];
    const a0 = Math.atan2(T1[1] - C[1], T1[0] - C[0]);
    let sw = Math.atan2(T2[1] - C[1], T2[0] - C[0]) - a0;
    while (sw > Math.PI) sw -= 2 * Math.PI;
    while (sw < -Math.PI) sw += 2 * Math.PI;
    const N = Math.max(2, Math.min(18, Math.ceil(Math.abs(sw) / (Math.PI / 18)))), out = [T1];
    for (let i = 1; i < N; i++) { const a = a0 + (sw * i) / N; out.push([C[0] + r * Math.cos(a), C[1] + r * Math.sin(a)]); }
    out.push(T2);
    return out;
  }
  /** 조절점 P(절대 좌표)와 rv·bw → 펼친 윤곽. 휜 변에 닿은 꼭짓점은 둥글게 하지 않음 */
  function expandOutline(P, rv, bw) {
    const n = P.length, bend = (i) => (Array.isArray(bw) ? +bw[i] || 0 : 0), out = [];
    for (let i = 0; i < n; i++) {
      const r = Array.isArray(rv) ? +rv[i] || 0 : 0, ip = (i + n - 1) % n, j = (i + 1) % n;
      const f = r > 0 && Math.abs(bend(ip)) <= 0.05 && Math.abs(bend(i)) <= 0.05 ? filletPts(P[ip], P[i], P[j], r) : null;
      if (f) out.push(...f); else out.push(P[i]);
      out.push(...bulgePts(P[i], P[j], bend(i)));
    }
    return out;
  }
  /** norm2와 같되, 둘러싼 네모는 실제 윤곽(둥근 모서리·휜 변을 펼친 것)으로 (o: { rv, bw }).
      둥근 꼭짓점의 조절점은 윤곽 밖에 떠 있으므로 범위에 넣지 않음 — 넣으면 크기·치수가 실제보다 커짐 (3.15) */
  function norm2c(P, o) {
    if (!curvy(o)) return norm2(P);
    let mx = Infinity, mz = Infinity, Mx = -Infinity, Mz = -Infinity;
    expandOutline(P, o.rv, o.bw).forEach(([u, v]) => { if (u < mx) mx = u; if (v < mz) mz = v; if (u > Mx) Mx = u; if (v > Mz) Mz = v; });
    mx = r1(mx); mz = r1(mz); // 0.1mm로 맞춘 기준: 고칠 때마다 조절점이 조금씩 밀리지 않게
    return { pts: P.map(([u, v]) => [r1(u - mx), r1(v - mz)]), ox: mx, oz: mz, w: r1(Mx - mx), h: r1(Mz - mz) };
  }
  /* ── 구멍 (3.17): 판을 뚫는 원·네모 hl: [{ k: 'c'(원, 지름 w) | 'r'(네모 w×h, 모서리 반지름 r, 돌린 각 a°), u, v }]
     u·v는 구멍 가운데 — pts처럼 둘러싼 네모의 왼쪽 아래에서 잰 값. 3D는 윤곽 띠에서 구멍 자리를 비우고(polyStrips),
     그림은 윤곽을 마주 보는 그림에 구멍 고리, 다른 그림에는 숨은선. 윤곽 밖으로 나가거나 다른 구멍과 겹친 구멍은 빼고 만듦 ── */
  const HOLE_N = 40; // 원 구멍의 토막 수
  /** 구멍 하나의 고리 (절대 좌표, 반시계): 가운데 (cu, cv) */
  function holeRing(h, cu, cv) {
    if (h.k !== 'r') { const r = Math.max(0.5, (+h.w || 0) / 2); return Array.from({ length: HOLE_N }, (_, i) => { const t = (i / HOLE_N) * Math.PI * 2; return [cu + r * Math.cos(t), cv + r * Math.sin(t)]; }); }
    const w = Math.max(1, +h.w || 0), hh = Math.max(1, +h.h || 0), rr = Math.max(0, Math.min(+h.r || 0, w / 2, hh / 2)), a = ((+h.a || 0) * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a), loc = [];
    if (rr < 0.05) loc.push([-w / 2, -hh / 2], [w / 2, -hh / 2], [w / 2, hh / 2], [-w / 2, hh / 2]);
    else [[w / 2 - rr, -hh / 2 + rr, -Math.PI / 2], [w / 2 - rr, hh / 2 - rr, 0], [-w / 2 + rr, hh / 2 - rr, Math.PI / 2], [-w / 2 + rr, -hh / 2 + rr, Math.PI]].forEach(([x, y, s]) => {
      for (let i = 0; i <= 8; i++) { const t = s + (i / 8) * (Math.PI / 2), p = [x + rr * Math.cos(t), y + rr * Math.sin(t)], l = loc[loc.length - 1]; if (!l || Math.hypot(p[0] - l[0], p[1] - l[1]) > 0.01) loc.push(p); }
    });
    if (loc.length > 3 && Math.hypot(loc[0][0] - loc[loc.length - 1][0], loc[0][1] - loc[loc.length - 1][1]) < 0.01) loc.pop();
    return loc.map(([x, y]) => [cu + x * ca - y * sa, cv + x * sa + y * ca]);
  }
  const inPoly = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const segCross = (a, b, c, d) => { const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]), d1 = o(a, b, c), d2 = o(a, b, d), d3 = o(c, d, a), d4 = o(c, d, b); return d1 * d2 < 0 && d3 * d4 < 0; };
  const ringsCross = (A, B) => A.some((a, i) => { const a2 = A[(i + 1) % A.length]; return B.some((b, j) => segCross(a, a2, b, B[(j + 1) % B.length])); });
  /** 구멍들: [{ h(저장된 값), ring(절대 고리), ok(윤곽 안에 들고 앞 구멍과 안 겹침) }] */
  function holeRings(q) {
    if (!q || q.s !== 'poly' || !Array.isArray(q.hl) || !q.hl.length) return [];
    const [ku, kv] = planeOf(q), lo = [q.x, q.y, q.z], O = outline2(q), good = [];
    return q.hl.map((h) => {
      const ring = holeRing(h, lo[ku] + (+h.u || 0), lo[kv] + (+h.v || 0));
      const ok = ring.every(([x, y]) => inPoly(O, x, y)) && !ringsCross(O, ring) && good.every((G) => !ringsCross(G, ring) && !inPoly(G, ring[0][0], ring[0][1]) && !inPoly(ring, G[0][0], G[0][1]));
      if (ok) good.push(ring);
      return { h, ring, ok };
    });
  }
  /** 실제로 뚫리는 구멍 고리들 (절대 좌표, 그 면 두 축) */
  const holes2 = (q) => holeRings(q).filter((r) => r.ok).map((r) => r.ring);
  /** 구멍의 가운데를 절대 자리로 (옮기기·돌리기·뒤집기에서 조절점과 같이 바꾼 뒤 polyOn의 o.hla로 넘김). 없으면 null */
  const holesAbs = (q) => { if (!q || !Array.isArray(q.hl) || !q.hl.length) return null; const [ku, kv] = planeOf(q), lo = [q.x, q.y, q.z]; return q.hl.map((h) => ({ ...h, u: lo[ku] + (+h.u || 0), v: lo[kv] + (+h.v || 0) })); };
  /** 부재표 덧말의 구멍: 크기별 개수 ('Ø60 ×2, 100×40 R20') — 실제로 뚫리는 것만. 없으면 '' */
  /** 구멍 하나의 크기 글: 'Ø60', '100×40 R20' */
  const holeText = (h) => (h.k === 'r' ? `${r1(h.w)}×${r1(h.h)}${h.r > 0 ? ` R${r1(h.r)}` : ''}` : `Ø${r1(h.w)}`);
  function holeNote(q) {
    const cnt = new Map();
    holeRings(q).forEach(({ h, ok }) => { if (!ok) return; const t = holeText(h); cnt.set(t, (cnt.get(t) || 0) + 1); });
    return [...cnt].map(([t, n]) => (n > 1 ? `${t} ×${n}` : t)).join(', ');
  }
  /** 도면·구멍 자리 표의 크기 글: 90° 돌린 네모는 그 그림에 보이는 대로 가로×세로, 다른 각은 ‘· 30°’를 붙임 */
  const holeLabel = (h) => { const a = +h.a || 0; if (h.k === 'r' && Math.abs(Math.abs(a) - 90) < 0.05) return holeText({ ...h, w: h.h, h: h.w }); return `${holeText(h)}${h.k === 'r' && Math.abs(a) > 0.05 ? ` · ${r1(a)}°` : ''}`; };
  const HOLE_VIEW = { y: 'front', z: 'top', x: 'side' }; // 윤곽 면 → 구멍을 마주 보는 그림
  const HOLE_ENDS = { front: ['왼쪽', '아래'], top: ['왼쪽', '앞'], side: ['앞', '아래'] }; // 구멍 자리를 재는 판의 두 끝
  /** 설계의 구멍 목록 (도면의 H 번호 · 부재표의 ‘구멍 자리’ 표): 실제로 뚫리는 것만, 부재 차례 → 구멍 차례.
      [{ no, q, i, h, view, ends, u, v, turned }] — u·v는 판(둘러싼 네모)의 ends 두 끝에서 구멍 가운데까지 */
  function holeList(B) {
    const out = [];
    ((B && B.parts) || []).forEach((q) => {
      if (q.role !== 'panel') return;
      const view = HOLE_VIEW[q.ax || 'y'] || 'front';
      holeRings(q).forEach((r, i) => { if (r.ok) out.push({ no: out.length + 1, q, i, h: r.h, view, ends: HOLE_ENDS[view], u: r1(+r.h.u || 0), v: r1(+r.h.v || 0), turned: turned(q) }); });
    });
    return out;
  }
  /** o.hla(절대 가운데의 구멍)를 새 둘러싼 네모 (ou, ov) 기준의 hl로 */
  const relHoles = (o, ou, ov) => {
    if (!o || !('hla' in o)) return o;
    const { hla, ...rest } = o;
    return Array.isArray(hla) && hla.length ? { ...rest, hl: hla.map((h) => ({ ...h, u: r1(h.u - ou), v: r1(h.v - ov), ...(h.k === 'r' ? { a: r1(((((+h.a || 0) + 180) % 360) + 360) % 360 - 180) || undefined } : {}) })) } : { ...rest, hl: undefined };
  };
  /** 구멍 값 다듬기 (저장된 것): 원(지름)·네모(가로·세로·모서리 반지름·각도), 20개까지. 없으면 null */
  function cleanHoles(a) {
    if (!Array.isArray(a)) return null;
    const f = (v) => (Number.isFinite(+v) ? r1(+v) : null), lim = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const out = a.slice(0, 20).map((h) => {
      if (!h || typeof h !== 'object') return null;
      const u = f(h.u), v = f(h.v), w = f(h.w);
      if (u == null || v == null || !(w > 0)) return null;
      if (h.k !== 'r') return { k: 'c', u, v, w: lim(w, 2, 5000) };
      const W = lim(w, 2, 5000), H = lim(f(h.h) || W, 2, 5000), r = lim(f(h.r) || 0, 0, Math.min(W, H) / 2), ang = f(h.a) || 0;
      return { k: 'r', u, v, w: W, h: H, ...(r > 0 ? { r } : {}), ...(Math.abs(ang) > 0.05 ? { a: r1((((ang + 180) % 360) + 360) % 360 - 180) } : {}) };
    }).filter(Boolean);
    return out.length ? out : null;
  }
  /** 둘러싼 네모 그대로인 그린 다각형 판 (꼭짓점 넷, 곡선 없음) — 부재표에서는 그냥 네모 판 (구멍을 내려고 바꾼 것) */
  const rectPoly = (q) => {
    if (!q || q.s !== 'poly' || !q.pg || curvy(q) || !Array.isArray(q.pts) || q.pts.length !== 4) return false;
    const [ku, kv] = planeOf(q), z = [q.w, q.d, q.h];
    return Math.abs(polyArea(q.pts) - z[ku] * z[kv]) < Math.max(1, z[ku] * z[kv] * 1e-6);
  };
  /** 구멍을 낼 수 있는 판으로 바꾼 값 (3.17): 네모 판 → 가장 얇은 쪽으로 민 네모 다각형, 둥근 모서리 판·원판 → 모서리 R인 네모 다각형.
      다각형은 {} (그대로). 돌린 것·타원·막대·띠는 null */
  function holeable(q) {
    if (!q || rotated(q) || tilted(q)) return null;
    if (q.s === 'poly') return {};
    const z = [q.w, q.d, q.h], lo = [q.x, q.y, q.z];
    let ka, rv = null;
    if (q.s === 'rnd') {
      const [ku, kv] = RND_AX[q.ax] || RND_AX.z, a = z[ku] / 2, b = z[kv] / 2;
      ka = 3 - ku - kv;
      if (q.full) { if (Math.abs(a - b) > 0.5) return null; rv = [a, a, a, a]; } // 원만 (타원은 못 바꿈)
      else { const r = Math.max(0, Math.min(+q.r || 0, a, b)); if (r >= 0.5) rv = [r, r, r, r]; }
    } else if (!q.s || q.s === 'box') ka = z.indexOf(Math.min(...z));
    else return null;
    const ax = 'xyz'[ka], [ku, kv] = PLANE[ax], U = z[ku], V = z[kv];
    const P = polyOn(ax, q.n, q.m, [[lo[ku], lo[kv]], [lo[ku] + U, lo[kv]], [lo[ku] + U, lo[kv] + V], [lo[ku], lo[kv] + V]], lo[ka], z[ka], rv ? { rv } : {});
    return { s: 'poly', x: P.x, y: P.y, z: P.z, w: P.w, d: P.d, h: P.h, pts: P.pts, ax: ax === 'y' ? undefined : ax, pg: true, rv: rv || undefined, r: undefined, full: undefined };
  }
  /** 윤곽 다각형(절대 [x, z])으로 판 하나: Y로 y부터 두께 d. o.hla: 절대 가운데의 구멍 → hl */
  function poly(n, m, P, y, d, o = {}) {
    const N = norm2c(P, o);
    return { s: 'poly', n, m, role: 'panel', x: r1(N.ox), y: r1(y), z: r1(N.oz), w: Math.max(1, N.w), d: r1(d), h: Math.max(1, N.h), pts: N.pts, ...relHoles(o, N.ox, N.oz) };
  }
  /** 다른 면의 다각형 판: ax 면의 윤곽 P(절대 [u, v])를 그 축으로 a0부터 두께 t만큼 밂. ax 'y'는 poly()와 같음 */
  function polyOn(ax, n, m, P, a0, t, o = {}) {
    if (ax !== 'x' && ax !== 'z') return poly(n, m, P, a0, t, o);
    const N = norm2c(P, o), [ku, kv] = PLANE[ax], lo = [0, 0, 0], sz = [0, 0, 0];
    lo[ku] = N.ox; lo[kv] = N.oz; lo[3 - ku - kv] = a0;
    sz[ku] = Math.max(1, N.w); sz[kv] = Math.max(1, N.h); sz[3 - ku - kv] = t;
    return { s: 'poly', n, m, role: 'panel', ax, x: r1(lo[0]), y: r1(lo[1]), z: r1(lo[2]), w: r1(sz[0]), d: r1(sz[1]), h: r1(sz[2]), pts: N.pts, ...relHoles(o, N.ox, N.oz) };
  }
  /** 곡선(절대 [x, z])의 띠 다각형: 곡선 + 왼쪽으로 t만큼 띄운 선(거꾸로) */
  function bandOf(C, t) {
    const n = C.length, off = C.map((p, i) => {
      const a = C[Math.max(0, i - 1)], b = C[Math.min(n - 1, i + 1)];
      let dx = b[0] - a[0], dz = b[1] - a[1];
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      return [p[0] - dz * t, p[1] + dx * t];
    });
    return [...C, ...off.reverse()];
  }
  /** 곡선을 따라 휘어 붙이는 띠: Y로 y부터 깊이 d, 곡선에서 바깥으로 두께 t */
  function arcPart(n, m, C, y, d, t, o = {}) {
    const N = norm2(bandOf(C, t));
    return { s: 'arc', n, m, role: 'panel', x: r1(N.ox), y: r1(y), z: r1(N.oz), w: Math.max(1, N.w), d: r1(d), h: Math.max(1, N.h), t: r1(t), pts: C.map(([u, v]) => [r1(u - N.ox), r1(v - N.oz)]), ...o };
  }
  /** 다른 면의 휘는 띠: ax 면의 곡선 C(절대 [u, v])를 따라, 그 축으로 a0부터 폭 len. 띠는 곡선의 왼쪽으로 두께 t (둥근 카운터 앞판) */
  function arcOn(ax, n, m, C, a0, len, t, o = {}) {
    if (ax !== 'x' && ax !== 'z') return arcPart(n, m, C, a0, len, t, o);
    const N = norm2(bandOf(C, t)), [ku, kv] = PLANE[ax], lo = [0, 0, 0], sz = [0, 0, 0];
    lo[ku] = N.ox; lo[kv] = N.oz; lo[3 - ku - kv] = a0;
    sz[ku] = Math.max(1, N.w); sz[kv] = Math.max(1, N.h); sz[3 - ku - kv] = len;
    return { s: 'arc', n, m, role: 'panel', ax, x: r1(lo[0]), y: r1(lo[1]), z: r1(lo[2]), w: r1(sz[0]), d: r1(sz[1]), h: r1(sz[2]), t: r1(t), pts: C.map(([u, v]) => [r1(u - N.ox), r1(v - N.oz)]), ...o };
  }
  /** 윤곽 (그 면 두 축의 절대 좌표 — ax가 없으면 앞에서 본 [x, z]) */
  const outline2 = (q) => {
    if (q.s !== 'poly' && q.s !== 'arc') return [[q.x, q.z], [q.x + q.w, q.z], [q.x + q.w, q.z + q.h], [q.x, q.z + q.h]];
    const [ku, kv] = planeOf(q), lo = [q.x, q.y, q.z], P = q.pts.map(([u, v]) => [lo[ku] + u, lo[kv] + v]);
    return q.s === 'poly' ? (curvy(q) ? expandOutline(P, q.rv, q.bw) : P) : bandOf(P, q.t);
  };
  /** 다각형·띠의 미는 축 범위 [a0, a1]과 두께(판은 미는 길이, 띠는 t) */
  const spanOf = (q) => { const ka = planeOf(q)[2], a0 = [q.x, q.y, q.z][ka]; return [a0, a0 + [q.w, q.d, q.h][ka]]; };
  /** 다각형의 넓이 (mm²) */
  const polyArea = (P) => { let A = 0; P.forEach((p, i) => { const r = P[(i + 1) % P.length]; A += p[0] * r[1] - r[0] * p[1]; }); return Math.abs(A) / 2; };
  /** 휘어 붙이는 띠의 길이 (곡선을 따라) */
  const arcLen = (q) => { let L = 0; for (let i = 0; i + 1 < q.pts.length; i++) L += Math.hypot(q.pts[i + 1][0] - q.pts[i][0], q.pts[i + 1][1] - q.pts[i][1]); return L; };
  /* ── 자유 회전: 한 축으로 기운 상자는 ra·rd, 두 방향 이상으로 돌린 것(또는 다각형·둥근 판을 그 면 밖으로 돌린 것)은 회전 행렬 rm
     (행 우선 9개, 둘러싼 상자 x·y·z·w·d·h의 가운데를 축으로). 그림마다 마주 보는 축: 정면 y · 평면 z · 측면 x (그 그림에서 화면 반시계가 +) ── */
  const VIEW_AX = { front: 'y', top: 'z', side: 'x' };
  const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  /** 축 ax의 면(PLANE[ax])에서 deg도 돌리는 행렬 (ku → kv 쪽이 +) */
  function planeRot(ax, deg) {
    const [ku, kv] = PLANE[ax] || PLANE.y, t = (deg * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t), M = I3.slice();
    M[ku * 3 + ku] = c; M[ku * 3 + kv] = -s; M[kv * 3 + ku] = s; M[kv * 3 + kv] = c;
    return M;
  }
  const mul3 = (A, B) => { const o = new Array(9).fill(0); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) o[i * 3 + j] += A[i * 3 + k] * B[k * 3 + j]; return o; };
  const apply3 = (M, v) => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]];
  const rotAbout = (M, c, p) => { const r = apply3(M, [p[0] - c[0], p[1] - c[1], p[2] - c[2]]); return [c[0] + r[0], c[1] + r[1], c[2] + r[2]]; };
  /** 회전 행렬인지 (행이 단위 길이이고 서로 직각, 뒤집힘 없음) */
  function isRot(M) {
    if (!Array.isArray(M) || M.length !== 9 || !M.every((v) => Number.isFinite(v))) return false;
    const row = (i) => [M[i * 3], M[i * 3 + 1], M[i * 3 + 2]], d = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], r = [row(0), row(1), row(2)];
    const det = r[0][0] * (r[1][1] * r[2][2] - r[1][2] * r[2][1]) - r[0][1] * (r[1][0] * r[2][2] - r[1][2] * r[2][0]) + r[0][2] * (r[1][0] * r[2][1] - r[1][1] * r[2][0]);
    return r.every((a) => Math.abs(d(a, a) - 1) < 2e-3) && Math.abs(d(r[0], r[1])) < 2e-3 && Math.abs(d(r[0], r[2])) < 2e-3 && Math.abs(d(r[1], r[2])) < 2e-3 && det > 0.99;
  }
  /** 행렬이 한 축만으로 도는 것이면 { ra, rd }, 돌지 않으면 null, 두 방향 이상이면 false */
  function asSingle(M) {
    for (const ax of ['x', 'y', 'z']) {
      const [ku, kv] = PLANE[ax], k = 3 - ku - kv;
      if (Math.abs(M[k * 3 + k] - 1) < 1e-4 && [ku, kv].every((j) => Math.abs(M[k * 3 + j]) < 1e-4 && Math.abs(M[j * 3 + k]) < 1e-4)) {
        let rd = (Math.atan2(M[kv * 3 + ku], M[ku * 3 + ku]) * 180) / Math.PI;
        rd = Math.round(rd * 10) / 10;
        if (rd <= -180) rd += 360;
        return Math.abs(rd) < 0.05 || Math.abs(Math.abs(rd) - 360) < 0.05 ? null : { ra: ax, rd };
      }
    }
    return false;
  }
  /** 회전 행렬을 가진 부재인지 (막대는 끝 점을 돌리므로 없음) */
  const rotated = (q) => !!q && q.s !== 'bar' && Array.isArray(q.rm) && q.rm.length === 9;
  /** 어떤 식으로든 돌아간 부재 (한 축으로 기운 상자 · 회전 행렬) */
  const turned = (q) => tilted(q) || rotated(q);
  /** 부재의 회전 행렬 (안 돌았으면 null) */
  const rotOf = (q) => (rotated(q) ? q.rm : tilted(q) ? planeRot(q.ra, q.rd) : null);
  const normDeg = (d) => { let v = ((((d + 180) % 360) + 360) % 360) - 180; if (v === -180) v = 180; return Math.round(v * 10) / 10; };
  /** 행렬이 축끼리만 바꾸는 것(90°씩)이면 { p: 축 i가 가는 축, sg: 부호 }, 아니면 null */
  function signedPerm(M) {
    const p = [-1, -1, -1], sg = [0, 0, 0];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
      const v = M[i * 3 + j];
      if (Math.abs(Math.abs(v) - 1) < 1e-4) { if (p[j] >= 0) return null; p[j] = i; sg[j] = Math.sign(v); } else if (Math.abs(v) > 1e-4) return null;
    }
    return p.every((x) => x >= 0) && new Set(p).size === 3 ? { p, sg } : null;
  }
  /** 90°씩 돌린 것은 회전 없이 축만 바꾼 부재로: 상자·둥근 판은 치수(와 둥근 면의 축)를, 다각형·띠는 윤곽이 놓인 면을 바꿈. 가운데는 그대로 */
  function axisTurn(q, M, P) {
    const cen = [q.x + q.w / 2, q.y + q.d / 2, q.z + q.h / 2], sz = [q.w, q.d, q.h], ns = [0, 0, 0];
    for (let i = 0; i < 3; i++) ns[P.p[i]] = sz[i];
    const clear = { ra: undefined, rd: undefined, rm: undefined, mv: undefined, mo: undefined, mx: undefined };
    if (q.s === 'poly' || q.s === 'arc') {
      const [ku, kv, ka] = planeOf(q), nka = P.p[ka], nax = 'xyz'[nka], [nu, nv] = PLANE[nax], lo = [q.x, q.y, q.z];
      let abs = q.pts.map(([u, v]) => { const r = rotAbout(M, cen, planePt(q.ax, lo[ku] + u, lo[kv] + v, cen[ka])); return [r[nu], r[nv]]; });
      const det2 = M[nu * 3 + ku] * M[nv * 3 + kv] - M[nu * 3 + kv] * M[nv * 3 + ku], t = sz[ka], a0 = cen[nka] - t / 2;
      if (q.s === 'arc') { if (det2 < 0) abs = abs.reverse(); const A = arcOn(nax, q.n, q.m, abs, a0, t, q.t); return { x: A.x, y: A.y, z: A.z, w: A.w, d: A.d, h: A.h, pts: A.pts, ax: nax === 'y' ? undefined : nax, ...clear }; }
      const bw = Array.isArray(q.bw) && det2 < 0 ? q.bw.map((b) => -b) : q.bw; // 면 안에서 뒤집히면 왼쪽·오른쪽이 바뀜
      const HA = holesAbs(q), hla = HA && HA.map((h) => { // 구멍도 같이: 가운데를 돌리고, 네모는 방향(각)도
        const r = rotAbout(M, cen, planePt(q.ax, h.u, h.v, cen[ka])), o = { ...h, u: r[nu], v: r[nv] };
        if (h.k === 'r') { const a = ((+h.a || 0) * Math.PI) / 180, dv3 = apply3(M, planePt(q.ax, Math.cos(a), Math.sin(a), 0)); o.a = (Math.atan2(dv3[nv], dv3[nu]) * 180) / Math.PI; }
        return o;
      });
      const Q = polyOn(nax, q.n, q.m, abs, a0, t, { rv: q.rv, bw, ...(hla ? { hla } : {}) });
      return { x: Q.x, y: Q.y, z: Q.z, w: Q.w, d: Q.d, h: Q.h, pts: Q.pts, ax: nax === 'y' ? undefined : nax, ...(bw ? { bw } : {}), ...(hla ? { hl: Q.hl } : {}), ...clear };
    }
    const out = { x: r1(cen[0] - ns[0] / 2), y: r1(cen[1] - ns[1] / 2), z: r1(cen[2] - ns[2] / 2), w: r1(ns[0]), d: r1(ns[1]), h: r1(ns[2]), ...clear };
    if (q.s === 'rnd') out.ax = 'xyz'[P.p['xyz'.indexOf(q.ax || 'z')]];
    return out;
  }
  /** 고친 값: 부재(저장된 모습) q를 축 ax(그 축을 마주 보는 그림의 화면 반시계가 +)로 deg도 돌림. 가운데는 그대로.
      막대는 끝 점을, 다각형·띠는 그 면에서 돌리면 점을, 상자는 한 축이면 ra·rd를, 그 밖은 회전 행렬을 바꿈. 바꿀 것이 없으면 {} */
  function rotateBy(q, ax, deg) {
    if (!q || !PLANE[ax] || !Number.isFinite(deg) || Math.abs(deg) < 1e-6) return {};
    const R = planeRot(ax, deg), [ku, kv] = PLANE[ax];
    if (q.s === 'bar') {
      const c = [0, 1, 2].map((k) => (q.a[k] + q.b[k]) / 2), turn = (p) => rotAbout(R, c, p).map(r1);
      return { a: turn(q.a), b: turn(q.b) };
    }
    const cen = [q.x + q.w / 2, q.y + q.d / 2, q.z + q.h / 2], off = { mv: undefined, mo: undefined, mx: undefined };
    if ((q.s === 'poly' || q.s === 'arc') && !rotated(q) && (q.ax === 'x' || q.ax === 'z' ? q.ax : 'y') === ax) { // 윤곽이 놓인 면에서: 점을 돌림
      const lo = [q.x, q.y, q.z], ka = 3 - ku - kv, c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180);
      const abs = q.pts.map(([u, v]) => { const du = lo[ku] + u - cen[ku], dv = lo[kv] + v - cen[kv]; return [cen[ku] + du * c - dv * s, cen[kv] + du * s + dv * c]; });
      const HA = q.s === 'poly' ? holesAbs(q) : null, hla = HA && HA.map((h) => { const du = h.u - cen[ku], dv = h.v - cen[kv]; return { ...h, u: cen[ku] + du * c - dv * s, v: cen[kv] + du * s + dv * c, ...(h.k === 'r' ? { a: (+h.a || 0) + deg } : {}) }; }); // 구멍도 같이 돌림
      const sz = [q.w, q.d, q.h], P = q.s === 'poly' ? polyOn(q.ax || 'y', q.n, q.m, abs, lo[ka], sz[ka], { rv: q.rv, bw: q.bw, ...(hla ? { hla } : {}) }) : arcOn(q.ax || 'y', q.n, q.m, abs, lo[ka], sz[ka], q.t);
      return { x: P.x, y: P.y, z: P.z, w: P.w, d: P.d, h: P.h, pts: P.pts, ...(q.s === 'poly' ? {} : { t: P.t }), ...(hla ? { hl: P.hl } : {}) };
    }
    const M = mul3(R, rotOf(q) || I3).map((v) => Math.round(v * 1e6) / 1e6), perm = signedPerm(M);
    if (perm) return axisTurn(q, M, perm); // 90°씩: 축만 바꾼 반듯한 부재로 (곧게 돌아온 것 포함)
    const one = q.s === 'box' ? asSingle(M) : false;
    if (one) return { ra: one.ra, rd: one.rd, rm: undefined, ...off };
    return { rm: M, ra: undefined, rd: undefined, ...off };
  }
  /** 고친 값: 지금 그림에서 좌우(h) 또는 위아래(v)로 뒤집기. 상자는 가운데에 대칭이라 회전으로 바꿔 둠. 못 뒤집으면 null */
  function flipBy(q, view, dir) {
    const AXV = { front: [0, 2], top: [0, 1], side: [1, 2] }[view] || [0, 2], k = dir === 'v' ? AXV[1] : AXV[0];
    if (q.s === 'bar') { const c = (q.a[k] + q.b[k]) / 2, f = (p) => p.map((v, i) => (i === k ? r1(2 * c - v) : v)); return { a: f(q.a), b: f(q.b) }; }
    if ((q.s === 'poly' || q.s === 'arc') && !rotated(q)) {
      const [ku, kv, ka] = planeOf(q);
      if (k === ka) return {}; // 두께 쪽으로 뒤집기: 판 모양은 그대로
      const lo = [q.x, q.y, q.z], sz = [q.w, q.d, q.h], c = lo[k] + sz[k] / 2;
      const abs = q.pts.map(([u, v]) => { const p = [0, 0, 0]; p[ku] = lo[ku] + u; p[kv] = lo[kv] + v; p[k] = 2 * c - p[k]; return [p[ku], p[kv]]; });
      if (q.s === 'arc') { const P = arcOn(q.ax || 'y', q.n, q.m, abs.reverse(), lo[ka], sz[ka], q.t); return { x: P.x, y: P.y, z: P.z, w: P.w, d: P.d, h: P.h, pts: P.pts }; }
      const bw = Array.isArray(q.bw) ? q.bw.map((b) => -b) : undefined; // 거울에 비치면 왼쪽·오른쪽이 바뀜
      const HA = holesAbs(q), hla = HA && HA.map((h) => { // 구멍도 거울에 비친 자리로 (네모는 각도 뒤집기)
        const p = [0, 0, 0]; p[ku] = h.u; p[kv] = h.v; p[k] = 2 * c - p[k];
        return { ...h, u: p[ku], v: p[kv], ...(h.k === 'r' ? { a: k === ku ? 180 - (+h.a || 0) : -(+h.a || 0) } : {}) };
      });
      const P = polyOn(q.ax || 'y', q.n, q.m, abs, lo[ka], sz[ka], { rv: q.rv, bw, ...(hla ? { hla } : {}) });
      return { x: P.x, y: P.y, z: P.z, w: P.w, d: P.d, h: P.h, pts: P.pts, ...(bw ? { bw } : {}), ...(hla ? { hl: P.hl } : {}) };
    }
    const R = rotOf(q);
    if (!R) return {}; // 돌지 않은 상자·둥근 판: 뒤집어도 같음
    if (q.s !== 'box' && q.s !== 'rnd') return null;
    const F = I3.slice(); F[k * 3 + k] = -1;
    // 뒤집은 돌린 상자 = (F · R · S) 로 돈 상자. S는 상자 자기 축 하나를 뒤집는 것 (상자는 자기 축에 대칭) — 뒤집힘 없는 회전이 되게 고름
    const S = I3.slice(); S[0] = -1;
    const M = mul3(mul3(F, R), S).map((v) => Math.round(v * 1e6) / 1e6), perm = signedPerm(M);
    if (perm) return axisTurn(q, M, perm);
    const one = q.s === 'box' ? asSingle(M) : false;
    if (one) return { ra: one.ra, rd: one.rd, rm: undefined };
    return { rm: M, ra: undefined, rd: undefined };
  }
  /** 부재의 겉면들 (돌린 것은 돌린 자리): [{ pts: [[x, y, z]…], n: 바깥 방향, soft }] — 돌린(rm) 부재를 그릴 때 */
  function solidFaces(q) {
    const R = rotated(q) ? q.rm : null, cen = [q.x + q.w / 2, q.y + q.d / 2, q.z + q.h / 2], out = [];
    const add = (pts, n, soft, holes) => out.push({ pts: R ? pts.map((p) => rotAbout(R, cen, p)) : pts, n: R ? apply3(R, n) : n, ...(soft ? { soft: true } : {}), ...(holes && holes.length ? { holes: R ? holes.map((h) => h.map((p) => rotAbout(R, cen, p))) : holes } : {}) });
    if (q.s !== 'poly' && q.s !== 'arc' && q.s !== 'rnd') {
      const c = rawCorners(q);
      [[0, 3, 2, 1, [0, 0, -1]], [4, 5, 6, 7, [0, 0, 1]], [0, 1, 5, 4, [0, -1, 0]], [1, 2, 6, 5, [1, 0, 0]], [2, 3, 7, 6, [0, 1, 0]], [3, 0, 4, 7, [-1, 0, 0]]].forEach(([a, b, e, f, n]) => add([c[a], c[b], c[e], c[f]], n));
      return out;
    }
    let O, ku, kv, ka, a0, a1, P3;
    if (q.s === 'rnd') { [ku, kv] = RND_AX[q.ax] || RND_AX.z; ka = 3 - ku - kv; O = rndOutline(q); a0 = [q.x, q.y, q.z][ka]; a1 = a0 + [q.w, q.d, q.h][ka]; P3 = (p, a) => rndPoint(q, p[0], p[1], a); }
    else { [ku, kv, ka] = planeOf(q); O = outline2(q); [a0, a1] = spanOf(q); P3 = (p, a) => planePt(q.ax, p[0], p[1], a); }
    let A = 0;
    O.forEach((p, i) => { const r = O[(i + 1) % O.length]; A += p[0] * r[1] - r[0] * p[1]; });
    const nA = [0, 0, 0], nB = [0, 0, 0]; nA[ka] = -1; nB[ka] = 1;
    const HL = q.s === 'poly' ? holes2(q) : []; // 구멍 (3.17): 윤곽 두 면에 고리로
    add(O.map((p) => P3(p, a0)), nA, false, HL.map((h) => h.map((p) => P3(p, a0)))); add(O.map((p) => P3(p, a1)), nB, false, HL.map((h) => h.map((p) => P3(p, a1))));
    const soft = O.length > 8;
    O.forEach((p, i) => {
      const r = O[(i + 1) % O.length], du = r[0] - p[0], dv = r[1] - p[1], l = Math.hypot(du, dv);
      if (l < 1e-6) return;
      const n = [0, 0, 0]; n[ku] = (A > 0 ? dv : -dv) / l; n[kv] = (A > 0 ? -du : du) / l;
      add([P3(p, a0), P3(r, a0), P3(r, a1), P3(p, a1)], n, soft);
    });
    return out;
  }
  /** 다각형을 세로 띠로 나눔: [[xa, xb, 아래a, 아래b, 위a, 위b]…] — 띠 안에는 꼭짓점이 없어서 위·아래 선이 곧음 (3D 모형용).
      H: 구멍 고리들 (3.17) — 구멍 자리는 띠가 끊김 (안팎을 번갈아 세는 규칙) */
  function polyStrips(P, H = []) {
    const R = [P, ...H.filter((h) => Array.isArray(h) && h.length >= 3)];
    const xs = [...new Set(R.flat().map((p) => Math.round(p[0] * 100) / 100))].sort((a, b) => a - b), out = [];
    for (let i = 0; i + 1 < xs.length; i++) {
      const xa = xs[i], xb = xs[i + 1];
      if (xb - xa < 0.01) continue;
      const xm = (xa + xb) / 2, hits = [];
      for (const Rg of R) for (let j = 0; j < Rg.length; j++) {
        const p = Rg[j], q = Rg[(j + 1) % Rg.length];
        if ((p[0] <= xm) === (q[0] <= xm)) continue;
        const k = (q[1] - p[1]) / (q[0] - p[0]), at = (x) => p[1] + k * (x - p[0]);
        hits.push({ m: at(xm), a: at(xa), b: at(xb) });
      }
      hits.sort((u, v) => u.m - v.m);
      for (let j = 0; j + 1 < hits.length; j += 2) out.push([xa, xb, hits[j].a, hits[j].b, hits[j + 1].a, hits[j + 1].b]);
    }
    return out;
  }
  /* ── 둥근 부재 ('rnd'): 둘러싼 상자(x·y·z·w·d·h)를 축 ax 쪽으로 본 면이 둥근 모양 (그 축으로 밀어낸 판·기둥).
     full이면 원·타원, 아니면 모서리 반지름 r(mm). 예) 원형 테이블 상판(ax 'z'), 둥근 기둥(ax가 긴 축), 둥근 간판(ax 'y') ── */
  const RND_AX = { x: [1, 2], y: [0, 2], z: [0, 1] }; // 둥근 면의 두 축 (u, v)
  /** 둥근 면의 윤곽: 그 면 두 축의 절대 좌표(mm), 반시계. 원·타원은 48점, 모서리 R은 모서리마다 8토막 */
  function rndOutline(q) {
    const [ku, kv] = RND_AX[q.ax] || RND_AX.z, lo = [q.x, q.y, q.z], sz = [q.w, q.d, q.h];
    const u0 = lo[ku], u1 = lo[ku] + sz[ku], v0 = lo[kv], v1 = lo[kv] + sz[kv];
    const a = (u1 - u0) / 2, b = (v1 - v0) / 2, cu = u0 + a, cv = v0 + b;
    if (q.full) { const n = 48; return Array.from({ length: n }, (_, i) => { const t = (i / n) * Math.PI * 2 - Math.PI / 2; return [cu + a * Math.cos(t), cv + b * Math.sin(t)]; }); }
    const r = Math.max(0, Math.min(q.r || 0, a, b));
    if (r < 0.5) return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    const out = [], k = 8;
    [[u1 - r, v0 + r, -Math.PI / 2], [u1 - r, v1 - r, 0], [u0 + r, v1 - r, Math.PI / 2], [u0 + r, v0 + r, Math.PI]].forEach(([cx, cy, t0]) => {
      for (let i = 0; i <= k; i++) { const t = t0 + (i / k) * (Math.PI / 2); out.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]); }
    });
    return out;
  }
  /** 둥근 면의 두 축 값과 밀어낸 축 값 → 부재 좌표 [x, y, z] */
  const rndPoint = (q, u, v, a) => { const [ku, kv] = RND_AX[q.ax] || RND_AX.z, p = [0, 0, 0]; p[ku] = u; p[kv] = v; p[3 - ku - kv] = a; return p; };
  /** 3D 모형을 만들 육면체들 (각각 corners와 같은 차례의 여덟 구석) */
  /** 세로 띠 하나(polyStrips의 한 줄)를 축 ax로 a0~a1 민 육면체 (구석 차례는 상자와 같게: 아래 넷 → 위 넷) */
  const stripHex = (ax, [ua, ub, ba, bb, ta, tb], a0, a1) => (ax === 'x' ? [[a0, ua, ba], [a1, ua, ba], [a1, ub, bb], [a0, ub, bb], [a0, ua, ta], [a1, ua, ta], [a1, ub, tb], [a0, ub, tb]]
    : ax === 'y' ? [[ua, a0, ba], [ub, a0, bb], [ub, a1, bb], [ua, a1, ba], [ua, a0, ta], [ub, a0, tb], [ub, a1, tb], [ua, a1, ta]]
      : [[ua, ba, a0], [ub, bb, a0], [ub, tb, a0], [ua, ta, a0], [ua, ba, a1], [ub, bb, a1], [ub, tb, a1], [ua, ta, a1]]);
  function hexes(q) {
    const H = baseHexes(q);
    if (!rotated(q)) return H;
    const cen = [q.x + q.w / 2, q.y + q.d / 2, q.z + q.h / 2];
    return H.map((hx) => hx.map((p) => rotAbout(q.rm, cen, p)));
  }
  function baseHexes(q) {
    const y0 = q.y, y1 = q.y + q.d;
    if (q.s === 'rnd') { // 둥근 면을 띠로 나눠 밀어냄 (구석 차례는 상자와 같게: 아래 넷(낮은 z) → 위 넷)
      const [ku, kv] = RND_AX[q.ax] || RND_AX.z, ka = 3 - ku - kv, a0 = [q.x, q.y, q.z][ka], a1 = a0 + [q.w, q.d, q.h][ka];
      return polyStrips(rndOutline(q)).filter((st) => st[4] - st[2] > 0.2 || st[5] - st[3] > 0.2).map((st) => stripHex(q.ax === 'x' || q.ax === 'y' ? q.ax : 'z', st, a0, a1));
    }
    const side = (q.s === 'poly' || q.s === 'arc') && (q.ax === 'x' || q.ax === 'z'); // 앞이 아닌 면(위·옆)에 놓인 윤곽
    if (q.s === 'poly') {
      const HL = holes2(q); // 구멍 (3.17): 띠가 구멍 자리에서 끊김
      if (side) { const [a0, a1] = spanOf(q); return polyStrips(outline2(q), HL).filter((s) => s[4] - s[2] > 0.2 || s[5] - s[3] > 0.2).map((st) => stripHex(q.ax, st, a0, a1)); }
      return polyStrips(outline2(q), HL).filter((s) => s[4] - s[2] > 0.2 || s[5] - s[3] > 0.2)
        .map(([xa, xb, ba, bb, ta, tb]) => [[xa, y0, ba], [xb, y0, bb], [xb, y1, bb], [xa, y1, ba], [xa, y0, ta], [xb, y0, tb], [xb, y1, tb], [xa, y1, ta]]);
    }
    if (q.s === 'arc') {
      if (side) { // 곡선 토막마다 육면체: 미는 방향을 뒤집어 놓아 바깥 면이 바깥을 보게 (앞 면의 띠와 같은 손 방향)
        const [ku, kv] = planeOf(q), lo = [q.x, q.y, q.z], [a0, a1] = spanOf(q), P3 = (p, a) => planePt(q.ax, p[0], p[1], a);
        const C = q.pts.map(([u, v]) => [lo[ku] + u, lo[kv] + v]), n = C.length, O = bandOf(C, q.t).slice(n).reverse(), out = [];
        for (let i = 0; i + 1 < n; i++) {
          const a = C[i], b = C[i + 1], c = O[i], e = O[i + 1];
          out.push([P3(a, a1), P3(b, a1), P3(b, a0), P3(a, a0), P3(c, a1), P3(e, a1), P3(e, a0), P3(c, a0)]);
        }
        return out;
      }
      const C = q.pts.map(([u, v]) => [q.x + u, q.z + v]), n = C.length, O = bandOf(C, q.t).slice(n).reverse(), out = [];
      for (let i = 0; i + 1 < n; i++) {
        const a = C[i], b = C[i + 1], c = O[i], e = O[i + 1];
        out.push([[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], [c[0], y0, c[1]], [e[0], y0, e[1]], [e[0], y1, e[1]], [c[0], y1, c[1]]]);
      }
      return out;
    }
    return [rotated(q) ? rawCorners(q) : corners(q)];
  }

  /* ── 종류별 만들기: p(값) → { parts, hw: [{ n, q }], info: [[이름, 값, 덧말]] } ── */
  const num = (v, def, lo, hi) => { const n = Number(v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : def; };
  const int = (v, def, lo, hi) => Math.round(num(v, def, lo, hi));

  /* 마감 색 (몸통·문짝): 자재는 그대로 두고 겉 색만 — 도면·3D·부재표(색마다 따로 묶음)에 쓰임 */
  const FINISHES = [
    { id: 'none', name: '자재 색 그대로', color: null },
    { id: 'white', name: '화이트', color: '#f4f3ef' }, { id: 'ivory', name: '아이보리', color: '#ece5d6' }, { id: 'beige', name: '베이지', color: '#d9cdb8' },
    { id: 'lgray', name: '라이트 그레이', color: '#cfd2d4' }, { id: 'gray', name: '그레이', color: '#8f969c' }, { id: 'dgray', name: '다크 그레이', color: '#555b61' }, { id: 'black', name: '블랙', color: '#2b2e31' },
    { id: 'maple', name: '메이플', color: '#e3c99a' }, { id: 'oak', name: '오크', color: '#cfa46c' }, { id: 'walnut', name: '월넛', color: '#7a5235' },
    { id: 'navy', name: '네이비', color: '#2f3e57' }, { id: 'green', name: '딥 그린', color: '#3d5547' },
  ];
  const finish = (id) => FINISHES.find((f) => f.id === id) || FINISHES[0];
  /** 부재에 마감 색을 입힘 (자재 색 그대로면 손대지 않음) */
  const paint = (q, f) => (f && f.color ? { ...q, c: f.color, fin: f.name } : q);
  /** 문짝 한 장의 경첩 수: 높이에 따라 (900까지 2 · 1600까지 3 · 2000까지 4 · 그 위 5) */
  const hingesFor = (h) => (h <= 900 ? 2 : h <= 1600 ? 3 : h <= 2000 ? 4 : 5);
  /** 서랍 레일 길이: 몸통 깊이에 들어가는 규격 (250~600, 50 단위) */
  const slideFor = (depth) => Math.max(250, Math.min(600, Math.floor((depth - 10) / 50) * 50));
  const addHw = (hw, n, q) => { if (!(q > 0)) return; const e = hw.find((h) => h.n === n); if (e) e.q += q; else hw.push({ n, q }); };
  /** 문짝 (여닫이): 3D에서 경첩 쪽으로 열림. hinge 'l'(왼쪽 경첩)|'r' */
  function doorPart(S, f, x, y, z, w, h, hinge, o = {}) {
    return paint(box('문짝', S.id, x, y, z, w, S.t, h, { door: true, eb: 2 * (w + h), an: { t: 'door', ax: [hinge === 'l' ? x : x + w, y], dir: hinge === 'l' ? -1 : 1, out: [0, -1] }, ...o }), f);
  }
  /** 서랍 하나: 앞판 + 통(옆판 2·앞뒤판 2·밑판) + 레일. 안쪽 폭 wi(몸통 옆판 사이), 앞판은 fx~fx+fw. inner: 문 뒤에 숨는 속서랍
      돌려주는 값: 부재들 (같은 dr 번호끼리 3D에서 함께 나옴) */
  let drawerSeq = 0;
  function drawerParts(o) {
    const { S, fDoor, xi, wi, yb, Dc, z, h, fx, fw, fy, hw, inner } = o; // 서랍 통(옆판·앞뒤판·밑판)은 자재 색 그대로
    const id = ++drawerSeq, T = sheet('ply15'), tb = T.t, B5 = sheet('ply5');
    const len = slideFor(Dc), boxW = wi - 26, boxH = Math.max(60, Math.min(h - 56, 250)), bx = xi + 13, by = yb + (inner ? 22 : 2), bz = z + 26;
    const an = { t: 'drawer', v: [0, -1], max: Math.min(len * 0.8, 420) };
    const tag = { dr: id, an };
    const out = [
      paint(box(inner ? '속서랍 앞판' : '서랍 앞판', S.id, fx, fy, z, fw, S.t, h, { front: true, eb: 2 * (fw + h), ...tag }), fDoor),
      box('서랍 옆판', T.id, bx, by, bz, tb, len, boxH, { eb: len, ...tag }), box('서랍 옆판', T.id, bx + boxW - tb, by, bz, tb, len, boxH, { eb: len, ...tag }),
      box('서랍 앞뒤판', T.id, bx + tb, by, bz, boxW - 2 * tb, tb, boxH, { eb: boxW - 2 * tb, ...tag }), box('서랍 앞뒤판', T.id, bx + tb, by + len - tb, bz, boxW - 2 * tb, tb, boxH, { eb: boxW - 2 * tb, ...tag }),
      box('서랍 밑판', B5.id, bx, by, bz - B5.t, boxW, len, B5.t, tag),
    ];
    addHw(hw, `서랍 레일 ${len}mm (1조)`, 1);
    addHw(hw, '손잡이', inner ? 0 : 1);
    return out;
  }

  /** 손잡이: 문짝·서랍 앞판마다 막대 손잡이 하나. 사 오는 철물이라 그림·3D에만 나오고 부재표에는 ‘손잡이’ 개수로만 들어감.
      문짝과 함께 열리고(같은 an) 문을 떼면 같이 사라짐(door). 전체 크기에는 넣지 않음(hd) */
  const lum = (hex) => { const v = parseInt(String(hex || '#dddddd').replace('#', ''), 16) || 0; return (0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255; };
  function handles(parts) {
    const out = [], P = 20, T = 12; // 앞으로 나온 길이, 굵기
    parts.forEach((q) => {
      if ((q.s !== 'box' && q.s !== 'poly') || !q.an || q.role !== 'panel') return;
      const isDoor = !!q.door, isFront = !!q.front && !/^속서랍/.test(q.n);
      if (!isDoor && !isFront) return;
      const o = q.an.t === 'door' ? q.an.out || [0, -1] : q.an.v;         // 앞면이 보는 쪽
      const alongX = Math.abs(o[1]) > 0.5;                                 // 앞면이 X와 나란한가 (뒷벽 줄·보통 가구)
      const fw = alongX ? q.w : q.d, fh = q.h, u0 = alongX ? q.x : q.y;    // 앞면 폭·높이·시작
      let hu, hz, hl, hh;
      if (isDoor) { // 세로 손잡이: 경첩 반대쪽 끝에서 40 안쪽. 상부장은 아래쪽, 키 큰 문은 손 닿는 높이(1,050), 하부장은 위쪽
        const L = Math.min(160, fh - 80);
        if (L < 40 || fw < 90) return;
        const hingeAtStart = Math.abs((alongX ? q.an.ax[0] : q.an.ax[1]) - u0) < 1;
        hu = hingeAtStart ? u0 + fw - 40 - T : u0 + 40;
        const top = q.z + fh, zc = q.z >= 1250 ? q.z + 50 + L / 2 : fh > 1250 ? Math.min(Math.max(1050, q.z + 60 + L / 2), top - 60 - L / 2) : top - 50 - L / 2;
        hz = zc - L / 2; hl = T; hh = L;
      } else if (fw < 160) { // 좁은 앞판 (망장): 세로로, 위쪽
        const L = Math.min(160, fh - 80);
        if (L < 40 || fw < 40) return;
        hu = u0 + fw / 2 - T / 2; hz = q.z + fh - 60 - L; hl = T; hh = L;
      } else { // 서랍: 가로로, 앞판 위쪽 가운데
        const L = Math.min(160, fw - 60);
        if (fh < 50) return;
        hu = u0 + fw / 2 - L / 2; hz = q.z + fh - Math.min(50, fh / 2) - T / 2; hl = L; hh = T;
      }
      const b = alongX ? { x: hu, y: o[1] < 0 ? q.y - P : q.y + q.d, z: hz, w: hl, d: P, h: hh } : { x: o[0] > 0 ? q.x + q.w : q.x - P, y: hu, z: hz, w: P, d: hl, h: hh };
      const c0 = [q.x + q.w / 2, q.y + q.d / 2, q.z + q.h / 2];
      out.push({ s: 'box', n: '손잡이', m: 'fix', role: 'fix', hd: true, c: lum(q.c || (mat(q.m) || {}).color) < 0.4 ? '#c9ced3' : '#565c63', metal: true,
        x: r1(b.x), y: r1(b.y), z: r1(b.z), w: r1(b.w), d: r1(b.d), h: r1(b.h), an: q.an, pc: c0.map(r1), ...(isDoor ? { door: true } : { front: true }), ...(q.dr != null ? { dr: q.dr } : {}), ...(q.hide ? { hide: true } : {}) }); // 숨긴 문짝의 손잡이도 같이 (3.20)
    });
    return out;
  }
  const HANDLES = [['bar', '막대 손잡이'], ['none', '없음 (푸시·홈)']];
  /** 만든 부재에 손잡이를 닮. ‘없음’이면 철물표의 손잡이를 푸시 래치로 바꿔 셈 */
  function withHandles(parts, hw, p) {
    if (p && p.handle === 'none') { hw.forEach((h) => { if (h.n === '손잡이') h.n = '푸시 래치 (누르면 열림)'; }); return; }
    parts.push(...handles(parts));
  }

  function cabinet(p) {
    const W = num(p.W, 800, 200, 4000), H = num(p.H, 850, 200, 3000), D = num(p.D, 400, 150, 1200);
    const S = sheet(p.mat), t = S.t, back = p.back && p.back !== 'none' ? sheet(p.back) : null, tb = back ? back.t : 0;
    const doors = int(p.doors, 0, 0, 6), shelves = int(p.shelves, 1, 0, 12), dividers = int(p.dividers, 0, 0, 8);
    const plinth = num(p.plinth, 0, 0, 300);
    const fB = finish(p.body), fD = finish(p.doorc);
    const Hc0 = H - plinth - 2 * t;
    // 서랍: 아래에서부터 n단 (한 단 높이 어림 180, 몸통 안 높이의 70%까지)
    let nd = int(p.drawers, 0, 0, 8);
    const dzone = nd ? Math.min(Hc0 * 0.7, nd * 180) : 0;
    if (nd && dzone / nd < 90) nd = Math.max(0, Math.floor(dzone / 90));
    const fronts = doors || nd;
    const td = fronts ? t : 0, y0 = fronts ? td + 2 : 0;          // 문짝·서랍이 있으면 몸통은 앞판 두께 + 2mm 뒤에서 시작
    const Dc = D - y0 - tb;                                        // 몸통 판의 깊이 (뒤판은 뒤에 덧댐)
    const parts = [], hw = [];
    if (Dc < 50 || W - 2 * t < 50 || Hc0 < 50) return { parts, hw, info: [['치수', '너무 작음', '폭·높이·깊이를 키워 주세요']] };
    const P = (q) => paint(q, fB);
    parts.push(P(box('옆판', S.id, 0, y0, 0, t, Dc, H, { eb: H })), P(box('옆판', S.id, W - t, y0, 0, t, Dc, H, { eb: H })));
    parts.push(P(box('지판', S.id, t, y0, plinth, W - 2 * t, Dc, t, { eb: W - 2 * t })), P(box('천판', S.id, t, y0, H - t, W - 2 * t, Dc, t, { eb: W - 2 * t })));
    if (plinth >= 30) parts.push(P(box('걸레받이', S.id, t, y0 + 40, 0, W - 2 * t, t, plinth)));
    if (back) parts.push(box('뒤판', back.id, 0, y0 + Dc, plinth, W, tb, H - plinth));
    const Wc = W - 2 * t, Hc = Hc0, bw = (Wc - dividers * t) / (dividers + 1);
    for (let i = 0; i < dividers; i++) parts.push(P(box('칸막이', S.id, t + bw * (i + 1) + t * i, y0, plinth + t, t, Dc, Hc, { eb: Hc })));
    // 서랍 칸 위에 가로 판(서랍 덮개) → 그 위가 선반 칸
    const zs0 = plinth + t + (nd ? dzone : 0);
    const Hs = H - t - zs0 - (nd ? t : 0);
    const sd = Math.max(50, Dc - 20), gap = (Hs - shelves * t) / (shelves + 1);
    for (let b = 0; b <= dividers; b++) {
      const bx = t + (bw + t) * b;
      if (nd) {
        parts.push(P(box('서랍 덮개판', S.id, bx, y0, zs0, bw, Dc, t, { eb: bw })));
        const g = 3, fh = dzone / nd, fx = b === 0 ? g : bx - t / 2 + g / 2, fx1 = b === dividers ? W - g : bx + bw + t / 2 - g / 2;
        for (let j = 0; j < nd; j++) parts.push(...drawerParts({ S, fDoor: fD, fBody: fB, xi: bx, wi: bw, yb: y0, Dc, z: plinth + (j ? fh * j + g / 2 : g), h: fh - (j ? g : g * 1.5), fx, fw: fx1 - fx, fy: 0, hw }));
      }
      if (gap >= 40) for (let j = 0; j < shelves; j++) parts.push(P(box('선반', S.id, bx + 1, y0 + (Dc - sd), zs0 + (nd ? t : 0) + gap * (j + 1) + t * j, bw - 2, sd, t, { eb: bw - 2 })));
    }
    if (p.rod) parts.push(rail('옷걸이 봉', 'rod25', 'x', t, y0 + Dc / 2 - 12.5, H - t - 80 - 25, bw, { thin: true }));
    if (doors) {
      const g = 3, dw = (W - g * (doors + 1)) / doors, z0 = plinth + (nd ? dzone + t / 2 : 0) + g, dh = H - z0 - g;
      for (let i = 0; i < doors; i++) parts.push(doorPart(S, fD, g + (dw + g) * i, 0, z0, dw, dh, doors === 1 ? 'l' : i % 2 ? 'r' : 'l'));
      addHw(hw, '경첩 (싱크 경첩)', hingesFor(dh) * doors);
      addHw(hw, '손잡이', doors);
    }
    if (shelves && gap >= 40) addHw(hw, '선반 다보', shelves * (dividers + 1) * 4);
    if (p.rod) addHw(hw, '봉 브래킷', 2);
    if (p.ledShelf && p.ledShelf !== 'none' && App.ledstrip) { // LED (선택): 선반마다 아래 앞쪽 · 칸 천장(천판 아래)
      const sp = App.ledstrip.spec(p);
      if (p.ledShelf === 'under') parts.filter((q) => q.n === '선반').forEach((q, i) => parts.push(...ledParts([[q.x + 10, q.y + 15, q.z - 5], [q.x + q.w - 10, q.y + 15, q.z - 5]], sp, `S${i}`)));
      else for (let b2 = 0; b2 <= dividers; b2++) { const bx = t + (bw + t) * b2; parts.push(...ledParts([[bx + 10, y0 + 15, H - t - 6], [bx + bw - 10, y0 + 15, H - t - 6]], sp, `T${b2}`)); }
    }
    withHandles(parts, hw, p);
    const spec = [fB.color ? `몸통: ${fB.name}` : '', fD.color && fronts ? `문짝·서랍 앞판: ${fD.name}` : ''].filter(Boolean);
    return {
      parts, hw, spec,
      info: [['안쪽 폭', `${r1(bw)} mm`, dividers ? `${dividers + 1}칸` : ''], ['선반 사이', shelves && gap >= 40 ? `${r1(gap)} mm` : '-', shelves ? `칸마다 ${shelves}장` : '선반 없음'], ['몸통 깊이', `${r1(Dc)} mm`, fronts ? `문짝 ${td}T + 2 뺌` : ''],
        ...(nd ? [['서랍', `${nd * (dividers + 1)}개`, `앞판 높이 약 ${Math.round(dzone / nd)} mm · 레일 ${slideFor(Dc)} mm`]] : [])],
    };
  }

  /* 테이블의 상판 모양·다리 모양 (네모 상판 + 곧은 다리가 아닐 때는 tableX가 만듦) */
  const TABLE_TOPS = [['rect', '네모'], ['rr', '둥근 모서리'], ['round', '원형·타원'], ['hex', '육각'], ['oct', '팔각'], ['trap', '사다리꼴 (앞이 좁게)'], ['ell', 'ㄱ자 (코너 책상)']];
  const TABLE_LEGS = [['straight', '곧은 다리'], ['taper', '테이퍼 (끝이 가늘게)'], ['splay', '벌어진 다리 (끝이 가늘게)'], ['x', 'X자 다리 (양 끝)'], ['cross', '가운데 기둥 + 십자 받침']];
  /** 다리 막대: 위 → 바닥. 끝 단면이 기울어 바닥 아래로 내려간 만큼 끝을 올림 */
  function legBar(n, m, top, bot, tp) {
    const mk = (b) => brace(n, m, top, b, tp < 1 ? { tp } : {});
    let q = mk(bot);
    const low = Math.min(...corners(q).slice(4).map((c) => c[2]));
    if (low < bot[2] - 0.05) q = mk([bot[0], bot[1], bot[2] + (bot[2] - low)]);
    return q;
  }
  /** 비스듬한 막대의 끝 단면이 z0 아래·z1 위로 나가지 않게 양 끝을 길이 방향으로 줄임 (바닥·상판에 닿는 다리) */
  function fitBar(q, z0, z1) {
    const c = corners(q), len = lenOf(q) || 1, u = q.b.map((v, i) => (v - q.a[i]) / len);
    if (Math.abs(u[2]) < 0.05) return q;
    const pull = (pt, pts, dir) => {
      const need = Math.max(z0 - Math.min(...pts.map((v) => v[2])), Math.max(...pts.map((v) => v[2])) - z1);
      return need > 0.05 ? pt.map((v, i) => r1(v + (dir * u[i] * need) / Math.abs(u[2]))) : pt;
    };
    return { ...q, a: pull(q.a, c.slice(0, 4), 1), b: pull(q.b, c.slice(4), -1) };
  }
  function tableX(p, shape, legs) {
    const W = num(p.W, 1200, 300, 4000), D = num(p.D, 600, 300, 2000), H = num(p.H, 720, 200, 1500);
    const T = sheet(p.top), tt = T.t, L = bar(p.leg), inset = num(p.inset, 30, 0, 300), lh = H - tt, cx = W / 2, cy = D / 2;
    const parts = [], zt = r1(H - tt), rnd = (o) => ({ s: 'rnd', n: '상판', m: T.id, role: 'panel', x: 0, y: 0, z: zt, w: r1(W), d: r1(D), h: tt, ax: 'z', ...o });
    const trapK = Math.min(W * 0.15, W / 2 - 150);
    if (shape === 'round') parts.push(rnd({ full: true, r: 0 }));
    else if (shape === 'rr') parts.push(rnd({ r: r1(num(p.rr, 60, 5, Math.min(W, D) / 2)) }));
    else if (shape === 'hex') parts.push(polyOn('z', '상판', T.id, [[0, D / 2], [W / 4, 0], [(3 * W) / 4, 0], [W, D / 2], [(3 * W) / 4, D], [W / 4, D]], H - tt, tt, { pg: true }));
    else if (shape === 'oct') { const c = Math.min(W, D) * 0.2929; parts.push(polyOn('z', '상판', T.id, [[c, 0], [W - c, 0], [W, c], [W, D - c], [W - c, D], [c, D], [0, D - c], [0, c]], H - tt, tt, { pg: true })); }
    else if (shape === 'trap') parts.push(polyOn('z', '상판', T.id, [[trapK, 0], [W - trapK, 0], [W, D], [0, D]], H - tt, tt, { pg: true }));
    else parts.push(box('상판', T.id, 0, 0, H - tt, W, D, tt));
    // 다리 자리 (상판 밑 가운데 점): 네모·둥근 모서리는 들여쓰기만큼, 원·육각·팔각은 상판 안쪽으로
    const inner = shape === 'round' || shape === 'oct' ? 0.6 : shape === 'hex' ? 0.56 : 0;
    const ax = inner ? (W / 2) * inner : W / 2 - inset - L.sw / 2 - (shape === 'trap' ? trapK * 0.5 : 0), ay = inner ? (D / 2) * inner : D / 2 - inset - L.sh / 2;
    if (ax < L.sw || ay < L.sh || lh < 100) return { parts, hw: [], info: [['치수', '너무 작음', '다리가 들어갈 자리가 없습니다']] };
    const tops = [[cx - ax, cy - ay], [cx + ax, cy - ay], [cx - ax, cy + ay], [cx + ax, cy + ay]];
    const hw = [], info = [];
    if (legs === 'cross') { // 가운데 기둥 + 바닥·상판 밑 십자 받침
      const bl = Math.min(W, D) * 0.62, tl = Math.min(W, D) * 0.5;
      parts.push(rail('십자 받침 (바닥)', L.id, 'x', cx - bl / 2, cy - L.sw / 2, 0, bl), rail('십자 받침 (바닥)', L.id, 'y', cx - L.sw / 2, cy - bl / 2, 0, bl));
      parts.push(rail('가운데 기둥', L.id, 'z', cx - L.sw / 2, cy - L.sh / 2, L.sh, lh - 2 * L.sh));
      parts.push(rail('십자 받침 (상판 밑)', L.id, 'x', cx - tl / 2, cy - L.sw / 2, lh - L.sh, tl), rail('십자 받침 (상판 밑)', L.id, 'y', cx - L.sw / 2, cy - tl / 2, lh - L.sh, tl));
      hw.push({ n: '상판 고정 철물 (8자 철물)', q: 4 }, { n: L.metal ? '받침 캡 (바닥)' : '받침 굽 (펠트)', q: 4 });
      info.push(['기둥 길이', `${r1(lh - 2 * L.sh)} mm`, L.name], ['십자 받침', `${r1(bl)} / ${r1(tl)} mm`, '바닥 / 상판 밑 · 가운데에서 반턱으로 겹침']);
    } else if (legs === 'x') { // X자 다리: 양 끝에서 두 막대가 엇갈림 + 가운데를 잇는 가로대
      [cx - ax, cx + ax].forEach((x) => {
        parts.push(fitBar(brace('X자 다리', L.id, [x - L.sw / 2, cy - ay, 0], [x - L.sw / 2, cy + ay, lh - L.sh]), 0, lh - L.sh), fitBar(brace('X자 다리', L.id, [x + L.sw / 2, cy + ay, 0], [x + L.sw / 2, cy - ay, lh - L.sh]), 0, lh - L.sh));
        parts.push(rail('상판 받침 (옆)', L.id, 'y', x - L.sw / 2, cy - ay - L.sh / 2, lh - L.sh, 2 * ay + L.sh));
      });
      parts.push(rail('가로대 (가운데)', L.id, 'x', cx - ax + L.sw, cy - L.sw / 2, (lh - L.sh) / 2 - L.sh / 2, 2 * ax - 2 * L.sw));
      hw.push({ n: '상판 고정 철물 (8자 철물)', q: 6 }, { n: '볼트·너트 (X자 가운데)', q: 2 }, { n: L.metal ? '다리 캡 (바닥)' : '다리 굽 (펠트)', q: 4 });
      info.push(['X자 다리', `${r1(lenOf(parts[parts.length - 2 - 3]))} mm`, `${L.name} · 4개 · 가운데에서 엇갈림 (끝은 바닥·받침에 맞춰 비스듬히)`]);
    } else {
      const tp = legs === 'straight' ? 1 : num(p.taper, 60, 30, 100) / 100, k = legs === 'splay' ? Math.tan((num(p.splay, 8, 0, 25) * Math.PI) / 180) : 0;
      let len = lh;
      tops.forEach(([x, y]) => {
        if (legs === 'straight') { parts.push(rail('다리', L.id, 'z', x - L.sw / 2, y - L.sh / 2, 0, lh)); return; }
        const q = legBar('다리', L.id, [x, y, lh], [x + Math.sign(x - cx) * k * lh * Math.SQRT1_2, y + Math.sign(y - cy) * k * lh * Math.SQRT1_2, 0], tp);
        parts.push(q); len = lenOf(q);
      });
      if (p.apron !== false) { // 위 가로대: 다리 윗자리 사이
        const z = lh - L.sh, lx = 2 * ax - L.sw, ly = 2 * ay - L.sh;
        if (lx > 20) parts.push(rail('가로대 (앞·뒤)', L.id, 'x', cx - ax + L.sw / 2, cy - ay - L.sw / 2, z, lx), rail('가로대 (앞·뒤)', L.id, 'x', cx - ax + L.sw / 2, cy + ay - L.sw / 2, z, lx));
        if (ly > 20) parts.push(rail('가로대 (옆)', L.id, 'y', cx - ax - L.sw / 2, cy - ay + L.sh / 2, z, ly), rail('가로대 (옆)', L.id, 'y', cx + ax - L.sw / 2, cy - ay + L.sh / 2, z, ly));
      }
      hw.push({ n: L.metal ? '상판 고정 브래킷' : '상판 고정 철물 (8자 철물)', q: 6 }, { n: L.metal ? '다리 캡 (바닥)' : '다리 굽 (펠트)', q: 4 });
      info.push(['다리 길이', `${r1(len)} mm`, `${L.name}${tp < 1 ? ` · 끝 ${Math.round(tp * 100)}%로 가늘게` : ''}${k ? ` · ${r1(num(p.splay, 8, 0, 25))}° 벌어짐` : ''}`], ['다리 사이', `${r1(2 * ax - L.sw)} × ${r1(2 * ay - L.sh)} mm`, '상판 밑에서 안쪽 치수']);
    }
    const b0 = bounds(parts); // 벌어진 다리가 상판 밖으로 나가면 왼쪽·앞 끝이 0이 되게 옮김
    const dx = b0.min[0] < -0.05 ? -b0.min[0] : 0, dy = b0.min[1] < -0.05 ? -b0.min[1] : 0;
    const moved = dx || dy ? parts.map((q) => (q.s === 'bar' ? { ...q, a: [r1(q.a[0] + dx), r1(q.a[1] + dy), q.a[2]], b: [r1(q.b[0] + dx), r1(q.b[1] + dy), q.b[2]] } : { ...q, x: r1(q.x + dx), y: r1(q.y + dy) })) : parts;
    info.unshift(['상판', `${r1(W)} × ${r1(D)} mm`, `${(TABLE_TOPS.find((x) => x[0] === shape) || TABLE_TOPS[0])[1]} · ${T.name}`]);
    const bm = bounds(moved);
    return { parts: moved, hw, info, cam: -0.6, chain: { x: [0, r1(bm.max[0])], y: [0, r1(bm.max[1])], z: [0, r1(lh), r1(H)] } };
  }

  /** 테이블·책상: 상판·다리 모양에 따라 tablePlain·tableX가 만들고, 서랍·아래 선반을 골랐으면 tableExtras가 더함 */
  function table(p) {
    const shape = TABLE_TOPS.some((x) => x[0] === p.shape) ? p.shape : 'rect', legs = TABLE_LEGS.some((x) => x[0] === p.legs) ? p.legs : 'straight';
    if (shape === 'ell') return tableEll(p, legs === 'taper' ? 'taper' : 'straight'); // ㄱ자: 다리는 곧게 서는 것만
    const nd = int(p.drawers, 0, 0, 4), low = !!p.shelf2;
    const extra = (nd > 0 || low) && tableCanExtra({ shape, legs }); // 서랍·아래 선반: 네모(둥근 모서리) 상판 + 곧게 선 다리(곧은·테이퍼)일 때
    const q = extra ? { ...p, ...(nd > 0 ? { apron: false } : {}), ...(low ? { stretcher: false } : {}) } : p; // 서랍 틀이 위 가로대를, 선반이 아래 가로대를 대신함
    const made = shape !== 'rect' || legs !== 'straight' ? tableX(q, shape, legs) : tablePlain(q);
    return extra && made.parts.length >= 5 ? tableExtras(p, made, legs, nd, low) : made;
  }
  /** ㄱ자 책상 (코너 책상): 긴 쪽(폭 W × 깊이 D2)의 왼쪽 끝에 날개(폭 W2)가 뒤로 D까지 이어짐. 상판은 두 장을 이어 붙이고, 다리 여섯(바깥 다섯 + 안쪽 모서리)과 둘레 가로대 */
  function tableEll(p, legs) {
    const W = num(p.W, 1600, 900, 3000), D = num(p.D, 1400, 800, 2400), H = num(p.H, 720, 400, 1100);
    const W2 = num(p.W2, 600, 350, W - 300), D2 = num(p.D2, 600, 350, D - 300);
    const T = sheet(p.top), tt = T.t, L = bar(p.leg), sw = L.sw, sh = L.sh, inset = num(p.inset, 30, 0, 150), lh = H - tt;
    const tp = legs === 'taper' ? num(p.taper, 60, 30, 100) / 100 : 1;
    const parts = [box('상판 (긴 쪽)', T.id, 0, 0, lh, W, D2, tt, { eb: 2 * W + 2 * D2 }), box('상판 (날개)', T.id, 0, D2, lh, W2, D - D2, tt, { eb: W2 + 2 * (D - D2) })];
    if (lh < 100 || W2 - 2 * inset < 2 * sw + 60 || D2 - 2 * inset < 2 * sh + 60) return { parts, hw: [], info: [['치수', '너무 작음', '다리가 들어갈 자리가 없습니다']] };
    // 다리 자리 (가장 작은 구석): a 앞 왼쪽 · b 앞 오른쪽 · c 긴 쪽 뒤 오른쪽 · g 안쪽 모서리 · d 날개 뒤 오른쪽 · e 날개 뒤 왼쪽
    const xa = inset, xb = W - inset - sw, xg = W2 - inset - sw, ya = inset, yc = D2 - inset - sh, ye = D - inset - sh;
    const at = { a: [xa, ya], b: [xb, ya], c: [xb, yc], g: [xg, yc], d: [xg, ye], e: [xa, ye] };
    Object.values(at).forEach(([x, y]) => parts.push(tp < 1 ? legBar('다리', L.id, [x + sw / 2, y + sh / 2, lh], [x + sw / 2, y + sh / 2, 0], tp) : rail('다리', L.id, 'z', x, y, 0, lh)));
    if (p.apron !== false) {
      const z = lh - sh, o = (sh - sw) / 2, RX = (n, x0, x1, y) => { if (x1 - x0 > 20) parts.push(rail(n, L.id, 'x', x0, y + o, z, x1 - x0)); }, RY = (n, x, y0, y1) => { if (y1 - y0 > 20) parts.push(rail(n, L.id, 'y', x, y0, z, y1 - y0)); };
      RX('가로대 (앞)', xa + sw, xb, ya); RY('가로대 (오른쪽 끝)', xb, ya + sh, yc); RX('가로대 (긴 쪽 뒤)', xg + sw, xb, yc);
      RY('가로대 (날개 안쪽)', xg, yc + sh, ye); RX('가로대 (날개 뒤)', xa + sw, xg, ye); RY('가로대 (왼쪽)', xa, ya + sh, ye);
    }
    const hw = [{ n: L.metal ? '상판 고정 브래킷' : '상판 고정 철물 (8자 철물)', q: 10 }, { n: '상판 이음 철물 (조인트 볼트)', q: 2 }, { n: L.metal ? '다리 캡 (바닥)' : '다리 굽 (펠트)', q: 6 }];
    return {
      parts, hw, cam: -0.6, chain: { x: uniq3([0, W2, W]), y: uniq3([0, D2, D]), z: uniq3([0, lh, H]) },
      info: [['상판', `${r1(W)} × ${r1(D2)} + ${r1(W2)} × ${r1(D - D2)} mm`, `ㄱ자 · ${T.name} · 두 장을 이어 붙임`], ['다리', '6개', `길이 ${r1(lh)} mm · ${L.name}${tp < 1 ? ` · 끝 ${Math.round(tp * 100)}%로 가늘게` : ''} (안쪽 모서리에 하나)`], ['자리', `${r1(W)} × ${r1(D)} mm`, '벽 모서리에 놓는 바깥 치수']],
    };
  }
  const uniq3 = (a) => [...new Set(a.map((v) => r1(v)))].sort((x, y) => x - y);
  const tableCanExtra = (q) => (!q.shape || q.shape === 'rect' || q.shape === 'rr') && (!q.legs || q.legs === 'straight' || q.legs === 'taper');
  /** 서랍(상판 밑 서랍 틀: 옆·뒤 에이프런 판 + 앞 가로대 + 칸막이)과 아래 선반(다리 자리를 따낸 판)을 더함 */
  function tableExtras(p, made, legs, nd, low) {
    const W = num(p.W, 1200, 300, 4000), D = num(p.D, 600, 300, 2000), H = num(p.H, 720, 200, 1500);
    const T = sheet(p.top), L = bar(p.leg), inset = num(p.inset, 30, 0, 300), lh = H - T.t, S = sheet('ply18'), t = S.t;
    const x0 = inset, x1 = W - inset - L.sw, y0 = inset, y1 = D - inset - L.sh, xi = x0 + L.sw, wi = x1 - xi; // 다리 자리 (tablePlain·tableX와 같음), 다리 사이
    const tp = legs === 'taper' ? num(p.taper, 60, 30, 100) / 100 : 1, sc = (z) => tp + ((1 - tp) * z) / lh; // 높이 z에서 다리 굵기의 비율 (테이퍼: 바닥 쪽이 가늚)
    const parts = made.parts.slice(), hw = (made.hw || []).map((h) => ({ ...h })), info = (made.info || []).slice(), spec = (made.spec || []).slice();
    let zLow = lh; // 서랍 틀의 아랫면 (선반은 그 아래에)
    if (nd > 0) {
      const dh = num(p.drawerH, 140, 80, 300), ah = dh + t + 4, za = lh - ah, ya = y0 + L.sh, la = y1 - ya, yb = y1 + (L.sh - t) / 2, Dc = yb - (y0 + t);
      const bw = (wi - t * (nd - 1)) / nd, fD = finish(p.doorc);
      if (bw < 180 || Dc < 220 || za < 100) info.push(['서랍', '자리가 좁음', '폭·깊이·높이를 키우거나 서랍 수·앞판 높이를 줄이세요']);
      else {
        zLow = za;
        parts.push(box('옆 에이프런 (서랍 틀)', S.id, xi - t, ya, za, t, la, ah), box('옆 에이프런 (서랍 틀)', S.id, x1, ya, za, t, la, ah));
        parts.push(box('뒤 에이프런 (서랍 틀)', S.id, xi, yb, za, wi, t, ah), box('앞 가로대 (서랍 밑)', S.id, xi, y0, za, wi, Math.min(70, Math.max(45, L.sh + 15)), t, { eb: wi }));
        for (let i = 0; i < nd; i++) {
          const bx = xi + i * (bw + t);
          if (i) parts.push(box('서랍 칸막이', S.id, bx - t, y0 + t + 2, za + t, t, Dc - 2, ah - t, { eb: ah - t }));
          parts.push(...drawerParts({ S, fDoor: fD, xi: bx, wi: bw, yb: y0 + t, Dc, z: za + t + 2, h: dh, fx: bx + 1.5, fw: bw - 3, fy: y0, hw }));
        }
        addHw(hw, '서랍 틀 고정 철물 (포켓 나사·꺾쇠)', 8 + (nd - 1) * 2);
        info.push(['서랍', `${nd}개`, `앞판 ${r1(bw - 3)} × ${r1(dh)} mm · 레일 ${slideFor(Dc)} mm · 서랍 틀 높이 ${r1(ah)} mm`]);
        if (fD.color) spec.push(`서랍 앞판: ${fD.name}`);
        withHandles(parts, hw, p);
      }
    }
    if (low) { // 아래 선반: 네 모서리를 다리 굵기만큼 따내고 다리 사이에 끼움 (테이퍼 다리는 그 높이의 굵기로)
      const zs = num(p.shelfZ, Math.round(Math.max(100, Math.min(250, lh * 0.28))), 60, Math.max(60, zLow - 150)), s = sc(zs + T.t / 2), hx = (L.sw * s) / 2, hy = (L.sh * s) / 2;
      const xl = x0 + L.sw / 2, xr = x1 + L.sw / 2, yf = y0 + L.sh / 2, yk = y1 + L.sh / 2; // 다리 가운데
      if (zLow - zs < 120 || xr - xl < 4 * hx || yk - yf < 4 * hy) info.push(['아래 선반', '자리가 좁음', '높이를 키우거나 선반 높이를 낮추세요']);
      else {
        const P = [[xl + hx, yf - hy], [xr - hx, yf - hy], [xr - hx, yf + hy], [xr + hx, yf + hy], [xr + hx, yk - hy], [xr - hx, yk - hy], [xr - hx, yk + hy], [xl + hx, yk + hy], [xl + hx, yk - hy], [xl - hx, yk - hy], [xl - hx, yf + hy], [xl + hx, yf + hy]].map(([u, v]) => [r1(u), r1(v)]);
        parts.push(polyOn('z', '아래 선반 (모서리 따냄)', T.id, P, zs, T.t, { pg: true, nt: `네 모서리를 ${r1(2 * hx)} × ${r1(2 * hy)} 따냄` }));
        addHw(hw, '선반 고정 꺾쇠 (다리마다)', 4);
        info.push(['아래 선반', `바닥에서 ${r1(zs)} mm`, `${T.name} · 다리 자리를 따내고 끼움`]);
      }
    }
    const chain = made.chain ? { ...made.chain, z: [...new Set([0, ...(low && parts.some((q) => /^아래 선반/.test(q.n)) ? [r1(parts.find((q) => /^아래 선반/.test(q.n)).z)] : []), ...(zLow < lh ? [r1(zLow)] : []), r1(lh), r1(H)])].sort((a, c) => a - c) } : undefined;
    return { ...made, parts, hw, info, ...(spec.length ? { spec } : {}), ...(chain ? { chain } : {}) };
  }
  function tablePlain(p) {
    const W = num(p.W, 1200, 300, 4000), D = num(p.D, 600, 300, 2000), H = num(p.H, 720, 200, 1500);
    const T = sheet(p.top), tt = T.t, L = bar(p.leg), inset = num(p.inset, 30, 0, 300);
    const parts = [box('상판', T.id, 0, 0, H - tt, W, D, tt)];
    const lh = H - tt, x0 = inset, x1 = W - inset - L.sw, y0 = inset, y1 = D - inset - L.sh;
    if (x1 - x0 < L.sw || y1 - y0 < L.sh || lh < 60) return { parts, hw: [], info: [['치수', '너무 작음', '다리가 들어갈 자리가 없습니다']] };
    [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].forEach(([x, y]) => parts.push(rail('다리', L.id, 'z', x, y, 0, lh)));
    const lx = x1 - x0 - L.sw, ly = y1 - y0 - L.sh;
    if (p.apron !== false) {
      const z = lh - L.sh;
      parts.push(rail('가로대 (앞·뒤)', L.id, 'x', x0 + L.sw, y0 + (L.sh - L.sw) / 2, z, lx), rail('가로대 (앞·뒤)', L.id, 'x', x0 + L.sw, y1 + (L.sh - L.sw) / 2, z, lx));
      parts.push(rail('가로대 (옆)', L.id, 'y', x0, y0 + L.sh, z, ly), rail('가로대 (옆)', L.id, 'y', x1, y0 + L.sh, z, ly));
    }
    if (p.stretcher) {
      const z = Math.min(150, lh / 3);
      parts.push(rail('아래 가로대 (옆)', L.id, 'y', x0, y0 + L.sh, z, ly), rail('아래 가로대 (옆)', L.id, 'y', x1, y0 + L.sh, z, ly));
      parts.push(rail('아래 가로대 (가운데)', L.id, 'x', x0 + L.sw, (D - L.sw) / 2, z, lx));
    }
    const hw = [{ n: L.metal ? '상판 고정 브래킷' : '상판 고정 철물 (8자 철물)', q: 6 }, { n: L.metal ? '다리 캡 (바닥)' : '다리 굽 (펠트)', q: 4 }];
    return { parts, hw, info: [['다리 길이', `${r1(lh)} mm`, `${L.name}`], ['다리 사이', `${r1(lx)} × ${r1(ly)} mm`, '안쪽 치수']] };
  }

  function shelf(p) {
    const W = num(p.W, 1200, 300, 4000), D = num(p.D, 450, 200, 1500), H = num(p.H, 1800, 300, 3500);
    const levels = int(p.levels, 4, 2, 12), P = bar(p.post), Bd = sheet(p.board), low = num(p.low, 100, 0, 600);
    const parts = [];
    const xs = [0, W - P.sw], ys = [0, D - P.sh];
    xs.forEach((x) => ys.forEach((y) => parts.push(rail('기둥', P.id, 'z', x, y, 0, H))));
    const lx = W - 2 * P.sw, ly = D - 2 * P.sh;
    if (lx < 50 || ly < 50) return { parts, hw: [], info: [['치수', '너무 작음', '']] };
    const step = (H - low - P.sh - Bd.t) / (levels - 1);
    for (let i = 0; i < levels; i++) {
      const z = low + step * i;
      ys.forEach((y) => parts.push(rail('가로대 (앞·뒤)', P.id, 'x', P.sw, y + (P.sh - P.sw) / 2, z, lx)));
      xs.forEach((x) => parts.push(rail('가로대 (옆)', P.id, 'y', x, P.sh, z, ly)));
      parts.push(box('선반 판', Bd.id, P.sw, 0, z + P.sh, lx, D, Bd.t));
    }
    return { parts, hw: [{ n: P.metal ? '기둥 캡·조절발' : '조절발', q: 4 }], info: [['단 사이', `${r1(step - P.sh - Bd.t)} mm`, `${levels}단 · 판 위에서 다음 가로대 아래까지`], ['선반 판', `${r1(lx)} × ${r1(D)} mm`, '기둥 사이']] };
  }

  /** 둥근 모서리 카운터: 앞판 양 끝을 반지름 R로 둥글게 (휨합판 + 곡면 리브), 윗판·작업대도 같은 곡선으로 */
  function counterR(p, R0) {
    const W = num(p.W, 1800, 600, 5000), D = num(p.D, 600, 300, 1200), H = num(p.H, 1050, 600, 1400);
    const S = sheet(p.mat), t = S.t, wh = num(p.work, 720, 400, H - 100), LN = sheet('bend5'), lt = LN.t, RB = sheet('ply12');
    const R = Math.max(60, Math.min(R0, D - 80, W / 2 - 150)), topD = Math.max(num(p.topD, 300, 100, D), R + 30), f = finish(p.fin), P = (q) => paint(q, f);
    const arc = (cx0, cy0, r, a0, a1, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; return [cx0 + r * Math.cos(a), cy0 + r * Math.sin(a)]; });
    const left = (r) => arc(R, R, r, 180, 270), right = (r) => arc(W - R, R, r, 270, 360); // 위에서 본 앞 모서리 (앞이 y = 0)
    const led = p.ledF === 'base' && !!App.ledstrip, toe = led ? 60 : 0;                  // 바닥 간접조명: 앞판을 띄우고 그 밑에 LED
    const parts = [
      P(box('앞판', S.id, R, 0, toe, W - 2 * R, t, H - t - toe)),
      P(arcOn('z', '둥근 앞판 (휨합판)', LN.id, left(R), toe, H - t - toe, lt)), P(arcOn('z', '둥근 앞판 (휨합판)', LN.id, right(R), toe, H - t - toe, lt)),
      P(box('옆판', S.id, 0, R, 0, t, D - R, H - t)), P(box('옆판', S.id, W - t, R, 0, t, D - R, H - t)),
      P(polyOn('z', '윗판 (손님 쪽)', S.id, [...left(R), ...right(R), [W, topD], [0, topD]], H - t, t)),
      polyOn('z', '작업대', S.id, [...left(R - lt), ...right(R - lt), [W - t, D], [t, D]].map(([x, y]) => [Math.max(t, Math.min(W - t, x)), Math.max(lt, y)]), wh - t, t),
    ];
    // 곡면 리브: 휨합판을 받치는 부채꼴 (모서리마다 아래·작업대 밑·위)
    [toe, wh - t - RB.t, H - t - RB.t].forEach((z) => { parts.push(polyOn('z', '곡면 리브', RB.id, [...left(R - lt), [R, R]], z, RB.t), polyOn('z', '곡면 리브', RB.id, [...right(R - lt), [W - R, R]], z, RB.t)); });
    if (p.shelf !== false) parts.push(box('아래 선반', S.id, R, t, 300, W - 2 * R, Math.max(100, D - t - 60), t));
    const mids = Math.max(0, Math.ceil((W - 2 * R) / 1200) - 1), bw = (W - 2 * R - mids * t) / (mids + 1);
    for (let i = 0; i < mids; i++) parts.push(box('칸막이', S.id, R + bw * (i + 1) + t * i, t, 0, t, D - t, wh - t));
    const hw = [{ n: '조절발', q: 4 + mids * 2 }, { n: '목공 본드 (휨합판·리브)', q: 1 }];
    if (led) parts.push(...ledParts([...left(R - 14), ...right(R - 14)].map(([x, y]) => [x, y, toe - 12]), App.ledstrip.spec(p), 'F1')); // 띄운 앞판 밑을 따라 (바닥을 비춤)
    return {
      parts, hw, cam: -0.55,
      spec: [f.color ? `겉: ${f.name}` : `겉: ${S.name}`, `둥근 모서리: ${LN.name} R${Math.round(R)}`],
      info: [['작업대 높이', `${r1(wh)} mm`, '앉아서 쓰는 높이'], ['손님 쪽 윗판', `${r1(W)} × ${r1(topD)} mm`, `높이 ${r1(H)} · 앞 모서리 R${Math.round(R)}`], ['둥근 앞판', `${r1((Math.PI / 2) * R)} mm × 2`, '휨합판을 휘어 붙이는 길이 (모서리 하나)']],
    };
  }

  function counter(p) {
    if (num(p.rc, 0, 0, 2000) >= 30) return counterR(p, num(p.rc, 0, 0, 2000));
    const W = num(p.W, 1800, 600, 5000), D = num(p.D, 600, 300, 1200), H = num(p.H, 1050, 600, 1400);
    const S = sheet(p.mat), t = S.t, wh = num(p.work, 720, 400, H - 100), topD = num(p.topD, 300, 100, D);
    const parts = [
      box('앞판', S.id, 0, 0, 0, W, t, H - t),
      box('옆판', S.id, 0, t, 0, t, D - t, H - t), box('옆판', S.id, W - t, t, 0, t, D - t, H - t),
      box('윗판 (손님 쪽)', S.id, 0, 0, H - t, W, topD, t),
      box('작업대', S.id, t, t, wh - t, W - 2 * t, D - t, t),
    ];
    if (p.shelf !== false) parts.push(box('아래 선반', S.id, t, t, 300, W - 2 * t, Math.max(100, D - t - 60), t));
    // 가운데 받침 (폭이 넓으면): 작업대 아래 칸막이
    const mids = Math.max(0, Math.ceil((W - 2 * t) / 1200) - 1), bw = (W - 2 * t - mids * t) / (mids + 1);
    for (let i = 0; i < mids; i++) parts.push(box('칸막이', S.id, t + bw * (i + 1) + t * i, t, 0, t, D - t, wh - t));
    return { parts, hw: [{ n: '조절발', q: 4 + mids * 2 }], info: [['작업대 높이', `${r1(wh)} mm`, '앉아서 쓰는 높이'], ['손님 쪽 윗판', `${r1(W)} × ${r1(topD)} mm`, `높이 ${r1(H)}`]] };
  }

  /** 세로대 자리: 양 끝 + 사이 간격이 max를 넘지 않게 고르게. 돌려주는 값: 왼쪽 면 x들 */
  function spaced(total, s, max) {
    const n = Math.max(1, Math.ceil((total - s) / Math.max(100, max)));
    return Array.from({ length: n + 1 }, (_, i) => ((total - s) / n) * i);
  }
  /** 평면 틀(각파이프): 폭 W × 높이 H, 앞면이 y = y0. 세로대는 통으로, 가로대는 세로대 사이 토막 */
  function planeFrame(parts, P, W, H, y0, z0, xs, zs, names = ['세로대', '가로대']) {
    xs.forEach((x) => parts.push(rail(names[0], P.id, 'z', x, y0, z0, H)));
    for (let i = 0; i + 1 < xs.length; i++) {
      const len = xs[i + 1] - xs[i] - P.sw;
      if (len > 5) zs.forEach((z) => parts.push(rail(names[1], P.id, 'x', xs[i] + P.sw, y0 + (P.sh - P.sw) / 2, z0 + z, len)));
    }
  }
  /** 뒤로 뻗는 받침과 버팀대 (세로대마다): 받침은 바닥에, 버팀대는 받침 끝에서 세로대의 hb 높이로 */
  function supports(parts, P, xs, y0, footL, hb, o = {}) {
    xs.forEach((x) => {
      parts.push(rail('받침 (뒤로)', P.id, 'y', x, y0 + P.sh, 0, footL));
      if (o.front > 0) parts.push(rail('받침 (앞으로)', P.id, 'y', x, y0 - o.front, 0, o.front));
      if (hb > 0) parts.push(brace('버팀대', P.id, [x + P.sw / 2, y0 + P.sh + footL - P.sh / 2, P.sh], [x + P.sw / 2, y0 + P.sh, hb]));
    });
  }

  function frame(p) {
    const W = num(p.W, 3000, 300, 30000), H = num(p.H, 2400, 300, 8000), P = bar(p.pipe);
    const xs = spaced(W, P.sw, num(p.vmax, 1000, 200, 3000));
    const nz = Math.max(1, Math.ceil((H - P.sh) / num(p.hmax, 1200, 200, 3000)));
    const zs = Array.from({ length: nz + 1 }, (_, i) => ((H - P.sh) / nz) * i);
    const parts = [];
    planeFrame(parts, P, W, H, 0, 0, xs, zs);
    const feet = p.feet || 'brace', footL = num(p.footL, Math.max(600, Math.round((H * 0.35) / 50) * 50), 200, 4000);
    // 받침: 세로대마다 (세로대가 촘촘하면 0.9m쯤마다 하나씩, 양 끝은 늘)
    const stepN = xs.length > 1 ? Math.max(1, Math.ceil(900 / (xs[1] - xs[0]))) : 1;
    const every = xs.filter((_, i) => i % stepN === 0 || i === xs.length - 1);
    if (feet === 'brace') supports(parts, P, every, 0, footL, Math.min(H * 0.6, footL * 1.6));
    else if (feet === 'T') supports(parts, P, every, 0, footL / 2, 0, { front: footL / 2 });
    const hw = [];
    if (p.cover && p.cover !== 'none') {
      const C = sheet(p.cover), cols = Math.ceil(W / SHEET_H), rows = Math.ceil(H / SHEET_W), cw = W / cols, ch = H / rows;
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) parts.push(box('앞판', C.id, cw * i, -C.t, ch * j, cw, C.t, ch));
      hw.push({ n: '피스 (앞판 고정)', q: Math.ceil(((W * H) / 1e6) * 12) });
    }
    if (feet !== 'none') hw.push({ n: '모래주머니·추 (받침마다)', q: every.length });
    const info = [['세로대 간격', `${r1(xs.length > 1 ? xs[1] - xs[0] : 0)} mm`, `${xs.length}개 · 가운데에서 가운데`], ['가로대 간격', `${r1(zs.length > 1 ? zs[1] - zs[0] : 0)} mm`, `${zs.length}줄`]];
    if (feet !== 'none') info.push(['받침', `${r1(footL)} mm`, `${every.length}곳 · ${feet === 'brace' ? '뒤 버팀대' : '앞뒤 T자'}`]);
    return { parts, hw, info };
  }

  /* 전광판: 캐비닛 규격과 무게·전력 (렌탈용 다이캐스팅 기준 어림 — 제품마다 다르니 사양서로 확인) */
  const LED_CABS = [
    { id: '500x500', name: '500 × 500', w: 500, h: 500, kg: 7.5, depth: 80 },
    { id: '500x1000', name: '500 × 1000', w: 500, h: 1000, kg: 13, depth: 80 },
    { id: '640x480', name: '640 × 480 (실내 고정)', w: 640, h: 480, kg: 6.5, depth: 70 },
    { id: '960x960', name: '960 × 960 (실외 철제)', w: 960, h: 960, kg: 42, depth: 160 },
  ];
  const LED_PITCH = [1.95, 2.6, 2.97, 3.91, 4.81, 5.95, 10];
  function led(p) {
    const cab = LED_CABS.find((c) => c.id === p.cab) || LED_CABS[0];
    const cols = int(p.cols, 6, 1, 60), rows = int(p.rows, 4, 1, 30), pitch = num(p.pitch, 3.91, 0.9, 25);
    const W = cab.w * cols, H = cab.h * rows, bottom = num(p.bottom, 500, 0, 6000), dc = cab.depth;
    const kgEach = num(p.cabKg, cab.kg, 1, 200), wm2 = num(p.wm2, 650, 100, 1500);
    const parts = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) parts.push({ s: 'box', n: 'LED 캐비닛', m: 'led', role: 'led', x: cab.w * c, y: 0, z: bottom + cab.h * r, w: cab.w, d: dc, h: cab.h });
    const support = p.support || 'ground', P = bar(p.pipe);
    const top = bottom + H;
    let every = [], footL = 0, hb = 0;
    if (support !== 'none') {
      // 세로대: 캐비닛 이음매에 맞춰 1m를 넘지 않게. 가로대: 캐비닛 줄 이음매마다
      const k = Math.max(1, Math.floor(1000 / cab.w)), xs = [];
      for (let c = 0; c <= cols; c += k) xs.push(Math.min(W - P.sw, Math.max(0, cab.w * c - (c === 0 ? 0 : c >= cols ? P.sw : P.sw / 2))));
      if (xs[xs.length - 1] < W - P.sw - 1) xs.push(W - P.sw);
      const zs = [];
      const kr = Math.max(1, Math.round(1000 / cab.h));
      for (let r = 0; r <= rows; r += kr) zs.push(Math.min(H - P.sh, cab.h * r));
      if (zs[zs.length - 1] < H - P.sh - 1) zs.push(H - P.sh);
      if (support === 'ground') {
        // 바닥까지 내려오는 세로대 + 화면 높이의 가로대, 받침과 버팀대
        xs.forEach((x) => parts.push(rail('세로대', P.id, 'z', x, dc, 0, top)));
        for (let i = 0; i + 1 < xs.length; i++) {
          const len = xs[i + 1] - xs[i] - P.sw;
          if (len > 5) { zs.forEach((z) => parts.push(rail('가로대', P.id, 'x', xs[i] + P.sw, dc + (P.sh - P.sw) / 2, bottom + z, len))); if (bottom > P.sh * 3) parts.push(rail('가로대 (아래)', P.id, 'x', xs[i] + P.sw, dc + (P.sh - P.sw) / 2, 0, len)); }
        }
        footL = num(p.footL, Math.max(800, Math.round((top * 0.45) / 50) * 50), 300, 6000);
        hb = Math.min(top * 0.65, footL * 1.7);
        every = xs;
        supports(parts, P, every, dc, footL, hb, { front: num(p.toe, 300, 0, 2000) });
      } else {
        planeFrame(parts, P, W, H, dc, bottom, xs, zs); // 벽에 붙이는 틀
        every = xs;
      }
    }
    const count = cols * rows, area = (W * H) / 1e6;
    const px = [Math.round(cab.w / pitch) * cols, Math.round(cab.h / pitch) * rows];
    const kgScreen = kgEach * count, maxW = area * wm2;
    const frameKg = weightOf(parts.filter((x) => x.role === 'bar'));
    const hw = [{ n: '캐비닛 연결 잠금·볼트 (제품 부속)', q: count * 4 }, { n: '전원 케이블 (연결)', q: count }, { n: '신호 케이블 (연결)', q: count }];
    if (support !== 'none') hw.push({ n: '캐비닛 고정 클램프·볼트', q: count * 2 });
    const circuits = Math.max(1, Math.ceil(maxW / (220 * 20 * 0.8)));
    const info = [
      ['화면 크기', `${W.toLocaleString('ko-KR')} × ${H.toLocaleString('ko-KR')} mm`, `${r1(area)}㎡ · 대각 ${Math.round(Math.hypot(W, H) / 25.4)}인치`],
      ['해상도', `${px[0].toLocaleString('ko-KR')} × ${px[1].toLocaleString('ko-KR')} px`, `P${pitch} · ${(px[0] * px[1]).toLocaleString('ko-KR')}화소`],
      ['캐비닛', `${count}개`, `${cols} × ${rows} · ${cab.name} mm`],
      ['무게', `약 ${Math.round(kgScreen + frameKg).toLocaleString('ko-KR')} kg`, `화면 ${Math.round(kgScreen)} + 틀 ${Math.round(frameKg)}`],
      ['전력', `최대 ${r1(maxW / 1000)} kW`, `평균 약 ${r1((maxW * 0.35) / 1000)} kW · 220V ${Math.ceil(maxW / 220)}A · 20A 회로 ${circuits}개 넘게`],
      ['보는 거리', `${r1(pitch)} m 넘게`, '피치(mm)만큼의 m가 가까운 한계 (어림)'],
    ];
    let ballast = null;
    if (support === 'ground') {
      // 바람(초속 10m 어림)이 뒤에서 밀 때 앞으로 넘어가지 않게 뒤 받침 끝에 올릴 추.
      // 바람 힘 = 0.6·v²·1.3·넓이(N), 안전율 1.5. 넘어가는 축은 앞 받침 끝, 화면·틀 무게는 틀 자리에 있다고 봄
      const v = num(p.wind, 10, 0, 30), F = 0.6 * v * v * 1.3 * area, M = F * ((bottom + H / 2) / 1000) * 1.5;
      const g = 9.81, total = kgScreen + frameKg, toe = num(p.toe, 300, 0, 2000);
      const arm = (toe + P.sh + footL) / 1000, own = total * g * (toe / 1000);
      ballast = Math.max(0, Math.ceil((M - own) / (g * arm) / 10) * 10);
      info.push(['고정 추 (어림)', ballast ? `뒤 받침 끝에 모두 약 ${ballast.toLocaleString('ko-KR')} kg` : '바람이 약하면 필요 없음', `초속 ${v}m 기준 · 받침 ${every.length}곳에 나눠 · 구조 검토는 전문가에게`]);
    }
    return { parts, hw, info, led: { W, H, cols, rows, count, px, area, kgScreen, frameKg, maxW, circuits, ballast, footL, cab } };
  }

  const KINDS = {
    cabinet: {
      label: '수납장·책장', make: cabinet,
      defaults: { W: 800, H: 850, D: 400, mat: 'ply18', back: 'ply5', shelves: 1, dividers: 0, doors: 2, drawers: 0, plinth: 80, rod: false, body: 'none', doorc: 'none', handle: 'bar' },
      presets: [
        ['하부장 (문 2짝)', { W: 800, H: 850, D: 550, shelves: 1, dividers: 0, doors: 2, plinth: 100 }],
        ['책장', { W: 800, H: 1800, D: 300, shelves: 4, dividers: 0, doors: 0, plinth: 60 }],
        ['옷장 (봉)', { W: 1000, H: 2100, D: 600, shelves: 1, dividers: 0, doors: 2, plinth: 80, rod: true }],
        ['TV장', { W: 1600, H: 450, D: 400, shelves: 0, dividers: 2, doors: 0, plinth: 0 }],
        ['신발장', { W: 900, H: 1200, D: 350, shelves: 5, dividers: 1, doors: 2, plinth: 80 }],
        ['서랍장 4단', { W: 800, H: 900, D: 450, shelves: 0, dividers: 0, doors: 0, drawers: 4, plinth: 60, mat: 'lpm18', body: 'white', doorc: 'oak' }],
        ['하부장 (서랍 2단 + 문)', { W: 900, H: 850, D: 550, shelves: 1, dividers: 0, doors: 2, drawers: 2, plinth: 100 }],
      ],
      fields: [
        { k: 'W', label: '폭', unit: 'mm' }, { k: 'H', label: '높이', unit: 'mm' }, { k: 'D', label: '깊이', unit: 'mm' },
        { k: 'mat', label: '판재', type: 'sheet', min: 12 }, { k: 'back', label: '뒤판', type: 'sheet', none: '없음', max: 9 },
        { k: 'shelves', label: '선반 (칸마다)', unit: '장', int: true }, { k: 'dividers', label: '세로 칸막이', unit: '개', int: true },
        { k: 'doors', label: '문짝', unit: '짝', int: true }, { k: 'drawers', label: '서랍 (아래부터)', unit: '단', int: true },
        { k: 'plinth', label: '걸레받이 높이', unit: 'mm' },
        { k: 'body', label: '몸통 색', type: 'finish' }, { k: 'doorc', label: '문짝·서랍 색', type: 'finish' },
        { k: 'handle', label: '손잡이 (문짝·서랍)', type: 'select', options: HANDLES },
        { k: 'ledShelf', label: 'LED (선반)', type: 'select', options: [['none', '없음'], ['under', '선반마다 아래 앞쪽'], ['top', '칸 천장 (천판 아래)']] },
        { k: 'rod', label: '옷걸이 봉', type: 'check' },
      ],
    },
    table: {
      label: '테이블·책상', make: table,
      defaults: { W: 1200, D: 600, H: 720, top: 'ply18', leg: 'sq40', inset: 30, apron: true, stretcher: false },
      presets: [
        ['책상 1200', { W: 1200, D: 600, H: 720, leg: 'sq40' }], ['식탁 1600', { W: 1600, D: 800, H: 740, leg: 'wood45', inset: 60 }],
        ['작업대 1800', { W: 1800, D: 750, H: 850, leg: 'sq50', stretcher: true }], ['소파 테이블', { W: 1000, D: 500, H: 400, leg: 'sq30' }],
        ['원형 테이블 900 (십자 받침)', { W: 900, D: 900, H: 740, shape: 'round', legs: 'cross', leg: 'wood60', top: 'gls24' }],
        ['북유럽 식탁 1600 (벌어진 테이퍼 다리)', { W: 1600, D: 800, H: 740, shape: 'rr', rr: 80, legs: 'splay', splay: 7, taper: 60, leg: 'wood60', top: 'gls30', inset: 90 }],
        ['육각 테이블 1200', { W: 1200, D: 1040, H: 730, shape: 'hex', legs: 'splay', splay: 8, taper: 65, leg: 'wood45', top: 'gls24' }],
        ['X자 다리 식탁 1800', { W: 1800, D: 850, H: 750, legs: 'x', leg: 'wood60', top: 'gls30', inset: 180 }],
        ['사이드 테이블 500 (테이퍼 다리)', { W: 500, D: 400, H: 550, legs: 'taper', taper: 55, leg: 'wood45', top: 'gls18', inset: 20 }],
        ['서랍 책상 1200 (서랍 2)', { W: 1200, D: 600, H: 740, leg: 'wood45', top: 'gls24', inset: 25, drawers: 2, drawerH: 120 }],
        ['협탁 450 (서랍 1 + 아래 선반)', { W: 450, D: 400, H: 550, legs: 'taper', taper: 60, leg: 'wood45', top: 'gls18', inset: 15, drawers: 1, drawerH: 140, shelf2: true }],
        ['콘솔 1000 (서랍 2 + 아래 선반)', { W: 1000, D: 350, H: 800, legs: 'taper', taper: 65, leg: 'wood45', top: 'gls18', inset: 20, drawers: 2, drawerH: 110, shelf2: true, shelfZ: 180 }],
        ['ㄱ자 책상 1600 × 1400 (코너)', { W: 1600, D: 1400, H: 720, shape: 'ell', W2: 600, D2: 600, leg: 'sq40', top: 'gls24', inset: 30 }],
      ],
      fields: [
        { k: 'W', label: '폭', unit: 'mm' }, { k: 'D', label: '깊이', unit: 'mm' }, { k: 'H', label: '높이', unit: 'mm' },
        { k: 'top', label: '상판', type: 'sheet', min: 12 }, { k: 'leg', label: '다리', type: 'bar' }, { k: 'inset', label: '다리 들여쓰기', unit: 'mm' },
        { k: 'shape', label: '상판 모양', type: 'select', options: TABLE_TOPS, rebuild: true }, { k: 'legs', label: '다리 모양', type: 'select', options: TABLE_LEGS, rebuild: true },
        { k: 'rr', label: '모서리 반지름', unit: 'mm', when: (q) => q.shape === 'rr' },
        { k: 'D2', label: '긴 쪽 깊이', unit: 'mm', when: (q) => q.shape === 'ell' }, { k: 'W2', label: '날개 폭 (왼쪽)', unit: 'mm', when: (q) => q.shape === 'ell' },
        { k: 'splay', label: '다리 벌어짐', unit: '°', when: (q) => q.legs === 'splay' && q.shape !== 'ell' }, { k: 'taper', label: '다리 끝 굵기', unit: '%', when: (q) => q.legs === 'taper' || (q.legs === 'splay' && q.shape !== 'ell') },
        { k: 'drawers', label: '서랍 (상판 밑)', unit: '개', int: true, when: (q) => tableCanExtra(q) }, { k: 'drawerH', label: '서랍 앞판 높이', unit: 'mm', when: (q) => tableCanExtra(q) && q.drawers > 0 },
        { k: 'doorc', label: '서랍 앞판 색', type: 'finish', when: (q) => tableCanExtra(q) && q.drawers > 0 }, { k: 'handle', label: '손잡이 (서랍)', type: 'select', options: HANDLES, when: (q) => tableCanExtra(q) && q.drawers > 0 },
        { k: 'shelf2', label: '아래 선반 (다리 사이)', type: 'check', when: (q) => tableCanExtra(q) }, { k: 'shelfZ', label: '선반 높이 (바닥에서)', unit: 'mm', optional: true, when: (q) => tableCanExtra(q) && !!q.shelf2 },
        { k: 'apron', label: '위 가로대 (상판 밑 틀)', type: 'check', when: (q) => q.shape === 'ell' || (q.legs !== 'x' && q.legs !== 'cross' && !(tableCanExtra(q) && q.drawers > 0)) },
        { k: 'stretcher', label: '아래 가로대', type: 'check', when: (q) => (!q.shape || q.shape === 'rect') && (!q.legs || q.legs === 'straight') && !q.shelf2 },
      ],
    },
    shelf: {
      label: '선반 (기둥 4개)', make: shelf,
      defaults: { W: 1200, D: 450, H: 1800, levels: 4, post: 'sq30', board: 'ply12', low: 100 },
      presets: [['철제 선반 4단', { W: 1200, D: 450, H: 1800, levels: 4 }], ['창고 선반 5단', { W: 1800, D: 600, H: 2100, levels: 5, post: 'sq40', board: 'ply15' }], ['진열대 3단', { W: 900, D: 400, H: 1200, levels: 3, post: 'wood30', board: 'ply12' }]],
      fields: [
        { k: 'W', label: '폭', unit: 'mm' }, { k: 'D', label: '깊이', unit: 'mm' }, { k: 'H', label: '높이', unit: 'mm' },
        { k: 'levels', label: '단 수', unit: '단', int: true }, { k: 'post', label: '기둥·가로대', type: 'bar' }, { k: 'board', label: '선반 판', type: 'sheet' },
        { k: 'low', label: '맨 아래 단 높이', unit: 'mm' },
      ],
    },
    counter: {
      label: '카운터·안내 데스크', make: counter,
      defaults: { W: 1800, D: 600, H: 1050, mat: 'lpm18', work: 720, topD: 300, shelf: true },
      presets: [['안내 데스크 1800', { W: 1800, D: 600, H: 1050 }], ['계산대 1200', { W: 1200, D: 550, H: 1000, topD: 250 }], ['등록 데스크 2400', { W: 2400, D: 700, H: 1050 }],
        ['둥근 모서리 안내 데스크 2400 (LED)', { W: 2400, D: 700, H: 1050, topD: 400, rc: 300, fin: 'ivory', ledF: 'base', ledType: 'cob24', ledK: '3000' }]],
      fields: [
        { k: 'W', label: '폭', unit: 'mm' }, { k: 'D', label: '깊이', unit: 'mm' }, { k: 'H', label: '높이', unit: 'mm' },
        { k: 'mat', label: '판재', type: 'sheet', min: 12 }, { k: 'work', label: '작업대 높이', unit: 'mm' }, { k: 'topD', label: '윗판 깊이', unit: 'mm' },
        { k: 'rc', label: '앞 모서리 둥글게 (R, 0 각진)', unit: 'mm', rebuild: true },
        { k: 'fin', label: '겉 색', type: 'finish', when: (q) => q.rc >= 30 }, { k: 'ledF', label: 'LED (앞면)', type: 'select', options: [['none', '없음'], ['base', '아래 (앞판을 띄운 바닥 간접)']], when: (q) => q.rc >= 30 },
        { k: 'shelf', label: '아래 선반', type: 'check' },
      ],
    },
    frame: {
      label: '각파이프 틀 (가벽·포토월)', make: frame,
      defaults: { W: 3000, H: 2400, pipe: 'sq50', vmax: 1000, hmax: 1200, feet: 'brace', footL: 800, cover: 'none' },
      presets: [['포토월 3 × 2.4m', { W: 3000, H: 2400 }], ['현수막 틀 5 × 3m', { W: 5000, H: 3000, footL: 1100 }], ['가벽 2.4 × 2.4m (합판)', { W: 2440, H: 2440, pipe: 'sq40', cover: 'ply9', vmax: 610 }], ['안내판 틀 1.2 × 1.8m', { W: 1200, H: 1800, pipe: 'sq30', feet: 'T', footL: 600 }]],
      fields: [
        { k: 'W', label: '폭', unit: 'mm' }, { k: 'H', label: '높이', unit: 'mm' }, { k: 'pipe', label: '파이프', type: 'bar' },
        { k: 'vmax', label: '세로대 간격 (넘지 않게)', unit: 'mm' }, { k: 'hmax', label: '가로대 간격 (넘지 않게)', unit: 'mm' },
        { k: 'feet', label: '받침', type: 'select', options: [['brace', '뒤 버팀대'], ['T', '앞뒤 T자'], ['none', '없음 (벽·바닥에 고정)']] },
        { k: 'footL', label: '받침 길이', unit: 'mm' }, { k: 'cover', label: '앞판', type: 'sheet', none: '없음 (천·현수막)' },
      ],
    },
    led: {
      label: '전광판 (LED) + 틀', make: led,
      defaults: { cab: '500x500', cols: 6, rows: 4, pitch: 3.91, bottom: 500, support: 'ground', pipe: 'sq50', footL: 1100, toe: 300, wm2: 650, wind: 10 },
      presets: [
        ['3 × 2 m (500각 6×4)', { cab: '500x500', cols: 6, rows: 4, bottom: 500, footL: 1100 }], ['4 × 2.5 m (500각 8×5)', { cab: '500x500', cols: 8, rows: 5, bottom: 800, footL: 1500 }],
        ['6 × 3 m (500×1000 12×3)', { cab: '500x1000', cols: 12, rows: 3, bottom: 1000, footL: 1800, pipe: 'sq75' }], ['벽부 2 × 1.5 m (실내)', { cab: '500x500', cols: 4, rows: 3, bottom: 1200, support: 'wall', pipe: 'sq40', pitch: 2.6 }],
      ],
      fields: [
        { k: 'cab', label: '캐비닛 규격', type: 'select', options: LED_CABS.map((c) => [c.id, c.name]) },
        { k: 'cols', label: '가로 개수', unit: '개', int: true }, { k: 'rows', label: '세로 개수', unit: '개', int: true },
        { k: 'pitch', label: '피치 (P)', type: 'select', options: LED_PITCH.map((v) => [v, `P${v}`]), num: true },
        { k: 'bottom', label: '바닥에서 화면 아래까지', unit: 'mm' },
        { k: 'support', label: '세우는 방식', type: 'select', options: [['ground', '바닥 지지 틀 (뒤 버팀대)'], ['wall', '벽에 붙이는 틀'], ['none', '화면만 (트러스에 매달기)']] },
        { k: 'pipe', label: '틀 파이프', type: 'bar' }, { k: 'footL', label: '뒤 받침 길이', unit: 'mm' }, { k: 'toe', label: '앞 받침 길이', unit: 'mm' },
        { k: 'wm2', label: '최대 소비 전력', type: 'select', options: [[450, '실내 저전력 450 W/㎡'], [650, '실내 650 W/㎡'], [850, '실외 850 W/㎡']], num: true },
        { k: 'cabKg', label: '캐비닛 1개 무게 (비우면 규격값)', unit: 'kg', optional: true },
      ],
    },
    free: {
      label: '자유 설계 (부재를 하나씩)',
      // ‘부재로 풀기’로 넘어온 마감사양·3D 보는 방향은 그대로 지님
      make: (p) => ({ parts: [], hw: [], info: [], ...(Array.isArray(p.spec) && p.spec.length ? { spec: p.spec.slice(0, 6).map((s) => String(s).slice(0, 60)) } : {}), ...(typeof p.cam === 'number' ? { cam: p.cam } : {}) }),
      defaults: {}, presets: [],
      fields: [{ k: 'handle', label: '손잡이 (문·서랍 앞판으로 정한 부재)', type: 'select', options: HANDLES, when: (p, el) => !!el && (el.parts || []).some((q) => q && ['dl', 'dr', 'df'].includes(q.mv)) }],
    },
    model: { label: '내려받은 3D 모델 보기', make: () => ({ parts: [], hw: [], info: [] }), defaults: {}, presets: [], fields: [] },
  };

  /* ── 설계물 ── */
  const newId = () => `dsg-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  function create(kind, preset = null, name = '') {
    const K = KINDS[kind] || KINDS.free;
    return { id: newId(), type: 'design', layer: 'design', room: null, memo: '', createdAt: new Date().toISOString(), kind: KINDS[kind] ? kind : 'free', name: name || K.label.replace(/\s*\(.*$/, ''), p: { ...K.defaults, ...(preset || {}) }, parts: [] };
  }
  /** 직접 넣은 부재를 깨끗하게 (저장된 데이터가 깨져 있어도 안전하게) */
  const MOVES = ['dl', 'dr', 'df', 'dw'], FACES = ['r', 'l', 'b'];
  /** 직접 넣은 부재의 움직임(mv)을 3D용 값(an)으로: 문은 마주 보고 선 사람의 왼쪽/오른쪽 끝·바깥 면이 경첩 자리, 서랍은 보는 쪽으로 나옴.
      보는 쪽(mo)이 없으면 — 얇은 쪽이 X인 판은 바깥쪽(가운데에서 먼 쪽), 그 밖에는 앞 */
  function moveOf(q, b) {
    const thinX = q.w < q.d && q.w <= q.h;
    const face = q.mo || (thinX ? (q.x + q.w / 2 < (b.min[0] + b.max[0]) / 2 ? 'l' : 'r') : 'f');
    const out = face === 'f' ? [0, -1] : face === 'b' ? [0, 1] : face === 'r' ? [1, 0] : [-1, 0];
    if (q.mv === 'dl' || q.mv === 'dr') {
      const L = q.mv === 'dl';
      const ax = face === 'f' ? [L ? q.x : q.x + q.w, q.y] : face === 'b' ? [L ? q.x + q.w : q.x, q.y + q.d] : face === 'r' ? [q.x + q.w, L ? q.y : q.y + q.d] : [q.x, L ? q.y + q.d : q.y];
      return { ...q, door: true, an: { t: 'door', ax: ax.map(r1), dir: L ? -1 : 1, out } };
    }
    const depth = face === 'f' || face === 'b' ? b.max[1] - b.min[1] : b.max[0] - b.min[0];
    return { ...q, dr: 'u', ...(q.mv === 'df' ? { front: true } : {}), an: { t: 'drawer', v: out, max: q.mx || Math.max(120, Math.min(420, Math.round(depth * 0.7))) } };
  }
  /** 묶음 (3.19): 같은 gp를 가진 직접 넣은 부재는 화면에서 한 덩어리로 골라지고 옮겨짐 (부재표·재단에는 상관없음) */
  const gpOf = (q) => (typeof q.gp === 'string' && /^[\w-]{1,32}$/.test(q.gp) ? { gp: q.gp } : {});
  /** 잠금·숨김 (3.20): lock = 화면에서 눌러도 안 골라짐 · hide = 화면(2D·3D 작업)에서 안 보임 — PDF·부재표·재단에는 그대로.
      (hd는 손잡이·벽면처럼 크기·조립도에서 빼는 표시라 따로 씀) */
  const lhOf = (q) => ({ ...(q.lock === true ? { lock: true } : {}), ...(q.hide === true ? { hide: true } : {}) });
  function cleanPart(q, i) {
    if (!q || typeof q !== 'object') return null;
    const f = (v) => (Number.isFinite(+v) ? r1(+v) : 0);
    const keep = q.s !== 'bar' && (q.role === 'slab' || q.role === 'fix') ? q.role : null; // ‘부재로 풀기’로 넘어온 상판·기기(싱크볼 따위)
    const m = keep ? (keep === 'slab' ? 'top' : 'fix') : mat(q.m) ? q.m : 'ply18', n = String(q.n || '부재').slice(0, 30), id = typeof q.id === 'string' ? q.id : `u${i}`;
    if ((q.role === 'lite' || q.m === 'ledline') && Array.isArray(q.a) && Array.isArray(q.b) && !q.halo) { // LED 라인
      const L = LS();
      return { id, s: 'bar', n, m: 'ledline', role: 'lite', a: q.a.slice(0, 3).map(f), b: q.b.slice(0, 3).map(f), lt: L.type(q.lt).id, k: L.temp(q.k), pf: q.pf === 'none' ? 'none' : 'alu', c: L.light(q.k), ...(q.run ? { run: String(q.run).slice(0, 24) } : {}), ...gpOf(q), ...lhOf(q), user: true };
    }
    const nt = typeof q.nt === 'string' && q.nt.trim() ? { nt: q.nt.trim().slice(0, 40) } : {}; // 부재표 비고에 적을 글 (끝 30° 사선 따위)
    if (q.s === 'bar' && Array.isArray(q.a) && Array.isArray(q.b)) {
      const M = BARS.find((b) => b.id === m) ? m : 'sq50';
      const tp = Number.isFinite(+q.tp) && +q.tp > 0 && +q.tp < 1 ? { tp: Math.max(0.2, Math.round(+q.tp * 100) / 100) } : {}; // 끝 b를 가늘게 (테이퍼)
      return { id, s: 'bar', n, m: M, role: 'bar', a: q.a.slice(0, 3).map(f), b: q.b.slice(0, 3).map(f), ...tp, ...nt, ...gpOf(q), ...lhOf(q), user: true };
    }
    const w = Math.max(1, f(q.w)), d = Math.max(1, f(q.d)), h = Math.max(1, f(q.h));
    const isBar = !keep && !!BARS.find((b) => b.id === m);
    const col = /^#[0-9a-f]{6}$/i.test(q.c || '') ? { c: q.c, fin: String(q.fin || '').slice(0, 20) } : {}; // 마감 색
    // 3D에서의 움직임: 문(왼쪽·오른쪽 경첩)·서랍 앞판·서랍 통. mo: 앞면이 보는 쪽(없으면 앞), mx: 서랍이 나오는 길이
    // 기울임: 가운데를 지나는 축(ra)으로 rd도 (−180 < rd ≤ 180). 기울인 판은 문·서랍으로 움직이지 않음
    let rd = PLANE[q.ra] && Number.isFinite(+q.rd) ? ((((+q.rd + 180) % 360) + 360) % 360) - 180 : 0;
    if (rd === -180) rd = 180;
    // 두 방향 이상으로 돌린 것: 회전 행렬 rm (있으면 ra·rd보다 먼저). 돌지 않은 행렬은 버림
    const rmv = Array.isArray(q.rm) && q.rm.length === 9 ? q.rm.map((v) => Math.round(+v * 1e6) / 1e6) : null;
    const rmx = rmv && isRot(rmv) && asSingle(rmv) !== null ? { rm: rmv } : {};
    const rot = !rmx.rm && q.s !== 'rnd' && q.s !== 'poly' && q.s !== 'arc' && Math.abs(rd) > 0.05 ? { ra: q.ra, rd: Math.round(rd * 10) / 10 } : {};
    const mv = !isBar && !rot.ra && !rmx.rm && MOVES.includes(q.mv) ? { mv: q.mv, ...(FACES.includes(q.mo) ? { mo: q.mo } : {}), ...(Number.isFinite(+q.mx) && +q.mx > 0 ? { mx: Math.min(900, r1(+q.mx)) } : {}) } : {};
    const more = keep ? { ...(q.mn ? { mn: String(q.mn).slice(0, 40) } : {}), ...(q.gl ? { gl: true } : {}), ...(q.metal ? { metal: true } : {}) } : {};
    const eb = Number.isFinite(+q.eb) && +q.eb > 0 ? { eb: r1(+q.eb) } : {};
    if (q.s === 'rnd') { // 둥근 부재 (원·타원·모서리 R)
      const ax = ['x', 'y', 'z'].includes(q.ax) ? q.ax : 'z', r = Math.max(0, Math.min(5000, f(q.r)));
      // 각재·파이프의 길이는 둥근 면과 상관없이 가장 긴 쪽 (부재표의 절단 길이)
      return { id, s: 'rnd', n, m, role: keep || (isBar ? 'bar' : 'panel'), ...(isBar ? { axis: w >= d && w >= h ? 'x' : d >= h ? 'y' : 'z' } : {}), x: f(q.x), y: f(q.y), z: f(q.z), w, d, h, ax, r, ...(q.full ? { full: true } : {}), ...col, ...eb, ...rmx, ...gpOf(q), ...lhOf(q), user: true };
    }
    if ((q.s === 'poly' || q.s === 'arc') && Array.isArray(q.pts)) { // 곡선 부재 (‘부재로 풀기’한 아치 벽 따위)
      const pts = q.pts.slice(0, 400).filter((p) => Array.isArray(p) && Number.isFinite(+p[0]) && Number.isFinite(+p[1])).map((p) => [f(p[0]), f(p[1])]);
      if (pts.length < (q.s === 'poly' ? 3 : 2)) return null;
      const S = SHEETS.find((s) => s.id === q.m) ? q.m : 'ply9', ax = q.ax === 'x' || q.ax === 'z' ? q.ax : 'y';
      const [ku, kv, ka] = planeOf({ ax }), lo = [f(q.x), f(q.y), f(q.z)], th = [w, d, h][ka], abs = pts.map(([u, v]) => [lo[ku] + u, lo[kv] + v]);
      // 둥근 모서리(rv)·휜 변(bw): 점 수와 같은 길이일 때만
      const arr = (a, lo2, hi2) => (Array.isArray(a) && a.length === pts.length ? a.map((v) => Math.max(lo2, Math.min(hi2, Number.isFinite(+v) ? r1(+v) : 0))) : null);
      const rv = q.s === 'poly' ? arr(q.rv, 0, 5000) : null, bw = q.s === 'poly' ? arr(q.bw, -5000, 5000) : null;
      const hl = q.s === 'poly' ? cleanHoles(q.hl) : null; // 구멍 (3.17)
      const cv = { ...(rv && rv.some((r) => r > 0) ? { rv } : {}), ...(bw && bw.some((b) => Math.abs(b) > 0.05) ? { bw } : {}), ...(hl ? { hla: hl.map((h) => ({ ...h, u: lo[ku] + h.u, v: lo[kv] + h.v })) } : {}) };
      const P = q.s === 'poly' ? polyOn(ax, n, S, abs, lo[ka], th, cv) : arcOn(ax, n, S, abs, lo[ka], th, Math.max(1, Math.min(100, f(q.t) || 5)));
      return { ...P, id, ...(keep === 'fix' ? { role: 'fix', m: 'fix' } : {}), ...col, ...(ax === 'y' && !keep && !rmx.rm ? mv : {}), ...(q.pg ? { pg: true } : {}), ...nt, ...eb, ...rmx, ...gpOf(q), ...lhOf(q), user: true };
    }
    return { id, s: 'box', n, m, role: keep || (isBar ? 'bar' : 'panel'), ...(isBar ? { axis: w >= d && w >= h ? 'x' : d >= h ? 'y' : 'z' } : {}), x: f(q.x), y: f(q.y), z: f(q.z), w, d, h, ...col, ...mv, ...rot, ...rmx, ...more, ...eb, ...nt, ...gpOf(q), ...lhOf(q), user: true };
  }
  const cache = new WeakMap(); // 설계물 → { key, out }
  /** 설계물의 부재 전체(값으로 만든 것 + 직접 넣은 것)와 크기. 돌려주는 값: { parts, hw, info, size: { w, d, h }, min: [x, y, z] } */
  function build(el) {
    const key = JSON.stringify([el.kind, el.p, el.parts]);
    const hit = cache.get(el);
    if (hit && hit.key === key) return hit.out;
    const K = KINDS[el.kind] || KINDS.free;
    let made;
    try { made = K.make(el.p || {}); } catch (e) { made = { parts: [], hw: [], info: [['오류', '값을 확인해 주세요', String(e && e.message)]] }; }
    const parts = made.parts.map((q, i) => ({ id: `g${i}`, ...q }));
    (Array.isArray(el.parts) ? el.parts : []).forEach((q, i) => { const c = cleanPart(q, i); if (c) parts.push(c); });
    const b = bounds(parts);
    // 직접 넣은 부재 가운데 문·서랍으로 정한 것: 움직임 값을 달고, 경첩·레일·손잡이를 철물에 더함
    const hw = (made.hw || []).map((h) => ({ ...h })), moved = [];
    parts.forEach((q, i) => { if (q.user && q.mv && q.s !== 'bar') { parts[i] = moveOf(q, b); moved.push(parts[i]); } });
    if (moved.length) {
      moved.forEach((q) => { if (q.door) addHw(hw, '경첩 (싱크 경첩)', hingesFor(q.h)); else if (q.mv === 'df') addHw(hw, '서랍 레일 (1조)', 1); });
      const grips = moved.filter((q) => q.mv !== 'dw').length;
      if ((el.p || {}).handle === 'none') addHw(hw, '푸시 래치 (누르면 열림)', grips);
      else { const hs = handles(moved); hs.forEach((h, i) => parts.push({ id: `h${i}`, ...h })); addHw(hw, '손잡이', hs.length); }
    }
    made.hw = hw;
    // LED 라인: 3D에서 번지는 빛(반투명) 부재를 붙이고 마감사양에 한 줄
    const lites = parts.filter((q) => q.role === 'lite' && !q.halo);
    if (lites.length) {
      lites.forEach((q) => parts.push({ ...q, id: `${q.id}~`, n: 'LED 빛', halo: true, sw: 46, sh: 46, al: 0.2, user: false }));
      const L = LS(), q0 = lites[0];
      if (!(made.spec || []).some((t) => /^LED/.test(t))) made.spec = [...(made.spec || []), `LED: ${L.type(q0.lt).name} · ${L.tempName(q0.k)}${q0.pf === 'none' ? '' : ' · 알루미늄 프로파일'}`];
    }
    const out = { ...made, parts, size: { w: r1(b.max[0] - b.min[0]), d: r1(b.max[1] - b.min[1]), h: r1(b.max[2] - b.min[2]) }, min: b.min, max: b.max };
    cache.set(el, { key, out });
    return out;
  }
  /** 부재 하나의 여덟 구석 (비스듬한 막대는 a→b를 따라 단면을 세움) */
  /** 둘러싼 상자의 여덟 구석 (돌리기 전) */
  const rawCorners = (q) => { const { x, y, z, w, d, h } = q; return [[x, y, z], [x + w, y, z], [x + w, y + d, z], [x, y + d, z], [x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]]; };
  function corners(q) {
    if (q.s !== 'bar') {
      const { x, y, z, w, d, h } = q;
      const c = rawCorners(q);
      if (rotated(q)) { const cen = [x + w / 2, y + d / 2, z + h / 2]; return c.map((p) => rotAbout(q.rm, cen, p)); } // 회전 행렬
      if (!tilted(q)) return c;
      // 기울인 상자: 가운데를 지나는 축(ra)으로 rd도 — 그 축을 마주 보는 그림(y 정면·z 평면·x 측면)에서 반시계가 +
      const [ku, kv] = PLANE[q.ra], t = (q.rd * Math.PI) / 180, ca = Math.cos(t), sa = Math.sin(t), cen = [x + w / 2, y + d / 2, z + h / 2];
      return c.map((p) => { const du = p[ku] - cen[ku], dv = p[kv] - cen[kv], o = p.slice(); o[ku] = cen[ku] + du * ca - dv * sa; o[kv] = cen[kv] + du * sa + dv * ca; return o; });
    }
    const B = q.role === 'lite' ? { sw: q.sw || LITE.sw, sh: q.sh || LITE.sh } : bar(q.m), a = q.a, b = q.b;
    let ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const L = Math.hypot(ux, uy, uz) || 1;
    ux /= L; uy /= L; uz /= L;
    // 단면의 한 축은 X(막대가 X와 나란하면 Y), 다른 축은 그 둘과 직각
    let px = Math.abs(ux) > 0.9 ? [0, 1, 0] : [1, 0, 0];
    const dot = px[0] * ux + px[1] * uy + px[2] * uz;
    px = [px[0] - dot * ux, px[1] - dot * uy, px[2] - dot * uz];
    const pl = Math.hypot(px[0], px[1], px[2]) || 1;
    px = px.map((v) => v / pl);
    const py = [uy * px[2] - uz * px[1], uz * px[0] - ux * px[2], ux * px[1] - uy * px[0]];
    const hw = B.sw / 2, hh = B.sh / 2, out = [], tp = taperOf(q);
    [a, b].forEach((c, e) => { const k = e ? tp : 1; [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([i, j]) => out.push([c[0] + px[0] * hw * k * i + py[0] * hh * k * j, c[1] + px[1] * hw * k * i + py[1] * hh * k * j, c[2] + px[2] * hw * k * i + py[2] * hh * k * j])); });
    return out;
  }
  /** 기울인 상자인지 (ra 축으로 rd도) */
  const tilted = (q) => q.s === 'box' && !!PLANE[q.ra] && Number.isFinite(q.rd) && Math.abs(q.rd) > 0.05;
  /** 막대 끝 b의 단면 비율 (1이면 곧은 막대) */
  const taperOf = (q) => (q.s === 'bar' && q.role !== 'lite' && q.tp > 0 && q.tp < 1 ? Math.max(0.2, q.tp) : 1);
  function bounds(parts) {
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    parts.forEach((q) => { if (q.hd || q.halo) return; corners(q).forEach((c) => { for (let k = 0; k < 3; k++) { if (c[k] < min[k]) min[k] = c[k]; if (c[k] > max[k]) max[k] = c[k]; } }); }); // 손잡이(hd)는 크기에 안 넣음
    if (min[0] === Infinity) return { min: [0, 0, 0], max: [0, 0, 0] };
    return { min, max };
  }

  /* ── 재단표 ── */
  const lenOf = (q) => (q.s === 'bar' ? Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1], q.b[2] - q.a[2]) : q.axis === 'x' ? q.w : q.axis === 'y' ? q.d : q.axis === 'z' ? q.h : Math.max(q.w, q.d, q.h));
  function weightOf(parts) {
    let kg = 0;
    parts.forEach((q) => {
      if (q.role === 'bar') kg += (lenOf(q) / 1000) * bar(q.m).kgm;
      else if (q.role === 'panel') kg += ((q.w * q.d * q.h) / 1e9) * sheet(q.m).dens * (q.s === 'rnd' && q.full ? Math.PI / 4 : 1);
    });
    return kg;
  }
  /** 막대 자르기: 긴 것부터 원자재(stock)에 넣음 (톱날 kerf). 원자재보다 긴 것은 이어 써야 함. 돌려주는 값: { bars: [[길이…]], waste(mm), joined(이어야 하는 개수) } */
  function nest1d(lengths, stock, kerf = KERF) {
    const bars = [], left = [];
    let joined = 0;
    lengths.slice().sort((a, b) => b - a).forEach((raw) => {
      let len = raw;
      if (len > stock) { joined++; while (len > stock) { bars.push([stock]); left.push(0); len -= stock; } }
      if (len <= 0) return;
      let i = left.findIndex((v) => v >= len);
      if (i < 0) { bars.push([]); left.push(stock); i = bars.length - 1; }
      bars[i].push(r1(len));
      left[i] -= len + kerf;
    });
    return { bars, waste: Math.round(left.reduce((t, v) => t + Math.max(0, v), 0)), joined };
  }
  /** 판 자르기(어림): 높은 것부터 줄을 지어 원장(2440×1220)에 놓음 — 돌려 놓기 허용, 결 방향은 보지 않음.
      pieces: [{ l, w, n(이름) }] → [{ rects: [{ x, y, w, h, n }] }] (원장마다) */
  function nest2d(pieces, SW = SHEET_W, SH = SHEET_H, kerf = KERF) {
    const list = pieces.map((p) => ({ n: p.n, a: Math.max(p.l, p.w), b: Math.min(p.l, p.w) })).sort((p, q) => q.b - p.b || q.a - p.a);
    const sheets = [];
    const open = () => { const s = { rects: [], rows: [], used: 0 }; sheets.push(s); return s; };
    list.forEach((p) => {
      // 놓을 방향: 긴 변을 가로로 (원장에 안 들어가면 세로로). 원장보다 큰 판은 통째로 한 장을 차지한 것으로 셈
      const fitsFlat = p.a <= SW && p.b <= SH, fitsUp = p.b <= SW && p.a <= SH;
      const w = fitsFlat || !fitsUp ? p.a : p.b, h = fitsFlat || !fitsUp ? p.b : p.a;
      if (!fitsFlat && !fitsUp) { const s = open(); s.rects.push({ x: 0, y: 0, w: Math.min(w, SW), h: Math.min(h, SH), n: p.n, over: true }); s.rows.push({ y: 0, h: SH, x: SW }); s.used = SH; return; }
      for (const s of sheets) {
        const row = s.rows.find((r) => r.h >= h && SW - r.x >= w);
        if (row) { s.rects.push({ x: row.x, y: row.y, w, h, n: p.n }); row.x += w + kerf; return; }
        if (SH - s.used >= h) { s.rows.push({ y: s.used, h, x: w + kerf }); s.rects.push({ x: 0, y: s.used, w, h, n: p.n }); s.used += h + kerf; return; }
      }
      const s = open();
      s.rows.push({ y: 0, h, x: w + kerf });
      s.rects.push({ x: 0, y: 0, w, h, n: p.n });
      s.used = h + kerf;
    });
    return sheets.map((s) => ({ rects: s.rects }));
  }
  /** 부품 기호: 0 → A, 25 → Z, 26 → AA … */
  const tagName = (i) => { let t = '', n = i + 1; while (n > 0) { t = String.fromCharCode(65 + ((n - 1) % 26)) + t; n = Math.floor((n - 1) / 26); } return t; };
  /** 부재표 비고에 적을 글: 직접 적은 글(nt), 없으면 기울인 판의 각도 */
  const noteOf = (q) => q.nt || (tilted(q) ? `기울여 붙임 ${r1(Math.abs(q.rd))}°` : rotated(q) ? '비스듬히 붙임 (두 방향으로 돌림)' : '');
  /** 재단표: 판재(자재·마감 색·크기별), 막대(자재·길이별), 상판, 전광판, 마감재, 철물, 엣지 길이, 무게 */
  function bom(el) {
    const B = build(el);
    const panels = new Map(), bars = new Map(), tops = new Map(), lites = [];
    const rowOf = new Map(); // 부재 → 부재표의 줄 (조립도의 부품 기호를 붙일 때)
    let leds = 0, edge = 0, topKg = 0;
    B.parts.forEach((q) => {
      if (q.role === 'led') { leds++; return; }
      if (q.role === 'lite') { if (!q.halo) lites.push(q); return; }
      if (q.eb > 0) edge += q.eb;
      if (q.role === 'panel') {
        // 곡선 판은 둘러싼 네모(윤곽을 따라 자름), 휨합판 띠는 곡선 길이 × 깊이
        const cut = q.s === 'poly' ? (rectPoly(q) ? '' : q.pg && !curvy(q) ? 'poly' : 'curve') : q.s === 'arc' ? 'bend' : q.s === 'rnd' ? (q.full ? 'round' : q.r >= 0.5 ? `r${q.r}` : '') : '';
        const [ku, kv, ka] = planeOf(q), z3 = [q.w, q.d, q.h]; // 다각형·띠: 윤곽이 놓인 면의 두 치수와 미는 치수
        const S = sheet(q.m), dims = cut === 'curve' || cut === 'poly' ? [Math.max(z3[ku], z3[kv]), Math.min(z3[ku], z3[kv]), z3[ka]] : cut === 'bend' ? [r1(arcLen(q)), z3[ka], q.t] : [q.w, q.d, q.h].sort((a, b) => b - a);
        const hd = holeNote(q), hn = hd ? holeRings(q).filter((r) => r.ok).length : 0; // 구멍 (3.17): 크기별 개수 — 구멍이 다르면 다른 줄. hn: 한 장의 구멍 수
        const fin = q.fin || '', nt = noteOf(q), key = `${S.id}|${fin}|${dims[0]}|${dims[1]}|${q.n}|${cut}|${nt}|${hd}`;
        const cur = panels.get(key) || { m: S.id, g: `${S.id}|${fin}`, mat: fin ? `${S.name} · ${fin}` : S.name, fin, n: q.n, l: dims[0], w: dims[1], t: dims[2], q: 0, eb: 0, cut, ...(nt ? { nt } : {}), ...(hd ? { hd, hn } : {}) };
        cur.q++;
        cur.eb += q.eb || 0;
        panels.set(key, cur); rowOf.set(q, cur);
      } else if (q.role === 'slab') {
        const dims = [q.w, q.d, q.h].sort((a, b) => b - a), key = `${q.n}|${q.mn || ''}|${dims[0]}|${dims[1]}|${dims[2]}`;
        const cur = tops.get(key) || { n: q.n, mat: q.mn || '상판', l: dims[0], w: dims[1], t: dims[2], q: 0 };
        cur.q++;
        tops.set(key, cur); rowOf.set(q, cur);
        topKg += ((q.w * q.d * q.h) / 1e9) * (q.dens || 1700);
      } else if (q.role === 'bar') {
        const M = bar(q.m), len = r1(lenOf(q)), tp = taperOf(q), nt = noteOf(q), key = `${M.id}|${len}|${q.n}|${q.s === 'bar' ? 'x' : ''}|${tp}|${nt}`;
        // 비스듬한 막대: 두 축 넘게 기울어 있으면 끝을 각도에 맞춰 자름 (곧게 선 테이퍼 다리는 아님)
        const slant = q.s === 'bar' && (tp === 1 || [0, 1, 2].filter((k) => Math.abs(q.a[k] - q.b[k]) > 0.5).length > 1);
        const cur = bars.get(key) || { m: M.id, mat: M.name, n: q.n, len, q: 0, slant, ...(tp < 1 ? { taper: tp } : {}), ...(nt ? { nt } : {}) };
        cur.q++;
        bars.set(key, cur); rowOf.set(q, cur);
      }
    });
    const panelRows = [...panels.values()].sort((a, b) => a.mat.localeCompare(b.mat, 'ko') || b.l * b.w - a.l * a.w);
    const barRows = [...bars.values()].sort((a, b) => a.mat.localeCompare(b.mat, 'ko') || b.len - a.len);
    const topRows = [...tops.values()].sort((a, b) => b.l - a.l);
    // 부품 기호: 부재표 줄마다 A, B, C… (판재 → 각재·파이프 → 상판 차례). 조립도의 풍선과 같은 글자
    [...panelRows, ...barRows, ...topRows].forEach((r, i) => { r.tag = tagName(i); });
    const sheets = [], stocks = [];
    [...new Set(panelRows.map((r) => r.g))].forEach((g) => {
      const rows = panelRows.filter((r) => r.g === g), S = sheet(rows[0].m);
      const pieces = rows.flatMap((r) => Array.from({ length: r.q }, () => ({ l: r.l, w: r.w, n: r.n })));
      const SW = S.sw || SHEET_W, SH = S.sh || SHEET_H, layout = nest2d(pieces, SW, SH);
      const area = rows.reduce((t, r) => t + (r.l * r.w * r.q) / 1e6, 0);
      sheets.push({ m: S.id, g, mat: rows[0].mat, fin: rows[0].fin, sw: SW, sh: SH, count: layout.length, area: Math.round(area * 100) / 100, layout, kg: r1(rows.reduce((t, r) => t + ((r.l * r.w * r.t * r.q) / 1e9) * S.dens, 0)) });
    });
    [...new Set(barRows.map((r) => r.m))].forEach((m) => {
      const rows = barRows.filter((r) => r.m === m), M = bar(m);
      const cut = nest1d(rows.flatMap((r) => Array.from({ length: r.q }, () => r.len)), M.stock);
      const total = rows.reduce((t, r) => t + r.len * r.q, 0);
      stocks.push({ m, mat: M.name, stock: M.stock, count: cut.bars.length, total: Math.round(total), waste: cut.waste, joined: cut.joined, layout: cut.bars, kg: r1((total / 1000) * M.kgm), kgm: M.kgm });
    });
    const kg = sheets.reduce((t, s) => t + s.kg, 0) + stocks.reduce((t, s) => t + s.kg, 0) + (B.led ? B.led.kgScreen : 0) + topKg;
    // 엣지 밴딩: 보이는 마구리 길이 (자르고 붙일 때의 여유 10%를 더함), m로
    const edgeM = edge > 0 ? Math.ceil((edge * 1.1) / 100) / 10 : 0;
    // LED 라인: 같은 이름(run)의 선분은 한 구간, 이름 없는 것(직접 그린 것)은 끝이 맞닿으면 한 구간
    let lite = null;
    if (lites.length) {
      const named = new Map(), loose = [];
      lites.forEach((q) => { if (q.run) { const r = named.get(q.run) || { len: 0, type: q.lt, k: q.k, prof: q.pf }; r.len += lenOf(q); named.set(q.run, r); } else loose.push({ a: q.a, b: q.b, type: q.lt, k: q.k, prof: q.pf }); });
      lite = LS().plan([...named.values(), ...LS().chains(loose)]);
    }
    // 마감재(타일·살·몰딩·도장 넓이 따위): 설계 종류가 세어 준 수량 그대로 [{ n, q, u, note, trade }]
    const fin = (B.fin || []).filter((x) => x && x.q > 0).map((x) => ({ n: String(x.n), q: Math.round(x.q * 100) / 100, u: x.u || '개', note: x.note || '', trade: x.trade || '' }));
    const res = { panels: panelRows, bars: barRows, tops: topRows, sheets, stocks, leds, led: B.led || null, lite, fin, hw: B.hw || [], edge: edgeM, kg: r1(kg), size: B.size, spec: B.spec || [] };
    // tags[i]: build(el).parts[i]의 부품 기호 ('' = 부재표에 없는 것: LED·손잡이 따위). 값만 쓰는 곳(JSON)에는 나오지 않게
    Object.defineProperty(res, 'tags', { value: B.parts.map((q) => (rowOf.get(q) || {}).tag || ''), enumerable: false });
    return res;
  }
  /** 재료비: 이 기기에 적어 둔 단가(원장 한 장·원자재 한 본·엣지 1m·철물 하나)로. 돌려주는 값: { lines: [{ key, name, qty, unit, price, amount }], total, priced } */
  const PRICE_KEY = 'hjdm.dprices';
  const prices = () => { const v = App.storage && App.storage.read ? App.storage.read(PRICE_KEY, {}) : {}; return v && typeof v === 'object' ? v : {}; };
  function setPrice(key, value) {
    const all = { ...prices() }, n = Math.max(0, Math.round(Number(value) || 0));
    if (n) all[key] = n; else delete all[key];
    if (App.storage && App.storage.write) App.storage.write(PRICE_KEY, all);
    return n;
  }
  function cost(el) {
    const b = bom(el), P = prices(), lines = [];
    const add = (key, name, qty, unit) => { const price = P[key] || 0; lines.push({ key, name, qty, unit, price, amount: Math.round(price * qty) }); };
    b.sheets.forEach((s) => add(`sheet:${s.g}`, `${s.mat} 원장`, s.count, '장'));
    b.stocks.forEach((s) => add(`bar:${s.m}`, `${s.mat} ${s.stock / 1000}m`, s.count, '본'));
    const topLen = new Map(); // 상판은 재질마다 한 줄 (길이 합, m)
    b.tops.forEach((t) => topLen.set(t.mat, (topLen.get(t.mat) || 0) + t.l * t.q));
    topLen.forEach((len, mat) => add(`top:${mat}`, `상판 (${mat})`, Math.round(len / 100) / 10, 'm'));
    if (b.edge) add('edge', '엣지 밴딩', b.edge, 'm');
    if (b.led) add(`led:${b.led.cab.id}`, `LED 캐비닛 ${b.led.cab.name}`, b.led.count, '개');
    if (b.lite) b.lite.lines.forEach((l) => add(l.key, l.name, l.qty, l.unit));
    b.fin.forEach((x) => add(`fin:${x.n}`, x.n, x.q, x.u));
    b.hw.forEach((h) => add(`hw:${h.n.replace(/\s*\d+mm/, '')}`, h.n, h.q, '개'));
    return { lines, total: lines.reduce((t, l) => t + l.amount, 0), priced: lines.filter((l) => l.price > 0).length };
  }
  /** 둥근 판의 가공 글: 'round' 원·타원, 'r50' 모서리 R50 */
  const cutNote = (cut) => (cut === 'round' ? '원·타원 — 둘러싼 네모 크기, 윤곽대로 둥글게 자름' : /^r\d/.test(cut || '') ? `모서리 R${cut.slice(1)} 둥글게` : '');
  /** 판재 한 줄의 가공 글 (곡선·다각형·휘어 붙임·둥글게) */
  const panelNote0 = (r) => (r.cut === 'curve' ? '곡선 — 둘러싼 네모 크기, 윤곽을 따라 자름' : r.cut === 'poly' ? '다각형 — 둘러싼 네모 크기, 윤곽대로 자름' : r.cut === 'bend' ? '곡선을 따라 휘어 붙임 (길이는 곡선 길이)' : cutNote(r.cut));
  const panelNote = (r) => { const a = panelNote0(r); return r.hd ? (a ? `${a} · 구멍 ${r.hd}` : `구멍 ${r.hd}`) : a; };
  /** 각재·파이프 한 줄의 가공 글 (비스듬히·테이퍼·적어 둔 글) */
  const barNote = (r) => [r.slant ? '비스듬히 (끝을 각도에 맞춰 자름)' : '', r.taper ? `끝을 가늘게 (테이퍼 ${Math.round(r.taper * 100)}%)` : '', r.nt || ''].filter(Boolean).join(' · ');
  /** 재단표를 표(CSV·PDF용 줄)로 */
  function bomRows(el) {
    const b = bom(el), rows = [['구분', '자재', '이름', '길이(mm)', '폭(mm)', '두께(mm)', '수량', '비고', '기호']]; // 기호: 조립도의 풍선 글자 (끝 열 — 앞 열 차례는 그대로)
    b.panels.forEach((r) => rows.push(['판재', r.mat, r.n, r.l, r.w, r.t, r.q, [panelNote(r) || (r.eb ? `엣지 ${Math.round(r.eb / r.q)}mm씩` : ''), r.nt || ''].filter(Boolean).join(' · '), r.tag]));
    b.sheets.forEach((s) => rows.push(['판재 합계', s.mat, `원장 ${s.sh}×${s.sw}`, '', '', '', s.count, `넓이 ${s.area}㎡ · 약 ${s.kg}kg · 톱날 ${KERF}mm 어림`]));
    b.bars.forEach((r) => rows.push(['각재·파이프', r.mat, r.n, r.len, '', '', r.q, barNote(r), r.tag]));
    b.stocks.forEach((s) => rows.push(['각재·파이프 합계', s.mat, `원자재 ${s.stock / 1000}m`, s.total, '', '', s.count, `자투리 ${s.waste}mm · 약 ${s.kg}kg${s.joined ? ` · 원자재보다 긴 것 ${s.joined}개 (이어야 함)` : ''}`]));
    b.tops.forEach((t) => rows.push(['상판', t.mat, t.n, t.l, t.w, t.t, t.q, '', t.tag]));
    if (b.edge) rows.push(['엣지 밴딩', '', '보이는 마구리', Math.round(b.edge * 1000), '', '', '', `약 ${b.edge}m (여유 10% 더함)`]);
    if (b.led) rows.push(['전광판', 'LED 캐비닛', `${b.led.cab.name} mm`, b.led.cab.w, b.led.cab.h, b.led.cab.depth, b.led.count, `${b.led.cols}×${b.led.rows} · 약 ${Math.round(b.led.kgScreen)}kg · 최대 ${r1(b.led.maxW / 1000)}kW`]);
    b.fin.forEach((x) => rows.push(['마감재', '', x.n, x.u === 'm' ? Math.round(x.q * 1000) : '', '', '', x.u === 'm' || x.u === '㎡' ? '' : x.q, [`${x.q}${x.u}`, x.note].filter(Boolean).join(' · ')]));
    b.hw.forEach((h) => rows.push(['철물·부속', '', h.n, '', '', '', h.q, '']));
    if (b.lite) b.lite.lines.forEach((l) => rows.push(['LED 조명', '', l.name, l.unit === 'm' ? Math.round(l.qty * 1000) : '', '', '', l.unit === 'm' ? '' : l.qty, `${l.unit === 'm' ? `${l.qty}m · ` : `${l.unit} · `}${l.note}`]));
    if (b.lite) rows.push(['LED 조명 합계', '', b.lite.text, '', '', '', '', '어림 — 고른 제품의 사양서로 확인']);
    if (b.spec.length) rows.push(['마감사양', '', b.spec.join(' / '), '', '', '', '', '']);
    rows.push(['무게 합계', '', '', '', '', '', '', `약 ${b.kg}kg (철물 빼고)`]);
    return rows.map((r) => (r.length < 9 ? [...r, ''] : r));
  }

  /* ── 3D 모형용 상자들 (위 +y, 앞 +z로 바꿈) ── */
  const hexRgb = (s) => { const v = parseInt(String(s).replace('#', ''), 16) || 0; return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]; };
  /** o: { pick(강조할 부재 id), open(0~1: 문·서랍을 여는 정도), hideDoors(문짝을 뗌), explode(0~1: 부재를 벌림), base(닫힌 상태의 범위) } */
  function toBoxes(parts, o = {}) {
    const b = o.base || bounds(parts), depth = b.max[1] + b.min[1];
    const cen = [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2];
    const MAT = (App.gl3d && App.gl3d.MAT) || {};
    const conv = (c) => [c[0], c[2], depth - c[1]]; // (x, y, z) → (x, 높이, 앞이 +)
    const open = Math.max(0, Math.min(1, o.open || 0)), ex = Math.max(0, Math.min(1, o.explode || 0));
    const out = [];
    parts.forEach((q) => {
      if ((o.hideDoors && q.door) || q.ghost || q.wire || (o.hideHidden && q.hide)) return; // ghost: 부재표에만 있는 부재 (같은 자리에 색 입힌 겉이 그려짐) · wire: 도면의 윤곽선만 · hide: 화면에서 숨긴 부재 (3.20)
      const M = mat(q.m) || SHEETS[0];
      const c0 = corners(q);
      const pc = q.pc || [0, 1, 2].map((k) => c0.reduce((t, c) => t + c[k], 0) / c0.length); // 닫힌 자리의 가운데 (손잡이는 문짝의 가운데)
      hexes(q).forEach((h0) => {
      let cs = h0;
      if (open > 0 && q.an) {
        if (q.an.t === 'door') { // 경첩 쪽 모서리를 축으로 100°까지
          const a = open * 1.75 * q.an.dir, ca = Math.cos(a), sa = Math.sin(a), ax = q.an.ax[0], ay = q.an.ax[1];
          cs = cs.map((c) => { const dx = c[0] - ax, dy = c[1] - ay; return [ax + dx * ca - dy * sa, ay + dx * sa + dy * ca, c[2]]; });
        } else if (q.an.t === 'drawer') { // 앞으로 빠짐
          const k = q.an.max * open;
          cs = cs.map((c) => [c[0] + q.an.v[0] * k, c[1] + q.an.v[1] * k, c[2]]);
        }
      }
      if (ex > 0) { // 분해도: 가운데에서 바깥으로 벌리고 문짝·앞판은 앞으로 더
        const fv = q.door || q.front ? (q.an && (q.an.v || q.an.out)) || [0, -1] : [0, 0]; // 문짝·앞판이 보는 쪽 (옆벽 줄은 옆으로)
        const off = [(pc[0] - cen[0]) * ex * 0.6 + fv[0] * 260 * ex, (pc[1] - cen[1]) * ex * 0.6 + fv[1] * 260 * ex, (pc[2] - cen[2]) * ex * 0.45];
        cs = cs.map((c) => [c[0] + off[0], c[1] + off[1], c[2] + off[2]]);
      }
      const c = cs.map(conv);
      // 상자: corners 차례 [아래 4, 위 4] → meshio.fromBoxes 차례 [앞 아래 왼·오, 앞 위 오·왼, 뒤 아래 왼·오, 뒤 위 오·왼]
      // 비스듬한 막대: 끝면 b의 네 점이 ‘앞면’, 끝면 a의 네 점이 ‘뒷면’
      const k = q.s === 'bar' ? [c[4], c[5], c[6], c[7], c[0], c[1], c[2], c[3]] : [c[0], c[1], c[5], c[4], c[3], c[2], c[6], c[7]];
      const led2 = q.role === 'led', metal = !!(M.metal || q.metal);
      out.push({
        corners: k,
        color: o.pick && (o.pick === q.id || (o.pick instanceof Set && o.pick.has(q.id))) ? [0.95, 0.45, 0.1] : hexRgb(q.c || M.color), alpha: q.al != null ? q.al : M.alpha, metal,
        mat: q.role === 'lite' ? MAT.emissive : led2 || q.gl ? MAT.gloss : metal ? MAT.metal : q.role === 'panel' && !M.alpha ? MAT.grain : undefined, group: M.name || q.n,
      });
      });
    });
    return out;
  }
  /** 설계물을 3D 모형으로 (mm, 바닥 가운데가 원점). 부재가 없으면 null. o는 toBoxes와 같음 — 문을 열거나 벌려도 몸통은 제자리 */
  function toModel(el, o = {}) {
    const B = build(el);
    if (!B.parts.length) return null;
    const base = bounds(B.parts), depth = base.max[1] + base.min[1];
    const boxes = toBoxes(B.parts, { ...o, base });
    if (!boxes.length) return null;
    // 전광판 앞면: 화면이 켜진 것처럼 (캐비닛 앞에 얇은 판)
    if (B.led) {
      const MAT = (App.gl3d && App.gl3d.MAT) || {}, L = B.led, z0 = Math.min(...B.parts.filter((q) => q.role === 'led').map((q) => q.z));
      boxes.push({ min: [0, z0, depth + 1], max: [L.W, z0 + L.H, depth + 3], color: [0.16, 0.38, 0.78], mat: MAT.emissive, group: '화면' });
    }
    let model;
    if (o.open || o.explode || o.hideDoors) {
      // 닫힌 상태의 바닥 가운데를 원점으로 (움직이는 동안 몸통이 흔들리지 않게)
      const cx = (base.min[0] + base.max[0]) / 2, cz = depth - (base.min[1] + base.max[1]) / 2, y0 = base.min[2];
      boxes.forEach((bx) => {
        if (bx.corners) bx.corners = bx.corners.map((c) => [c[0] - cx, c[1] - y0, c[2] - cz]);
        else { bx.min = [bx.min[0] - cx, bx.min[1] - y0, bx.min[2] - cz]; bx.max = [bx.max[0] - cx, bx.max[1] - y0, bx.max[2] - cz]; }
      });
      model = App.meshio.fromBoxes(boxes);
    } else model = App.meshio.place(App.meshio.fromBoxes(boxes), { scale: 1 });
    model.lift = Math.max(0, Math.round(B.min[2])); // 바닥에서 떠 있는 높이 (벽에 붙이는 틀·화면)
    return model;
  }
  /** toModel과 같은 자리 맞춤으로 설계 좌표(mm) → 3D 장면 좌표(m) 바꾸는 함수 (3D 화면에서 손잡이·고르기). 부재가 없으면 null */
  function sceneMap(el) {
    const B = build(el);
    if (!B.parts.length) return null;
    const base = bounds(B.parts), depth = base.max[1] + base.min[1], boxes = toBoxes(B.parts, { base });
    if (B.led) { const L = B.led, z0 = Math.min(...B.parts.filter((q) => q.role === 'led').map((q) => q.z)); boxes.push({ min: [0, z0, depth + 1], max: [L.W, z0 + L.H, depth + 3] }); }
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    boxes.forEach((bx) => (bx.corners || [bx.min, bx.max]).forEach((c) => { for (let k = 0; k < 3; k++) { if (c[k] < mn[k]) mn[k] = c[k]; if (c[k] > mx[k]) mx[k] = c[k]; } }));
    const cx = (mn[0] + mx[0]) / 2, y0 = mn[1], cz = (mn[2] + mx[2]) / 2;
    const to = (p) => [(p[0] - cx) / 1000, (p[2] - y0) / 1000, (depth - p[1] - cz) / 1000];
    to.back = (s) => [s[0] * 1000 + cx, depth - (s[2] * 1000 + cz), s[1] * 1000 + y0]; // 장면 → 설계
    return to;
  }
  /** 저장된 직접 넣은 부재 가운데 둥근·휜 다각형의 둘러싼 네모를 실제 윤곽에 맞춤 (3.15 전에는 둥근 꼭짓점의 조절점까지 넣어 넓었음).
      두 방향 이상으로 돌린 것(rm)은 네모의 가운데가 도는 축이라, 옮겨진 가운데만큼 되돌려 화면의 자리는 그대로. 바뀐 것이 없으면 같은 배열 */
  function fitParts(parts) {
    if (!Array.isArray(parts)) return parts;
    let changed = false;
    const out = parts.map((q) => {
      if (!q || q.s !== 'poly' || !Array.isArray(q.pts) || q.pts.length < 3 || !curvy(q)) return q;
      const ax = q.ax === 'x' || q.ax === 'z' ? q.ax : 'y', [ku, kv, ka] = planeOf({ ax }), lo = [+q.x || 0, +q.y || 0, +q.z || 0], sz = [+q.w || 1, +q.d || 1, +q.h || 1];
      const abs = q.pts.map((p) => [lo[ku] + (+p[0] || 0), lo[kv] + (+p[1] || 0)]), P = polyOn(ax, q.n, q.m, abs, lo[ka], sz[ka], { rv: q.rv, bw: q.bw });
      if (P.x === q.x && P.y === q.y && P.z === q.z && P.w === q.w && P.d === q.d && P.h === q.h) return q;
      const nx = { x: P.x, y: P.y, z: P.z, w: P.w, d: P.d, h: P.h, pts: P.pts };
      if (Array.isArray(q.rm) && q.rm.length === 9) { // 도는 축(가운데)이 옮겨진 만큼: (R − I)·Δ 만큼 통째로 옮김
        const c0 = [lo[0] + sz[0] / 2, lo[1] + sz[1] / 2, lo[2] + sz[2] / 2], c1 = [P.x + P.w / 2, P.y + P.d / 2, P.z + P.h / 2], dl = [c1[0] - c0[0], c1[1] - c0[1], c1[2] - c0[2]], Rd = apply3(q.rm, dl);
        nx.x = r1(P.x + Rd[0] - dl[0]); nx.y = r1(P.y + Rd[1] - dl[1]); nx.z = r1(P.z + Rd[2] - dl[2]);
      }
      changed = true;
      return { ...q, ...nx };
    });
    return changed ? out : parts;
  }
  /** 움직이는 부재(문짝·서랍)가 있는지 */
  const movable = (el) => { const B = build(el); return { doors: B.parts.some((q) => q.door), drawers: B.parts.some((q) => q.an && q.an.t === 'drawer') }; };

  App.design = {
    SHEETS, BARS, LED_CABS, LED_PITCH, KINDS, SHEET_W, SHEET_H, KERF,
    sheet, bar, mat, create, build, bom, bomRows, cost, prices, setPrice, bounds, corners, lenOf, weightOf, nest1d, nest2d, toBoxes, toModel, movable, cleanPart, box, rail, brace,
    FINISHES, finish, paint, hingesFor, slideFor, addHw, doorPart, drawerParts, handles, withHandles, HANDLES, MOVES, moveOf, LITE, ledParts, poly, arcPart, bandOf, outline2, arcLen, polyStrips, hexes, num, int, r1,
    RND_AX, rndOutline, rndPoint, cutNote, sceneMap, fitParts,
    PLANE, planeOf, planePt, polyOn, arcOn, spanOf, polyArea, tilted, taperOf, noteOf, panelNote, barNote, norm2, fitBar, legBar, TABLE_TOPS, TABLE_LEGS, tagName,
    curvy, bulgePts, filletPts, expandOutline, VIEW_AX, planeRot, mul3, apply3, rotAbout, isRot, asSingle, rotated, turned, rotOf, rotateBy, flipBy, solidFaces, rawCorners, signedPerm, axisTurn,
    HOLE_N, holeRing, holeRings, holes2, holesAbs, holeNote, holeText, holeLabel, holeList, HOLE_VIEW, cleanHoles, holeable, rectPoly, inPoly,
    /** 도면의 설계물들 (만든 차례) */
    all: () => (App.doc ? [...App.doc.all()].filter((e) => e.type === 'design') : []),
    /** 지금 보고 있는 설계물 */
    current() {
      const list = App.design.all();
      return list.find((e) => e.id === (App.current && App.current.designId)) || list[0] || null;
    },
  };
})();
