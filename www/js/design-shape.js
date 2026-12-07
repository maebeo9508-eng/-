/* 설계 — 네모가 아닌 가구: 기울인 판(ra·rd)·다각형 판(ax)·가늘어지는 막대(tp)로 만드는 것들.
   나무 모양 책장(사선 선반), 벌집(육각) 선반, 사다리 선반(사다리꼴 옆판·기대는 레일), 의자·벤치·스툴(벌어진·테이퍼 다리, 기운 등받이).
   좌표는 design.js와 같음: X 폭, Y 깊이(앞 0 → 뒤), Z 높이. 테이블의 상판 모양·다리 모양과 둥근 모서리 카운터는 design.js(table·counter)에 있음 */
(function () {
  'use strict';
  const App = (window.App = window.App || {});
  const D = App.design;
  if (!D) return;
  const { box, brace, sheet, bar, num, int, r1, finish, paint, addHw, polyOn } = D;
  const RAD = Math.PI / 180;
  const BOARDS = ['ply18', 'gls18', 'gls24', 'mdf18', 'lpm18', 'ply15'];
  const LEGS = ['wood45', 'wood2x2', 'wood60', 'wood30', 'sq30', 'sq40', 'pipe48'];
  const boardOpts = () => BOARDS.map((id) => [id, sheet(id).name]);
  const legOpts = () => LEGS.map((id) => [id, bar(id).name]);

  /** 기울인 판 (정면에서 본 모습): 점 P(x, z)에서 deg도(수평에서 반시계) 쪽으로 길이 L, 두께 t는 나아가는 쪽의 왼쪽에. 깊이는 y0부터 d */
  function slant(n, m, P, deg, L, t, y0, d, o = {}) {
    const a = deg * RAD, ux = Math.cos(a), uz = Math.sin(a), cx = P[0] + (L / 2) * ux - (t / 2) * uz, cz = P[1] + (L / 2) * uz + (t / 2) * ux;
    let rd = ((deg % 180) + 180) % 180; // 판은 180° 돌려도 같으므로 −90° < rd ≤ 90°로
    if (rd > 90) rd -= 180;
    return { ...box(n, m, cx - L / 2, y0, cz - t / 2, L, d, t), ...(Math.abs(rd) > 0.05 ? { ra: 'y', rd: r1(rd) } : {}), ...o };
  }
  /** 부재들을 가장 왼쪽·앞·아래가 (0, 0, z0)에 오게 옮김 */
  function settle(parts, z0 = 0) {
    const b = D.bounds(parts), dx = -b.min[0], dy = -b.min[1], dz = z0 - b.min[2];
    return parts.map((q) => (q.s === 'bar' ? { ...q, a: [r1(q.a[0] + dx), r1(q.a[1] + dy), r1(q.a[2] + dz)], b: [r1(q.b[0] + dx), r1(q.b[1] + dy), r1(q.b[2] + dz)] } : { ...q, x: r1(q.x + dx), y: r1(q.y + dy), z: r1(q.z + dz) }));
  }
  /** 다리 막대들: [위 가운데, 바닥 가운데] 쌍마다 하나. 끝 단면이 기울어 바닥 아래로 내려가는 만큼 끝을 올림 — 모두 같은 만큼 올려 길이가 같게 */
  function legs(n, m, pairs, tp) {
    const mk = (top, bot, up) => brace(n, m, top, [bot[0], bot[1], bot[2] + up], tp < 1 ? { tp } : {});
    const up = Math.max(0, ...pairs.map(([top, bot]) => bot[2] - Math.min(...D.corners(mk(top, bot, 0)).slice(4).map((c) => c[2]))));
    return pairs.map(([top, bot]) => mk(top, bot, r1(up)));
  }
  const uniq = (a) => [...new Set(a.map((v) => r1(v)))].sort((p, q) => p - q);

  /* ── 나무 모양 책장: 등판(기둥판) 앞에 사선 선반이 가지처럼. 긴 팔에 책을 눕히고 짧은 팔이 받침 ── */
  function treeshelf(p) {
    const H = num(p.H, 1500, 500, 2400), L = num(p.L, 420, 150, 900), S = num(p.S, 230, 0, L), Dp = num(p.D, 220, 100, 500), W = num(p.W, 450, 200, 1200);
    const N = int(p.tiers, 5, 2, 12), a = num(p.angle, 45, 15, 75), alt = p.alt !== false, tw = num(p.tw, 100, 40, 300);
    const B = sheet(BOARDS.includes(p.mat) ? p.mat : 'ply18'), t = B.t, f = finish(p.fin), P = (q) => paint(q, f);
    const ca = Math.cos(a * RAD), sa = Math.sin(a * RAD), parts = [], hw = [];
    const z0 = t + 40, top = Math.max(L * sa + t * ca, S * ca + t * sa), zl = H - top;
    if (zl - z0 < (N - 1) * 80) return { parts, hw, info: [['치수', '확인', '높이를 키우거나 단 수·팔 길이를 줄여 주세요']] };
    const step = (zl - z0) / (N - 1);
    for (let i = 0; i < N; i++) {
      const z = z0 + step * i, right = !alt || i % 2 === 0;
      if (right) {
        parts.push(P(slant('긴 팔 (사선 선반)', B.id, [0, z], a, L, t, 0, Dp - t, { eb: L })));
        if (S >= 60) parts.push(P(slant('짧은 팔 (받침)', B.id, [0, z], a + 90, S, t, 0, Dp - t, { eb: S })));
      } else { // 거울상: 끝에서 가운데로 놓아 윗면이 같은 쪽에 오게
        parts.push(P(slant('긴 팔 (사선 선반)', B.id, [-L * ca, z + L * sa], -a, L, t, 0, Dp - t, { eb: L })));
        if (S >= 60) parts.push(P(slant('짧은 팔 (받침)', B.id, [S * sa, z + S * ca], 270 - a, S, t, 0, Dp - t, { eb: S })));
      }
    }
    const trunkH = Math.min(H - t, zl + Math.min(L * sa, Math.max(S, 120) * ca) - t);
    parts.push(P(box('기둥판 (등판)', B.id, -tw / 2, Dp - t, t, tw, t, trunkH, { eb: trunkH })));
    parts.push(P(box('받침판', B.id, -W / 2, 0, 0, W, Dp, t, { eb: 2 * (W + Dp) })));
    addHw(hw, '목공 피스 (등판에서 팔로)', N * (S >= 60 ? 6 : 4));
    addHw(hw, '목심·목공 본드', N * 2);
    addHw(hw, '벽 고정 철물 (넘어짐 막이)', 1);
    const out = settle(parts);
    const bt = D.bounds(out);
    return {
      parts: out, hw, cam: -0.45, chain: { x: [0, r1(bt.max[0])], y: [0, Dp], z: [0, r1(bt.max[2])] },
      spec: [`판재: ${f.color ? `${B.name} · ${f.name}` : B.name}`],
      info: [['단 사이', `${r1(step)} mm`, `${N}단 · 팔이 만나는 점에서 다음 점까지`], ['팔', `${r1(L)} / ${r1(S)} mm`, `긴 팔 / 짧은 팔 · 기울기 ${r1(a)}°${alt ? ' · 좌우 엇갈림' : ''}`], ['선반 깊이', `${r1(Dp - t)} mm`, `등판 ${t}T 앞`]],
    };
  }

  /* ── 벌집(육각) 선반: 육각 칸을 벌집처럼 이어 붙임 (이웃 칸은 판 하나를 같이 씀). 판 끝은 30° 사선 ── */
  function hexshelf(p) {
    const cols = int(p.cols, 3, 1, 8), rows = int(p.rows, 2, 1, 6), A = num(p.A, 320, 150, 800), Dp = num(p.D, 200, 80, 500), lift = num(p.bottom, 900, 0, 2500);
    const B = sheet(BOARDS.includes(p.mat) ? p.mat : 'ply15'), t = B.t, f = finish(p.fin), P = (q) => paint(q, f);
    const s = A / Math.sqrt(3), len = r1(s + t * 0.5774), seen = new Set(), parts = [], hw = [];
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      const cx = c * 1.5 * s, cz = r * A + (c % 2 ? A / 2 : 0);
      for (let k = 0; k < 6; k++) {
        const a0 = k * 60 * RAD, a1 = (k + 1) * 60 * RAD, x0 = cx + s * Math.cos(a0), z0 = cz + s * Math.sin(a0), x1 = cx + s * Math.cos(a1), z1 = cz + s * Math.sin(a1);
        const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, key = `${Math.round(mx)}|${Math.round(mz)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        let deg = (Math.atan2(z1 - z0, x1 - x0) / RAD + 360) % 180; // 0 · 60 · 120
        if (deg > 90.5) deg -= 180;                                  // → 0 · 60 · −60
        const flat = Math.abs(deg) < 0.5;
        parts.push(P({ ...box(flat ? '가로판 (육각 칸)' : '사선판 (육각 칸)', B.id, mx - len / 2, 0, mz - t / 2, len, Dp, t, { eb: len, nt: '양 끝 30° 사선 (긴 쪽 길이)' }), ...(flat ? {} : { ra: 'y', rd: r1(deg) }) }));
      }
    }
    const n = cols * rows;
    addHw(hw, '벽 고정 브래킷·피스', n * 2);
    addHw(hw, '목공 본드·타카 핀', Math.max(1, Math.ceil(parts.length / 20)));
    const out = settle(parts, lift), bh = D.bounds(out);
    return {
      parts: out, hw, cam: -0.4, chain: { x: [0, r1(bh.max[0])], y: [0, Dp], z: [r1(bh.min[2]), r1(bh.max[2])] },
      spec: [`판재: ${f.color ? `${B.name} · ${f.name}` : B.name}`],
      info: [['칸', `${n}칸`, `${cols} × ${rows} · 벌집 배치 (이웃 칸과 판을 같이 씀)`], ['칸 안 크기', `${r1(A - t)} mm`, `마주 보는 판 사이 · 한 변 ${r1(s)}`], ['판', `${parts.length}장`, `${len} × ${r1(Dp)} × ${t} mm · 양 끝 30° 사선`]],
    };
  }

  /* ── 사다리 선반: 위로 갈수록 얕아지는 선반. 옆판이 사다리꼴(뒤는 곧고 앞은 사선)이거나, 벽에 기대는 각재 레일 ── */
  function ladder(p) {
    const W = num(p.W, 800, 300, 2400), H = num(p.H, 1800, 600, 2600), Dp = num(p.D, 450, 200, 900), topD = num(p.topD, 180, 60, Dp), levels = int(p.levels, 4, 2, 10);
    const B = sheet(BOARDS.includes(p.mat) ? p.mat : 'ply18'), t = B.t, f = finish(p.fin), P = (q) => paint(q, f), rail = p.style === 'rail';
    const R = bar(LEGS.includes(p.rail) ? p.rail : 'wood45'), low = num(p.low, 120, 0, 600), parts = [], hw = [];
    const front = (z) => ((Dp - topD) * z) / H;                       // 높이 z에서 앞 끝의 y (앞 0 → 위로 갈수록 뒤로)
    const x0 = rail ? R.sw : t, x1 = W - (rail ? R.sw : t);
    if (rail) { // 기대는 레일: 바닥 앞에서 위 뒤(벽)로 (끝은 바닥·높이 안에 들어오게 줄임)
      [R.sw / 2, W - R.sw / 2].forEach((x) => parts.push(D.fitBar(brace('레일 (기대는 다리)', R.id, [x, R.sh / 2, 0], [x, front(H) + R.sh / 2, H]), 0, H)));
    } else {
      const side = [[0, 0], [Dp, 0], [Dp, H], [front(H), H]];           // 옆에서 본 사다리꼴 (u = 깊이, v = 높이)
      [0, W - t].forEach((x) => parts.push(P(polyOn('x', '옆판 (사다리꼴)', B.id, side, x, t, { pg: true, eb: H + Math.hypot(Dp - topD, H) }))));
    }
    const zTop = H - t - (rail ? 60 : 0), step = (zTop - low) / (levels - 1), deps = [];
    for (let i = 0; i < levels; i++) {
      const z = low + step * i, y0 = front(z + t) + (rail ? R.sh : 0), d = Dp - y0;
      if (d < 60) continue;
      deps.push(d);
      parts.push(P(box('선반', B.id, x0, y0, z, x1 - x0, d, t, { eb: x1 - x0 })));
      if (d >= 120) parts.push(P(box('뒷턱', B.id, x0, Dp - t, z + t, x1 - x0, t, 50)));
    }
    addHw(hw, '목공 피스 (선반 고정)', levels * 4);
    addHw(hw, rail ? '벽 고정 철물 (위쪽)' : '조절발', rail ? 2 : 4);
    return {
      parts: rail ? settle(parts) : parts, hw, cam: -0.6,
      spec: [`판재: ${f.color ? `${B.name} · ${f.name}` : B.name}`, ...(rail ? [`레일: ${R.name}`] : [])],
      chain: { x: uniq([0, x0, x1, W]), y: uniq([0, front(H), Dp]), z: uniq([0, H]) },
      info: [['선반', `${deps.length}단`, `단 사이 ${r1(step - t)} mm · 맨 아래 ${r1(low)}${deps.length < levels ? ' · 너무 얕은 윗단은 뺌' : ''}`], ['선반 깊이', deps.length ? `${r1(deps[0])} → ${r1(deps[deps.length - 1])} mm` : '-', '아래 → 위'], ['기울기', `${r1(Math.atan2(H, Dp - topD) / RAD)}°`, rail ? '레일이 바닥과 이루는 각' : '옆판 앞선이 바닥과 이루는 각']],
    };
  }

  /* ── 의자·벤치·스툴: 벌어지고 가늘어지는 다리, 둥근 좌판, 뒤로 기운 등받이 ── */
  const SEATS = [['stool', '스툴 (둥근 좌판)'], ['bench', '벤치'], ['chair', '의자 (등받이)'], ['ply', '판재 의자 (옆판을 따낸 프레임)']];
  /** 판재 의자: 옆판 둘(앞다리·좌판 틀·뒷다리·등받이 기둥을 판 한 장에서 따냄) + 좌판 + 기운 등판 + 받침대.
      옆에서 본 윤곽 [깊이, 높이] — 앞다리는 조금 벌어지고, 뒷다리는 바닥에서 뒤로 뻗고, 기둥은 위로 가며 뒤로 기울고 가늘어짐 */
  function plyChair(p) {
    const W = num(p.W, 450, 300, 1500), Dp = num(p.D, 420, 300, 600), SH = num(p.SH, 450, 300, 650), BH = num(p.BH, 850, SH + 250, 1300), tilt = num(p.tilt, 10, 0, 20);
    const T = sheet(BOARDS.includes(p.top) ? p.top : 'ply18'), tt = T.t, S = sheet(BOARDS.includes(p.side) ? p.side : 'ply18'), t = S.t, f = finish(p.fin);
    const lw = num(p.lw, 60, 40, 120), zs = SH - tt, rh = Math.max(60, Math.min(90, SH * 0.16)), zr = zs - rh, rise = BH - zs, kt = Math.tan(tilt * RAD), bs = Math.min(50, Dp * 0.1);
    const top = Dp + lw + kt * rise, mf = (0.3 * lw + kt * rise) / rise; // 기둥 위 끝의 뒤 자리, 기둥 앞 선의 기울기
    const P = [[0, 0], [lw, 0], [lw + 10, zr], [Dp - 6, zr], [Dp + bs, 0], [Dp + lw + bs, 0], [Dp + lw, zs], [top, BH], [top - lw * 0.7, BH], [Dp, zs], [0, zs]].map(([u, v]) => [r1(u), r1(v)]);
    const parts = [], hw = [], wi = W - 2 * t;
    [0, W - t].forEach((x) => parts.push(paint(polyOn('x', '옆판 (다리·기둥 한 장)', S.id, P, x, t, { pg: true, nt: '앞다리·좌판 틀·뒷다리·등받이 기둥을 한 장으로 따냄' }), f)));
    parts.push(paint(box('좌판', T.id, 0, 0, zs, W, Dp, tt, { eb: 2 * (W + Dp) }), f));
    parts.push(box('좌판 받침 (앞·뒤)', S.id, t, r1(lw * 0.5), zr, wi, t, rh), box('좌판 받침 (앞·뒤)', S.id, t, r1(Dp - t - 12), zr, wi, t, rh));
    if (p.stretcher !== false) { // 아래 가로대: 두 뒷다리 사이 (그 높이에서 뒷다리 폭의 가운데 — 옆판에 닿는 자리여야 함)
      const zl = Math.min(150, zr * 0.4), zm = zl + 30, yin = Dp + bs - ((bs + 6) * zm) / zr, yout = Dp + lw + bs - (bs * zm) / zs;
      parts.push(box('가로대 (아래)', S.id, t, r1((yin + yout) / 2 - t / 2), r1(zl), wi, t, 60));
    }
    // 등판: 두 기둥 사이에 끼우고 기둥의 가운데 선을 따라 기울임
    const bh = Math.min(240, rise * 0.5), zc = BH - bh / 2 - 30, ang = Math.atan((mf + kt) / 2) / RAD, yc = Dp + lw / 2 + ((mf + kt) / 2) * (zc - zs);
    parts.push(paint({ ...box('등판', S.id, t, r1(yc - t / 2), r1(zc - bh / 2), wi, t, r1(bh), { eb: 2 * (wi + bh) }), ...(ang > 0.05 ? { ra: 'x', rd: r1(-ang) } : {}) }, f));
    addHw(hw, '목심 (다보) 8×30', 14);
    addHw(hw, '목공 피스 (받침·등판)', 12);
    addHw(hw, '다리 굽 (펠트)', 4);
    const out = settle(parts), bb = D.bounds(out);
    return {
      parts: out, hw, cam: -0.6, chain: { x: [0, r1(bb.max[0])], y: [0, r1(bb.max[1])], z: uniq([0, SH, r1(bb.max[2])]) },
      spec: [`옆판: ${f.color ? `${S.name} · ${f.name}` : S.name}`, `좌판: ${T.name}`],
      info: [['좌판 높이', `${r1(SH)} mm`, `좌판 ${r1(W)} × ${r1(Dp)} · ${tt}T`], ['옆판', `${r1(Math.max(top, Dp + lw + bs))} × ${r1(BH)} mm`, `${S.name} 2장 · 윤곽대로 따냄 (다리 폭 ${r1(lw)})`], ['등받이', `${r1(BH)} mm`, `바닥에서 위 끝 · 뒤로 ${r1(ang)}° 기움`]],
    };
  }
  function seat(p) {
    const type = SEATS.some((x) => x[0] === p.type) ? p.type : 'stool';
    if (type === 'ply') return plyChair(p);
    const W = num(p.W, type === 'bench' ? 1200 : type === 'chair' ? 450 : 340, 250, 2400), Dp = type === 'stool' && p.round !== false ? W : num(p.D, type === 'bench' ? 350 : 420, 200, 700);
    const SH = num(p.SH, 450, 250, 800), T = sheet(BOARDS.includes(p.top) ? p.top : 'gls24'), tt = T.t, Lg = bar(LEGS.includes(p.leg) ? p.leg : 'wood45');
    const splay = num(p.splay, 8, 0, 25), tp = num(p.taper, 70, 30, 100) / 100, n3 = type === 'stool' && int(p.legsN, 4, 3, 4) === 3;
    const f = finish(p.fin), parts = [], hw = [], zt = SH - tt, k = Math.tan(splay * RAD), cx = W / 2, cy = Dp / 2;
    if (zt < 150) return { parts, hw, info: [['치수', '너무 낮음', '좌판 높이를 키워 주세요']] };
    const round = type === 'stool' && p.round !== false;
    parts.push(paint({ s: 'rnd', n: '좌판', m: T.id, role: 'panel', x: 0, y: 0, z: r1(zt), w: r1(W), d: r1(Dp), h: tt, ax: 'z', r: round ? 0 : 20, ...(round ? { full: true } : {}), eb: round ? r1(Math.PI * W) : 2 * (W + Dp) }, f));
    // 다리 자리(좌판 밑, 가운데에서 본 방향으로 벌어짐)
    const ix = Math.max(Lg.sw / 2 + 25, Math.min(W * 0.16, 110)), iy = Math.max(Lg.sh / 2 + 25, Math.min(Dp * 0.16, 110));
    const tops = round ? Array.from({ length: n3 ? 3 : 4 }, (_, i) => { const a = (n3 ? 90 + i * 120 : 45 + i * 90) * RAD, r = W * 0.3; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }) : [[ix, iy], [W - ix, iy], [ix, Dp - iy], [W - ix, Dp - iy]];
    const legsAt = legs('다리', Lg.id, tops.map(([x, y]) => {
      const dx = x - cx, dy = y - cy, l = Math.hypot(dx, dy) || 1, ox = round ? dx / l : Math.sign(dx) * Math.SQRT1_2, oy = round ? dy / l : Math.sign(dy) * Math.SQRT1_2;
      return [[x, y, zt], [x + ox * k * zt, y + oy * k * zt, 0]];
    }), tp);
    parts.push(...legsAt);
    const at = (q, z) => { const u = (q.a[2] - z) / (q.a[2] - q.b[2]); return [q.a[0] + (q.b[0] - q.a[0]) * u, q.a[1] + (q.b[1] - q.a[1]) * u, z]; };
    if (p.stretcher !== false && legsAt.length === 4 && !round) { // 가로대: 옆 두 개 + 가운데를 잇는 긴 것 (H 모양)
      const z = Math.min(zt * 0.35, 180), L0 = at(legsAt[0], z), L1 = at(legsAt[1], z), L2 = at(legsAt[2], z), L3 = at(legsAt[3], z);
      parts.push(brace('가로대 (옆)', Lg.id, L0, L2), brace('가로대 (옆)', Lg.id, L1, L3));
      parts.push(brace('가로대 (가운데)', Lg.id, [(L0[0] + L2[0]) / 2, (L0[1] + L2[1]) / 2, z], [(L1[0] + L3[0]) / 2, (L1[1] + L3[1]) / 2, z]));
    } else if (p.stretcher !== false && round) { // 스툴: 다리 사이 고리 (발 받침)
      const z = Math.min(zt * 0.4, 200), pts = legsAt.map((q) => at(q, z));
      pts.forEach((a0, i) => parts.push(brace('가로대 (발 받침)', Lg.id, a0, pts[(i + 1) % pts.length])));
    }
    let backInfo = null;
    if (type === 'chair') { // 등받이: 뒤 기둥 둘(뒤로 기움) + 기운 등판
      const BH = num(p.BH, 850, SH + 200, 1300), tilt = num(p.tilt, 10, 0, 25), kt = Math.tan(tilt * RAD), yr = Dp - iy, rise = BH - SH;
      [ix, W - ix].forEach((x) => parts.push(D.fitBar(brace('등받이 기둥', Lg.id, [x, yr, SH], [x, yr + kt * rise, BH]), SH - 40, BH)));
      const bh = Math.min(200, rise * 0.45), zc = BH - bh / 2 - 20, bw = W - 2 * ix + Lg.sw, Bt = sheet('ply18');
      const yc = yr + kt * (zc - SH) - Lg.sh / 2 - Bt.t / 2;
      parts.push(paint({ ...box('등판', Bt.id, cx - bw / 2, yc - Bt.t / 2, zc - bh / 2, bw, Bt.t, bh, { eb: 2 * (bw + bh) }), ...(tilt > 0.05 ? { ra: 'x', rd: r1(-tilt) } : {}) }, f));
      backInfo = ['등받이', `${r1(BH)} mm`, `바닥에서 위 끝 · 뒤로 ${r1(tilt)}° 기움`];
      addHw(hw, '목공 피스 (등판)', 4);
    }
    addHw(hw, '좌판 고정 철물 (8자 철물·피스)', legsAt.length);
    addHw(hw, Lg.metal ? '다리 캡 (바닥)' : '다리 굽 (펠트)', legsAt.length);
    const out = settle(parts), bs = D.bounds(out);
    return {
      parts: out, hw, cam: -0.6, chain: { x: [0, r1(bs.max[0])], y: [0, r1(bs.max[1])], z: uniq([0, SH, r1(bs.max[2])]) },
      spec: [`좌판: ${f.color ? `${T.name} · ${f.name}` : T.name}`, `다리: ${Lg.name}`],
      info: [['좌판 높이', `${r1(SH)} mm`, `좌판 ${round ? `지름 ${r1(W)}` : `${r1(W)} × ${r1(Dp)}`} · ${tt}T`], ['다리', `${legsAt.length}개`, `길이 ${r1(D.lenOf(legsAt[0]))} mm · 벌어짐 ${r1(splay)}°${tp < 1 ? ` · 끝 ${Math.round(tp * 100)}%로 가늘게` : ''}`], ...(backInfo ? [backInfo] : [])],
    };
  }

  /* ── 아치 책장: 옆판 둘 위에 휨합판을 겹쳐 붙인 아치 천판, 아치 모양으로 따낸 뒤판. 선반은 옆선이 곧은 높이까지 (맨 위 선반이 아치 밑을 막아 반달 칸이 됨) ── */
  function archcase(p) {
    const W = num(p.W, 800, 400, 1200), H = num(p.H, 1800, 900, 2400), Dp = num(p.D, 300, 150, 600), n = int(p.shelves, 4, 0, 10), plinth = num(p.plinth, 60, 0, 200);
    const S = sheet(BOARDS.includes(p.mat) ? p.mat : 'ply18'), t = S.t, BD = sheet('bend5'), B5 = sheet('ply5'), f = finish(p.fin), P = (q) => paint(q, f);
    const a = W / 2 - t, rise = p.arch === 'low' ? Math.max(60, a * 0.5) : a;      // 아치 안쪽 반 폭(옆판 안쪽 면에 맞춤)과 높이 — 반원이면 반 폭
    const k = Math.max(2, Math.floor(t / BD.t)), ta = k * BD.t, zs = H - rise - ta;  // 휨합판 겹 수·아치 두께, 옆판 높이(아치가 시작하는 높이)
    const parts = [], hw = [], bd = Dp - B5.t, z0 = plinth + t;
    if (zs - z0 < 250) return { parts, hw, info: [['치수', '확인', '높이를 키우거나 폭을 줄여 주세요 (아치 밑에 칸이 들어가야 함)']] };
    const R = (a * a + rise * rise) / (2 * rise), zc = zs + rise - R, fm = Math.asin(Math.min(1, a / R)); // 안쪽 호: 반지름·중심 높이·반각
    const arc = (r, N = 28) => Array.from({ length: N + 1 }, (_, i) => { const fa = -fm + (2 * fm * i) / N; return [W / 2 + r * Math.sin(fa), zc + r * Math.cos(fa)]; });
    parts.push(P(box('옆판', S.id, 0, 0, 0, t, bd, zs, { eb: zs })), P(box('옆판', S.id, W - t, 0, 0, t, bd, zs, { eb: zs })));
    for (let j = 0; j < k; j++) parts.push(P(D.arcPart('아치 천판 (휨합판)', BD.id, arc(R + j * BD.t), 0, bd, BD.t, { nt: `${k}겹으로 겹쳐 붙임` })));
    parts.push(P(box('지판', S.id, t, 0, plinth, W - 2 * t, bd, t, { eb: W - 2 * t })));
    if (plinth >= 30) parts.push(P(box('걸레받이', S.id, t, 20, 0, W - 2 * t, t, plinth)));
    for (let j = 1; j <= n; j++) { const top = z0 + ((zs - z0) * j) / n; parts.push(P(box(j === n ? '선반 (아치 밑)' : '선반', S.id, t + (j === n ? 0 : 1), j === n ? 0 : 10, top - t, W - 2 * t - (j === n ? 0 : 2), bd - (j === n ? 0 : 10), t, { eb: W - 2 * t }))); }
    const out = arc(R + ta, 36).reverse(); // 뒤판: 바깥 윤곽 (네모 + 아치)
    parts.push(D.poly('뒤판 (아치)', B5.id, [[0, 0], [W, 0], [W, zs], ...out.filter(([x]) => x > 0.5 && x < W - 0.5), [0, zs]].map(([x, z]) => [r1(x), r1(z)]), bd, B5.t));
    addHw(hw, '선반 다보', Math.max(0, n - 1) * 4);
    addHw(hw, '목공 본드 (휨합판 겹침)', Math.max(1, Math.ceil((k * D.arcLen({ pts: arc(R) }) * bd) / 2e6)));
    addHw(hw, '목공 피스·타카 핀', 1);
    addHw(hw, '벽 고정 철물 (넘어짐 막이)', 1);
    const gap = n ? (zs - z0) / n - t : zs - z0;
    return {
      parts, hw, cam: -0.5, chain: { x: [0, W], y: [0, Dp], z: uniq([0, zs, H]) },
      spec: [`판재: ${f.color ? `${S.name} · ${f.name}` : S.name}`, `아치: ${BD.name} ${k}겹`],
      info: [['아치', `안쪽 폭 ${r1(2 * a)} × 높이 ${r1(rise)} mm`, `${p.arch === 'low' ? '낮은 아치' : '반원'} · 반지름 ${r1(R)} · ${BD.name} ${k}겹 (${r1(ta)} mm)`], ['옆판 높이', `${r1(zs)} mm`, '아치가 시작하는 높이'], ['칸', n ? `${n}칸 + 반달 칸` : '통칸', n ? `칸 안쪽 높이 약 ${Math.round(gap)} mm · 깊이 ${r1(bd)} mm` : `깊이 ${r1(bd)} mm`]],
    };
  }

  /* ── 계단형 책장: 왼쪽에서 오른쪽으로 한 단씩 높아지는 칸 (dir 'left'면 왼쪽이 높게). 세로판은 바닥부터 그 칸 높이까지, 가로판은 세로판 사이 ── */
  function stairshelf(p) {
    const W = num(p.W, 1600, 600, 3000), H = num(p.H, 1600, 600, 2400), Dp = num(p.D, 300, 150, 600), n = int(p.cols, 4, 2, 8);
    const S = sheet(BOARDS.includes(p.mat) ? p.mat : 'ply18'), t = S.t, B5 = sheet('ply5'), back = p.back !== 'none', f = finish(p.fin), P = (q) => paint(q, f), left = p.dir === 'left';
    const cw = (W - (n + 1) * t) / n, u = (H - t) / n, bd = Dp - (back ? B5.t : 0), parts = [], hw = []; // 칸 안쪽 폭, 한 단의 높이(판 두께 하나 포함)
    if (cw < 150 || u - t < 150) return { parts, hw, info: [['치수', '확인', '칸이 너무 작습니다 — 폭·높이를 키우거나 칸 수를 줄여 주세요']] };
    const X = (x, w) => (left ? W - x - w : x);
    for (let c = 0; c <= n; c++) { const h = (Math.min(c, n - 1) + 1) * u + t; parts.push(P(box('세로판', S.id, X(c * (cw + t), t), 0, 0, t, bd, h, { eb: h }))); }
    let boards = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j <= i + 1; j++) { parts.push(P(box(j === 0 ? '지판' : j === i + 1 ? '천판 (단)' : '선반', S.id, X(t + i * (cw + t), cw), 0, j * u, cw, bd, t, { eb: cw }))); boards++; }
    if (back) for (let i = 0; i < n; i++) { const x0 = i * (cw + t), w = cw + t + (i === n - 1 ? t : 0); parts.push(box('뒤판', B5.id, X(x0, w), bd, 0, w, B5.t, (i + 1) * u + t)); }
    addHw(hw, '목공 피스 (판 고정)', boards * 4);
    addHw(hw, '목심·목공 본드', boards * 2);
    addHw(hw, '벽 고정 철물 (넘어짐 막이)', 2);
    return {
      parts, hw, cam: -0.5, chain: { x: uniq(Array.from({ length: n + 1 }, (_, c) => X(c * (cw + t), 0)).concat([0, W])), y: [0, Dp], z: uniq(Array.from({ length: n + 1 }, (_, j) => (j ? j * u + t : 0))) },
      spec: [`판재: ${f.color ? `${S.name} · ${f.name}` : S.name}`],
      info: [['칸', `${(n * (n + 1)) / 2}칸`, `안쪽 ${r1(cw)} × ${r1(u - t)} × ${r1(bd)} mm (폭 × 높이 × 깊이)`], ['단', `${n}단`, `한 단 ${r1(u)} mm씩 높아짐 · ${left ? '왼쪽' : '오른쪽'}이 높음`]],
    };
  }

  /* ── A자 선반: 양 끝에 A자 틀(앞다리·뒷다리가 위로 갈수록 가까워짐), 단마다 받침 가로대 위에 선반 — 아래 선반이 깊고 위로 갈수록 얕음 ── */
  function ashelf(p) {
    const W = num(p.W, 900, 400, 2000), H = num(p.H, 1500, 700, 2200), Dp = num(p.D, 500, 250, 900), n = int(p.levels, 4, 2, 7);
    const Lg = bar(LEGS.includes(p.leg) ? p.leg : 'wood45'), sw = Lg.sw, sh = Lg.sh, S = sheet(BOARDS.includes(p.mat) ? p.mat : 'ply18'), t = S.t, f = finish(p.fin);
    const topD = num(p.topD, 200, 2 * sh + 30, Math.max(2 * sh + 30, Dp - 80)), zt = H - t, lean = (Dp - topD) / 2, parts = [], hw = [];
    const yc = (z) => sh / 2 + (lean * z) / zt;                       // 앞다리 가운데 선의 깊이 (뒷다리는 Dp − yc)
    const half = (sh / 2) * Math.hypot(1, lean / zt);                 // 기운 다리를 수평으로 잘랐을 때의 반 폭
    [0, W - sw].forEach((x) => {
      const cx = x + sw / 2;
      parts.push(D.fitBar(brace('다리 (A자 틀)', Lg.id, [cx, yc(0), 0], [cx, yc(zt), zt]), 0, zt), D.fitBar(brace('다리 (A자 틀)', Lg.id, [cx, Dp - yc(0), 0], [cx, Dp - yc(zt), zt]), 0, zt));
      if (topD - 2 * sh > 20) parts.push(D.rail('가로대 (위)', Lg.id, 'y', x, yc(zt - sh / 2) + half, zt - sh, Dp - 2 * (yc(zt - sh / 2) + half)));
    });
    const z1 = num(p.low, 150, 60, 400), step = (zt - z1) / (n - 1), levels = [];
    for (let j = 0; j < n - 1; j++) { // 아래 단들: 받침 가로대 + 다리 사이에 끼는 선반
      const z = z1 + step * j, zr = z - sh / 2, y0 = yc(zr) + half, len = Dp - 2 * y0, yf = yc(z + t) + half + 1.5, dep = Dp - 2 * yf;
      if (len < 60 || dep < 80) continue;
      [0, W - sw].forEach((x) => parts.push(D.rail('가로대 (선반 받침)', Lg.id, 'y', x, y0, z - sh, len)));
      parts.push(paint(box('선반', S.id, 0, yf, z, W, dep, t, { eb: 2 * W }), f));
      levels.push([z, dep]);
    }
    parts.push(paint(box('윗선반', S.id, 0, lean - 15, zt, W, topD + 30, t, { eb: 2 * (W + topD + 30) }), f));
    addHw(hw, '목공 피스 (선반 고정)', levels.length * 4 + 4);
    addHw(hw, '볼트·너트 (A자 틀 조립)', (levels.length + 1) * 4);
    addHw(hw, Lg.metal ? '다리 캡 (바닥)' : '다리 굽 (펠트)', 4);
    const out = settle(parts);
    return {
      parts: out, hw, cam: -0.6, chain: { x: [0, W], y: [0, Dp], z: uniq([0, ...levels.map((l) => l[0]), zt, H]) },
      spec: [`틀: ${Lg.name}`, `선반: ${f.color ? `${S.name} · ${f.name}` : S.name}`],
      info: [['단', `${levels.length + 1}단`, `선반 깊이 ${levels.map((l) => Math.round(l[1])).concat([Math.round(topD + 30)]).join(' · ')} mm (아래부터)`], ['다리', '4개', `길이 ${r1(D.lenOf(out.find((q) => /^다리/.test(q.n))))} mm · 바닥에서 ${r1(Dp)} → 위 ${r1(topD)} mm로 모임 (끝을 각도에 맞춰 자름)`]],
    };
  }

  const FIN = { k: 'fin', label: '색', type: 'finish' };
  D.KINDS.archcase = {
    label: '아치 책장 (둥근 천판)', make: archcase,
    defaults: { W: 800, H: 1800, D: 300, shelves: 4, plinth: 60, arch: 'round', mat: 'ply18', fin: 'none' },
    presets: [['아치 책장 800', {}], ['아치 장식장 600 (화이트)', { W: 600, H: 1600, D: 280, shelves: 3, fin: 'white' }], ['낮은 아치 수납장 1000', { W: 1000, H: 1200, D: 350, shelves: 2, arch: 'low', mat: 'gls18' }]],
    fields: [
      { k: 'W', label: '폭', unit: 'mm' }, { k: 'H', label: '높이 (아치 꼭대기)', unit: 'mm' }, { k: 'D', label: '깊이', unit: 'mm' },
      { k: 'arch', label: '아치 모양', type: 'select', options: [['round', '반원'], ['low', '낮은 아치']] }, { k: 'shelves', label: '선반 (맨 위는 아치 밑)', unit: '장', int: true },
      { k: 'plinth', label: '걸레받이 높이', unit: 'mm' }, { k: 'mat', label: '판재', type: 'select', options: boardOpts() }, FIN,
    ],
  };
  D.KINDS.stairshelf = {
    label: '계단형 책장 (한 단씩 높아짐)', make: stairshelf,
    defaults: { W: 1600, H: 1600, D: 300, cols: 4, dir: 'right', back: 'ply5', mat: 'ply18', fin: 'none' },
    presets: [['계단형 책장 1600 (4단)', {}], ['계단형 수납장 1200 (3단 · 화이트)', { W: 1200, H: 1200, cols: 3, D: 350, fin: 'white' }], ['계단 밑 책장 2400 (6단 · 왼쪽이 높게)', { W: 2400, H: 2100, cols: 6, D: 300, dir: 'left', back: 'none' }]],
    fields: [
      { k: 'W', label: '폭', unit: 'mm' }, { k: 'H', label: '높이 (가장 높은 칸)', unit: 'mm' }, { k: 'D', label: '깊이', unit: 'mm' },
      { k: 'cols', label: '칸 수 (단 수)', unit: '단', int: true }, { k: 'dir', label: '높은 쪽', type: 'select', options: [['right', '오른쪽'], ['left', '왼쪽']] },
      { k: 'back', label: '뒤판', type: 'select', options: [['ply5', '합판 4.8T'], ['none', '없음 (뚫림)']] }, { k: 'mat', label: '판재', type: 'select', options: boardOpts() }, FIN,
    ],
  };
  D.KINDS.ashelf = {
    label: 'A자 선반 (양쪽 다리가 모임)', make: ashelf,
    defaults: { W: 900, H: 1500, D: 500, topD: 200, levels: 4, low: 150, leg: 'wood45', mat: 'ply18', fin: 'none' },
    presets: [['A자 선반 900 (4단)', {}], ['A자 화분대 600 (3단)', { W: 600, H: 1000, D: 450, topD: 180, levels: 3, low: 120 }], ['A자 진열대 1200 (5단 · 각파이프)', { W: 1200, H: 1800, D: 600, topD: 220, levels: 5, leg: 'sq30', mat: 'gls18' }]],
    fields: [
      { k: 'W', label: '폭', unit: 'mm' }, { k: 'H', label: '높이', unit: 'mm' }, { k: 'D', label: '바닥 깊이', unit: 'mm' }, { k: 'topD', label: '위 깊이 (다리가 모인 폭)', unit: 'mm' },
      { k: 'levels', label: '단 수 (윗선반 포함)', unit: '단', int: true }, { k: 'low', label: '맨 아래 단 높이', unit: 'mm' },
      { k: 'leg', label: '다리·가로대', type: 'select', options: legOpts() }, { k: 'mat', label: '선반 판', type: 'select', options: boardOpts() }, FIN,
    ],
  };
  D.KINDS.treeshelf = {
    label: '나무 모양 책장 (사선 선반)', make: treeshelf,
    defaults: { H: 1500, L: 420, S: 230, D: 220, W: 450, tiers: 5, angle: 45, alt: true, tw: 100, mat: 'ply18', fin: 'none' },
    presets: [['나무 책장 1500 (5단 엇갈림)', {}], ['낮은 나무 책장 850 (4단 한쪽)', { H: 850, L: 370, S: 200, tiers: 4, alt: false, W: 410, fin: 'walnut' }], ['키 큰 나무 책장 1900 (7단)', { H: 1900, tiers: 7, L: 450, S: 250, W: 500, mat: 'gls18' }]],
    fields: [
      { k: 'H', label: '높이', unit: 'mm' }, { k: 'tiers', label: '단 수', unit: '단', int: true }, { k: 'L', label: '긴 팔 길이', unit: 'mm' }, { k: 'S', label: '짧은 팔 길이 (0 없음)', unit: 'mm' },
      { k: 'angle', label: '팔 기울기', unit: '°' }, { k: 'D', label: '깊이', unit: 'mm' }, { k: 'W', label: '받침판 폭', unit: 'mm' }, { k: 'tw', label: '기둥판 폭', unit: 'mm' },
      { k: 'mat', label: '판재', type: 'select', options: boardOpts() }, FIN, { k: 'alt', label: '좌우 엇갈리게', type: 'check' },
    ],
  };
  D.KINDS.hexshelf = {
    label: '벌집 선반 (육각 칸)', make: hexshelf,
    defaults: { cols: 3, rows: 2, A: 320, D: 200, bottom: 900, mat: 'ply15', fin: 'none' },
    presets: [['벌집 선반 3 × 2', {}], ['벌집 선반 5 × 2 (넓게)', { cols: 5, rows: 2, A: 300 }], ['육각 선반 한 칸 450', { cols: 1, rows: 1, A: 450, D: 220, bottom: 1200, fin: 'oak' }]],
    fields: [
      { k: 'cols', label: '가로 칸', unit: '칸', int: true }, { k: 'rows', label: '세로 칸', unit: '칸', int: true }, { k: 'A', label: '칸 높이 (판 가운데에서)', unit: 'mm' },
      { k: 'D', label: '깊이', unit: 'mm' }, { k: 'bottom', label: '바닥에서', unit: 'mm' }, { k: 'mat', label: '판재', type: 'select', options: boardOpts() }, FIN,
    ],
  };
  D.KINDS.ladder = {
    label: '사다리 선반 (위로 갈수록 얕게)', make: ladder,
    defaults: { W: 800, H: 1800, D: 450, topD: 180, levels: 4, low: 120, style: 'panel', rail: 'wood45', mat: 'ply18', fin: 'none' },
    presets: [['사다리 선반 800 (사다리꼴 옆판)', {}], ['기대는 사다리 선반 600 (레일)', { W: 600, H: 1900, D: 420, topD: 170, levels: 5, style: 'rail', rail: 'wood45', low: 150 }], ['낮은 계단 선반 1200', { W: 1200, H: 900, D: 400, topD: 200, levels: 3, low: 80, fin: 'white' }]],
    fields: [
      { k: 'style', label: '모양', type: 'select', options: [['panel', '사다리꼴 옆판'], ['rail', '벽에 기대는 레일']], rebuild: true },
      { k: 'W', label: '폭', unit: 'mm' }, { k: 'H', label: '높이', unit: 'mm' }, { k: 'D', label: '아래 깊이', unit: 'mm' }, { k: 'topD', label: '위 깊이', unit: 'mm' },
      { k: 'levels', label: '단 수', unit: '단', int: true }, { k: 'low', label: '맨 아래 단 높이', unit: 'mm' },
      { k: 'mat', label: '판재', type: 'select', options: boardOpts() }, { k: 'rail', label: '레일', type: 'select', options: legOpts(), when: (q) => q.style === 'rail' }, FIN,
    ],
  };
  D.KINDS.seat = {
    label: '의자·벤치·스툴 (벌어진 다리)', make: seat,
    defaults: { type: 'stool', W: 340, D: 420, SH: 450, BH: 850, top: 'gls24', leg: 'wood45', splay: 8, taper: 70, legsN: 4, round: true, stretcher: true, tilt: 10, fin: 'none' },
    presets: [
      ['둥근 스툴 (다리 4개)', {}], ['둥근 스툴 (다리 3개)', { legsN: 3, W: 320, splay: 12 }], ['바 스툴 650', { SH: 650, W: 320, splay: 7, taper: 60 }],
      ['벤치 1200', { type: 'bench', W: 1200, D: 350, SH: 430, splay: 10, leg: 'wood45' }], ['의자 (기운 등받이)', { type: 'chair', W: 450, D: 420, SH: 450, BH: 850, splay: 6, tilt: 12 }],
      ['판재 의자 (옆판 프레임)', { type: 'ply', W: 450, D: 420, SH: 450, BH: 850, tilt: 10, top: 'ply18', side: 'ply18', lw: 60 }],
      ['판재 벤치 1100 (등받이)', { type: 'ply', W: 1100, D: 400, SH: 440, BH: 820, tilt: 12, top: 'gls24', side: 'gls24', lw: 70 }],
    ],
    fields: [
      { k: 'type', label: '종류', type: 'select', options: SEATS, rebuild: true },
      { k: 'W', label: '좌판 폭 (스툴은 지름)', unit: 'mm' }, { k: 'D', label: '좌판 깊이', unit: 'mm', when: (q) => q.type !== 'stool' || q.round === false }, { k: 'SH', label: '좌판 높이', unit: 'mm' },
      { k: 'BH', label: '등받이 위 끝 높이', unit: 'mm', when: (q) => q.type === 'chair' || q.type === 'ply' }, { k: 'tilt', label: '등받이 기울기', unit: '°', when: (q) => q.type === 'chair' || q.type === 'ply' },
      { k: 'top', label: '좌판', type: 'select', options: boardOpts() }, { k: 'leg', label: '다리', type: 'select', options: legOpts(), when: (q) => q.type !== 'ply' },
      { k: 'side', label: '옆판', type: 'select', options: boardOpts(), when: (q) => q.type === 'ply' }, { k: 'lw', label: '다리 폭 (옆판)', unit: 'mm', when: (q) => q.type === 'ply' },
      { k: 'splay', label: '다리 벌어짐', unit: '°', when: (q) => q.type !== 'ply' }, { k: 'taper', label: '다리 끝 굵기', unit: '%', when: (q) => q.type !== 'ply' },
      { k: 'legsN', label: '다리 수', type: 'select', options: [[4, '4개'], [3, '3개']], num: true, when: (q) => q.type === 'stool' }, FIN,
      { k: 'stretcher', label: '가로대 (발 받침)', type: 'check' },
    ],
  };
  D.shape = { slant, settle, legs, treeshelf, hexshelf, ladder, seat, plyChair, archcase, stairshelf, ashelf, BOARDS, LEGS };
})();
