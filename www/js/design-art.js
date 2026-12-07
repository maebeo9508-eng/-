/* 설계 — 아트월(장식 벽)·게이트: 각재 틀 + 바탕판 위에 구역마다 다른 마감(도장·웨인스코팅·템바/루버·루바·육각/사각/브릭 타일·큰 패널),
   니치(선반)·TV 자리·무지주 선반·아치 통로, 걸레받이·천장 몰딩, 간접조명(LED).
   좌표는 design.js와 같음: X 벽을 따라(0~W), Y 두께(바탕판 앞면 0 → 뒤), Z 높이. 마감재는 바탕판 앞(y < 0)에 붙음. 아치 모양은 arch.js
   - 틀: 밑·윗깔도리, 샛기둥(간격마다 + 판 이음 자리), 개구부 옆 킹스터드·트리머, 헤더(인방)·창대 받침·크리플, 가로대(몸체이음)
   - 마감 조각은 모두 볼록 다각형으로 만들어 구역(비스듬한 경계 포함)에 맞춰 자르고 개구부를 따냄 → 네모면 상자, 아니면 다각형 부재
   - 마감재는 사 오는 것이라 그림·3D에는 나오고(role 'fix') 부재표에는 ‘마감재’ 수량으로 들어감: 타일 장수(여유 10%), 살·몰딩 길이, 도장 넓이 */
(function () {
  'use strict';
  const App = (window.App = window.App || {});
  const D = App.design, A = App.arch;
  if (!D || !A) return;
  const { box, sheet, bar, num, int, r1, finish, paint, addHw, poly, arcPart } = D;
  const uniq = (a) => [...new Set(a.map((v) => r1(v)))].sort((p, q) => p - q);
  const M2 = (mm2) => Math.round(mm2 / 1e4) / 100;            // mm² → ㎡ (소수 둘째 자리)
  const MM = (mm) => Math.round(mm / 100) / 10;               // mm → m (소수 첫째 자리)
  const ko = (v) => Math.round(v).toLocaleString('ko-KR');

  /* ── 볼록 다각형 자르기 ── */
  /** 볼록 다각형 P를 반평면 a·x + b·z ≤ c 안쪽만 남김 */
  function clipHalf(P, a, b, c) {
    const out = [], n = P.length;
    for (let i = 0; i < n; i++) {
      const p = P[i], q = P[(i + 1) % n], dp = a * p[0] + b * p[1] - c, dq = a * q[0] + b * q[1] - c;
      if (dp <= 1e-9) out.push(p);
      if ((dp < -1e-9 && dq > 1e-9) || (dp > 1e-9 && dq < -1e-9)) { const t = dp / (dp - dq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    }
    return out;
  }
  const areaOf = (P) => D.polyArea(P);
  const bboxOf = (P) => { let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; P.forEach(([x, z]) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }); return [x0, z0, x1, z1]; };
  /** 볼록 다각형에서 개구부(mask)를 따냄 → 볼록 조각들. mask: { x0, x1, z0, z1, top: [[x, z]…](윗선, 왼→오) } */
  function subtract(P, m) {
    const b = bboxOf(P);
    if (b[2] <= m.x0 + 0.01 || b[0] >= m.x1 - 0.01 || b[3] <= m.z0 + 0.01 || b[1] >= m.z1 - 0.01) return [P];
    const out = [], keep = (Q) => { if (Q.length >= 3 && areaOf(Q) > 1) out.push(Q); };
    keep(clipHalf(P, 1, 0, m.x0));                                   // 왼쪽
    keep(clipHalf(P, -1, 0, -m.x1));                                 // 오른쪽
    const mid = clipHalf(clipHalf(P, -1, 0, -m.x0), 1, 0, m.x1);     // 개구부 폭 안
    if (mid.length >= 3) {
      if (m.z0 > 0.5) keep(clipHalf(mid, 0, 1, m.z0));               // 아래
      for (let i = 0; i + 1 < m.top.length; i++) {                   // 위: 윗선의 토막마다 그 위쪽
        const [xa, za] = m.top[i], [xb, zb] = m.top[i + 1];
        if (xb - xa < 0.01) continue;
        const k = (zb - za) / (xb - xa);
        keep(clipHalf(clipHalf(clipHalf(mid, -1, 0, -xa), 1, 0, xb), k, -1, k * xa - za));
      }
    }
    return out;
  }
  const subtractAll = (P, masks) => masks.reduce((list, m) => list.flatMap((Q) => subtract(Q, m)), [P]);
  const isRect = (P) => P.length === 4 && P.every((p, i) => { const q = P[(i + 1) % 4]; return Math.abs(p[0] - q[0]) < 0.05 || Math.abs(p[1] - q[1]) < 0.05; });
  const rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  /** 0~1 흩뿌림 값 (같은 자리는 늘 같은 값 — 다시 그려도 무늬가 바뀌지 않게) */
  const rnd2 = (i, j) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); };
  const tone = (hex, t) => { // 밝게(+)·어둡게(−)
    const v = parseInt(String(hex).replace('#', ''), 16) || 0, f = (c) => Math.max(0, Math.min(255, Math.round(t >= 0 ? c + (255 - c) * t : c * (1 + t))));
    return `#${[(v >> 16) & 255, (v >> 8) & 255, v & 255].map((c) => f(c).toString(16).padStart(2, '0')).join('')}`;
  };

  /* ── 마감 종류 ── */
  const FIN_TYPES = [['paint', '도장 (퍼티 + 페인트)'], ['wains', '웨인스코팅 (몰딩 프레임)'], ['slat', '템바·루버 (세로 살)'], ['board', '루바 (세로 널)'], ['hex', '육각 타일'], ['tile', '사각 타일'], ['brick', '브릭 타일 (엇갈림)'], ['panel', '큰 패널 (줄눈)'], ['open', '마감 없음 (바탕판만)']];
  const FIN_SHORT = { paint: '도장', wains: '웨인스코팅', slat: '템바', board: '루바', hex: '육각 타일', tile: '타일', brick: '브릭 타일', panel: '패널', open: '바탕판' };
  const FIN_DEF = { paint: {}, wains: {}, slat: { a: 30, b: 20 }, board: { a: 110 }, hex: { a: 200 }, tile: { a: 600, b: 600 }, brick: { a: 200, b: 60 }, panel: { a: 600 }, open: {} };
  const EDGES = [['full', '반듯하게'], ['right', '오른쪽으로 흩어짐'], ['left', '왼쪽으로 흩어짐'], ['both', '양쪽으로 흩어짐']];
  const OP_KINDS = [['niche', '니치 (움푹한 칸)'], ['tv', 'TV 자리 (매립)'], ['shelf', '무지주 선반'], ['pass', '통로 (뚫림)'], ['cab', '띄운 하부장 (TV장)'], ['fire', '벽난로 자리 (매립)']];
  const OP_DEF = { niche: { w: 600, h: 1200, s: 900 }, tv: { w: 1500, h: 900, s: 800 }, shelf: { w: 900, h: 0, s: 1200 }, pass: { w: 900, h: 2100, s: 0 }, cab: { w: 1800, h: 400, s: 250 }, fire: { w: 1200, h: 450, s: 250 } };
  const OP_SHORT = { niche: '니치', tv: 'TV', shelf: '선반', pass: '통로', cab: '하부장', fire: '벽난로' };
  const surf = (t) => t === 'shelf' || t === 'cab'; // 벽 앞에 다는 것 (틀·바탕판을 따내지 않음)
  const FRAMES = ['wood30', 'wood3060', 'wood45', 'wood2x2', 'wood2x4', 'sq30', 'sq40'];
  const COVERS = ['ply9', 'ply12', 'mdf9', 'gyp95'];
  const SLAT_T = 20, BOARD_T = 12, TILE_T = 9, MOLD_T = 12, PANEL = 'mdf9', GROUT = 3;
  const MAX_PIECES = 4000; // 한 벽의 마감 조각 수 (그보다 잘게는 그리지 않음)

  function artwall(p) {
    const W = num(p.W, 3600, 600, 12000), H = num(p.H, 2400, 600, 5000), T = num(p.T, 120, 30, 600);
    const F = bar(FRAMES.includes(p.frame) ? p.frame : 'wood30'), fw = F.sw, fd = F.sh;
    const C = sheet(COVERS.includes(p.cover) ? p.cover : 'ply9'), ct = C.t, two = p.sides === 'both';
    const LN = sheet('bend5'), lt = ct, RB = sheet('ply12');                 // 니치·통로 안쪽은 바탕판과 같은 판, 아치 윗부분만 휨합판
    const SH = sheet(['ply18', 'mdf18', 'gls18', 'gls24', 'gls30', 'lpm18'].includes(p.shelfMat) ? p.shelfMat : 'gls24');
    const fWall = finish(p.fin), fTrim = finish(p.trim), fDado = finish(p.dadoFin), fNiche = finish(p.nicheFin);
    const wallC = fWall.color || '#f4f3ef', trimC = fTrim.color || '#f4f3ef';
    const pitch = num(p.pitch, 450, 250, 900), hmax = num(p.hmax, 1200, 0, 3000);
    const base = num(p.base, 80, 0, 300), crown = num(p.crown, 0, 0, 300);
    const parts = [], hw = [], labels = [], notes = [], fin = [];
    const yF = ct, Df0 = T - (two ? ct : 0) - yF;
    if (Df0 < Math.min(fd, 20)) return { parts, hw, info: [['두께', '너무 얇음', `벽 두께가 바탕판 두께와 틀(${fd}mm)을 합한 것보다 커야 합니다`]] };
    // 틀 한 줄이면 실제 두께는 바탕판 + 틀(+ 뒤판) — 넣은 두께가 그보다 커도 틀 뒤는 비워 둠. 두 줄은 넣은 두께 그대로
    const rowD = Math.min(fd, Df0), dbl = Df0 >= 2 * fd + 10, yB = dbl ? T - (two ? ct : 0) : yF + rowD, Df = yB - yF, Tt = yB + (two ? ct : 0);
    const rows = dbl ? [yF, yB - fd] : [yF];
    const addFin = (n, q, u, note, trade) => { if (!(q > 0)) return; const e = fin.find((x) => x.n === n && x.u === u); if (e) { e.q += q; if (note && !e.note) e.note = note; } else fin.push({ n, q, u, note: note || '', trade: trade || '목공' }); };

    /* ── 개구부·붙임: 크기를 벽 안에 들어가게, 자리(왼쪽에서)가 없으면 고르게 ── */
    const raw = (Array.isArray(p.ops) ? p.ops : []).map((o, oi) => [o, oi]).filter(([o]) => o && typeof o === 'object').slice(0, 12).map(([o, oi]) => {
      const t = OP_DEF[o.t] ? o.t : 'niche', d0 = OP_DEF[t];
      const w = num(o.w, d0.w, 150, Math.max(150, W - 2 * (fw + lt) - 20));
      const s = t === 'pass' ? 0 : num(o.s, d0.s, t === 'niche' ? 0 : 60, H - 200);
      const h = t === 'shelf' ? SH.t : num(o.h, d0.h, 150, Math.max(150, H - s - fw - 30));
      const head = t === 'tv' || t === 'fire' || surf(t) || o.head === 'flat' || !A.isArch(o.head) ? 'flat' : o.head;
      const nsh = t === 'niche' ? int(o.n, 0, 0, 8) : t === 'shelf' ? int(o.n, 1, 1, 6) : t === 'cab' ? int(o.n, 0, 0, 6) : 0; // 하부장: 문짝 수 (0이면 폭에 맞춤)
      const led = ['inner', 'shelf'].includes(o.led) && t !== 'fire' ? o.led : 'none';
      return { oi, t, w: r1(w), h: r1(h), s: r1(s), head, n: nsh, led, x: Number.isFinite(+o.x) && o.x !== '' && o.x != null ? +o.x : null, S: A.shape(head, w, h), dp: t === 'cab' ? num(o.dp, 400, 200, 700) : num(o.dp, 220, 80, 600), gap: num(o.gap, 350, 150, 900) };
    });
    const autos = raw.filter((o) => o.x == null), sumA = autos.reduce((t, o) => t + o.w, 0);
    let ax = (W - sumA) / (autos.length + 1);
    autos.forEach((o) => { o.x = Math.max(fw + lt, ax); ax += o.w + (W - sumA) / (autos.length + 1); });
    const ops = [];
    raw.forEach((o) => {
      o.x = r1(Math.max(surf(o.t) ? 0 : fw + lt, Math.min(W - o.w - (surf(o.t) ? 0 : fw + lt), o.x)));
      // 무지주 선반 여러 단: 위로 gap 간격. 다른 개구부와 겹치면 뺌 (선반은 니치·TV와만 견줌)
      const zs = o.t === 'shelf' ? Array.from({ length: o.n }, (_, i) => o.s + i * o.gap).filter((z) => z + SH.t <= H - 60) : [o.s];
      zs.forEach((z, i) => {
        const q = { ...o, s: r1(z), i };
        const hit = ops.find((r) => q.x < r.x + r.w + 2 * (fw + lt) && q.x + q.w > r.x - 2 * (fw + lt) && q.s < r.s + r.h + 40 && q.s + q.h > r.s - 40 && !(q.t === 'shelf' && r.t === 'shelf'));
        if (hit) { if (!notes.includes('겹치는 개구부·선반은 뺐습니다')) notes.push('겹치는 개구부·선반은 뺐습니다'); return; }
        ops.push(q);
      });
    });
    const holes = ops.filter((o) => !surf(o.t));                   // 틀·바탕판을 따내는 것 (니치·TV·벽난로·통로)
    const through = holes.filter((o) => o.t === 'pass');
    const floorHoles = holes.filter((o) => o.s === 0).sort((u, v) => u.x - v.x); // 바닥부터 시작하는 것 (통로·바닥 니치): 밑깔도리·걸레받이·아래 턱이 끊김
    /** 개구부 윗선 (절대 [x, z]) */
    const curve = (o, k = 28) => A.top(o.head, o.w, o.h, null, k).map(([u, v]) => [o.x + u, o.s + v]);
    const yAt = (o, x) => o.s + A.yAt(o.head, o.w, o.h, null, x - o.x);
    /** 마감을 따내는 모양 (개구부 둘레 여유 m) */
    const maskOf = (o, m = 0) => {
      if (surf(o.t)) return { x0: o.x, x1: o.x + o.w, z0: o.s, z1: o.s + o.h, top: [[o.x, o.s + o.h], [o.x + o.w, o.s + o.h]] };
      const top = A.isArch(o.head) ? A.top(o.head, o.w + 2 * m, o.h + m, o.S.rise + m, 24).map(([u, v]) => [o.x - m + u, o.s + v]) : [[o.x - m, o.s + o.h + m], [o.x + o.w + m, o.s + o.h + m]];
      return { x0: o.x - m, x1: o.x + o.w + m, z0: o.s > 0 ? o.s - m : 0, z1: o.s + o.h + m, top };
    };
    const masks = ops.map((o) => maskOf(o, 0));

    /* ── 구역: 왼쪽부터 폭(마지막은 남는 폭). 오른쪽 경계는 비스듬하게(lean) 또는 가운데 높이에서 꺾이게(chev: < 모양) 둘 수 있음 ── */
    let zl = (Array.isArray(p.zones) ? p.zones : []).map((z, i) => [z, i]).filter(([z]) => z && typeof z === 'object').slice(0, 8).map(([z, i]) => {
      const t = FIN_DEF[z.t] ? z.t : 'paint', d0 = FIN_DEF[t];
      return { i, t, w: num(z.w, 0, 0, W), a: num(z.a, d0.a || 0, 20, 2400), b: num(z.b, d0.b || 0, 0, 2400), dado: num(z.dado, 0, 0, H - 300), edge: EDGES.some((e) => e[0] === z.edge) ? z.edge : 'full', lean: num(z.lean, 0, -3000, 3000), chev: num(z.chev, 0, -3000, 3000), led: !!z.led && z.led !== '0' && z.led !== 'none', f: finish(z.c) };
    });
    if (!zl.length) zl = [{ i: 0, t: 'paint', w: 0, a: 0, b: 0, dado: 0, edge: 'full', lean: 0, chev: 0, f: finish('none') }];
    const fixedW = zl.slice(0, -1).reduce((t, z) => t + (z.w > 0 ? z.w : 0), 0), nAuto = zl.slice(0, -1).filter((z) => !(z.w > 0)).length + 1;
    const scale = fixedW > W - 100 * nAuto ? (W - 100 * nAuto) / fixedW : 1, autoW = (W - fixedW * scale) / nAuto;
    let zx = 0;
    zl.forEach((z, i) => { z.x0 = r1(zx); z.ww = i === zl.length - 1 ? W - zx : z.w > 0 ? z.w * scale : autoW; zx += z.ww; z.x1 = r1(i === zl.length - 1 ? W : zx); });
    // 경계선: 바닥·가운데 높이·꼭대기에서 x가 밀린 거리 [아래, 가운데, 위]. 비스듬하면 [0, 기울기/2, 기울기], 꺾이면 [0, 꺾임, 0]
    zl.forEach((z, i) => {
      const last = i === zl.length - 1, lim = (v) => Math.max(-(z.x1 - 50), Math.min(W - z.x1 - 50, v)), lr = lim(z.lean), cv = lim(z.chev);
      z.ro = last ? [0, 0, 0] : Math.abs(cv) > 0.5 ? [0, cv, 0] : [0, lr / 2, lr];
      z.lo = i ? zl[i - 1].ro : [0, 0, 0];
      z.minX = Math.max(0, z.x0 + Math.min(...z.lo)); z.maxX = Math.min(W, z.x1 + Math.max(...z.ro));
    });
    const Z0 = base, Z1 = H - crown;
    /** 선(아래 (x + oa, zlo) → 위 (x + ob, zhi))의 왼쪽(keepLeft) 또는 오른쪽만 남김 */
    const lineClip = (P, x, oa, ob, zlo, zhi, keepLeft) => { const dz = zhi - zlo, k = ob - oa, c = dz * (x + oa) - k * zlo; return keepLeft ? clipHalf(P, dz, -k, c) : clipHalf(P, -dz, k, -c); };
    /** 경계(곧거나 가운데에서 꺾임)의 한쪽만 남김 → 조각들. 꺾인 쪽을 품는 구역은 볼록(두 선의 안쪽), 반대쪽 구역은 꺾인 곳에 닿는 조각만 위아래로 나뉨 */
    const sideClip = (list, x, o, keepLeft) => {
      const bend = o[1] - (o[0] + o[2]) / 2, out = [];
      if (Math.abs(bend) < 0.01) return list.map((P) => lineClip(P, x, o[0], o[2], 0, H, keepLeft)).filter((P) => P.length >= 3);
      const convex = keepLeft ? bend > 0 : bend < 0;
      list.forEach((P) => {
        if (convex) { const Q = lineClip(lineClip(P, x, o[0], o[1], 0, H / 2, keepLeft), x, o[1], o[2], H / 2, H, keepLeft); if (Q.length >= 3) out.push(Q); return; }
        const b = bboxOf(P);
        if (keepLeft ? b[2] <= x + Math.min(...o) + 0.01 : b[0] >= x + Math.max(...o) - 0.01) { out.push(P); return; }
        [lineClip(clipHalf(P, 0, 1, H / 2), x, o[0], o[1], 0, H / 2, keepLeft), lineClip(clipHalf(P, 0, -1, -H / 2), x, o[1], o[2], H / 2, H, keepLeft)].forEach((Q) => { if (Q.length >= 3 && areaOf(Q) > 1) out.push(Q); });
      });
      return out;
    };
    /** 구역(좌우 경계는 비스듬하거나 꺾일 수 있음)과 높이 띠 [za, zb]로 자름 → 볼록 조각들 */
    const clipZone = (P, z, za = Z0, zb = Z1) => {
      const Q = clipHalf(clipHalf(clipHalf(clipHalf(P, 0, -1, -za), 0, 1, zb), -1, 0, 0), 1, 0, W);
      return Q.length >= 3 ? sideClip(sideClip([Q], z.x0, z.lo, false), z.x1, z.ro, true) : [];
    };
    const zoneArea = (z, za, zb) => clipZone(rect(-5000, za, W + 5000, zb), z, za, zb).reduce((t, Q) => t + areaOf(Q), 0);

    /* ── 마감 조각 넣기 ── */
    let pieces = 0, capped = false, curZ = null; // curZ: 지금 마감을 넣고 있는 구역의 차례 (조각에 zi로 적어 둠 — 화면에서 구역을 눌러 고를 때 씀)
    /** 볼록 다각형 하나를 마감 부재로 (바탕판 앞 y: −t ~ 0). o.real: 재단하는 판(부재표에 들어감) */
    const put = (P, name, m, t, color, o = {}) => {
      if (P.length < 3 || areaOf(P) < (o.min || 30)) return 0;
      if (pieces >= MAX_PIECES) { capped = true; return 0; }
      pieces++;
      const y = o.y != null ? o.y : -t, b = bboxOf(P);
      const more = { ...(o.real ? (color ? { c: color, fin: o.finName || '' } : {}) : { role: 'fix', c: color, ...(o.hd ? { hd: true } : {}), ...(o.soft ? { soft: true } : {}) }), ...(curZ != null ? { zi: curZ } : {}) };
      if (isRect(P)) parts.push({ ...box(name, m, b[0], y, b[1], b[2] - b[0], t, b[3] - b[1]), ...more });
      else parts.push({ ...poly(name, m, P.map(([x, z]) => [r1(x), r1(z)]), y, t), ...more, ...(o.real ? { pg: true } : {}) });
      return areaOf(P);
    };
    /** 다각형을 구역·개구부로 자른 조각들 */
    const cut = (P, z, za, zb, extra = masks) => clipZone(P, z, za, zb).flatMap((Q) => subtractAll(Q, extra));

    /* ── 1) 틀 ── */
    const Bx = (nm, x, y0, z, w, h, axis) => ({ s: 'box', n: nm, m: F.id, role: 'bar', axis, x: r1(x), y: r1(y0), z: r1(z), w: r1(w), d: r1(rowD), h: r1(h), fr: true }); // fr: 틀 도면(틀만 보기)에 나오는 부재
    const shortS = C.sh || D.SHEET_H, longS = C.sw || D.SHEET_W;
    const inHole = (x0, x1, z0, z1) => holes.some((o) => x0 < o.x + o.w + lt && x1 > o.x - lt && z0 < o.s + o.h + lt && z1 > o.s - lt);
    let studN = 0;
    rows.forEach((y0) => {
      // 밑깔도리(통로에서 끊김)·윗깔도리
      let a = 0;
      floorHoles.forEach((o) => { if (o.x - lt - a > 1) parts.push(Bx('밑깔도리', a, y0, 0, o.x - lt - a, fw, 'x')); a = Math.max(a, o.x + o.w + lt); });
      if (W - a > 1) parts.push(Bx('밑깔도리', a, y0, 0, W - a, fw, 'x'));
      parts.push(Bx('윗깔도리', 0, y0, H - fw, W, fw, 'x'));
      // 샛기둥 자리: 간격마다 + 끝 + 바탕판 이음 자리. 개구부 옆에는 킹스터드
      const xs = [];
      for (let x = 0; x < W - fw - 1; x += pitch) xs.push(x);
      xs.push(W - fw);
      for (let x = shortS; x < W - fw; x += shortS) xs.push(x - fw / 2);
      const kings = [];
      holes.forEach((o) => {
        const tr = o.t === 'pass' ? fw : 0;                                  // 통로: 트리머(헤더 받침)가 킹스터드 안쪽에
        kings.push(Math.max(0, o.x - lt - tr - fw), Math.min(W - fw, o.x + o.w + lt + tr));
      });
      const trims = through.flatMap((o) => [o.x - lt - fw, o.x + o.w + lt]).filter((x) => x >= 0 && x + fw <= W); // 트리머(헤더 받침) 자리
      const all = [];
      [...kings.map((x) => [x, 1]), ...xs.map((x) => [x, 0])].forEach(([x, king]) => {
        if (all.some((e) => Math.abs(e.x - x) < fw * 0.9)) return;           // 이미 있는 자리 (킹스터드가 먼저)
        if (!king && trims.some((t) => Math.abs(t - x) < fw * 0.9)) return;   // 트리머가 설 자리
        all.push({ x, king });
      });
      all.sort((u, v) => u.x - v.x).forEach(({ x, king }) => {
        // 개구부를 지나는 샛기둥은 위아래 크리플로 나뉨
        const blocks = holes.filter((o) => x + fw > o.x - lt + 0.5 && x < o.x + o.w + lt - 0.5).sort((u, v) => u.s - v.s);
        if (!blocks.length) { parts.push(Bx(king ? '킹스터드 (개구부 옆)' : '샛기둥', x, y0, fw, fw, H - 2 * fw, 'z')); studN++; return; }
        let z = fw;
        blocks.forEach((o) => {
          const lo = o.s > 0 ? o.s - lt - fw : 0, hi = Math.min(H - fw, o.s + o.h + lt + (o.t === 'pass' && o.w >= 1200 ? 2 : 1) * fw);
          if (lo - z > 40) parts.push(Bx('크리플 (짧은 샛기둥)', x, y0, z, fw, lo - z, 'z'));
          z = Math.max(z, hi);
        });
        if (H - fw - z > 40) parts.push(Bx('크리플 (짧은 샛기둥)', x, y0, z, fw, H - fw - z, 'z'));
      });
      // 개구부: 헤더(인방)·창대 받침·트리머
      holes.forEach((o) => {
        const xl = o.x - lt, xr = o.x + o.w + lt, top = o.s + o.h + lt, n2 = o.t === 'pass' && o.w >= 1200 ? 2 : 1;
        for (let k = 0; k < n2; k++) if (top + (k + 1) * fw <= H - fw + 0.5) parts.push(Bx(n2 === 2 ? '헤더 (인방 · 두 겹)' : '헤더 (인방)', xl, y0, top + k * fw, xr - xl, fw, 'x'));
        if (o.s > 0) parts.push(Bx('창대 받침', xl, y0, o.s - lt - fw, xr - xl, fw, 'x'));
        if (o.t === 'pass') trims.filter((x) => Math.abs(x - (xl - fw)) < 0.5 || Math.abs(x - xr) < 0.5).forEach((x) => parts.push(Bx('트리머 (헤더 받침)', x, y0, fw, fw, Math.max(40, top - fw), 'z')));
      });
      // 가로대(몸체이음): 높이 hmax마다 샛기둥 사이 토막 (개구부 안은 뺌) + 무지주 선반 높이
      const studsAt = (z) => all.filter(({ x }) => !inHole(x - 1, x + fw + 1, z, z + fw)).map((e) => e.x).sort((u, v) => u - v);
      const rowsZ = [];
      if (hmax >= 200) { const k = Math.ceil((H - fw) / hmax); for (let j = 1; j < k; j++) rowsZ.push([((H - fw) / k) * j, -1, W + 1, '가로대 (몸체이음)']); }
      // 무지주 선반 높이: 브래킷을 박을 받침목 (그 선반 폭에만)
      // (받침목은 앞줄 틀에만 — 브래킷이 앞면에서 박힘)
      if (y0 === rows[0]) ops.filter((o) => o.t === 'shelf').forEach((o) => { const z = Math.max(fw, Math.min(H - 2 * fw, o.s - fw / 2)); if (!rowsZ.some((r) => Math.abs(r[0] - z) < fw * 1.2 && r[1] < 0)) rowsZ.push([z, o.x - pitch, o.x + o.w + pitch, '선반 받침목']); });
      // 띄운 하부장: 위·아래 두 줄 받침목 (벽 고정 브래킷을 박을 자리)
      if (y0 === rows[0]) ops.filter((o) => o.t === 'cab').forEach((o) => [o.s + o.h - 70, o.s + 40].forEach((zz) => { const z = Math.max(fw, Math.min(H - 2 * fw, zz)); if (!rowsZ.some((r) => Math.abs(r[0] - z) < fw * 1.2)) rowsZ.push([z, o.x - pitch, o.x + o.w + pitch, '하부장 받침목']); }));
      rowsZ.forEach(([z, xa, xb, nm]) => {
        const sx = studsAt(z);
        for (let i = 0; i + 1 < sx.length; i++) {
          const x0 = sx[i] + fw, len = sx[i + 1] - x0;
          if (len > 20 && x0 + len > xa && x0 < xb && !inHole(x0, x0 + len, z, z + fw)) parts.push(Bx(nm, x0, y0, z, len, fw, 'x'));
        }
      });
    });
    if (rows.length === 2) { // 앞뒤 두 줄을 잇는 연결대: 양 끝과 900쯤마다, 위·가운데·아래
      const tie = yB - fd - (yF + fd), n = Math.max(1, Math.round(W / 900));
      if (tie > 15) for (let i = 0; i <= n; i++) {
        const x = Math.max(0, Math.min(W - fw, (W / n) * i - fw / 2));
        [fw, (H - fw) / 2, H - 2 * fw].forEach((z) => { if (!inHole(x - 1, x + fw + 1, z, z + fw)) parts.push({ s: 'box', n: '연결대 (앞뒤 틀)', m: F.id, role: 'bar', axis: 'y', x: r1(x), y: r1(yF + fd), z: r1(z), w: fw, d: r1(tie), h: fw, fr: true }); });
      }
    }

    /* ── 2) 아치 위 리브 (합판 12T): 휨합판 바깥 선과 헤더 사이 ── */
    const ribYs = rows.length === 2 ? [rows[0], rows[1] + rowD - RB.t] : [rows[0], rows[0] + rowD - RB.t].filter((v, i, s) => !i || v - s[0] > RB.t);
    holes.forEach((o) => {
      if (!A.isArch(o.head) || o.S.rise < 5) return;
      const Cv = curve(o), out = D.bandOf(Cv, LN.t).slice(Cv.length).reverse(), zt = Math.min(o.s + o.h + lt, H - fw);
      if (zt - (o.s + o.S.spring) < 10) return;
      const outline = [...out.map(([x, z]) => [x, Math.min(z, zt)]), [o.x + o.w + LN.t, zt], [o.x - LN.t, zt]];
      ribYs.forEach((y) => parts.push({ ...poly('아치 리브', RB.id, outline, y, RB.t), fr: true }));
    });

    /* ── 3) 바탕판: 개구부 끝과 판 크기에서 나눔. 개구부 위 조각은 윗선 모양으로 ── */
    let coverArea = 0;
    const faces = [{ y: 0, nm: '바탕판' }];
    if (two) faces.push({ y: Tt - ct, nm: '뒤판' });
    faces.forEach((fc, fi) => {
      const cutOps = holes.filter((o) => o.t === 'pass' || fi === 0);
      const brk = new Set([0, W]);
      cutOps.forEach((o) => {
        brk.add(o.x); brk.add(o.x + o.w);
        const tall = H - o.s - o.S.spring, lim = tall <= shortS ? longS : shortS, k = Math.ceil(o.w / lim);
        for (let j = 1; j < k; j++) brk.add(r1(o.x + (o.w * j) / k));
      });
      const xs = [...brk].sort((a, b) => a - b), cols = [];
      for (let i = 0; i + 1 < xs.length; i++) {
        const a = xs[i], b = xs[i + 1], hit = cutOps.filter((o) => a >= o.x - 0.5 && b <= o.x + o.w + 0.5).sort((u, v) => u.s - v.s);
        if (hit.length) { cols.push([a, b, hit]); continue; }
        const k = Math.ceil((b - a) / shortS - 1e-9);
        for (let j = 0; j < k; j++) cols.push([a + ((b - a) * j) / k, a + ((b - a) * (j + 1)) / k, null]);
      }
      const rowsZ = (z0, z1) => { const k = Math.max(1, Math.ceil((z1 - z0) / longS - 1e-9)); return Array.from({ length: k }, (_, j) => [z0 + ((z1 - z0) * j) / k, z0 + ((z1 - z0) * (j + 1)) / k]); };
      cols.forEach(([a, b, hit]) => {
        if (b - a < 1) return;
        const G = fi === 0 ? { ghost: true } : {}; // 앞면 바탕판: 그림에는 구역마다 색을 입힌 겉(아래 5)이 대신 나옴
        if (!hit) { rowsZ(0, H).forEach(([z0, z1]) => { parts.push({ ...paint(box(fc.nm, C.id, a, fc.y, z0, b - a, ct, z1 - z0), fWall), ...G }); coverArea += (b - a) * (z1 - z0); }); return; }
        let z = 0; // 같은 폭에 개구부가 위아래로 있을 수 있음 (니치 위 니치)
        hit.forEach((op, k) => {
          if (op.s - z > 1) { parts.push({ ...paint(box(fc.nm, C.id, a, fc.y, z, b - a, ct, op.s - z), fWall), ...G }); coverArea += (b - a) * (op.s - z); }
          const next = hit[k + 1], zt = next ? next.s : H;
          const pts = [[a, yAt(op, a)], ...curve(op, 40).filter(([x]) => x > a + 0.5 && x < b - 0.5), [b, yAt(op, b)]];
          if (zt - Math.min(...pts.map((q) => q[1])) >= 1) {
            if (pts.every((q) => Math.abs(q[1] - pts[0][1]) < 0.05)) parts.push({ ...paint(box(fc.nm, C.id, a, fc.y, pts[0][1], b - a, ct, zt - pts[0][1]), fWall), ...G });
            else parts.push({ ...paint(poly(fc.nm, C.id, [...pts, [b, zt], [a, zt]], fc.y, ct), fWall), ...G });
            for (let i = 0; i + 1 < pts.length; i++) coverArea += (pts[i + 1][0] - pts[i][0]) * (zt - (pts[i][1] + pts[i + 1][1]) / 2);
          }
          z = zt;
        });
      });
    });

    /* ── 4) 니치·TV·통로 안쪽 ── */
    let archLen = 0, liningArea = 0, tvN = 0, shelfN = 0, fireN = 0;
    const sp = App.ledstrip ? App.ledstrip.spec(p) : null;
    let ledN = 0;
    const ledRun = (pts) => { if (sp && pts.length >= 2) parts.push(...D.ledParts(pts, sp, `L${++ledN}`)); };
    const PN = (q) => paint(q, fNiche);
    holes.forEach((o) => {
      const n0 = parts.length;
      const blind = o.t !== 'pass', back = blind && !two ? ct : 0;       // 한 면 벽의 니치: 뒤를 막는 판
      const y0 = yF, d = yB - yF - back, spg = o.S.spring, nm = o.t === 'pass' ? '통로' : o.t === 'tv' ? 'TV 자리' : o.t === 'fire' ? '벽난로 자리' : '니치';
      if (spg > 1) { parts.push(PN(box(`${nm} 옆판`, C.id, o.x - lt, y0, o.s, lt, d, spg)), PN(box(`${nm} 옆판`, C.id, o.x + o.w, y0, o.s, lt, d, spg))); liningArea += 2 * spg * d; }
      if (!A.isArch(o.head)) { parts.push(PN(box(`${nm} 위판`, C.id, o.x - lt, y0, o.s + o.h, o.w + 2 * lt, d, lt))); liningArea += o.w * d; }
      else {
        const Cv = curve(o, 32), len = A.topLength(o.head, o.w, o.h);
        archLen += len; liningArea += len * d;
        const halves = len > 2400 ? [Cv.slice(0, Math.ceil(Cv.length / 2)), Cv.slice(Math.floor(Cv.length / 2))] : [Cv];
        halves.forEach((c2) => parts.push(PN(arcPart('아치 안쪽 (휨합판)', LN.id, c2, y0, d, LN.t))));
      }
      if (o.s > 0) { parts.push(PN(box(`${nm} 바닥판`, C.id, o.x - lt, y0, o.s - lt, o.w + 2 * lt, d, lt))); liningArea += o.w * d; }
      if (blind) {
        liningArea += A.area(o.head, o.w, o.h);
        // 뒤판: 한 면 벽이면 따로 막고, 양면 벽이면 뒤쪽 바탕판이 뒤가 됨
        if (!two) parts.push(PN(box(`${nm} 뒤판`, C.id, o.x - lt, yB - ct, Math.max(0, o.s - lt), o.w + 2 * lt, ct, o.h + lt + (o.s > 0 ? lt : 0))));
      }
      if (o.t === 'niche' && o.n > 0) { // 니치 선반: 옆선이 곧은 높이 안에 고르게
        const zone = Math.max(100, (A.isArch(o.head) ? spg : o.h) - 20), gap = (zone - o.n * SH.t) / (o.n + 1), sd = Math.max(40, d - 5);
        if (gap >= 60) for (let k = 0; k < o.n; k++) {
          const z = o.s + gap * (k + 1) + SH.t * k;
          parts.push(PN(box('니치 선반', SH.id, o.x, y0 + d - sd, z, o.w, sd, SH.t, { eb: o.w })));
          shelfN++;
          if (o.led === 'shelf') ledRun([[o.x + 15, y0 + 20, z - 5], [o.x + o.w - 15, y0 + 20, z - 5]]);
        }
        else notes.push(`니치 높이에 선반 ${o.n}장이 들어가지 않아 뺐습니다`);
      }
      if (o.t === 'tv') { // TV: 뒤판 앞에 붙은 검은 판 (사 오는 기기)
        const tw = Math.max(100, o.w - 40), th = Math.max(80, o.h - 40), ty = Math.max(y0 + 5, y0 + d - 45);
        parts.push({ s: 'box', n: 'TV', m: 'fix', role: 'fix', x: r1(o.x + (o.w - tw) / 2), y: r1(ty), z: r1(o.s + (o.h - th) / 2), w: r1(tw), d: 35, h: r1(th), c: '#16191d', gl: true });
        tvN++;
      }
      if (o.t === 'fire') { // 전기 벽난로: 뒤판 앞의 검은 유리와 불빛 (사 오는 기기)
        const tw = Math.max(100, o.w - 30), th = Math.max(80, o.h - 30), ty = Math.max(y0 + 5, y0 + d - 60), fx = o.x + (o.w - tw) / 2, fz = o.s + (o.h - th) / 2;
        parts.push({ s: 'box', n: '전기 벽난로', m: 'fix', role: 'fix', x: r1(fx), y: r1(ty), z: r1(fz), w: r1(tw), d: 50, h: r1(th), c: '#1b1512', gl: true });
        parts.push({ s: 'box', n: '벽난로 불빛', m: 'fix', role: 'fix', hd: true, x: r1(fx + tw * 0.08), y: r1(ty - 2), z: r1(fz + th * 0.14), w: r1(tw * 0.84), d: 2, h: r1(th * 0.3), c: '#ff9a3c' });
        fireN++;
      }
      if (o.led === 'inner' && sp) { // 안쪽 둘레: 앞에서 25 뒤 (보이지 않게)
        const dy = y0 + 25, Cv = curve(o, 28), inn = D.bandOf(Cv, -4).slice(Cv.length).reverse().map(([x, z]) => [x, dy, z]), z0 = o.s + (o.s > 0 ? 4 : 30);
        ledRun([[o.x + 4, dy, z0], ...inn, [o.x + o.w - 4, dy, z0]]);
      }
      labels.push({ view: 'front', a0: o.x, a1: o.x + o.w, z0: o.s, z1: o.s + o.h, text: `${OP_SHORT[o.t]} ${Math.round(o.w)}`, fr: true }); // fr: 틀 도면에도 나오는 이름표
      for (let k = n0; k < parts.length; k++) { parts[k].oi = o.oi; if (parts[k].role === 'panel') parts[k].fr = true; } // 이 개구부의 부재 (화면에서 눌러 고를 때) · 안쪽 상자는 틀 도면에도
    });
    /* 무지주 선반: 벽 앞으로 dp만큼 */
    ops.filter((o) => o.t === 'shelf').forEach((o) => {
      parts.push(box('무지주 선반', SH.id, o.x, -o.dp, o.s, o.w, o.dp, SH.t, { eb: o.w + 2 * o.dp, oi: o.oi }));
      shelfN++;
      addHw(hw, '무지주 선반 브래킷 (숨은 받침)', Math.max(2, Math.ceil(o.w / 450)));
      if (o.led === 'shelf') ledRun([[o.x + 15, -o.dp + 20, o.s - 5], [o.x + o.w - 15, -o.dp + 20, o.s - 5]]);
    });

    /* 띄운 하부장: 벽 앞에 다는 장 — 몸통(천판·지판·옆판·칸막이·뒤판) + 여닫이 문짝(누르면 열리는 래치). 문짝은 둘씩 짝지어 열리고 짝 사이에 칸막이 */
    const CB = sheet('ply18'), B5 = sheet('ply5'), fCab = finish(p.cabFin);
    ops.filter((o) => o.t === 'cab').forEach((o) => {
      const n0 = parts.length, t = CB.t, g = 3, bd = o.dp - t - 2, y0 = -bd, hi = o.h - 2 * t, PC = (q) => paint(q, fCab); // 몸통 깊이: 문짝 두께와 틈 2를 뺌
      const nd = o.n > 0 ? o.n : Math.max(1, Math.min(6, Math.round(o.w / 500))), dw = (o.w - g * (nd + 1)) / nd, dh = o.h - 2 * g;
      parts.push(PC(box('하부장 천판', CB.id, o.x, y0, o.s + o.h - t, o.w, bd - B5.t, t, { eb: o.w })), PC(box('하부장 지판', CB.id, o.x, y0, o.s, o.w, bd - B5.t, t, { eb: o.w })));
      parts.push(PC(box('하부장 옆판', CB.id, o.x, y0, o.s + t, t, bd - B5.t, hi, { eb: hi })), PC(box('하부장 옆판', CB.id, o.x + o.w - t, y0, o.s + t, t, bd - B5.t, hi, { eb: hi })));
      for (let j = 1; j + 1 < nd; j += 2) parts.push(PC(box('하부장 칸막이', CB.id, o.x + g + (dw + g) * (j + 1) - g / 2 - t / 2, y0 + 20, o.s + t, t, bd - B5.t - 20, hi, { eb: hi })));
      parts.push(box('하부장 뒤판', B5.id, o.x, -B5.t, o.s, o.w, B5.t, o.h));
      for (let k = 0; k < nd; k++) parts.push(D.doorPart(CB, fCab, o.x + g + (dw + g) * k, -o.dp, o.s + g, dw, dh, nd === 1 ? 'l' : k % 2 ? 'r' : 'l', { n: '하부장 문짝' }));
      addHw(hw, '경첩 (싱크 경첩)', D.hingesFor(dh) * nd);
      addHw(hw, '푸시 래치 (누르면 열림)', nd);
      addHw(hw, '하부장 벽 고정 (ㄱ자 브래킷·긴 피스)', Math.max(4, Math.ceil(o.w / 400) * 2));
      if (o.led === 'shelf') ledRun([[o.x + 20, -30, o.s - 6], [o.x + o.w - 20, -30, o.s - 6]]);
      labels.push({ view: 'front', a0: o.x, a1: o.x + o.w, z0: o.s, z1: o.s + o.h, text: `하부장 ${Math.round(o.w)}` });
      for (let k = n0; k < parts.length; k++) parts[k].oi = o.oi;
    });

    /* ── 5) 구역별 마감 ── */
    const paintM2 = new Map(); // 색 이름 → mm²
    const addPaint = (name, a) => paintM2.set(name, (paintM2.get(name) || 0) + a);
    const tiles = new Map();   // 타일 이름 → { n(장), cutN, area }
    const wainscot = (z, za, zb) => { // 몰딩 프레임: 개구부 옆에서 칸을 나누고, 칸마다 네모 프레임
      const mw = 30, inset = 70, x0 = z.x0, x1 = z.x1;
      const inZ = holes.filter((o) => o.x < x1 && o.x + o.w > x0 && o.s < zb && o.s + o.h > za).sort((u, v) => u.x - v.x);
      const bays = [];
      let a = x0;
      inZ.forEach((o) => { const l = Math.max(x0, o.x - inset / 2), r = Math.min(x1, o.x + o.w + inset / 2); if (l - a > 160) bays.push([a, l, null]); bays.push([l, r, o]); a = r; });
      if (x1 - a > 160) bays.push([a, x1, null]);
      let len = 0;
      bays.forEach(([b0, b1, o]) => {
        const n = o ? 1 : Math.max(1, Math.round((b1 - b0) / 750)), cw = (b1 - b0) / n;
        for (let i = 0; i < n; i++) {
          const fx0 = b0 + cw * i + inset / 2, fx1 = b0 + cw * (i + 1) - inset / 2;
          const spans = o ? [[za + inset / 2, o.s - inset / 2], [o.s + o.h + inset / 2, zb - inset / 2]] : [[za + inset / 2, zb - inset / 2]];
          spans.forEach(([s0, s1]) => {
            if (fx1 - fx0 < 160 || s1 - s0 < 160) return;
            [rect(fx0, s0, fx1, s0 + mw), rect(fx0, s1 - mw, fx1, s1), rect(fx0, s0 + mw, fx0 + mw, s1 - mw), rect(fx1 - mw, s0 + mw, fx1, s1 - mw)].forEach((R) => {
              cut(R, z, za, zb).forEach((Q) => { if (put(Q, '웨인스코팅 몰딩', 'fix', MOLD_T, trimC)) { const bb = bboxOf(Q); len += Math.max(bb[2] - bb[0], bb[3] - bb[1]); } });
            });
          });
        }
      });
      addFin('웨인스코팅 몰딩 30×12', MM(len * 1.1), 'm', '프레임 둘레 · 여유 10% 더함');
    };
    /** 겉: 구역의 높이 띠 [za, zb]를 그 색으로 — 바탕판 자리(y 0~ct)에 그려짐 (부재표에는 바탕판이 따로 들어감). 넓이를 돌려줌 */
    const holeMasks = masks.filter((m, i) => !surf(ops[i].t));
    const skin = (z, za, zb, color) => {
      let a = 0;
      cut(rect(-5000, za, W + 5000, zb), z, za, zb, holeMasks).forEach((Q) => { a += areaOf(Q); put(Q, '벽면', 'fix', ct, color, { y: 0, hd: true, soft: true, min: 200 }); });
      return a;
    };
    zl.forEach((z) => {
      curZ = z.i;
      const col = z.f.color || (z.t === 'slat' || z.t === 'board' ? '#cfa46c' : z.t === 'hex' || z.t === 'tile' || z.t === 'brick' ? '#b9bdc0' : z.t === 'panel' ? '#d8c3a0' : wallC);
      const cname = z.f.color ? z.f.name : fWall.color ? fWall.name : '기본색';
      let za = Z0;
      // 아래 웨인스코팅 띠 (허리 몰딩까지)
      // 겉 색: 도장·웨인스코팅은 구역 색, 살 사이로 보이는 바탕은 살보다 어둡게, 타일·널·패널 뒤는 벽 색
      const backC = z.t === 'paint' || z.t === 'wains' ? col : z.t === 'slat' ? tone(col, -0.5) : wallC;
      if (z.dado > Z0 + 200 && z.dado < Z1 - 200 && z.t !== 'wains') {
        const dc = fDado.color || (z.t === 'paint' ? col : wallC);
        wainscot(z, Z0, z.dado);
        addPaint(fDado.color ? fDado.name : cname, skin(z, 0, z.dado, dc));
        let rl = 0;
        cut(rect(-5000, z.dado, W + 5000, z.dado + 50), z, Z0, Z1).forEach((Q) => { if (put(Q, '허리 몰딩', 'fix', 18, trimC)) { const bb = bboxOf(Q); rl += bb[2] - bb[0]; } });
        addFin('허리 몰딩 50×18', MM(rl * 1.05), 'm', '여유 5% 더함');
        za = z.dado + 50;
        const a = skin(z, z.dado, H, backC);
        if (z.t === 'paint') addPaint(cname, a);
      } else { const a = skin(z, 0, H, backC); if (z.t === 'paint' || z.t === 'wains') addPaint(cname, a); }
      const zb = Z1;
      if (z.t === 'wains') wainscot(z, za, zb);
      else if (z.t === 'slat' || z.t === 'board') {
        const sw = z.t === 'slat' ? Math.max(10, Math.min(200, z.a)) : Math.max(40, Math.min(300, z.a)), g = z.t === 'slat' ? Math.max(0, Math.min(200, z.b)) : 2, th = z.t === 'slat' ? SLAT_T : BOARD_T;
        const lo = z.minX, hi = z.maxX, n = Math.max(1, z.t === 'slat' ? Math.floor((hi - lo + g) / (sw + g)) : Math.ceil((hi - lo) / (sw + g)));
        const off = z.t === 'slat' ? (hi - lo - (n * sw + (n - 1) * g)) / 2 : 0;
        let cnt = 0, len = 0, area = 0, longest = 0;
        for (let i = 0; i < n; i++) {
          const x = lo + off + i * (sw + g), R = rect(x, za, Math.min(x + sw, hi), zb);
          let used = 0;
          cut(R, z, za, zb).forEach((Q) => { const bb = bboxOf(Q); if (bb[3] - bb[1] < 30 || bb[2] - bb[0] < Math.min(8, sw * 0.3)) return; const a = put(Q, z.t === 'slat' ? '템바 살' : '루바 널', 'fix', th, i % 2 && z.t === 'board' ? tone(col, -0.04) : col); if (a) { used += bb[3] - bb[1]; area += a; } });
          if (used > 0) { cnt++; len += used; longest = Math.max(longest, used); }
        }
        if (z.t === 'slat') addFin(`템바 살 ${Math.round(sw)}×${SLAT_T} (${cname})`, cnt, '개', `살 사이 ${Math.round(g)} · 가장 긴 것 ${ko(longest)}mm · 모두 ${MM(len)}m`);
        else addFin(`루바 ${BOARD_T}T × ${Math.round(sw)} (${cname})`, M2(area * 1.08), '㎡', `${cnt}장 · 여유 8% 더함`);
      } else if (z.t === 'hex' || z.t === 'tile' || z.t === 'brick') {
        const hexT = z.t === 'hex', a = Math.max(40, Math.min(1200, z.a)), b = hexT ? 0 : Math.max(30, Math.min(1200, z.b || a));
        const R = a / Math.sqrt(3), px = a + GROUT, pz = hexT ? px * 0.8660254 : b + GROUT;
        const lo = z.minX, hi = z.maxX, fadeW = Math.max(2 * px, (hi - lo) * 0.4);
        const fr = z.edge === 'right' || z.edge === 'both', fl = z.edge === 'left' || z.edge === 'both';
        const zf = { ...z, x0: fl ? Math.max(0, z.x0 - px) : z.x0, x1: fr ? Math.min(W, z.x1 + px) : z.x1 }; // 흩어지는 쪽은 한 장만큼 넘어가도 됨
        const full = hexT ? (3 * Math.sqrt(3) * R * R) / 2 : a * b, name = hexT ? `육각 타일 ${Math.round(a)} (${cname})` : `${z.t === 'brick' ? '브릭 타일' : '타일'} ${Math.round(a)}×${Math.round(b)} (${cname})`;
        const st = tiles.get(name) || { n: 0, cutN: 0, area: 0 };
        const j1 = Math.ceil((zb - za) / pz) + 1, i0 = -1, i1 = Math.ceil((hi - lo + (fr ? px : 0)) / px) + 1;
        for (let j = 0; j <= j1 && !capped; j++) for (let i = i0 - (fl ? 1 : 0); i <= i1; i++) {
          const odd = j % 2 === 1 && (hexT || z.t === 'brick');
          const cx = lo + (hexT ? a / 2 : 0) + i * px + (odd ? px / 2 : 0), cz = za + (hexT ? R : 0) + j * pz;
          const mid = hexT ? cx : cx + a / 2;
          if (fr || fl) { // 가장자리로 갈수록 드문드문
            const tR = fr ? (mid - (hi - fadeW)) / fadeW : 0, tL = fl ? (lo + fadeW - mid) / fadeW : 0, t = Math.max(tR, tL);
            if (t > 0 && rnd2(i, j) < Math.min(1, t) ** 1.4) continue;
            if ((fr && mid > hi + px * 0.3) || (fl && mid < lo - px * 0.3)) continue;
          }
          const P = hexT ? [[cx, cz + R], [cx - a / 2, cz + R / 2], [cx - a / 2, cz - R / 2], [cx, cz - R], [cx + a / 2, cz - R / 2], [cx + a / 2, cz + R / 2]].reverse() : rect(cx, cz, cx + a, cz + b);
          const v = rnd2(i + 31, j + 17), c2 = hexT || z.t === 'brick' ? tone(col, v < 0.33 ? -0.1 : v < 0.66 ? 0 : 0.1) : col;
          let got = 0;
          cut(P, fr || fl ? zf : z, za, zb).forEach((Q) => { got += put(Q, hexT ? '육각 타일' : z.t === 'brick' ? '브릭 타일' : '타일', 'fix', TILE_T, c2, { min: full * 0.03 }); });
          if (got > 0) { st.n++; st.area += got; if (got < full * 0.97) st.cutN++; }
        }
        tiles.set(name, st);
      } else if (z.t === 'panel') { // 큰 패널: 줄눈 5mm, 폭은 구역을 고르게 나눔, 높이는 원장(2440)에서 나눔 — 재단하는 판이라 부재표에 들어감
        const P = sheet(PANEL), gap = 5, lo = z.minX, hi = z.maxX, n = Math.max(1, Math.round((hi - lo) / Math.max(150, Math.min(1220, z.a)))), pw = (hi - lo - gap * (n - 1)) / n;
        const kz = Math.max(1, Math.ceil((zb - za) / 2440 - 1e-9)), ph = (zb - za - gap * (kz - 1)) / kz;
        for (let i = 0; i < n; i++) for (let j = 0; j < kz; j++) {
          const x = lo + i * (pw + gap), zz = za + j * (ph + gap);
          cut(rect(x, zz, x + pw, zz + ph), z, za, zb).forEach((Q) => put(Q, '마감 패널', P.id, P.t, z.f.color || null, { real: true, finName: z.f.color ? z.f.name : '', min: 400 }));
        }
        addHw(hw, '패널 본드·실타카', Math.max(1, Math.ceil(zoneArea(z, za, zb) / 3e6)));
      }
    });
    curZ = null;
    parts.push({ s: 'box', n: '벽 윤곽', m: 'fix', role: 'fix', hd: true, wire: true, x: 0, y: 0, z: 0, w: W, d: ct, h: H });
    tiles.forEach((st, name) => {
      addFin(name, Math.ceil(st.n * 1.1), '장', `붙는 넓이 ${M2(st.area)}㎡ · ${st.n}장 + 여유 10%${st.cutN ? ` · 잘라 붙이는 것 ${st.cutN}장` : ''}`, '타일');
      addFin('타일 본드·줄눈', M2(st.area), '㎡', '', '타일');
    });

    /* ── 6) 걸레받이·천장 몰딩 (통로에서 끊김) ── */
    const runs = (z0, z1, name, th) => {
      let a = 0, len = 0;
      const cuts = [...floorHoles.map((o) => [o.x - lt, o.x + o.w + lt]), [W, W]];
      cuts.forEach(([c0, c1]) => {
        if (c0 - a > 30) subtractAll(rect(a, z0, c0, z1), masks).forEach((Q) => { if (put(Q, name, 'fix', th, trimC)) { const bb = bboxOf(Q); len += bb[2] - bb[0]; } });
        a = Math.max(a, c1);
      });
      return len;
    };
    if (base >= 30) addFin(`걸레받이 몰딩 H${Math.round(base)}`, MM(runs(0, base, '걸레받이', 9) * 1.05), 'm', '여유 5% 더함');
    if (crown >= 20) { let a = 0; subtractAll(rect(0, H - crown, W, H), masks).forEach((Q) => { if (put(Q, '천장 몰딩', 'fix', 18, trimC)) { const bb = bboxOf(Q); a += bb[2] - bb[0]; } }); addFin(`천장 몰딩 H${Math.round(crown)}`, MM(a * 1.05), 'm', '여유 5% 더함'); }

    /* ── 7) 간접조명: 벽 위·아래·양옆 (턱 뒤에 숨김) ── */
    const lw = ['top', 'bottom', 'both', 'around'].includes(p.ledWall) ? p.ledWall : 'none', MD = sheet('mdf9'), mt = MD.t;
    if (sp && lw !== 'none') {
      const lip = (n, x, z, w, h) => parts.push({ ...box(n, MD.id, x, -40 - mt, z, w, mt, h), c: trimC, fin: fTrim.color ? fTrim.name : '' });
      if (lw !== 'bottom') { ledRun([[30, -20, H - 70], [W - 30, -20, H - 70]]); lip('간접조명 턱 (위)', 0, H - 120, W, 90); addHw(hw, '간접조명 턱 받침', Math.ceil(W / 600) + 1); }
      if (lw !== 'top') {
        let a0 = 0;
        [...floorHoles.map((o) => [o.x - lt, o.x + o.w + lt]), [W, W]].forEach(([c0, c1]) => {
          if (c0 - a0 > 200) { ledRun([[a0 + 30, -20, 60], [c0 - 30, -20, 60]]); lip('간접조명 턱 (아래)', a0, 30, c0 - a0, 90); addHw(hw, '간접조명 턱 받침', Math.ceil((c0 - a0) / 600) + 1); }
          a0 = Math.max(a0, c1);
        });
      }
      if (lw === 'around') [[30, 0], [W - 30, W - 90]].forEach(([lx, tx], i) => { ledRun([[lx, -20, 150], [lx, -20, H - 150]]); lip(`간접조명 턱 (${i ? '오른쪽' : '왼쪽'})`, tx, 120, 90, H - 240); addHw(hw, '간접조명 턱 받침', Math.ceil(H / 600)); });
    }

    /* ── 7-1) 구역 경계의 세로 조명: 경계선(곧거나 꺾인)을 따라 걸레받이 위 ~ 천장 몰딩 아래. 개구부·하부장을 지나는 높이는 끊음 ── */
    let vLed = 0;
    if (sp) zl.slice(0, -1).forEach((z) => {
      if (!z.led) return;
      const xAt = (zz) => z.x1 + (zz <= H / 2 ? z.ro[0] + ((z.ro[1] - z.ro[0]) * zz) / (H / 2) : z.ro[1] + ((z.ro[2] - z.ro[1]) * (zz - H / 2)) / (H / 2));
      let spans = [[base + 20, H - crown - 20]];
      ops.filter((o) => o.t !== 'shelf').forEach((o) => { const x = xAt(o.s + o.h / 2); if (x > o.x - 30 && x < o.x + o.w + 30) spans = spans.flatMap(([a, b]) => [[a, Math.min(b, o.s - 30)], [Math.max(a, o.s + o.h + 30), b]]).filter(([a, b]) => b - a > 150); });
      const bent = Math.abs(z.ro[1] - (z.ro[0] + z.ro[2]) / 2) > 0.5;
      spans.forEach(([a, b]) => ledRun([a, ...(bent && a < H / 2 - 1 && b > H / 2 + 1 ? [H / 2] : []), b].map((zz) => [xAt(zz), -6, zz])));
      if (spans.length) vLed++;
    });
    if (vLed) addHw(hw, '라인조명 매립 채널 (세로)', vLed);

    /* ── 수량·철물·제원 ── */
    paintM2.forEach((a, name) => addFin(`퍼티·도장 (${name})`, M2(a), '㎡', '개구부 뺌', '도장'));
    if (liningArea > 0 && fNiche.color) addFin(`니치 안쪽 마감 (${fNiche.name})`, M2(liningArea), '㎡', '옆·위·바닥·뒤', '도장');
    addHw(hw, '피스 (바탕판 고정)', Math.ceil((coverArea / 1e6) * 15));
    addHw(hw, '앵커·피스 (바닥·천장·벽 고정)', (Math.ceil(W / 600) + 1) * 2 * rows.length);
    if (archLen > 0) addHw(hw, '목공 본드 (휨합판·리브)', Math.max(1, Math.ceil(archLen / 4000)));
    if (tvN) addHw(hw, 'TV 벽걸이 브래킷', tvN);
    if (fireN) { addHw(hw, '전기 벽난로 (매립형)', fireN); addHw(hw, '콘센트 (벽난로 자리 안)', fireN); }
    if (capped) notes.push('마감 조각이 너무 많아 그림에는 일부만 그렸습니다 (타일·살 크기를 키워 보세요)');
    const nicheD = yB - yF - (two ? 0 : ct);
    if (holes.some((o) => o.t !== 'pass') && nicheD < 100) notes.push(`니치·TV 자리 깊이가 ${Math.round(nicheD)}mm입니다 — 깊게 하려면 벽 두께를 키우세요`);
    else if (fireN && nicheD < 150) notes.push(`벽난로 자리 깊이가 ${Math.round(nicheD)}mm입니다 — 매립형 전기 벽난로는 보통 150~200mm가 필요합니다 (제품 사양 확인)`);
    const zs = uniq([0, ...(base >= 30 ? [base] : []), H, ...holes.flatMap((o) => [o.s, o.s + o.h]), ...zl.filter((z) => z.dado > Z0 + 200 && z.t !== 'wains').map((z) => z.dado)].filter((v) => v >= 0 && v <= H));
    const kinds = Object.entries(ops.reduce((t, o) => ({ ...t, [o.t]: (t[o.t] || 0) + 1 }), {})).map(([k, v]) => `${OP_SHORT[k]} ${v}`).join(' · ');
    const spec = [`틀: ${F.name}${rows.length === 2 ? ' 앞뒤 두 줄' : ''} @${Math.round(pitch)} + ${C.name}${two ? ' 양면' : ''}`, `구역: ${zl.map((z) => `${FIN_SHORT[z.t]}${z.dado > Z0 + 200 && z.t !== 'wains' ? '+하단 웨인스코팅' : ''} ${ko(z.x1 - z.x0)}`).join(' · ')}`];
    if (fWall.color) spec.push(`벽 색: ${fWall.name}`);
    if (holes.some((o) => o.t !== 'pass')) spec.push(`니치 안쪽: ${fNiche.color ? fNiche.name : '벽 색'}`);
    if (ops.some((o) => o.t === 'cab')) spec.push(`하부장: ${CB.name}${fCab.color ? ` · ${fCab.name}` : ''}`);
    const info = [
      ['벽 크기', `${ko(W)} × ${r1(Tt)} × ${ko(H)} mm`, `길이 × 두께(틀 + 바탕판) × 높이 · 마감재는 그 앞에 덧붙음${Tt < T - 0.5 ? ` · 틀 한 줄이라 넣은 두께 ${Math.round(T)}보다 얇음 (두 줄 틀은 ${Math.ceil(ct + 2 * fd + 10 + (two ? ct : 0))}부터)` : ''}`],
      ['틀', `샛기둥 ${studN}개`, `${F.name} · 간격 ${Math.round(pitch)} · 가로대 ${hmax >= 200 ? `${Math.round(hmax)}마다` : '없음'}${rows.length === 2 ? ' · 앞뒤 두 줄' : ''}`],
      ['구역', `${zl.length}곳`, zl.map((z) => `${FIN_SHORT[z.t]} ${ko(z.x1 - z.x0)}`).join(' + ')],
      ['개구부·선반', ops.length ? `${ops.length}곳` : '없음', ops.length ? kinds : '‘＋ 개구부·선반 추가’로 니치·TV 자리·선반을 넣으세요'],
      ['바탕판 넓이', `${M2(coverArea)} ㎡`, `${C.name}${two ? ' · 양면' : ''} · 개구부 뺌`],
      ...notes.map((t) => ['알림', '확인', t]),
    ];
    return {
      parts, hw, fin, labels, spec, info, cam: -0.5, depthSort: 'y', frame: true,
      // 틀 도면(틀만 보기)의 치수: 개구부의 틀 안치수(안쪽 판을 대기 전) 자리
      frameChain: { x: uniq([0, W, ...holes.flatMap((o) => [o.x - lt, o.x + o.w + lt])]), y: [0, Tt], z: uniq([0, H, ...holes.flatMap((o) => [o.s > 0 ? o.s - lt : 0, o.s + o.h + lt])].filter((v) => v >= 0 && v <= H)) },
      frameNote: `샛기둥 @${Math.round(pitch)}${hmax >= 200 ? ` · 가로대 ${Math.round(hmax)}마다` : ''} · 개구부 치수는 틀 안치수 (안쪽 판 ${ct}T를 대기 전)`,
      // 화면에서 눌러 고르고 끌 때 쓰는 자리: 구역(원래 차례 i, 좌우 끝과 경계가 밀린 거리)·개구부(원래 차례 i)
      art: { W, H, zones: zl.map((z) => ({ i: z.i, t: z.t, x0: z.x0, x1: z.x1, lo: z.lo, ro: z.ro, w: z.w })), ops: ops.map((o) => ({ i: o.oi, t: o.t, x: o.x, w: o.w, s: o.s, h: o.h, tier: o.i })) },
      chain: { x: (() => { const full = uniq([0, W, ...zl.slice(0, -1).map((z) => z.x1), ...holes.flatMap((o) => [o.x, o.x + o.w])]); return full.length <= 12 ? full : uniq([0, W, ...zl.slice(0, -1).map((z) => z.x1)]); })(), y: [0, Tt], z: zs.length <= 10 ? zs : uniq([0, H]) },
    };
  }

  /* ── 게이트 (문틀형 아트월): 기둥 둘 + 보. 각재 틀에 판을 둘러 붙이고, 기둥 앞면에 몰딩 프레임, 사이에 카운터(선택) ── */
  function gate(p) {
    const W = num(p.W, 3000, 1200, 8000), H = num(p.H, 2400, 1200, 4000), Dp = num(p.D, 400, 150, 1200);
    const cw = num(p.cw, 350, 150, Math.max(150, W / 2 - 300)), bh = num(p.bh, 350, 150, Math.max(150, H - 1500));
    const F = bar(FRAMES.includes(p.frame) ? p.frame : 'wood30'), fw = F.sw, C = sheet(COVERS.includes(p.cover) ? p.cover : 'ply9'), ct = C.t;
    const f = finish(p.fin), fTrim = finish(p.trim), trimC = fTrim.color || '#2b2e31', P = (q) => paint(q, f);
    const parts = [], hw = [], fin = [];
    const B = (n, axis, x, y, z, len) => { const d = axis === 'x' ? [len, fw, fw] : axis === 'y' ? [fw, len, fw] : [fw, fw, len]; parts.push({ s: 'box', n, m: F.id, role: 'bar', axis, x: r1(x), y: r1(y), z: r1(z), w: r1(d[0]), d: r1(d[1]), h: r1(d[2]), fr: true }); };
    /** 속 틀(네 모서리 긴 각재 + 600쯤마다 띠)과 겉판 4면: 상자 [x0, x1] × [0, Dp] × [z0, z1], 긴 쪽 축 ax ('z' 기둥 | 'x' 보) */
    const boxed = (x0, x1, z0, z1, ax, nm, open) => {
      const ix0 = x0 + ct, ix1 = x1 - ct, iy0 = ct, iy1 = Dp - ct, iz0 = ax === 'x' ? z0 + ct : z0, iz1 = ax === 'x' ? z1 - ct : z1;
      if (ax === 'z') {
        [[ix0, iy0], [ix1 - fw, iy0], [ix0, iy1 - fw], [ix1 - fw, iy1 - fw]].forEach(([x, y]) => B(`${nm} 세로 각재`, 'z', x, y, iz0, iz1 - iz0));
        const n = Math.max(2, Math.ceil((iz1 - iz0) / 600) + 1);
        for (let i = 0; i < n; i++) {
          const z = iz0 + ((iz1 - iz0 - fw) * i) / (n - 1);
          if (ix1 - ix0 - 2 * fw > 10) [iy0, iy1 - fw].forEach((y) => B(`${nm} 띠 각재`, 'x', ix0 + fw, y, z, ix1 - ix0 - 2 * fw));
          if (iy1 - iy0 - 2 * fw > 10) [ix0, ix1 - fw].forEach((x) => B(`${nm} 띠 각재`, 'y', x, iy0 + fw, z, iy1 - iy0 - 2 * fw));
        }
        parts.push(P(box(`${nm} 앞판`, C.id, x0, 0, z0, x1 - x0, ct, z1 - z0)), P(box(`${nm} 뒤판`, C.id, x0, Dp - ct, z0, x1 - x0, ct, z1 - z0)));
        parts.push(P(box(`${nm} 옆판`, C.id, x0, ct, z0, ct, Dp - 2 * ct, z1 - z0)), P(box(`${nm} 옆판`, C.id, x1 - ct, ct, z0, ct, Dp - 2 * ct, z1 - z0)));
        if (!open) parts.push(P(box(`${nm} 윗판`, C.id, x0 + ct, ct, z1 - ct, x1 - x0 - 2 * ct, Dp - 2 * ct, ct))); // 위가 보이면 막음
      } else {
        [[iy0, iz0], [iy1 - fw, iz0], [iy0, iz1 - fw], [iy1 - fw, iz1 - fw]].forEach(([y, z]) => B(`${nm} 긴 각재`, 'x', x0, y, z, x1 - x0));
        const n = Math.max(2, Math.ceil((x1 - x0) / 600) + 1);
        for (let i = 0; i < n; i++) {
          const x = x0 + ((x1 - x0 - fw) * i) / (n - 1);
          if (iz1 - iz0 - 2 * fw > 10) [iy0, iy1 - fw].forEach((y) => B(`${nm} 띠 각재`, 'z', x, y, iz0 + fw, iz1 - iz0 - 2 * fw));
          if (iy1 - iy0 - 2 * fw > 10) [iz0, iz1 - fw].forEach((z) => B(`${nm} 띠 각재`, 'y', x, iy0 + fw, z, iy1 - iy0 - 2 * fw));
        }
        const cols = Math.max(1, Math.ceil((x1 - x0) / 2440 - 1e-9)), pw = (x1 - x0) / cols;
        for (let i = 0; i < cols; i++) {
          const x = x0 + pw * i;
          parts.push(P(box(`${nm} 앞판`, C.id, x, 0, z0, pw, ct, z1 - z0)), P(box(`${nm} 뒤판`, C.id, x, Dp - ct, z0, pw, ct, z1 - z0)), P(box(`${nm} 밑판`, C.id, x, ct, z0, pw, Dp - 2 * ct, ct)));
          if (!open) parts.push(P(box(`${nm} 윗판`, C.id, x, ct, z1 - ct, pw, Dp - 2 * ct, ct)));
        }
      }
    };
    const span = W - 2 * cw, zb = H - bh;
    if (span < 300) return { parts, hw, info: [['치수', '확인', '기둥 폭을 줄이거나 전체 폭을 키워 주세요 (사이가 300mm 넘게)']] };
    boxed(0, cw, 0, H, 'z', '기둥', p.top === 'open');
    boxed(W - cw, W, 0, H, 'z', '기둥', p.top === 'open');
    boxed(cw, W - cw, zb, H, 'x', '보', p.top === 'open');
    let moldLen = 0;
    if (p.mold !== 'none') { // 기둥 앞면(양면이면 뒤에도) 몰딩 프레임: 가장자리에서 50, 폭 20
      const mw = 20, ins = 50, faces = p.mold === 'both' ? [-MOLD_T, Dp] : [-MOLD_T];
      [[0, cw], [W - cw, W]].forEach(([x0, x1]) => faces.forEach((y) => {
        const a = x0 + ins, b = x1 - ins, z0 = 120, z1 = H - ins;
        if (b - a < 80) return;
        [[a, z0, b - a, mw], [a, z1 - mw, b - a, mw], [a, z0 + mw, mw, z1 - z0 - 2 * mw], [b - mw, z0 + mw, mw, z1 - z0 - 2 * mw]].forEach(([x, z, w, h]) => { parts.push({ s: 'box', n: '장식 몰딩', m: 'fix', role: 'fix', x: r1(x), y, z: r1(z), w: r1(w), d: MOLD_T, h: r1(h), c: trimC }); moldLen += Math.max(w, h); });
      }));
      fin.push({ n: '장식 몰딩 20×12', q: MM(moldLen * 1.1), u: 'm', note: '기둥 앞면 프레임 · 여유 10% 더함', trade: '목공' });
    }
    const cnt = p.counter === 'top' || p.counter === 'cab' ? p.counter : 'none';
    let ch = 0;
    if (cnt !== 'none') { // 사이 카운터: 상판(집성목 30T) + 앞판(카운터 장이면 아래를 막음)
      ch = num(p.ch, 1000, 600, zb - 300);
      const cd = num(p.cd, 400, 200, 900), TP = sheet('gls30'), y0 = (Dp - cd) / 2;
      parts.push(box('카운터 상판', TP.id, cw, y0, ch - TP.t, span, cd, TP.t, { eb: 2 * span }));
      if (cnt === 'cab') {
        parts.push(P(box('카운터 앞판', C.id, cw, y0 + 20, 0, span, ct, ch - TP.t)), P(box('카운터 뒤판', C.id, cw, y0 + cd - 20 - ct, 0, span, ct, ch - TP.t)));
        const n = Math.max(2, Math.ceil(span / 600) + 1);
        for (let i = 0; i < n; i++) B('카운터 세로 각재', 'z', cw + ((span - fw) * i) / (n - 1), y0 + 20 + ct, 0, ch - TP.t);
        [0, ch - TP.t - fw].forEach((z) => B('카운터 가로 각재', 'x', cw, y0 + 20 + ct + fw, z, span));
      } else hw.push({ n: '카운터 받침 브래킷', q: Math.max(2, Math.ceil(span / 600)) });
    }
    if (p.led && p.led !== 'none' && App.ledstrip) { // 보 아래 간접조명 (앞쪽 가장자리 안)
      const sp = App.ledstrip.spec(p);
      parts.push(...D.ledParts([[cw + 20, 30, zb - 6], [W - cw - 20, 30, zb - 6]], sp, 'G1'));
      if (p.led === 'both') parts.push(...D.ledParts([[cw + 20, Dp - 30, zb - 6], [W - cw - 20, Dp - 30, zb - 6]], sp, 'G2'));
    }
    const area = parts.filter((q) => q.role === 'panel' && q.m === C.id).reduce((t, q) => t + ([q.w, q.d, q.h].sort((a, b) => b - a)[0] * [q.w, q.d, q.h].sort((a, b) => b - a)[1]), 0);
    fin.push({ n: f.color ? `겉 마감 (${f.name} 필름·무늬목)` : '겉 마감 (필름·무늬목·도장)', q: M2(area), u: '㎡', note: '겉판 넓이 (보이는 면만 쓰면 줄어듦)', trade: '목공' });
    addHw(hw, '피스 (판 고정)', Math.ceil((area / 1e6) * 15));
    addHw(hw, '앵커·피스 (바닥·천장 고정)', 12);
    const spec = [`틀: ${F.name} + ${C.name}`, `겉: ${f.color ? f.name : '자재 색 그대로'}`];
    if (p.mold !== 'none') spec.push(`몰딩: ${fTrim.color ? fTrim.name : '블랙'} 20×12`);
    return {
      parts, hw, fin, spec, cam: -0.55, depthSort: 'y', frame: true, frameNote: `속 틀 ${F.name} · 겉판 ${C.name}을 둘러 붙이기 전`,
      labels: cnt !== 'none' ? [{ view: 'front', a0: cw, a1: W - cw, z0: 0, z1: ch, text: `카운터 ${Math.round(span)}` }] : [],
      chain: { x: uniq([0, cw, W - cw, W]), y: [0, Dp], z: uniq([0, ...(ch ? [ch] : []), zb, H]) },
      info: [
        ['전체 크기', `${ko(W)} × ${Math.round(Dp)} × ${ko(H)} mm`, '폭 × 깊이 × 높이'],
        ['사이 (통로)', `${ko(span)} × ${ko(zb)} mm`, `기둥 ${Math.round(cw)} · 보 ${Math.round(bh)}`],
        ['겉판 넓이', `${M2(area)} ㎡`, `${C.name} · 기둥·보 둘레${p.top === 'open' ? '' : ' + 윗면'}${cnt === 'cab' ? ' + 카운터' : ''}`],
        ...(cnt !== 'none' ? [['카운터', `${ko(span)} mm`, `높이 ${Math.round(ch)} · ${cnt === 'cab' ? '아래를 막은 장' : '상판만 (브래킷)'}`]] : []),
      ],
    };
  }

  /* ── 종류 등록 ── */
  const Z = (t, w, o = {}) => ({ t, w, ...FIN_DEF[t], ...o });
  const zoneItem = [
    { k: 't', options: FIN_TYPES },
    { k: 'w', unit: 'mm', min: 0 },
    { k: 'c', label: '색', options: [['', '기본'], ...D.FINISHES.filter((x) => x.color).map((x) => [x.id, x.name])] },
    { k: 'a', label: '살 폭', when: (it) => it.t === 'slat' }, { k: 'b', label: '살 사이', when: (it) => it.t === 'slat' },
    { k: 'a', label: '널 폭', when: (it) => it.t === 'board' },
    { k: 'a', label: '타일 크기', when: (it) => it.t === 'hex' },
    { k: 'a', label: '타일 가로', when: (it) => it.t === 'tile' || it.t === 'brick' }, { k: 'b', label: '세로', when: (it) => it.t === 'tile' || it.t === 'brick' },
    { k: 'a', label: '패널 폭', when: (it) => it.t === 'panel' },
    { k: 'edge', label: '가장자리', options: EDGES, when: (it) => it.t === 'hex' || it.t === 'tile' || it.t === 'brick' },
    { k: 'dado', label: '하단 웨인스코팅', opt: true, when: (it) => it.t !== 'wains' },
    { k: 'lean', label: '경계 기울기', opt: true, min: -3000 },
    { k: 'chev', label: '경계 꺾임 (<)', opt: true, min: -3000 },
    { k: 'led', label: '경계 조명', options: [['', '없음'], ['1', '세로 LED (오른쪽 경계)']] },
  ];
  const opItem = [
    { k: 't', options: OP_KINDS },
    { k: 'w', unit: 'mm' },
    { k: 'x', label: '왼쪽에서', opt: true },
    { k: 'h', label: '높이', when: (it) => it.t !== 'shelf' },
    { k: 's', label: '바닥에서', when: (it) => it.t !== 'pass' },
    { k: 'head', label: '윗모양', options: A.HEADS.map((h) => [h[0], h[1]]), when: (it) => it.t === 'niche' || it.t === 'pass' },
    { k: 'n', label: '선반', when: (it) => it.t === 'niche' || it.t === 'shelf' },
    { k: 'n', label: '문짝 (0 자동)', when: (it) => it.t === 'cab' },
    { k: 'dp', label: '깊이', when: (it) => it.t === 'shelf' || it.t === 'cab' },
    { k: 'led', label: 'LED', options: [['none', '없음'], ['inner', '안쪽 둘레'], ['shelf', '선반·장 아래']], when: (it) => it.t !== 'tv' && it.t !== 'fire' },
  ];
  const FRAME_OPTS = FRAMES.map((id) => [id, bar(id).name]);
  D.KINDS.artwall = {
    label: '아트월 (장식 벽: 템바·웨인스코팅·타일·니치)', make: artwall, depthKey: 'T',
    defaults: { W: 3600, H: 2400, T: 120, frame: 'wood30', pitch: 450, hmax: 1200, cover: 'ply9', sides: 'front', base: 80, crown: 0, fin: 'white', trim: 'white', dadoFin: 'none', nicheFin: 'oak', shelfMat: 'gls24', ledWall: 'none', cabFin: 'none', zones: [Z('paint', 0)], ops: [] },
    presets: [
      ['템바보드 아트월 3600 (TV 매립 + 간접조명)', { T: 150, zones: [Z('slat', 900, { c: 'oak' }), Z('paint', 1800, { c: 'lgray' }), Z('slat', 0, { c: 'oak' })], ops: [{ t: 'tv', w: 1500, h: 900, s: 800 }], ledWall: 'top', ledType: 'cob24', ledK: '3000' }],
      ['웨인스코팅 벽 3600 (하단 900 + 브릭 타일)', { T: 39, zones: [Z('brick', 0, { c: 'white', dado: 900 })], dadoFin: 'dgray', trim: 'white', base: 100 }],
      ['육각 타일 포인트 벽 3000 (흩어지는 가장자리)', { W: 3000, T: 39, zones: [Z('hex', 1300, { c: 'gray', edge: 'right' }), Z('paint', 0)], ledWall: 'top', ledType: 'cob24', ledK: '3000' }],
      ['아치 니치 선반 벽 2400 (선반 3단)', { W: 2400, T: 250, zones: [Z('paint', 0)], ops: [{ t: 'niche', w: 700, h: 1700, s: 300, head: 'round', n: 3, led: 'inner' }], nicheFin: 'oak', ledType: 'cob24', ledK: '3000' }],
      ['루바 벽 3600 + 무지주 선반', { T: 39, zones: [Z('board', 0, { c: 'maple' })], ops: [{ t: 'shelf', w: 1000, s: 1300, n: 2, x: 300, dp: 220 }], base: 0 }],
      ['세로 루버 + 사선 패널 벽 3600', { T: 39, zones: [Z('slat', 2000, { c: 'oak', a: 30, b: 20, lean: -700 }), Z('paint', 0, { c: 'white' })], base: 0 }],
      ['전체 웨인스코팅 벽 3000 (몰딩 프레임)', { W: 3000, T: 39, zones: [Z('wains', 0, { c: 'ivory' })], trim: 'ivory', fin: 'ivory', crown: 60 }],
      ['아치 통로 + 수납 니치 벽 3600', { T: 300, zones: [Z('paint', 0)], ops: [{ t: 'niche', w: 800, h: 2200, s: 0, head: 'round', n: 4, x: 500 }, { t: 'pass', w: 1000, h: 2200, s: 0, head: 'round', x: 2000 }], fin: 'beige', nicheFin: 'oak', base: 0 }],
      ['세로 루버 + 꺾인 흰 패널 벽 3600 (<)', { T: 39, zones: [Z('slat', 2300, { c: 'oak', a: 30, b: 20, chev: -1000 }), Z('paint', 0, { c: 'white' })], base: 0 }],
      ['템바 아트월 3600 + 띄운 하부장 (TV 매립)', { T: 150, zones: [Z('slat', 0, { c: 'walnut' })], ops: [{ t: 'tv', w: 1500, h: 900, s: 950, x: 1050 }, { t: 'cab', w: 2400, h: 350, s: 250, x: 600, dp: 400, led: 'shelf' }], cabFin: 'white', ledWall: 'top', ledType: 'cob24', ledK: '3000', base: 0 }],
      ['벽난로 아트월 3600 (타일 + 세로 조명)', { T: 250, zones: [Z('paint', 900, { c: 'white', led: '1' }), Z('tile', 1800, { c: 'dgray', a: 600, b: 1200, led: '1' }), Z('paint', 0, { c: 'white' })], ops: [{ t: 'tv', w: 1300, h: 760, s: 1150, x: 1150 }, { t: 'fire', w: 1200, h: 450, s: 300, x: 1200 }], ledType: 'cob24', ledK: '3000' }],
    ],
    fields: [
      { k: 'zones', label: '구역 (마감)', hint: '왼쪽부터 · 마지막은 남는 폭', addLabel: '구역', type: 'list', add: Z('paint', 900), defs: FIN_DEF, item: zoneItem, sum: false,
        note: '폭을 0으로 두면 남는 폭을 나눠 가집니다. ‘하단 웨인스코팅’에 높이(예: 900)를 넣으면 그 아래는 몰딩 프레임, 위는 고른 마감이 됩니다. ‘경계 기울기’는 오른쪽 경계의 윗부분이 밀리는 거리(+ 오른쪽, − 왼쪽) — 사선으로 나뉘는 벽. ‘경계 꺾임’은 가운데 높이에서 경계가 밀리는 거리(− 이면 < 모양, + 이면 > 모양) — 뾰족하게 파고드는 패널.' },
      { k: 'ops', label: '개구부·선반', hint: '니치·TV·선반·통로·하부장·벽난로', addLabel: '개구부·선반', type: 'list', add: { t: 'niche', w: 600, h: 1200, s: 900, head: 'flat', n: 2 }, defw: { niche: 600, tv: 1500, shelf: 900, pass: 900, cab: 1800, fire: 1200 }, defs: OP_DEF, item: opItem, sum: false,
        note: '‘왼쪽에서’를 비우면 벽에 고르게 놓습니다. 니치·TV·벽난로 자리의 깊이는 벽 두께에서 바탕판을 뺀 만큼입니다. 띄운 하부장은 벽 앞에 다는 장(문짝은 누르면 열림)이고 그 뒤에 받침목이 들어갑니다. TV 크기 어림: 55인치 1,230 × 710 · 65인치 1,450 × 830 · 75인치 1,680 × 960 · 85인치 1,900 × 1,080.' },
      { k: 'W', label: '벽 길이', unit: 'mm' }, { k: 'H', label: '벽 높이', unit: 'mm' }, { k: 'T', label: '벽 두께 (틀 + 바탕판)', unit: 'mm' },
      { k: 'frame', label: '틀', type: 'select', options: FRAME_OPTS }, { k: 'pitch', label: '샛기둥 간격', unit: 'mm' }, { k: 'hmax', label: '가로대 간격 (0 없음)', unit: 'mm' },
      { k: 'cover', label: '바탕판', type: 'select', options: COVERS.map((id) => [id, sheet(id).name]) }, { k: 'sides', label: '판 붙이는 면', type: 'select', options: [['front', '앞면만 (벽에 붙임)'], ['both', '양면 (가벽)']] },
      { k: 'base', label: '걸레받이 높이', unit: 'mm' }, { k: 'crown', label: '천장 몰딩 높이', unit: 'mm' },
      { k: 'fin', label: '벽 색 (기본)', type: 'finish' }, { k: 'trim', label: '몰딩·걸레받이 색', type: 'finish' },
      { k: 'dadoFin', label: '하단 웨인스코팅 색', type: 'finish', when: (q) => (q.zones || []).some((z) => z && z.dado > 0) },
      { k: 'nicheFin', label: '니치 안쪽 색', type: 'finish', when: (q) => (q.ops || []).some((o) => o && !surf(o.t)) },
      { k: 'cabFin', label: '하부장 색', type: 'finish', when: (q) => (q.ops || []).some((o) => o && o.t === 'cab') },
      { k: 'shelfMat', label: '선반 판', type: 'select', options: ['gls24', 'gls18', 'gls30', 'ply18', 'mdf18', 'lpm18'].map((id) => [id, sheet(id).name]), when: (q) => (q.ops || []).some((o) => o && (o.t === 'shelf' || (o.t === 'niche' && o.n > 0))) },
      { k: 'ledWall', label: 'LED 간접조명 (벽)', type: 'select', options: [['none', '없음'], ['top', '벽 위 (턱 뒤에 숨김)'], ['bottom', '벽 아래 (바닥에서 떠 보이게)'], ['both', '위·아래'], ['around', '둘레 (위·아래·양옆)']] },
    ],
  };
  D.KINDS.gate = {
    label: '게이트·문틀형 아트월 (기둥 + 보)', make: gate,
    defaults: { W: 3000, H: 2400, D: 400, cw: 350, bh: 350, frame: 'wood30', cover: 'ply9', fin: 'oak', trim: 'black', mold: 'front', top: 'closed', counter: 'none', ch: 1000, cd: 400, led: 'none' },
    presets: [
      ['우드 게이트 3000 (몰딩 프레임)', {}],
      ['게이트 + 창가 카운터 3600', { W: 3600, D: 450, counter: 'cab', ch: 1000, cd: 450, led: 'front', ledType: 'cob24', ledK: '3000' }],
      ['포토존 게이트 2400 (화이트)', { W: 2400, H: 2500, D: 300, cw: 300, bh: 300, fin: 'white', mold: 'none' }],
    ],
    fields: [
      { k: 'W', label: '전체 폭', unit: 'mm' }, { k: 'H', label: '전체 높이', unit: 'mm' }, { k: 'D', label: '깊이', unit: 'mm' },
      { k: 'cw', label: '기둥 폭', unit: 'mm' }, { k: 'bh', label: '보 높이', unit: 'mm' },
      { k: 'frame', label: '속 틀', type: 'select', options: FRAME_OPTS }, { k: 'cover', label: '겉판', type: 'select', options: COVERS.map((id) => [id, sheet(id).name]) },
      { k: 'fin', label: '겉 색', type: 'finish' },
      { k: 'mold', label: '기둥 몰딩 프레임', type: 'select', options: [['none', '없음'], ['front', '앞면'], ['both', '양면']] }, { k: 'trim', label: '몰딩 색', type: 'finish', when: (q) => q.mold !== 'none' },
      { k: 'top', label: '윗면 (기둥·보)', type: 'select', options: [['closed', '막음'], ['open', '열어 둠 (천장에 닿음)']] },
      { k: 'counter', label: '사이 카운터', type: 'select', options: [['none', '없음 (통로)'], ['top', '상판만 (브래킷)'], ['cab', '아래를 막은 카운터']], rebuild: true },
      { k: 'ch', label: '카운터 높이', unit: 'mm', when: (q) => q.counter === 'top' || q.counter === 'cab' }, { k: 'cd', label: '카운터 깊이', unit: 'mm', when: (q) => q.counter === 'top' || q.counter === 'cab' },
      { k: 'led', label: 'LED (보 아래)', type: 'select', options: [['none', '없음'], ['front', '앞쪽'], ['both', '앞·뒤']] },
    ],
  };
  D.artwall = { make: artwall, gate, FIN_TYPES, FIN_DEF, OP_KINDS, OP_DEF, FRAMES, COVERS, clipHalf, subtract, subtractAll };
})();
