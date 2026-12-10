/* 설계 모드 화면: 설계물 고르기·새로 만들기, 값 고치기(속성 칸), 부재표(집계 칸), 부재 고르기·끌기·그리기 도구, 3D 보기, 내 사물로 등록.
   설계물은 도면 요소(type 'design')라서 실행 취소·자동 저장·백업을 그대로 따른다. 지금 보는 설계물은 App.current.designId */
(function () {
  'use strict';
  const App = (window.App = window.App || {});
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const D = () => App.design, DD = () => App.designDraw;
  const fmt = (v) => DD().fmt(v);
  const isMode = () => App.modes.is('design');
  const cur = () => D().current();
  /** 설계 종류가 스스로 다루는 화면 (KINDS[종류].ui — 아트월: 구역·개구부를 눌러 고르고 끌기, design-art-ui.js). 없으면 null */
  const ext = (el) => (el && D().KINDS[el.kind] && D().KINDS[el.kind].ui) || null;
  const render = () => { if (App.plan) App.plan.requestRender(); renderQuick(); previewKick(); if (App.design3d) App.design3d.kick(); };
  const numIn = (v) => { const n = Number(String(v == null ? '' : v).replace(/[,\s]/g, '')); return Number.isFinite(n) ? n : NaN; };
  let sel = null;       // 고른 부재 id
  let formKey = '';     // 속성 칸을 통째로 다시 그릴지
  let pick = [];        // 함께 고른 부재 id들 (3.18): 둘 이상일 때만 씀. sel은 그중 마지막에 고른 것 (sel이 바뀌어 그 안에 없으면 풀림)
  let pickMode = false; // ‘함께 고르기’를 켬: 부재를 누르면 더하고 빼고, 빈 곳을 끌면 상자로 고름 (휴대폰은 막대의 단추·길게 누르기, PC는 Shift·Ctrl)
  const uid = () => `u${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

  /** 화면 맞춤: 위쪽 버튼 줄(보는 그림·설계물 막대) 높이를 다시 재고 맞춤 */
  function fit() {
    const st = document.getElementById('stageTop');
    if (st && App.plan && st.offsetHeight) App.plan.insets.top = App.ui.topInset ? App.ui.topInset() : st.offsetTop + st.offsetHeight;
    App.plan.fitToContent();
  }
  /* 맞춘 화면을 사용자가 손으로 확대·이동했는지: 맞춘 직후의 화면 값을 기억해 두고 견줌.
     그대로면 값이 바뀌거나 서랍을 여닫을 때 다시 맞추고, 손댔으면 그 화면을 지켜 줌 (확대해서 고치는 중에 화면이 튀지 않게) */
  let fitSig = '';
  const viewSig = () => { const v = App.plan && App.plan.view; return v ? `${v.ox.toFixed(1)}|${v.oy.toFixed(1)}|${v.scale.toFixed(6)}` : ''; };
  const autoFitted = () => !!fitSig && fitSig === viewSig();
  /* ── 설계물 다루기 ── */
  function setCurrent(id, doFit = true) {
    if (App.current.designId !== id) { App.current.designId = id; App.ui.emit('current'); }
    sel = null; pick = []; pickMode = false;
    formKey = '';
    syncBar();
    refreshPanes();
    previewSync();
    sync3d();
    if (doFit && isMode()) fit();
    render();
  }
  function add(kind, preset, name) {
    const names = new Set(D().all().map((e) => e.name));
    let nm = name || D().KINDS[kind].label.replace(/\s*\(.*$/, '');
    if (names.has(nm)) { let i = 2; while (names.has(`${nm} ${i}`)) i++; nm = `${nm} ${i}`; }
    const el = D().create(kind, preset, nm);
    App.doc.transact('새 설계', () => App.doc.add(el));
    if (App.current.designView && App.current.designView !== 'front') { App.current.designView = 'front'; } // 새 설계는 정면도부터
    setCurrent(el.id);
    return el;
  }
  /** 고른 부재가 지금 그림(정면·평면·측면)에서 차지하는 종이 위 네모 */
  function selRect() {
    const el = cur(), v = viewNow(), view = ORTHO.includes(v) ? v : v === 'all' ? 'front' : null;
    const ids = el && view ? picks(el) : [];
    const q = ids.length ? pickBox(el, ids) : el && sel && view ? D().build(el).parts.find((x) => x.id === sel) : null;
    if (!q) return null;
    const L = DD().layout(el), sp = DD().partSpan(q, view), p0 = DD().paperOf(L, view, sp.lo[0], sp.lo[1]), p1 = DD().paperOf(L, view, sp.hi[0], sp.hi[1]);
    return { minX: Math.min(p0.x, p1.x), maxX: Math.max(p0.x, p1.x), minY: Math.min(p0.y, p1.y), maxY: Math.max(p0.y, p1.y) };
  }
  /** 고친 뒤 화면 살피기.
      direct(부재를 끌거나 눌러서 직접 고침): 화면 배율은 절대 바꾸지 않음 — 확대해서 고치다 손을 떼도 그 화면 그대로.
        고친 부재가 화면에서 아주 벗어났을 때만 배율은 그대로 두고 옮겨서 보이게 (3.15: 예전에는 부재 가운데가 화면 밖이면 전체 맞춤이라 화면이 튀었음).
      'sheet'(휴대폰 서랍을 여닫음, 손으로 확대해 둔 화면): 배율은 그대로, 고른 부재의 가운데가 가려졌으면 옮겨서 보이게.
      그 밖(속성의 값을 바꿈): 도면이 화면 밖으로 나갔거나 너무 작아졌으면 다시 맞춤 */
  function keepInView(direct = false) {
    if (!isMode() || !cur() || !App.plan) return;
    if (App.design3d && App.design3d.active()) return; // 3D 작업 화면은 따로 맞춤
    const P = App.plan, i = P.insets || {}, b = DD().bounds();
    if (!b) return;
    // 보이는 칸 (위쪽 버튼 줄·서랍을 뺀 곳)
    const a = P.view.toWorld(i.left || 0, i.top || 0), z = P.view.toWorld(P.width - (i.right || 0), P.height - (i.bottom || 0));
    const bringIn = (r) => { const cx = (r.minX + r.maxX) / 2, cy = (r.minY + r.maxY) / 2; P.view.panBy(((a.x + z.x) / 2 - cx) * P.view.scale, ((a.y + z.y) / 2 - cy) * P.view.scale); P.requestRender(); };
    if (direct) {
      const r = selRect() || DD().viewRect(cur());
      if (!r) return;
      const gone = r.maxX < a.x || r.minX > z.x || r.maxY < a.y || r.minY > z.y, hid = direct === 'sheet' && ((r.minX + r.maxX) / 2 < a.x || (r.minX + r.maxX) / 2 > z.x || (r.minY + r.maxY) / 2 < a.y || (r.minY + r.maxY) / 2 > z.y);
      if (gone || hid) bringIn(r);
      return;
    }
    if (autoFitted()) { // 맞춘 그대로: 도면이 커져 넘치거나 훨씬 작아졌으면 다시 맞춤
      const eps = 3 / P.view.scale;
      const out = b.minX < a.x - eps || b.maxX > z.x + eps || b.minY < a.y - eps || b.maxY > z.y + eps;
      const small = b.maxX - b.minX < (z.x - a.x) * 0.45 && b.maxY - b.minY < (z.y - a.y) * 0.45;
      if (out || small) fit();
      return;
    }
    // 손으로 확대·이동한 화면: 그대로 둠. 그림이 화면에서 아주 사라졌을 때만 다시 맞춤
    const r = DD().viewRect(cur());
    if (r && (r.maxX < a.x || r.minX > z.x || r.maxY < a.y || r.minY > z.y)) fit();
  }
  let viewTimer = 0;
  const keepSoon = (direct = false) => { clearTimeout(viewTimer); viewTimer = setTimeout(() => keepInView(direct), 0); };
  /** 고치는 앞뒤로 같은 설계 좌표가 화면의 같은 자리에 있게 화면을 따라 옮김.
      (부재가 전체 범위 밖으로 나가면 그림의 기준점이 바뀌어 다른 부재들이 한꺼번에 밀려 보임 — 그 밀림을 없앰) */
  let anchor = null; // { id, view, x, y }: 지금 그림에서 설계 좌표 (0, 0)이 놓인 종이 자리
  function anchorNow() {
    const el = isMode() ? cur() : null, v = viewNow(), view = ORTHO.includes(v) ? v : v === 'all' ? 'front' : null;
    if (!el || !view || el.kind === 'model' || (App.design3d && App.design3d.active())) return null;
    const p = DD().toPaper(el, view, 0, 0);
    return { id: el.id, view, x: p.x, y: p.y };
  }
  /** 설계물이 바뀐 뒤(고치기·되돌리기·다시 하기): 그림의 기준점이 밀렸으면 화면을 그만큼 따라 옮겨, 화면에서는 아무것도 튀지 않게 */
  function holdAnchor() {
    const now = anchorNow(), P = App.plan;
    if (anchor && now && P && anchor.id === now.id && anchor.view === now.view) {
      const dx = (anchor.x - now.x) * P.view.scale, dy = (anchor.y - now.y) * P.view.scale;
      if (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01) { const auto = autoFitted(); P.view.panBy(dx, dy); if (auto) fitSig = viewSig(); P.requestRender(); }
    }
    anchor = now;
  }
  function steady(fn) {
    const out = fn();
    holdAnchor();
    return out;
  }
  /** 설계물을 고침. direct: 부재를 직접 고친 것(옮기기·늘이기·넣기·지우기) — 화면을 그대로 둠 */
  const patch = (el, label, p, direct = false) => {
    const run = () => App.doc.transact(label, () => App.doc.update(el.id, p));
    if (direct) steady(run); else run();
    keepSoon(direct);
  };
  function setParam(el, k, v) {
    patch(el, '설계 값 바꾸기', { p: { ...el.p, [k]: v } });
  }
  function remove(el) {
    App.doc.transact('설계 지우기', () => App.doc.remove(el.id));
    const left = D().all();
    setCurrent(left.length ? left[left.length - 1].id : null);
  }
  function duplicate(el) {
    const copy = D().create(el.kind, JSON.parse(JSON.stringify(el.p || {})), `${el.name} 복사`);
    copy.parts = JSON.parse(JSON.stringify(el.parts || []));
    if (Array.isArray(el.ms) && el.ms.length) copy.ms = JSON.parse(JSON.stringify(el.ms));
    if (el.objId) copy.objId = el.objId;
    App.doc.transact('설계 복제', () => App.doc.add(copy));
    setCurrent(copy.id);
  }
  /** 값으로 만든 부재를 하나씩 고칠 수 있게 풀어 놓음 (자유 설계로 바뀜) */
  function explode(el) {
    const B = D().build(el);
    const face = (v) => (v && v[0] > 0.5 ? 'r' : v && v[0] < -0.5 ? 'l' : v && v[1] > 0.5 ? 'b' : null);
    const parts = B.parts.filter((q) => q.role === 'panel' || q.role === 'bar' || q.role === 'slab' || (q.role === 'fix' && !q.hd) || (q.role === 'lite' && !q.halo)).map((q) => {
      const c = { id: uid(), s: q.s, n: q.n, m: q.m, ...(q.c ? { c: q.c, fin: q.fin || '' } : {}) };
      if (q.s === 'bar') Object.assign(c, { a: q.a.slice(), b: q.b.slice() }); else Object.assign(c, { x: q.x, y: q.y, z: q.z, w: q.w, d: q.d, h: q.h });
      if (q.s === 'poly' || q.s === 'arc') Object.assign(c, { pts: q.pts.map((p) => p.slice()), ...(q.s === 'arc' ? { t: q.t } : {}), ...(q.ax === 'x' || q.ax === 'z' ? { ax: q.ax } : {}), ...(q.pg ? { pg: true } : {}) }); // 곡선·다각형 부재
      if (q.s === 'rnd') Object.assign(c, { ax: q.ax, r: q.r, ...(q.full ? { full: true } : {}) });                 // 둥근 부재
      if (D().tilted(q)) Object.assign(c, { ra: q.ra, rd: q.rd });                                                   // 기울인 판
      if (D().rotated(q)) c.rm = q.rm.slice();                                                                       // 두 방향으로 돌린 것
      if (q.s === 'poly') { if (Array.isArray(q.rv)) c.rv = q.rv.slice(); if (Array.isArray(q.bw)) c.bw = q.bw.slice(); if (Array.isArray(q.hl)) c.hl = q.hl.map((h) => ({ ...h })); } // 둥근 모서리·휜 변·구멍
      if (q.s === 'bar' && q.tp > 0 && q.tp < 1) c.tp = q.tp;                                                        // 가늘어지는 막대
      if (q.nt) c.nt = q.nt;
      if (q.role === 'slab' || q.role === 'fix') Object.assign(c, { role: q.role, ...(q.mn ? { mn: q.mn } : {}), ...(q.gl ? { gl: true } : {}), ...(q.metal ? { metal: true } : {}) });
      if (q.eb > 0) c.eb = q.eb;
      if (q.role === 'lite') Object.assign(c, { role: 'lite', lt: q.lt, k: q.k, pf: q.pf, ...(q.run ? { run: q.run } : {}) });
      if (q.an && q.s !== 'bar') { // 3D에서 열리는 것은 풀어도 열리게
        const mo = face(q.an.t === 'door' ? q.an.out : q.an.v);
        if (q.an.t === 'door') c.mv = q.an.dir < 0 ? 'dl' : 'dr'; else { c.mv = q.front && q.role === 'panel' && !/^속서랍/.test(q.n) ? 'df' : 'dw'; c.mx = q.an.max; }
        if (mo) c.mo = mo;
      }
      return c;
    });
    const keepP = { ...(el.p && el.p.handle === 'none' ? { handle: 'none' } : {}), ...['ledType', 'ledK', 'ledProf'].reduce((t, k) => (el.p && el.p[k] ? { ...t, [k]: el.p[k] } : t), {}), ...(B.spec && B.spec.length ? { spec: B.spec.slice() } : {}), ...(typeof B.cam === 'number' ? { cam: B.cam } : {}) };
    patch(el, '부재로 풀기', { kind: 'free', p: keepP, parts });
    sel = null; formKey = '';
    refreshPanes();
  }
  const userParts = (el) => (Array.isArray(el.parts) ? el.parts : []);
  /* ── 함께 고르기 (3.18): 직접 넣은 부재 여러 개를 함께 옮기고·복제하고·지우고·뒤집고·자재를 바꿈 ── */
  /** 지금 함께 고른 부재 id들 — 둘 이상일 때만, 아니면 []. 없어진 부재(되돌리기 따위)는 빼고, 고른 부재(sel)가 다른 것으로 바뀌었으면 풂 */
  function picks(el = cur()) {
    if (pick.length < 2) return [];
    if (!el || !pick.includes(sel)) { pick = []; return []; }
    const has = new Set(userParts(el).map((q) => q.id)), ok = pick.filter((id) => has.has(id));
    if (ok.length !== pick.length) { pick = ok.length > 1 ? ok : []; if (!pick.includes(sel)) sel = ok[ok.length - 1] || null; }
    return pick.slice();
  }
  /** 고른 것 전부 (하나만 골랐으면 그것) */
  const pickedIds = (el = cur()) => { const p = picks(el); return p.length ? p : sel ? [sel] : []; };
  /* ── 묶음 (3.19): 같은 gp를 가진 직접 넣은 부재들은 한 덩어리 — 누르면 통째로 골라지고 끌면 함께 옮겨짐.
     같은 묶음을 한 번 더 누르면 그 부재 하나만 (묶음 안으로 들어감). 함께 고르기·상자로 고르기·맞추기도 묶음 단위 ── */
  const gpOf = (el, id) => { const q = el ? userParts(el).find((x) => x.id === id) : null; return q && typeof q.gp === 'string' && q.gp ? q.gp : null; };
  const membersOf = (el, gp) => (gp ? userParts(el).filter((x) => x.gp === gp).map((x) => x.id) : []);
  /** 이 부재가 든 덩어리: 묶음(둘 이상)이면 그 부재들 전부, 아니면 그것 하나 */
  const unitOf = (el, id) => { const m = membersOf(el, gpOf(el, id)); return m.length > 1 ? m : [id]; };
  /** 고른 것이 꼭 묶음 하나(그 전부)면 그 gp, 아니면 null */
  function pickGroup(el, ids) {
    if (!el || ids.length < 2) return null;
    const g = gpOf(el, ids[0]);
    return g && ids.every((id) => gpOf(el, id) === g) && membersOf(el, g).length === ids.length ? g : null;
  }
  /** 고른 것을 덩어리로 (맞추기·같은 간격): 같은 묶음끼리 한 덩어리. 덩어리가 하나뿐이면(묶음 하나만 골랐으면) 그 안의 부재 하나씩 */
  function unitsOf(el, ids) {
    const by = new Map();
    ids.forEach((id) => { const g = gpOf(el, id), k = g && ids.some((x) => x !== id && gpOf(el, x) === g) ? `g:${g}` : `p:${id}`; if (!by.has(k)) by.set(k, []); by.get(k).push(id); });
    const out = [...by.values()];
    return out.length > 1 ? out : ids.map((id) => [id]);
  }
  /** id를 맨 끝으로 (setPicks는 마지막 것을 고른 부재 sel로 삼음) */
  const lastAs = (ids, id) => [...ids.filter((x) => x !== id), id];
  const noGp = (q) => { const o = { ...q }; delete o.gp; return o; };
  /** 부재가 하나만 남은 묶음은 없앰 (지우기·빼기 뒤) */
  function normGroups(parts) {
    const n = new Map();
    parts.forEach((q) => { if (q.gp) n.set(q.gp, (n.get(q.gp) || 0) + 1); });
    return parts.some((q) => q.gp && n.get(q.gp) < 2) ? parts.map((q) => (q.gp && n.get(q.gp) < 2 ? noGp(q) : q)) : parts;
  }
  const newGp = () => `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  /** 복제한 부재들: 묶음마다 새 묶음 id (원래 묶음과 따로) */
  function regroup(list) {
    const map = new Map();
    return list.map((q) => { if (!q.gp) return q; if (!map.has(q.gp)) map.set(q.gp, newGp()); return { ...q, gp: map.get(q.gp) }; });
  }
  /* ── 잠금·숨김 (3.20): lock = 화면에서 눌러도 안 골라짐 (지나쳐 뒤 부재나 빈 곳 — 끌면 화면이 움직임) · hide = 화면 2D·3D에서 안 보임.
     PDF·DXF·부재표·재단 배치도에는 그대로 다 들어감. 직접 넣은 부재만, 묶음은 통째로. 풀기·보이기는 위쪽의 ‘잠금·숨김’ 단추 ── */
  const offLimits = (q) => !!(q && (q.lock || q.hide)); // 고를 수 없는 부재
  /** 편집 칸 위쪽의 한 줄: 숨기기 · 이것만 보기 · 잠그기 */
  const lhActs = () => `<div class="ds-lh-acts" role="group" aria-label="숨기기·잠그기"><button type="button" class="btn btn-sm" data-act="ds-lh-hide" title="화면에서 감추기 — PDF·부재표에는 그대로 (Ctrl+Shift+H)">숨기기</button><button type="button" class="btn btn-sm" data-act="ds-lh-iso" title="이것만 남기고 직접 넣은 다른 부재를 모두 숨기기">이것만 보기</button><button type="button" class="btn btn-sm" data-act="ds-lh-lock" title="눌러도 안 골라지게 — 끌면 화면이 움직임 (Ctrl+Shift+L)">잠그기</button></div>`;
  const lhCount = (el) => { let lock = 0, hide = 0; (el ? userParts(el) : []).forEach((q) => { if (q.lock) lock++; if (q.hide) hide++; }); return { lock, hide }; };
  const lhName = (el, ids) => (ids.length === 1 ? `‘${(userParts(el).find((q) => q.id === ids[0]) || {}).n || '부재'}’` : `부재 ${ids.length}개`);
  /** 을/를: 끝 글자에 받침이 있으면 ‘을’ (따옴표·괄호는 건너뜀, 한글이 아니면 ‘를’) */
  const eul = (w) => { const t = String(w).replace(/[’'"」)\]\s]+$/, ''), c = t.charCodeAt(t.length - 1); return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? '을' : '를'; };
  /** 고른 것을 잠그거나 숨김 (kind: 'lock' | 'hide') — 묶음은 통째로, 그다음엔 고르기를 풂 */
  function lockHide(kind) {
    const el = cur();
    if (!el || el.kind === 'model') return 0;
    const now = pickedIds(el), own = now.filter((id) => userParts(el).some((q) => q.id === id));
    if (!own.length) { App.ui.toast(now.length ? '값으로 만든 부재는 잠그거나 숨길 수 없습니다 — ‘부재로 풀기’ 한 뒤 하세요.' : `${kind === 'lock' ? '잠글' : '숨길'} 부재를 먼저 고르세요.`); return 0; }
    const ids = [...new Set(own.flatMap((id) => unitOf(el, id)))], set = new Set(ids), nm = lhName(el, ids);
    patch(el, `${nm} ${kind === 'lock' ? '잠그기' : '숨기기'}`, { parts: userParts(el).map((q) => (set.has(q.id) ? { ...q, [kind]: true } : q)) }, true);
    pick = []; sel = null; pickMode = false; vsel = null; hsel = null; formKey = ''; quickKey = ''; cell = null; cellKind = '';
    refreshPanes(); syncBar(); render();
    const c = lhCount(cur());
    App.ui.toast(kind === 'lock'
      ? `${nm}${eul(nm)} 잠갔습니다 — 이제 ${App.pointerTouch ? '눌러도 안 골라지고, 끌면 화면이 움직입니다' : '클릭해도 안 골라집니다'}. 위쪽 주황 단추에서 풉니다.`
      : `${nm}${eul(nm)} 숨겼습니다 — 위쪽 주황 단추에서 다시 보입니다. PDF·부재표에는 그대로 들어갑니다.`);
    return ids.length;
  }
  /** 이것만 보기: 고른 것(묶음은 통째로)만 남기고 직접 넣은 다른 부재를 모두 숨김 — 고른 것은 그대로 골라 둠 */
  function isolatePicked() {
    const el = cur();
    if (!el || el.kind === 'model') return 0;
    const own = pickedIds(el).filter((id) => userParts(el).some((q) => q.id === id));
    if (!own.length) { App.ui.toast('남길 부재를 먼저 고르세요 — 직접 넣은 부재만 숨길 수 있습니다.'); return 0; }
    const keep = new Set(own.flatMap((id) => unitOf(el, id))), off = userParts(el).filter((q) => !keep.has(q.id) && !q.hide).map((q) => q.id);
    if (!off.length) { App.ui.toast('숨길 다른 부재가 없습니다.'); return 0; }
    const set = new Set(off);
    patch(el, '이것만 보기', { parts: userParts(el).map((q) => (set.has(q.id) ? { ...q, hide: true } : q)) }, true);
    quickKey = ''; formKey = ''; refreshPanes(); syncBar(); render();
    App.ui.toast(`고른 것만 남기고 ${off.length}개를 숨겼습니다 — 위쪽 주황 단추에서 다시 보입니다.`);
    return off.length;
  }
  /** 잠금·숨김 풀기. what: 'lock' | 'hide' | 'all', ids: 이 부재들만 (묶음은 통째로) — 없으면 모두 */
  function lhRelease(what = 'all', ids = null) {
    const el = cur();
    if (!el || el.kind === 'model') return 0;
    const keys = what === 'all' ? ['lock', 'hide'] : [what], only = ids ? new Set(ids.flatMap((id) => unitOf(el, id))) : null;
    const hit = userParts(el).filter((q) => (!only || only.has(q.id)) && keys.some((k) => q[k]));
    if (!hit.length) return 0;
    const set = new Set(hit.map((q) => q.id));
    const label = what === 'lock' ? '잠금 풀기' : what === 'hide' ? '다시 보이기' : '잠금·숨김 모두 풀기';
    patch(el, label, { parts: userParts(el).map((q) => { if (!set.has(q.id)) return q; const o = { ...q }; keys.forEach((k) => delete o[k]); return o; }) }, true);
    quickKey = ''; formKey = ''; refreshPanes(); syncBar(); render();
    return hit.length;
  }
  let lockTipShown = false;
  /** 잠근 부재를 눌렀을 때 한 번: 왜 안 골라지는지 */
  function lockTip() {
    if (lockTipShown) return;
    lockTipShown = true;
    const n = lhCount(cur()).lock;
    App.ui.toast(App.pointerTouch ? `잠근 부재라 골라지지 않습니다 — 끌면 화면이 움직입니다. 위쪽 주황 단추를 눌러 풉니다.` : `잠근 부재라 골라지지 않습니다 — 위쪽 주황 단추에서 풉니다 (Ctrl+Shift+L).`);
  }
  /** 위쪽의 ‘잠금 N · 숨김 N’ 단추: 잠그거나 숨긴 부재가 있을 때만 */
  function syncLh() {
    const b = document.getElementById('btnDsLocks');
    if (!b) return;
    const el = isMode() ? cur() : null, c = lhCount(el && el.kind !== 'model' ? el : null), on = !!(c.lock || c.hide);
    let moved = false;
    if (b.hidden === on) { b.hidden = !on; moved = true; }
    const t = on ? [c.lock ? `잠금 ${c.lock}` : '', c.hide ? `숨김 ${c.hide}` : ''].filter(Boolean).join(' · ') : '';
    if (on && b.dataset.t !== t) { // 칸마다 아이콘·글·개수 (휴대폰은 글을 빼고 아이콘과 개수만)
      b.dataset.t = t; b.setAttribute('aria-label', `${t} — 눌러서 풀기·다시 보이기`); moved = true;
      b.querySelectorAll('[data-lhs]').forEach((g) => { const n = c[g.dataset.lhs] || 0; g.hidden = !n; g.querySelector('.ds-lh-n').textContent = String(n); });
    }
    // PC: 칩이 생기거나 길어지면 위쪽 버튼 줄이 길어짐 — 미리보기 창이 그 줄과 겹치지 않게 자리를 다시 잡음
    if (moved && isMode() && !(App.ui.mobile && App.ui.mobile.matches)) previewSync();
  }
  /** 잠금·숨김 창: 잠그거나 숨긴 부재(묶음은 한 줄) — 줄마다 풀기·보이기, 아래에 모두 풀기 */
  async function lhDialog() {
    const el0 = cur();
    if (!el0 || !lhCount(el0).lock && !lhCount(el0).hide) { App.ui.toast('잠그거나 숨긴 부재가 없습니다.'); return null; }
    const rows = () => {
      const el = cur(), seen = new Set(), out = [];
      userParts(el).filter(offLimits).forEach((q) => {
        if (seen.has(q.id)) return;
        const u = unitOf(el, q.id).filter((id) => userParts(el).some((x) => x.id === id && offLimits(x)));
        u.forEach((id) => seen.add(id));
        const qs = userParts(el).filter((x) => u.includes(x.id)), lk = qs.some((x) => x.lock), hd = qs.some((x) => x.hide);
        const sz = u.length > 1 ? `묶음 · 부재 ${u.length}개` : q.s === 'bar' ? `길이 ${fmt(D().lenOf(q))}` : `${fmt(q.w)} × ${fmt(q.d)} × ${fmt(q.h)}`;
        out.push(`<div class="ds-lh-row" data-ids="${esc(u.join(','))}">
            <span class="ds-lh-nm"><b>${esc(u.length > 1 ? `${q.n || '부재'} 외 ${u.length - 1}` : q.n || '부재')}</b><small>${esc(sz)} · ${[lk ? '잠금' : '', hd ? '숨김' : ''].filter(Boolean).join(' · ')}</small></span>
            ${lk ? '<button type="button" class="btn" data-lh="lock" title="잠금 풀기 — 다시 눌러 고를 수 있게">풀기</button>' : ''}
            ${hd ? '<button type="button" class="btn" data-lh="hide" title="화면에 다시 보이기">보이기</button>' : ''}
          </div>`);
      });
      return out.join('');
    };
    const r = await App.ui.dialog({
      title: '잠금·숨김',
      html: `<div class="ds-lh">
          <p class="props-meta">잠근 부재는 눌러도 안 골라지고 끌면 화면이 움직입니다. 숨긴 부재는 화면에서만 빠지고 PDF·부재표·재단에는 그대로 들어갑니다.</p>
          <div class="ds-lh-list" id="dsLhList">${rows()}</div>
        </div>`,
      actions: [{ id: 'all', label: '모두 풀기' }, { id: 'close', label: '닫기', primary: true }],
      onOpen(body) {
        body.addEventListener('click', (e) => {
          const b = e.target.closest('[data-lh]');
          if (!b) return;
          const row = b.closest('.ds-lh-row');
          lhRelease(b.dataset.lh, row.dataset.ids.split(','));
          const list = body.querySelector('#dsLhList'), html = rows();
          if (!html) { const c = document.querySelector('#dialogFoot [data-id="close"]'); if (c) c.click(); return; }
          list.innerHTML = html;
        });
      },
    });
    if (r.id === 'all') { const n = lhRelease('all'); if (n) App.ui.toast(`${n}개를 모두 풀었습니다 — 다시 보이고 고를 수 있습니다.`); return n; }
    return 0;
  }
  let lhPending = null; // 숨김·잠금 고르기 창에서 누른 것 (창이 닫힌 뒤에 함)
  /** 숨김·잠금 고르기 (함께 고른 것의 더보기): 숨기기 · 이것만 보기 · 잠그기 */
  async function lhChooser() {
    const el = cur(), own = el ? pickedIds(el).filter((id) => userParts(el).some((q) => q.id === id)) : [];
    if (!own.length) { App.ui.toast('숨기거나 잠글 부재를 먼저 고르세요.'); return null; }
    const ids = [...new Set(own.flatMap((id) => unitOf(el, id)))];
    const r = await App.ui.dialog({
      title: `숨김·잠금 — ${pickGroup(el, ids) ? '묶음' : '부재'} ${ids.length}개`,
      html: `<div class="ds-lh-pick">
          <button type="button" class="btn ds-lh-opt" data-id2="hide"><b>숨기기</b><small>화면에서 감춥니다 — 문짝·천판을 숨기고 속을 고칠 때. PDF·부재표에는 그대로</small></button>
          <button type="button" class="btn ds-lh-opt" data-id2="iso"><b>이것만 보기</b><small>고른 것만 남기고 직접 넣은 다른 부재를 모두 숨깁니다</small></button>
          <button type="button" class="btn ds-lh-opt" data-id2="lock"><b>잠그기</b><small>눌러도 안 골라지고 끌면 화면이 움직입니다 — 큰 판을 잘못 옮기지 않게</small></button>
        </div>`,
      actions: [{ id: 'close', label: '닫기' }],
      onOpen(body) {
        body.addEventListener('click', (e) => {
          const b = e.target.closest('[data-id2]');
          if (!b) return;
          lhPending = b.dataset.id2;
          const c = document.querySelector('#dialogFoot [data-id="close"]'); if (c) c.click();
        });
      },
    });
    const k = lhPending; lhPending = null;
    if (!r || !k) return null;
    return k === 'iso' ? isolatePicked() : lockHide(k);
  }
  /* ── 내 부품 (3.20): 고른 부재(묶음은 통째로)를 이름 붙여 이 기기에 모아 두고, 다른 설계에 그림을 보고 골라 넣음.
     파일(.json)로 내보내고 가져와 휴대폰↔PC로 옮김. PC는 Ctrl+C · Ctrl+X · Ctrl+V (다른 설계로도) ── */
  const MP_KEY = 'hjdm.myParts', CLIP_KEY = 'hjdm.clip', MP_MAX = 80, MP_PARTS = 400;
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (_) { return false; } };
  /** 고른 것 가운데 직접 넣은 부재 (묶음은 통째로) */
  const ownUnits = (el) => { const own = el ? pickedIds(el).filter((id) => userParts(el).some((q) => q.id === id)) : []; return [...new Set(own.flatMap((id) => unitOf(el, id)))]; };
  /** 저장·복사할 모양: 잠금·숨김 표시는 떼고, 가장 왼쪽·앞·아래 모서리가 (0, 0, 0)이 되게. lo: 원래 자리 */
  function packParts(el, ids) {
    const set = new Set(ids), sp = spanOfIds(el, ids);
    const list = userParts(el).filter((q) => set.has(q.id)).map((q) => { const c = JSON.parse(JSON.stringify(q)); delete c.lock; delete c.hide; return c; });
    if (!list.length || !sp) return null;
    const sh = sp.lo.map((v) => -v);
    return { parts: list.map((q) => ({ ...q, ...moved(q, sh) })), size: sp.hi.map((v, k) => r1(v - sp.lo[k])), lo: sp.lo.map(r1) };
  }
  /** 파일·붙여넣기로 들어온 부재: 부재로 읽히는 것만 · 400개까지 */
  const okParts = (a) => Array.isArray(a) && a.length > 0 && a.length <= MP_PARTS && a.every((q, i) => !!q && typeof q === 'object' && !Array.isArray(q) && !!D().cleanPart(q, i));
  const mpShape = (e) => !!e && typeof e === 'object' && typeof e.id === 'string' && typeof e.n === 'string' && Array.isArray(e.parts) && e.parts.length > 0 && e.parts.length <= MP_PARTS;
  function mpList() { try { const a = JSON.parse(lsGet(MP_KEY) || '[]'); return Array.isArray(a) ? a.filter(mpShape) : []; } catch (_) { return []; } }
  function mpStore(list) {
    if (lsSet(MP_KEY, JSON.stringify(list))) return true;
    App.ui.toast('이 기기의 저장 자리가 모자랍니다 — 안 쓰는 내 부품을 지우거나, 파일로 내보낸 뒤 지우세요.');
    return false;
  }
  const mpId = () => `mp${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  /** 같은 이름이 있으면 뒤에 (2), (3)… */
  const freeName = (list, n) => { const base = String(n || '').trim().slice(0, 30) || '내 부품'; if (!list.some((e) => e.n === base)) return base; for (let i = 2; i < 999; i++) { const t = `${base.slice(0, 25)} (${i})`; if (!list.some((e) => e.n === t)) return t; } return base; };
  const mpSize = (z) => (Array.isArray(z) ? z.map((v) => fmt(v)).join(' × ') : '');
  /** 내 부품 그림: 입체도(2D)를 캔버스에 작게 (3D를 못 쓰는 기기에서도) */
  function mpThumb(cv, parts, key = 'x') {
    if (!cv) return;
    const el = { id: `mp:${key}`, kind: 'free', name: '', p: {}, parts };
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth || cv.width, h = cv.clientHeight || cv.height;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    const ctx = cv.getContext('2d');
    try {
      const L = DD().layout(el), V = L.views.iso, k = Math.min((w - 12) / V.w, (h - 12) / V.h);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
      ctx.translate((w - V.w * k) / 2, (h - V.h * k) / 2); ctx.scale(k, k); ctx.translate(-V.x, -V.y);
      DD().drawSheet(ctx, el, { px: 1 / k, view: 'iso', dims: false, caption: false, doors: true });
    } catch (_) { /* 그림을 못 그려도 이름·크기로 고름 */ }
  }
  /** 부재들을 지금 설계에 넣음 (새 id, 묶음은 새 묶음). at: 놓을 자리(가장 왼쪽·앞·아래 모서리) — 없으면 지금 부재들 오른쪽 바닥에 200 띄워.
   *  asOne: 낱개 여럿을 한 묶음으로 (내 부품 넣기). 붙여넣기는 원래 모양 그대로 (낱개는 낱개로) */
  function insertParts(el, parts, label, at = null, asOne = true) {
    const made = regroup(parts.map((q) => { const c = JSON.parse(JSON.stringify(q)); delete c.lock; delete c.hide; return { ...c, id: uid() }; }));
    if (asOne && made.length > 1 && !made.some((q) => q.gp)) { const g = newGp(); made.forEach((q) => { q.gp = g; }); }
    let base = at;
    if (!base) {
      const B = D().build(el), sp = B.parts.length ? spanOfIds(el, B.parts.map((q) => q.id)) : null;
      base = sp ? [r1(sp.hi[0] + 200), r1(sp.lo[1]), 0] : [0, 0, 0];
    }
    const out = made.map((q) => ({ ...q, ...moved(q, base) }));
    patch(el, label, { parts: [...userParts(el), ...out] }, true);
    pickMode = false;
    if (out.length > 1) setPicks(out.map((q) => q.id)); else selectOne(out[0].id);
    setTimeout(() => { if (isMode() && !(App.design3d && App.design3d.active())) fit(); }, 0); // 넣은 것까지 한 화면에
    return out;
  }
  /** 고른 것을 내 부품에 저장 (이름을 물어봄) */
  async function mpSaveDialog() {
    const el = cur();
    if (!el || el.kind === 'model') return null;
    const ids = ownUnits(el);
    if (!ids.length) { App.ui.toast(pickedIds(el).length ? '값으로 만든 부재는 저장할 수 없습니다 — ‘부재로 풀기’ 한 뒤 고르세요.' : '저장할 부재를 먼저 고르세요.'); return null; }
    if (ids.length > MP_PARTS) { App.ui.toast(`한 번에 ${MP_PARTS}개까지 저장합니다.`); return null; }
    if (mpList().length >= MP_MAX) { App.ui.toast(`내 부품은 ${MP_MAX}개까지입니다 — 안 쓰는 것을 지우고 저장하세요.`); return null; }
    const pk = packParts(el, ids);
    if (!pk) return null;
    const first = userParts(el).find((q) => q.id === ids[0]) || {}, def = ids.length === 1 ? first.n || '부재' : `${first.n || '부재'} 외 ${ids.length - 1}개`;
    const r = await App.ui.dialog({
      title: '내 부품에 저장',
      html: `<div class="ds-mp-save">
          <canvas class="ds-mp-shot" id="dsMpShot" width="240" height="150" aria-hidden="true"></canvas>
          <div class="field"><label class="field-label" for="dsMpName">이름</label><div class="field-box"><input id="dsMpName" type="text" maxlength="30" value="${esc(def)}" autocomplete="off"></div></div>
          <p class="props-meta">${pickGroup(el, ids) ? '묶음' : '부재'} ${ids.length}개 · ${esc(mpSize(pk.size))} mm — 이 기기에 저장되어 다른 설계에서도 <b>＋ 넣기 → 내 부품</b>으로 넣습니다. 다른 기기로는 내 부품 창의 <b>파일로 내보내기</b>로 옮깁니다.</p>
        </div>`,
      actions: [{ id: 'cancel', label: '취소' }, { id: 'ok', label: '저장', primary: true }],
      onOpen(body) {
        mpThumb(body.querySelector('#dsMpShot'), pk.parts, 'save');
        const i = body.querySelector('#dsMpName');
        if (i && !(App.ui.mobile && App.ui.mobile.matches)) { i.focus(); i.select(); }
      },
    });
    if (!r || r.id !== 'ok') return null;
    const now = mpList(), inp = r.body && r.body.querySelector('#dsMpName');
    const item = { id: mpId(), n: freeName(now, inp ? inp.value : def), at: Date.now(), size: pk.size, parts: pk.parts };
    if (!mpStore([item, ...now])) return null;
    App.ui.toast(`‘${item.n}’${eul(item.n)} 내 부품에 저장했습니다 — 다른 설계에서 ＋ 넣기 → 내 부품.`);
    return item;
  }
  /** 내 부품 하나를 지금 설계에 넣음 */
  function mpInsert(id) {
    const el = cur(), e = mpList().find((x) => x.id === id);
    if (!el || el.kind === 'model' || !e) return null;
    if (!okParts(e.parts)) { App.ui.toast('이 내 부품은 읽을 수 없습니다 — 지우고 다시 저장하세요.'); return null; }
    const out = insertParts(el, e.parts, `‘${e.n}’ 넣기`);
    App.ui.toast(`‘${e.n}’${eul(e.n)} 넣었습니다 — ${App.pointerTouch ? '끌어서' : '끌거나 화살표 글쇠로'} 자리를 잡으세요.`);
    return out;
  }
  /** 파일로 내보내기 (모두) */
  function mpExport() {
    const list = mpList();
    if (!list.length) { App.ui.toast('내보낼 내 부품이 없습니다.'); return null; }
    const name = `내부품-${App.exporter.stamp()}.json`;
    const how = App.exporter.download(name, JSON.stringify({ type: 'hjdm-myparts', v: 1, at: Date.now(), items: list }), 'application/json');
    App.exporter.saved(how, `‘${name}’을 저장했습니다 — 다른 기기의 내 부품 창에서 ‘파일 가져오기’로 넣습니다.`);
    return name;
  }
  /** 가져오기: 내보낸 파일의 글을 읽어 합침 (같은 것은 건너뜀, 이름이 겹치면 (2)…) — 돌려주는 값: 더한 개수 */
  function mpMerge(text) {
    let data = null;
    try { data = JSON.parse(text); } catch (_) { data = null; }
    const items = data && data.type === 'hjdm-myparts' && Array.isArray(data.items) ? data.items : null;
    if (!items) { App.ui.toast('내 부품 파일이 아닙니다 — 이 앱의 ‘파일로 내보내기’로 만든 .json 파일을 고르세요.'); return 0; }
    const list = mpList(), sig = (e) => JSON.stringify(e.parts);
    let add = 0, same = 0, bad = 0, full = 0;
    items.forEach((e) => {
      if (!mpShape(e) || !okParts(e.parts)) { bad++; return; }
      if (list.some((x) => sig(x) === sig(e))) { same++; return; }
      if (list.length >= MP_MAX) { full++; return; }
      const n = freeName(list, e.n), z = Array.isArray(e.size) && e.size.length === 3 ? e.size.map((v) => r1(+v || 0)) : [0, 0, 0];
      list.push({ id: list.some((x) => x.id === e.id) || !/^[\w-]{1,40}$/.test(e.id) ? mpId() : e.id, n, at: Number.isFinite(+e.at) ? +e.at : Date.now(), size: z, parts: e.parts });
      add++;
    });
    if (add && !mpStore(list)) return 0;
    const more = [same ? `이미 있는 ${same}개는 건너뜀` : '', bad ? `읽을 수 없는 ${bad}개는 뺌` : '', full ? `${MP_MAX}개가 넘어 ${full}개는 못 넣음` : ''].filter(Boolean).join(' · ');
    App.ui.toast(add ? `내 부품 ${add}개를 가져왔습니다${more ? ` (${more})` : ''}.` : `가져온 것이 없습니다${more ? ` — ${more}` : ''}.`);
    return add;
  }
  function mpImport() {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file'; input.hidden = true; input.accept = '.json,application/json'; input.id = 'dsMpFile';
      const old = document.getElementById('dsMpFile');
      if (old) old.remove();
      document.body.appendChild(input);
      let done = false;
      const finish = (v) => { if (done) return; done = true; input.remove(); resolve(v); };
      input.onchange = () => {
        const f = input.files && input.files[0];
        if (!f) return finish(0);
        if (f.size > 8 * 1024 * 1024) { App.ui.toast('파일이 너무 큽니다.'); return finish(0); }
        const rd = new FileReader();
        rd.onload = () => finish(mpMerge(String(rd.result || '')));
        rd.onerror = () => { App.ui.toast('파일을 읽지 못했습니다.'); finish(0); };
        rd.readAsText(f);
      };
      input.oncancel = () => finish(0);
      input.click();
    });
  }
  /** 내 부품 창: 그림을 누르면 지금 설계에 넣음 · 이름 고치기·지우기 · 파일로 내보내기·가져오기 */
  let mpPending = null;
  async function mpDialog() {
    const el0 = cur();
    if (!el0 || el0.kind === 'model') { App.ui.toast('설계물을 먼저 만드세요 — 내 부품은 설계물 안에 넣습니다.'); return null; }
    mpPending = null;
    const card = (e) => `<div class="ds-mp-card" data-mp="${esc(e.id)}">
        <button type="button" class="ds-mp-pick" data-mpi="${esc(e.id)}" title="‘${esc(e.n)}’ 넣기"><canvas class="ds-mp-thumb" width="160" height="110" aria-hidden="true"></canvas><b class="ds-mp-n">${esc(e.n)}</b><small>${esc(mpSize(e.size))} · ${e.parts.length}개</small></button>
        <div class="ds-mp-edit"><input type="text" class="ds-mp-in" maxlength="30" value="${esc(e.n)}" aria-label="‘${esc(e.n)}’ 이름"><button type="button" class="btn btn-sm btn-danger" data-mpdel="${esc(e.id)}">지우기</button></div>
      </div>`;
    const empty = '<p class="ds-mp-empty">아직 저장한 것이 없습니다. 부재(서랍 한 벌 같은 묶음도)를 고르고 <b>편집 → 내 부품에 저장</b>을 누르면 여기 모입니다 — 여럿을 골랐으면 더보기의 <b>부품 저장</b>. 다른 기기에서 내보낸 파일은 아래 <b>파일 가져오기</b>로 넣습니다.</p>';
    const paint = (body) => {
      const list = mpList(), box = body.querySelector('.ds-mp-list');
      box.innerHTML = list.length ? `<div class="ds-mp-grid">${list.map(card).join('')}</div>` : empty;
      list.forEach((e) => { const c = box.querySelector(`[data-mp="${e.id}"] canvas`); if (c) mpThumb(c, e.parts, e.id); });
      const n = body.querySelector('.ds-mp-count');
      if (n) n.textContent = list.length ? `${list.length}개 · ${MP_MAX}개까지` : '';
      body.querySelector('[data-mpt="edit"]').hidden = !list.length;
      body.querySelector('[data-mpt="export"]').hidden = !list.length;
      if (!list.length) body.querySelector('.ds-mp').classList.remove('is-edit');
    };
    const r = await App.ui.dialog({
      title: '내 부품',
      html: `<div class="ds-mp">
          <div class="ds-mp-head"><span class="ds-mp-count"></span><span class="ds-mp-hint">그림을 누르면 지금 설계에 넣습니다</span></div>
          <div class="ds-mp-list"></div>
          <div class="btn-row ds-mp-tools">
            <button type="button" class="btn btn-sm" data-mpt="edit" aria-pressed="false">이름 고치기·지우기</button>
            <button type="button" class="btn btn-sm" data-mpt="export">파일로 내보내기</button>
            <button type="button" class="btn btn-sm" data-mpt="import">파일 가져오기</button>
          </div>
        </div>`,
      actions: [{ id: 'close', label: '닫기', primary: true }],
      onOpen(body) {
        const root = body.querySelector('.ds-mp');
        paint(body);
        body.addEventListener('click', async (ev) => {
          const pickB = ev.target.closest('[data-mpi]');
          if (pickB && !root.classList.contains('is-edit')) {
            mpPending = pickB.dataset.mpi;
            const c = document.querySelector('#dialogFoot [data-id="close"]'); if (c) c.click();
            return;
          }
          const del = ev.target.closest('[data-mpdel]');
          if (del) {
            if (del.dataset.armed !== '1') { del.dataset.armed = '1'; del.textContent = '정말 지우기'; return; }
            const id = del.dataset.mpdel, rest = mpList().filter((x) => x.id !== id);
            if (mpStore(rest)) { const cd = del.closest('.ds-mp-card'); if (cd) cd.remove(); if (!rest.length) paint(body); else { const n = body.querySelector('.ds-mp-count'); if (n) n.textContent = `${rest.length}개 · ${MP_MAX}개까지`; } }
            return;
          }
          const t = ev.target.closest('[data-mpt]');
          if (!t) return;
          if (t.dataset.mpt === 'edit') { const on = !root.classList.contains('is-edit'); root.classList.toggle('is-edit', on); t.setAttribute('aria-pressed', String(on)); t.textContent = on ? '다 고침' : '이름 고치기·지우기'; }
          else if (t.dataset.mpt === 'export') mpExport();
          else if (t.dataset.mpt === 'import') { if (await mpImport()) paint(body); }
        });
        body.addEventListener('change', (ev) => {
          const inp = ev.target.closest('.ds-mp-in');
          if (!inp) return;
          const cd = inp.closest('[data-mp]'), id = cd && cd.dataset.mp, list = mpList(), e = list.find((x) => x.id === id);
          if (!e) return;
          const n = freeName(list.filter((x) => x.id !== id), inp.value);
          if (n === e.n) { inp.value = n; return; }
          e.n = n;
          if (mpStore(list)) { inp.value = n; const b = cd.querySelector('.ds-mp-n'); if (b) b.textContent = n; }
        });
      },
    });
    const id = mpPending; mpPending = null;
    if (!r || !id) return null;
    return mpInsert(id);
  }
  /** PC 복사·잘라내기 (Ctrl+C · Ctrl+X): 이 기기 안의 다른 설계로도 붙여 넣음 */
  let pasteAt = 0; const pasteN = new Map(); // 지금 복사한 것을 설계마다 몇 번 붙였는지
  function copyParts(cut = false) {
    const el = cur();
    if (!el || el.kind === 'model') return 0;
    const ids = ownUnits(el);
    if (!ids.length) { App.ui.toast(pickedIds(el).length ? '값으로 만든 부재는 복사할 수 없습니다 — ‘부재로 풀기’ 한 뒤 고르세요.' : `${cut ? '잘라 낼' : '복사할'} 부재를 먼저 고르세요.`); return 0; }
    const pk = packParts(el, ids), nm = lhName(el, ids);
    if (!pk || !lsSet(CLIP_KEY, JSON.stringify({ at: Date.now(), src: el.id, cut: !!cut, lo: pk.lo, size: pk.size, parts: pk.parts }))) { App.ui.toast('복사하지 못했습니다 — 이 기기의 저장 자리를 확인하세요.'); return 0; }
    pasteAt = 0;
    if (cut) {
      const set = new Set(ids);
      patch(el, `${nm} 잘라내기`, { parts: normGroups(userParts(el).filter((q) => !set.has(q.id))) }, true);
      pick = []; sel = null; pickMode = false; vsel = null; hsel = null; formKey = ''; quickKey = '';
      refreshPanes(); render();
    }
    App.ui.toast(`${nm}${eul(nm)} ${cut ? '잘라 냈습니다' : '복사했습니다'} — Ctrl+V로 붙여 넣습니다 (다른 설계에도).`);
    return ids.length;
  }
  /** 붙여넣기 (Ctrl+V): 다른 설계면 처음엔 같은 자리, 복사한 설계면 복제처럼 옆·위로 — 붙일 때마다 한 칸씩 더 (잘라 낸 것은 처음엔 제자리) */
  function pasteParts() {
    const el = cur();
    if (!el || el.kind === 'model') return null;
    let c = null;
    try { c = JSON.parse(lsGet(CLIP_KEY) || 'null'); } catch (_) { c = null; }
    if (!c || !Array.isArray(c.lo) || !okParts(c.parts)) { App.ui.toast('붙여 넣을 부재가 없습니다 — 부재를 고르고 Ctrl+C로 복사하세요.'); return null; }
    if (pasteAt !== c.at) { pasteAt = c.at; pasteN.clear(); }
    const n0 = (pasteN.get(el.id) || 0) + 1;
    pasteN.set(el.id, n0);
    const at = [0, 1, 2].map((i) => r1(+c.lo[i] || 0)), k = c.src === el.id && !c.cut ? n0 : n0 - 1;
    if (k > 0 && Array.isArray(c.size)) {
      const { ha, hs, va, vs } = axesOf(viewNow()), w = +c.size[ha] || 0, h = +c.size[va] || 0;
      if (w <= h) at[ha] = r1(at[ha] + (w + 50) * (hs || 1) * k); else at[va] = r1(at[va] + (h + 250) * (vs || 1) * k);
    }
    const n = c.parts.length === 1 ? `‘${String(c.parts[0].n || '부재').slice(0, 30)}’` : `부재 ${c.parts.length}개`;
    return insertParts(el, c.parts, `${n} 붙여넣기`, at, false);
  }
  let groupTipShown = false, drillTipShown = false;
  /** 그냥 누름 (2D·3D 공통): 묶인 부재면 묶음 전체를 — 이미 그 묶음 안의 부재 하나를 골라 들어가 있으면 그 부재만 */
  function tapPart(id) {
    const el = cur();
    if (!el || id == null) return selectOne(null);
    const u = unitOf(el, id), inside = !!sel && !picks(el).length && u.includes(sel);
    if (u.length > 1 && !inside) { setPicks(lastAs(u, id)); groupTip(); return id; }
    return selectOne(id);
  }
  /** 부재 하나만 고름 (함께 고른 것은 풂). 잠그거나 숨긴 부재는 못 고름 (3.20) */
  function selectOne(id) {
    const el = cur();
    if (id != null && el && offLimits(userParts(el).find((q) => q.id === id))) id = null;
    pick = []; sel = id; formKey = ''; quickKey = ''; refreshPanes(); render(); return id;
  }
  /** 함께 고른 것 가운데 하나를 그냥 누름: 그 부재가 든 묶음으로, 지금 고른 것이 바로 그 묶음이면 그 부재 하나만 */
  function reducePick(id) {
    const el = cur();
    if (!el) return 0;
    const u = unitOf(el, id), now = picks(el), same = u.length === now.length && u.every((x) => now.includes(x));
    if (u.length > 1 && !same) { const n = setPicks(lastAs(u, id)); groupTip(); return n; }
    const n = setPicks([id]);
    if (u.length > 1 && !drillTipShown) { drillTipShown = true; App.ui.toast('묶음 안의 부재 하나를 골랐습니다 — 이것만 옮기고 고칩니다. 빈 곳을 누르면 풀립니다.'); }
    return n;
  }
  function groupTip() {
    if (groupTipShown) return;
    groupTipShown = true;
    App.ui.toast(App.pointerTouch ? '묶음을 골랐습니다 — 끌면 통째로 옮겨집니다. 한 번 더 누르면 그 부재 하나만 고릅니다.' : '묶음을 골랐습니다 — 끌면 통째로 옮겨집니다. 한 번 더 클릭하면 그 부재 하나만 고릅니다 (묶음 풀기 Ctrl+Shift+G).');
  }
  /** 고른 것을 통째로 바꿈: 둘 이상이면 함께 고르기, 하나면 보통 고르기, 없으면 풂 (직접 넣은 부재만) */
  function setPicks(ids) {
    const el = cur(), has = new Set(el ? userParts(el).filter((q) => !offLimits(q)).map((q) => q.id) : []), ok = [...new Set(ids)].filter((id) => has.has(id)); // 잠그거나 숨긴 부재는 빼고 (3.20)
    pick = ok.length > 1 ? ok : [];
    sel = ok.length ? ok[ok.length - 1] : null;
    if (!ok.length) pickMode = false;
    vsel = null; hsel = null; formKey = ''; quickKey = ''; cell = null; cellKind = '';
    refreshPanes(); render();
    return ok.length;
  }
  /** 부재 하나를 함께 고른 것에 더하거나 뺌 */
  function togglePick(id) {
    const el = cur();
    if (!el || !userParts(el).some((q) => q.id === id)) { App.ui.toast('값으로 만든 부재는 함께 고를 수 없습니다 — ‘부재로 풀기’ 한 뒤 고르세요.'); return 0; }
    const now = pickedIds(el).filter((x) => userParts(el).some((q) => q.id === x)), u = unitOf(el, id); // 묶음이면 통째로 (3.19)
    return setPicks(now.includes(id) ? now.filter((x) => !u.includes(x)) : lastAs([...now.filter((x) => !u.includes(x)), ...u], id));
  }
  /** 직접 넣은 부재를 모두 고름 (Ctrl+A) */
  function pickAll() {
    const el = cur();
    if (!el || el.kind === 'model') return 0;
    const ids = userParts(el).filter((q) => !offLimits(q)).map((q) => q.id); // 잠그거나 숨긴 부재는 빼고 (3.20)
    if (!ids.length) { App.ui.toast(userParts(el).length ? '모두 잠겼거나 숨겨져 있습니다 — 위쪽 주황 단추에서 푸세요.' : '직접 넣은 부재가 없습니다 — 값으로 만든 설계는 ‘부재로 풀기’ 한 뒤 고르세요.'); return 0; }
    return setPicks(ids);
  }
  /** 부재들이 차지하는 범위 { lo: [x, y, z], hi } (없으면 null) */
  function spanOfIds(el, ids) {
    const set = new Set(ids), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    D().build(el).parts.forEach((q) => { if (!set.has(q.id) || q.halo) return; D().corners(q).forEach((p) => { for (let k = 0; k < 3; k++) { if (p[k] < lo[k]) lo[k] = p[k]; if (p[k] > hi[k]) hi[k] = p[k]; } }); });
    return lo[0] <= hi[0] ? { lo, hi } : null;
  }
  /** 함께 고른 범위를 상자 하나처럼 (치수·화살표·화면 맞춤에 씀): id '@pick' */
  const pickBox = (el, ids) => { const s = spanOfIds(el, ids); return s ? { id: '@pick', s: 'box', x: s.lo[0], y: s.lo[1], z: s.lo[2], w: r1(s.hi[0] - s.lo[0]), d: r1(s.hi[1] - s.lo[1]), h: r1(s.hi[2] - s.lo[2]) } : null; };
  /** 함께 고른 부재들을 sh만큼 (한 번의 실행 취소로) */
  function moveParts(el, ids, sh, label = '함께 옮기기') {
    if (!sh.some((v) => v)) return false;
    const set = new Set(ids);
    patch(el, label, { parts: userParts(el).map((q) => (set.has(q.id) ? { ...q, ...moved(q, sh) } : q)) }, true);
    return true;
  }
  /** 함께 고른 것을 그 둘레의 가운데를 거울로 뒤집음 — 지금 그림의 좌우('h')·위아래('v'). 부재마다 모양도 뒤집고(구멍·휜 변까지) 자리도 거울 자리로 */
  function flipPicked(dir) {
    const el = cur(), ids = el ? picks(el) : [];
    if (!ids.length) return false;
    const v = viewNow(), view = ORTHO.includes(v) ? v : 'front', AXV = { front: [0, 2], top: [0, 1], side: [1, 2] }[view], k = dir === 'v' ? AXV[1] : AXV[0];
    const sp = spanOfIds(el, ids), c = (sp.lo[k] + sp.hi[k]) / 2, set = new Set(ids), VK = [['front', 'h'], ['side', 'h'], ['front', 'v']][k];
    let odd = 0;
    const parts = userParts(el).map((q) => {
      if (!set.has(q.id)) return q;
      let f = D().flipBy(q, VK[0], VK[1]);
      if (f === null) { odd++; f = {}; } // 뒤집을 수 없는 모양(두 방향으로 돌린 다각형 따위): 자리만 거울 자리로
      const q2 = { ...q, ...f }, cc = D().corners(q2), lo = Math.min(...cc.map((p) => p[k])), hi = Math.max(...cc.map((p) => p[k]));
      const sh = [0, 0, 0]; sh[k] = r1(2 * c - (lo + hi));
      const out = { ...q2, ...moved(q2, sh) };
      Object.keys(out).forEach((key) => { if (out[key] === undefined) delete out[key]; });
      return out;
    });
    patch(el, dir === 'v' ? '함께 위아래 뒤집기' : '함께 좌우 뒤집기', { parts }, true);
    formKey = ''; quickKey = ''; refreshPanes(); render();
    if (odd) App.ui.toast(`${odd}개는 모양은 그대로 두고 자리만 뒤집었습니다 (두 방향으로 돌린 것).`);
    return true;
  }
  /** 묶기 (3.19): 함께 고른 것을 한 묶음으로 — 이미 묶인 것도 새 묶음에 합침 (일부만 골랐으면 고른 것만 옮겨 옴) */
  function groupPicked() {
    const el = cur(), ids = el ? picks(el) : [];
    if (ids.length < 2) { App.ui.toast('묶을 부재를 둘 이상 함께 고르세요.'); return null; }
    if (pickGroup(el, ids)) { App.ui.toast('이미 한 묶음입니다.'); return null; }
    const gp = newGp(), set = new Set(ids);
    patch(el, `부재 ${ids.length}개 묶기`, { parts: normGroups(userParts(el).map((q) => (set.has(q.id) ? { ...q, gp } : q))) }, true);
    formKey = ''; quickKey = ''; refreshPanes(); render();
    App.ui.toast(App.pointerTouch ? `${ids.length}개를 한 묶음으로 묶었습니다 — 이제 하나만 눌러도 묶음 전체가 골라지고, 한 번 더 누르면 그 부재 하나만.` : `${ids.length}개를 한 묶음으로 묶었습니다 — 하나만 클릭해도 묶음 전체가, 한 번 더 클릭하면 그 부재 하나만 골라집니다.`);
    return gp;
  }
  /** 묶음 풀기 (3.19): 고른 것에 든 묶음을 모두 풂 (부재들은 함께 고른 채로) */
  function ungroupPicked() {
    const el = cur(), ids = el ? pickedIds(el) : [];
    const gps = new Set(ids.map((id) => gpOf(el, id)).filter(Boolean));
    if (!gps.size) { App.ui.toast('묶인 부재가 없습니다.'); return null; }
    patch(el, '묶음 풀기', { parts: userParts(el).map((q) => (q.gp && gps.has(q.gp) ? noGp(q) : q)) }, true);
    formKey = ''; quickKey = ''; refreshPanes(); render();
    App.ui.toast('묶음을 풀었습니다 — 이제 부재를 하나씩 고릅니다.');
    return gps.size;
  }
  /** 고른 부재 하나를 그 묶음에서 뺌 (3.19) — 하나만 남는 묶음은 없어짐 */
  function leaveGroup() {
    const el = cur();
    if (!el || !sel || !gpOf(el, sel)) return null;
    patch(el, '묶음에서 빼기', { parts: normGroups(userParts(el).map((q) => (q.id === sel ? noGp(q) : q))) }, true);
    formKey = ''; quickKey = ''; refreshPanes(); render();
    return true;
  }
  /* ── 맞추기 · 같은 간격 (3.19): 함께 고른 것을 지금 그림의 가로(h)·세로(v)·깊이(d)로. 묶음은 한 덩어리로 움직임 ── */
  const SIDE_W = [['왼쪽', '오른쪽'], ['앞', '뒤'], ['아래', '위']]; // 축마다 [작은 쪽, 큰 쪽]
  /** 그림의 방향 → 설계 축 k와 화면 쪽 부호 (가로: 오른쪽이 +, 세로: 위가 +, 깊이: 보는 사람 쪽이 +) */
  const dirAxis = (dir, A = axesOf(viewNow())) => (dir === 'h' ? { k: A.ha, sg: A.hs || 1 } : dir === 'v' ? { k: A.va, sg: A.vs || 1 } : { k: A.ta, sg: A.toward || 1 });
  /** 맞출 쪽 이름: s는 화면 쪽 (−1 왼쪽·아래·먼 쪽, 0 가운데, 1 오른쪽·위·보는 쪽) */
  const sideName = (dir, s, A) => { if (!s) return '가운데'; const { k, sg } = dirAxis(dir, A); return SIDE_W[k][s * sg > 0 ? 1 : 0]; };
  /** 덩어리들을 축 k에서 얼마씩 옮길지(Map id → mm)로 한 번에 */
  function shiftUnits(el, k, moves, label) {
    const sh = new Map();
    moves.forEach(([ids, d]) => { if (Math.abs(d) > 0.05) ids.forEach((id) => sh.set(id, r1(d))); });
    if (!sh.size) return 0;
    patch(el, label, { parts: userParts(el).map((q) => { if (!sh.has(q.id)) return q; const v = [0, 0, 0]; v[k] = sh.get(q.id); return { ...q, ...moved(q, v) }; }) }, true);
    formKey = ''; quickKey = ''; refreshPanes(); render();
    return sh.size;
  }
  /** 맞추기: 덩어리마다 끝(또는 가운데)을 고른 것 전체의 그 끝(가운데)에 */
  function alignPicked(dir, s) {
    const el = cur(), ids = el ? picks(el) : [];
    if (!ids.length) { App.ui.toast('맞출 부재를 둘 이상 함께 고르세요.'); return null; }
    const A = axesOf(viewNow()), { k, sg } = dirAxis(dir, A), side = s * sg;
    const us = unitsOf(el, ids).map((u) => ({ ids: u, sp: spanOfIds(el, u) })).filter((u) => u.sp);
    if (us.length < 2) return null;
    const lo = Math.min(...us.map((u) => u.sp.lo[k])), hi = Math.max(...us.map((u) => u.sp.hi[k])), mid = (lo + hi) / 2;
    const name = sideName(dir, s, A);
    const n = shiftUnits(el, k, us.map((u) => [u.ids, side < 0 ? lo - u.sp.lo[k] : side > 0 ? hi - u.sp.hi[k] : mid - (u.sp.lo[k] + u.sp.hi[k]) / 2]), `${name} 맞추기`);
    App.ui.toast(n ? `${name}${s ? ' 끝을' : '를'} 맞췄습니다.` : '이미 맞춰져 있습니다.');
    return n;
  }
  /** 같은 간격: 덩어리 사이 틈을 같게 — gap이 없으면 양 끝은 그대로 두고 고르게(셋 이상), 숫자면 첫째(왼쪽·아래·먼 쪽)부터 그 틈으로 */
  function spreadPicked(dir, gap = null) {
    const el = cur(), ids = el ? picks(el) : [];
    if (!ids.length) { App.ui.toast('벌릴 부재를 함께 고르세요.'); return null; }
    const A = axesOf(viewNow()), { k, sg } = dirAxis(dir, A), fixed = gap != null && Number.isFinite(gap);
    const us = unitsOf(el, ids).map((u) => ({ ids: u, sp: spanOfIds(el, u) })).filter((u) => u.sp);
    if (us.length < (fixed ? 2 : 3)) { App.ui.toast(fixed ? '둘 이상 함께 고르세요 (묶음은 하나로 셉니다).' : '같은 간격은 셋 이상 골라야 합니다 (묶음은 하나로 셉니다) — 둘이면 틈을 숫자로 넣으세요.'); return null; }
    const c = (u) => (u.sp.lo[k] + u.sp.hi[k]) / 2, size = (u) => u.sp.hi[k] - u.sp.lo[k];
    us.sort((a, b) => (c(a) - c(b)) * sg); // 화면의 왼쪽·아래·먼 쪽부터
    let g = gap;
    if (!fixed) {
      const span = sg > 0 ? us[us.length - 1].sp.hi[k] - us[0].sp.lo[k] : us[0].sp.hi[k] - us[us.length - 1].sp.lo[k];
      g = (span - us.reduce((t, u) => t + size(u), 0)) / (us.length - 1);
      if (g < -0.05) { App.ui.toast('서로 겹쳐 있어 고르게 벌릴 수 없습니다 — 틈을 숫자로 넣어 주세요.'); return null; }
    }
    // 첫째의 화면 쪽 끝부터 차례로 쌓음 (sg가 −면 큰 쪽에서 작은 쪽으로)
    let at = sg > 0 ? us[0].sp.lo[k] : us[0].sp.hi[k];
    const moves = us.map((u) => { const d = sg > 0 ? at - u.sp.lo[k] : at - u.sp.hi[k]; at += sg * (size(u) + g); return [u.ids, d]; });
    const n = shiftUnits(el, k, moves, fixed ? `간격 ${fmt(r1(g))}으로` : '같은 간격');
    App.ui.toast(n ? `틈을 ${fmt(r1(g))}mm로 같게 했습니다.` : `이미 틈이 ${fmt(r1(g))}mm로 같습니다.`);
    return n;
  }
  /** 맞추기 창 (3.19): 끝·가운데 맞추기 · 같은 간격(고르게, 또는 틈을 숫자로) · 좌우/위아래 뒤집기 — 누르면 바로 하고 닫힘 */
  async function alignDialog() {
    const el = cur(), ids = el ? picks(el) : [];
    if (!ids.length) { App.ui.toast('맞출 부재를 둘 이상 함께 고르세요.'); return null; }
    const v = viewNow(), A = axesOf(v), us = unitsOf(el, ids), nu = us.length, grp = pickGroup(el, ids);
    // 같은 간격의 기본 방향 (Enter): 덩어리들이 더 넓게 퍼진 쪽
    const spread = (dir) => { const { k } = dirAxis(dir, A), cs = us.map((u) => { const sp = spanOfIds(el, u); return sp ? (sp.lo[k] + sp.hi[k]) / 2 : 0; }); return Math.max(...cs) - Math.min(...cs); };
    const defSp = spread('v') > spread('h') ? 'v' : 'h';
    const vname = { front: '정면도', top: '평면도', side: '측면도', iso: '지금 보는 방향', all: '정면도' }[v] || '정면도';
    const row = (dir, title, sides) => `<div class="ds-al-row"><span class="ds-al-t">${title}</span>${sides.map((s) => `<button type="button" class="btn" data-al="${dir}" data-s="${s}">${esc(sideName(dir, s, A))}</button>`).join('')}</div>`;
    let op = null;
    const r = await App.ui.dialog({
      title: `맞추기 — ${grp ? '묶음' : '부재'} ${ids.length}개`,
      html: `<div class="ds-align" data-keys="local">
          <div class="field-group-label">끝 맞추기 <small>${esc(vname)} 기준${grp ? ' · 묶음 안의 부재끼리' : nu < ids.length ? ' · 묶음은 한 덩어리로' : ''}</small></div>
          ${row('h', '가로 ↔', [-1, 0, 1])}${row('v', '세로 ↕', [1, 0, -1])}${row('d', '깊이', [1, 0, -1])}
          <div class="field-group-label">같은 간격 <small>사이 틈을 같게</small></div>
          <div class="ds-al-row ds-al-gap"><div class="field-box"><input id="dsAlGap" type="text" inputmode="decimal" placeholder="고르게" autocomplete="off" aria-label="틈 (mm) — 비우면 양 끝은 그대로 두고 고르게"><span class="field-unit">mm</span></div>
            <button type="button" class="btn${defSp === 'h' ? ' btn-primary' : ''}" data-sp="h">가로로 ↔</button><button type="button" class="btn${defSp === 'v' ? ' btn-primary' : ''}" data-sp="v">세로로 ↕</button></div>
          <p class="props-meta">틈을 비우면 양 끝 것은 그대로 두고 사이를 고르게 (셋 이상), 숫자를 넣으면 ${esc(sideName('h', -1, A))}·${esc(sideName('v', -1, A))} 것부터 그 틈으로 붙여 놓습니다.</p>
          <div class="field-group-label">뒤집기 <small>둘레의 가운데를 거울로</small></div>
          <div class="btn-row ds-flip"><button type="button" class="btn" data-fl="h">좌우 뒤집기</button><button type="button" class="btn" data-fl="v">위아래 뒤집기</button></div>
        </div>`,
      actions: [{ id: 'close', label: '닫기' }],
      onOpen(body) {
        const done = (o) => { op = o; document.querySelector('#dialogFoot [data-id="close"]').click(); };
        body.addEventListener('click', (e) => {
          const b = e.target.closest('[data-al],[data-sp],[data-fl]');
          if (!b) return;
          if (b.dataset.al) done({ t: 'al', dir: b.dataset.al, s: Number(b.dataset.s) });
          else if (b.dataset.sp) { const raw = body.querySelector('#dsAlGap').value.trim(), g = raw ? calc(raw) : null; if (raw && !(g >= 0)) { App.ui.toast('틈은 0 이상의 숫자로 넣어 주세요.'); return; } done({ t: 'sp', dir: b.dataset.sp, gap: g }); }
          else done({ t: 'fl', dir: b.dataset.fl });
        });
        body.querySelector('#dsAlGap').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); body.querySelector(`[data-sp="${defSp}"]`).click(); } });
      },
    });
    if (!r || !op) return null;
    if (op.t === 'al') return alignPicked(op.dir, op.s);
    if (op.t === 'sp') return spreadPicked(op.dir, op.gap);
    return flipPicked(op.dir);
  }
  /** 자재 바꾸기: 그 부재에 맞춘 고칠 값 (판 ↔ 막대면 단면·두께도 새 자재에 맞춤). 못 바꾸면 null */
  function matPatch(q, mId) {
    const isBar = !!D().BARS.find((b) => b.id === mId);
    if (q.m === mId) return null;
    if (q.s === 'arc') return isBar ? null : { m: mId, t: D().sheet(mId).t };
    if (q.s === 'poly') { if (isBar) return null; const [, , ka] = D().planeOf(q); return { m: mId, [['w', 'd', 'h'][ka]]: D().sheet(mId).t }; } // 두께는 윤곽 면에 수직인 쪽 (누운 판은 높이)
    if (q.s === 'bar') return isBar ? { m: mId } : null;
    if (isBar) { const along = q.w >= q.d && q.w >= q.h ? 'x' : q.d >= q.h ? 'y' : 'z'; const r = D().rail(q.n, mId, along, q.x, q.y, q.z, Math.max(q.w, q.d, q.h)); return { m: mId, w: r.w, d: r.d, h: r.h }; }
    const dims = [['w', q.w], ['d', q.d], ['h', q.h]].sort((a, b) => a[1] - b[1]);
    return { m: mId, [dims[0][0]]: D().sheet(mId).t };
  }
  function setPart(el, id, p, label = '부재 고치기') {
    patch(el, label, { parts: userParts(el).map((q) => (q.id === id ? { ...q, ...p } : q)) }, true);
  }
  function deletePart() {
    const el = cur();
    const many = el ? picks(el) : [];
    if (many.length) { // 함께 고른 것 (3.18): 한 번에 지움
      const set = new Set(many);
      patch(el, `부재 ${many.length}개 지우기`, { parts: normGroups(userParts(el).filter((x) => !set.has(x.id))) }, true);
      pick = []; sel = null; pickMode = false; formKey = ''; quickKey = '';
      refreshPanes();
      return true;
    }
    if (!el || !sel) return false;
    if (hsel && hsel.id === sel) return holeDelete(); // 고른 구멍이 있으면 그 구멍부터 (Del 글쇠)
    const q = userParts(el).find((x) => x.id === sel);
    if (!q) { App.ui.toast('값으로 만든 부재는 지울 수 없습니다. 위 값(선반·문짝 수 등)을 바꾸거나 ‘부재로 풀기’ 한 뒤 지우세요.'); return false; }
    patch(el, '부재 지우기', { parts: normGroups(userParts(el).filter((x) => x.id !== sel)) }, true);
    sel = null; formKey = '';
    refreshPanes();
    return true;
  }
  function addPart(el, part, label = '부재 넣기') {
    const p = { id: uid(), ...part };
    sel = p.id; formKey = ''; // 넣은 부재가 화면 밖이면 그때만 맞추도록 먼저 고른 것으로 해 둠
    patch(el, label, { parts: [...userParts(el), p] }, true);
    refreshPanes();
    return p;
  }

  /* ── 위쪽 막대: 설계물 고르기 ── */
  function syncBar() {
    const bar = document.getElementById('designBar');
    if (!bar) return;
    bar.hidden = !isMode();
    if (!isMode()) return;
    const el = cur(), list = D().all();
    bar.innerHTML = `<button type="button" class="cat-btn cat-all" data-act="ds-new" title="자유 설계·내려받은 3D 모델·아트월·수납장·테이블·모양 가구·각파이프 틀·전광판">＋ 새 설계</button>`
      + list.map((e) => `<button type="button" class="cat-btn" data-design="${esc(e.id)}" aria-pressed="${!!el && e.id === el.id}" title="${esc(D().KINDS[e.kind] ? D().KINDS[e.kind].label : '')}">${esc(e.name)}</button>`).join('');
    // 휴대폰: 설계물 줄 대신 위쪽 단추 하나(지금 설계물 이름)와 그 메뉴 안의 목록
    const nm = document.getElementById('dsShowName'), menu = document.getElementById('dsMenuList');
    if (nm) nm.textContent = el ? el.name : '설계물';
    if (menu) {
      const kind = (e) => (D().KINDS[e.kind] ? D().KINDS[e.kind].label.replace(/\s*\(.*$/, '') : '');
      menu.innerHTML = list.map((e) => `<button type="button" class="ds-menu-item" data-design="${esc(e.id)}" aria-pressed="${!!el && e.id === el.id}"><b>${esc(e.name)}</b><small>${esc(kind(e))}</small></button>`).join('')
        + `<button type="button" class="ds-menu-item ds-menu-new" data-act="ds-new">＋ 새 설계</button>`;
    }
    const dims = document.getElementById('btnDsDims'), hid = document.getElementById('btnDsHidden');
    if (dims) dims.setAttribute('aria-pressed', String(App.current.designDims !== false));
    if (hid) hid.setAttribute('aria-pressed', String(App.current.designHidden !== false));
    const drs = document.getElementById('btnDsDoors');
    if (drs) { drs.setAttribute('aria-pressed', String(App.current.designDoors !== false)); drs.hidden = !(el && el.kind !== 'model' && D().movable(el).doors); }
    const frm = document.getElementById('btnDsFrame'); // 틀만 보기: 속 틀이 있는 설계(아트월·게이트)에서만
    if (frm) { frm.setAttribute('aria-pressed', String(App.current.designFrame === true)); frm.hidden = !(el && el.kind !== 'model' && D().build(el).frame); }
    const v = viewNow();
    document.querySelectorAll('#dsViews [data-dview]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.dview === v)));
    syncLh(); // 잠금·숨김 단추 (3.20)
    syncEmpty();
  }
  function refreshPanes() {
    if (!isMode()) return;
    if (App.props && App.props.refresh) App.props.refresh();
    if (App.summary && App.summary.render) App.summary.render();
  }

  /* ── 새 설계 창 ── */
  async function newDialog() {
    const K = D().KINDS;
    let made = null;
    await App.ui.dialog({
      title: '새 설계',
      html: `
        <div class="ds-new" data-keys="local">
          <section class="ds-kind"><h3>직접 만들기</h3>
            <div class="ds-starts">
              <button type="button" class="ds-start is-main" data-kind="free"><b>자유 설계</b><span>판·막대를 하나씩 넣어 직접 모델링</span></button>
              <button type="button" class="ds-start" data-kind="model"><b>내려받은 3D 모델</b><span>GLB·<wbr>OBJ·<wbr>DAE·<wbr>STL·<wbr>zip 파일 열어 보기</span></button>
            </div>
          </section>
          ${[['벽 · 아트월', ['artwall', 'gate', 'archwall']], ['모양 가구 (사선 · 둥근 · 육각 · 아치)', ['archcase', 'stairshelf', 'ashelf', 'treeshelf', 'hexshelf', 'ladder', 'seat']], ['가구', ['kitchen', 'closet', 'cabinet', 'table', 'counter', 'shelf']], ['틀 · 전광판', ['frame', 'led']]].map(([group, kinds]) => `
          <div class="ds-new-sub">${esc(group)} <small>규격 예시에서 고르기</small></div>
          ${kinds.filter((k) => K[k]).map((k) => `
            <section class="ds-kind"><h3>${esc(K[k].label)}</h3>
              <div class="ds-presets">${K[k].presets.map(([name], i) => `<button type="button" class="chip" data-kind="${k}" data-preset="${i}">${esc(name)}</button>`).join('')}</div>
            </section>`).join('')}`).join('')}
          <p class="props-meta">규격 예시를 고르면 바로 만들어지고, 오른쪽 <b>속성</b>에서 치수·자재·선반 수를 바꾸면 도면과 <b>부재표</b>(집계)가 따라 바뀝니다. 다 되면 ‘사물로 등록’해서 인테리어·조감도 도면에 놓을 수 있습니다. 자유 설계에서는 판을 <b>기울이고</b>(사선 선반) <b>모양</b>(사다리꼴·삼각·육각)을 바꿔 네모가 아닌 것도 직접 만듭니다.</p>
        </div>`,
      actions: [{ id: 'close', label: '닫기', primary: true }],
      onOpen(body) {
        const close = () => document.querySelector('#dialogFoot [data-id="close"]').click();
        body.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } });
        body.addEventListener('click', (e) => {
          const b = e.target.closest('[data-kind]');
          if (!b) return;
          const kind = b.dataset.kind;
          if (kind === 'model') made = 'model';
          else if (kind === 'free') made = add('free', null, '자유 설계');
          else { const pr = K[kind].presets[+b.dataset.preset]; made = add(kind, pr[1], pr[0].replace(/\s*\(.*$/, '')); }
          close();
        });
      },
    });
    if (made === 'model') return openModel();
    if (made && made.kind === 'free') { App.ui.pickTool('dselect'); App.ui.toast('아래 ‘+가로판’·‘+세로판’·‘+막대’를 누르면 바로 생깁니다. ‘판’·‘막대’ 도구로 끌어 그려도 됩니다.'); }
    return made;
  }
  /** 내려받은 3D 모델을 열어 설계 화면에서 봄 (내 사물에도 등록됨) */
  async function openModel() {
    const id = await App.libraryUI.register({ place: false });
    if (!id) return null;
    const m = App.library.byId(id);
    if (!m || m.type !== 'mesh') { App.ui.toast('3D 모델 파일(GLB·OBJ·DAE·STL 또는 그 압축파일)을 골라 주세요. 사진은 ‘내 사물’에 등록되었습니다.'); return null; }
    const el = D().create('model', null, m.name);
    el.objId = id;
    App.doc.transact('모델 보기', () => App.doc.add(el));
    setCurrent(el.id);
    return el;
  }

  /* ── 속성 칸 ── */
  function fieldHtml(el, f) {
    const v = el.p ? el.p[f.k] : undefined;
    if (f.type === 'check') return `<label class="check-row ds-check"><input type="checkbox" data-p="${f.k}" ${v ? 'checked' : ''}><span>${esc(f.label)}</span></label>`;
    let control;
    if (f.type === 'sheet') {
      const list = D().SHEETS.filter((s) => (f.min == null || s.t >= f.min) && (f.max == null || s.t <= f.max));
      control = `<select data-p="${f.k}">${f.none ? `<option value="none" ${!v || v === 'none' ? 'selected' : ''}>${esc(f.none)}</option>` : ''}${list.map((s) => `<option value="${s.id}" ${s.id === v ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>`;
    } else if (f.type === 'bar') {
      control = `<select data-p="${f.k}">${D().BARS.filter((b) => b.id !== 'rod25').map((b) => `<option value="${b.id}" ${b.id === v ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select>`;
    } else if (f.type === 'finish') { // 마감 색
      const cur = v == null ? (f.same ? 'same' : 'none') : v;
      control = `<select data-p="${f.k}">${f.same ? `<option value="same" ${cur === 'same' ? 'selected' : ''}>${esc(f.same)}</option>` : ''}${D().FINISHES.map((x) => `<option value="${x.id}" ${x.id === cur ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>`;
    } else if (f.type === 'select') {
      control = `<select data-p="${f.k}" ${f.num ? 'data-num="1"' : ''} ${f.rebuild ? 'data-rebuild="1"' : ''}>${f.options.map(([val, label]) => `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(label)}</option>`).join('')}</select>`;
    } else {
      control = `<input type="text" inputmode="decimal" data-p="${f.k}" ${f.int ? 'data-int="1"' : ''} ${f.optional ? 'data-optional="1"' : ''} value="${v == null ? '' : esc(v)}" autocomplete="off">${f.unit ? `<span class="field-unit">${esc(f.unit)}</span>` : ''}`;
    }
    const isSelect = f.type === 'sheet' || f.type === 'bar' || f.type === 'select' || f.type === 'finish';
    // 글이 긴 고르기 칸(파이프 규격·세우는 방식 등)은 한 줄을 다 써서 잘리지 않게
    const wide = f.type === 'bar' || (f.type === 'finish' && !!f.same) || (f.type === 'select' && Math.max(...f.options.map((o) => String(o[1]).length)) > 9);
    return `<div class="field${wide ? ' field-wide' : ''}"><label class="field-label">${esc(f.label)}</label><div class="${isSelect ? 'field-row' : 'field-box'}">${isSelect ? control.replace('<select ', '<select class="field-select" ') : control}</div></div>`;
  }
  /** 목록 칸 (붙박이장의 칸, 주방의 모듈): 줄마다 종류·폭(·위쪽), 차례 바꾸기·지우기 */
  function listHtml(el, f, inSec = false) {
    const list = Array.isArray(el.p[f.k]) ? el.p[f.k] : [];
    const tall = new Set(f.tall || []);
    // 한 칸 = 두 줄: (종류 · 폭) / (위에 올리는 것 · 차례 바꾸기·지우기) — 좁은 속성 칸에서도 종류 이름이 다 보이게
    const ctl = (it, c) => {
      if (c.options) {
        if (c.k === 'u' && tall.has(it.t)) return '<span class="ds-li-na">위까지 한 통</span>';
        const pre = c.label ? `${c.label}: ` : '';
        return `<select class="field-select ds-li-${c.k}" data-li="${c.k}" aria-label="${esc(c.label || '종류')}">${c.options.map(([val, label]) => `<option value="${esc(val)}" ${String(val) === String(it[c.k] == null ? c.options[0][0] : it[c.k]) ? 'selected' : ''}>${esc(pre + label)}</option>`).join('')}</select>`;
      }
      if (c.k !== 'w') return `<span class="field-box ds-li-n${c.label && c.label.length > 5 ? ' is-wide' : ''}"><span class="ds-li-lab">${esc(c.label || '')}</span><input type="text" inputmode="numeric" data-li="${c.k}" value="${it[c.k] == null ? '' : esc(it[c.k])}" ${c.opt ? 'placeholder="비움"' : ''} autocomplete="off" aria-label="${esc(c.label || c.k)} (mm)"></span>`;
      return `<span class="field-box ds-li-w"><input type="text" inputmode="numeric" data-li="${c.k}" value="${it[c.k] == null ? '' : esc(it[c.k])}" autocomplete="off" aria-label="폭 (mm)" title="폭 (mm)"></span>`;
    };
    const row = (it, i) => `
      <div class="ds-li" data-i="${i}">
        <span class="ds-li-no">${i + 1}</span>
        <div class="ds-li-main">${f.item.slice(0, 2).map((c) => ctl(it, c)).join('')}</div>
        <div class="ds-li-sub${f.item.length > 3 ? ' is-wrap' : ''}">${f.item.slice(2).filter((c) => !c.when || c.when(it)).map((c) => ctl(it, c)).join('')}
          <span class="ds-li-btns">
            <button type="button" class="btn ds-li-btn" data-act="ds-li-up" title="앞으로" aria-label="앞으로" ${i ? '' : 'disabled'}>▲</button>
            <button type="button" class="btn ds-li-btn" data-act="ds-li-down" title="뒤로" aria-label="뒤로" ${i < list.length - 1 ? '' : 'disabled'}>▼</button>
            <button type="button" class="btn ds-li-btn" data-act="ds-li-del" title="지우기" aria-label="지우기">✕</button>
          </span>
        </div>
      </div>`;
    const total = list.reduce((t, it) => t + (Number(it.w) || 0), 0);
    return `<div class="ds-list" data-list="${f.k}">
        ${inSec ? (f.hint ? `<p class="props-meta ds-li-hint">${esc(f.hint)}</p>` : '') : `<div class="field-group-label">${esc(f.label)} <small>${esc(f.hint || '')}${f.sum === false ? '' : ` · 폭 합 ${fmt(total)} mm`}</small></div>`}
        ${list.map(row).join('')}
        <button type="button" class="btn ds-li-add" data-act="ds-li-add">＋ ${esc(f.addLabel || (f.k === 'cols' ? '칸' : '모듈'))} 추가</button>
        ${f.note ? `<p class="props-meta ds-li-note">${esc(f.note)}</p>` : ''}
      </div>`;
  }
  /** 지금 값에서 보여 줄 칸들 */
  const LED_FIELDS = () => [
    { k: 'ledType', label: 'LED 종류', type: 'select', options: App.ledstrip.TYPES.map((t) => [t.id, t.name]) },
    { k: 'ledK', label: 'LED 색온도', type: 'select', options: App.ledstrip.TEMPS },
    { k: 'ledProf', label: 'LED 프로파일', type: 'select', options: App.ledstrip.PROFILES },
  ];
  const hasLite = (el) => el.kind !== 'model' && D().build(el).parts.some((q) => q.role === 'lite');
  const fieldsOf = (el) => {
    const own = (D().KINDS[el.kind] || D().KINDS.free).fields.filter((f) => !f.when || f.when(el.p || {}, el));
    return hasLite(el) ? [...own, ...LED_FIELDS().filter((f) => !own.some((x) => x.k === f.k))] : own;
  };
  const listSig = (el) => fieldsOf(el).filter((f) => f.type === 'list').map((f) => `${f.k}:${(Array.isArray(el.p[f.k]) ? el.p[f.k] : []).map((it) => it.t).join(',')}`).join(';');

  function infoHtml(el) {
    if (el.kind === 'model') {
      const m = el.objId ? App.library.byId(el.objId) : null;
      if (!m) return '<p class="dialog-note is-warn">이 모델은 내 사물 목록에서 지워졌습니다.</p>';
      const st = App.library.state(m.id);
      return `<div class="stats">
          <div class="stat"><span class="stat-label">크기</span><span class="stat-value">${fmt(m.w)} × ${fmt(m.d)} × ${fmt(m.h)} mm</span><small>폭 × 깊이 × 높이</small></div>
          <div class="stat"><span class="stat-label">모형</span><span class="stat-value">삼각형 ${m.tris.toLocaleString('ko-KR')}개</span><small>${esc(m.src || '')}${st === 'missing' ? ' · 이 기기에 데이터 없음' : ''}</small></div>
        </div>`;
    }
    const B = D().build(el);
    const rows = [['전체 크기', `${fmt(B.size.w)} × ${fmt(B.size.d)} × ${fmt(B.size.h)} mm`, '폭 × 깊이 × 높이'], ...(B.info || [])];
    return `<div class="stats">${rows.map(([a, b, c]) => `<div class="stat"><span class="stat-label">${esc(a)}</span><span class="stat-value">${esc(b)}</span>${c ? `<small>${esc(c)}</small>` : ''}</div>`).join('')}</div>`;
  }
  /* ── 속성 칸 (3.14): 비슷한 것끼리 묶어 서랍처럼 열고 닫음 (연 서랍은 이 기기에 기억).
     부재를 고르면 속성 칸이 그 부재의 ‘편집’ 칸으로 바뀜 (‹ 설계 전체로 돌아감) ── */
  const SIZE_KEYS = new Set(['W', 'H', 'D', 'T', 'W2', 'D2', 'SH', 'BH', 'HT', 'wallH', 'wallD']);
  const MAT_SEL = new Set(['mat', 'back', 'cover', 'top', 'topc', 'leg', 'post', 'board', 'pipe', 'frame', 'shelfMat', 'side', 'rail', 'handle']);
  const COUNT_UNIT = /^(장|개|짝|단|칸|줄)$/;
  const GROUPS = [['build', '모양·구성'], ['mat', '재료·색'], ['detail', '세부 치수'], ['led', 'LED 조명']];
  /** 칸이 들어갈 묶음: 종류 정의에 g가 있으면 그것, 없으면 키·종류로 (크기 · 모양·구성 · 재료·색 · 세부 치수 · LED) */
  function groupOf(f) {
    if (f.g) return f.g;
    if (/^led/.test(f.k) || /LED/.test(f.label)) return 'led';
    if (f.type === 'sheet' || f.type === 'bar' || f.type === 'finish' || (f.type === 'select' && MAT_SEL.has(f.k))) return 'mat';
    if (f.type === 'check' || f.type === 'select' || f.int || COUNT_UNIT.test(f.unit || '')) return 'build';
    if (SIZE_KEYS.has(f.k)) return 'size';
    return 'detail';
  }
  const shortLabel = (t) => String(t).replace(/\s*\([^)]*\)\s*$/, '').replace(/\s*—.*$/, '');
  /** 서랍 머리에 보이는 지금 값 (짧게) */
  function valText(el, f) {
    const v = el.p ? el.p[f.k] : undefined;
    if (f.type === 'check') return v ? shortLabel(f.label) : '';
    if (f.type === 'sheet') { const x = v && v !== 'none' ? D().SHEETS.find((y) => y.id === v) : null; return x ? x.name : ''; }
    if (f.type === 'bar') { const x = D().BARS.find((y) => y.id === v); return x ? x.name : ''; }
    if (f.type === 'finish') { const x = v == null ? null : D().FINISHES.find((y) => y.id === v); return x && !/그대로/.test(x.name) ? x.name : ''; }
    if (f.type === 'select') { const o = (f.options || []).find(([val]) => String(val) === String(v)); return o && !/^없음/.test(String(o[1])) ? shortLabel(o[1]) : ''; }
    if (v == null || v === '') return '';
    return `${shortLabel(f.label)} ${fmt(v)}${f.unit && f.unit !== 'mm' ? f.unit : ''}`;
  }
  const joinSum = (arr) => { const a = arr.filter(Boolean); return a.length > 3 ? `${a.slice(0, 3).join(' · ')} …` : a.join(' · '); };
  const listSum = (el, f) => { const list = Array.isArray(el.p[f.k]) ? el.p[f.k] : []; return `${list.length}개${f.sum === false ? '' : ` · 폭 합 ${fmt(list.reduce((t, it) => t + (Number(it.w) || 0), 0))} mm`}`; };
  const SEC_KEY = 'hjdm.dsSec';
  function secMap() { try { const m = JSON.parse(localStorage.getItem(SEC_KEY) || '{}'); return m && typeof m === 'object' && !Array.isArray(m) ? m : {}; } catch (_) { return {}; } }
  function secSave(id, open) { const m = secMap(); if (m[id] === open) return; m[id] = open; try { localStorage.setItem(SEC_KEY, JSON.stringify(m)); } catch (_) { /* 이 기기에 못 남겨도 그대로 */ } }
  /** 서랍 하나: 머리(이름 + 지금 값)를 누르면 열리고 닫힘 */
  function secHtml(id, title, sum, body, def = false) {
    const m = secMap(), open = id in m ? !!m[id] : def;
    return `<details class="ds-sec" data-sec="${esc(id)}"${open ? ' open' : ''}><summary class="ds-sec-head"><span class="ds-sec-t">${esc(title)}</span><small class="ds-sec-sum" data-sum="${esc(id)}">${esc(sum)}</small></summary><div class="ds-sec-body">${body}</div></details>`;
  }
  /** 칸 묶음 그리기: 값 칸은 두 줄 격자, 켜고 끄는 칸은 그 아래 */
  const gridOf = (el, fs) => { const g = fs.filter((f) => f.type !== 'check'), c = fs.filter((f) => f.type === 'check'); return `${g.length ? `<div class="field-grid ds-fields">${g.map((f) => fieldHtml(el, f)).join('')}</div>` : ''}${c.map((f) => fieldHtml(el, f)).join('')}`; };
  /** 설계 전체 쪽 서랍들의 머리 값 */
  function designSums(el) {
    const F = fieldsOf(el), out = {};
    GROUPS.forEach(([g]) => { out[g] = joinSum(F.filter((f) => f.type !== 'list' && groupOf(f) === g).map((f) => valText(el, f))) || (g === 'led' ? '없음' : '기본'); }); // 비어 있으면 닫힌 머리가 허전하지 않게
    if (el.kind !== 'model') {
      const B = D().build(el);
      out.size = `${fmt(B.size.w)} × ${fmt(B.size.d)} × ${fmt(B.size.h)} mm`;
      out.info = (B.info || []).slice(0, 2).map(([a, b]) => `${a} ${b}`).join(' · ');
    }
    F.filter((f) => f.type === 'list').forEach((f) => { out[`list-${f.k}`] = listSum(el, f); });
    return out;
  }

  /* 고른 부재의 편집 칸 */
  const MV = [['', '움직이지 않음'], ['dl', '문 — 왼쪽 경첩'], ['dr', '문 — 오른쪽 경첩'], ['df', '서랍 앞판 (앞으로 나옴)'], ['dw', '서랍 통 (앞판과 함께)']];
  function partSize(q) {
    const tilt = D().tilted(q), big = () => `${[q.w, q.d, q.h].sort((a, b) => b - a).map(fmt).join(' × ')} mm`;
    if (D().rotated(q)) return `${big()} · 두 방향으로 돌림`;
    if (tilt) return `${big()} · ${fmt(Math.abs(q.rd))}° 기울임`;
    if (q.s === 'rnd') return `${big()} · ${q.full ? '원·타원' : `모서리 R${fmt(q.r)}`}`;
    if (q.s === 'arc') return `곡선 길이 ${fmt(D().arcLen(q))} × ${fmt(q.d)} × ${fmt(q.t)} mm (휘어 붙임)`;
    if (q.s === 'poly') { const [ku, kv, ka] = D().planeOf(q), z = [q.w, q.d, q.h], n = Array.isArray(q.hl) ? q.hl.length : 0; return `${fmt(z[ku])} × ${fmt(z[kv])} mm · 두께 ${fmt(z[ka])}${D().curvy(q) ? ' (곡선 윤곽)' : D().rectPoly(q) ? '' : ' (모양 판)'}${n ? ` · 구멍 ${n}` : ''}`; } // 윤곽 면의 두 치수 · 두께 (3.17)
    if (q.s === 'bar') return `길이 ${fmt(D().lenOf(q))} mm (비스듬히)`;
    if (q.role === 'bar') return `길이 ${fmt(D().lenOf(q))} mm`;
    return big();
  }
  /** 값으로 만든 부재를 눌렀을 때 그 부재에 해당하는 설계 값 (문짝 → 문짝 수·색·손잡이, 선반 → 선반 수·판 …) */
  const REL = [
    [/문|도어/, ['doors', 'doorc', 'doorU', 'leaf', 'handle']],
    [/서랍/, ['drawers', 'drawerH', 'doorc', 'handle']],
    [/선반|단$/, ['shelves', 'levels', 'board', 'shelfMat', 'low', 'shelfZ', 'shelf2', 'ledShelf']],
    [/칸막이/, ['dividers']],
    [/뒤판/, ['back']],
    [/걸레받이/, ['plinth', 'base']],
    [/상판/, ['top', 'topc', 'topT', 'topD', 'shape', 'rr', 'inset']],
    [/다리|가로대|발/, ['leg', 'legs', 'legsN', 'inset', 'splay', 'taper', 'lw', 'apron', 'stretcher']],
    [/몰딩/, ['mold', 'mw', 'crown', 'trim']],
    [/파이프|세로대|받침|버팀|기둥/, ['pipe', 'post', 'vmax', 'hmax', 'feet', 'footL', 'toe', 'support', 'cw']],
    [/샛기둥|깔도리|헤더|크리플|스터드|연결대|틀/, ['frame', 'pitch', 'hmax']],
    [/바탕판|겉판|벽면/, ['cover', 'sides', 'fin']],
    [/옆판|천판|지판|몸통|막음판|보강/, ['W', 'H', 'D', 'mat', 'body']],
    [/캐비닛|화면|LED 캐/, ['cab', 'cols', 'rows', 'pitch', 'bottom']],
    [/좌판/, ['top', 'W', 'D', 'SH']], [/등받이/, ['BH', 'tilt']], [/카운터/, ['counter', 'ch', 'cd']], [/보\b|보 /, ['bh']],
  ];
  function relFields(el, q) {
    const F = fieldsOf(el).filter((f) => f.type !== 'list'), keys = new Set(), name = String(q.n || '');
    REL.forEach(([re, ks]) => { if (re.test(name)) ks.forEach((k) => keys.add(k)); });
    if (q.door) ['doors', 'doorc', 'doorU', 'leaf', 'handle'].forEach((k) => keys.add(k));
    if (q.front) ['drawers', 'drawerH', 'doorc', 'handle'].forEach((k) => keys.add(k));
    if (q.role === 'lite') F.filter((f) => groupOf(f) === 'led').forEach((f) => keys.add(f.k));
    F.forEach((f) => { if ((f.type === 'sheet' || f.type === 'bar' || f.type === 'select') && el.p && el.p[f.k] != null && el.p[f.k] === q.m) keys.add(f.k); }); // 이 부재의 자재를 정하는 칸
    const out = F.filter((f) => keys.has(f.k));
    return out.length ? out : F.filter((f) => groupOf(f) === 'size');
  }
  /** 함께 고른 부재의 편집 칸 (3.18): 목록(누르면 그 부재만 · 빼기) · 자재·마감 색 한꺼번에 · 둘레의 자리(바꾸면 모두 옮겨짐) · 복제·뒤집기·지우기 */
  function groupHtml(el, ids) {
    const set = new Set(ids), qs = D().build(el).parts.filter((q) => set.has(q.id)), box = pickBox(el, ids);
    if (!box) return '';
    const grp = pickGroup(el, ids), anyGp = ids.some((id) => gpOf(el, id));
    const head = `<div class="ds-ph">
        <button type="button" class="btn ds-back" data-act="ds-part-back" title="고르기 풀고 설계 전체 값으로 (Esc)"><span class="ds-back-i" aria-hidden="true">‹</span>설계 전체</button>
        <div class="ds-ph-t"><span class="ds-ph-k">${grp ? '묶음' : '함께 고른 부재'}</span><b>${grp ? '묶음' : '부재'} ${qs.length}개</b><small>${esc(`둘레 ${fmt(box.w)} × ${fmt(box.d)} × ${fmt(box.h)} mm`)}</small></div>
      </div>`;
    const sizeOf = (q) => (q.s === 'bar' ? `길이 ${fmt(D().lenOf(q))}` : `${fmt(q.w)} × ${fmt(q.d)} × ${fmt(q.h)}`);
    const list = `<div class="ds-pick-list">${qs.map((q) => `<div class="ds-pick-row">
        <button type="button" class="btn ds-pick-one" data-act="ds-pick-one" data-id="${esc(q.id)}" title="이 부재 하나만 골라 편집"><b>${esc(q.n || '부재')}</b><small>${esc(sizeOf(q))}${(D().mat(q.m) || {}).name ? ` · ${esc(D().mat(q.m).name)}` : ''}</small></button>
        ${grp ? '' : unitOf(el, q.id).length > 1 ? `<button type="button" class="btn btn-sm ds-pick-out" data-act="ds-pick-out" data-id="${esc(q.id)}" aria-label="${esc(q.n || '부재')}가 든 묶음 빼기" title="이 부재가 든 묶음을 함께 고른 것에서 빼기">묶음 빼기</button>` : `<button type="button" class="btn btn-sm ds-pick-out" data-act="ds-pick-out" data-id="${esc(q.id)}" aria-label="${esc(q.n || '부재')} 빼기" title="함께 고른 것에서 빼기">빼기</button>`}</div>`).join('')}</div>`;
    const isBarM = (m) => !!D().BARS.find((b) => b.id === m);
    const panels = qs.filter((q) => q.role === 'panel' && q.s !== 'bar' && !isBarM(q.m)), bars = qs.filter((q) => q.role === 'bar');
    const same = (arr, f) => (arr.length && arr.every((q) => f(q) === f(arr[0])) ? f(arr[0]) : '');
    const fins = D().FINISHES, finOf = (q) => (q.c ? (fins.find((x) => x.color && x.color.toLowerCase() === String(q.c).toLowerCase()) || { id: '' }).id : 'none');
    const pickSel = (k, label, opts, now) => `<div class="field"><label class="field-label">${label}</label><div class="field-row"><select class="field-select" data-pick="${k}">${now ? '' : '<option value="" selected>여러 가지 — 고르면 모두 바뀜</option>'}${opts.map(([v, t]) => `<option value="${esc(v)}" ${v === now ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div></div>`;
    const sm = same(panels, (q) => q.m), bm = same(bars, (q) => q.m), fm = same(panels, finOf);
    const mats = panels.length || bars.length ? `${panels.length ? pickSel('m', `판 자재 <small>${panels.length}장</small>`, D().SHEETS.map((x) => [x.id, x.name]), sm) : ''}
      ${bars.length ? pickSel('mb', `막대 자재 <small>${bars.length}개</small>`, D().BARS.map((x) => [x.id, x.name]), bm) : ''}
      ${panels.length ? pickSel('fin', '판 마감 색', fins.map((x) => [x.id, x.name]), fm) : ''}
      <p class="props-meta">판을 두께가 다른 자재로 바꾸면 두께도 맞춰집니다. 막대는 단면이 새 자재에 맞춰집니다.</p>` : '<p class="props-meta">자재를 바꿀 수 있는 판·막대가 없습니다 (상판·기기·LED는 그대로).</p>';
    const matSum = [sm ? (D().mat(sm) || {}).name : panels.length ? '판 여러 가지' : '', bm ? (D().mat(bm) || {}).name : bars.length ? '막대 여러 가지' : ''].filter(Boolean).join(' · ');
    const f = (k, label, v) => `<div class="field"><label class="field-label">${label}</label><div class="field-box"><input type="text" inputmode="decimal" data-pick="${k}" value="${fmt(v).replace(/,/g, '')}" autocomplete="off" aria-label="${label} (mm)"></div></div>`;
    const nb = (ax, d, t, tip) => `<button type="button" class="btn" data-act="ds-part-nudge" data-ax="${ax}" data-d="${d}" title="${tip} ${step}mm">${t}</button>`;
    const pos = `<div class="field-grid ds-3">${f('x', 'X', box.x)}${f('y', 'Y (깊이)', box.y)}${f('z', 'Z (높이)', box.z)}</div>
      <p class="props-meta">함께 고른 것 둘레의 왼쪽·앞·아래 끝 자리입니다. 바꾸면 모두 같이 옮겨집니다.</p>
      <div class="ds-nudge" role="group" aria-label="조금씩 옮기기">
        ${nb(0, -1, '← 왼쪽', '왼쪽으로')}${nb(0, 1, '오른쪽 →', '오른쪽으로')}${nb(1, -1, '앞으로', '앞으로')}${nb(1, 1, '뒤로', '뒤로')}${nb(2, -1, '↓ 아래', '아래로')}${nb(2, 1, '위 ↑', '위로')}
        <button type="button" class="btn ds-nudge-step" data-act="ds-part-step" title="한 번에 옮기는 거리 (누르면 바뀜)">${step}mm</button>
      </div>`;
    return `${head}${lhActs()}
      ${secHtml('m-list', '고른 부재', `${qs.length}개 · ${qs.slice(0, 3).map((q) => q.n || '부재').join(', ')}${qs.length > 3 ? '…' : ''}`, list, true)}
      ${secHtml('m-mat', '자재·마감 색', matSum || '바꿀 것 없음', mats)}
      ${secHtml('m-pos', '자리 · 옮기기', `X ${fmt(box.x)} · Y ${fmt(box.y)} · Z ${fmt(box.z)}`, pos, true)}
      <div class="ds-part-foot ds-pick-foot"><button type="button" class="btn" data-act="ds-pick-align" title="끝·가운데 맞추기 · 같은 간격 · 뒤집기">맞추기</button><button type="button" class="btn" data-act="ds-pick-group" title="${grp ? '묶음을 풀어 하나씩 고르게 (Ctrl+Shift+G)' : '한 묶음으로 — 하나만 눌러도 전체가 골라짐 (Ctrl+G)'}">${grp ? '묶음 풀기' : '묶기'}</button>${!grp && anyGp ? '<button type="button" class="btn" data-act="ds-pick-ungroup" title="고른 것에 든 묶음을 모두 풀기 (Ctrl+Shift+G)">묶음 풀기</button>' : ''}<button type="button" class="btn" data-act="ds-pick-dup" title="한 벌 더 (Ctrl+D)">함께 복제</button><button type="button" class="btn" data-act="ds-mp-save" title="고른 것을 이름 붙여 내 부품에 저장 — 다른 설계에서 ＋ 넣기 → 내 부품">내 부품에 저장</button><button type="button" class="btn" data-act="ds-pick-flip" data-k="h" title="지금 보는 그림에서 좌우로">좌우 뒤집기</button><button type="button" class="btn" data-act="ds-pick-flip" data-k="v" title="지금 보는 그림에서 위아래로">위아래 뒤집기</button><button type="button" class="btn btn-danger" data-act="ds-part-del" title="함께 고른 것을 모두 지우기 (Del)">모두 지우기</button></div>`;
  }
  /** 함께 고른 것의 편집 칸 값 (3.18): 둘레 자리 x·y·z → 모두 옮김, 판 자재 m · 막대 자재 mb · 판 마감 색 fin → 해당하는 것 모두 */
  function pickField(el, t) {
    const ids = picks(el);
    if (!ids.length) return false;
    const k = t.dataset.pick, set = new Set(ids);
    if (k === 'x' || k === 'y' || k === 'z') {
      const v = numIn(t.value), box = pickBox(el, ids), ax = 'xyz'.indexOf(k);
      if (Number.isNaN(v) || !box) { formKey = ''; refreshPanes(); return false; }
      moveParts(el, ids, [0, 1, 2].map((a) => (a === ax ? r1(v - [box.x, box.y, box.z][a]) : 0)), '함께 옮기기');
      formKey = ''; refreshPanes();
      return true;
    }
    if (!t.value) return false;
    const built = new Map(D().build(el).parts.map((q) => [q.id, q])), isBarM = (m) => !!D().BARS.find((b) => b.id === m);
    const isPanel = (q) => { const b = built.get(q.id); return !!b && b.role === 'panel' && q.s !== 'bar' && !isBarM(q.m); };
    const isBar = (q) => { const b = built.get(q.id); return !!b && b.role === 'bar'; };
    let parts = null, label = '';
    if (k === 'm' || k === 'mb') {
      parts = userParts(el).map((q) => { if (!set.has(q.id) || !(k === 'm' ? isPanel(q) : isBar(q))) return q; const mp = matPatch(q, t.value); return mp ? { ...q, ...mp } : q; });
      label = '함께 자재 바꾸기';
    } else if (k === 'fin') {
      const fo = D().finish(t.value);
      parts = userParts(el).map((q) => { if (!set.has(q.id) || !isPanel(q)) return q; const o = { ...q }; if (fo.color) { o.c = fo.color; o.fin = fo.name; } else { delete o.c; delete o.fin; } return o; });
      label = '함께 마감 색 바꾸기';
    }
    if (!parts) return false;
    patch(el, label, { parts }, true);
    formKey = ''; refreshPanes();
    return true;
  }
  function partHtml(el) {
    if (!sel || el.kind === 'model') return '';
    const many = picks(el);
    if (many.length) return groupHtml(el, many); // 함께 고른 것 (3.18)
    const q = D().build(el).parts.find((x) => x.id === sel);
    if (!q) return '';
    const M = D().mat(q.m) || {};
    const head = `<div class="ds-ph">
        <button type="button" class="btn ds-back" data-act="ds-part-back" title="고르기 풀고 설계 전체 값으로 (Esc)"><span class="ds-back-i" aria-hidden="true">‹</span>설계 전체</button>
        <div class="ds-ph-t"><span class="ds-ph-k">${q.user ? '부재 편집' : '고른 부재'}</span><b>${esc(q.n || '부재')}</b><small>${esc(partSize(q))}</small></div>
      </div>`;
    const where = `자리 X ${fmt(q.s === 'bar' ? q.a[0] : q.x)} · Y ${fmt(q.s === 'bar' ? q.a[1] : q.y)} · Z ${fmt(q.s === 'bar' ? q.a[2] : q.z)}`;
    if (!q.user) { // 값으로 만든 부재: 그 부재에 해당하는 설계 값을 바로 고침
      const rel = relFields(el, q);
      return `${head}
        ${secHtml('g-rel', '이 부재에 해당하는 값', joinSum(rel.map((f) => valText(el, f))), `${gridOf(el, rel)}<p class="props-meta">값으로 만든 부재라 바꾸면 설계 전체가 맞춰 바뀝니다.</p>`, true)}
        ${secHtml('g-info', '부재 정보', M.name || '', `<div class="stats"><div class="stat"><span class="stat-label">${esc(q.n)}</span><span class="stat-value">${esc(partSize(q))}</span><small>${esc(M.name || '')} · ${esc(where)}</small></div></div>`)}
        <div class="ds-part-foot"><button type="button" class="btn btn-primary" data-act="ds-explode" title="값으로 만든 부재를 하나씩 옮기고 고칠 수 있게 풉니다">부재로 풀어 하나씩 고치기</button></div>`;
    }
    const f = (k, label, v) => `<div class="field"><label class="field-label">${label}</label><div class="field-box"><input type="text" inputmode="decimal" data-part="${k}" value="${fmt(v).replace(/,/g, '')}" autocomplete="off" aria-label="${label} (mm)"></div></div>`; // 칸이 좁아 단위(mm)는 서랍 이름에
    const mats = `<select data-part="m">${q.s === 'bar' ? '' : D().SHEETS.map((x) => `<option value="${x.id}" ${x.id === q.m ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}${(q.s === 'poly' || q.s === 'arc') ? '' : D().BARS.map((b) => `<option value="${b.id}" ${b.id === q.m ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select>`;
    const curved = q.s === 'poly' || q.s === 'arc', tilt = D().tilted(q), turned = D().turned(q), rot2 = D().rotated(q);
    const special = q.role === 'slab' || q.role === 'fix' || q.role === 'lite'; // 풀어 놓은 상판·기기·LED: 자재·색은 그대로 두고 자리만
    const panel = q.s !== 'bar' && q.role === 'panel';
    const fins = D().FINISHES, finNow = q.c ? (fins.find((x) => x.color && x.color.toLowerCase() === String(q.c).toLowerCase()) || { id: 'keep' }).id : 'none';
    const sel2 = (k, opts, now) => `<select class="field-select" data-part="${k}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${v === now ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    const finName = finNow === 'none' ? '' : finNow === 'keep' ? '색 바꿈' : (fins.find((x) => x.id === finNow) || {}).name || '';
    // 이름·자재
    const base = `<div class="field"><label class="field-label">이름</label><div class="field-box"><input type="text" data-part="n" maxlength="30" value="${esc(q.n)}" autocomplete="off"></div></div>
      ${special ? `<p class="props-meta">${q.role === 'slab' ? `상판 — ${esc(q.mn || '')}` : q.role === 'lite' ? `LED 라인 — ${esc(App.ledstrip.type(q.lt).name)} · ${esc(App.ledstrip.tempName(q.k))} (종류·색은 설계 전체의 LED 칸에서)` : '사 오는 기기·철물 (부재표에는 안 들어감)'}</p>` : `<div class="field"><label class="field-label">자재</label><div class="field-row">${mats.replace('<select ', '<select class="field-select" ')}</div></div>`}
      ${panel ? `<div class="field"><label class="field-label">마감 색</label><div class="field-row">${sel2('fin', [...fins.map((x) => [x.id, x.name]), ...(finNow === 'keep' ? [['keep', '지금 색 그대로']] : [])], finNow)}</div></div>` : ''}`;
    // 크기
    const size = q.s === 'bar'
      ? `<p class="props-meta">길이 ${esc(fmt(D().lenOf(q)))} mm — 시작·끝 점은 ‘자리’에서, 그림에서는 끝 점을 끌어 늘입니다.</p>${q.role === 'bar' ? `<div class="field-grid ds-fields"><div class="field"><label class="field-label">끝 점 쪽 굵기 (%)</label><div class="field-box"><input type="text" inputmode="numeric" data-part="tp100" value="${Math.round((q.tp > 0 && q.tp < 1 ? q.tp : 1) * 100)}" autocomplete="off" aria-label="끝 점 쪽 굵기 (%) — 100이면 곧은 막대"></div></div></div>` : ''}`
      : q.s === 'arc' ? '<p class="props-meta">휘어 붙이는 띠는 크기를 값으로 바꿀 수 없습니다. 자리만 옮기고, 모양은 원래 설계(되돌리기)에서 고치세요.</p>'
        : `<div class="field-grid ds-3">${f('w', '폭 (X)', q.w)}${f('d', '깊이 (Y)', q.d)}${f('h', '높이 (Z)', q.h)}</div>
          ${q.s === 'poly' && !rot2 ? '<p class="props-meta">둘러싼 네모의 치수입니다 — 윤곽이 그 비율로 늘어납니다.</p>' : turned ? '<p class="props-meta">돌리기 전의 재단 치수입니다.</p>' : ''}
          ${q.s === 'poly' && q.pts.length <= 24 && !rot2 ? `<p class="props-meta">꼭짓점 ${q.pts.length}개 — ${{ y: '정면도', z: '평면도', x: '측면도' }[q.ax || 'y']}에서 주황 점을 끌어 옮기고, 꼭짓점이나 변 가운데를 <b>누르면</b> 둥글게·곡선·지우기를 아래 막대에서 고릅니다.</p>` : ''}`;
    // 자리 (+ 조금씩 옮기기)
    const nb = (ax, d, t, tip) => `<button type="button" class="btn" data-act="ds-part-nudge" data-ax="${ax}" data-d="${d}" title="${tip} ${step}mm">${t}</button>`;
    const pos = `${q.s === 'bar' ? `<div class="field-group-label">시작 점 <small>mm</small></div><div class="field-grid ds-3">${f('a0', 'X', q.a[0])}${f('a1', 'Y (깊이)', q.a[1])}${f('a2', 'Z (높이)', q.a[2])}</div>
        <div class="field-group-label">끝 점 <small>mm</small></div><div class="field-grid ds-3">${f('b0', 'X', q.b[0])}${f('b1', 'Y (깊이)', q.b[1])}${f('b2', 'Z (높이)', q.b[2])}</div>`
      : `<div class="field-grid ds-3">${f('x', 'X', q.x)}${f('y', 'Y (깊이)', q.y)}${f('z', 'Z (높이)', q.z)}</div>`}
      <div class="ds-nudge" role="group" aria-label="조금씩 옮기기">
        ${nb(0, -1, '← 왼쪽', '왼쪽으로')}${nb(0, 1, '오른쪽 →', '오른쪽으로')}${nb(1, -1, '앞으로', '앞으로')}${nb(1, 1, '뒤로', '뒤로')}${nb(2, -1, '↓ 아래', '아래로')}${nb(2, 1, '위 ↑', '위로')}
        <button type="button" class="btn ds-nudge-step" data-act="ds-part-step" title="한 번에 옮기는 거리 (누르면 바뀜)">${step}mm</button>
      </div>`;
    // 돌리기
    const rot = `${q.s === 'bar' || curved || turned ? '' : `<div class="field-group-label">90° 세우기·눕히기 <small>가운데는 그대로, 두 치수를 맞바꿈</small></div>
        <div class="btn-row ds-rot"><button type="button" class="btn" data-act="ds-part-rot" data-ax="z" title="위에서 봐서 90° (폭 ↔ 깊이)">폭 ↔ 깊이</button><button type="button" class="btn" data-act="ds-part-rot" data-ax="x" title="세우기·눕히기 (깊이 ↔ 높이)">깊이 ↔ 높이</button><button type="button" class="btn" data-act="ds-part-rot" data-ax="y" title="세우기·눕히기 (폭 ↔ 높이)">폭 ↔ 높이</button></div>`}
      ${tilt ? `<div class="field-grid ds-fields">
          <div class="field"><label class="field-label">기울기 (°, 반시계 +)</label><div class="field-box"><input type="text" inputmode="decimal" data-part="rd" value="${esc(String(q.rd))}" autocomplete="off" aria-label="기울기 (도)"></div></div>
          <div class="field"><label class="field-label">어디서 보고</label><div class="field-row">${sel2('ra', [['y', '정면에서'], ['z', '위에서'], ['x', '옆에서']], q.ra)}</div></div></div>` : ''}
      <div class="btn-row"><button type="button" class="btn" data-act="ds-part-tilt" title="몇 도 돌릴지 · 곧게 · 좌우/위아래 뒤집기 (재단 치수는 그대로)">${turned ? '더 돌리기 · 뒤집기' : '각도로 돌리기 · 뒤집기'}</button>${turned ? '<button type="button" class="btn" data-act="ds-part-flat" title="돌린 것을 없애고 반듯하게">곧게 되돌리기</button>' : ''}</div>
      <p class="props-meta">그림에서는 주황 돌리기 점(↻)을 끌어도 됩니다. 입체 그림에서는 X·Y·Z 세 방향으로 돌릴 수 있습니다.</p>`;
    // 모양 고치기
    const shape = `<div class="btn-row ds-ops">${q.s === 'bar' || q.s === 'arc' ? '' : '<button type="button" class="btn" data-act="ds-part-shape" title="둥글게(원·타원·모서리 R) · 사다리꼴·삼각형·육각형 같은 다각형 · 화살표·별… · 네모로 되돌리기">모양</button>'}${curved || tilt ? '' : '<button type="button" class="btn" data-act="ds-part-cut" title="한 방향으로 여러 조각으로 (같은 크기로, 또는 길이를 정해서)">자르기</button><button type="button" class="btn" data-act="ds-part-bend" title="정한 자리에서 끝 쪽을 꺾어 ㄱ자로">꺾기</button>'}<button type="button" class="btn" data-act="ds-part-array" title="같은 간격으로 여러 개 (선반 여러 단)">여러 개</button>${q.role === 'bar' && q.s !== 'rnd' ? '<button type="button" class="btn" data-act="ds-part-taper" title="막대 한쪽 끝을 가늘게 (테이퍼 다리)">테이퍼</button>' : ''}</div>`;
    const vtab = q.s === 'poly' && Array.isArray(q.pts) && q.pts.length <= 24 && !rot2 ? vertexTable(q) : '';
    const shapeSum = q.s === 'poly' ? `다각형 · 꼭짓점 ${q.pts.length}개` : q.s === 'rnd' ? (q.full ? '원·타원' : `모서리 R${fmt(q.r)}`) : q.s === 'arc' ? '휘어 붙임' : q.s === 'bar' || q.role === 'bar' ? (q.tp > 0 && q.tp < 1 ? `막대 · 끝 ${Math.round(q.tp * 100)}%` : '막대') : '네모';
    const canMove = panel && !curved && !tilt;
    const canHole = panel && q.s !== 'bar' && q.s !== 'arc' && !turned, HL = q.s === 'poly' && Array.isArray(q.hl) ? q.hl : [];
    const holeSec = canHole || HL.length ? holeTable(q, HL, canHole) : '';
    const gu = unitOf(el, q.id); // 묶음 안의 부재 (3.19)
    const gpNote = gu.length > 1 ? `<div class="ds-gp-note"><span class="ds-gp-t"><b>묶음 안</b> · 부재 ${gu.length}개 가운데 하나</span><button type="button" class="btn btn-sm" data-act="ds-gp-pick" title="묶음 전체를 고름">묶음 고르기</button><button type="button" class="btn btn-sm" data-act="ds-gp-out" title="이 부재만 묶음에서 빼기">묶음에서 빼기</button></div>` : '';
    return `${head}${gpNote}${lhActs()}
      ${secHtml('p-base', '이름·자재', joinSum([M.name, finName]), base)}
      ${secHtml('p-size', '크기', q.s === 'bar' ? `길이 ${fmt(D().lenOf(q))} mm` : partSize(q), size, true)}
      ${vtab ? secHtml('p-vtx', '꼭짓점 치수', `${q.pts.length}개 · 숫자로 고치기`, vtab) : ''}
      ${secHtml('p-pos', '자리 · 옮기기', where.replace('자리 ', ''), pos, true)}
      ${secHtml('p-rot', '돌리기', rot2 ? '두 방향으로 돌림' : tilt ? `${fmt(Math.abs(q.rd))}° 기울임` : turned ? '돌림' : '반듯함', rot, turned)}
      ${secHtml('p-shape', '모양 고치기', shapeSum, shape)}
      ${holeSec ? secHtml('p-hole', '구멍', HL.length ? `${HL.length}개 · ${HL.slice(0, 3).map(holeName).join(', ')}${HL.length > 3 ? '…' : ''}` : '없음 · 전선·손잡이 구멍', holeSec, !!HL.length) : ''}
      ${canMove ? secHtml('p-mv', '3D에서 움직임 (문·서랍)', (MV.find((x) => x[0] === (q.mv || '')) || MV[0])[1], `<div class="field"><div class="field-row">${sel2('mv', MV, q.mv || '')}</div></div><p class="props-meta">문(경첩 방향)이나 서랍으로 정하면 3D 보기에서 열립니다.</p>`, !!q.mv) : ''}
      <div class="ds-part-foot"><button type="button" class="btn" data-act="ds-part-copy">부재 복제</button><button type="button" class="btn" data-act="ds-mp-save" title="이 부재를 이름 붙여 내 부품에 저장 — 다른 설계에서 ＋ 넣기 → 내 부품">내 부품에 저장</button><button type="button" class="btn btn-danger" data-act="ds-part-del">부재 지우기</button></div>`;
  }
  /** 구멍 표 (3.17): 구멍마다 크기(누르면 숫자 창)·자리(왼쪽·아래 끝에서 가운데까지)·지우기, 아래에 ‘구멍 뚫기’ */
  function holeTable(q, HL, canAdd) {
    const view = FACE_VIEW[q.ax] || 'front', en = holeEnds(view), R = D().holeRings(q);
    const cell = (k, i, v, lab) => `<input type="text" inputmode="decimal" data-part="${k}${i}" value="${fmt(v).replace(/,/g, '')}" autocomplete="off" aria-label="구멍 ${i + 1} ${lab} (mm)">`;
    const rows = HL.map((h, i) => `<tr class="${R[i] && !R[i].ok ? 'is-bad' : ''}"><th scope="row">${i + 1}</th><td><button type="button" class="btn btn-sm" data-act="ds-hole-edit" data-i="${i}" title="모양·크기를 숫자로">${esc(holeName(h))}</button></td><td>${cell('hu', i, h.u, `${en[0]} 끝에서`)}</td><td>${cell('hv', i, h.v, `${en[1]} 끝에서`)}</td><td><button type="button" class="btn btn-sm ds-hole-x" data-act="ds-hole-del" data-i="${i}" aria-label="구멍 ${i + 1} 지우기" title="지우기">✕</button></td></tr>`).join('');
    return `${HL.length ? `<div class="ds-vtab-wrap"><table class="ds-vtab ds-htab"><thead><tr><th>#</th><th>크기</th><th>${en[0]}</th><th>${en[1]}</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="props-meta">자리는 판의 ${en[0]}·${en[1]} 끝에서 구멍 가운데까지 (${{ front: '정면도', top: '평면도', side: '측면도' }[view]}). 빨간 줄은 판 밖·겹침이라 뚫리지 않습니다.</p>` : '<p class="props-meta">책상 상판의 전선 구멍, 손잡이 구멍, 싱크 자리처럼 판에 원·네모·긴 구멍을 뚫습니다. 부재표에는 구멍 크기·개수가 적힙니다.</p>'}
      ${canAdd && HL.length < 20 ? '<div class="btn-row"><button type="button" class="btn" data-act="ds-part-hole">＋ 구멍 뚫기</button></div>' : ''}`;
  }
  /** 모양 판의 꼭짓점 치수 표: 뾰족한 꼭짓점 자리(조절점)를 모양의 왼쪽 아래에서 잰 가로·세로 mm, 둥글게 깎는 R, 다음 꼭짓점까지 변 길이.
      칸을 고치면 그 꼭짓점만 옮겨짐 (그림에 적히는 변 길이·R과 같은 값) */
  const AXLAB = { y: ['가로', '높이'], z: ['가로', '깊이'], x: ['깊이', '높이'] };
  const ctrlBase = (q) => { const P = absPts(q); return [Math.min(...P.map((p) => p[0])), Math.min(...P.map((p) => p[1]))]; };
  function vertexTable(q) {
    const P = absPts(q), n = P.length, [bu, bv] = ctrlBase(q), [lu, lv] = AXLAB[q.ax || 'y'] || AXLAB.y, rv = Array.isArray(q.rv) ? q.rv : [];
    const cell = (k, i, v, lab) => `<input type="text" inputmode="decimal" data-part="${k}${i}" value="${fmt(v).replace(/,/g, '')}" autocomplete="off" aria-label="꼭짓점 ${i + 1} ${lab} (mm)">`;
    const rows = P.map((p, i) => { const nx = P[(i + 1) % n]; return `<tr><th scope="row">${i + 1}</th><td>${cell('vu', i, p[0] - bu, lu)}</td><td>${cell('vv', i, p[1] - bv, lv)}</td><td>${cell('vr', i, Math.round(Math.min(+rv[i] || 0, maxRound(P, i))), '둥글게 R')}</td><td class="ds-vt-l">${cell('vl', i, Math.hypot(nx[0] - p[0], nx[1] - p[1]), '다음 꼭짓점까지 변 길이')}</td></tr>`; }).join('');
    return `<div class="ds-vtab-wrap"><table class="ds-vtab"><thead><tr><th>점</th><th>${lu}</th><th>${lv}</th><th>R</th><th>→변</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="props-meta">뾰족한 꼭짓점 자리를 모양의 왼쪽 아래에서 잰 mm입니다. 가로·높이 칸을 고치면 그 꼭짓점만 옮겨집니다. R은 그 꼭짓점을 둥글게 깎는 반지름입니다. ‘→변’은 다음 꼭짓점까지 길이로, 고치면 오른쪽(세로 변은 위) 끝이 옮겨져 늘어납니다. 늘어날 쪽을 고르려면 그림의 길이 글자를 누르세요.</p>`;
  }
  function toolHtml() {
    const t = App.ui.tool;
    if (t === 'dled') return '<p class="props-meta">정면도·평면도·측면도 안에서 끌어 LED 라인(스트립)을 그립니다. 그린 뒤 고르면 시작·끝 점을 숫자로 맞추고, LED 종류·색온도·프로파일은 아래 LED 칸에서 바꿉니다. 집계에 길이·전력·SMPS가 나옵니다.</p>';
    const sheet = App.current.dsSheet || 'ply18', bar = App.current.dsBar || 'sq50';
    if (t === 'dpen') return `<div class="field"><label class="field-label">그릴 판</label><div class="field-row"><select class="field-select" data-draw="dsSheet">${D().SHEETS.map((s) => `<option value="${s.id}" ${s.id === sheet ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div></div>
         <p class="props-meta">정면도·평면도·측면도에서 <b>점을 차례로 찍으면</b> 그 모양의 판이 생깁니다 (두께는 고른 판의 두께). 앞 점에서 가로·세로·45°쯤이면 곧게 붙고(Alt는 붙지 않음), <b>처음 점을 다시 누르거나</b> 아래 ‘완료’·Enter·두 번 누르기로 닫습니다. 첫 점을 찍은 뒤에는 아래 <b>길이 칸</b>에 mm를 넣고 ← ↑ ↓ →(또는 ∠ 각도)를 누르면 앞 점에서 그만큼 떨어진 자리에 점이 찍힙니다 — 처음 점으로 돌아오면 닫힙니다. 그다음 꼭짓점을 끌어 고치고, 변 길이·R 글자를 누르면 숫자로 바꿉니다.</p>`;
    if (t !== 'dbox' && t !== 'dbar') return '';
    return t === 'dbox'
      ? `<div class="field"><label class="field-label">그릴 판</label><div class="field-row"><select class="field-select" data-draw="dsSheet">${D().SHEETS.map((s) => `<option value="${s.id}" ${s.id === sheet ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div></div>
         <p class="props-meta">정면도·평면도·측면도 안에서 끌면 그 면을 보는 판이 생깁니다 (두께는 고른 판의 두께). 다른 그림에서 끌어 자리를 맞추세요.</p>`
      : `<div class="field"><label class="field-label">그릴 막대</label><div class="field-row"><select class="field-select" data-draw="dsBar">${D().BARS.filter((b) => b.id !== 'rod25').map((b) => `<option value="${b.id}" ${b.id === bar ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></div></div>
         <p class="props-meta">정면도·평면도·측면도 안에서 시작점부터 끝점까지 끌면 막대가 생깁니다. 거의 가로·세로면 곧게 맞추고, 비스듬히 끌면 버팀대가 됩니다.</p>`;
  }
  function propsHtml(el) {
    const K = D().KINDS[el.kind] || D().KINDS.free;
    const param = el.kind !== 'free' && el.kind !== 'model';
    const F = fieldsOf(el), sums = designSums(el), by = (g) => F.filter((f) => f.type !== 'list' && groupOf(f) === g);
    const pre = param && K.presets.length ? `<div class="field"><label class="field-label">규격 예시</label><div class="field-row"><select class="field-select" id="dsPreset"><option value="">고르면 그 치수로 바뀝니다</option>${K.presets.map(([n], i) => `<option value="${i}">${esc(n)}</option>`).join('')}</select></div></div>` : '';
    const secs = [];
    if (by('size').length || pre) secs.push(secHtml('size', '크기', sums.size || '', pre + gridOf(el, by('size')), true));
    F.filter((f) => f.type === 'list').forEach((f, i) => secs.push(secHtml(`list-${f.k}`, shortLabel(f.label), sums[`list-${f.k}`], listHtml(el, f, true), i === 0)));
    GROUPS.forEach(([g, t]) => { const fs = by(g); if (fs.length) secs.push(secHtml(g, t, sums[g], gridOf(el, fs), g === 'build')); }); // 처음엔 크기·모양·구성만 열어 둠
    if (el.kind !== 'model') secs.push(secHtml('info', '치수 정보', sums.info || '', `<div id="dsInfo">${infoHtml(el)}</div>`));
    secs.push(secHtml('manage', param ? '풀기·복제·지우기' : '복제·지우기', '', `<div class="btn-row">
        ${param ? '<button type="button" class="btn" data-act="ds-explode" title="값으로 만든 부재를 하나씩 옮기고 고칠 수 있게 풀어 놓음">부재로 풀기</button>' : ''}
        <button type="button" class="btn" data-act="ds-copy">설계 복제</button>
        <button type="button" class="btn btn-danger" data-act="ds-del">설계 지우기</button>
      </div>${param ? '<p class="props-meta">부재로 풀면 판·막대를 하나씩 옮기고 자르고 돌릴 수 있습니다 (값으로는 더 못 바꿈).</p>' : ''}`));
    return `
      <div class="ds-props">
        <div class="props-head"><h2>설계</h2><small>${esc(K.label)}</small></div>
        <div class="field"><label class="field-label" for="dsName">이름</label><div class="field-box"><input id="dsName" type="text" maxlength="30" value="${esc(el.name)}" autocomplete="off"></div></div>
        <div class="ds-acts">
          <button type="button" class="btn btn-primary ds-act-3d" data-act="ds-3d" title="큰 3D 창 — 돌려 보기 · 문 열기 · 분해도 · 사진 저장"><span class="ico ico-sm" data-icon="cube"></span><span>3D 보기</span></button>
          <button type="button" class="btn" data-act="ds-pdf" title="설계도면과 부재표를 PDF로">설계도면 PDF</button>
          ${el.kind === 'model' ? '' : '<button type="button" class="btn" data-act="ds-object" title="인테리어·조감도 도면에 가구·물건처럼 놓을 수 있게 내 사물로 등록">사물로 등록</button>'}
        </div>
        ${toolHtml()}
        ${el.kind === 'model' ? `<div id="dsInfo">${infoHtml(el)}</div><p class="props-meta">내려받은 모델을 네 방향에서 본 그림입니다. 치수는 등록할 때 넣은 크기입니다 (내 사물에서 고칠 수 있음).</p>` : ''}
        <div class="ds-secs">${secs.join('')}</div>
      </div>`;
  }
  function emptyHtml() {
    return `<div class="ds-props"><div class="empty"><div class="empty-title">설계물이 없습니다</div>
      <p><b>자유 설계</b>로 판·막대를 하나씩 넣어 직접 만들거나, <b>아트월</b>(템바·웨인스코팅·타일·니치·하부장·벽난로), 수납장·책장, 테이블(원형·육각·ㄱ자·벌어진 다리), 아치 책장·계단형 책장·A자 선반·나무 모양 책장·벌집 선반·의자, 카운터, 각파이프 틀, 전광판(LED) 틀을 치수로 만들고 재단표와 설계도면(PDF·DXF)을 뽑습니다. 내려받은 3D 모델(GLB·OBJ·DAE·STL, 압축파일째로도)을 열어 볼 수도 있습니다.</p>
      <button type="button" class="btn btn-primary" data-act="ds-new">＋ 새 설계</button></div></div>`;
  }
  /** 속성 칸을 그림 (props.js가 설계 모드일 때 부름).
      칸을 통째로 바꾸는 동안 치던 칸이 빠지며 change·blur가 다시 부르면 (바꾸는 도중에 또 바꾸면 오류) 끝난 뒤 한 번 더 그림 */
  let painting = 0;
  function renderProps(pane) {
    if (painting) { painting = 2; return; }
    painting = 1;
    try { paintProps(pane); } finally {
      const again = painting === 2;
      painting = 0;
      if (again) { formKey = ''; renderProps(pane); }
    }
  }
  function paintProps(pane) {
    const el = cur();
    const key = el ? `${el.id}|${el.kind}|${sel || ''}|${picks(el).join(',')}|${App.ui.tool}|${userParts(el).length}|${listSig(el)}|${fieldsOf(el).map((f) => f.k).join(',')}|${userParts(el).filter((q) => q.gp).map((q) => `${q.id}:${q.gp}`).join(',')}|${userParts(el).filter(offLimits).map((q) => `${q.id}${q.lock ? 'L' : ''}${q.hide ? 'H' : ''}`).join(',')}` : 'none'; // 묶음 · 잠금·숨김 (3.20)이 바뀌면 다시 그림
    const badge = document.getElementById('propsBadge');
    if (badge) { badge.hidden = true; App.ui.syncSheetButton(); }
    const partNow = !!(el && sel && el.kind !== 'model' && D().build(el).parts.some((x) => x.id === sel));
    if (key !== formKey || !pane.querySelector('.ds-props')) {
      formKey = key;
      const top = partNow ? 0 : pane.scrollTop; // 부재 편집 칸은 맨 위부터
      pane.innerHTML = !el ? emptyHtml() : partNow ? `<div class="ds-props is-part"><div id="dsPart">${partHtml(el)}</div></div>` : propsHtml(el);
      App.icons.apply(pane);
      pane.scrollTop = top;
      return;
    }
    if (!el) return;
    // 같은 설계물: 치는 중인 칸은 두고 값·계산 결과만 새로
    const active = document.activeElement;
    pane.querySelectorAll('[data-p]').forEach((inp) => {
      if (inp === active) return;
      const v = el.p ? el.p[inp.dataset.p] : undefined;
      if (inp.type === 'checkbox') inp.checked = !!v;
      else if (inp.tagName === 'SELECT') inp.value = v == null ? (inp.querySelector('option[value="none"]') ? 'none' : inp.value) : String(v);
      else inp.value = v == null ? '' : v;
    });
    pane.querySelectorAll('[data-list]').forEach((box) => { // 목록의 폭·종류 값 (실행 취소로 바뀐 것도 따라오게)
      const list = Array.isArray(el.p[box.dataset.list]) ? el.p[box.dataset.list] : [];
      box.querySelectorAll('[data-i]').forEach((row) => {
        const it = list[+row.dataset.i];
        if (it) row.querySelectorAll('[data-li]').forEach((inp) => { if (inp === active) return; const v = it[inp.dataset.li]; if (v != null) inp.value = v; else if (inp.tagName === 'INPUT') inp.value = ''; });
      });
    });
    if (!partNow) { // 서랍 머리의 지금 값
      const sums = designSums(el);
      pane.querySelectorAll('[data-sum]').forEach((x) => { const t = sums[x.dataset.sum]; if (t != null && x.textContent !== t) x.textContent = t; });
    }
    const nm = pane.querySelector('#dsName');
    if (nm && nm !== active) nm.value = el.name;
    const info = pane.querySelector('#dsInfo');
    if (info) info.innerHTML = infoHtml(el);
    const part = pane.querySelector('#dsPart');
    const typing = !!active && part && part.contains(active) && /^(INPUT|SELECT|TEXTAREA)$/.test(active.tagName); // 단추를 누른 뒤에는 새 값으로 다시
    if (part && !typing) { part.innerHTML = partHtml(el); App.icons.apply(part); }
  }

  /* ── 집계 칸: 부재표 ── */
  function summaryHtml(el) {
    const head = `<div class="sum-bar is-two"><div class="sum-views" role="tablist"><button type="button" class="seg-btn" role="tab" aria-selected="true">부재표</button></div>
        <button type="button" class="btn btn-primary" data-act="ds-pdf" ${el ? '' : 'disabled'} title="설계도면과 부재표를 PDF로">설계도면</button>
        <button type="button" class="btn" data-act="ds-csv" ${el && el.kind !== 'model' ? '' : 'disabled'} title="부재표를 엑셀에서 열 수 있는 CSV로">CSV</button></div>`;
    if (!el) return `${head}<div class="empty"><div class="empty-title">설계물이 없습니다</div><p>위쪽 ‘＋ 새 설계’로 시작하세요.</p></div>`;
    if (el.kind === 'model') return `${head}<div class="empty"><div class="empty-title">${esc(el.name)}</div><p>내려받은 3D 모델은 부재표가 없습니다. 크기는 속성에서 보고, ‘내 사물’에서 도면에 놓을 수 있습니다.</p></div>`;
    const b = D().bom(el);
    const sec = (title, sub, rows, cls = '') => (rows.length ? `<section class="sum-sec${cls}"><h3 class="sum-title">${esc(title)}${sub ? ` <small>${esc(sub)}</small>` : ''}</h3><table class="sum-table"><tbody>${rows.join('')}</tbody></table></section>` : '');
    // tag: 부품 기호 (조립도의 풍선과 같은 글자)
    const tr = (label, value, note = '', cls = '', tag = '') => `<tr${cls ? ` class="is-${cls}"` : ''}><th scope="row">${tag ? `<b class="ds-tag" title="부품 기호 — ‘조립’ 그림의 풍선과 같은 글자">${esc(tag)}</b>` : ''}${esc(label)}</th><td>${esc(value)}${note ? `<small>${esc(note)}</small>` : ''}</td></tr>`;
    let html = head;
    if (b.spec.length) html += sec('마감사양', '', b.spec.map((t) => { const i = t.indexOf(':'); return tr(i > 0 ? t.slice(0, i) : t, i > 0 ? t.slice(i + 1).trim() : ''); }));
    b.sheets.forEach((s) => {
      const rows = b.panels.filter((r) => r.g === s.g).map((r) => tr(r.n, `${r.q}장`, `${fmt(r.l)} × ${fmt(r.w)} × ${fmt(r.t)} mm${r.cut === 'poly' ? ' · 다각형 (윤곽대로 자름)' : ''}${r.nt ? ` · ${r.nt}` : ''}${r.hd ? ` · 구멍 ${r.hd}` : ''}`, '', r.tag));
      rows.push(tr(`원장 (${s.sh} × ${s.sw})`, `${s.count}장`, `넓이 ${s.area}㎡ · 약 ${s.kg}kg · 톱날 3mm 어림`, 'total'));
      html += sec(s.mat, '재단 치수: 길이 × 폭 × 두께', rows);
    });
    b.stocks.forEach((s) => {
      const rows = b.bars.filter((r) => r.m === s.m).map((r) => tr(r.n, `${r.q}개`, `${fmt(r.len)} mm${r.slant ? ' · 비스듬히 (끝을 각도에 맞춰)' : ''}${r.taper ? ` · 끝을 가늘게 (${Math.round(r.taper * 100)}%)` : ''}${r.nt ? ` · ${r.nt}` : ''}`, '', r.tag));
      rows.push(tr(`원자재 ${s.stock / 1000}m`, `${s.count}본`, `모두 ${(s.total / 1000).toFixed(1)}m · 자투리 ${(s.waste / 1000).toFixed(1)}m · 약 ${s.kg}kg${s.joined ? ` · 원자재보다 긴 것 ${s.joined}개 (이어야 함)` : ''}`, 'total'));
      html += sec(s.mat, `1m에 약 ${s.kgm}kg`, rows);
    });
    if (b.tops.length) html += sec('상판', '길이 × 깊이 × 두께', b.tops.map((t) => tr(`${t.n} · ${t.mat}`, `${t.q}개`, `${fmt(t.l)} × ${fmt(t.w)} × ${fmt(t.t)} mm`, '', t.tag)));
    if (b.led) html += sec('전광판', '제품마다 다르니 사양서로 확인', [tr('LED 캐비닛', `${b.led.count}개`, `${b.led.cab.name} mm · ${b.led.cols} × ${b.led.rows}`), tr('화면 무게', `약 ${Math.round(b.led.kgScreen)}kg`), tr('최대 전력', `${(b.led.maxW / 1000).toFixed(1)}kW`, `20A 회로 ${b.led.circuits}개 넘게`)]);
    if (b.lite) html += sec('LED 조명', `${b.lite.text} · 어림`, b.lite.lines.map((l) => tr(l.name, `${l.qty}${l.unit}`, l.note)));
    if (b.fin.length) html += sec('마감재', '사 오는 것 · 수량은 어림', b.fin.map((x) => tr(x.n, `${x.q.toLocaleString('ko-KR')}${x.u}`, x.note)));
    if (b.hw.length || b.edge) html += sec('철물·부속', '', [...(b.edge ? [tr('엣지 밴딩', `약 ${b.edge}m`, '보이는 마구리 · 여유 10% 더함')] : []), ...b.hw.map((h) => tr(h.n, `${h.q}개`))]);
    html += sec('총계', '', [tr('전체 크기', `${fmt(b.size.w)} × ${fmt(b.size.d)} × ${fmt(b.size.h)} mm`), tr('무게', `약 ${b.kg}kg`, '철물 빼고 · 자재 무게 어림')], ' is-grand');
    // 재료비: 단가를 적으면 합계가 나옴 (단가는 이 기기에 기억)
    const c = D().cost(el), won = (v) => `${Math.round(v).toLocaleString('ko-KR')}원`;
    html += `<details class="est-info ds-cost" ${c.priced || costOpen ? 'open' : ''}>
        <summary>재료비 ${c.priced ? `<b>${won(c.total)}</b>` : '<small>단가를 넣으면 계산됩니다</small>'}</summary>
        <table class="sum-table ds-cost-table"><tbody>
          ${c.lines.map((l) => `<tr><th scope="row">${esc(l.name)}<small>${l.qty}${esc(l.unit)}</small></th>
            <td><span class="field-box ds-price"><input type="text" inputmode="numeric" data-dprice="${esc(l.key)}" value="${l.price ? l.price.toLocaleString('ko-KR') : ''}" placeholder="단가" autocomplete="off" aria-label="${esc(l.name)} 단가"><span class="field-unit">원</span></span><small class="ds-amt">${l.price ? won(l.amount) : ''}</small></td></tr>`).join('')}
          <tr class="is-total"><th scope="row">재료비 합계</th><td id="dsCostTotal">${c.priced ? won(c.total) : '-'}</td></tr>
        </tbody></table>
        <p class="props-meta">단가는 원장 한 장·원자재 한 본·상판과 엣지 1m·철물 하나·마감재는 적힌 단위(장·개·m·㎡) 하나 값입니다 (이 기기에 기억되어 다른 설계에도 쓰임). 인건비·운반비는 견적에서 더하세요.</p>
      </details>`;
    html += `<div class="btn-row ds-sum-acts"><button type="button" class="btn" data-act="ds-estimate" title="원장·원자재 수와 철물을 견적의 기타 항목으로 넣음 (적어 둔 단가도 함께)">견적에 넣기</button><button type="button" class="btn" data-act="ds-dxf">CAD 도면 (DXF)</button><button type="button" class="btn" data-act="ds-glb" title="다른 3D 프로그램에서 열 수 있는 모델 파일">3D 파일 (GLB)</button></div>
      <p class="props-meta">재단 치수는 맞댐 이음 기준입니다. 원장·원자재 수는 톱날 3mm로 어림한 것이라 결 방향·여유는 따로 보세요.</p>`;
    return html;
  }
  let costOpen = false;
  function renderSummary(pane) {
    const top = pane.scrollTop;
    pane.innerHTML = summaryHtml(cur());
    pane.scrollTop = top;
  }
  /** 부재표를 견적의 기타 항목으로 */
  function toEstimate(el) {
    const b = D().bom(el), P = D().prices(), list = [];
    const furn = ['cabinet', 'table', 'shelf', 'counter', 'closet', 'kitchen', 'treeshelf', 'hexshelf', 'ladder', 'seat'].includes(el.kind);
    const hwKey = (n) => `hw:${n.replace(/\s*\d+mm/, '')}`;
    b.sheets.forEach((s) => list.push({ name: `${el.name} · ${s.mat} 원장`, qty: s.count, unit: '장', trade: furn ? '가구' : '목공', price: P[`sheet:${s.g}`] || 0 }));
    b.stocks.forEach((s) => list.push({ name: `${el.name} · ${s.mat} ${s.stock / 1000}m`, qty: s.count, unit: '본', trade: furn ? '가구' : /각재|구조목/.test(s.mat) ? '목공' : '기타', price: P[`bar:${s.m}`] || 0 }));
    b.tops.forEach((t) => list.push({ name: `${el.name} · ${t.n} ${t.mat}`, qty: Math.round((t.l * t.q) / 100) / 10, unit: 'm', trade: '가구', price: P[`top:${t.mat}`] || 0 }));
    if (b.edge) list.push({ name: `${el.name} · 엣지 밴딩`, qty: b.edge, unit: 'm', trade: '가구', price: P.edge || 0 });
    if (b.led) list.push({ name: `${el.name} · LED 캐비닛 ${b.led.cab.name}`, qty: b.led.count, unit: '개', trade: '기타', price: P[`led:${b.led.cab.id}`] || 0 });
    b.fin.forEach((x) => list.push({ name: `${el.name} · ${x.n}`, qty: x.q, unit: x.u, trade: x.trade || (furn ? '가구' : '목공'), price: P[`fin:${x.n}`] || 0 }));
    b.hw.forEach((h) => list.push({ name: `${el.name} · ${h.n}`, qty: h.q, unit: '개', trade: furn ? '가구' : '기타', price: P[hwKey(h.n)] || 0 }));
    list.push({ name: `${el.name} · 제작·설치 인건비`, qty: 1, unit: '식', trade: furn ? '가구' : '기타' });
    const n = App.estimate.putExtras(`design:${el.id}`, list);
    App.ui.toast(`견적의 기타 항목에 ${n}줄을 넣었습니다. 인테리어·조감도 모드의 집계 → 견적에서 단가를 넣으세요.`);
    return n;
  }

  /* ── 3D 보기 ── */
  let orbit = null;
  let st3d = null; // 3D 창의 움직임 상태 (시험·디버그용으로도 읽음)
  async function open3d(el = cur()) {
    if (!el) return false;
    const isModel = el.kind === 'model';
    let model = null;
    if (isModel) {
      const m = el.objId ? App.library.byId(el.objId) : null;
      if (m) { await App.library.ready(m.id); const e = App.library.data(m.id); model = e ? e.view || e.mesh : null; }
    } else model = D().toModel(el, { pick: sel });
    if (!model) { App.ui.toast('보여 줄 부재가 없습니다.'); return false; }
    const mv = isModel ? { doors: false, drawers: false } : D().movable(el);
    const openLabel = mv.doors && mv.drawers ? '문·서랍 열기' : mv.doors ? '문 열기' : '서랍 열기';
    const st = (st3d = { open: 0, to: 0, hide: false, ex: 0, exTo: 0, raf: 0, last: 0 });
    await App.ui.dialog({
      title: `${el.name} — 3D`,
      html: `<div class="ds-3d" data-keys="local"><canvas class="obj-canvas ds-3d-canvas" id="ds3dCanvas" aria-label="3D 보기 (끌어서 돌리기)"></canvas>
        ${isModel ? '' : `<div class="btn-row ds-3d-moves">
          ${mv.doors || mv.drawers ? `<button type="button" class="btn btn-primary" data-act="ds3d-open" aria-pressed="false">${openLabel}</button>` : ''}
          ${mv.doors ? '<button type="button" class="btn" data-act="ds3d-hide" aria-pressed="false">문 떼고 속 보기</button>' : ''}
          <button type="button" class="btn" data-act="ds3d-explode" aria-pressed="false">분해도</button>
          ${hasLite(el) ? '<button type="button" class="btn" data-act="ds3d-night" aria-pressed="false">LED 켜고 밤으로</button>' : ''}
        </div>`}
        <div class="btn-row"><button type="button" class="btn" data-act="ds3d-png">사진 저장 (PNG)</button>${isModel ? '' : '<button type="button" class="btn" data-act="ds-glb">3D 파일 (GLB)</button>'}</div>
        ${!isModel && !mv.doors && !mv.drawers ? '<p class="props-meta ds-3d-nomove">열리는 문·서랍이 아직 없습니다. <b>판을 고르고 더보기 → 문·서랍</b>으로 문(경첩 방향)·서랍을 정하거나, 정면도에서 <b>빈 칸을 눌러 문짝·서랍</b>을 넣으면 여기서 열어 볼 수 있습니다.</p>' : ''}
        <p class="props-meta">끌어서 돌리고 휠·두 손가락으로 확대합니다.${sel && !isModel ? ' 고른 부재는 주황색으로 보입니다.' : ''}</p></div>`,
      actions: [{ id: 'close', label: '닫기', primary: true }],
      onOpen(body) {
        const cv = body.querySelector('#ds3dCanvas');
        orbit = new App.libraryUI.Orbit(cv);
        const cam0 = isModel ? null : D().build(el).cam; // ㄱ자 주방은 오른쪽 앞에서 (모듈 앞면이 보이게)
        if (typeof cam0 === 'number') orbit.cam.yaw = cam0;
        if (orbit.ok) orbit.set(App.library.sceneOf(model));
        else cv.insertAdjacentHTML('afterend', '<p class="obj-nogl">이 기기에서는 3D 보기를 쓸 수 없습니다.</p>');
        const show = () => {
          if (!orbit || !orbit.ok || isModel) return;
          const m = D().toModel(el, { pick: sel, open: st.open, hideDoors: st.hide, explode: st.ex });
          if (m) orbit.set(App.library.sceneOf(m), true);
        };
        // 문·서랍이 스르륵 열리게: 0.55초에 걸쳐
        const step = (now) => {
          st.raf = 0;
          const dt = Math.min(250, now - (st.last || now - 16)); // 느린 기기에서도 걸리는 시간은 비슷하게 (프레임만 줄어듦)
          st.last = now;
          const go = (v, to) => (Math.abs(to - v) < 0.002 ? to : v + Math.sign(to - v) * Math.min(Math.abs(to - v), dt / 550));
          st.open = go(st.open, st.to);
          const ex0 = st.ex;
          st.ex = go(st.ex, st.exTo);
          if (orbit && st.ex !== ex0) orbit.cam.dist *= (1 + 0.55 * st.ex) / (1 + 0.55 * ex0); // 분해도는 벌어진 만큼 물러나서 봄
          show();
          if (st.open !== st.to || st.ex !== st.exTo) st.raf = requestAnimationFrame(step); else st.last = 0;
        };
        const kick = () => { if (!st.raf) { st.last = 0; st.raf = requestAnimationFrame(step); } };
        body.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); document.querySelector('#dialogFoot [data-id="close"]').click(); } });
        body.addEventListener('click', (e) => {
          const b = e.target.closest('[data-act]');
          if (!b) return;
          const a = b.dataset.act;
          if (a === 'ds3d-png' && orbit && orbit.ok) {
            orbit.now();
            cv.toBlob((blob) => { if (blob) { const name = `${el.name.replace(/[\\/:*?"<>|]+/g, '_')}_3D_${App.exporter.stamp()}.png`; App.exporter.saved(App.exporter.download(name, blob, 'image/png'), `‘${name}’을 저장했습니다.`); } }, 'image/png');
          } else if (a === 'ds-glb') App.designOut.exportGlb(el);
          else if (a === 'ds3d-open') { st.to = st.to ? 0 : 1; b.setAttribute('aria-pressed', String(!!st.to)); b.textContent = st.to ? '닫기' : openLabel; kick(); }
          else if (a === 'ds3d-hide') { st.hide = !st.hide; b.setAttribute('aria-pressed', String(st.hide)); b.textContent = st.hide ? '문 달기' : '문 떼고 속 보기'; show(); }
          else if (a === 'ds3d-night' && orbit) { orbit.night = !orbit.night; st.night = orbit.night; b.setAttribute('aria-pressed', String(orbit.night)); b.textContent = orbit.night ? '낮으로' : 'LED 켜고 밤으로'; orbit.draw(); }
          else if (a === 'ds3d-explode') { st.exTo = st.exTo ? 0 : 1; b.setAttribute('aria-pressed', String(!!st.exTo)); b.textContent = st.exTo ? '다시 모으기' : '분해도'; kick(); }
        });
      },
    });
    if (st.raf) cancelAnimationFrame(st.raf);
    st3d = null;
    if (orbit) { orbit.dispose(); orbit = null; }
    pv.el = null; previewKick(); // 창이 덮는 동안 쉬던 전체 미리보기를 새로
    return true;
  }

  /* ── 내 사물로 등록 ── */
  async function toObject(el = cur()) {
    if (!el || el.kind === 'model') return null;
    let look = {}, lookName = '';
    if (D().movable(el).doors) { // 문짝이 있으면 도면에 놓을 모습을 고름
      const r = await App.ui.dialog({
        title: '사물로 등록',
        html: '<p>문짝이 있는 설계입니다. 도면에 놓을 모습을 고르세요.</p><p class="props-meta">문을 떼면 3D에서 속의 선반·서랍·옷걸이 봉이 보입니다. 다시 ‘사물로 등록’을 누르면 언제든 바꿀 수 있습니다.</p>',
        actions: [{ id: 'cancel', label: '취소' }, { id: 'open', label: '문 연 모습' }, { id: 'nodoor', label: '문 뗀 모습' }, { id: 'closed', label: '문 닫힌 모습', primary: true }],
      });
      if (!['open', 'nodoor', 'closed'].includes(r.id)) return null;
      if (r.id === 'open') { look = { open: 1 }; lookName = ' (문 연 모습)'; } else if (r.id === 'nodoor') { look = { hideDoors: true }; lookName = ' (문 뗀 모습)'; }
    }
    const model = D().toModel(el, look);
    if (!model) { App.ui.toast('등록할 부재가 없습니다.'); return null; }
    App.ui.busy('사물로 등록하는 중…');
    let id = null, again = false;
    try {
      const M = App.meshio, low = M.reduce(model, M.PLACE_TRIS), B = D().build(el);
      const data = { mesh: M.pack(low), view: low === model ? null : M.pack(model), thumb: null };
      // 크기: 문을 열거나 뗀 모습은 그 모형의 실제 범위로 (문이 앞으로 나온 만큼 깊어짐)
      const ms = M.stats(model).size, sz = look.open || look.hideDoors ? { w: ms[0], h: ms[1], d: ms[2] } : B.size; // 닫힌 모습은 설계 치수 그대로 (손잡이는 그 안에 들어가게 맞춰짐)
      const meta = { name: el.name, type: 'mesh', w: Math.round(sz.w), d: Math.round(sz.d), h: Math.round(sz.h), tris: M.stats(low).tris, src: '설계', lift: model.lift || 0, design: el.id };
      const old = App.library.list().find((m) => m.design === el.id);
      if (old) { again = true; id = old.id; await App.library.replaceData(id, data, { w: meta.w, d: meta.d, h: meta.h, tris: meta.tris, lift: meta.lift, name: el.name }); }
      else id = await App.library.add(meta, data);
      const m = App.library.byId(id);
      const url = m && App.sprites && App.sprites.thumbNow ? App.sprites.thumbNow(m.name) : null;
      if (url) await App.library.setThumb(id, url);
    } catch (e) {
      App.ui.toast(e && e.message ? e.message : '등록하지 못했습니다.');
      return null;
    } finally {
      App.ui.busy(false);
    }
    const m = App.library.byId(id);
    const r = await App.ui.dialog({
      title: again ? '내 사물을 새로 고쳤습니다' : '내 사물에 등록했습니다',
      html: `<p>‘${esc(m.name)}’${esc(lookName)} (${fmt(m.w)} × ${fmt(m.d)} × ${fmt(m.h)} mm)${again ? '을 지금 설계대로 바꿨습니다. 이미 도면에 놓인 것도 새 모양으로 보입니다.' : '을 내 사물에 넣었습니다.'}</p>
        <p class="props-meta">인테리어의 <b>가구</b>, 조감도의 <b>물건</b> 도구 → <b>내 사물</b>에서 골라 도면에 놓고 3D로 볼 수 있습니다. 설계를 고친 뒤 다시 ‘사물로 등록’을 누르면 놓인 것까지 바뀝니다.</p>`,
      actions: [{ id: 'close', label: '닫기' }, { id: 'event', label: '조감도에 놓기' }, { id: 'interior', label: '인테리어에 놓기', primary: true }],
    });
    // 도면은 모드마다 따로: 그 모드에서 마지막에 연 도면(없으면 빈 도면)을 열고 거기에 놓음
    if ((r.id === 'interior' || r.id === 'event') && (await App.modes.set(r.id, true))) App.libraryUI.placeNow(m.name);
    return id;
  }

  /* ── 도구: 고르기·끌기 / 판 그리기 / 막대 그리기 ── */
  const AX = () => DD().AXES;
  const viewNow = () => DD().viewNow();
  const ORTHO = ['front', 'top', 'side'];
  const dragged = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) > (App.pointerTouch ? 8 : 4);
  /** 끌 때 붙는 간격(mm): 크게 확대하면 1·5, 그 밖에는 늘 10 — 화면 5px(손가락은 8px)쯤.
      (3.15: 예전에는 멀리서 보면 50·100mm씩 붙어 573 같은 치수는 확대해야만 맞출 수 있었음. 지금은 10mm씩 + 다른 꼭짓점·면에 줄 맞춤) */
  const grid = () => { const s = App.plan.view.scale, min = App.pointerTouch ? 8 : 5; return [1, 5].find((g) => g * s >= min) || 10; };
  const snapTo = (v, g) => Math.round(v / g) * g;
  const r1 = (v) => Math.round(v * 10) / 10;
  const POS = ['x', 'y', 'z'], SIZE = ['w', 'd', 'h'];
  const hitPx = () => (App.pointerTouch ? 26 : 10);   // 손잡이를 잡는 거리 (화면 픽셀)
  const nearPx = () => (App.pointerTouch ? 14 : 5);   // 얇은 판·막대를 고르는 거리 (화면 픽셀)
  /** 그림의 축: [가로, 세로, 깊이], 깊이 쪽에서 보는 사람에게 다가오는 방향(+1·−1). 입체도는 정면처럼 */
  const axesOf = (view) => {
    if (view === 'iso' && App.design3d && App.design3d.active()) return App.design3d.axes(); // 3D 화면: 보는 방향 기준 (→가 화면 오른쪽, 앞이 보는 사람 쪽)
    const [ha, va] = AX()[view] || AX().front;
    return { ha, hs: 1, va, ta: 3 - ha - va, toward: view === 'top' || view === 'side' ? 1 : -1 };
  };
  /** 다른 부재의 면에 붙임: vals(움직이는 것의 면들)가 faces 가운데 하나와 tol 안이면 그만큼 옮길 값 */
  function faceSnap(vals, faces, tol) {
    let best = null;
    vals.forEach((v) => faces.forEach((f) => { const d = f - v; if (Math.abs(d) <= tol && (best == null || Math.abs(d) < Math.abs(best))) best = d; }));
    return best;
  }
  function facesOf(el, skipId, axis) {
    const out = [];
    const skip = skipId instanceof Set ? (id) => skipId.has(id) : (id) => id === skipId; // 함께 옮기는 것들은 빼고 (3.18)
    D().build(el).parts.forEach((q) => { if (skip(q.id) || q.halo || q.hide) return; const c = D().corners(q); out.push(Math.min(...c.map((p) => p[axis])), Math.max(...c.map((p) => p[axis]))); }); // 숨긴 부재에는 안 붙음 (3.20)
    return out;
  }
  /** 값 하나를 다른 부재의 면에, 아니면 간격에 붙임. guides를 주면 면에 붙었을 때 그 자리(안내선)를 적어 둠 */
  const snap1 = (el, id, axis, v, step, tol, free, guides = null) => {
    if (free) return v;
    const f = faceSnap([v], facesOf(el, id, axis), tol);
    if (f != null && guides) guides.push({ axis, at: v + f });
    return f != null ? v + f : snapTo(v, step);
  };

  /* ── 손잡이: 고른 부재의 크기(모서리·변)와 막대 끝, 값으로 만든 설계의 전체 크기 ── */
  const shownViews = () => { const v = viewNow(); return v === 'all' ? ORTHO : ORTHO.includes(v) ? [v] : []; };
  /** 고른 부재의 손잡이: [{ view, kind: 'box'(sa, sb: 그 축의 아래(−1)·위(1) 끝을 움직임, 0은 그대로) | 'end'(end: 'a'|'b'), x, y(종이) }].
      화면에서 얇은 쪽(18mm 판의 두께 따위)은 손잡이를 빼서 손가락으로 잡기 쉽게 */
  const FACE_VIEW = { y: 'front', z: 'top', x: 'side' }; // 그 축을 마주 보는 그림
  const VIEW_AX = { front: 'y', top: 'z', side: 'x' };       // 그림을 마주 보는 축 (돌리기)
  let vsel = null;      // 다각형에서 고른 꼭짓점·변 { id, k: 'v'|'e', i } — 아래 막대에서 둥글게·곡선·지우기
  let hsel = null;      // 고른 구멍 { id, i } (3.17) — 아래 막대에서 크기·복제·지우기
  /** 다각형의 조절점 (절대 좌표, 그 면의 두 축) */
  const absPts = (q) => { const [ku, kv] = D().planeOf(q), lo = [q.x, q.y, q.z]; return q.pts.map(([u, v]) => [lo[ku] + u, lo[kv] + v]); };
  /** 조절점을 바꾼 다각형: 둘러싼 네모를 다시 (둥근 모서리·휜 변까지). more: { rv, bw, hla }를 주면 그것으로.
      구멍(3.17)은 절대 자리 그대로 (꼭짓점을 옮겨도 구멍은 제자리) — hla: 절대 가운데의 구멍들 */
  function refit(base, abs, more = {}) {
    const [, , ka] = D().planeOf(base), lo = [base.x, base.y, base.z], rv = 'rv' in more ? more.rv : base.rv, bw = 'bw' in more ? more.bw : base.bw;
    const hla = 'hla' in more ? more.hla : D().holesAbs(base);
    const P = D().polyOn(base.ax || 'y', base.n, base.m, abs, lo[ka], [base.w, base.d, base.h][ka], { rv, bw, ...(hla && hla.length ? { hla } : {}) });
    return { x: P.x, y: P.y, z: P.z, w: P.w, d: P.d, h: P.h, pts: P.pts, ...('rv' in more ? { rv } : {}), ...('bw' in more ? { bw } : {}), ...(hla || 'hla' in more ? { hl: P.hl } : {}) };
  }
  /** 각도 붙임: Alt면 1°씩, 아니면 5°씩 — 15°의 배수엔 2.5°, 90°의 배수엔 4° 안이면 붙음 */
  const snapDeg = (v, free) => { if (free) return Math.round(v); const r90 = Math.round(v / 90) * 90; if (Math.abs(v - r90) < 4) return r90; const r15 = Math.round(v / 15) * 15; return Math.abs(v - r15) < 2.5 ? r15 : Math.round(v / 5) * 5; };
  /** 다각형 변 i의 가운데 손잡이 자리 (휜 변은 호의 꼭대기) — 절대 좌표 */
  function edgeMid(q, P, i) {
    const A = P[i], B = P[(i + 1) % P.length], s0 = (Array.isArray(q.bw) && +q.bw[i]) || 0, L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
    const sv = Math.max(-0.95 * L, Math.min(0.95 * L, s0));
    return [(A[0] + B[0]) / 2 + (-(B[1] - A[1]) / L) * sv, (A[1] + B[1]) / 2 + ((B[0] - A[0]) / L) * sv, Math.abs(s0) > 0.05];
  }
  /** 변 i(점 i → i+1)의 길이를 L1로 (3.16): side 'b'는 끝 점 쪽, 'a'는 시작 점 쪽, 'both'는 양쪽으로 반씩 늘이고 줄임.
      옮기는 것은 그 끝 점과, 거기서 이 변에 직각으로 이어진 변들의 꼭짓점 — 네모의 아랫변을 늘이면 오른쪽 변이 통째로 옮겨져 모양이 그대로 늘어남.
      비스듬한 변은 끝 점만 변을 따라. 고친 조절점들 (못 하면 null) */
  function stretchEdge(P, i, L1, side) {
    const n = P.length, ia = i % n, ib = (i + 1) % n, A = P[ia], B = P[ib], L0 = Math.hypot(B[0] - A[0], B[1] - A[1]);
    if (!(L0 > 1e-6) || !(L1 > 0) || n < 3) return null;
    const ux = (B[0] - A[0]) / L0, uy = (B[1] - A[1]) / L0, d = L1 - L0;
    const perp = (j, k) => { const l = Math.hypot(P[k][0] - P[j][0], P[k][1] - P[j][1]); return l > 1e-6 && Math.abs((P[k][0] - P[j][0]) * ux + (P[k][1] - P[j][1]) * uy) <= Math.max(0.05, l * 0.002); };
    const chain = (from, step, stop) => { const out = [from]; for (let j = from, c = 0; c < n; c++) { const k = (j + step + n) % n; if (k === stop || out.includes(k) || !perp(j, k)) break; out.push(k); j = k; } return out; };
    const mv = P.map(() => 0);
    if (side !== 'a') chain(ib, 1, ia).forEach((j) => { mv[j] += side === 'both' ? d / 2 : d; });
    if (side !== 'b') chain(ia, -1, ib).forEach((j) => { mv[j] -= side === 'both' ? d / 2 : d; });
    return P.map((p, j) => (mv[j] ? [r1(p[0] + ux * mv[j]), r1(p[1] + uy * mv[j])] : p.slice()));
  }
  /** 그림에서 (오른쪽, 위) 방향의 이름: [화살표, 말] */
  const dirName = (dx, dy) => [['→', '오른쪽'], ['↗', '오른쪽 위'], ['↑', '위'], ['↖', '왼쪽 위'], ['←', '왼쪽'], ['↙', '왼쪽 아래'], ['↓', '아래'], ['↘', '오른쪽 아래']][((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8];
  /** 변 i의 늘어나는 쪽 고르기: 그림 왼쪽(아래) 것이 먼저, 기본은 오른쪽(위) — 꼭짓점 치수 표처럼 왼쪽 아래가 그대로 */
  function edgeSides(P, i) {
    const n = P.length, A = P[i], B = P[(i + 1) % n], L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, ux = (B[0] - A[0]) / L, uy = (B[1] - A[1]) / L;
    const pos = Math.abs(ux) >= Math.abs(uy) - 1e-9 ? ux > 0 : uy > 0; // 끝 점 쪽이 오른쪽(위)인지
    const nb = dirName(ux, uy), na = dirName(-ux, -uy);
    return { def: pos ? 'b' : 'a', opts: pos ? [['a', na], ['both', null], ['b', nb]] : [['b', nb], ['both', null], ['a', na]] };
  }
  /** 고른 모양 판의 변 i를 L1 길이로 (side: 'a'|'b'|'both'). 꼭짓점이 겹치거나 선이 엇갈리게 되면 알리고 그대로 */
  function setEdgeLen(el, id, i, L1, side) {
    const q = el && userParts(el).find((x) => x.id === id);
    if (!q || q.s !== 'poly') return false;
    const P = absPts(q), P2 = stretchEdge(P, i, L1, side);
    if (!P2) return false;
    if (P2.some((p, j) => P2.some((o, k) => k > j && Math.hypot(p[0] - o[0], p[1] - o[1]) < 1))) { App.ui.toast('그 길이로는 꼭짓점이 겹칩니다.'); return false; }
    if (Math.abs(signedArea(P2)) < 100 || (crossing(P2) && !crossing(P))) { App.ui.toast('그 길이로 바꾸면 선이 엇갈립니다 — 늘어나는 쪽을 바꾸거나 다른 길이를 넣어 보세요.'); return false; }
    setPart(el, id, refit(q, P2), '변 길이 바꾸기');
    formKey = ''; refreshPanes(); render();
    return true;
  }
  /** 고른 부재 둘레: 네 방향 화살표(누르면 한 칸, 꾹 누르면 계속, 끌면 그 방향으로만)와 오른쪽 위의 돌리기 점.
      화면 밖으로 나가는 것은 화면 가장자리 안으로 들임 (크게 확대해 봐도 손에 닿게) */
  function moveHandles(L, q, view) {
    const sp = DD().partSpan(q, view), a = DD().paperOf(L, view, sp.lo[0], sp.hi[1]), b = DD().paperOf(L, view, sp.hi[0], sp.lo[1]); // 종이: a 왼쪽 위, b 오른쪽 아래
    const plan = App.plan, sc = plan.view.scale, off = (App.pointerTouch ? 34 : 26) / sc, cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
    const vr = plan.view.worldRect(plan.width, plan.height), ins = plan.insets || {}, m = 22 / sc;
    const qb = document.getElementById('dsQuick'), qh = qb && !qb.hidden ? (qb.offsetHeight || 54) + 12 : 12;
    const box = { x0: vr.minX + m + (ins.left || 0) / sc, x1: vr.maxX - m - (ins.right || 0) / sc, y0: vr.minY + m + (ins.top || 0) / sc, y1: vr.maxY - m - ((ins.bottom || 0) + qh) / sc };
    const keep = (x, y) => (box.x1 > box.x0 && box.y1 > box.y0 ? { x: Math.max(box.x0, Math.min(box.x1, x)), y: Math.max(box.y0, Math.min(box.y1, y)) } : { x, y });
    // 치수 글자 위에 놓이면 그 글자 바깥으로 비킴 (3.18: 그림 끝의 부재를 고르면 ‘1⬆0’처럼 화살표가 숫자를 덮던 것)
    const R = (DD().labelRects && DD().labelRects()) || [], rad = ((App.pointerTouch ? 12 : 9) + 3) / sc;
    const over = (x, y) => R.find((r) => x + rad > r.x0 && x - rad < r.x1 && y + rad > r.y0 && y - rad < r.y1);
    const push = (x, y, dx, dy) => {
      for (let n = 0; n < 10; n++) {
        const r = over(x, y);
        if (!r) break;
        if (dx && dy) { const mx = dx > 0 ? r.x1 + rad - x : x - (r.x0 - rad), my = dy > 0 ? r.y1 + rad - y : y - (r.y0 - rad); if (mx <= my) x += dx * mx; else y += dy * my; } // 대각선(돌리기 점): 덜 옮기는 쪽으로
        else if (dx) x = dx > 0 ? r.x1 + rad : r.x0 - rad;
        else y = dy > 0 ? r.y1 + rad : r.y0 - rad;
      }
      return keep(x, y);
    };
    /** 밀어내도 화면 가장자리에 걸려 글자 위에 남으면: 처음 자리에서 변을 따라 옆으로 비킴 (좌우 화살표는 위아래로, 위아래 화살표는 좌우로) */
    const clear = (x, y, dx, dy) => {
      const p = push(x, y, dx, dy);
      if (!over(p.x, p.y)) return p;
      const st = 10 / sc;
      for (let n = 1; n <= 18; n++) for (const s of [1, -1]) {
        const t = keep(dy && !dx ? x + s * n * st : x, dx ? y + s * n * st : y);
        if (!over(t.x, t.y)) return t;
      }
      return p;
    };
    const { ha, va } = axesOf(view), c = DD().paperOf(L, view, (sp.lo[0] + sp.hi[0]) / 2, (sp.lo[1] + sp.hi[1]) / 2);
    return [
      { view, kind: 'arw', dir: 'r', ax: ha, sg: 1, ...clear(b.x + off, cy, 1, 0) },
      { view, kind: 'arw', dir: 'l', ax: ha, sg: -1, ...clear(a.x - off, cy, -1, 0) },
      { view, kind: 'arw', dir: 'u', ax: va, sg: 1, ...clear(cx, a.y - off, 0, -1) },
      { view, kind: 'arw', dir: 'd', ax: va, sg: -1, ...clear(cx, b.y + off, 0, 1) },
      { view, kind: 'turn', ...clear(b.x + off * 0.8, a.y - off * 0.8, 1, -1), cx: c.x, cy: c.y },
    ];
  }
  /** 고른 부재의 손잡이: [{ view, kind, x, y(종이) }] — 'arw' 화살표 · 'turn' 돌리기 · 'box' 크기(sa, sb: 그 축의 아래(−1)·위(1) 끝) · 'end' 막대 끝
      · 'lbox' 기운 상자의 자기 축 크기 · 'vtx' 다각형 꼭짓점 · 'mid' 변 가운데(휜 변은 호 꼭대기). 화면에서 얇은 쪽(18mm 판의 두께 따위)은 크기 손잡이를 뺌 */
  function handlesOf(el) {
    const many = el && el.kind !== 'model' && App.ui.tool === 'dselect' ? picks(el) : [];
    if (many.length) { // 함께 고른 것 (3.18): 둘레에 네 방향 화살표만 (크기·돌리기·꼭짓점은 하나씩 고를 때)
      const v1 = viewNow(), box = ORTHO.includes(v1) ? pickBox(el, many) : null;
      return box ? moveHandles(DD().layout(el), box, v1).filter((k) => k.kind === 'arw') : [];
    }
    const q = sel && el && el.kind !== 'model' ? userParts(el).find((x) => x.id === sel) : null;
    if (!q || App.ui.tool !== 'dselect') return [];
    const L = DD().layout(el), min = (App.pointerTouch ? 40 : 24) / App.plan.view.scale, out = [], v1 = viewNow();
    if (ORTHO.includes(v1)) out.push(...moveHandles(L, q, v1)); // 그림 하나를 볼 때만 (네 그림 한 장은 손잡이가 너무 많아짐)
    if (q.s === 'arc') return out;
    if (q.s === 'poly' && !D().rotated(q)) { // 다각형: 윤곽이 놓인 면을 마주 보는 그림에서 꼭짓점(끌어 옮김)과 변 가운데(끌면 꼭짓점이 생김, 휜 변은 휘는 정도)
      const view = FACE_VIEW[q.ax] || 'front';
      if (!shownViews().includes(view)) return out;
      if (Array.isArray(q.hl)) { const [ku, kv] = D().planeOf(q), lo = [q.x, q.y, q.z]; q.hl.forEach((h, i) => { const p = DD().paperOf(L, view, lo[ku] + h.u, lo[kv] + h.v); out.push({ view, kind: 'hole', i, x: p.x, y: p.y }); }); } // 구멍 가운데 (3.17)
      if (!Array.isArray(q.pts) || q.pts.length > 24) return out;
      const P = absPts(q);
      P.forEach((pt, i) => { const p = DD().paperOf(L, view, pt[0], pt[1]); out.push({ view, kind: 'vtx', i, x: p.x, y: p.y }); });
      if (P.length < 24) P.forEach((pt, i) => {
        const r = P[(i + 1) % P.length], [mu, mv, curved] = edgeMid(q, P, i);
        if (!curved && Math.hypot(r[0] - pt[0], r[1] - pt[1]) < min * 2.4) return; // 짧은 곧은 변에는 두지 않음 (꼭짓점과 겹쳐 잡기 어려움)
        const p = DD().paperOf(L, view, mu, mv);
        out.push({ view, kind: 'mid', i, curved, x: p.x, y: p.y });
      });
      return out;
    }
    if (D().rotated(q)) return out; // 두 방향 이상으로 돌린 것: 크기는 속성의 재단 치수로
    if (D().tilted(q)) { // 한 축으로 기운 상자: 그 축을 마주 보는 그림에서 자기 축을 따라 늘이고 줄이는 점 (판 두께 쪽은 뺌)
      const view = FACE_VIEW[q.ra];
      if (!shownViews().includes(view)) return out;
      const [ku, kv] = D().PLANE[q.ra], sz = [q.w, q.d, q.h], cen = [q.x + q.w / 2, q.y + q.d / 2, q.z + q.h / 2], t = (q.rd * Math.PI) / 180;
      const U = [Math.cos(t), Math.sin(t)], V = [-Math.sin(t), Math.cos(t)];
      [['u', U, sz[ku]], ['v', V, sz[kv]]].forEach(([la, dir, len]) => {
        if (len < min) return;
        [1, -1].forEach((sg) => { const p = DD().paperOf(L, view, cen[ku] + dir[0] * (len / 2) * sg, cen[kv] + dir[1] * (len / 2) * sg); out.push({ view, kind: 'lbox', la, sg, x: p.x, y: p.y }); });
      });
      return out;
    }
    shownViews().forEach((view) => {
      const { ha, va } = axesOf(view);
      if (q.s === 'bar') { ['a', 'b'].forEach((end) => { const p = DD().paperOf(L, view, q[end][ha], q[end][va]); out.push({ view, kind: 'end', end, x: p.x, y: p.y }); }); return; }
      const sp = DD().partSpan(q, view), wide = sp.hi[0] - sp.lo[0] >= min, tall = sp.hi[1] - sp.lo[1] >= min;
      const use = (sa, sb) => (wide && tall ? true : wide ? !sb : tall ? !sa : sa === 1 && sb === 1);
      for (const sa of [-1, 0, 1]) for (const sb of [-1, 0, 1]) {
        if ((!sa && !sb) || !use(sa, sb)) continue;
        const a = sa < 0 ? sp.lo[0] : sa > 0 ? sp.hi[0] : (sp.lo[0] + sp.hi[0]) / 2, b = sb < 0 ? sp.lo[1] : sb > 0 ? sp.hi[1] : (sp.lo[1] + sp.hi[1]) / 2;
        const p = DD().paperOf(L, view, a, b);
        out.push({ view, kind: 'box', sa, sb, x: p.x, y: p.y });
      }
    });
    return out;
  }
  /** 값으로 만든 설계(수납장·테이블·선반·아치 벽 따위)의 전체 크기 손잡이: 오른쪽 끝(폭·깊이)과 위 끝(높이·깊이).
      그 값이 실제 전체 크기와 같은 것만 (주방처럼 값과 크기가 다른 것은 빼고) */
  function sizeHandles(el) {
    if (!el || sel || el.kind === 'model' || el.kind === 'free' || App.ui.tool !== 'dselect') return [];
    const B = D().build(el), has = (ax) => DD().sizeParam(el, ax, B);
    const L = DD().layout(el), out = [], mid = (ax) => (B.min[ax] + B.max[ax]) / 2;
    shownViews().forEach((view) => {
      const { ha, va } = axesOf(view), kh = has(ha), kv = has(va);
      if (kh) { const p = DD().paperOf(L, view, B.max[ha], mid(va)); out.push({ view, kind: 'size', ax: ha, key: kh, dir: 'h', x: p.x, y: p.y }); }
      if (kv) { const p = DD().paperOf(L, view, mid(ha), B.max[va]); out.push({ view, kind: 'size', ax: va, key: kv, dir: 'v', x: p.x, y: p.y }); }
    });
    return out;
  }

  /* ── 숫자 넣기 창 (치수 글자를 눌렀을 때 따위): 1200-36 같은 셈도 됨 ── */
  function calc(text) {
    const t = String(text == null ? '' : text).replace(/,/g, '').trim();
    if (!t) return NaN;
    if (/^[\d.\s+\-*/()]+$/.test(t)) { try { const v = Function(`"use strict";return (${t});`)(); return Number.isFinite(v) ? v : NaN; } catch (_) { return NaN; } }
    return numIn(t);
  }
  async function askNumber(title, value, note = '') {
    const pr = App.ui.dialog({
      title,
      html: `<div class="field"><div class="field-box"><input id="dsNum" type="text" inputmode="decimal" enterkeyhint="done" value="${esc(String(r1(value)))}" autocomplete="off" aria-label="${esc(title)}"><span class="field-unit">mm</span></div></div><p class="props-meta">${esc(note || '1200-36 처럼 셈을 넣어도 됩니다.')}</p>`,
      actions: [{ id: 'cancel', label: '취소' }, { id: 'ok', label: '바꾸기', primary: true }],
      onOpen(body) { body.querySelector('#dsNum').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); document.querySelector('#dialogFoot [data-id="ok"]').click(); } }); },
    });
    const inp = document.querySelector('#dialogBody #dsNum');
    if (inp) { inp.focus(); inp.select(); } // 숫자를 바로 치게 (휴대폰도 자판이 올라옴)
    const r = await pr;
    if (r.id !== 'ok') return null;
    const v = calc(r.body.querySelector('#dsNum').value);
    if (!Number.isFinite(v)) { App.ui.toast('숫자를 넣어 주세요.'); return null; }
    return v;
  }
  const AXNAME = { front: ['폭', '높이'], top: ['폭', '깊이'], side: ['깊이', '높이'] };
  /** 고른 부재의 치수 글자를 눌렀을 때: 크기 또는 끝에서 떨어진 거리를 숫자로 */
  async function editDim(lab) {
    const el = cur();
    if (!el) return;
    if (lab.key === 'param') { // 값으로 만든 설계의 전체 폭·깊이·높이
      const name = { W: '폭', D: '깊이', T: '두께', H: '높이' }[lab.k] || lab.k;
      const v = await askNumber(`전체 ${name}`, lab.v, '설계 값이 바뀌고 부재가 그에 맞춰 다시 만들어집니다. 1200-36 처럼 셈도 됩니다.');
      if (v == null || !cur()) return;
      setParam(cur(), lab.k, Math.max(lab.k === 'T' ? 30 : 100, Math.min(30000, Math.round(v))));
      formKey = ''; refreshPanes();
      return;
    }
    if (lab.id === '@pick') { // 함께 고른 것의 치수 (3.18): 둘레 크기는 못 바꾸고, 떨어진 거리는 모두 같이 옮김
      if (!picks(el).length) return;
      if (lab.key === 'size') { App.ui.toast('함께 고른 것 전체의 크기는 바꿀 수 없습니다. 하나만 골라서 고치세요. 떨어진 거리(자리)는 여기서 고칠 수 있습니다.'); return; }
      const end2 = lab.ax === 0 ? (lab.view === 'side' ? ['앞 끝', '뒤 끝'] : ['왼쪽 끝', '오른쪽 끝']) : lab.view === 'top' ? ['앞 끝', '뒤 끝'] : ['아래 끝', '위 끝'];
      const v = await askNumber(lab.key === 'lo' ? `${end2[0]}에서 떨어진 거리` : `${end2[1]}까지 남는 거리`, lab.v, '함께 고른 것의 모양·크기는 그대로 두고 모두 같이 옮깁니다. 1200-36 처럼 셈도 됩니다.');
      if (v == null) return;
      const now = cur(), ids = now ? picks(now) : [];
      if (!ids.length) return;
      const ax = AX()[lab.view][lab.ax], B = D().build(now), sp = spanOfIds(now, ids);
      if (!sp) return;
      const to = lab.key === 'lo' ? B.min[ax] + v : B.max[ax] - v - (sp.hi[ax] - sp.lo[ax]), sh = [0, 0, 0];
      sh[ax] = r1(to - sp.lo[ax]);
      moveParts(now, ids, sh, '함께 옮기기');
      refreshPanes();
      return;
    }
    const q = userParts(el).find((x) => x.id === lab.id);
    if (!q) { App.ui.toast('값으로 만든 부재입니다. 크기·자리는 속성의 값에서 바꾸거나 ‘부재로 풀기’ 한 뒤 고치세요.'); return; }
    if (lab.key === 'size' && (q.s === 'poly' || q.s === 'arc')) { App.ui.toast(q.s === 'poly' ? '다각형은 꼭짓점을 끌거나 속성의 크기 칸에서 고칩니다. 여기서는 자리(떨어진 거리)만 고칠 수 있습니다.' : '곡선 부재는 크기를 바꿀 수 없습니다. 자리(떨어진 거리)만 고칠 수 있습니다.'); return; }
    if (lab.key === 'size' && D().turned(q)) { App.ui.toast('돌린 판의 크기는 속성의 크기 칸(재단 치수)에서 고칩니다. 여기서는 자리(떨어진 거리)만 고칠 수 있습니다.'); return; }
    const nm = AXNAME[lab.view][lab.ax], end = lab.ax === 0 ? (lab.view === 'side' ? ['앞 끝', '뒤 끝'] : ['왼쪽 끝', '오른쪽 끝']) : lab.view === 'top' ? ['앞 끝', '뒤 끝'] : ['아래 끝', '위 끝'];
    const title = lab.key === 'size' ? `부재 ${nm}` : lab.key === 'lo' ? `${end[0]}에서 떨어진 거리` : `${end[1]}까지 남는 거리`;
    const v = await askNumber(title, lab.v, lab.key === 'size' ? `${end[0]}은 그대로 두고 늘이거나 줄입니다. 1200-36 처럼 셈도 됩니다.` : '부재 크기는 그대로 두고 옮깁니다. 1200-36 처럼 셈도 됩니다.');
    if (v == null) return;
    const now = cur(), qq = now && userParts(now).find((x) => x.id === lab.id);
    if (!qq) return;
    const ax = AX()[lab.view][lab.ax], B = D().build(now), c = D().corners(qq), lo = Math.min(...c.map((p) => p[ax])), hi = Math.max(...c.map((p) => p[ax]));
    if (lab.key === 'size') {
      const want = Math.max(1, v);
      if (qq.s === 'bar') { const e = qq.a[ax] >= qq.b[ax] ? 'a' : 'b', P = qq[e].slice(); P[ax] = r1(lo + want); setPart(now, qq.id, { [e]: P }, '부재 크기 바꾸기'); }
      else setPart(now, qq.id, { [SIZE[ax]]: r1(want) }, '부재 크기 바꾸기');
    } else {
      const to = lab.key === 'lo' ? B.min[ax] + v : B.max[ax] - v - (hi - lo);
      shiftBy(now, qq, ax, to - lo, '부재 옮기기');
    }
    refreshPanes();
  }
  /** 고른 모양 판의 변 길이·R 글자를 눌렀을 때 (3.16): R은 그 꼭짓점의 반지름, 변은 길이와 늘어나는 쪽(← 양쪽 →)을 골라 */
  async function editPolyLabel(t) {
    const el = cur(), q = el && userParts(el).find((x) => x.id === t.id);
    if (t.kind === 'hu' || t.kind === 'hv') { await holePosEdit(t); return; } // 구멍 자리 숫자 (3.17)
    if (t.kind === 'hs') { hsel = { id: t.id, i: t.i }; vsel = null; quickKey = ''; renderQuick(); render(); await holeEdit(); return; } // 구멍 크기 글자
    if (!q || q.s !== 'poly' || t.i >= q.pts.length) return;
    const i = t.i, P = absPts(q), n = P.length;
    if (t.kind === 'rad') { vsel = { id: q.id, k: 'v', i }; quickKey = ''; renderQuick(); render(); await vertexRound(0, true); return; }
    const A = P[i], B = P[(i + 1) % n], L0 = Math.hypot(B[0] - A[0], B[1] - A[1]), sd = edgeSides(P, i);
    let side = sd.def;
    const lab = (nm, j) => (nm ? (j ? `${esc(nm[1])} ${nm[0]}` : `${nm[0]} ${esc(nm[1])}`) : '양쪽');
    const pr = App.ui.dialog({
      title: `변 길이 (점 ${i + 1}→${((i + 1) % n) + 1})`,
      html: `<div class="field"><div class="field-box"><input id="dsNum" type="text" inputmode="decimal" enterkeyhint="done" value="${esc(String(r1(L0)))}" autocomplete="off" aria-label="변 길이"><span class="field-unit">mm</span></div></div>
        <div class="field"><span class="field-label">늘어나는 쪽</span><div class="seg-inline ds-side" role="radiogroup" aria-label="늘어나는 쪽">${sd.opts.map(([k, nm], j) => `<button type="button" class="seg-btn" role="radio" data-side="${k}" aria-checked="${k === side}">${lab(nm, j)}</button>`).join('')}</div></div>
        <p class="props-meta">지금 ${esc(fmt(L0))}. 고른 쪽 끝 점이 옮겨지고, 거기서 직각으로 이어진 변의 꼭짓점도 같이 옮겨져 모양이 그대로 늘어납니다. 1200-36 처럼 셈도 됩니다.</p>`,
      actions: [{ id: 'cancel', label: '취소' }, { id: 'ok', label: '바꾸기', primary: true }],
      onOpen(body) {
        body.querySelector('#dsNum').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); document.querySelector('#dialogFoot [data-id="ok"]').click(); } });
        body.querySelector('.ds-side').addEventListener('click', (e) => { const b = e.target.closest('[data-side]'); if (!b) return; side = b.dataset.side; body.querySelectorAll('.ds-side [data-side]').forEach((x) => x.setAttribute('aria-checked', String(x === b))); });
      },
    });
    const inp = document.querySelector('#dialogBody #dsNum');
    if (inp) { inp.focus(); inp.select(); } // 숫자를 바로 치게
    const r = await pr;
    if (r.id !== 'ok') return;
    const v = calc(r.body.querySelector('#dsNum').value);
    if (!Number.isFinite(v) || v < 1) { App.ui.toast('1mm 넘는 길이를 넣어 주세요.'); return; }
    if (Math.abs(v - L0) < 0.05) return;
    setEdgeLen(cur(), q.id, i, v, side);
  }
  /** 부재 하나를 축 하나로 d만큼 */
  function moved(q, sh) {
    if (q.s === 'bar') return { a: q.a.map((v, i) => r1(v + sh[i])), b: q.b.map((v, i) => r1(v + sh[i])) };
    return { x: r1(q.x + sh[0]), y: r1(q.y + sh[1]), z: r1(q.z + sh[2]) };
  }
  function shiftBy(el, q, ax, d, label) {
    if (!d) return;
    const sh = [0, 0, 0]; sh[ax] = d;
    setPart(el, q.id, moved(q, sh), label);
  }

  /** 꼭짓점을 끈 뒤: 이웃 점과 3mm 안으로 겹치거나 두 이웃을 잇는 선 위(1.5mm 안)에 놓였으면 그 점을 없앰 (셋은 남김) */
  function tidyPoly(g) {
    const el = App.doc.get(g.el.id), q = el && userParts(el).find((x) => x.id === g.id);
    if (!q || q.s !== 'poly' || q.pts.length <= 3) return;
    const n = q.pts.length, i = g.h.i, p = q.pts[i], a = q.pts[(i + n - 1) % n], b = q.pts[(i + 1) % n];
    const near = Math.min(Math.hypot(p[0] - a[0], p[1] - a[1]), Math.hypot(p[0] - b[0], p[1] - b[1])), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const off = Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l, t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (l * l);
    if (!(near < 3 || (off < 1.5 && t > 0 && t < 1))) return;
    App.doc.update(el.id, { parts: userParts(el).map((x) => (x.id === q.id ? { ...x, ...dropVertex(q, i) } : x)) });
  }
  /** 다각형에서 꼭짓점 i를 뺀 고친 값 (둥근 모서리·휜 변 목록도 맞춰 줄임 — 합쳐진 변은 곧게) */
  /** A→B 변을 V를 지나는 호로 휠 때의 깊이 (점 차례로 갈 때 왼쪽이 +). V가 변 옆에 있지 않으면 0 */
  function arcThrough(A, V, B) {
    const dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy);
    if (L < 1e-6) return 0;
    const tx = dx / L, ty = dy / L, mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2, x = (V[0] - mx) * tx + (V[1] - my) * ty, y = -(V[0] - mx) * ty + (V[1] - my) * tx;
    if (Math.abs(y) < 1e-6 || Math.abs(x) >= L / 2) return 0;
    const k = (x * x + y * y - (L * L) / 4) / (2 * y), s = k + Math.sign(y) * Math.hypot(L / 2, k);
    return r1(Math.max(-0.95 * L, Math.min(0.95 * L, s)));
  }
  /** 꼭짓점 i를 지움. 양쪽 변이 같은 쪽으로 휘었으면(‘점 넣기’로 나눈 호 따위) 합친 변은 그 점을 지나는 호로, 아니면 곧게 */
  function dropVertex(q, i) {
    const n = q.pts.length, P = absPts(q), abs = P.filter((_, k) => k !== i), more = {};
    if (Array.isArray(q.rv)) more.rv = q.rv.filter((_, k) => k !== i);
    if (Array.isArray(q.bw)) {
      const bw = q.bw.slice(), ip = (i + n - 1) % n, b1 = +bw[ip] || 0, b2 = +bw[i] || 0;
      bw[ip] = Math.abs(b1) > 0.05 && Math.abs(b2) > 0.05 && Math.sign(b1) === Math.sign(b2) ? arcThrough(P[ip], P[i], P[(i + 1) % n]) : 0;
      bw.splice(i, 1);
      more.bw = bw.some((b) => Math.abs(b) > 0.05) ? bw : undefined;
    }
    if (more.rv && !more.rv.some((r) => r > 0)) more.rv = undefined;
    return refit(q, abs, more);
  }
  let cycleTip = false, vselTip = false, hselTip = false;
  let closeShow = () => {};
  /** 접어 둔 휴대폰 화면: 위 막대에서 고른 뒤 막대를 닫음 */
  const closeTopBar = () => { if (App.ui.bars) App.ui.bars.set('top', false); }; // 휴대폰의 설계물·표시 메뉴 닫기 (init에서 채움)
  /** 함께 옮기기 준비 (3.18): 끄는 동안 쓸 처음 모양들과 둘레 상자 */
  function groupDrag(el, ids) {
    const set = new Set(ids), origs = {};
    userParts(el).forEach((q) => { if (set.has(q.id)) origs[q.id] = JSON.parse(JSON.stringify(q)); });
    return { ids: Object.keys(origs), origs, box: pickBox(el, ids) };
  }
  let pickTipShown = false;
  /** 처음 둘 이상을 함께 골랐을 때 한 번: 할 수 있는 것 */
  function pickTip() {
    const n = picks().length;
    if (pickTipShown || n < 2) return;
    pickTipShown = true;
    App.ui.toast(App.pointerTouch
      ? `${n}개를 함께 골랐습니다 — 고른 부재를 끌면 함께 옮겨집니다. 더 누르면 더해지고 빠지며, 빈 곳을 끌면 상자로 고릅니다 (화면 이동은 두 손가락).`
      : `${n}개를 함께 골랐습니다 — 끌거나 화살표로 함께 옮깁니다. Ctrl+D 복제 · Delete 지우기 · Shift+끌기는 상자로 더 고르기.`);
  }
  /** 상자로 고르기 (3.18): 상자 안에 통째로 든 직접 넣은 부재를 함께 고른 것에 더함 */
  function boxPick(b) {
    const el = cur();
    if (!el) return 0;
    const L = DD().layout(el), vis = DD().visNow(el, true), x0 = Math.min(b.a.x, b.b.x), x1 = Math.max(b.a.x, b.b.x), y0 = Math.min(b.a.y, b.b.y), y1 = Math.max(b.a.y, b.b.y), e = 0.5;
    const shown = D().build(el).parts.filter((q) => q.user && !q.halo && (!vis || vis(q)));
    const inside = new Set(shown.filter((q) => {
      const sp = DD().partSpan(q, b.view), p0 = DD().paperOf(L, b.view, sp.lo[0], sp.lo[1]), p1 = DD().paperOf(L, b.view, sp.hi[0], sp.hi[1]);
      return Math.min(p0.x, p1.x) >= x0 - e && Math.max(p0.x, p1.x) <= x1 + e && Math.min(p0.y, p1.y) >= y0 - e && Math.max(p0.y, p1.y) <= y1 + e;
    }).map((q) => q.id));
    // 묶음 (3.19): 보이는 부재가 모두 상자 안에 든 묶음만 통째로
    const seen = new Set(shown.map((q) => q.id)), ids = [...new Set([...inside].filter((id) => unitOf(el, id).every((m) => inside.has(m) || !seen.has(m))).flatMap((id) => unitOf(el, id)))];
    if (!ids.length) { App.ui.toast(inside.size ? '묶음은 통째로 감싸야 골라집니다 — 상자를 더 크게 끄세요.' : '상자 안에 통째로 든 부재가 없습니다 — 고를 부재를 다 감싸게 끄세요.'); return 0; }
    const now = pickedIds(el).filter((id) => userParts(el).some((q) => q.id === id));
    const n = setPicks([...now, ...ids.filter((id) => !now.includes(id))]);
    pickTip();
    return n;
  }
  class DSelect {
    activate() { this.stopHold(); this.stopLong(); this.drag = null; this.pan = null; this.press = null; this.label = null; this.plab = null; this.xd = null; this.xtap = null; this.boxSel = null; this.toggleTap = null; this.lpDone = false; }
    stopHold() { if (this.hold) clearTimeout(this.hold); this.hold = 0; }
    stopLong() { if (this.lp) clearTimeout(this.lp); this.lp = 0; }
    /** 휴대폰에서 부재를 길게 누르면 (3.18): 그 부재를 함께 고른 것에 더하고 ‘함께 고르기’를 켬 — 떼기 전에 끌면 그만 */
    startLong(id, prev) {
      this.stopLong();
      this.lp = setTimeout(() => {
        this.lp = 0;
        if (!this.press || (this.drag && this.drag.started) || this.boxSel) return;
        this.lpDone = true; this.drag = null; this.stack = null; this.cellTap = null;
        pickMode = true;
        const u = unitOf(cur(), id); // 묶음이면 통째로 (3.19)
        setPicks(u.every((x) => prev.includes(x)) ? prev : lastAs([...prev.filter((x) => !u.includes(x)), ...u], id));
        try { if (navigator.vibrate) navigator.vibrate(12); } catch (_) { /* 진동이 없는 기기 */ }
        pickTip();
      }, 480);
    }
    /** 화살표를 꾹 누르면: 0.42초 뒤부터 한 칸씩 계속 (처음 8번은 0.11초, 그 뒤는 0.06초마다) — 한 번에 되돌려지게 한 묶음으로 */
    holdArrow(g) {
      this.stopHold();
      this.hold = setTimeout(() => {
        if (this.drag !== g || g.started) return;
        g.rep = 0;
        App.doc.begin(g.ids ? '함께 옮기기' : '부재 옮기기');
        const tick = () => {
          if (this.drag !== g || g.started) return;
          g.rep++;
          const el = App.doc.get(g.el.id), q = el && userParts(el).find((x) => x.id === g.id);
          if (!q) return;
          const sh = [0, 0, 0]; sh[g.h.ax] = g.h.sg * step;
          const on = g.ids ? new Set(g.ids) : new Set([g.id]); // 함께 고른 것이면 모두
          App.doc.update(el.id, { parts: userParts(el).map((x) => (on.has(x.id) ? { ...x, ...moved(x, sh) } : x)) });
          g.text = `${fmt(g.rep * step)} 옮김`; this.at = this.press && this.press.world;
          render();
          this.hold = setTimeout(tick, g.rep < 8 ? 110 : 60);
        };
        tick();
      }, 420);
    }
    down(ev) {
      const el = cur();
      this.stopHold();
      this.press = ev; this.drag = null; this.pan = null; this.label = null; this.plab = null; this.xd = null; this.xtap = null;
      this.stopLong(); this.boxSel = null; this.toggleTap = null; this.lpDone = false;
      if (!el) return;
      const s = App.plan.view.scale, w = ev.world, v = viewNow(), many = picks(el);
      // 치수 글자 (고른 부재의 크기·자리, 함께 고른 것의 둘레, 아무것도 안 골랐으면 전체 폭·높이): 누르고 떼면 숫자로 고침
      this.label = DD().tapDims().find((t) => (t.key === 'param' ? !sel : t.id === sel || (t.id === '@pick' && many.length > 0)) && w.x >= t.r.x0 && w.x <= t.r.x1 && w.y >= t.r.y0 && w.y <= t.r.y1) || null;
      // 고른 모양 판의 변 길이·R 글자 (3.16): 누르고 떼면 숫자로 고침 (손가락은 글자 둘레 조금 넓게)
      const lp = (App.pointerTouch ? 6 : 2) / s;
      this.plab = sel ? polyTaps.find((t) => t.id === sel && w.x >= t.r.x0 - lp && w.x <= t.r.x1 + lp && w.y >= t.r.y0 - lp && w.y <= t.r.y1 + lp) || null : null;
      if (this.plab) this.label = null;
      const h = DD().hit(el, w, 0, v, nearPx() / s, true); // 잠근 부재는 지나침 (3.20): 뒤 부재가 골라지거나, 빈 곳처럼 끌면 화면 이동
      // 1) 손잡이: 끌면 크기 (고른 부재 안을 누르면 옮기기가 먼저, 손잡이 바로 위면 크기). 끌지 않고 떼면 치수 글자 고치기
      const hs = sel ? handlesOf(el) : sizeHandles(el);
      let best = null, bd = hitPx() / s;
      hs.forEach((k) => { const d = Math.hypot(k.x - w.x, k.y - w.y); if (d < bd) { bd = d; best = k; } });
      if (best && this.plab && bd > (App.pointerTouch ? 11 : 7) / s) best = null; // 변 길이·R 글자 위: 손잡이 바로 위가 아니면 글자가 먼저
      const onSel = !!(h && h.part && h.part.id === sel);
      if (best && (!onSel || bd < (hitPx() * 0.5) / s)) {
        const orig = best.kind === 'size' ? { ...el.p } : JSON.parse(JSON.stringify(userParts(el).find((x) => x.id === sel)));
        this.drag = { el, kind: best.kind, h: best, view: best.view, id: sel, orig, started: false, ...(many.length ? groupDrag(el, many) : {}) };
        this.plab = null;
        if (best.kind === 'arw') this.holdArrow(this.drag);
        return;
      }
      // 2) 치수 글자 위: 끌면 화면 이동
      if (this.label || this.plab) { this.pan = { x: ev.x, y: ev.y }; return; }
      // 2-1) 설계 종류가 스스로 다루는 자리 (아트월의 구역·개구부·경계 손잡이): 그쪽이 받으면 여기서 끝
      const xk = ext(el);
      if (xk && xk.down && xk.down(this, el, ev, h)) return;
      // 2-2) 함께 고르기 (3.18): Shift·Ctrl을 누른 채, 또는 ‘함께 고르기’를 켜고 — 부재를 누르고 떼면 더하거나 빼고, 끌면 상자로 고름.
      //      ‘함께 고르기’에서 이미 고른 부재를 끌면 함께 옮김. 상자는 정면·평면·측면 그림 하나를 볼 때만 (아니면 화면 이동)
      const addKey = !!(ev.shift || ev.ctrl), boxView = ORTHO.includes(v) ? v : null;
      if (addKey || pickMode) {
        const part = h && h.part, now = pickedIds(el);
        if (part && !addKey && now.includes(part.id) && part.user && h.view !== 'iso') {
          const q0 = userParts(el).find((x) => x.id === part.id);
          this.toggleTap = part;
          this.drag = { el, kind: 'move', id: part.id, view: h.view, orig: JSON.parse(JSON.stringify(q0)), started: false, ...(now.length > 1 ? groupDrag(el, now) : {}) };
          return;
        }
        if (part) this.toggleTap = part;
        if (boxView) this.boxSel = { view: boxView, a: { x: w.x, y: w.y }, b: { x: w.x, y: w.y }, on: false };
        else this.pan = { x: ev.x, y: ev.y };
        return;
      }
      // 2-3) 함께 고른 부재를 누름: 끌면 함께 옮기고, 그냥 떼면 그 부재 하나만 고름
      if (many.length && h && h.part && many.includes(h.part.id) && h.view !== 'iso') {
        const q0 = userParts(el).find((x) => x.id === h.part.id);
        this.drag = { el, kind: 'move', id: h.part.id, view: h.view, orig: JSON.parse(JSON.stringify(q0)), started: false, reduce: true, ...groupDrag(el, many) };
        if (ev.touch) this.startLong(h.part.id, many);
        return;
      }
      // 3) 부재 고르기 → 직접 그린 부재는 끌어 옮김 (값으로 만든 부재는 끌면 화면 이동).
      //    이미 고른 부재가 이 자리 아래(다른 부재 뒤)에 있으면 그대로 두고, 손을 떼면 그 뒤 부재로 넘어감
      this.stack = null; this.cellTap = null;
      // 빈 칸의 안쪽(뒤판 위)을 누름: 뒤판보다 그 칸을 먼저 고름 (선반·서랍·문짝을 넣을 자리) — 같은 칸을 다시 누르면 뒤판이 골라짐. 끌면 화면 이동
      if (h && h.part && h.view === 'front' && h.at && h.part.id !== sel) {
        const c = cellAt(el, h.at[0], h.at[1]);
        if (c && behindCell(h.part, c) && !sameCell(c, cell)) { this.cellTap = c; this.pan = { x: ev.x, y: ev.y }; return; }
      }
      if (h && h.part) {
        const stack = DD().hitAll(el, w, v, nearPx() / s, true), under = sel ? stack.find((x) => x.id === sel) : null;
        const part = under || h.part;
        if (under && stack.length > 1) this.stack = stack;
        if (ev.touch && part.user) this.startLong(part.id, pickedIds(el).filter((x) => userParts(el).some((q) => q.id === x))); // 길게 누르면 함께 고르기 (3.18)
        // 묶음 (3.19): 묶인 부재를 누르면 묶음 전체를 고르고, 끌면 통째로 옮김 — 이미 그 묶음 안의 부재 하나를 골라 들어가 있으면 그 부재만
        const u = part.user ? unitOf(el, part.id) : [part.id];
        if (u.length > 1 && !(sel && !many.length && u.includes(sel))) {
          this.stack = null;
          setPicks(lastAs(u, part.id));
          groupTip();
          const q0 = h.view !== 'iso' ? userParts(el).find((x) => x.id === part.id) : null;
          if (q0) this.drag = { el, kind: 'move', id: q0.id, view: h.view, orig: JSON.parse(JSON.stringify(q0)), started: false, ...groupDrag(el, u) };
          else this.pan = { x: ev.x, y: ev.y };
          return;
        }
        if (sel !== part.id) { sel = part.id; formKey = ''; refreshPanes(); render(); }
        const q = part.user && h.view !== 'iso' ? userParts(el).find((x) => x.id === part.id) : null;
        if (q) this.drag = { el, kind: 'move', id: q.id, view: h.view, orig: JSON.parse(JSON.stringify(q)), started: false };
        else this.pan = { x: ev.x, y: ev.y };
      } else this.pan = { x: ev.x, y: ev.y };
    }
    move(ev) {
      if (this.xd) { const xk = ext(cur()); if (xk && xk.move) xk.move(this, ev); return; }
      if (this.lp && this.press && dragged(ev, this.press)) this.stopLong(); // 끌기 시작: 길게 누르기는 그만
      if (this.boxSel) { // 상자로 고르기 (3.18)
        if (!this.boxSel.on && !dragged(ev, this.press)) return;
        this.boxSel.on = true; this.boxSel.b = { x: ev.world.x, y: ev.world.y }; this.toggleTap = null;
        render(); return;
      }
      if (this.lpDone) { if (this.press && dragged(ev, this.press)) { this.pan = this.pan || { x: ev.x, y: ev.y }; } else return; } // 길게 눌러 고른 뒤 끌면 화면 이동
      if (this.pan) {
        if ((this.label || this.plab) && !dragged(ev, this.press)) return;
        if (this.toggleTap && dragged(ev, this.press)) this.toggleTap = null;
        this.label = null; this.plab = null;
        App.plan.view.panBy(ev.x - this.pan.x, ev.y - this.pan.y); this.pan = { x: ev.x, y: ev.y }; render(); return;
      }
      const g = this.drag;
      if (!g || !this.press || (!g.started && !dragged(ev, this.press))) return;
      this.label = null;
      if (g.kind === 'arw') { if (g.rep) return; this.stopHold(); g.kind = 'move'; g.lock = g.h.ax; } // 화살표를 끌면: 그 방향으로만 옮김 (꾹 눌러 계속 옮기는 중이면 그대로)
      if (g.kind === 'mid' && !g.started) { // 변 가운데: 휜 변(또는 골라 둔 변)이면 휘는 정도, 곧은 변이면 그 자리에 꼭짓점을 넣고 끔
        const o0 = g.orig, i = g.h.i, curvedE = Array.isArray(o0.bw) && Math.abs(+o0.bw[i] || 0) > 0.05, picked = vsel && vsel.id === g.id && vsel.k === 'e' && vsel.i === i;
        if (curvedE || picked) g.kind = 'bend';
        else {
          const n = o0.pts.length, P = absPts(o0), a = P[i], b = P[(i + 1) % n];
          P.splice(i + 1, 0, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
          const more = {};
          if (Array.isArray(o0.rv)) { more.rv = o0.rv.slice(); more.rv.splice(i + 1, 0, 0); }
          if (Array.isArray(o0.bw)) { more.bw = o0.bw.slice(); more.bw.splice(i + 1, 0, 0); }
          g.orig = { ...o0, ...refit(o0, P, more) }; g.kind = 'vtx'; g.h = { ...g.h, kind: 'vtx', i: i + 1 };
          if (vsel && vsel.id === g.id) vsel = null;
        }
      }
      if (!g.started) { g.started = true; App.doc.begin(g.ids && (g.kind === 'move' || g.kind === 'arw') ? '함께 옮기기' : g.kind === 'move' || g.kind === 'arw' ? '부재 옮기기' : g.kind === 'size' ? '크기 바꾸기' : g.kind === 'turn' ? '부재 돌리기' : g.kind === 'bend' ? '변 휘기' : g.kind === 'hole' ? '구멍 옮기기' : '부재 크기 바꾸기'); DD().freeze(g.el); if (g.kind === 'hole') { hsel = { id: g.id, i: g.h.i }; vsel = null; quickKey = ''; } }
      const { ha, va } = axesOf(g.view);
      const du = ev.world.x - this.press.world.x, dv = -(ev.world.y - this.press.world.y); // 종이의 y는 아래로, 부재의 세로 축은 위로
      const o = g.orig, step = ev.alt ? 1 : grid(), tol = (App.pointerTouch ? 10 : 7) / App.plan.view.scale, dz = (App.pointerTouch ? 8 : 3) / App.plan.view.scale;
      this.at = ev.world;
      const guides = (g.guides = []); // 다른 부재의 면에 붙은 자리 (분홍 안내선)
      if (g.kind === 'size') { // 값으로 만든 설계의 전체 폭·깊이·높이
        const k = g.h.key, v0 = Number(o[k]) || 0, d = g.h.ax === ha ? du : dv;
        const v = Math.max(k === 'T' ? 30 : 100, Math.min(30000, snapTo(v0 + d, Math.max(step, 10))));
        const cur0 = App.doc.get(g.el.id);
        if (cur0 && Number(cur0.p[k]) !== v) App.doc.update(g.el.id, { p: { ...o, [k]: v } });
        g.text = `${{ W: '폭', D: '깊이', T: '두께', H: '높이' }[k]} ${fmt(v)}`;
        render(); return;
      }
      let next;
      if (g.kind === 'turn') { // 돌리기: 가운데에서 본 각도가 바뀐 만큼 (5°씩, 15°·90°의 배수에 붙음, Alt는 1°씩)
        const ang = (pt) => Math.atan2(-(pt.y - g.h.cy), pt.x - g.h.cx), axk = VIEW_AX[g.view];
        let d = ((ang(ev.world) - ang(this.press.world)) * 180) / Math.PI;
        d = ((d % 360) + 540) % 360 - 180;
        const base = o.s === 'box' && D().tilted(o) && o.ra === axk ? o.rd : 0, tot = snapDeg(base + d, ev.alt);
        d = tot - base;
        next = D().rotateBy(o, axk, d);
        const one = o.s === 'box' && !D().rotated(o) && (!D().tilted(o) || o.ra === axk), nrm = ((((tot + 180) % 360) + 360) % 360) - 180;
        g.text = one ? (Math.abs(nrm) < 0.05 ? '곧게 (0°)' : `기울기 ${fmt(nrm)}°`) : `${d > 0 ? '+' : ''}${fmt(d)}° 돌림`;
      } else if (g.kind === 'vtx') { // 다각형 꼭짓점 (변 가운데를 끌면 그 자리에 꼭짓점이 생김)
        const base = g.orig, [ku, kv] = D().planeOf(base), abs = absPts(base), i = g.h.i, n = abs.length, o0 = abs[i].slice();
        // 붙는 차례: 거의 안 움직인 쪽은 그대로 → 같은 모양의 다른 꼭짓점과 가로·세로 줄 맞춤(수평·수직) → 다른 부재의 면 → 간격
        const lineUp = (k, val) => { if (ev.alt) return null; let best = null; abs.forEach((p, j) => { if (j === i) return; const d = p[k] - val; if (Math.abs(d) <= tol && (!best || Math.abs(d) < Math.abs(best.d) - 1e-9)) best = { d, j }; }); return best; };
        const pick1 = (k, axis, d0) => {
          if (Math.abs(d0) < dz && !ev.alt) return { v: o0[k], keep: true };
          const a = lineUp(k, o0[k] + d0);
          if (a) { guides.push({ axis, at: o0[k] + d0 + a.d, vx: a.j }); return { v: o0[k] + d0 + a.d, j: a.j }; }
          return { v: snap1(g.el, g.id, axis, o0[k] + d0, step, tol, ev.alt, guides) };
        };
        const U = pick1(0, ku, du), V = pick1(1, kv, dv);
        abs[i] = [r1(U.v), r1(V.v)];
        next = refit(base, abs);
        // 글: 꼭짓점 치수 표와 같은 값(조절점들의 왼쪽 아래에서 잰 가로·세로)과 줄을 맞춘 꼭짓점
        const bu = Math.min(...abs.map((p) => p[0])), bv = Math.min(...abs.map((p) => p[1]));
        const lev = V.j != null ? ` · 점 ${V.j + 1}과 수평` : '', plb = U.j != null ? ` · 점 ${U.j + 1}과 수직` : '';
        g.text = `점 ${i + 1} · ${fmt(abs[i][0] - bu)}, ${fmt(abs[i][1] - bv)}${lev}${plb}`;
      } else if (g.kind === 'hole') { // 구멍 (3.17): 가운데를 끌어 옮김 — 판 가운데 줄·다른 구멍과 줄 맞춤, 아니면 간격(판 끝에서 잰 값)에
        const base = g.orig, [ku, kv] = D().planeOf(base), lo = [base.x, base.y, base.z], z = [base.w, base.d, base.h], i = g.h.i, h = base.hl[i];
        const pick = (c, axis, d0) => {
          const key = c ? 'v' : 'u', c0 = h[key], mid = (c ? z[kv] : z[ku]) / 2;
          if (Math.abs(d0) < dz && !ev.alt) return c0;
          const val = c0 + d0;
          if (ev.alt) return r1(val);
          if (Math.abs(val - mid) <= tol) { guides.push({ axis, at: lo[axis] + mid }); return r1(mid); }
          let best = null;
          base.hl.forEach((o2, j) => { if (j === i) return; const d = o2[key] - val; if (Math.abs(d) <= tol && (best == null || Math.abs(d) < Math.abs(best))) best = d; });
          if (best != null) { guides.push({ axis, at: lo[axis] + val + best }); return r1(val + best); }
          return r1(snapTo(val, step));
        };
        const nu = pick(0, ku, du), nv = pick(1, kv, dv);
        next = { hl: base.hl.map((x, j) => (j === i ? { ...x, u: nu, v: nv } : x)) };
        const okH = D().holeRings({ ...base, ...next })[i].ok, en = holeEnds(g.view);
        g.text = `구멍 ${i + 1} · ${en[0]} ${fmt(nu)} · ${en[1]} ${fmt(nv)}${okH ? '' : ' · 뚫리지 않음'}`;
      } else if (g.kind === 'bend') { // 휜 변: 호 꼭대기를 끌어 휘는 정도 (변과 직각 방향으로 움직인 만큼, 0 가까이면 곧게)
        const P = absPts(o), i = g.h.i, A = P[i], B = P[(i + 1) % P.length], Lc = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, nx = -(B[1] - A[1]) / Lc, ny = (B[0] - A[0]) / Lc;
        let sv = ((Array.isArray(o.bw) && +o.bw[i]) || 0) + du * nx + dv * ny;
        sv = Math.max(-0.95 * Lc, Math.min(0.95 * Lc, ev.alt ? sv : snapTo(sv, step)));
        if (Math.abs(sv) < (App.pointerTouch ? 8 : 4) / App.plan.view.scale) sv = 0;
        const bw = Array.isArray(o.bw) && o.bw.length === P.length ? o.bw.slice() : P.map(() => 0);
        bw[i] = r1(sv);
        next = refit(o, P, { bw: bw.some((b) => Math.abs(b) > 0.05) ? bw : undefined });
        g.text = sv ? `휨 ${fmt(Math.abs(sv))}` : '곧은 변';
      } else if (g.kind === 'lbox') { // 기운 상자의 자기 축으로 늘이고 줄임 (반대쪽 끝은 그대로)
        const [ku, kv] = D().PLANE[o.ra], t = (o.rd * Math.PI) / 180, dir = g.h.la === 'u' ? [Math.cos(t), Math.sin(t)] : [-Math.sin(t), Math.cos(t)], k = g.h.la === 'u' ? ku : kv;
        const sz = [o.w, o.d, o.h], L0 = sz[k], along = (du * dir[0] + dv * dir[1]) * g.h.sg, Ln = Math.max(5, ev.alt ? r1(L0 + along) : snapTo(L0 + along, step)), dl = ((Ln - L0) / 2) * g.h.sg;
        const cen = [o.x + o.w / 2, o.y + o.d / 2, o.z + o.h / 2];
        cen[ku] += dir[0] * dl; cen[kv] += dir[1] * dl; sz[k] = Ln;
        next = { x: r1(cen[0] - sz[0] / 2), y: r1(cen[1] - sz[1] / 2), z: r1(cen[2] - sz[2] / 2), [SIZE[k]]: r1(Ln) };
        g.text = `${g.h.la === 'u' ? '길이' : '폭'} ${fmt(Ln)}`;
      } else if (g.kind === 'box') { // 모서리·변을 끌어 크기
        next = {};
        [[ha, du, g.h.sa], [va, dv, g.h.sb]].forEach(([ax, d, sg]) => {
          if (!sg) return;
          const lo = o[POS[ax]], hi = lo + o[SIZE[ax]];
          if (Math.abs(d) < dz) return; // 거의 안 움직인 쪽은 그대로 (손가락이 조금 비뚤어도 다른 치수가 붙어 바뀌지 않게)
          if (sg > 0) { const v = Math.max(lo + 5, snap1(g.el, g.id, ax, hi + d, step, tol, ev.alt, guides)); next[SIZE[ax]] = r1(v - lo); }
          else { const v = Math.min(hi - 5, snap1(g.el, g.id, ax, lo + d, step, tol, ev.alt, guides)); next[POS[ax]] = r1(v); next[SIZE[ax]] = r1(hi - v); }
        });
        const nq = { ...o, ...next };
        g.text = `${AXNAME[g.view][0]} ${fmt(nq[SIZE[ha]])} × ${AXNAME[g.view][1]} ${fmt(nq[SIZE[va]])}`;
      } else if (g.kind === 'end') { // 막대·LED 끝
        const P = o[g.h.end].slice(), Q = o[g.h.end === 'a' ? 'b' : 'a'];
        P[ha] = r1(snap1(g.el, g.id, ha, o[g.h.end][ha] + du, step, tol, ev.alt, guides));
        P[va] = r1(snap1(g.el, g.id, va, o[g.h.end][va] + dv, step, tol, ev.alt, guides));
        if (!ev.alt) { const ang = (Math.atan2(Math.abs(P[va] - Q[va]), Math.abs(P[ha] - Q[ha])) * 180) / Math.PI; if (ang < 4) P[va] = Q[va]; else if (ang > 86) P[ha] = Q[ha]; } // 거의 가로·세로면 곧게
        if (Math.hypot(P[0] - Q[0], P[1] - Q[1], P[2] - Q[2]) < 10) return;
        next = { [g.h.end]: P };
        g.text = `길이 ${fmt(Math.hypot(P[0] - Q[0], P[1] - Q[1], P[2] - Q[2]))}`;
      } else { // 옮기기: 다른 부재의 면에 붙고, 아니면 간격에. 함께 고른 것(3.18)은 그 둘레가 붙고 모두 같은 만큼 옮김
        const ob = g.ids ? g.box : o, skip = g.ids ? new Set(g.ids) : g.id;
        const cornersAt = (d0, d1) => { const sh = [0, 0, 0]; sh[ha] = d0; sh[va] = d1; return D().corners({ ...ob, ...moved(ob, sh) }); };
        const fit = (axis, d) => {
          if (Math.abs(d) < dz) return 0; // 거의 안 움직인 축은 그대로
          const c = cornersAt(axis === ha ? d : 0, axis === va ? d : 0), lo = Math.min(...c.map((p) => p[axis])), hi = Math.max(...c.map((p) => p[axis]));
          const faces = facesOf(g.el, skip, axis), f = ev.alt ? null : faceSnap([lo, hi], faces, tol);
          if (f != null) { const hitLo = faces.some((x) => Math.abs(x - (lo + f)) < 0.01); guides.push({ axis, at: hitLo ? lo + f : hi + f }); return d + f; }
          const base = Math.min(...D().corners(ob).map((p) => p[axis]));
          return snapTo(base + d, step) - base;
        };
        const sh = [0, 0, 0]; sh[ha] = g.lock === va ? 0 : fit(ha, du); sh[va] = g.lock === ha ? 0 : fit(va, dv); // 화살표로 끌면 그 방향으로만
        const how = g.lock != null ? `${fmt(Math.abs(sh[g.lock]))} 옮김 (${g.lock === ha ? '가로' : '세로'}로만)` : `${fmt(sh[ha])}, ${fmt(sh[va])} 옮김`;
        if (g.ids) {
          g.text = `${g.ids.length}개 함께 · ${how}`;
          App.doc.update(g.el.id, { parts: userParts(g.el).map((q) => (g.origs[q.id] ? { ...q, ...moved(g.origs[q.id], sh) } : q)) });
          render(); return;
        }
        next = moved(o, sh);
        g.text = how;
      }
      App.doc.update(g.el.id, { parts: userParts(g.el).map((q) => (q.id === g.id ? { ...q, ...next } : q)) });
      render();
    }
    up(ev) {
      const g = this.drag, press = this.press, lab = this.label, plab = this.plab;
      this.stopHold();
      this.pan = null; this.drag = null; this.press = null; this.label = null; this.plab = null;
      if (g && g.kind === 'arw' && g.rep) { App.doc.commit(); refreshPanes(); keepSoon(true); render(); return; } // 꾹 눌러 계속 옮긴 것: 한 묶음으로
      if (this.xd || this.xtap) { const xk = ext(cur()), xd = this.xd, xt = this.xtap; this.xd = null; this.xtap = null; if (xk && xk.up) xk.up(this, ev, press, xd, xt); return; }
      const bx = this.boxSel, tg = this.toggleTap, lpd = this.lpDone;
      this.stopLong(); this.boxSel = null; this.toggleTap = null; this.lpDone = false;
      if (g && g.started) {
        if (g.kind === 'vtx') tidyPoly(g); // 이웃 점에 겹치거나 한 줄에 놓인 꼭짓점은 없앰
        steady(() => { DD().freeze(null); App.doc.commit(); });
        if (['size', 'turn', 'vtx', 'bend', 'lbox', 'hole'].includes(g.kind)) { formKey = ''; quickKey = ''; }
        refreshPanes(); keepSoon(true); render(); return;
      }
      if (bx) { if (bx.on) boxPick(bx); else if (tg) { togglePick(tg.id); pickTip(); } render(); return; } // 상자로 고름 · 끌지 않았으면 누른 부재를 더하거나 뺌 (3.18)
      if (lpd) return; // 길게 눌러 이미 골랐음
      if (!press || dragged(ev, press)) { this.cellTap = null; return; }
      if (tg) { togglePick(tg.id); pickTip(); return; }
      if (g && g.kind === 'move' && g.reduce) { reducePick(g.id); return; } // 함께 고른 부재를 그냥 누름: 그 부재가 든 묶음으로, 바로 그 묶음이면 그 부재 하나만 (3.19)
      if (plab) { editPolyLabel(plab); return; }
      if (lab) { editDim(lab); return; }
      if (g && g.kind === 'arw') { const sh = [0, 0, 0]; sh[g.h.ax] = g.h.sg * step; const now = cur(), qq = now && userParts(now).find((x) => x.id === g.id); if (now && g.ids) { moveParts(now, g.ids, sh); keepSoon(true); return; } if (qq) { setPart(now, qq.id, moved(qq, sh), '부재 옮기기'); keepSoon(true); } return; } // 화살표를 누름: 한 칸 (함께 고른 것이면 모두)
      if (g && g.kind === 'turn') { tiltPart(g.view); return; }                                        // 돌리기 점을 누름: 각도를 숫자로
      if (g && g.kind === 'hole') { // 구멍 가운데를 누름 (3.17): 골라서 아래 막대에 크기·복제·지우기
        const same = hsel && hsel.id === g.id && hsel.i === g.h.i;
        hsel = same ? null : { id: g.id, i: g.h.i }; vsel = null;
        quickKey = ''; renderQuick(); render();
        if (!same && !hselTip) { hselTip = true; App.ui.toast('구멍을 골랐습니다 — 아래에서 크기·복제·지우기. 끌면 옮겨지고, 자리 숫자를 눌러 고쳐도 됩니다.'); }
        return;
      }
      if (g && (g.kind === 'vtx' || g.kind === 'mid')) {                                                // 꼭짓점·변을 누름: 골라서 아래 막대에 둥글게·곡선·지우기
        const k = g.kind === 'vtx' ? 'v' : 'e', same = vsel && vsel.id === g.id && vsel.k === k && vsel.i === g.h.i;
        vsel = same ? null : { id: g.id, k, i: g.h.i }; hsel = null;
        quickKey = ''; renderQuick(); render();
        if (!same && !vselTip) { vselTip = true; App.ui.toast(k === 'v' ? '꼭짓점을 골랐습니다 — 아래에서 둥글게 하거나 지웁니다. 끌면 옮겨집니다.' : '변을 골랐습니다 — 아래 ‘곡선으로’를 누른 뒤 가운데 점을 끌면 휘는 정도가 바뀝니다.'); }
        return;
      }
      if (g && g.kind !== 'move') return; // 손잡이를 눌렀다 뗌: 그대로
      if (vsel) { vsel = null; quickKey = ''; }
      if (hsel) { hsel = null; quickKey = ''; }
      const el = cur(), stack = this.stack;
      this.stack = null;
      if (stack && sel) { // 이미 고른 부재를 다시 누름: 그 자리 뒤에 있는 부재로 (끝이면 맨 앞으로)
        const i = stack.findIndex((x) => x.id === sel), nx = stack[(i + 1) % stack.length].id, u = unitOf(el, nx);
        if (u.length > 1 && !u.includes(sel)) setPicks(lastAs(u, nx)); // 뒤의 부재가 다른 묶음이면 그 묶음 (3.19)
        else { sel = nx; formKey = ''; refreshPanes(); render(); }
        if (!cycleTip) { cycleTip = true; App.ui.toast('같은 자리를 다시 누르면 뒤에 있는 부재가 골라집니다.'); }
        return;
      }
      if (this.cellTap) { const c = this.cellTap; this.cellTap = null; setCell(c); return; }
      const h = el ? DD().hit(el, ev.world, 0, viewNow(), nearPx() / App.plan.view.scale, true) : null;
      if (!h || !h.part) {
        if (sel) { sel = null; formKey = ''; refreshPanes(); }
        // 부재가 없는 곳: 판으로 둘러싸인 칸 안이면 그 칸을 고르고, 아니면 고른 칸을 품
        const c = h && h.view === 'front' && h.at ? cellAt(el, h.at[0], h.at[1]) : null;
        setCell(c);
        if (!c && el && lhCount(el).lock) { const raw = DD().hit(el, ev.world, 0, viewNow(), nearPx() / App.plan.view.scale); if (raw && raw.part && raw.part.lock) lockTip(); } // 잠근 부재를 누름 (3.20)
        renderQuick(); render();
      }
    }
    cancel() {
      this.stopHold();
      if (this.drag && this.drag.kind === 'arw' && this.drag.rep) App.doc.commit(); // 꾹 눌러 옮기던 것은 거기까지 남김
      if (this.drag && this.drag.started) { DD().freeze(null); App.doc.rollback(); }
      if (this.xd) { const xk = ext(cur()); if (xk && xk.cancel) xk.cancel(this, this.xd); }
      this.pan = null; this.drag = null; this.press = null; this.label = null; this.plab = null; this.stack = null; this.cellTap = null; this.xd = null; this.xtap = null;
      this.stopLong(); this.boxSel = null; this.toggleTap = null; this.lpDone = false;
      render();
    }
    escape() {
      if (picks().length) { pick = []; sel = null; pickMode = false; formKey = ''; quickKey = ''; refreshPanes(); render(); return true; } // 함께 고른 것부터 풂 (3.18)
      if (pickMode) { pickMode = false; quickKey = ''; renderQuick(); render(); return true; }
      if (hsel && hsel.id === sel) { hsel = null; quickKey = ''; renderQuick(); render(); return true; } // 고른 구멍부터 풂
      if (vsel && vsel.id === sel) { vsel = null; quickKey = ''; renderQuick(); render(); return true; } // 고른 꼭짓점·변부터 풂
      if (sel) { // 묶음 안의 부재 하나를 골라 들어가 있으면 먼저 그 묶음으로 (3.19)
        const el = cur(), u = el ? unitOf(el, sel) : [];
        if (u.length > 1) { setPicks(lastAs(u, sel)); return true; }
        sel = null; formKey = ''; refreshPanes(); render(); return true;
      }
      const xk = ext(cur());
      if (xk && xk.escape && xk.escape()) { quickKey = ''; renderQuick(); render(); return true; }
      return false;
    }
    overlay(plan) {
      const el = cur();
      polyTaps = [];
      if (!el || !isMode()) return;
      const ctx = plan.ctx, px = 1 / plan.view.scale, touch = !!App.pointerTouch;
      App.draw.worldTransform(plan);
      if (cell && cell.id === el.id && !sel && ['front', 'all'].includes(viewNow())) { // 고른 빈 칸: 옅은 청록 바탕 + 점선 테두리 + 크기
        const L = DD().layout(el), a = DD().paperOf(L, 'front', cell.x[0], cell.z[1]), z = DD().paperOf(L, 'front', cell.x[1], cell.z[0]);
        const col = plan.colors.accent || '#0b7285', w = z.x - a.x, h = z.y - a.y;
        ctx.save();
        ctx.globalAlpha = 0.14; ctx.fillStyle = col; ctx.fillRect(a.x, a.y, w, h);
        ctx.globalAlpha = 1; ctx.strokeStyle = col; ctx.lineWidth = 1.8 * px; ctx.setLineDash([7 * px, 5 * px]); ctx.strokeRect(a.x, a.y, w, h);
        const t = `${fmt(cell.x[1] - cell.x[0])} × ${fmt(cell.z[1] - cell.z[0])}`;
        ctx.setLineDash([]); ctx.font = `700 ${12.5 * px}px system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans KR", sans-serif`;
        if (ctx.measureText(t).width < w - 8 * px && h > 26 * px) { ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, a.x + w / 2, a.y + h / 2); }
        ctx.restore();
      }
      const xk = ext(el);
      if (xk && xk.overlay) { xk.overlay(plan, el, this); App.draw.worldTransform(plan); }
      const hs = sel ? handlesOf(el) : sizeHandles(el);
      const vq = vsel && vsel.id === sel ? userParts(el).find((x) => x.id === sel) : null;
      if (vq && vq.s === 'poly' && vsel.i < vq.pts.length) { // 고른 꼭짓점·변: 굵은 주황 테·선
        const view = FACE_VIEW[vq.ax] || 'front', L = DD().layout(el), P = absPts(vq), i = vsel.i;
        ctx.save(); ctx.setLineDash([]); ctx.strokeStyle = '#e8590c'; ctx.lineCap = 'round';
        if (vsel.k === 'v') { const p = DD().paperOf(L, view, P[i][0], P[i][1]); ctx.globalAlpha = 0.35; ctx.lineWidth = 7 * px; ctx.beginPath(); ctx.arc(p.x, p.y, (touch ? 15 : 11) * px, 0, Math.PI * 2); ctx.stroke(); }
        else {
          const A = P[i], B = P[(i + 1) % P.length], pts = [A, ...D().bulgePts(A, B, (Array.isArray(vq.bw) && +vq.bw[i]) || 0), B].map(([u, v]) => DD().paperOf(L, view, u, v));
          ctx.globalAlpha = 0.45; ctx.lineWidth = 7 * px; ctx.beginPath(); pts.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke();
        }
        ctx.restore();
      }
      const pq = sel ? userParts(el).find((x) => x.id === sel) : null;
      if (pq && pq.s === 'poly' && !D().rotated(pq)) polyDims(plan, el, pq, hs);
      const TEAL = plan.colors.accent || '#0b7285';
      hs.forEach((k) => {
        ctx.save();
        ctx.setLineDash([]);
        if (k.kind === 'arw') { // 화살표: 청록 동그라미에 흰 화살 (누르면 한 칸, 꾹 누르면 계속, 끌면 그 방향으로만)
          const r = (touch ? 12 : 9) * px, ang = { r: 0, u: -Math.PI / 2, l: Math.PI, d: Math.PI / 2 }[k.dir];
          ctx.beginPath(); ctx.arc(k.x, k.y, r, 0, Math.PI * 2); ctx.fillStyle = TEAL; ctx.globalAlpha = 0.92; ctx.fill(); ctx.globalAlpha = 1;
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6 * px; ctx.stroke();
          ctx.translate(k.x, k.y); ctx.rotate(ang);
          const a = r * 0.55;
          ctx.beginPath(); ctx.moveTo(-a, 0); ctx.lineTo(a, 0); ctx.moveTo(a - a * 0.7, -a * 0.7); ctx.lineTo(a, 0); ctx.lineTo(a - a * 0.7, a * 0.7);
          ctx.lineWidth = 2 * px; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
          ctx.restore();
          return;
        }
        if (k.kind === 'turn') { // 돌리기: 가운데에서 이어진 가는 점선 끝의 주황 동그라미(휜 화살)
          const r = (touch ? 12 : 9) * px;
          ctx.beginPath(); ctx.moveTo(k.cx, k.cy); ctx.lineTo(k.x, k.y); ctx.strokeStyle = 'rgba(232,89,12,0.45)'; ctx.lineWidth = 1.2 * px; ctx.setLineDash([4 * px, 3 * px]); ctx.stroke(); ctx.setLineDash([]);
          ctx.beginPath(); ctx.arc(k.cx, k.cy, 2.4 * px, 0, Math.PI * 2); ctx.fillStyle = 'rgba(232,89,12,0.7)'; ctx.fill();
          ctx.beginPath(); ctx.arc(k.x, k.y, r, 0, Math.PI * 2); ctx.fillStyle = '#e8590c'; ctx.fill(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2 * px; ctx.stroke();
          const a1 = Math.PI * 0.35, rr = r * 0.5, ex = k.x + rr * Math.cos(a1), ey = k.y + rr * Math.sin(a1);
          ctx.beginPath(); ctx.arc(k.x, k.y, rr, -Math.PI * 0.95, a1); ctx.lineWidth = 1.7 * px; ctx.lineCap = 'round'; ctx.stroke();
          ctx.beginPath(); ctx.moveTo(ex - r * 0.34, ey - r * 0.02); ctx.lineTo(ex, ey); ctx.lineTo(ex + r * 0.12, ey - r * 0.36); ctx.stroke();
          ctx.restore();
          return;
        }
        if (k.kind === 'size') { // 전체 크기: 청록 동그라미에 바깥쪽 화살
          const r = (touch ? 12 : 9) * px;
          ctx.beginPath(); ctx.arc(k.x, k.y, r, 0, Math.PI * 2);
          ctx.fillStyle = plan.colors.accent || '#0b7285'; ctx.fill();
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2 * px; ctx.stroke();
          ctx.translate(k.x, k.y); if (k.dir === 'v') ctx.rotate(-Math.PI / 2);
          const a = r * 0.55;
          ctx.beginPath(); ctx.moveTo(-a, 0); ctx.lineTo(a, 0); ctx.moveTo(a - a * 0.6, -a * 0.6); ctx.lineTo(a, 0); ctx.lineTo(a - a * 0.6, a * 0.6);
          ctx.moveTo(-a + a * 0.6, -a * 0.6); ctx.lineTo(-a, 0); ctx.lineTo(-a + a * 0.6, a * 0.6);
          ctx.lineWidth = 1.8 * px; ctx.lineCap = 'round'; ctx.stroke();
        } else if (k.kind === 'mid') { // 변 가운데: 곧은 변은 작은 네모 (끌면 꼭짓점이 생김), 휜 변은 작은 마름모 (끌면 휘는 정도)
          const r = (touch ? 5.5 : 4) * px;
          ctx.beginPath();
          if (k.curved) { ctx.moveTo(k.x, k.y - r * 1.3); ctx.lineTo(k.x + r * 1.3, k.y); ctx.lineTo(k.x, k.y + r * 1.3); ctx.lineTo(k.x - r * 1.3, k.y); ctx.closePath(); } else ctx.rect(k.x - r, k.y - r, r * 2, r * 2);
          ctx.fillStyle = k.curved ? '#ffe8cc' : 'rgba(255,255,255,0.92)'; ctx.fill();
          ctx.lineWidth = 1.5 * px; ctx.strokeStyle = '#e8590c'; ctx.stroke();
        } else if (k.kind === 'hole') { // 구멍 가운데 (3.17): 청록 테의 흰 점에 십자 — 고른 구멍은 청록으로 채움
          const r = (touch ? 8 : 5.5) * px, on = !!(hsel && hsel.id === sel && hsel.i === k.i), e = r * 0.55;
          ctx.beginPath(); ctx.arc(k.x, k.y, r, 0, Math.PI * 2); ctx.fillStyle = on ? TEAL : '#ffffff'; ctx.fill();
          ctx.lineWidth = 2.2 * px; ctx.strokeStyle = TEAL; ctx.stroke();
          ctx.beginPath(); ctx.moveTo(k.x - e, k.y); ctx.lineTo(k.x + e, k.y); ctx.moveTo(k.x, k.y - e); ctx.lineTo(k.x, k.y + e);
          ctx.lineWidth = 1.5 * px; ctx.strokeStyle = on ? '#ffffff' : TEAL; ctx.stroke();
        } else { // 부재 크기·막대 끝·꼭짓점: 흰 점에 주황 테
          const r = (touch ? 8 : 5.5) * px;
          ctx.beginPath(); ctx.arc(k.x, k.y, r, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff'; ctx.fill();
          ctx.lineWidth = 2.2 * px; ctx.strokeStyle = '#e8590c'; ctx.stroke();
        }
        ctx.restore();
      });
      const bs = this.boxSel;
      if (bs && bs.on) { // 상자로 고르는 중 (3.18): 옅은 청록 바탕 + 점선 네모
        const x = Math.min(bs.a.x, bs.b.x), y = Math.min(bs.a.y, bs.b.y), bw = Math.abs(bs.b.x - bs.a.x), bh = Math.abs(bs.b.y - bs.a.y);
        ctx.save();
        ctx.globalAlpha = 0.1; ctx.fillStyle = TEAL; ctx.fillRect(x, y, bw, bh);
        ctx.globalAlpha = 1; ctx.strokeStyle = TEAL; ctx.lineWidth = 1.5 * px; ctx.setLineDash([6 * px, 4 * px]); ctx.strokeRect(x, y, bw, bh);
        ctx.restore();
      }
      const g = this.drag;
      if (g && g.started && g.guides && g.guides.length && g.kind !== 'size') { // 다른 부재의 면에 붙은 자리: 분홍 안내선
        const L = DD().layout(el), { ha } = axesOf(g.view), vr = plan.view.worldRect(plan.width, plan.height);
        ctx.save();
        ctx.strokeStyle = '#e64980'; ctx.lineWidth = 1.4 * px; ctx.setLineDash([6 * px, 4 * px]);
        ctx.beginPath();
        g.guides.forEach((gd) => {
          if (gd.axis === ha) { const x = DD().paperOf(L, g.view, gd.at, 0).x; ctx.moveTo(x, vr.minY); ctx.lineTo(x, vr.maxY); }
          else { const y = DD().paperOf(L, g.view, 0, gd.at).y; ctx.moveTo(vr.minX, y); ctx.lineTo(vr.maxX, y); }
        });
        ctx.stroke();
        ctx.restore();
      }
      if (g && g.started && g.text) { // 끄는 동안: 크기·옮긴 거리 (손가락에 가리지 않게 위쪽에)
        const at = this.at || null;
        const t = g.text;
        ctx.save();
        ctx.font = `700 ${13 * px}px system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans KR", sans-serif`;
        const w = ctx.measureText(t).width + 14 * px, hgt = 22 * px;
        const vr = plan.view.worldRect(plan.width, plan.height);
        const x = Math.max(vr.minX + 6 * px, Math.min(vr.maxX - w - 6 * px, (at ? at.x : (vr.minX + vr.maxX) / 2) - w / 2)), y = Math.max(vr.minY + 70 * px, (at ? at.y : vr.minY + 90 * px) - (touch ? 70 : 34) * px);
        ctx.fillStyle = 'rgba(33,37,41,0.88)';
        ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, hgt, 6 * px); else ctx.rect(x, y, w, hgt); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText(t, x + 7 * px, y + hgt / 2);
        ctx.restore();
      }
    }
  }

  const UIFONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans KR", sans-serif';
  /** 글자 상자 (흰 바탕 둥근 네모 + 글자) — 종이 좌표, px는 화면 1픽셀 */
  function pill(ctx, t, x, y, px, col, bg = 'rgba(255,255,255,0.92)') {
    const w = ctx.measureText(t).width + 8 * px, h = 15 * px;
    ctx.fillStyle = bg; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x - w / 2, y - h / 2, w, h, 4 * px); else ctx.rect(x - w / 2, y - h / 2, w, h); ctx.fill();
    ctx.fillStyle = col; ctx.fillText(t, x, y + 0.5 * px);
    return w;
  }
  /** 그리는 중인 꺾은선 S의 변마다 길이 글자 자리 (3.16): 점들의 가운데에서 먼 쪽(모양의 바깥)에 선과 띄워 놓고,
      앞 글자와 겹치면 변을 따라 비키거나 반대쪽으로. ws: 글자 폭, hh: 높이, gap: 선과 띄울 틈, min: 이보다 짧은 변은 뺌 → [{x, y} | null] */
  function segLabelSpots(S, ws, hh, gap, min) {
    const n = S.length, cx = S.reduce((s, p) => s + p.x, 0) / n, cy = S.reduce((s, p) => s + p.y, 0) / n, placed = [];
    const hit = (r) => placed.some((o) => r.x0 < o.x1 && r.x1 > o.x0 && r.y0 < o.y1 && r.y1 > o.y0);
    return S.slice(1).map((b, i) => {
      const a = S[i], l = Math.hypot(b.x - a.x, b.y - a.y), w = ws[i];
      if (!(l >= min)) return null;
      const nx = -(b.y - a.y) / l, ny = (b.x - a.x) / l, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, dot = nx * (mx - cx) + ny * (my - cy);
      const s0 = Math.abs(dot) > 1e-6 * l ? Math.sign(dot) : 1, d = (Math.abs(nx) * w) / 2 + (Math.abs(ny) * hh) / 2 + gap;
      let best = null;
      [s0, -s0].some((s) => [0.5, 0.32, 0.68].some((t) => {
        const x = a.x + (b.x - a.x) * t + s * nx * d, y = a.y + (b.y - a.y) * t + s * ny * d, r = { x0: x - w / 2, x1: x + w / 2, y0: y - hh / 2, y1: y + hh / 2 };
        if (!best) best = { x, y, r };
        if (hit(r)) return false;
        best = { x, y, r };
        return true;
      }));
      placed.push(best.r);
      return { x: best.x, y: best.y };
    });
  }
  /** 선분 a→b에서 네모 r 안에 드는 부분 [t0, t1] (없으면 null) */
  function clipSeg(a, b, r) {
    let t0 = 0, t1 = 1;
    const dx = b.x - a.x, dy = b.y - a.y;
    for (const [p, q] of [[-dx, a.x - r.x0], [dx, r.x1 - a.x], [-dy, a.y - r.y0], [dy, r.y1 - a.y]]) {
      if (Math.abs(p) < 1e-12) { if (q < 0) return null; continue; }
      const t = q / p;
      if (p < 0) { if (t > t1) return null; if (t > t0) t0 = t; } else { if (t < t0) return null; if (t < t1) t1 = t; }
    }
    return t1 > t0 ? [t0, t1] : null;
  }
  /** 고른 모양 판의 치수: 뾰족한 꼭짓점 자리를 이은 가는 점선(둥근 꼭짓점의 점이 왜 윤곽 밖에 있는지), 변마다 길이(꼭짓점에서 꼭짓점까지),
      둥근 꼭짓점의 R(실제로 깎이는 반지름). 꼭짓점을 끄는 동안에도 따라 바뀜.
      글자는 변의 보이는 부분 가운데 바깥쪽에 (확대해도 화면 안에), 손잡이·다른 글자와 겹치면 안쪽으로, 그래도 겹치면 뺌 */
  let polyTaps = []; // 그림에 적은 고른 모양 판의 변 길이·R 글자 자리 { kind: 'edge'|'rad', i, id, view, r } — 누르면 숫자로 고침
  function polyDims(plan, el, q, hs = []) {
    const view = FACE_VIEW[q.ax] || 'front';
    if (!shownViews().includes(view) || !Array.isArray(q.pts) || q.pts.length < 3 || (q.pts.length > 40 && !(Array.isArray(q.hl) && q.hl.length))) return;
    const ctx = plan.ctx, sc = plan.view.scale, px = 1 / sc, L = DD().layout(el), P = absPts(q), n = P.length, S = P.map(([u, v]) => DD().paperOf(L, view, u, v));
    const area = S.reduce((t, p, i) => { const r = S[(i + 1) % n]; return t + p.x * r.y - r.x * p.y; }, 0), sg = area >= 0 ? 1 : -1; // 종이 좌표에서 바깥쪽 = sg·(dy, −dx)
    const vr = plan.view.worldRect(plan.width, plan.height), ins = plan.insets || {};
    const qb = document.getElementById('dsQuick'), qh = qb && !qb.hidden ? (qb.offsetHeight || 54) + 8 : 0;
    const box = { x0: vr.minX + ((ins.left || 0) + 6) * px, x1: vr.maxX - ((ins.right || 0) + 6) * px, y0: vr.minY + ((ins.top || 0) + 6) * px, y1: vr.maxY - ((ins.bottom || 0) + qh + 6) * px };
    // 손잡이 자리: 둥근 것(화살표·돌리기·꼭짓점)은 원, 변 가운데는 네모 — 글자 상자와 겹치는지
    const placed = hs.map((k) => { const r = (k.kind === 'arw' || k.kind === 'turn' ? 14 : k.kind === 'mid' ? 6 : 9.5) * px; return k.kind === 'mid' ? { x0: k.x - r, x1: k.x + r, y0: k.y - r, y1: k.y + r } : { cx: k.x, cy: k.y, r }; });
    const meets = (r, o) => { if (o.r == null) return r.x0 < o.x1 && r.x1 > o.x0 && r.y0 < o.y1 && r.y1 > o.y0; const dx = Math.max(r.x0 - o.cx, 0, o.cx - r.x1), dy = Math.max(r.y0 - o.cy, 0, o.cy - r.y1); return dx * dx + dy * dy < o.r * o.r; };
    const put = (t, x, y, col, tap) => {
      const w = ctx.measureText(t).width + 8 * px, h = 15 * px, r = { x0: x - w / 2, x1: x + w / 2, y0: y - h / 2, y1: y + h / 2 };
      if (r.x0 < box.x0 || r.x1 > box.x1 || r.y0 < box.y0 || r.y1 > box.y1 || placed.some((o) => meets(r, o))) return false;
      placed.push(r); pill(ctx, t, x, y, px, col);
      if (tap) polyTaps.push({ ...tap, id: q.id, view, r }); // 누르면 숫자로 고침 (3.16)
      return true;
    };
    ctx.save();
    if (D().curvy(q)) { ctx.strokeStyle = 'rgba(232,89,12,0.5)'; ctx.lineWidth = 1 * px; ctx.setLineDash([4 * px, 3 * px]); ctx.beginPath(); S.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); ctx.stroke(); ctx.setLineDash([]); }
    ctx.font = `700 ${11 * px}px ${UIFONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = 0; i < (n <= 40 ? n : 0); i++) {
      const a = S[i], b = S[(i + 1) % n], sl = Math.hypot(b.x - a.x, b.y - a.y), cl = sl > 0 ? clipSeg(a, b, box) : null;
      if (!cl || (cl[1] - cl[0]) * sl < 34 * px) continue; // 화면에 보이는 부분이 너무 짧음
      const t = fmt(Math.hypot(P[(i + 1) % n][0] - P[i][0], P[(i + 1) % n][1] - P[i][1])), tw = ctx.measureText(t).width + 8 * px;
      const nx = (sg * (b.y - a.y)) / sl, ny = (-sg * (b.x - a.x)) / sl, tm = (cl[0] + cl[1]) / 2, mx = a.x + (b.x - a.x) * tm, my = a.y + (b.y - a.y) * tm;
      const [au, av, curved] = edgeMid(q, P, i), ap = curved ? DD().paperOf(L, view, au, av) : null, bo = ap ? (ap.x - (a.x + b.x) / 2) * nx + (ap.y - (a.y + b.y) / 2) * ny : 0; // 휜 변: 호가 나간 만큼 비켜서
      const off = 8 * px + Math.abs(nx) * tw / 2 + Math.abs(ny) * 7.5 * px, span = cl[1] - cl[0];
      // 바깥쪽 가운데 → 바깥쪽에서 변을 따라 조금씩 비켜 → 안쪽 (작게 보여 손잡이가 몰려 있어도 어딘가엔 나오게)
      const tries = [0, -0.2, 0.2, -0.34, 0.34, -0.44, 0.44].map((d) => tm + d * span);
      [[1, 0], [1, 12], [-1, 0], [-1, 12]].some(([sd, ex]) => tries.some((tt) => { const o = off + ex * px + Math.max(0, sd * bo); return put(t, a.x + (b.x - a.x) * tt + sd * nx * o, a.y + (b.y - a.y) * tt + sd * ny * o, '#c2410c', { kind: 'edge', i }); }));
    }
    if (n <= 40 && Array.isArray(q.rv)) q.rv.forEach((r, i) => { // 둥근 꼭짓점: 호 안쪽에 R (실제로 깎이는 반지름), 자리가 없으면 조절점 바깥에
      if (!(r > 0)) return;
      const f = D().filletPts(P[(i + n - 1) % n], P[i], P[(i + 1) % n], r), bw = Array.isArray(q.bw) ? q.bw : [];
      if (!f || Math.abs(+bw[(i + n - 1) % n] || 0) > 0.05 || Math.abs(+bw[i] || 0) > 0.05) return;
      const m = f[Math.floor(f.length / 2)], mp = DD().paperOf(L, view, m[0], m[1]), vp = S[i], dl = Math.hypot(mp.x - vp.x, mp.y - vp.y) || 1, ux = (mp.x - vp.x) / dl, uy = (mp.y - vp.y) / dl;
      const t = `R${fmt(Math.round(Math.min(r, maxRound(P, i))))}`;
      [[mp, 16], [mp, 30], [vp, -22]].some(([o, k]) => put(t, o.x + ux * k * px, o.y + uy * k * px, '#7048e8', { kind: 'rad', i }));
    });
    const HR = D().holeRings(q);
    if (HR.length) { // 구멍 (3.17): 뚫리지 않는 것은 빨간 점선, 고른 것은 청록 테 + 왼쪽·아래 끝에서 가운데까지 치수(누르면 고침), 구멍마다 크기 글자(누르면 고침)
      const [ku, kv] = D().planeOf(q), lo = [q.x, q.y, q.z], u0 = lo[ku], v0 = lo[kv], TEAL = plan.colors.accent || '#0b7285', RED = '#c92a2a';
      const hi = hsel && hsel.id === q.id && hsel.i < HR.length ? hsel.i : -1;
      const RSs = HR.map(({ ring }) => ring.map(([u, v]) => DD().paperOf(L, view, u, v)));
      const ring = (RS) => { ctx.beginPath(); RS.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); };
      HR.forEach(({ ok }, i) => {
        if (ok && i !== hi) return;
        ctx.save();
        if (!ok) { ctx.strokeStyle = '#e03131'; ctx.lineWidth = 1.6 * px; ctx.setLineDash([5 * px, 4 * px]); ring(RSs[i]); ctx.stroke(); }
        if (i === hi) { ctx.setLineDash([]); ctx.strokeStyle = ok ? TEAL : RED; ctx.globalAlpha = 0.4; ctx.lineWidth = 6 * px; ring(RSs[i]); ctx.stroke(); }
        ctx.restore();
      });
      if (hi >= 0) { // 고른 구멍의 자리: 판 왼쪽(앞) 끝 → 가운데, 아래(앞) 끝 → 가운데
        const h = HR[hi].h, C = DD().paperOf(L, view, u0 + h.u, v0 + h.v), A = DD().paperOf(L, view, u0, v0 + h.v), B = DD().paperOf(L, view, u0 + h.u, v0);
        const wide = Math.abs(C.x - A.x) > 14 * px, tall = Math.abs(C.y - B.y) > 14 * px;
        ctx.save(); ctx.strokeStyle = TEAL; ctx.lineWidth = 1 * px; ctx.setLineDash([]); ctx.beginPath();
        if (wide) { ctx.moveTo(A.x, A.y); ctx.lineTo(C.x, C.y); ctx.moveTo(A.x, A.y - 5 * px); ctx.lineTo(A.x, A.y + 5 * px); }
        if (tall) { ctx.moveTo(B.x, B.y); ctx.lineTo(C.x, C.y); ctx.moveTo(B.x - 5 * px, B.y); ctx.lineTo(B.x + 5 * px, B.y); }
        ctx.stroke(); ctx.restore();
        if (wide) { const t = fmt(h.u); [-9, 9].some((dy) => put(t, (A.x + C.x) / 2, A.y + dy * px, TEAL, { kind: 'hu', i: hi })); }
        if (tall) { const t = fmt(h.v), tw = ctx.measureText(t).width + 8 * px; [1, -1].some((sd) => put(t, B.x + sd * (tw / 2 + 4 * px), (B.y + C.y) / 2, TEAL, { kind: 'hv', i: hi })); }
      }
      HR.forEach(({ h, ok }, i) => { // 크기 글자: 구멍 위 (안 되면 아래·오른쪽·왼쪽)
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        RSs[i].forEach((p) => { if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y; });
        const t = holeName(h), tw = ctx.measureText(t).width + 8 * px, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
        [[cx, y0 - 10 * px], [cx, y1 + 10 * px], [x1 + tw / 2 + 4 * px, cy], [x0 - tw / 2 - 4 * px, cy]].some(([x, y]) => put(t, x, y, ok ? TEAL : RED, { kind: 'hs', i }));
      });
    }
    ctx.restore();
  }
  /** 그리기 도구 공통: 어느 그림에서 시작했는지와 그 그림의 두 축 값 (그림 하나를 볼 때는 그 그림에서만) */
  function startAt(el, ev) {
    const B = D().build(el), v = viewNow();
    if (!B.parts.length) return { view: ORTHO.includes(v) ? v : 'front', at: [0, 0], empty: true, world: ev.world };
    if (v === 'iso') return null;
    const L = DD().layout(el);
    const h = DD().hit(el, ev.world, L.G * 0.45, v);
    return h ? { view: h.view, at: h.at, world: ev.world } : null;
  }
  const delta = (st, ev) => [ev.world.x - st.world.x, -(ev.world.y - st.world.y)];
  class DDraw {
    constructor(mode) { this.bar = mode === true; this.led = mode === 'led'; }
    activate() { this.st = null; this.cur = null; }
    down(ev) {
      const el = cur();
      if (!el || el.kind === 'model') { App.ui.toast(el ? '내려받은 모델에는 부재를 그릴 수 없습니다. ‘＋ 새 설계 → 자유 설계’에서 그리세요.' : '먼저 ‘＋ 새 설계’로 설계물을 만드세요.'); return; }
      this.st = startAt(el, ev);
      this.cur = ev;
      if (!this.st) App.ui.toast('정면도·평면도·측면도 안(또는 바로 옆)에서 끌어 그리세요.');
    }
    move(ev) { if (this.st) { this.cur = ev; render(); } }
    up(ev) {
      const st = this.st, el = cur();
      this.st = null; this.cur = null;
      render();
      if (!st || !el) return;
      const g = grid(), [du, dv] = delta(st, ev);
      const [ha, va] = AX()[st.view], ta = 3 - ha - va;
      const a0 = snapTo(st.at[0], g), b0 = snapTo(st.at[1], g), a1 = snapTo(st.at[0] + du, g), b1 = snapTo(st.at[1] + dv, g);
      const B = D().build(el), base = B.parts.length ? B.min[ta] : 0;
      if (this.led) { // LED 라인: 끈 대로 (거의 가로·세로면 곧게), 깊이는 앞면 바로 앞
        if (Math.hypot(a1 - a0, b1 - b0) < 30) { App.ui.toast('시작점에서 끝점까지 끌어 LED 라인을 그리세요.'); return; }
        const ang = (Math.atan2(Math.abs(b1 - b0), Math.abs(a1 - a0)) * 180) / Math.PI;
        const A = [0, 0, 0], Bp = [0, 0, 0];
        A[ha] = a0; A[va] = b0; Bp[ha] = ang > 86 ? a0 : a1; Bp[va] = ang < 4 ? b0 : b1;
        A[ta] = Bp[ta] = ta === 1 ? base - 5 : base;
        const sp = App.ledstrip.spec(el.p || {});
        addPart(el, { s: 'bar', n: 'LED 라인', m: 'ledline', role: 'lite', a: A, b: Bp, lt: sp.type, k: sp.k, pf: sp.prof }, 'LED 라인 그리기');
        if (st.empty) App.plan.fitToContent();
        return;
      }
      if (!this.bar) {
        const S = D().sheet(App.current.dsSheet || 'ply18');
        const lo = [0, 0, 0], size = [0, 0, 0];
        lo[ha] = Math.min(a0, a1); lo[va] = Math.min(b0, b1); lo[ta] = base;
        size[ha] = Math.abs(a1 - a0); size[va] = Math.abs(b1 - b0); size[ta] = S.t;
        if (size[ha] < 10 || size[va] < 10) { App.ui.toast('끌어서 판의 크기를 정하세요 (10mm 넘게).'); return; }
        addPart(el, { s: 'box', n: '판', m: S.id, x: lo[0], y: lo[1], z: lo[2], w: size[0], d: size[1], h: size[2] }, '판 그리기');
      } else {
        const M = D().bar(App.current.dsBar || 'sq50');
        const len = Math.hypot(a1 - a0, b1 - b0);
        if (len < 20) { App.ui.toast('시작점에서 끝점까지 끌어 막대의 길이를 정하세요.'); return; }
        const ang = (Math.atan2(Math.abs(b1 - b0), Math.abs(a1 - a0)) * 180) / Math.PI;
        if (ang < 4 || ang > 86) {
          // 곧은 막대: 끈 선이 가운데가 되게
          const along = ang < 4 ? ha : va, across = ang < 4 ? va : ha;
          const axis = 'xyz'[along], p = [0, 0, 0];
          const lo = along === ha ? Math.min(a0, a1) : Math.min(b0, b1), fixed = along === ha ? b0 : a0;
          const probe = D().rail('막대', M.id, axis, 0, 0, 0, len);
          const dims = [probe.w, probe.d, probe.h];
          p[along] = lo; p[across] = fixed - dims[across] / 2; p[ta] = base;
          addPart(el, { s: 'box', n: '막대', m: M.id, x: p[0], y: p[1], z: p[2], w: dims[0], d: dims[1], h: dims[2] }, '막대 그리기');
        } else {
          const A = [0, 0, 0], Bp = [0, 0, 0];
          A[ha] = a0; A[va] = b0; A[ta] = base + M.sw / 2;
          Bp[ha] = a1; Bp[va] = b1; Bp[ta] = base + M.sw / 2;
          addPart(el, { s: 'bar', n: '버팀대', m: M.id, a: A, b: Bp }, '막대 그리기');
        }
      }
      if (st.empty) App.plan.fitToContent();
    }
    cancel() { this.st = null; this.cur = null; render(); }
    escape() { if (this.st) { this.cancel(); return true; } return false; }
    overlay(plan) {
      if (!this.st || !this.cur) return;
      const ctx = plan.ctx, px = 1 / plan.view.scale;
      App.draw.worldTransform(plan);
      const a = this.st.world, b = this.cur.world;
      ctx.strokeStyle = plan.colors.accent || '#e8590c'; ctx.fillStyle = ctx.strokeStyle; ctx.lineWidth = 1.6 * px; ctx.setLineDash([6 * px, 4 * px]);
      ctx.beginPath();
      if (this.bar) { ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); } else ctx.rect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
      ctx.stroke();
      ctx.setLineDash([]);
      const text = this.bar ? `${fmt(Math.hypot(b.x - a.x, b.y - a.y))}` : `${fmt(Math.abs(b.x - a.x))} × ${fmt(Math.abs(b.y - a.y))}`;
      ctx.font = `700 ${12 * px}px system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans KR", sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
      ctx.fillText(text, b.x + 8 * px, b.y - 8 * px);
    }
  }

  /* ── 자유 모양: 점을 찍어 다각형 판 (처음 점을 다시 누르거나 ‘완료’·Enter·두 번 눌러 닫음, 점 지우기는 Backspace) ── */
  /** 종이 좌표 → 그 그림의 두 축 값 (부재 좌표) */
  function axesAt(L, view, w) {
    const m = L.min, s2 = L.s, G = L.G;
    if (view === 'top') return [w.x + m[0], -(w.y + s2.h + G) + m[1]];
    if (view === 'side') return [w.x - s2.w - G + m[1], -w.y + m[2]];
    return [w.x + m[0], -w.y + m[2]];
  }
  /** 입체(3D 작업 화면)에서 그리는 중인지 — 점 찍기·완료·점 지우기는 design-3d가 받음 */
  const pen3d = () => !!(App.design3d && App.design3d.active() && App.design3d.pen);
  /* ── 치수로 찍기 (3.16): 아래 막대의 길이 칸에 mm를 넣고 ← ↑ ↓ → (또는 ∠ 각도)를 누르면 앞 점에서 그만큼 떨어진 자리에 점.
     처음 점으로 돌아오면 닫혀 판이 됨. 줄은 ‘숫자’ 단추로 접고 펴며 이 기기에 기억. PC는 숫자를 치면 칸으로 가고 화살표 글쇠로 찍음 ── */
  let penNumOpen = (() => { try { return localStorage.getItem('hjdm.penNum') !== '0'; } catch (_) { return true; } })();
  let penLenText = '', penAng = 45, penEnterTip = false;
  const penLen = () => { const i = document.getElementById('dsPenLen'); return calc(i ? i.value : penLenText); };
  /** 그 종이 자리가 화면 밖(막대 뒤 포함)이면 그만큼만 옮겨 보여 줌 (확대는 그대로) */
  function seePaper(x, y) {
    const plan = App.plan, sc = plan.view.scale, vr = plan.view.worldRect(plan.width, plan.height), ins = plan.insets || {}, m = 30 / sc;
    const qb = document.getElementById('dsQuick'), qh = qb && !qb.hidden ? (qb.offsetHeight || 54) + 8 : 0;
    const x0 = vr.minX + (ins.left || 0) / sc + m, x1 = vr.maxX - (ins.right || 0) / sc - m, y0 = vr.minY + (ins.top || 0) / sc + m, y1 = vr.maxY - ((ins.bottom || 0) + qh) / sc - m;
    if (x1 <= x0 || y1 <= y0) return;
    const dx = x < x0 ? x0 - x : x > x1 ? x1 - x : 0, dy = y < y0 ? y0 - y : y > y1 ? y1 - y : 0;
    if (dx || dy) { plan.view.panBy(dx * sc, dy * sc); render(); }
  }
  /** 앞 점에서 (화면 오른쪽, 위) mm만큼 떨어진 자리에 점 — 그림(평면 그림)과 입체 둘 다. true | 'closed' | false */
  function penStep(dx, dy) {
    const T = App.tools.current, r = pen3d() ? App.design3d.pen.step(dx, dy) : T && typeof T.step === 'function' ? T.step(dx, dy) : false;
    if (r === true) { const i = document.getElementById('dsPenLen'); if (i && document.activeElement === i) i.select(); } // 같은 길이로 또 찍거나 바로 새 숫자를 치게
    return r;
  }
  function penDir(dir) {
    const L = penLen(), d = { r: [1, 0], l: [-1, 0], u: [0, 1], d: [0, -1] }[dir];
    if (!d) return false;
    if (!(L >= 1)) { App.ui.toast('먼저 길이(mm)를 넣으세요 — 그다음 방향을 누르면 앞 점에서 그만큼 떨어진 자리에 점이 찍힙니다.'); const i = document.getElementById('dsPenLen'); if (i) i.focus(); return false; }
    return penStep(d[0] * L, d[1] * L);
  }
  /** 각도로 찍기: 길이와 각도(오른쪽 0°, 위 90°)를 넣어 */
  async function penAngle() {
    const L0 = penLen();
    const pr = App.ui.dialog({
      title: '각도로 찍기',
      html: `<div class="field"><label class="field-label" for="dsPaL">길이</label><div class="field-box"><input id="dsPaL" type="text" inputmode="decimal" enterkeyhint="next" value="${Number.isFinite(L0) && L0 > 0 ? esc(String(r1(L0))) : ''}" autocomplete="off"><span class="field-unit">mm</span></div></div>
        <div class="field"><label class="field-label" for="dsPaA">각도</label><div class="field-box"><input id="dsPaA" type="text" inputmode="decimal" enterkeyhint="done" value="${esc(String(penAng))}" autocomplete="off"><span class="field-unit">°</span></div>
        <div class="seg-inline ds-pa-chips">${[30, 45, 60, 120, 135, 150, -30, -45, -60, -120, -135, -150].map((a) => `<button type="button" class="seg-btn" data-ang="${a}">${a}°</button>`).join('')}</div></div>
        <p class="props-meta">오른쪽이 0°, 위가 90°, 왼쪽이 180°, 아래가 −90°입니다. 앞 점에서 그 각도로 길이만큼 떨어진 자리에 점을 찍습니다.</p>`,
      actions: [{ id: 'cancel', label: '취소' }, { id: 'ok', label: '찍기', primary: true }],
      onOpen(body) {
        body.querySelector('.ds-pa-chips').addEventListener('click', (e) => { const b = e.target.closest('[data-ang]'); if (b) body.querySelector('#dsPaA').value = b.dataset.ang; });
        body.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229 && e.target.tagName === 'INPUT') { e.preventDefault(); if (e.target.id === 'dsPaL') body.querySelector('#dsPaA').focus(); else document.querySelector('#dialogFoot [data-id="ok"]').click(); } });
      },
    });
    const first = document.querySelector(Number.isFinite(L0) && L0 > 0 ? '#dialogBody #dsPaA' : '#dialogBody #dsPaL');
    if (first) { first.focus(); first.select(); }
    const r = await pr;
    if (r.id !== 'ok') return false;
    const L = calc(r.body.querySelector('#dsPaL').value), a = calc(r.body.querySelector('#dsPaA').value);
    if (!(L >= 1)) { App.ui.toast('1mm 넘는 길이를 넣어 주세요.'); return false; }
    if (!Number.isFinite(a)) { App.ui.toast('각도를 숫자로 넣어 주세요.'); return false; }
    penAng = Math.round(a * 100) / 100; penLenText = String(r1(L));
    const i = document.getElementById('dsPenLen'); if (i) i.value = penLenText;
    const t = (a * Math.PI) / 180, dx = Math.abs(Math.cos(t)) < 1e-9 ? 0 : L * Math.cos(t), dy = Math.abs(Math.sin(t)) < 1e-9 ? 0 : L * Math.sin(t);
    return penStep(dx, dy);
  }
  /** PC: 그리는 중에 숫자를 치면 길이 칸으로 (보기 바꾸기 1~6 글쇠 대신) */
  function penKey(e) {
    if (App.ui.tool !== 'dpen' || !penNumOpen || !/^[0-9.]$/.test(e.key)) return false;
    const i = document.getElementById('dsPenLen');
    if (!i || !i.offsetParent) return false;
    i.focus(); i.value = e.key; penLenText = i.value;
    return true;
  }
  class DPen {
    constructor() { this.pts = []; this.view = null; this.L = null; this.hov = null; this.press = null; this.lastUp = null; }
    activate() { this.pts = []; this.view = null; this.L = null; this.hov = null; this.press = null; this.lastUp = null; if (App.design3d && App.design3d.pen) App.design3d.pen.reset(); quickKey = ''; renderQuick(); }
    deactivate() { this.pts = []; if (App.design3d && App.design3d.pen) App.design3d.pen.reset(); quickKey = ''; }
    /** 눌린 자리의 점: 간격에 붙이고, 앞 점에서 가로·세로·45°쯤이면 그 방향으로, 처음 점 가까이면 처음 점 (닫힘) */
    pick(ev) {
      const el = cur();
      if (!el || el.kind === 'model') return null;
      let view = this.view;
      if (!view) {
        const v = viewNow();
        if (ORTHO.includes(v)) view = v;
        else { const st = startAt(el, ev); if (!st) return null; view = st.view; }
      }
      const L = this.L || DD().layout(el), raw = axesAt(L, view, ev.world), sc = App.plan.view.scale, g = ev.alt ? 1 : grid();
      if (this.pts.length >= 3) { const f = this.pts[0], fp = DD().paperOf(L, view, f[0], f[1]); if (Math.hypot(fp.x - ev.world.x, fp.y - ev.world.y) < hitPx() / sc) return { view, L, at: f.slice(), close: true }; }
      let at = [snapTo(raw[0], g), snapTo(raw[1], g)], diag = false;
      const last = this.pts[this.pts.length - 1], lines = [];
      if (last && !ev.alt) { // 앞 점에서 가로·세로·45°에 가까우면 그 방향으로 (길이는 그대로)
        const dx = raw[0] - last[0], dy = raw[1] - last[1], len = Math.hypot(dx, dy), ang = Math.atan2(dy, dx), k = Math.round(ang / (Math.PI / 4)) * (Math.PI / 4);
        if (len > 1 && Math.abs(ang - k) < (6 * Math.PI) / 180) {
          const l2 = snapTo(len, g); at = [r1(last[0] + Math.cos(k) * l2), r1(last[1] + Math.sin(k) * l2)];
          if (Math.abs(Math.cos(k)) < 1e-6) at[0] = last[0]; else if (Math.abs(Math.sin(k)) < 1e-6) at[1] = last[1]; else diag = true;
        }
      }
      if (!ev.alt && !diag && this.pts.length >= 2) { // 앞서 찍은 점(앞 점 말고)과 가로·세로 줄 맞춤: 네모·대칭 모양이 정확히 닫히게
        const tol = (App.pointerTouch ? 10 : 6) / sc;
        [0, 1].forEach((k) => {
          if (last && at[k] === last[k]) return; // 앞 점과 같은 줄로 이미 맞춤
          let best = null;
          this.pts.slice(0, -1).forEach((p) => { const d = Math.abs(p[k] - raw[k]); if (d <= tol && (!best || d < best.d)) best = { d, p }; });
          if (best) { at[k] = best.p[k]; lines.push({ k, p: best.p }); }
        });
      }
      return { view, L, at, lines };
    }
    hover(ev) { if (!ev) { this.hov = null; render(); return; } this.hov = this.pts.length ? this.pick(ev) : null; render(); }
    down(ev) {
      const el = cur();
      if (!el || el.kind === 'model') { App.ui.toast(el ? '내려받은 모델에는 그릴 수 없습니다. ‘＋ 새 설계 → 자유 설계’에서 그리세요.' : '먼저 ‘＋ 새 설계’로 설계물을 만드세요.'); return; }
      this.press = ev;
      if (this.pts.length) { this.hov = this.pick(ev); render(); }
    }
    move(ev) { if (this.press) { this.hov = this.pick(ev); render(); } }
    up(ev) {
      const press = this.press;
      this.press = null;
      if (!press) return;
      const p2 = this.pick(ev);
      if (!p2) { App.ui.toast('정면도·평면도·측면도(그림 하나를 보는 것이 좋음) 안에서 점을 찍으세요.'); return; }
      const now = Date.now(), dbl = this.lastUp && now - this.lastUp.t < 360 && Math.hypot(ev.x - this.lastUp.x, ev.y - this.lastUp.y) < (App.pointerTouch ? 22 : 8);
      this.lastUp = { t: now, x: ev.x, y: ev.y };
      if (p2.close || (dbl && this.pts.length >= 3)) { this.finish(); return; }
      if (dbl) return;
      if (!this.view) { this.view = p2.view; this.L = p2.L; }
      const last = this.pts[this.pts.length - 1];
      if (last && Math.hypot(p2.at[0] - last[0], p2.at[1] - last[1]) < 1) return; // 같은 자리
      if (this.pts.length >= 40) { App.ui.toast('점은 40개까지입니다 — ‘완료’를 누르세요.'); return; }
      this.pts.push(p2.at);
      this.hov = null;
      quickKey = ''; renderQuick(); render();
    }
    /** 치수로 찍기: 앞 점에서 (가로, 세로↑) mm만큼 떨어진 자리에 점. 처음 점으로 돌아오면 닫아서 판으로. true | 'closed' | false */
    step(dx, dy) {
      const last = this.pts[this.pts.length - 1], el = cur();
      if (!last || !this.view || !el || Math.hypot(dx, dy) < 1) return false;
      const at = [r1(last[0] + dx), r1(last[1] + dy)], f = this.pts[0];
      if (this.pts.length >= 3 && Math.hypot(at[0] - f[0], at[1] - f[1]) < 0.6) return this.finish() ? 'closed' : false;
      if (this.pts.some((p) => Math.hypot(p[0] - at[0], p[1] - at[1]) < 0.6)) { App.ui.toast('앞서 찍은 점과 같은 자리입니다.'); return false; }
      if (this.pts.length >= 40) { App.ui.toast('점은 40개까지입니다 — ‘완료’를 누르세요.'); return false; }
      this.pts.push(at); this.hov = null;
      renderQuick(); render();
      const p = DD().paperOf(this.L || DD().layout(el), this.view, at[0], at[1]);
      seePaper(p.x, p.y);
      return true;
    }
    /** 점 하나 지우기 (없으면 false) */
    undo() { if (pen3d()) return App.design3d.pen.undo(); if (!this.pts.length) return false; this.pts.pop(); if (!this.pts.length) { this.view = null; this.L = null; } quickKey = ''; renderQuick(); render(); return true; }
    cancel() { this.press = null; render(); }
    escape() { if (pen3d()) return App.design3d.pen.escape(); if (!this.pts.length) return false; this.pts = []; this.view = null; this.L = null; quickKey = ''; renderQuick(); render(); return true; }
    /** 닫아서 판으로: 다각형 판(그 그림을 보는 판, 두께는 고른 판재)을 넣고 고르기 도구로 */
    finish() {
      if (pen3d()) return App.design3d.pen.finish();
      const el = cur();
      if (!el || this.pts.length < 3) { if (this.pts.length) App.ui.toast('점을 세 개 넘게 찍어야 모양이 됩니다.'); return false; }
      let P = this.pts.map((p) => p.slice());
      if (signedArea(P) < 0) P = P.reverse(); // 반시계 차례로 맞춤
      if (Math.abs(signedArea(P)) < 100) { App.ui.toast('넓이가 거의 없는 모양입니다. 점을 넓게 찍어 주세요.'); return false; }
      // 놓는 깊이: 보는 쪽 겉면(정면은 앞, 평면은 위, 측면은 오른쪽)에 맞춰 안쪽으로 — 그 자리에 다른 부재가 있으면 겹치지 않게 그 바깥에 붙임
      const view = this.view || 'front', ax = VIEW_AX[view], ka = { front: 1, top: 2, side: 0 }[view], B = D().build(el), S = D().sheet(App.current.dsSheet || 'ply18'), t = S.t;
      let a0 = 0, hit = false;
      if (B.parts.length) {
        const out = view === 'front' ? -1 : 1, near = out < 0 ? B.min[ka] : B.max[ka], flush = out < 0 ? near : near - t, [ku, kv] = D().PLANE[ax];
        const lo = [0, 0, 0], hi = [0, 0, 0];
        lo[ku] = Math.min(...P.map((p) => p[0])); hi[ku] = Math.max(...P.map((p) => p[0])); lo[kv] = Math.min(...P.map((p) => p[1])); hi[kv] = Math.max(...P.map((p) => p[1])); lo[ka] = flush; hi[ka] = flush + t;
        hit = B.parts.some((q) => {
          if (q.hd || q.halo || q.role === 'lite') return false;
          const c = D().corners(q);
          for (let k = 0; k < 3; k++) { const mn = Math.min(...c.map((pt) => pt[k])), mx = Math.max(...c.map((pt) => pt[k])); if (Math.min(mx, hi[k]) - Math.max(mn, lo[k]) <= 0.5) return false; }
          return true;
        });
        a0 = hit ? (out < 0 ? near - t : near) : flush;
      }
      const Q = D().polyOn(ax, '모양 판', S.id, P, a0, t);
      const cross = P.some((a, i) => P.some((c, j) => { if (Math.abs(i - j) < 2 || (i === 0 && j === P.length - 1) || (j === 0 && i === P.length - 1)) return false; const b = P[(i + 1) % P.length], d = P[(j + 1) % P.length], o = (p, q2, r) => Math.sign((q2[0] - p[0]) * (r[1] - p[1]) - (q2[1] - p[1]) * (r[0] - p[0])); return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b); }));
      this.pts = []; this.view = null; this.L = null; this.hov = null;
      const made = addPart(el, { s: 'poly', n: '모양 판', m: S.id, x: Q.x, y: Q.y, z: Q.z, w: Q.w, d: Q.d, h: Q.h, pts: Q.pts, ...(ax === 'y' ? {} : { ax }), pg: true }, '모양 그리기');
      App.ui.pickTool('dselect');
      sel = made.id; formKey = ''; quickKey = '';
      refreshPanes(); renderQuick(); render();
      App.ui.toast(cross ? '선이 서로 엇갈려 있습니다 — 꼭짓점을 끌어 고치세요.' : `모양 판을 ${hit ? `다른 부재와 겹치지 않게 ${{ front: '앞', top: '위', side: '옆' }[view]}에 붙여 ` : ''}넣었습니다 — 꼭짓점을 끌어 고치고, 변 길이·R 글자를 누르면 숫자로 바꿉니다.`);
      return made;
    }
    overlay(plan) {
      if (!this.pts.length && !this.hov) return;
      const el = cur();
      if (!el) return;
      const ctx = plan.ctx, px = 1 / plan.view.scale, view = this.view || (this.hov && this.hov.view) || 'front', L = this.L || DD().layout(el), col = '#e8590c';
      App.draw.worldTransform(plan);
      const P = this.pts.map(([a, b]) => DD().paperOf(L, view, a, b)), h = this.hov && this.hov.at ? DD().paperOf(L, view, this.hov.at[0], this.hov.at[1]) : null;
      ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      if (P.length >= 2) { ctx.beginPath(); P.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); if (h) ctx.lineTo(h.x, h.y); if (h && this.hov.close) ctx.closePath(); ctx.fillStyle = 'rgba(232,89,12,0.10)'; ctx.fill(); }
      ctx.strokeStyle = col; ctx.lineWidth = 2 * px; ctx.beginPath(); P.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke();
      if (h && P.length) { ctx.setLineDash([6 * px, 4 * px]); ctx.beginPath(); ctx.moveTo(P[P.length - 1].x, P[P.length - 1].y); ctx.lineTo(h.x, h.y); ctx.stroke(); ctx.setLineDash([]); }
      if (h && this.hov.lines && this.hov.lines.length) { // 앞서 찍은 점과 줄을 맞춘 자리: 분홍 점선
        ctx.save(); ctx.strokeStyle = '#e64980'; ctx.lineWidth = 1.3 * px; ctx.setLineDash([5 * px, 4 * px]); ctx.beginPath();
        this.hov.lines.forEach((ln) => { const a = DD().paperOf(L, view, ln.p[0], ln.p[1]); ctx.moveTo(a.x, a.y); ctx.lineTo(h.x, h.y); });
        ctx.stroke(); ctx.restore();
      }
      P.forEach((p, i) => { const r = (i === 0 ? (App.pointerTouch ? 11 : 8) : App.pointerTouch ? 6 : 4.5) * px; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fillStyle = i === 0 && this.hov && this.hov.close ? col : '#ffffff'; ctx.fill(); ctx.lineWidth = 2 * px; ctx.strokeStyle = col; ctx.stroke(); });
      if (P.length >= 2) { // 찍은 변마다 길이 (그리는 동안 치수를 보며) — 그리는 모양의 바깥쪽에, 앞 글자와 겹치지 않게
        ctx.font = `700 ${10.5 * px}px ${UIFONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const T = P.slice(1).map((_, i) => fmt(Math.hypot(this.pts[i + 1][0] - this.pts[i][0], this.pts[i + 1][1] - this.pts[i][1])));
        segLabelSpots(P, T.map((t) => ctx.measureText(t).width + 8 * px), 15 * px, 3 * px, 40 * px).forEach((o, i) => { if (o) pill(ctx, T[i], o.x, o.y, px, '#c2410c'); });
      }
      if (h && P.length) { // 앞 점에서 길이·각도
        const last = this.pts[this.pts.length - 1], dx = this.hov.at[0] - last[0], dy = this.hov.at[1] - last[1], t = this.hov.close ? '닫기' : `${fmt(Math.hypot(dx, dy))} · ${fmt(Math.round(((Math.atan2(dy, dx) * 180) / Math.PI) * 10) / 10)}°`;
        ctx.font = `700 ${12 * px}px system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans KR", sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
        const w = ctx.measureText(t).width + 12 * px, x = h.x + 12 * px, y = h.y - 12 * px;
        ctx.fillStyle = 'rgba(33,37,41,0.85)'; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y - 20 * px, w, 20 * px, 5 * px); else ctx.rect(x, y - 20 * px, w, 20 * px); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.fillText(t, x + 6 * px, y - 4 * px);
      }
      ctx.restore();
    }
  }

  /** 선이 서로 엇갈리는 다각형인지 */
  const crossing = (P) => P.some((a, i) => P.some((c, j) => { if (Math.abs(i - j) < 2 || (i === 0 && j === P.length - 1) || (j === 0 && i === P.length - 1)) return false; const b = P[(i + 1) % P.length], d = P[(j + 1) % P.length], o = (p, q2, r) => Math.sign((q2[0] - p[0]) * (r[1] - p[1]) - (q2[1] - p[1]) * (r[0] - p[0])); return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b); }));
  /** 입체에서 그린 모양: 점들(ax 면 두 축의 절대 mm)로 모양 판을 넣음 — 면 자리 a에서 out(±1) 쪽으로 고른 판재 두께만큼. 넣은 부재(없으면 null) */
  function penShape(P0, ax, a, out) {
    const el = cur();
    if (!el || el.kind === 'model' || !Array.isArray(P0) || P0.length < 3 || !D().PLANE[ax]) return null;
    let P = P0.map((p) => [r1(+p[0]), r1(+p[1])]);
    if (signedArea(P) < 0) P = P.reverse(); // 반시계 차례로 맞춤
    if (Math.abs(signedArea(P)) < 100) { App.ui.toast('넓이가 거의 없는 모양입니다. 점을 넓게 찍어 주세요.'); return null; }
    const S = D().sheet(App.current.dsSheet || 'ply18'), t = S.t, a0 = out > 0 ? a : a - t;
    const Q = D().polyOn(ax, '모양 판', S.id, P, a0, t), cross = crossing(P);
    const made = addPart(el, { s: 'poly', n: '모양 판', m: S.id, x: Q.x, y: Q.y, z: Q.z, w: Q.w, d: Q.d, h: Q.h, pts: Q.pts, ...(ax === 'y' ? {} : { ax }), pg: true }, '모양 그리기');
    App.ui.pickTool('dselect');
    sel = made.id; formKey = ''; quickKey = '';
    refreshPanes(); renderQuick(); render();
    App.ui.toast(cross ? '선이 서로 엇갈려 있습니다 — 정면·평면·측면에서 꼭짓점을 끌어 고치세요.' : '모양 판을 넣었습니다 — 정면·평면·측면에서 꼭짓점을 끌어 고치거나, ‘편집’의 꼭짓점 치수에서 숫자로 고칩니다.');
    return made;
  }
  /* ── 재기: 두 점을 차례로 누르거나 끌어 길이·가로·세로를 잼. 부재의 구석·꼭짓점(둥근 꼭짓점의 뾰족한 자리 포함)·변 가운데·변 위에 붙고(Alt는 붙지 않음),
     아래 막대의 ‘남기기’로 그림·PDF에 치수(el.ms)로 남김. 남긴 치수의 숫자를 누르면 골라서 지움 ── */
  let msel = null; // 고른 남긴 치수 id
  let meas = null; // 지금 잰 것 (아직 남기지 않음): { view, a: [가로, 세로], b, ka, kb }
  const measures = (el) => (el && Array.isArray(el.ms) ? el.ms : []);
  const VIEW_AXN = { front: ['가로', '높이'], top: ['가로', '깊이'], side: ['깊이', '높이'] };
  /** 재는 점: 가까운 구석·꼭짓점 → 변 가운데 → 변 위 → 간격. { at: [가로, 세로] mm, kind: 'pt'|'mid'|'edge'|'grid'|'free' } */
  function measureSnap(el, view, w, free) {
    const L = DD().layout(el), sc = App.plan.view.scale, R = hitPx() / sc, raw = axesAt(L, view, w);
    if (free) return { at: [r1(raw[0]), r1(raw[1])], kind: 'free' };
    const shapes = DD().orthoShapes(L, view, null), face = VIEW_AX[view];
    let best = null;
    const take = (p, kind, rank) => { const d = Math.hypot(p.x - w.x, p.y - w.y), sc2 = d + rank * R * 0.35; if (d <= R && (!best || sc2 < best.s)) best = { p, d, kind, s: sc2 }; };
    shapes.forEach(({ q, poly }) => {
      const n = poly.length;
      poly.forEach((pp, i) => { take({ x: pp[0], y: pp[1] }, 'pt', 0); const r = poly[(i + 1) % n]; if (Math.hypot(r[0] - pp[0], r[1] - pp[1]) * sc > 36) take({ x: (pp[0] + r[0]) / 2, y: (pp[1] + r[1]) / 2 }, 'mid', 1); });
      if (q.s === 'poly' && (q.ax || 'y') === face && !D().rotated(q)) absPts(q).forEach(([u, v]) => take(DD().paperOf(L, view, u, v), 'pt', 0)); // 둥근 꼭짓점의 뾰족한 자리
      if (q.s === 'poly' && (q.ax || 'y') === face && !D().rotated(q)) (D().holesAbs(q) || []).forEach((h) => take(DD().paperOf(L, view, h.u, h.v), 'pt', 0)); // 구멍 가운데 (3.17)
    });
    if (!best) shapes.forEach(({ poly }) => { // 변 위 (가장 가까운 점)
      const n = poly.length;
      poly.forEach((pp, i) => {
        const r = poly[(i + 1) % n], dx = r[0] - pp[0], dy = r[1] - pp[1], l2 = dx * dx + dy * dy;
        if (l2 < 1e-9) return;
        const t = Math.max(0, Math.min(1, ((w.x - pp[0]) * dx + (w.y - pp[1]) * dy) / l2));
        take({ x: pp[0] + dx * t, y: pp[1] + dy * t }, 'edge', 2);
      });
    });
    if (best) { const a = axesAt(L, view, best.p); return { at: [r1(a[0]), r1(a[1])], kind: best.kind }; }
    const g = grid();
    return { at: [snapTo(raw[0], g), snapTo(raw[1], g)], kind: 'grid' };
  }
  /** 이 자리(종이)에 가까운 남긴 치수의 id */
  /** 남긴 치수를 고르는 자리: 숫자(선 가운데 위의 글자)와 그 아래 선 가운데. 끝점은 비워 둠 — 같은 구석에서 또 잴 수 있게 */
  function measureHit(el, w) {
    const L = DD().layout(el), v = viewNow(), px = 1 / App.plan.view.scale, pad = (App.pointerTouch ? 10 : 4) * px;
    let best = null, bd = Infinity;
    measures(el).forEach((m) => {
      if (v !== 'all' && m.v !== v) return;
      const r = DD().measureAt(L, m);
      if (!r) return;
      let ang = Math.atan2(r.B.y - r.A.y, r.B.x - r.A.x);
      if (ang > Math.PI / 2 + 1e-3) ang -= Math.PI; else if (ang < -Math.PI / 2 + 1e-3) ang += Math.PI;
      const dx = w.x - (r.A.x + r.B.x) / 2, dy = w.y - (r.A.y + r.B.y) / 2, c = Math.cos(ang), sn = Math.sin(ang);
      const lx = dx * c + dy * sn, ly = -dx * sn + dy * c, hw = ((fmt(r.len).length * 6.6 + 6) * px) / 2;
      if (Math.abs(lx) > hw + pad || ly < -15 * px - pad || ly > pad) return;
      const d = Math.hypot(lx, ly + 8 * px);
      if (d < bd) { bd = d; best = m.id; }
    });
    return best;
  }
  /** 재는 점 표시: 구석·꼭짓점은 채운 동그라미, 변 가운데는 세모, 변 위는 가위표, 간격은 작은 십자 */
  function snapMark(ctx, s, kind, px) {
    const r = (App.pointerTouch ? 6.5 : 5) * px;
    ctx.save(); ctx.setLineDash([]); ctx.lineWidth = 1.8 * px; ctx.strokeStyle = '#e8590c'; ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    if (kind === 'pt') { ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(s.x, s.y, r * 0.38, 0, Math.PI * 2); ctx.fillStyle = '#e8590c'; ctx.fill(); }
    else if (kind === 'mid') { ctx.moveTo(s.x, s.y - r); ctx.lineTo(s.x + r * 0.95, s.y + r * 0.7); ctx.lineTo(s.x - r * 0.95, s.y + r * 0.7); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    else if (kind === 'edge') { ctx.moveTo(s.x - r * 0.7, s.y - r * 0.7); ctx.lineTo(s.x + r * 0.7, s.y + r * 0.7); ctx.moveTo(s.x + r * 0.7, s.y - r * 0.7); ctx.lineTo(s.x - r * 0.7, s.y + r * 0.7); ctx.stroke(); }
    else { ctx.moveTo(s.x - r * 0.6, s.y); ctx.lineTo(s.x + r * 0.6, s.y); ctx.moveTo(s.x, s.y - r * 0.6); ctx.lineTo(s.x, s.y + r * 0.6); ctx.stroke(); }
    ctx.restore();
  }
  class DMeasure {
    constructor() { this.reset(); }
    reset() { this.press = null; this.start = null; this.first = null; this.drag = false; this.hov = null; }
    activate() { this.reset(); meas = null; msel = null; quickKey = ''; renderQuick(); render(); }
    deactivate() { this.reset(); meas = null; msel = null; quickKey = ''; render(); }
    /** 이 자리의 재는 점 (view를 주면 그 그림에서) */
    pt(ev, view0) {
      const el = cur();
      if (!el || el.kind === 'model') return null;
      let view = view0 || (ORTHO.includes(viewNow()) ? viewNow() : null);
      if (!view) { const h = DD().hit(el, ev.world, DD().layout(el).G * 0.45, viewNow()); if (!h || !ORTHO.includes(h.view)) return null; view = h.view; }
      return { view, ...measureSnap(el, view, ev.world, ev.alt) };
    }
    hover(ev) {
      this.hov = ev ? this.pt(ev, this.first && this.first.view) : null;
      if (this.first && this.hov) { meas = { view: this.first.view, a: this.first.at, b: this.hov.at, ka: this.first.kind, kb: this.hov.kind, live: true }; renderQuick(); }
      render();
    }
    down(ev) {
      const el = cur();
      if (!el || el.kind === 'model') { App.ui.toast(el ? '내려받은 3D 모델은 잴 수 없습니다.' : '먼저 ‘＋ 새 설계’로 설계물을 만드세요.'); return; }
      this.press = ev; this.drag = false;
      this.start = this.pt(ev, this.first && this.first.view);
      this.hov = this.start; render();
    }
    move(ev) {
      if (!this.press || !this.start) return;
      if (!this.drag && !dragged(ev, this.press)) return;
      this.drag = true; this.first = null;
      const p = this.pt(ev, this.start.view);
      if (!p) return;
      this.hov = p; msel = null;
      meas = { view: this.start.view, a: this.start.at, b: p.at, ka: this.start.kind, kb: p.kind };
      renderQuick(); render();
    }
    up(ev) {
      const press = this.press, start = this.start;
      this.press = null; this.start = null;
      if (!press) return;
      if (this.drag) {
        this.drag = false; this.hov = null;
        if (meas && Math.hypot(meas.b[0] - meas.a[0], meas.b[1] - meas.a[1]) < 1) meas = null;
        quickKey = ''; renderQuick(); render(); return;
      }
      const el = cur();
      if (!this.first) {
        const hm = el ? measureHit(el, ev.world) : null;
        if (hm) { msel = msel === hm ? null : hm; meas = null; this.hov = null; quickKey = ''; renderQuick(); render(); return; }
        if (!start) { App.ui.toast('정면도·평면도·측면도 안을 누르세요.'); return; }
        this.first = start; meas = null; msel = null;
      } else {
        const p = this.pt(ev, this.first.view);
        if (p && Math.hypot(p.at[0] - this.first.at[0], p.at[1] - this.first.at[1]) >= 1) meas = { view: this.first.view, a: this.first.at, b: p.at, ka: this.first.kind, kb: p.kind };
        this.first = null;
      }
      this.hov = null; quickKey = ''; renderQuick(); render();
    }
    cancel() { this.press = null; this.start = null; this.drag = false; render(); }
    escape() { if (this.first || meas || msel) { this.first = null; meas = null; msel = null; this.hov = null; quickKey = ''; renderQuick(); render(); return true; } return false; }
    overlay(plan) {
      const el = cur();
      if (!el || !isMode()) return;
      const ctx = plan.ctx, px = 1 / plan.view.scale, L = DD().layout(el), at = (view, p) => DD().paperOf(L, view, p[0], p[1]);
      App.draw.worldTransform(plan);
      if (meas) {
        const A = at(meas.view, meas.a), B = at(meas.view, meas.b), du = meas.b[0] - meas.a[0], dv = meas.b[1] - meas.a[1];
        ctx.save();
        if (Math.abs(du) > 0.5 && Math.abs(dv) > 0.5) { ctx.strokeStyle = 'rgba(232,89,12,0.45)'; ctx.lineWidth = 1 * px; ctx.setLineDash([4 * px, 3 * px]); ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke(); }
        DD().measureLine(ctx, A, B, fmt(Math.hypot(du, dv)), px, '#e8590c');
        ctx.restore();
        snapMark(ctx, A, meas.ka, px); snapMark(ctx, B, meas.kb, px);
      }
      if (this.first) snapMark(ctx, at(this.first.view, this.first.at), this.first.kind, px);
      if (this.hov && (!meas || meas.live || this.press)) snapMark(ctx, at(this.hov.view, this.hov.at), this.hov.kind, px);
    }
  }
  /** 지금 잰 것을 치수로 남김 */
  function measureKeep() {
    const el = cur();
    if (!el || !meas) return false;
    const m = { id: uid(), v: meas.view, a: meas.a.slice(), b: meas.b.slice() };
    patch(el, '치수 남기기', { ms: [...measures(el), m] }, true);
    meas = null; msel = null; // 남긴 것은 파랗게 — 누르면 골라 지울 수 있음
    quickKey = ''; renderQuick(); render();
    return true;
  }
  /** 고른 남긴 치수를 지움 */
  function measureDelete() {
    const el = cur();
    if (!el || !msel || !measures(el).some((m) => m.id === msel)) return false;
    patch(el, '치수 지우기', { ms: measures(el).filter((m) => m.id !== msel) }, true);
    msel = null;
    quickKey = ''; renderQuick(); render();
    return true;
  }

  /* ── 빠른 막대: 고른 부재를 바로 옮기고·돌리고·복제하고, 아무것도 안 골랐으면 부재 넣기 (휴대폰에서 속성 칸을 덜 열게) ── */
  const STEPS = [1, 5, 10, 50, 100];
  let step = 10;          // 화살표 한 번에 옮기는 거리 (mm)
  let addOpen = null;     // 부재 넣기 줄을 펼쳤는지 (null이면 자유 설계만 펼침)
  let tipShown = false;
  const curPart = () => { const el = cur(); return el && sel ? userParts(el).find((x) => x.id === sel) || null : null; };
  const DEPTH = { front: ['앞', '뒤', '앞으로 (보는 쪽으로)', '뒤로'], iso: ['앞', '뒤', '앞으로', '뒤로'], top: ['위', '아래', '위로 (보는 쪽으로)', '아래로'], side: ['가까이', '멀리', '오른쪽으로 (보는 쪽으로)', '왼쪽으로'] };
  /** 고른 부재를 지금 그림의 축으로: [가로, 세로, 깊이(+는 보는 사람 쪽)] mm */
  function nudge(d, label = '부재 옮기기') {
    const el = cur(), many = el ? picks(el) : [], q = curPart();
    if (!el || (!q && !many.length)) return false;
    const { ha, hs, va, vs, ta, toward } = axesOf(viewNow());
    const sh = [0, 0, 0]; sh[ha] += d[0] * (hs || 1); sh[va] += d[1] * (vs || 1); sh[ta] += d[2] * toward;
    if (many.length) return moveParts(el, many, sh, label === '부재 옮기기' ? '함께 옮기기' : label); // 함께 고른 것 (3.18)
    setPart(el, q.id, moved(q, sh), label);
    return true;
  }
  /** 지금 그림의 면 안에서 90° 돌리기 (가운데는 그대로) */
  function rotateInView() {
    const el = cur(), q = curPart();
    if (!el || !q) return false;
    const { ha, va } = axesOf(viewNow()), v = viewNow(), axk = ORTHO.includes(v) ? VIEW_AX[v] : 'z';
    if (D().turned(q) || q.s === 'poly' || q.s === 'arc') { // 돌아간 것·다각형·휘는 띠: 지금 그림에서 가운데를 축으로 90° (다른 면의 다각형은 그 면으로 옮겨 감)
      const next = D().rotateBy(q, axk, 90);
      if (!Object.keys(next).length) return false;
      setPart(el, q.id, next, '부재 돌리기');
      formKey = ''; quickKey = '';
      return true;
    }
    if (q.s === 'bar') { // 시작 끝은 그대로, 위(또는 오른쪽)로 서게
      const du = q.b[ha] - q.a[ha], dv = q.b[va] - q.a[va];
      let ru = -dv, rv = du;
      if (rv < -0.5 || (Math.abs(rv) <= 0.5 && ru < 0)) { ru = dv; rv = -du; }
      const B = q.b.slice(); B[ha] = r1(q.a[ha] + ru); B[va] = r1(q.a[va] + rv);
      setPart(el, q.id, { b: B }, '부재 돌리기');
      return true;
    }
    // 왼쪽 아래 구석은 그대로 두고 두 치수를 맞바꿈 (선반을 세우면 그 자리에 옆판처럼 섬)
    const A = SIZE[ha], Bk = SIZE[va];
    setPart(el, q.id, { [A]: q[Bk], [Bk]: q[A], ...swapAx(q, ha, va) }, '부재 돌리기');
    return true;
  }
  /** 부재가 축 하나에서 차지하는 길이 */
  const extentOn = (q, ax) => { const c = D().corners(q); return Math.max(...c.map((p) => p[ax])) - Math.min(...c.map((p) => p[ax])); };
  /** 복제: 세운 것은 옆에(50 띄워), 눕힌 것(선반 따위)은 위에(250 띄워) */
  function dupPart() {
    const el = cur(), many = el ? picks(el) : [];
    if (many.length) { // 함께 고른 것 (3.18): 둘레가 세로로 길면 옆에(50 띄워), 가로로 길면 위에(250 띄워) 한 벌 더 — 새 것들이 골라짐
      const box = pickBox(el, many), { ha, hs, va, vs } = axesOf(viewNow()), z = [box.w, box.d, box.h], w = z[ha], h = z[va], sh = [0, 0, 0];
      if (w <= h) sh[ha] = r1(w + 50) * (hs || 1); else sh[va] = r1(h + 250) * (vs || 1);
      const set = new Set(many), made = regroup(userParts(el).filter((x) => set.has(x.id)).map((x) => { const c = JSON.parse(JSON.stringify(x)); return { ...c, id: uid(), ...moved(c, sh) }; })); // 묶음은 새 묶음으로 (3.19)
      patch(el, `부재 ${made.length}개 복제`, { parts: [...userParts(el), ...made] }, true);
      pick = made.map((x) => x.id); sel = pick[pick.length - 1]; formKey = ''; quickKey = '';
      refreshPanes();
      return made;
    }
    const q = curPart();
    if (!el || !q) return null;
    const { ha, hs, va, vs } = axesOf(viewNow()), w = extentOn(q, ha), h = extentOn(q, va), sh = [0, 0, 0];
    if (w <= h) sh[ha] = r1(w + 50) * (hs || 1); else sh[va] = r1(h + 250) * (vs || 1);
    const c = JSON.parse(JSON.stringify(q));
    delete c.id; delete c.gp; // 묶음 안의 부재 하나를 복제하면 묶음 밖의 새 부재 (3.19)
    return addPart(el, { ...c, ...moved(c, sh) }, '부재 복제');
  }
  /** 여러 개: 같은 간격으로 몇 개 더 — 함께 고른 것(묶음)이면 한 벌씩 (3.19) */
  async function arrayPart() {
    const el = cur(), many = el ? picks(el) : [], q = many.length ? null : curPart();
    if (!el || (!q && !many.length)) return null;
    const v = viewNow(), A = axesOf(v), box = many.length ? pickBox(el, many) : null, bz = box ? [box.w, box.d, box.h] : null;
    const w = bz ? bz[A.ha] : extentOn(q, A.ha), h = bz ? bz[A.va] : extentOn(q, A.va);
    const dirs = [['r', '오른쪽 →'], ['u', '위 ↑'], ['l', '← 왼쪽'], ['d', '아래 ↓'], ['f', (DEPTH[v] || DEPTH.front)[2].replace(/ \(.*\)/, '')], ['b', (DEPTH[v] || DEPTH.front)[3]]];
    const def = w <= h ? 'r' : 'u';
    let dir = def;
    const r = await App.ui.dialog({
      title: many.length ? `여러 벌 늘어놓기 — ${pickGroup(el, many) ? '묶음' : '부재'} ${many.length}개` : '여러 개 늘어놓기',
      html: `<div class="field-grid">
          <div class="field"><label class="field-label" for="dsArrN">${many.length ? '몇 벌 더' : '몇 개 더'}</label><div class="field-box"><input id="dsArrN" type="text" inputmode="numeric" value="3" autocomplete="off"><span class="field-unit">개</span></div></div>
          <div class="field"><label class="field-label" for="dsArrP">중심 간격</label><div class="field-box"><input id="dsArrP" type="text" inputmode="decimal" value="${r1(def === 'r' ? w + 50 : h + 250)}" autocomplete="off"><span class="field-unit">mm</span></div></div>
        </div>
        <div class="field"><span class="field-label">방향 <small>(${esc({ front: '정면도', top: '평면도', side: '측면도', iso: '지금 보는 방향', all: '정면도' }[v] || '정면도')} 기준)</small></span>
          <div class="seg seg-inline" role="radiogroup" id="dsArrDir">${dirs.map(([id, t]) => `<button type="button" class="seg-btn" role="radio" data-dir="${id}" aria-checked="${id === def}">${esc(t)}</button>`).join('')}</div></div>
        <p class="props-meta">선반을 같은 간격으로 넣거나 칸막이·각재를 나란히 세울 때 씁니다. 한 번의 실행 취소로 모두 없어집니다.</p>`,
      actions: [{ id: 'cancel', label: '취소' }, { id: 'ok', label: '늘어놓기', primary: true }],
      onOpen(body) {
        body.querySelector('#dsArrDir').addEventListener('click', (e) => {
          const b = e.target.closest('[data-dir]');
          if (!b) return;
          dir = b.dataset.dir;
          body.querySelectorAll('#dsArrDir [data-dir]').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
          body.querySelector('#dsArrP').value = r1(dir === 'r' || dir === 'l' ? w + 50 : dir === 'u' || dir === 'd' ? h + 250 : 300);
        });
      },
    });
    if (r.id !== 'ok') return null;
    const n = Math.round(calc(r.body.querySelector('#dsArrN').value)), pitch = calc(r.body.querySelector('#dsArrP').value);
    if (!(n >= 1 && n <= 50) || !(pitch > 0)) { App.ui.toast('개수(1~50)와 간격을 넣어 주세요.'); return null; }
    const src = many.length ? userParts(el).filter((x) => many.includes(x.id)) : [q];
    if (n * src.length > 400) { App.ui.toast(`한 번에 ${Math.floor(400 / src.length)}벌까지 늘어놓을 수 있습니다.`); return null; }
    const { ha, hs, va, vs, ta, toward } = A, unit = [0, 0, 0];
    if (dir === 'r' || dir === 'l') unit[ha] = (dir === 'r' ? 1 : -1) * (hs || 1); else if (dir === 'u' || dir === 'd') unit[va] = (dir === 'u' ? 1 : -1) * (vs || 1); else unit[ta] = (dir === 'f' ? 1 : -1) * toward;
    const made = [];
    for (let i = 1; i <= n; i++) {
      const one = src.map((x) => { const c = JSON.parse(JSON.stringify(x)); delete c.id; if (!many.length) delete c.gp; return { id: uid(), ...c, ...moved(c, unit.map((u) => u * pitch * i)) }; });
      made.push(...(many.length ? regroup(one) : one)); // 묶음은 벌마다 새 묶음으로 (3.19)
    }
    patch(el, many.length ? '여러 벌 늘어놓기' : '여러 개 늘어놓기', { parts: [...userParts(el), ...made] }, true);
    if (many.length) { pick = made.slice(-src.length).map((x) => x.id); sel = pick[pick.length - 1]; quickKey = ''; } // 마지막 벌이 골라짐
    else sel = made[made.length - 1].id;
    formKey = '';
    refreshPanes();
    return made.length;
  }
  /** 부재 넣기: 'hp' 가로판(선반·바닥) · 'vp' 세로판(옆판·칸막이) · 'fp' 정면판(뒤판·문짝, 뒤쪽에) · 'bar' 막대 · 'led' LED.
      지금 설계의 크기에 맞추고, 남는 한 축은 화면 가운데에 보이는 자리로 */
  /** 설계물 안의 빈 자리를 따지는 도구 (사이에 맞춰 넣기·칸 채우기가 같이 씀).
      min·size: 지금 설계의 범위 (판 하나뿐이라 너무 좁은 쪽은 기본 크기 600 × 400 × 720으로), boxes: 부재마다 [[x0,x1],[y0,y1],[z0,z1]],
      span(ax, seed, band): 씨앗 점에서 양쪽으로 가장 가까운 부재 면까지 (다른 두 축에서 band와 겹치는 부재만 막음, 씨앗을 품는 뒤판 따위는 지나침),
      gapsOf(ax, band): 축 ax를 따라 비어 있는 칸들 [[lo, hi]] */
  function spaceOf(el) {
    const B = D().build(el), ps = B.parts.filter((q) => !q.halo && q.role !== 'lite'), has = B.parts.some((q) => !q.halo);
    const min = has ? B.min.slice() : [0, 0, 0], DEF = [600, 400, 720], size = has ? [B.size.w, B.size.d, B.size.h].map((v, i) => (v >= (i === 1 ? 100 : 200) ? v : DEF[i])) : DEF.slice();
    const mid = (k) => snapTo(min[k] + size[k] / 2, 10);
    const boxes = ps.map((q) => { const c = D().corners(q); return [0, 1, 2].map((k) => [Math.min(...c.map((p) => p[k])), Math.max(...c.map((p) => p[k]))]); });
    const span = (ax, seed, band) => {
      let lo = min[ax], hi = min[ax] + size[ax];
      boxes.forEach((bx) => {
        for (let k = 0; k < 3; k++) if (k !== ax && (bx[k][1] <= band[k][0] + 1 || bx[k][0] >= band[k][1] - 1)) return;
        const [a, b] = bx[ax];
        if (a < seed && b > seed) return;
        if (b <= seed && b > lo) lo = b;
        if (a >= seed && a < hi) hi = a;
      });
      return hi - lo >= 50 ? [lo, hi] : [min[ax], min[ax] + size[ax]];
    };
    const gapsOf = (ax, band) => {
      const blocks = [];
      boxes.forEach((bx) => { for (let k = 0; k < 3; k++) if (k !== ax && (bx[k][1] <= band[k][0] + 1 || bx[k][0] >= band[k][1] - 1)) return; blocks.push(bx[ax]); });
      blocks.sort((p, q) => p[0] - q[0]);
      const out = [], end = min[ax] + size[ax];
      let p = min[ax];
      blocks.forEach(([lo, hi]) => { if (lo > p + 0.5) out.push([p, lo]); p = Math.max(p, hi); });
      if (end > p + 0.5) out.push([p, end]);
      return out;
    };
    return { B, parts: ps, has, min, size, mid, boxes, span, gapsOf, sy: mid(1), thin: (v) => [v - 1, v + 1] };
  }
  /* ── 칸 채우기: 정면도에서 판으로 둘러싸인 빈 칸을 누르면 그 칸이 골라지고, 아래 막대에서 선반·칸막이·서랍·문짝·봉을 한 번에 넣음 ── */
  let cell = null;      // { id(설계물), x: [x0, x1], y: [앞, 뒤], z: [z0, z1], bound: { l, r, b, t } (그쪽이 판으로 막혀 있는지), front(몸통 앞면 y) }
  let cellKind = '';    // 막대에서 고른 것 ('shelf' | 'div' | 'drawer' | 'door'): 둘째 줄에 몇 개 넣을지
  const moving = (q) => !!(q.door || q.front || q.an || q.mv); // 문짝·서랍 앞판처럼 움직이는 것 (몸통 앞면을 따질 때 뺌)
  /** 정면도의 (x, z)를 품는 빈 칸. 판으로 세 쪽 이상 막힌 칸만 (탁 트인 바깥은 칸이 아님) */
  function cellAt(el, x, z) {
    if (!el || el.kind === 'model') return null;
    const S = spaceOf(el), { min, size, sy, thin, gapsOf, span } = S;
    if (!S.has || x <= min[0] || x >= min[0] + size[0] || z <= min[2] || z >= min[2] + size[2]) return null;
    const inGap = (gs, v) => gs.find(([lo, hi]) => v > lo && v < hi) || null;
    const Z0 = inGap(gapsOf(2, [thin(x), thin(sy), null]), z);
    if (!Z0) return null;
    const X = inGap(gapsOf(0, [null, thin(sy), [Z0[0] + 1, Z0[1] - 1]]), x);
    if (!X) return null;
    const Z = inGap(gapsOf(2, [[X[0] + 1, X[1] - 1], thin(sy), null]), z) || Z0; // 칸 폭 전체에서 위아래로 가장 가까운 판까지
    if (X[1] - X[0] < 80 || Z[1] - Z[0] < 80) return null; // 걸레받이 자리처럼 낮은 틈은 칸으로 치지 않음
    const e = 0.6, bound = { l: X[0] > min[0] + e, r: X[1] < min[0] + size[0] - e, b: Z[0] > min[2] + e, t: Z[1] < min[2] + size[2] - e };
    if ([bound.l, bound.r, bound.b, bound.t].filter(Boolean).length < 3) return null;
    // 몸통 앞면: 이 칸을 둘러싼 판들의 앞 끝 (문짝·서랍 앞판은 빼고) — 문짝은 그 앞에 덧대고, 선반은 거기서 시작
    let front = Infinity;
    S.boxes.forEach((bx, i) => {
      if (moving(S.parts[i])) return;
      const touchX = bx[0][1] >= X[0] - 2 && bx[0][0] <= X[1] + 2, touchZ = bx[2][1] >= Z[0] - 2 && bx[2][0] <= Z[1] + 2;
      if (touchX && touchZ && bx[1][0] < sy) front = Math.min(front, bx[1][0]);
    });
    if (!Number.isFinite(front)) front = min[1];
    const Y = span(1, sy, [[X[0] + 1, X[1] - 1], null, [Z[0] + 1, Z[1] - 1]]);
    return { id: el.id, x: X, y: [Math.max(Y[0], front), Y[1]], z: Z, bound, front };
  }
  const sameCell = (p, q) => !!p && !!q && p.id === q.id && [0, 1].every((k) => Math.abs(p.x[k] - q.x[k]) < 0.5 && Math.abs(p.z[k] - q.z[k]) < 0.5);
  let cellTip = false;
  function setCell(c) {
    if (!c && !cell) return;
    cell = c && !sameCell(c, cell) ? { ...c, B: D().build(cur()) } : null; // 같은 칸을 다시 누르면 풀림
    cellKind = '';
    if (cell && sel) { sel = null; formKey = ''; refreshPanes(); }
    quickKey = ''; renderQuick(); render();
    if (cell && !cellTip) { cellTip = true; App.ui.toast('빈 칸을 골랐습니다 — 아래에서 선반·칸막이·서랍·문짝·봉을 눌러 넣으세요.'); }
  }
  /** 눌린 부재가 그 칸의 뒤를 이루는 판(뒤판)인지 — 칸 안쪽을 누르면 뒤판보다 칸을 먼저 고름 */
  const behindCell = (q, c) => { const k = D().corners(q); return Math.min(...k.map((p) => p[1])) >= c.y[1] - 1; };
  /** 고른 칸에 넣기. kind: 'shelf'(선반 n장, 같은 간격) | 'div'(세로 칸막이 n개) | 'drawer'(서랍 n단: 앞판 + 통) | 'door'(문짝 n짝) | 'rod'(옷걸이 봉). 넣은 개수를 돌려줌 */
  function fillCell(kind, n = 1) {
    const el = cur(), c = cell && el && cell.id === el.id ? cell : null;
    if (!c) return 0;
    const S = D().sheet(App.current.dsSheet || 'ply18'), t = S.t, r = (v) => r1(v);
    const [x0, x1] = c.x, [y0, y1] = c.y, [z0, z1] = c.z, W = x1 - x0, H = z1 - z0, Dp = y1 - y0, made = [];
    const P = (name, m, x, y, z, w, d, h, o = {}) => made.push({ s: 'box', n: name, m, x: r(x), y: r(y), z: r(z), w: r(w), d: r(d), h: r(h), ...o });
    n = Math.max(1, Math.min(8, Math.round(n) || 1));
    // 문짝·서랍 앞판이 덮는 네모: 판으로 막힌 쪽은 그 판 두께의 반쯤(틈 3)을 덮음 — 옆 칸의 문짝과 부딪히지 않게
    const ov = (on) => (on ? Math.max(0, t / 2 - 1.5) : 0), G = 3;
    const fx0 = x0 - ov(c.bound.l), fx1 = x1 + ov(c.bound.r), fz0 = z0 - ov(c.bound.b), fz1 = z1 + ov(c.bound.t), fy = c.front - t;
    let label = '', note = '';
    if (kind === 'shelf') {
      const gap = (H - n * t) / (n + 1);
      if (gap < 40) { App.ui.toast(`칸 높이 ${fmt(H)}에는 선반 ${n}장이 들어가지 않습니다.`); return 0; }
      for (let i = 0; i < n; i++) P('선반', S.id, x0, y0, z0 + gap * (i + 1) + t * i, W, Dp, t);
      label = `선반 ${n}장 넣기`; note = `선반 ${n}장 (${fmt(W)} × ${fmt(Dp)}) — 칸 사이 ${fmt(r(gap))}`;
    } else if (kind === 'div') {
      const gap = (W - n * t) / (n + 1);
      if (gap < 60) { App.ui.toast(`칸 폭 ${fmt(W)}에는 칸막이 ${n}개가 들어가지 않습니다.`); return 0; }
      for (let i = 0; i < n; i++) P('칸막이', S.id, x0 + gap * (i + 1) + t * i, y0, z0, t, Dp, H);
      label = `칸막이 ${n}개 넣기`; note = `칸막이 ${n}개 (${fmt(Dp)} × ${fmt(H)}) — 칸 폭 ${fmt(r(gap))}`;
    } else if (kind === 'rod') {
      if (W < 100 || H < 120) { App.ui.toast('봉을 걸기에는 칸이 너무 작습니다.'); return 0; }
      P('옷걸이 봉', 'rod25', x0, y0 + Dp / 2 - 12.5, z1 - Math.min(80, H * 0.25) - 25, W, 25, 25);
      label = '옷걸이 봉 넣기'; note = `옷걸이 봉 ${fmt(W)}`;
    } else if (kind === 'door') {
      n = Math.min(2, n);
      const dw = (fx1 - fx0 - G * (n - 1)) / n, dh = fz1 - fz0;
      if (dw < 80 || dh < 80) { App.ui.toast('문짝을 달기에는 칸이 너무 작습니다.'); return 0; }
      for (let i = 0; i < n; i++) P('문짝', S.id, fx0 + (dw + G) * i, fy, fz0, dw, t, dh, { mv: n === 1 || i === 0 ? 'dl' : 'dr' });
      label = `문짝 ${n}짝 달기`; note = `문짝 ${n}짝 (${fmt(r(dw))} × ${fmt(r(dh))}) — 3D 보기에서 열어 볼 수 있습니다`;
    } else if (kind === 'drawer') {
      const fh = (fz1 - fz0 - G * (n - 1)) / n;
      if (fh < 70 || W < 160) { App.ui.toast(`이 칸에는 서랍 ${n}단이 들어가지 않습니다.`); return 0; }
      const T = D().sheet('ply15'), B5 = D().sheet('ply5'), tb = T.t, len = D().slideFor(Dp), box = Dp >= len + 4;
      for (let i = 0; i < n; i++) {
        const fz = fz0 + (fh + G) * i;
        P('서랍 앞판', S.id, fx0, fy, fz, fx1 - fx0, t, fh, { mv: 'df' });
        if (!box) continue; // 칸이 얕으면 앞판만
        const bw = W - 26, bh = Math.max(60, Math.min(fh - 56, 250)), bx = x0 + 13, by = c.front + 2, bz = Math.max(fz, z0) + 26;
        P('서랍 옆판', T.id, bx, by, bz, tb, len, bh, { mv: 'dw' }); P('서랍 옆판', T.id, bx + bw - tb, by, bz, tb, len, bh, { mv: 'dw' });
        P('서랍 앞뒤판', T.id, bx + tb, by, bz, bw - 2 * tb, tb, bh, { mv: 'dw' }); P('서랍 앞뒤판', T.id, bx + tb, by + len - tb, bz, bw - 2 * tb, tb, bh, { mv: 'dw' });
        P('서랍 밑판', B5.id, bx, by, bz - B5.t, bw, len, B5.t, { mv: 'dw' });
      }
      label = `서랍 ${n}단 넣기`; note = `서랍 ${n}단 (앞판 ${fmt(r(fx1 - fx0))} × ${fmt(r(fh))}${box ? ` · 통 깊이 ${fmt(len)}` : ' · 칸이 얕아 앞판만'})`;
    } else return 0;
    cell = null; cellKind = ''; sel = null; formKey = '';
    patch(el, label, { parts: [...userParts(el), ...made.map((q) => ({ id: uid(), ...q }))] }, true);
    quickKey = ''; refreshPanes(); renderQuick(); syncBar(); render();
    App.ui.toast(`${note} — 잘못 넣었으면 ↶ 되돌리기`);
    return made.length;
  }

  /* ── 통 만들기: 빈 자유 설계에서 크기만 넣어 옆판·천판·지판·뒤판(·걸레받이)을 한 번에 — 그다음 빈 칸을 눌러 채움 ── */
  let boxLast = { W: 800, H: 1200, D: 400, P: 60, back: true };
  function boxParts(o) {
    const S = D().sheet(App.current.dsSheet || 'ply18'), t = S.t, { W, H, P } = o, Dp = o.D, bk = o.back ? t : 0, out = [];
    const B = (n, x, y, z, w, d, h) => out.push({ id: uid(), s: 'box', n, m: S.id, x: r1(x), y: r1(y), z: r1(z), w: r1(w), d: r1(d), h: r1(h) });
    B('옆판', 0, 0, 0, t, Dp, H); B('옆판', W - t, 0, 0, t, Dp, H);
    B('지판', t, 0, P, W - 2 * t, Dp - bk, t); B('천판', t, 0, H - t, W - 2 * t, Dp - bk, t);
    if (o.back) B('뒤판', t, Dp - t, P, W - 2 * t, t, H - P);
    if (P >= 40) B('걸레받이', t, Math.min(30, Dp / 4), 0, W - 2 * t, t, P);
    return out;
  }
  async function makeBox() {
    const el = cur();
    if (!el || el.kind === 'model') return null;
    const L = boxLast, S = D().sheet(App.current.dsSheet || 'ply18');
    const f = (id, label, v) => `<div class="field"><label class="field-label" for="${id}">${label}</label><div class="field-box"><input id="${id}" type="text" inputmode="decimal" enterkeyhint="done" autocomplete="off" value="${v}"><span class="field-unit">mm</span></div></div>`;
    const pr = App.ui.dialog({
      title: '통 만들기',
      html: `<div class="ds-props"><div class="field-grid">${f('dsBoxW', '폭', L.W)}${f('dsBoxH', '높이', L.H)}${f('dsBoxD', '깊이', L.D)}${f('dsBoxP', '걸레받이 높이', L.P)}</div>
        <label class="check-row" for="dsBoxB"><input type="checkbox" id="dsBoxB" ${L.back ? 'checked' : ''}><span><b>뒤판 넣기</b></span></label>
        <p class="props-meta">옆판 2 · 천판 · 지판 · 뒤판을 ${esc(S.name)}로 만듭니다 (걸레받이 높이가 0이면 바닥에 붙음). 만든 뒤 <b>빈 칸을 눌러</b> 선반·칸막이·서랍·문짝을 넣으세요.</p></div>`,
      actions: [{ id: 'cancel', label: '취소' }, { id: 'ok', label: '만들기', primary: true }],
    });
    const first = document.querySelector('#dialogBody #dsBoxW');
    if (first) { first.focus(); first.select(); }
    const r = await pr;
    if (r.id !== 'ok' || !cur() || cur().id !== el.id) return null;
    const num = (id, lo, hi) => { const v = calc(r.body.querySelector(id).value); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : NaN; };
    const o = { W: num('#dsBoxW', 150, 6000), H: num('#dsBoxH', 150, 3000), D: num('#dsBoxD', 100, 1500), P: num('#dsBoxP', 0, 300), back: r.body.querySelector('#dsBoxB').checked };
    if (![o.W, o.H, o.D, o.P].every(Number.isFinite)) { App.ui.toast('숫자를 넣어 주세요.'); return null; }
    if (o.P > o.H - 100) o.P = 0;
    boxLast = o;
    const made = boxParts(o);
    sel = null; formKey = ''; quickKey = '';
    patch(cur(), '통 만들기', { parts: [...userParts(cur()), ...made] });
    refreshPanes(); renderQuick(); syncBar(); render();
    setTimeout(() => { if (isMode()) fit(); }, 0);
    App.ui.toast(`통을 만들었습니다 (${fmt(o.W)} × ${fmt(o.D)} × ${fmt(o.H)}) — 빈 칸을 눌러 선반·서랍·문짝을 넣으세요.`);
    return made;
  }

  /* ── 멀리 떨어진 부재: 실수로 멀리 옮겨진 부재 하나 때문에 전체 크기가 커져 도면이 깨알만 해지는 것을 한 번에 바로잡음 ── */
  let strayMemo = { B: null, S: null };
  /** 서로 닿거나 가까운(틈 150 이하) 부재끼리 묶어 가장 큰 묶음을 본체로 보고, 본체에서 far(본체 긴 쪽의 60%, 적어도 1,500) 넘게 떨어진 묶음들.
      직접 넣은 부재만 (값으로 만든 것은 떨어질 수 없음). 없으면 null */
  function strays(el = cur()) {
    if (!el || el.kind === 'model') return null;
    const B = D().build(el);
    if (strayMemo.B === B) return strayMemo.S;
    const ps = B.parts.filter((q) => !q.halo), find = (par, i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
    let out = null;
    if (ps.length >= 2 && ps.length <= 600 && ps.some((q) => q.user)) {
      const bx = ps.map((q) => { const c = D().corners(q); return [0, 1, 2].map((k) => [Math.min(...c.map((p) => p[k])), Math.max(...c.map((p) => p[k]))]); });
      const par = ps.map((_, i) => i), near = (A, C) => [0, 1, 2].every((k) => A[k][0] <= C[k][1] + 150 && C[k][0] <= A[k][1] + 150);
      for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) if (find(par, i) !== find(par, j) && near(bx[i], bx[j])) par[find(par, i)] = find(par, j);
      const groups = new Map();
      ps.forEach((_, i) => { const g = find(par, i); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(i); });
      if (groups.size > 1) {
        const boxOf = (idx) => [0, 1, 2].map((k) => [Math.min(...idx.map((i) => bx[i][k][0])), Math.max(...idx.map((i) => bx[i][k][1]))]);
        const vol = (idx) => idx.reduce((sum, i) => sum + [0, 1, 2].reduce((m, k) => m * Math.max(1, bx[i][k][1] - bx[i][k][0]), 1), 0);
        const list = [...groups.values()].sort((p, q) => vol(q) - vol(p)), mb = boxOf(list[0]);
        const far = Math.max(1500, Math.max(...mb.map((v) => v[1] - v[0])) * 0.6), found = [];
        list.slice(1).forEach((idx) => {
          const b = boxOf(idx), gap = Math.max(...[0, 1, 2].map((k) => Math.max(mb[k][0] - b[k][1], b[k][0] - mb[k][1], 0)));
          if (gap > far && idx.every((i) => ps[i].user)) found.push({ ids: idx.map((i) => ps[i].id), names: idx.map((i) => ps[i].n || '부재'), box: b, gap: Math.round(gap) });
        });
        if (found.length) out = { main: mb, list: found, count: found.reduce((m, g) => m + g.ids.length, 0) };
      }
    }
    strayMemo = { B, S: out };
    return out;
  }
  /** 멀리 떨어진 부재들을 본체 오른쪽 옆(100 띄움)·본체 바닥 높이로 가져옴 (한 번에 되돌릴 수 있음). 가져온 개수 */
  function bringStrays() {
    const el = cur(), S = strays(el);
    if (!S) return 0;
    const sh = new Map();
    let x = S.main[0][1] + 100;
    S.list.forEach((g) => { const d = [x - g.box[0][0], S.main[1][0] - g.box[1][0], S.main[2][0] - g.box[2][0]]; g.ids.forEach((id) => sh.set(id, d)); x += g.box[0][1] - g.box[0][0] + 100; });
    patch(el, '멀리 떨어진 부재 가져오기', { parts: userParts(el).map((q) => (sh.has(q.id) ? { ...q, ...moved(q, sh.get(q.id)) } : q)) });
    sel = null; formKey = ''; quickKey = '';
    refreshPanes(); renderQuick(); render();
    setTimeout(() => { if (isMode()) fit(); }, 0);
    App.ui.toast(`멀리 떨어져 있던 부재 ${S.count}개를 본체 오른쪽 옆으로 가져왔습니다.`);
    return S.count;
  }

  function addShape(kind) {
    const el = cur();
    if (!el) { App.ui.toast('먼저 ‘＋ 새 설계’로 설계물을 만드세요.'); return null; }
    if (el.kind === 'model') { App.ui.toast('내려받은 모델에는 부재를 넣을 수 없습니다. ‘＋ 새 설계 → 자유 설계’에서 만드세요.'); return null; }
    const { has, min, size, mid, sy, thin, span, gapsOf } = spaceOf(el);
    // 화면 가운데가 그림 안이면 그 자리를 씀 (보고 있는 곳에 생기게)
    const v = viewNow(), P = App.plan, at = (() => {
      if (!has || !ORTHO.includes(v)) return null;
      const c = P.view.toWorld(P.width / 2, (P.height - ((P.insets && P.insets.bottom) || 0)) / 2), h = DD().hit(el, c, 0, v);
      if (!h || !h.at) return null;
      const { ha, va } = axesOf(v), o = {};
      o[ha] = snapTo(h.at[0], 10); o[va] = snapTo(h.at[1], 10);
      return o;
    })();
    const pick = (k) => (at && at[k] != null ? Math.max(min[k], Math.min(min[k] + size[k], at[k])) : mid(k));
    const S = D().sheet(App.current.dsSheet || 'ply18'), t = S.t;
    /** 새 부재(두께 th)가 들어갈 칸의 가운데: 화면을 확대해 보고 있으면 보는 자리(seed)의 칸, 전체를 보고 있으면 가장 넓은 칸 */
    const looking = !!at && !autoFitted();
    const center = (ax, seed, band, th) => {
      const gs = gapsOf(ax, band).filter(([lo, hi]) => hi - lo >= th + 20);
      if (!gs.length) return null;
      const here = looking && at[ax] != null ? gs.find(([lo, hi]) => seed >= lo && seed <= hi) || gs.slice().sort((p, q) => Math.abs((p[0] + p[1]) / 2 - seed) - Math.abs((q[0] + q[1]) / 2 - seed))[0] : null;
      const g = here || gs.slice().sort((p, q) => q[1] - q[0] - (p[1] - p[0]))[0];
      return { g, v: Math.max(g[0], Math.min(g[1] - th, snapTo(g[0] + (g[1] - g[0] - th) / 2, 10))) };
    };
    let part;
    if (kind === 'hp' || kind === 'bar' || kind === 'led') { // 가로로 눕는 것: 양옆 판 사이 (가로판은 뒤판 앞까지)
      const M = kind === 'bar' ? D().bar(App.current.dsBar || 'sq50') : null, r = M ? D().rail('막대', M.id, 'x', 0, 0, 0, 100) : null, th = kind === 'hp' ? t : r ? r.h : 10;
      const sx = pick(0), cz = has && kind === 'hp' ? center(2, pick(2), [thin(sx), thin(sy), null], th) : null; // 가로판은 칸(위아래 판 사이)의 가운데 높이에
      const z = cz ? cz.v : has ? Math.max(min[2], Math.min(pick(2), min[2] + size[2] - th)) : 0;
      const X = has ? span(0, sx, [null, thin(sy), [z, z + th]]) : [min[0], min[0] + size[0]];
      const Y = has && kind === 'hp' ? span(1, sy, [[X[0] + 1, X[1] - 1], null, [z, z + th]]) : [min[1], min[1] + size[1]];
      if (kind === 'hp') part = { s: 'box', n: '가로판', m: S.id, x: r1(X[0]), y: r1(Y[0]), z, w: r1(X[1] - X[0]), d: r1(Y[1] - Y[0]), h: t };
      else if (kind === 'bar') part = { s: 'box', n: '막대', m: M.id, x: r1(X[0]), y: min[1], z, w: r1(X[1] - X[0]), d: r.d, h: r.h };
      else { const sp = App.ledstrip.spec(el.p || {}), y = min[1] - 5, zz = has ? pick(2) : 0; part = { s: 'bar', n: 'LED 라인', m: 'ledline', role: 'lite', a: [r1(X[0]), y, zz], b: [r1(X[1]), y, zz], lt: sp.type, k: sp.k, pf: sp.prof }; }
    } else if (kind === 'vp') { // 세로판: 위아래 판 사이, 뒤판 앞까지
      // 세로판은 칸(위아래 판 사이)을 먼저 정하고, 그 칸의 양옆 판 사이 가운데에
      const sx = pick(0), cz = has ? center(2, pick(2), [thin(sx), thin(sy), null], 30) : null, sz = cz ? (cz.g[0] + cz.g[1]) / 2 : pick(2);
      const cx = has && cz ? center(0, sx, [null, thin(sy), [cz.g[0] + 1, cz.g[1] - 1]], t) : null;
      const x = cx ? cx.v : Math.max(min[0], Math.min(sx, min[0] + size[0] - t));
      const Z = has ? span(2, sz, [[x, x + t], thin(sy), null]) : [min[2], min[2] + size[2]];
      const Y = has ? span(1, sy, [[x, x + t], null, [Z[0] + 1, Z[1] - 1]]) : [min[1], min[1] + size[1]];
      part = { s: 'box', n: '세로판', m: S.id, x, y: r1(Y[0]), z: r1(Z[0]), w: t, d: r1(Y[1] - Y[0]), h: r1(Z[1] - Z[0]) };
    } else if (kind === 'fp') part = { s: 'box', n: '정면판', m: S.id, x: min[0], y: has ? min[1] + size[1] - t : 0, z: min[2], w: size[0], d: t, h: size[2] };
    else return null;
    const made = addPart(el, part, { hp: '가로판 넣기', vp: '세로판 넣기', fp: '정면판 넣기', bar: '막대 넣기', led: 'LED 라인 넣기' }[kind]);
    render();
    if (!has) setTimeout(() => App.plan.fitToContent(), 0);
    if (!tipShown) { tipShown = true; App.ui.toast('끌면 옮기기 · 주황 점은 크기 · 치수 숫자를 누르면 숫자로'); }
    return made;
  }
  /** 고른 부재의 숫자 칸(속성)을 엶: 휴대폰은 서랍을 올림 */
  /** ‘편집’: 속성 칸을 열어 고른 부재의 편집 칸을 보여 줌 (휴대폰은 서랍을 반쯤 엶).
      opt.sec: 그 서랍을 열고 그리로 (아트월의 구역·개구부 목록 따위), opt.i: 목록의 몇째 줄 */
  function openPartFields(opt = null) {
    const tab = document.getElementById('tab-props');
    if (tab && tab.getAttribute('aria-selected') !== 'true') tab.click();
    const sh = App.ui.sheet;
    if (App.ui.mobile && App.ui.mobile.matches && sh && !sh.isOpen()) sh.set(Math.max(sh.lastOpen || 0, sh.max() * 0.6));
    if (opt && opt.sec) secSave(opt.sec, true);
    formKey = ''; refreshPanes();
    setTimeout(() => {
      const pane = document.getElementById('pane-props');
      if (!pane) return;
      let t = null;
      if (opt && opt.sec) { const d = pane.querySelector(`details[data-sec="${opt.sec}"]`); if (d) { d.open = true; t = (opt.i != null && d.querySelector(`[data-i="${opt.i}"]`)) || d; } }
      else t = document.getElementById('dsPart');
      if (!t) return;
      if (t.id === 'dsPart') pane.scrollTop = 0; else t.scrollIntoView({ block: 'start', behavior: 'smooth' });
      t.classList.remove('is-flash'); void t.offsetWidth; t.classList.add('is-flash'); // 어디가 열렸는지 잠깐 빛남
    }, 60);
    return true;
  }
  let quickKey = '';
  let barOpen = false;   // 좁은 화면: ‘⋯’로 펼친 줄(조금씩 옮기기·여러 개·자르기·꺾기·둥글게)
  /** 막대를 접어 둔 휴대폰 화면인지 (3.9 — 도면 말고는 접어 두고 필요할 때만 엶) */
  const foldedPhone = () => !!(App.ui.bars && App.ui.bars.folded('tools'));
  /** 화면(도면 칸)이 좁거나 낮으면 빠른 막대를 한 줄로 */
  const compactBar = () => { const st = document.getElementById('stage'); return !!st && (st.clientWidth < 900 || st.clientHeight < 520); };
  function renderQuick() {
    const bar = document.getElementById('dsQuick');
    if (!bar) return;
    const el = isMode() ? cur() : null;
    const pen = App.ui.tool === 'dpen', mtool = App.ui.tool === 'dmeasure';
    const show = !!el && el.kind !== 'model' && (App.ui.tool === 'dselect' || pen || mtool) && viewNow() !== 'asm'; // 조립도는 보기만: 막대를 치워 그림을 넓게
    if (bar.hidden !== !show) { bar.hidden = !show; quickKey = ''; if (App.plan) render(); }
    const stageEl = document.getElementById('stage');
    if (!show) { if (stageEl) stageEl.classList.remove('has-dsq'); if (App.ui.syncRow) App.ui.syncRow(); return; }
    if (mtool) { // 재기: 잰 길이·가로·세로 · 남기기 / 고른 남긴 치수 지우기 · 그만
      const T = App.tools.current, m = meas, first = !!(T && T.first), [lu, lv] = VIEW_AXN[m ? m.view : ORTHO.includes(viewNow()) ? viewNow() : 'front'];
      const L2 = m ? Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]) : 0, du = m ? Math.abs(m.b[0] - m.a[0]) : 0, dv = m ? Math.abs(m.b[1] - m.a[1]) : 0;
      const key = `ms|${el.id}|${m ? `${m.view}${m.a}${m.b}${m.live ? 1 : 0}` : ''}|${msel || ''}|${first}|${compactBar()}`;
      if (stageEl) stageEl.classList.add('has-dsq');
      if (key !== quickKey) {
        quickKey = key;
        bar.dataset.state = 'measure'; bar.classList.remove('is-open', 'is-addopen'); bar.classList.toggle('is-compact', compactBar());
        const hint = m ? `<b class="ds-ms-len">${esc(fmt(L2))}</b><small>${esc(lu)} ${esc(fmt(du))} · ${esc(lv)} ${esc(fmt(dv))}</small>` : msel ? '남긴 치수를 골랐습니다' : first ? '끝 점을 누르세요' : '잴 두 점을 차례로 누르거나 끄세요';
        bar.innerHTML = `<div class="ds-q-row ds-q-main ds-q-pen ds-q-ms">
            <span class="ds-q-hint" role="status">${hint}</span>
            ${m && !m.live ? '<button type="button" class="btn btn-primary" data-dq="ms-keep" title="이 치수를 도면·PDF에 남기기">남기기</button>' : ''}
            ${msel && !m ? '<button type="button" class="btn btn-danger" data-dq="ms-del" title="고른 치수 지우기 (Delete)">지우기</button>' : ''}
            <button type="button" class="btn ds-q-x" data-dq="ms-quit" aria-label="재기 그만" title="그만 (Esc)">✕</button>
          </div>`;
        document.documentElement.style.setProperty('--dsq-h', `${bar.offsetHeight || 54}px`);
        if (App.ui.syncRow) App.ui.syncRow();
      }
      return;
    }
    if (pen) { // 자유 모양 그리는 중: 점 수 · 숫자 · 점 지우기 · 완료 · 그만 + 치수로 찍기 줄 (길이 · ← ↑ ↓ → · ∠)
      const T = App.tools.current, in3 = pen3d(), n = in3 ? App.design3d.pen.count() : T && T.pts ? T.pts.length : 0, face = in3 && !!App.design3d.pen.plane();
      const numRow = n > 0 && penNumOpen, key = `pen|${el.id}|${in3}|${face}|${compactBar()}|${n > 0}|${penNumOpen}`;
      const hint = n ? (compactBar() ? `점 ${n}개` : `점 ${n}개 ·${n >= 3 ? '처음 점을 누르면 닫힘' : numRow ? '찍거나 길이·방향' : '점을 더 찍으세요'}`) : in3 ? (face ? '그 면 위에 점을 찍으세요' : '그릴 면을 누르세요 · 끌면 돌려 봄') : '도면에 점을 찍어 모양을 그립니다';
      if (stageEl) stageEl.classList.add('has-dsq');
      if (key !== quickKey) {
        quickKey = key;
        const ae = document.activeElement, had = !!(ae && ae.id === 'dsPenLen');
        bar.dataset.state = 'pen'; bar.classList.remove('is-open', 'is-addopen'); bar.classList.toggle('is-compact', compactBar());
        const dirBtn = (d, ch, nm) => `<button type="button" class="btn ds-q-sq" data-dq="pn" data-dir="${d}" aria-label="${nm}으로 찍기" title="길이만큼 ${nm}으로 (${ch} 글쇠)">${ch}</button>`;
        bar.innerHTML = `<div class="ds-q-row ds-q-main ds-q-pen">
            <span class="ds-q-hint" role="status">${esc(hint)}</span>
            ${n ? `<button type="button" class="btn ds-q-num" data-dq="pen-num" aria-expanded="${penNumOpen}" title="길이와 방향을 숫자로 넣어 다음 점 찍기 (접고 펴기)">${penNumOpen ? '숫자 ▴' : '숫자'}</button>` : ''}
            <button type="button" class="btn" data-dq="pen-undo" ${n || face ? '' : 'disabled'} title="마지막 점 지우기 (Backspace)">점 지우기</button>
            <button type="button" class="btn btn-primary" data-dq="pen-done" ${n >= 3 ? '' : 'disabled'} title="닫아서 판으로 (Enter · 두 번 누르기)">완료</button>
            <button type="button" class="btn ds-q-x" data-dq="pen-quit" aria-label="그만 그리기" title="그만 (Esc)">✕</button>
          </div>${numRow ? `<div class="ds-q-row ds-q-pnum">
            <span class="ds-pn-box"><input id="dsPenLen" type="text" inputmode="decimal" enterkeyhint="done" value="${esc(penLenText)}" placeholder="길이" autocomplete="off" aria-label="다음 변 길이 (mm) — 넣고 방향을 누릅니다"><small>mm</small></span>
            ${dirBtn('l', '←', '왼쪽')}${dirBtn('u', '↑', '위')}${dirBtn('d', '↓', '아래')}${dirBtn('r', '→', '오른쪽')}
            <button type="button" class="btn ds-q-sq" data-dq="pn-ang" aria-label="각도로 찍기" title="길이와 각도로 (오른쪽 0°, 위 90°)">∠</button>
          </div>` : ''}`;
        if (had) { const ni = bar.querySelector('#dsPenLen'); if (ni) ni.focus(); }
        document.documentElement.style.setProperty('--dsq-h', `${bar.offsetHeight || 54}px`);
        if (App.ui.syncRow) App.ui.syncRow();
      } else { // 점 수만 바뀜: 글과 단추만 고침 (길이 칸은 그대로 — 치던 숫자와 휴대폰 자판이 남게)
        const hs = bar.querySelector('.ds-q-hint'); if (hs && hs.textContent !== hint) hs.textContent = hint;
        const u = bar.querySelector('[data-dq="pen-undo"]'); if (u) u.disabled = !(n || face);
        const d = bar.querySelector('[data-dq="pen-done"]'); if (d) d.disabled = n < 3;
      }
      return;
    }
    const many = picks(el);
    if (many.length || pickMode) { // 함께 고르기 (3.18): [부재 N개 · 둘레 크기] 복제 · 삭제 · 더보기 · ✕ / 조금씩 옮기기 / 더 고르기 · 모두 · 뒤집기 · 자재·색
      const v0 = viewNow(), compact0 = compactBar(), top3d0 = !!axesOf(v0).top, one = !many.length && !!sel && userParts(el).some((x) => x.id === sel);
      const box = many.length ? pickBox(el, many) : null, grp = pickGroup(el, many), anyGp = many.some((id) => gpOf(el, id));
      const key = `pick|${el.id}|${many.join(',')}|${sel || ''}|${pickMode}|${v0}|${step}|${compact0}|${barOpen}|${top3d0}|${box ? [box.w, box.d, box.h].join() : ''}|${App.pointerTouch ? 't' : 'm'}|${grp || ''}|${anyGp}`;
      cell = null; cellKind = '';
      if (stageEl) stageEl.classList.add('has-dsq');
      bar.classList.remove('is-addopen');
      if (key !== quickKey) {
        quickKey = key;
        bar.dataset.state = 'pick';
        bar.classList.toggle('is-3d', v0 === 'iso'); bar.classList.toggle('is-compact', compact0); bar.classList.toggle('is-open', !!(many.length && barOpen));
        const dp = top3d0 ? DEPTH.top : DEPTH[v0] || DEPTH.front;
        if (!many.length) { // 켜 두었는데 아직 하나 이하
          bar.innerHTML = `<div class="ds-q-row ds-q-main ds-q-pick">
              <span class="ds-q-hint" role="status"><b>함께 고르기</b> · ${one ? '1개 — 더 누르세요' : '부재를 누르세요'}${App.pointerTouch ? ' · 빈 곳을 끌면 상자' : ' · 빈 곳을 끌면 상자로'}</span>
              <button type="button" class="btn" data-dq="pall" title="직접 넣은 부재를 모두 고름 (Ctrl+A)">모두</button>
              <button type="button" class="btn ds-q-x" data-dq="pclose" aria-label="함께 고르기 그만" title="그만 (Esc)">✕</button>
            </div>`;
        } else {
          bar.innerHTML = `
            <div class="ds-q-row ds-q-main ds-q-pick">
              <button type="button" class="btn ds-q-name ds-q-edit" data-dq="edit" title="${grp ? '묶음' : '함께 고른 부재'} — 목록 · 자재·색 · 자리를 한 칸에서"><span class="ico ico-sm" data-icon="edit"></span><span class="ds-q-et"><b>${grp ? '묶음' : '부재'} ${many.length}개</b><small id="dsQSize">${esc(`${fmt(box.w)} × ${fmt(box.d)} × ${fmt(box.h)}`)}</small></span></button>
              <button type="button" class="btn" data-dq="dup" title="함께 고른 것을 한 벌 더 (Ctrl+D)">복제</button>
              <button type="button" class="btn btn-danger" data-dq="del" title="함께 고른 것을 모두 지우기 (Del)">삭제</button>
              <button type="button" class="btn ds-q-morebtn" data-dq="more" aria-expanded="${barOpen}" aria-label="${barOpen ? '접기' : '더 보기: 조금씩 옮기기 · 더 고르기 · 맞추기 · 묶기 · 여러 개 · 자재·색'}" title="조금씩 옮기기 · 더 고르기 · 맞추기·같은 간격·뒤집기 · 묶기 · 여러 개 · 자재·색">${barOpen ? '접기' : '더보기'}</button>
              <button type="button" class="btn ds-q-x" data-dq="pclose" aria-label="함께 고르기 풀기" title="풀기 (Esc)">✕</button>
            </div>
            <div class="ds-q-row ds-q-extra ds-q-nudge">
              <button type="button" class="btn ds-q-sq" data-dq="nudge" data-d="-1,0" aria-label="왼쪽으로" title="왼쪽으로 (←)">←</button>
              <button type="button" class="btn ds-q-sq" data-dq="nudge" data-d="0,1" aria-label="위로" title="위로 (↑)">↑</button>
              <button type="button" class="btn ds-q-sq" data-dq="nudge" data-d="0,-1" aria-label="아래로" title="아래로 (↓)">↓</button>
              <button type="button" class="btn ds-q-sq" data-dq="nudge" data-d="1,0" aria-label="오른쪽으로" title="오른쪽으로 (→)">→</button>
              <button type="button" class="btn ds-q-dp" data-dq="depth" data-d="1" title="${esc(dp[2])}">${esc(dp[0])}</button>
              <button type="button" class="btn ds-q-dp" data-dq="depth" data-d="-1" title="${esc(dp[3])}">${esc(dp[1])}</button>
              <button type="button" class="btn ds-q-step" data-dq="step" title="화살표 한 번에 옮기는 거리 (누르면 바뀜)">${step}mm</button>
            </div>
            <div class="ds-q-row ds-q-extra ds-q-ops">
              <button type="button" class="btn" data-dq="pickmode" aria-pressed="${pickMode}" title="켜면 부재를 누를 때마다 더하고 빼고, 빈 곳을 끌면 상자로 고릅니다 (PC는 Shift·Ctrl을 누른 채)">더 고르기</button>
              <button type="button" class="btn" data-dq="pall" title="직접 넣은 부재를 모두 고름 (Ctrl+A)">모두</button>
              <button type="button" class="btn" data-dq="palign" title="끝·가운데 맞추기 · 같은 간격으로 벌리기 · 좌우/위아래 뒤집기">맞추기</button>
              ${grp ? '<button type="button" class="btn" data-dq="pgroup" aria-pressed="true" title="묶음을 풀어 부재를 하나씩 고르게 (Ctrl+Shift+G)">묶음 풀기</button>' : `<button type="button" class="btn" data-dq="pgroup" aria-pressed="false" title="한 묶음으로 묶기 — 하나만 눌러도 묶음 전체가 골라지고 함께 옮겨짐 (Ctrl+G)${anyGp ? ' · 이미 묶인 것도 새 묶음에 합침' : ''}">묶기</button>`}
              <button type="button" class="btn" data-dq="array" title="같은 간격으로 여러 벌 (서랍 한 벌·선반과 받침을 통째로)">여러 개</button>
              <button type="button" class="btn" data-dq="pmat" title="함께 고른 판·막대의 자재와 마감 색을 한꺼번에">자재·색</button>
              <button type="button" class="btn" data-dq="plh" title="숨기기 · 이것만 보기 · 잠그기 (Ctrl+Shift+H · Ctrl+Shift+L)">숨김·잠금</button>
              <button type="button" class="btn" data-dq="pmp" title="고른 것을 이름 붙여 내 부품에 저장 — 다른 설계에서 ＋ 넣기 → 내 부품으로 넣음">부품 저장</button>
            </div>`;
        }
        App.icons.apply(bar);
        document.documentElement.style.setProperty('--dsq-h', `${bar.offsetHeight || 54}px`);
        if (App.ui.syncRow) App.ui.syncRow();
      } else { const z = bar.querySelector('#dsQSize'); if (z && box) { const t = `${fmt(box.w)} × ${fmt(box.d)} × ${fmt(box.h)}`; if (z.textContent !== t) z.textContent = t; } }
      return;
    }
    const v = viewNow(), q = sel ? D().build(el).parts.find((x) => x.id === sel && !x.halo) : null, user = q && q.user;
    const compact = compactBar(), top3d = !!axesOf(v).top; // 3D에서 내려다볼 때: 앞·뒤 단추가 위·아래
    const tight = foldedPhone(); // 접어 둔 휴대폰 화면: 넣기 줄도 접어 둠 (‘＋ 넣기’ 하나만 — 누르면 펼쳐지고, 넣거나 도면을 만지면 접힘)
    // 설계 종류가 스스로 그리는 막대 (아트월: 구역·개구부를 고르고 넣기). 부재를 골랐을 때는 보통 막대
    const xk = ext(el), xq = xk && xk.quick && !q ? xk.quick(el, { v, compact, tight, open: addOpen == null ? !tight : addOpen }) : null;
    if (xq) {
      cell = null; cellKind = '';
      if (stageEl) stageEl.classList.toggle('has-dsq', !!xq.busy);
      bar.classList.toggle('is-addopen', !!xq.addopen);
      if (xq.key !== quickKey) {
        quickKey = xq.key;
        bar.dataset.state = xq.state;
        bar.classList.toggle('is-3d', v === 'iso'); bar.classList.toggle('is-compact', compact); bar.classList.remove('is-open');
        bar.innerHTML = xq.html;
        App.icons.apply(bar);
        document.documentElement.style.setProperty('--dsq-h', `${bar.offsetHeight || 54}px`);
        if (App.ui.syncRow) App.ui.syncRow();
      }
      return;
    }
    // 고른 칸: 부재를 고르거나 설계물·그림이 바뀌면 풀고, 부재가 바뀌었으면(되돌리기 따위) 같은 칸이 아직 있는지 다시 봄
    if (cell && (q || cell.id !== el.id || !(v === 'front' || v === 'all'))) { cell = null; cellKind = ''; }
    if (cell && cell.B !== D().build(el)) { const c2 = cellAt(el, (cell.x[0] + cell.x[1]) / 2, (cell.z[0] + cell.z[1]) / 2); cell = sameCell(c2, cell) ? { ...c2, B: D().build(el) } : null; if (!cell) cellKind = ''; }
    const stray = !q && !cell ? strays(el) : null;
    const blank = !q && !cell && el.kind === 'free' && !D().build(el).parts.some((x) => !x.halo); // 아직 아무것도 없는 자유 설계: 통부터 만들 수 있게
    const open = addOpen == null ? (tight ? blank : el.kind === 'free') : addOpen;
    if (vsel && (!q || vsel.id !== q.id || q.s !== 'poly' || !user || vsel.i >= q.pts.length)) vsel = null; // 다른 것을 골랐거나 되돌리기로 없어진 꼭짓점
    if (hsel && (!q || hsel.id !== q.id || q.s !== 'poly' || !user || !Array.isArray(q.hl) || hsel.i >= q.hl.length)) hsel = null; // 다른 것을 골랐거나 없어진 구멍
    const vs = vsel ? `${vsel.k}${vsel.i}:${vsel.k === 'v' ? (q.rv || [])[vsel.i] || 0 : (q.bw || [])[vsel.i] || 0}:${q.pts.length}` : hsel ? `h${hsel.i}:${JSON.stringify(q.hl[hsel.i])}:${D().holeRings(q)[hsel.i].ok}` : '';
    const key = q ? `${el.id}|${q.id}|${user ? 'u' : 'g'}|${v}|${step}|${q.s}|${q.n}|${q.mv || ''}|${compact}|${barOpen}|${top3d}|${D().tilted(q) ? 't' : ''}${D().rotated(q) ? 'r' : ''}|${q.role}|${vs}|${(q.hl || []).length}`
      : cell ? `${el.id}|cell|${cell.x.join()}|${cell.z.join()}|${cellKind}|${compact}` : `${el.id}|none|${open}|${el.kind === 'free'}|${compact}|${stray ? stray.count : 0}|${blank}|${tight}`;
    // 접어 둔 휴대폰 화면: 고른 것이 있거나 넣기 줄을 폈으면 아래 줄을 이 막대가 차지함 (도구·화면 맞춤 단추는 잠깐 숨음)
    if (stageEl) stageEl.classList.toggle('has-dsq', !!(q || cell || open));
    bar.classList.toggle('is-addopen', !q && !cell && open);
    const sizeText = q ? (q.s === 'bar' ? `길이 ${fmt(D().lenOf(q))}` : q.s === 'arc' ? `곡선 ${fmt(D().arcLen(q))}` : `${fmt(q.w)} × ${fmt(q.d)} × ${fmt(q.h)}`) : '';
    if (key !== quickKey) {
      quickKey = key;
      bar.dataset.state = q ? (user ? (vsel ? 'vsel' : hsel ? 'hsel' : 'part') : 'gen') : cell ? 'cell' : 'add';
      bar.classList.toggle('is-3d', v === 'iso');
      bar.classList.toggle('is-compact', compact);
      bar.classList.toggle('is-open', !!(q && user && barOpen));
      if (q && user && vsel) { // 다각형에서 고른 꼭짓점·변
        const i = vsel.i, n = q.pts.length;
        if (vsel.k === 'v') {
          const rr = (Array.isArray(q.rv) && +q.rv[i]) || 0;
          bar.innerHTML = `<div class="ds-q-row ds-q-main ds-q-vsel">
            <button type="button" class="btn ds-q-name" data-dq="vr-edit" title="모서리 반지름을 숫자로"><b>꼭짓점 ${i + 1}</b><small>${rr ? `둥글게 R${esc(fmt(rr))}` : '뾰족'}</small></button>
            <button type="button" class="btn" data-dq="vr" data-d="-1" title="덜 둥글게" ${rr ? '' : 'disabled'}>R −</button>
            <button type="button" class="btn" data-dq="vr" data-d="1" title="더 둥글게">R ＋</button>
            ${n > 3 ? '<button type="button" class="btn btn-danger" data-dq="vdel" title="이 꼭짓점 지우기">지우기</button>' : ''}
            <button type="button" class="btn ds-q-x" data-dq="vclose" aria-label="꼭짓점 고르기 풀기" title="풀기 (Esc)">✕</button>
          </div>`;
        } else {
          const bb = (Array.isArray(q.bw) && +q.bw[i]) || 0;
          bar.innerHTML = `<div class="ds-q-row ds-q-main ds-q-vsel">
            <button type="button" class="btn ds-q-name" data-dq="eb-edit" title="휘는 정도를 숫자로"><b>변 ${i + 1}</b><small>${bb ? `휨 ${esc(fmt(Math.abs(bb)))}` : '곧은 변'}</small></button>
            <button type="button" class="btn" data-dq="ebend" title="${bb ? '곧은 변으로' : '바깥으로 휜 곡선으로 — 그다음 가운데 마름모를 끌어 휘는 정도를'}">${bb ? '곧게' : '곡선으로'}</button>
            ${bb ? '<button type="button" class="btn" data-dq="eflip" title="반대쪽으로 휘기">반대로</button>' : ''}
            <button type="button" class="btn" data-dq="eadd" title="이 변 가운데에 꼭짓점 넣기">점 넣기</button>
            <button type="button" class="btn ds-q-x" data-dq="vclose" aria-label="변 고르기 풀기" title="풀기 (Esc)">✕</button>
          </div>`;
        }
      } else if (q && user && hsel) { // 고른 구멍 (3.17): 이름(누르면 숫자로) · 복제 · 지우기
        const h = q.hl[hsel.i], ok = D().holeRings(q)[hsel.i].ok, en = holeEnds(FACE_VIEW[q.ax] || 'front');
        bar.innerHTML = `<div class="ds-q-row ds-q-main ds-q-vsel ds-q-hsel">
            <button type="button" class="btn ds-q-name" data-dq="h-edit" title="구멍 모양·크기·자리를 숫자로"><b>구멍 ${hsel.i + 1} · ${esc(holeName(h))}</b><small>${ok ? `${esc(en[0])} ${esc(fmt(h.u))} · ${esc(en[1])} ${esc(fmt(h.v))}` : '판 밖·겹침 — 안 뚫림'}</small></button>
            <button type="button" class="btn" data-dq="h-dup" title="옆에 같은 구멍 하나 더">복제</button>
            <button type="button" class="btn btn-danger" data-dq="h-del" title="이 구멍 지우기 (Del)">지우기</button>
            <button type="button" class="btn ds-q-x" data-dq="hclose" aria-label="구멍 고르기 풀기" title="풀기 (Esc)">✕</button>
          </div>`;
      } else if (q && user) {
        const dp = top3d ? DEPTH.top : DEPTH[v] || DEPTH.front, curved = q.s === 'poly' || q.s === 'arc', tilt = D().turned(q);
        bar.innerHTML = `
          <div class="ds-q-row ds-q-main">
            <button type="button" class="btn ds-q-name ds-q-edit" data-dq="edit" title="이 부재 편집 — 이름·자재·크기·자리·돌리기·모양을 한 칸에서"><span class="ico ico-sm" data-icon="edit"></span><span class="ds-q-et"><b>편집 <span class="ds-q-nm">· ${esc(q.n || '부재')}</span></b><small id="dsQSize">${esc(sizeText)}</small><small class="ds-q-nm2">${esc(q.n || '부재')}</small></span></button>
            ${q.s === 'arc' ? '' : '<button type="button" class="btn" data-dq="rot" title="지금 보는 면에서 90° 돌리기 (세우기·눕히기)">90°</button>'}
            <button type="button" class="btn" data-dq="dup" title="옆이나 위에 하나 더 (Ctrl+D)">복제</button>
            <button type="button" class="btn btn-danger" data-dq="del" title="이 부재 지우기 (Del)">삭제</button>
            <button type="button" class="btn ds-q-morebtn" data-dq="more" aria-expanded="${barOpen}" aria-label="${barOpen ? '접기' : '더 보기: 조금씩 옮기기 · 여러 개 · 자르기 · 꺾기 · 모양 · 구멍 · 돌리기'}" title="조금씩 옮기기 · 여러 개 · 자르기 · 꺾기 · 모양(둥글게·다각형·화살표·별…) · 구멍 · 돌리기·뒤집기 · 테이퍼">${barOpen ? '접기' : '더보기'}</button>
          </div>
          <div class="ds-q-row ds-q-extra ds-q-nudge">
            <button type="button" class="btn ds-q-sq" data-dq="nudge" data-d="-1,0" aria-label="왼쪽으로" title="왼쪽으로 (←)">←</button>
            <button type="button" class="btn ds-q-sq" data-dq="nudge" data-d="0,1" aria-label="위로" title="위로 (↑)">↑</button>
            <button type="button" class="btn ds-q-sq" data-dq="nudge" data-d="0,-1" aria-label="아래로" title="아래로 (↓)">↓</button>
            <button type="button" class="btn ds-q-sq" data-dq="nudge" data-d="1,0" aria-label="오른쪽으로" title="오른쪽으로 (→)">→</button>
            <button type="button" class="btn ds-q-dp" data-dq="depth" data-d="1" title="${esc(dp[2])}">${esc(dp[0])}</button>
            <button type="button" class="btn ds-q-dp" data-dq="depth" data-d="-1" title="${esc(dp[3])}">${esc(dp[1])}</button>
            <button type="button" class="btn ds-q-step" data-dq="step" title="화살표 한 번에 옮기는 거리 (누르면 바뀜)">${step}mm</button>
          </div>
          <div class="ds-q-row ds-q-extra ds-q-ops">
            ${q.role === 'panel' && !curved && !tilt && q.s !== 'bar' ? `<button type="button" class="btn ds-q-mv" data-dq="move" aria-pressed="${!!q.mv}" title="이 판을 문(경첩 방향)·서랍으로 정함 — 3D 보기에서 열립니다">문·서랍</button>` : ''}
            <button type="button" class="btn" data-dq="array" title="같은 간격으로 여러 개 (선반 여러 단)">여러 개</button>
            ${curved || tilt ? '' : `<button type="button" class="btn" data-dq="cut" title="한 방향으로 여러 조각으로">자르기</button>
            <button type="button" class="btn" data-dq="bend" title="정한 자리에서 끝 쪽을 꺾어 ㄱ자로">꺾기</button>`}
            ${q.s === 'bar' || q.s === 'arc' ? '' : '<button type="button" class="btn" data-dq="shape" title="둥글게(원·타원·모서리 R) · 사다리꼴·삼각형·육각형 같은 다각형 · 네모로 되돌리기">모양</button>'}
            ${q.role === 'panel' && q.s !== 'bar' && q.s !== 'arc' && !tilt ? `<button type="button" class="btn" data-dq="hole" title="원·네모·긴 구멍 뚫기 (전선 구멍·손잡이·싱크 자리) — 그림에서 청록 점을 끌어 옮김">${(q.hl || []).length ? `구멍 ${q.hl.length}` : '구멍'}</button>` : ''}
            <button type="button" class="btn" data-dq="tilt" aria-pressed="${tilt}" title="몇 도 돌릴지 숫자로 · 곧게 · 좌우/위아래 뒤집기 (그림에서는 주황 돌리기 점을 끌어도 됨) — 재단 치수는 그대로">돌리기</button>
            ${q.role === 'bar' && q.s !== 'rnd' ? `<button type="button" class="btn" data-dq="taper" aria-pressed="${q.tp > 0 && q.tp < 1}" title="막대 한쪽 끝을 가늘게 (테이퍼 다리)">테이퍼</button>` : ''}
            <button type="button" class="btn" data-dq="pickmode" aria-pressed="${pickMode}" aria-label="더 고르기 (여러 부재를 함께 고르기)" title="여러 부재를 함께 골라 같이 옮기고·복제하고·지우고·뒤집기 — 켜고 부재를 차례로 누르거나, 부재를 길게 누름 (PC: Shift·Ctrl+클릭, Shift+끌기는 상자로)">더 고르기</button>
          </div>`;
      } else if (q) {
        bar.innerHTML = `
          <div class="ds-q-row ds-q-main">
            <button type="button" class="btn ds-q-name ds-q-edit" data-dq="edit" title="이 부재에 해당하는 값 고치기 (문짝이면 문짝 수·색·손잡이, 선반이면 선반 수·판…)"><span class="ico ico-sm" data-icon="edit"></span><span class="ds-q-et"><b>편집 <span class="ds-q-nm">· ${esc(q.n || '부재')}</span></b><small id="dsQSize">${esc(sizeText)}</small><small class="ds-q-nm2">${esc(q.n || '부재')}</small></span></button>
            ${el.kind !== 'free' ? '<button type="button" class="btn" data-dq="explode" title="값으로 만든 부재를 하나씩 옮기고 고칠 수 있게 풀기">부재로 풀기</button>' : ''}
          </div>
          <p class="ds-q-note">값으로 만든 부재 — ‘편집’에서 이 부재에 해당하는 값을 고치거나, 풀어서 하나씩 고칩니다.</p>`;
      } else if (cell) { // 빈 칸을 골랐을 때: 그 칸에 넣을 것. 종류를 누르면 둘째 줄에서 몇 개인지 고름 (봉은 바로)
        const W = cell.x[1] - cell.x[0], H = cell.z[1] - cell.z[0];
        const K = [['shelf', '선반', '이 칸에 선반을 같은 간격으로'], ['div', '칸막이', '이 칸을 세로 칸막이로 나눔'], ['drawer', '서랍', '이 칸에 서랍 (앞판 + 통)'], ['door', '문짝', '이 칸 앞에 문짝 (3D에서 열림)'], ['rod', '봉', '옷걸이 봉']];
        const N = { shelf: [[1, '1장'], [2, '2장'], [3, '3장'], [4, '4장'], [5, '5장']], div: [[1, '1개'], [2, '2개'], [3, '3개']], drawer: [[1, '1단'], [2, '2단'], [3, '3단'], [4, '4단']], door: [[1, '1짝'], [2, '2짝']] }[cellKind];
        bar.innerHTML = `
          <div class="ds-q-row ds-q-main ds-q-cell" role="group" aria-label="고른 칸 ${esc(fmt(W))} × ${esc(fmt(H))}에 넣기">
            ${K.map(([k, t, tip]) => `<button type="button" class="btn" data-dq="cell" data-k="${k}" aria-pressed="${cellKind === k}" title="${tip}">${t}</button>`).join('')}
          </div>
          ${N ? `<div class="ds-q-row ds-q-count">${N.map(([n, t]) => `<button type="button" class="btn" data-dq="cell-n" data-n="${n}">${t}</button>`).join('')}</div>` : ''}`;
      } else {
        const plus = tight ? '' : '+'; // 접어 둔 휴대폰 화면: ‘＋ 넣기’로 연 줄이라 이름만 (한 줄에 들어가게)
        bar.innerHTML = `
          ${stray ? `<div class="ds-q-row ds-q-warn"><button type="button" class="btn" data-dq="bring" title="본체에서 멀리 떨어진 부재 때문에 전체 크기가 커져 도면이 작게 보입니다. 누르면 본체 옆으로 가져옵니다 (되돌릴 수 있음)">멀리 떨어진 부재 ${stray.count}개 가져오기</button></div>` : ''}
          <div class="ds-q-row ds-q-main">
            ${open ? '' : `<button type="button" class="btn ds-q-add" data-dq="add-open" title="판·막대·LED를 바로 넣기">${tight ? '＋ 넣기' : '＋ 부재 넣기'}</button>`}
            ${open && blank ? `
            <button type="button" class="btn btn-primary ds-q-add ds-q-box" data-dq="box" title="옆판·천판·지판·뒤판으로 된 빈 통을 크기만 넣어 한 번에 — 그다음 빈 칸을 눌러 선반·서랍·문짝을 넣습니다">＋ 통 만들기</button>
            <button type="button" class="btn ds-q-add" data-dq="add" data-k="hp" title="눕힌 판 하나">${plus}가로판</button>
            <button type="button" class="btn ds-q-add" data-dq="add" data-k="vp" title="세운 판 하나">${plus}세로판</button>
            <button type="button" class="btn ds-q-add" data-dq="add" data-k="bar" title="각재·각파이프">${plus}막대</button>
            <button type="button" class="btn ds-q-add ds-q-mp" data-dq="mp" title="저장해 둔 내 부품(서랍 한 벌 같은 묶음)을 그림을 보고 골라 넣기">내 부품</button>` : open ? `
            <button type="button" class="btn ds-q-add" data-dq="add" data-k="hp" title="선반·바닥판·상판처럼 눕힌 판 (양옆 판 사이에 맞춰 들어감)">${plus}가로판</button>
            <button type="button" class="btn ds-q-add" data-dq="add" data-k="vp" title="옆판·칸막이처럼 세운 판 (위아래 판 사이에 맞춰 들어감)">${plus}세로판</button>
            <button type="button" class="btn ds-q-add" data-dq="add" data-k="fp" title="뒤판·문짝처럼 정면을 보는 판 (뒤쪽에 넣음)">${plus}정면판</button>
            <button type="button" class="btn ds-q-add" data-dq="add" data-k="bar" title="각재·각파이프 (가로로 넣음, 90°로 세움)">${plus}막대</button>
            <button type="button" class="btn ds-q-add" data-dq="add" data-k="led" title="LED 라인 (앞면에)">${plus}LED</button>
            <button type="button" class="btn ds-q-add ds-q-mp" data-dq="mp" title="저장해 둔 내 부품(서랍 한 벌 같은 묶음)을 그림을 보고 골라 넣기">내 부품</button>
            ${el.kind !== 'free' || tight ? '<button type="button" class="btn ds-q-x" data-dq="add-close" aria-label="부재 넣기 접기" title="접기">✕</button>' : ''}` : ''}
          </div>`;
      }
      App.icons.apply(bar);
      document.documentElement.style.setProperty('--dsq-h', `${bar.offsetHeight || 54}px`); // 알림이 막대 위에 뜨게
      if (App.ui.syncRow) App.ui.syncRow();
    } else {
      const sz = bar.querySelector('#dsQSize');
      if (sz && sz.textContent !== sizeText) sz.textContent = sizeText;
    }
  }
  function quickAct(name, btn) {
    const xk = ext(cur());
    if (xk && xk.act) { const r = xk.act(name, btn, cur()); if (r !== undefined) return r; }
    const d = btn && btn.dataset.d ? btn.dataset.d.split(',').map(Number) : null;
    switch (name) {
      case 'cell': { // 칸에 넣을 것: 봉은 바로, 나머지는 몇 개인지 둘째 줄에서
        const k = btn.dataset.k;
        if (k === 'rod') return fillCell('rod');
        cellKind = cellKind === k ? '' : k; quickKey = ''; renderQuick();
        return cellKind;
      }
      case 'cell-n': return fillCell(cellKind, Number(btn.dataset.n) || 1);
      case 'box': if (foldedPhone()) addOpen = null; makeBox(); return true;
      case 'bring': return bringStrays();
      case 'nudge': return nudge([d[0] * step, d[1] * step, 0]);
      case 'depth': return nudge([0, 0, d[0] * step]);
      case 'step': step = STEPS[(STEPS.indexOf(step) + 1) % STEPS.length]; quickKey = ''; renderQuick(); return step;
      case 'more': { // 펼친 줄이 도면 아래쪽을 가리지 않게, 맞춘 화면이면 막대 위로 다시 맞춤
        const auto = autoFitted();
        barOpen = !barOpen; quickKey = ''; renderQuick(); refitSoon(auto);
        return barOpen;
      }
      case 'rot': return rotateInView();
      case 'vr': return vertexRound(d[0]);
      case 'vr-edit': return vertexRound(0, true);
      case 'vdel': { const el = cur(), q = curPart(); if (!el || !q || q.s !== 'poly' || !vsel || q.pts.length <= 3) return null; setPart(el, q.id, dropVertex(q, vsel.i), '꼭짓점 지우기'); vsel = null; quickKey = ''; renderQuick(); render(); return true; }
      case 'ebend': return edgeBend('toggle');
      case 'eflip': return edgeBend('flip');
      case 'eb-edit': return edgeBend('edit');
      case 'eadd': return edgeAddPoint();
      case 'vclose': vsel = null; quickKey = ''; renderQuick(); render(); return true;
      case 'hole': return holeAdd();
      case 'h-edit': return holeEdit();
      case 'h-dup': return holeDup();
      case 'h-del': return holeDelete();
      case 'hclose': hsel = null; quickKey = ''; renderQuick(); render(); return true;
      case 'pen-undo': { const T = App.tools.current; return T && T.undo ? T.undo() : false; }
      case 'pen-done': { const T = App.tools.current; return T && T.finish ? T.finish() : false; }
      case 'pen-quit': { const T = App.tools.current; if (T && T.escape) T.escape(); App.ui.pickTool('dselect'); return true; }
      case 'pen-num': { // 치수로 찍기 줄 접고 펴기 (이 기기에 기억) — 펴면 길이 칸으로
        penNumOpen = !penNumOpen;
        try { localStorage.setItem('hjdm.penNum', penNumOpen ? '1' : '0'); } catch (_) { /* 이 기기에 못 남겨도 그대로 */ }
        quickKey = ''; renderQuick(); render();
        if (penNumOpen) { const i = document.getElementById('dsPenLen'); if (i) i.focus(); }
        return true;
      }
      case 'pn': return penDir(btn && btn.dataset.dir);
      case 'pn-ang': return penAngle();
      case 'ms-keep': return measureKeep();
      case 'ms-del': return measureDelete();
      case 'ms-quit': { meas = null; msel = null; App.ui.pickTool('dselect'); return true; }
      case 'cut': return cutPart();
      case 'bend': return bendPart();
      case 'round': return roundPart();
      case 'shape': return shapePart();
      case 'tilt': return tiltPart();
      case 'taper': return taperPart();
      case 'move': return movePart();
      case 'dup': return dupPart();
      case 'array': return arrayPart();
      case 'del': return deletePart();
      case 'pickmode': pickMode = !pickMode; quickKey = ''; renderQuick(); render(); if (pickMode) App.ui.toast(App.pointerTouch ? '함께 고르기 — 부재를 누를 때마다 더해지고 빠집니다. 빈 곳을 끌면 상자로 고르고, 화면 이동은 두 손가락으로.' : '함께 고르기 — 부재를 누를 때마다 더해지고 빠집니다. 빈 곳을 끌면 상자로 고릅니다 (Shift·Ctrl+클릭도 됨).'); return pickMode;
      case 'pall': return pickAll();
      case 'pclose': pick = []; sel = null; pickMode = false; formKey = ''; quickKey = ''; refreshPanes(); render(); return true;
      case 'pflip': return flipPicked(btn && btn.dataset.k === 'v' ? 'v' : 'h');
      case 'palign': return alignDialog();
      case 'plh': return lhChooser();
      case 'pmp': return mpSaveDialog(); // 고른 것을 내 부품에 저장 (3.20)
      case 'mp': { if (foldedPhone() && addOpen) { addOpen = null; quickKey = ''; renderQuick(); } return mpDialog(); } // 내 부품 넣기 (3.20)
      case 'pgroup': return pickGroup(cur(), picks()) ? ungroupPicked() : groupPicked();
      case 'pmat': return openPartFields({ sec: 'm-mat' });
      case 'edit': return openPartFields();
      case 'explode': return act('ds-explode');
      case 'add': { const made = addShape(btn.dataset.k); if (foldedPhone() && addOpen) { addOpen = null; quickKey = ''; renderQuick(); } return made; }
      case 'add-open': addOpen = true; quickKey = ''; renderQuick(); return true;
      case 'add-close': addOpen = false; quickKey = ''; renderQuick(); return true;
      default: return null;
    }
  }
  /* ── 부재 고치기: 자르기 · 꺾기 · 둥글게 (그림·3D 공통, 고른 부재 하나) ── */
  const AXN = ['폭 (X)', '깊이 (Y)', '높이 (Z)'];
  const DIRN = { '0+': '오른쪽으로', '0-': '왼쪽으로', '1+': '뒤로', '1-': '앞으로', '2+': '위로', '2-': '아래로' };
  const sizesOf = (q) => [q.w, q.d, q.h];
  const longAx = (q) => { const z = sizesOf(q); return z.indexOf(Math.max(...z)); };
  /** 두 축을 맞바꾸면 둥근 면의 축도 따라 바뀜 */
  const swapAx = (q, i, j) => (q.s !== 'rnd' ? {} : { ax: 'xyz'[q.ax === 'xyz'[i] ? j : q.ax === 'xyz'[j] ? i : 'xyz'.indexOf(q.ax)] });
  const segHtml = (id, opts, now) => `<div class="seg seg-inline ds-seg" role="radiogroup" id="${id}">${opts.map(([v, t, dis]) => `<button type="button" class="seg-btn" role="radio" data-v="${esc(v)}" aria-checked="${v === now}" ${dis ? 'disabled' : ''}>${esc(t)}</button>`).join('')}</div>`;
  const segOn = (body, id, cb) => { const box = body.querySelector(`#${id}`); if (!box) return; box.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (!b || b.disabled) return; box.querySelectorAll('[data-v]').forEach((x) => x.setAttribute('aria-checked', String(x === b))); if (cb) cb(b.dataset.v); }); };
  const segVal = (body, id) => { const b = body.querySelector(`#${id} [aria-checked="true"]`); return b ? b.dataset.v : null; };
  const numField = (id, label, v, unit = 'mm') => `<div class="field"><label class="field-label" for="${id}">${label}</label><div class="field-box"><input id="${id}" type="text" inputmode="decimal" value="${esc(String(v))}" autocomplete="off"><span class="field-unit">${unit}</span></div></div>`;
  /** 부재 하나를 여러 개로 바꿈 (첫 조각은 원래 id를 이어받아 고른 채로) */
  function replacePart(el, q, pieces, label) {
    const made = pieces.map((p, i) => ({ ...JSON.parse(JSON.stringify(q)), ...p, id: i === 0 ? q.id : uid() }));
    made.forEach((p) => {
      if (p.s !== 'rnd') { if (p.s !== 'poly' && p.s !== 'arc') delete p.ax; delete p.r; delete p.full; } else if (!p.full) delete p.full;
      if (p.s !== 'poly' && p.s !== 'arc') { delete p.pts; delete p.pg; delete p.rv; delete p.bw; }
      if (p.s !== 'poly') delete p.hl; // 구멍은 다각형 판에만
      if (p.s !== 'box') { delete p.ra; delete p.rd; }
      Object.keys(p).forEach((k) => { if (p[k] === undefined) delete p[k]; });
    });
    const list = [];
    userParts(el).forEach((x) => { if (x.id === q.id) list.push(...made); else list.push(x); });
    patch(el, label, { parts: list }, true);
    sel = made[0].id; formKey = '';
    refreshPanes();
    return made;
  }
  /** 자르기: 한 축(막대는 길이)을 따라 여러 조각으로 (같은 크기로, 또는 첫 조각 길이를 정해 둘로). 틈(톱날)을 둘 수 있음 */
  async function cutPart() {
    const el = cur(), q = curPart();
    if (!el || !q) { App.ui.toast('자를 부재를 먼저 고르세요 (직접 넣은 부재).'); return null; }
    if (q.s === 'rnd' || q.s === 'poly' || q.s === 'arc') { App.ui.toast('둥근·곡선·다각형 부재는 자를 수 없습니다. ‘모양 → 네모로 되돌리기’ 한 뒤 자르세요.'); return null; }
    if (D().turned(q)) { App.ui.toast('돌린 판은 자를 수 없습니다. ‘돌리기 → 곧게’ 한 뒤 자르고 다시 돌리세요.'); return null; }
    const bar = q.s === 'bar', len0 = bar ? D().lenOf(q) : null;
    let ax = bar ? 'L' : String(longAx(q));
    const lenOfAx = (a) => (a === 'L' ? len0 : sizesOf(q)[+a]);
    const r = await App.ui.dialog({
      title: `자르기 — ${q.n || '부재'}`,
      html: `${bar ? '<p class="props-meta">막대를 길이 방향으로 자릅니다.</p>' : `<div class="field"><span class="field-label">자를 길이 방향</span>${segHtml('dsCutAx', [0, 1, 2].map((k) => [String(k), `${AXN[k]} ${fmt(sizesOf(q)[k])}`]), ax)}</div>`}
        <div class="field-grid">${numField('dsCutN', '몇 개로', 2, '개')}${numField('dsCutA', '첫 조각 길이', r1(lenOfAx(ax) / 2))}${numField('dsCutG', '틈 (톱날)', 0)}</div>
        <p class="props-meta">개수만 바꾸면 같은 크기로 나눕니다. 둘로 자를 때는 첫 조각(왼쪽·앞·아래 쪽) 길이를 정할 수 있습니다. 1200-36 같은 셈도 됩니다.</p>`,
      actions: [{ id: 'cancel', label: '취소' }, { id: 'ok', label: '자르기', primary: true }],
      onOpen(body) {
        const n = body.querySelector('#dsCutN'), a = body.querySelector('#dsCutA');
        const sync = () => { const k = Math.round(calc(n.value)); a.disabled = k !== 2; if (k !== 2) a.value = r1(lenOfAx(ax) / Math.max(2, k || 2)); };
        segOn(body, 'dsCutAx', (v) => { ax = v; a.value = r1(lenOfAx(ax) / 2); sync(); });
        n.addEventListener('input', sync);
      },
    });
    if (r.id !== 'ok') return null;
    const N = Math.round(calc(r.body.querySelector('#dsCutN').value)), gap = Math.max(0, calc(r.body.querySelector('#dsCutG').value) || 0), total = lenOfAx(ax);
    if (!(N >= 2 && N <= 30)) { App.ui.toast('2~30개로 자를 수 있습니다.'); return null; }
    let lens;
    if (N === 2 && !r.body.querySelector('#dsCutA').disabled) { const a = calc(r.body.querySelector('#dsCutA').value); lens = [a, total - a - gap]; }
    else { const one = (total - gap * (N - 1)) / N; lens = Array.from({ length: N }, () => one); }
    if (lens.some((v) => !(v >= 1))) { App.ui.toast('조각 길이가 너무 짧습니다. 길이·틈을 확인하세요.'); return null; }
    let at = 0;
    const pieces = lens.map((L) => {
      const from = at; at += L + gap;
      if (bar) { const u = q.b.map((v, i) => (v - q.a[i]) / len0); return { a: q.a.map((v, i) => r1(v + u[i] * from)), b: q.a.map((v, i) => r1(v + u[i] * (from + L))) }; }
      const k = +ax; return { [POS[k]]: r1(q[POS[k]] + from), [SIZE[k]]: r1(L) };
    });
    return replacePart(el, q, pieces, `${N}조각으로 자르기`);
  }
  /** 꺾기: 정한 자리에서 끝 쪽을 꺾어 두 부재로 (판·각재는 90°로 세우거나 옆으로, 막대·LED는 아무 각도) */
  async function bendPart() {
    const el = cur(), q = curPart();
    if (!el || !q) { App.ui.toast('꺾을 부재를 먼저 고르세요 (직접 넣은 부재).'); return null; }
    if (q.s === 'rnd' || q.s === 'poly' || q.s === 'arc' || D().turned(q)) { App.ui.toast('둥근·곡선·다각형·돌린 부재는 꺾을 수 없습니다.'); return null; }
    const bar = q.s === 'bar', L = bar ? null : longAx(q), len = bar ? D().lenOf(q) : sizesOf(q)[L];
    const u = bar ? q.b.map((v, i) => (v - q.a[i]) / len) : null;
    const dirs = Object.keys(DIRN).filter((key) => { const k = +key[0]; if (!bar) return k !== L; return Math.abs(u[k]) < 0.95; }); // 막대와 나란한 쪽은 뺌
    let dir = dirs.includes('2+') ? '2+' : dirs[0];
    const r = await App.ui.dialog({
      title: `꺾기 — ${q.n || '부재'}`,
      html: `<div class="field-grid">${numField('dsBendAt', `꺾는 자리 (시작에서, 길이 ${fmt(len)})`, r1(len / 2))}${bar ? numField('dsBendDeg', '꺾는 각도', 90, '°') : ''}</div>
        <div class="field"><span class="field-label">끝 쪽을 어느 쪽으로</span>${segHtml('dsBendDir', dirs.map((k) => [k, DIRN[k]]), dir)}</div>
        <p class="props-meta">${bar ? '막대·LED 라인은 정한 각도로 꺾여 두 토막이 이어집니다.' : '판·각재는 90°로 꺾여 ㄱ자가 됩니다 (꺾인 쪽이 앞 판 끝에 붙어 섬). 위로 꺾으면 세운 판, 뒤·앞으로 꺾으면 ㄱ자 상판처럼 됩니다.'}</p>`,
      actions: [{ id: 'cancel', label: '취소' }, { id: 'ok', label: '꺾기', primary: true }],
      onOpen(body) { segOn(body, 'dsBendDir', (v) => { dir = v; }); },
    });
    if (r.id !== 'ok') return null;
    const sAt = calc(r.body.querySelector('#dsBendAt').value), k = +dir[0], sg = dir[1] === '+' ? 1 : -1;
    if (!(sAt >= 1 && sAt <= len - 1)) { App.ui.toast('꺾는 자리는 부재 길이 안이어야 합니다.'); return null; }
    if (bar) {
      const deg = calc(r.body.querySelector('#dsBendDeg').value), th = ((Number.isFinite(deg) ? Math.max(1, Math.min(179, deg)) : 90) * Math.PI) / 180;
      const e = [0, 0, 0]; e[k] = sg;
      const dot = e[0] * u[0] + e[1] * u[1] + e[2] * u[2], v = e.map((x, i) => x - dot * u[i]), vl = Math.hypot(...v) || 1;
      const d2 = u.map((x, i) => Math.cos(th) * x + (Math.sin(th) * v[i]) / vl), P = q.a.map((x, i) => x + u[i] * sAt), rest = len - sAt;
      return replacePart(el, q, [{ b: P.map(r1) }, { a: P.map(r1), b: P.map((x, i) => r1(x + d2[i] * rest)) }], '꺾기');
    }
    const lo = [q.x, q.y, q.z], sz = sizesOf(q), rest = len - sAt, T = 3 - L - k, p2 = {};
    p2[POS[L]] = r1(lo[L] + sAt - sz[k]); p2[SIZE[L]] = sz[k];                 // 꺾인 쪽의 두께 = 원래 그 쪽 크기
    p2[POS[k]] = r1(sg > 0 ? lo[k] + sz[k] : lo[k] - rest); p2[SIZE[k]] = r1(rest); // 꺾인 쪽 길이
    p2[POS[T]] = lo[T]; p2[SIZE[T]] = sz[T];
    return replacePart(el, q, [{ [SIZE[L]]: r1(sAt) }, p2], '꺾기');
  }
  /** 문·서랍으로: 고른 판을 문(왼쪽·오른쪽 경첩)·서랍 앞판·서랍 통으로 정하거나 되돌림 — 3D 보기에서 열리고, 경첩·레일·손잡이가 철물에 들어감.
      속성의 ‘3D에서 움직임’과 같은 값(mv). 뒤쪽에 있는 정면판을 문·앞판으로 정하면 몸통 앞으로 옮겨 줌 (고를 수 있음) */
  const MV_NAMES = { dl: '문짝', dr: '문짝', df: '서랍 앞판', dw: '서랍 통' }, PLAIN_NAMES = ['가로판', '세로판', '정면판', '판', '부재', '문짝', '서랍 앞판', '서랍 통'];
  async function movePart() {
    const el = cur(), q = curPart();
    if (!el || !q) { App.ui.toast('문·서랍으로 정할 판을 먼저 고르세요 (직접 넣은 부재).'); return null; }
    const built = D().build(el).parts.find((x) => x.id === q.id);
    if (!built || built.role !== 'panel' || q.s === 'bar' || q.s === 'poly' || q.s === 'arc' || D().turned(q)) { App.ui.toast('판만 문·서랍으로 정할 수 있습니다 (막대·곡선·기울인 부재는 안 됩니다).'); return null; }
    // 몸통(다른 부재들)의 앞면과 견줘, 이 판이 정면을 보는 판인데 뒤쪽에 있으면 앞으로 옮길지 물어봄
    const others = userParts(el).filter((x) => x.id !== q.id && x.s !== 'bar' && Number.isFinite(x.y) && Number.isFinite(x.d));
    const front = others.length ? Math.min(...others.map((x) => x.y)) : null, back = others.length ? Math.max(...others.map((x) => x.y + x.d)) : null;
    const facing = q.d <= q.w && q.d <= q.h, behind = facing && front != null && q.y + q.d / 2 > (front + back) / 2;
    let mv = q.mv || 'dl';
    const OPT = [['dl', '문 — 왼쪽 경첩', '마주 보고 왼쪽이 경첩 (오른쪽이 열림)'], ['dr', '문 — 오른쪽 경첩', '마주 보고 오른쪽이 경첩 (왼쪽이 열림)'], ['df', '서랍 앞판', '앞으로 나옴 — 레일·손잡이가 철물에'], ['dw', '서랍 통', '앞판과 함께 나오는 옆·밑·뒤판'], ['', '움직이지 않음', '그냥 판으로 되돌림']];
    const r = await App.ui.dialog({
      title: `문·서랍으로 — ${q.n || '부재'}`,
      html: `<div class="ds-mv" role="radiogroup" id="dsMv">${OPT.map(([v, t, sub]) => `<button type="button" class="btn btn-list ds-mv-opt" role="radio" data-v="${v}" aria-checked="${v === mv}"><span><b>${t}</b></span><small>${sub}</small></button>`).join('')}</div>
        ${behind ? '<label class="check-row" for="dsMvFront"><input type="checkbox" id="dsMvFront" checked><span><b>몸통 앞으로 옮기기</b><small>지금은 뒤쪽에 있습니다. 문·서랍 앞판은 몸통 앞에 덧댑니다</small></span></label>' : ''}
        <p class="props-meta">정한 뒤 3D 보기에서 ‘문 열기’를 누르면 열립니다. 문에는 경첩이, 서랍 앞판에는 레일이 부재표의 철물에 들어가고, 손잡이는 속성에서 고릅니다. 빈 칸에 맞는 문짝·서랍을 새로 넣으려면 정면도에서 빈 칸을 누르세요.</p>`,
      actions: [{ id: 'cancel', label: '취소' }, { id: 'ok', label: '정하기', primary: true }],
      onOpen(body) {
        const box = body.querySelector('#dsMv'), chk = body.querySelector('#dsMvFront');
        const sync = () => { if (chk) chk.closest('.check-row').hidden = !(mv === 'dl' || mv === 'dr' || mv === 'df'); };
        box.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (!b) return; mv = b.dataset.v; box.querySelectorAll('[data-v]').forEach((x) => x.setAttribute('aria-checked', String(x === b))); sync(); });
        sync();
      },
    });
    if (r.id !== 'ok') return null;
    const toFront = behind && (mv === 'dl' || mv === 'dr' || mv === 'df') && !!(r.body.querySelector('#dsMvFront') || {}).checked;
    const p = { mv: mv || undefined, ...(mv === 'df' || mv === 'dw' ? {} : { mx: undefined }), ...(toFront ? { y: r1(front - q.d) } : {}) };
    if (PLAIN_NAMES.includes(q.n || '부재')) p.n = mv ? MV_NAMES[mv] : (q.n === '문짝' || /^서랍/.test(q.n || '') ? '정면판' : q.n); // 흔한 이름이면 부재표에 알아보게 바꿔 줌
    setPart(el, q.id, p, mv ? '문·서랍으로 정하기' : '움직이지 않는 판으로');
    formKey = ''; quickKey = '';
    refreshPanes(); syncBar(); renderQuick();
    App.ui.toast(mv === 'dl' || mv === 'dr' ? `문으로 정했습니다 (${mv === 'dl' ? '왼쪽' : '오른쪽'} 경첩)${toFront ? ' — 몸통 앞으로 옮겼습니다' : ''}. 3D 보기에서 ‘문 열기’로 열어 보세요.` : mv === 'df' ? `서랍 앞판으로 정했습니다${toFront ? ' — 몸통 앞으로 옮겼습니다' : ''}. 3D 보기에서 ‘서랍 열기’로 열어 보세요.` : mv === 'dw' ? '서랍 통으로 정했습니다 (앞판과 함께 나옵니다).' : '움직이지 않는 판으로 되돌렸습니다.');
    return mv;
  }
  /** 돌리기 창: 고른 부재를 어느 그림에서 보고 몇 도 돌릴지 (가운데를 축으로). 반듯하거나 그 축으로만 기운 상자는 ‘기울기’(0이면 곧게),
      그 밖(막대·다각형·둥근 판·두 방향으로 돈 것)은 ‘더 돌릴 각도’. 곧게 되돌리기 · 좌우/위아래 뒤집기도 여기서. 재단 치수(w·d·h)는 그대로 */
  async function tiltPart(view0) {
    const el = cur(), q = curPart();
    if (!el || !q) { App.ui.toast('돌릴 부재를 먼저 고르세요 (직접 넣은 부재).'); return null; }
    const v = typeof view0 === 'string' ? view0 : viewNow();
    let ax = ORTHO.includes(v) ? VIEW_AX[v] : v === 'iso' ? 'z' : D().tilted(q) ? q.ra : 'y';
    const absMode = (a) => q.s === 'box' && !D().rotated(q) && (!D().tilted(q) || q.ra === a);
    const CH_ABS = [-60, -45, -30, -15, 0, 15, 30, 45, 60], CH_REL = [-90, -45, -30, -15, 15, 30, 45, 90, 180];
    const NAME = { y: '정면에서', z: '위에서', x: '옆에서' };
    const state = D().rotated(q) ? '지금 두 방향 이상으로 돌아가 있습니다.' : D().tilted(q) ? `지금 ${NAME[q.ra]} 보고 ${fmt(q.rd)}° 기울어 있습니다.` : q.s === 'bar' ? '막대는 가운데를 축으로 양 끝이 돕니다.' : '지금 반듯하게 놓여 있습니다.';
    const fieldHtml = (a) => (absMode(a) ? numField('dsTiltDeg', '기울기 (반시계가 +, 0이면 곧게)', D().tilted(q) ? q.rd : 30, '°') : numField('dsTiltDeg', '더 돌릴 각도 (반시계가 +)', 15, '°'));
    const chipsHtml = (a) => (absMode(a) ? CH_ABS : CH_REL).map((d) => `<button type="button" class="chip" data-deg="${d}">${d > 0 ? '+' : ''}${d}°</button>`).join('');
    let flip = null;
    const r = await App.ui.dialog({
      title: `돌리기 — ${q.n || '부재'}`,
      html: `<div class="field"><span class="field-label">어디서 보고 돌릴지</span>${segHtml('dsTiltAx', [['y', '정면에서'], ['z', '위에서'], ['x', '옆에서']], ax)}</div>
        <div id="dsTiltF">${fieldHtml(ax)}</div>
        <div class="ds-chips" id="dsTiltCh">${chipsHtml(ax)}</div>
        <div class="btn-row ds-flip"><button type="button" class="btn" data-flip="h">좌우 뒤집기</button><button type="button" class="btn" data-flip="v">위아래 뒤집기</button></div>
        <p class="props-meta">${esc(state)} 부재의 <b>가운데를 축으로</b> 돕니다. 판의 재단 치수는 그대로라 부재표에는 원래 크기와 ‘기울여 붙임’이 나옵니다. 그림에서는 고른 부재 오른쪽 위의 주황 <b>돌리기 점</b>을 끌어도 됩니다 (5°씩 · 15°·90°에 붙음 · Alt는 1°씩).</p>`,
      actions: [{ id: 'cancel', label: '취소' }, ...(D().turned(q) ? [{ id: 'flat', label: '곧게' }] : []), { id: 'ok', label: '돌리기', primary: true }],
      onOpen(body) {
        const chips = body.querySelector('#dsTiltCh');
        segOn(body, 'dsTiltAx', (x) => { ax = x; body.querySelector('#dsTiltF').innerHTML = fieldHtml(ax); chips.innerHTML = chipsHtml(ax); });
        chips.addEventListener('click', (e) => { const b = e.target.closest('[data-deg]'); if (b) body.querySelector('#dsTiltDeg').value = b.dataset.deg; });
        body.querySelector('.ds-flip').addEventListener('click', (e) => { const b = e.target.closest('[data-flip]'); if (!b) return; flip = b.dataset.flip; document.querySelector('#dialogFoot [data-id="ok"]').click(); });
      },
    });
    if (!r || r.id === 'cancel') return null;
    const el2 = cur(), qq = el2 && userParts(el2).find((x) => x.id === q.id);
    if (!qq) return null;
    const done = (on) => {
      formKey = ''; quickKey = '';
      refreshPanes(); renderQuick(); render();
      const fv = { y: 'front', z: 'top', x: 'side' }[ax];
      if (on && ORTHO.includes(viewNow()) && fv !== viewNow()) App.ui.toast(`${{ y: '정면', z: '평면', x: '측면' }[ax]}도에서 보면 돌린 모습이 잘 보입니다.`);
    };
    if (r.id === 'flat') { setPart(el2, qq.id, { ra: undefined, rd: undefined, rm: undefined }, '곧게 되돌리기'); done(false); return 0; }
    if (flip) { // 뒤집기: 고른 그림(어디서 보고)의 좌우·위아래로
      const next = D().flipBy(qq, { y: 'front', z: 'top', x: 'side' }[ax], flip);
      if (next === null) { App.ui.toast('이 부재는 그 방향으로 뒤집을 수 없습니다 (다각형은 모양이 보이는 그림에서 뒤집습니다).'); return null; }
      if (!Object.keys(next).length) { App.ui.toast('대칭이라 뒤집어도 같습니다.'); return null; }
      setPart(el2, qq.id, next, flip === 'h' ? '좌우 뒤집기' : '위아래 뒤집기'); done(true); return flip;
    }
    const val = calc(r.body.querySelector('#dsTiltDeg').value);
    if (!Number.isFinite(val)) { App.ui.toast('각도를 숫자로 넣어 주세요.'); return null; }
    let next;
    if (absMode(ax)) { // 반듯하거나 그 축으로만 기운 상자: 기울기를 그 값으로 (90°·180°는 축을 바꾼 반듯한 판으로)
      let rd = ((((val + 180) % 360) + 360) % 360) - 180;
      if (rd === -180) rd = 180;
      const flat = { ...qq, ra: undefined, rd: undefined };
      next = Math.abs(rd) <= 0.05 ? { ra: undefined, rd: undefined } : Math.abs(Math.abs(rd) - 90) < 0.05 || Math.abs(Math.abs(rd) - 180) < 0.05 ? D().rotateBy(flat, ax, rd) : { ra: ax, rd: Math.round(rd * 10) / 10, mv: undefined, mx: undefined, mo: undefined };
    } else next = D().rotateBy(qq, ax, val);
    if (!Object.keys(next).length) return 0;
    setPart(el2, qq.id, next, '부재 돌리기');
    done(true);
    return val;
  }
  /* ── 다각형의 고른 꼭짓점·변 (아래 막대): 둥글게 · 지우기 · 곡선으로 · 점 넣기 ── */
  const R_STEPS = [0, 10, 20, 30, 50, 80, 120, 200, 300, 500, 800, 1200];
  /** 꼭짓점 i를 둥글게 할 수 있는 가장 큰 반지름 (양쪽 변의 반까지) */
  function maxRound(P, i) {
    const n = P.length, A = P[(i + n - 1) % n], V = P[i], B = P[(i + 1) % n], la = Math.hypot(A[0] - V[0], A[1] - V[1]), lb = Math.hypot(B[0] - V[0], B[1] - V[1]);
    if (la < 1e-6 || lb < 1e-6) return 0;
    const th = Math.acos(Math.max(-1, Math.min(1, ((A[0] - V[0]) * (B[0] - V[0]) + (A[1] - V[1]) * (B[1] - V[1])) / (la * lb))));
    return th < 0.02 || th > Math.PI - 0.02 ? 0 : Math.min(la, lb) * 0.5 * Math.tan(th / 2);
  }
  const signedArea = (P) => P.reduce((t, p, i) => { const r = P[(i + 1) % P.length]; return t + p[0] * r[1] - r[0] * p[1]; }, 0);
  async function vertexRound(dir, ask) {
    const el = cur(), q = curPart();
    if (!el || !q || q.s !== 'poly' || !vsel || vsel.k !== 'v') return null;
    const i = vsel.i, P = absPts(q), n = P.length, rmax = Math.floor(maxRound(P, i)), bw = Array.isArray(q.bw) ? q.bw : [];
    if (Math.abs(+bw[(i + n - 1) % n] || 0) > 0.05 || Math.abs(+bw[i] || 0) > 0.05) { App.ui.toast('휜 변에 닿은 꼭짓점은 둥글게 할 수 없습니다 (그 변을 곧게 한 뒤에).'); return null; }
    if (rmax < 1) { App.ui.toast('이 꼭짓점은 곧게 이어져 있어 둥글게 할 수 없습니다.'); return null; }
    const now = (Array.isArray(q.rv) && +q.rv[i]) || 0;
    let rad;
    if (ask) { const v = await askNumber('모서리 반지름', now || Math.min(50, rmax), `이 꼭짓점을 둥글게 깎는 반지름입니다 (0이면 뾰족 · 가장 크게 ${fmt(rmax)}). 1200-36 처럼 셈도 됩니다.`); if (v == null) return null; rad = v; }
    else if (dir > 0) { const nx = R_STEPS.find((x) => x > now + 0.5); rad = nx == null ? rmax : nx; if (now >= rmax - 0.5) App.ui.toast(`더 둥글게 할 수 없습니다 (이 꼭짓점은 가장 크게 R${fmt(rmax)}).`); }
    else { const pv = [...R_STEPS].reverse().find((x) => x < Math.min(now, rmax) - 0.5); rad = pv == null ? 0 : pv; }
    rad = Math.max(0, Math.min(rmax, Math.round(rad)));
    const now2 = cur(), qq = now2 && userParts(now2).find((x) => x.id === q.id);
    if (!qq) return null;
    const rv = Array.isArray(qq.rv) && qq.rv.length === n ? qq.rv.slice() : P.map(() => 0);
    rv[i] = rad;
    setPart(now2, qq.id, refit(qq, absPts(qq), { rv: rv.some((x) => x > 0) ? rv : undefined }), rad ? '모서리 둥글게' : '모서리 뾰족하게');
    quickKey = ''; renderQuick(); render();
    return rad;
  }
  let bendTip = false;
  async function edgeBend(how) {
    const el = cur(), q = curPart();
    if (!el || !q || q.s !== 'poly' || !vsel || vsel.k !== 'e') return null;
    const i = vsel.i, P = absPts(q), n = P.length, A = P[i], B = P[(i + 1) % n], L = Math.hypot(B[0] - A[0], B[1] - A[1]), out = -Math.sign(signedArea(P) || 1); // 바깥쪽 (반시계 차례면 오른쪽)
    const now = (Array.isArray(q.bw) && +q.bw[i]) || 0;
    let sv;
    if (how === 'toggle') sv = now ? 0 : out * Math.max(1, Math.round(L * 0.15));
    else if (how === 'flip') sv = -now;
    else {
      const v = await askNumber('휘는 정도', Math.abs(now) || Math.round(L * 0.15), `변의 가운데가 곧은 선에서 벗어나는 거리입니다 (0이면 곧게 · 가장 크게 ${fmt(L * 0.95)}). 휘는 쪽은 ‘반대로’로 바꿉니다.`);
      if (v == null) return null;
      sv = (now ? Math.sign(now) : out) * Math.min(Math.abs(v), L * 0.95);
    }
    const bw = Array.isArray(q.bw) && q.bw.length === n ? q.bw.slice() : P.map(() => 0);
    bw[i] = r1(sv);
    setPart(el, q.id, refit(q, P, { bw: bw.some((b) => Math.abs(b) > 0.05) ? bw : undefined }), sv ? '변 휘기' : '변 곧게');
    quickKey = ''; renderQuick(); render();
    if (sv && how === 'toggle' && !bendTip) { bendTip = true; App.ui.toast('변 가운데의 주황 마름모를 끌면 휘는 정도가 바뀝니다.'); }
    return sv;
  }
  /** 고른 변 가운데에 꼭짓점 (휜 변이면 호 꼭대기에 넣고 두 반쪽이 같은 원을 따라 휨) */
  function edgeAddPoint() {
    const el = cur(), q = curPart();
    if (!el || !q || q.s !== 'poly' || !vsel || vsel.k !== 'e') return null;
    if (q.pts.length >= 24) { App.ui.toast('꼭짓점은 24개까지입니다.'); return null; }
    const i = vsel.i, P = absPts(q), n = P.length, A = P[i], B = P[(i + 1) % n], s0 = (Array.isArray(q.bw) && +q.bw[i]) || 0;
    const [mu, mv] = edgeMid(q, P, i), rv = Array.isArray(q.rv) && q.rv.length === n ? q.rv.slice() : null;
    let bw = Array.isArray(q.bw) && q.bw.length === n ? q.bw.slice() : null;
    if (bw && Math.abs(s0) > 0.05) {
      const L = Math.hypot(B[0] - A[0], B[1] - A[1]), s = Math.max(-0.95 * L, Math.min(0.95 * L, s0)), R = (L * L / 4 + s * s) / (2 * Math.abs(s)), c = Math.hypot(mu - A[0], mv - A[1]);
      const sh = Math.sign(s) * (R - Math.sqrt(Math.max(0, R * R - (c * c) / 4)));
      bw[i] = r1(sh); bw.splice(i + 1, 0, r1(sh));
    } else if (bw) bw.splice(i + 1, 0, 0);
    if (rv) rv.splice(i + 1, 0, 0);
    P.splice(i + 1, 0, [mu, mv]);
    setPart(el, q.id, refit(q, P, { rv: rv || undefined, bw: bw || undefined }), '꼭짓점 넣기');
    vsel = { id: q.id, k: 'v', i: i + 1 };
    quickKey = ''; renderQuick(); render();
    return true;
  }
  /** 모양: 판의 넓은 면을 둥글게(원·타원·모서리 R) 또는 여러 모양(사다리꼴·삼각형·육각형·화살표·별·하트…)으로, 또는 네모로 되돌림.
      다각형은 얇은 쪽을 뚫고 가는 축(ax)의 판이 됨 — 상판이면 위에서 본 모양, 옆판이면 옆에서 본 모양. 휜 변(bw)·둥근 모서리(rv)도 함께 */
  const POLY_SHAPES = [['trap', '사다리꼴', '윗변 양쪽을 들임'], ['slope', '한쪽 사선', '윗변 한쪽만 들임'], ['para', '평행사변형', '윗변을 옆으로 밂'], ['tri', '삼각형', '직각 삼각 (보강판·받침)'],
    ['cham', '모서리 따기', '네 구석을 비스듬히'], ['hex', '육각형', '둘러싼 네모 안에'], ['oct', '팔각형', '둘러싼 네모 안에'], ['house', '집 모양', '윗변 가운데가 뾰족'], ['notch', 'ㄱ자 따내기', '한 구석을 네모로'],
    ['rrect', '둥근 네모', '네 모서리를 둥글게'], ['arch', '아치', '윗변이 둥근 (반원까지)'], ['diamond', '마름모', '네 변 가운데가 꼭짓점'], ['arrow', '화살표', '→ 안내 표지'], ['arrow2', '양쪽 화살표', '↔'],
    ['chev', '꺾쇠', '> 모양'], ['star', '별', '다섯 꼭지'], ['cross', '십자', '+ 모양'], ['ushape', 'ㄷ자', 'U 모양 (가운데 따냄)'], ['tee', 'T자', '기둥 + 윗부분'], ['heart', '하트', '포토존·장식']];
  /** 모양마다 넣는 값: [a 이름, b 이름] (없으면 그 칸을 막음) */
  const SHAPE_ARGS = { trap: ['들이는 길이'], slope: ['들이는 길이'], para: ['밀리는 길이'], cham: ['따는 길이'], house: ['지붕 높이'], notch: ['따내는 폭', '따내는 높이'], rrect: ['모서리 반지름'], arch: ['아치 높이'],
    arrow: ['머리 길이', '몸통 두께'], arrow2: ['머리 길이', '몸통 두께'], chev: ['꺾이는 깊이'], star: ['안쪽 비율 (%)'], cross: ['팔 두께'], ushape: ['벽 두께'], tee: ['기둥 폭', '윗부분 높이'] };
  const shapeDefaults = (kind, U, V) => {
    const m = Math.min(U, V);
    switch (kind) {
      case 'house': return [V * 0.25, 0]; case 'notch': return [U * 0.4, V * 0.4]; case 'cham': return [m * 0.15, 0]; case 'rrect': return [m * 0.15, 0];
      case 'arch': return [Math.min(U / 2, V * 0.6), 0]; case 'arrow': return [Math.min(U * 0.35, V), V * 0.45]; case 'arrow2': return [Math.min(U * 0.25, V), V * 0.45];
      case 'chev': return [U * 0.3, 0]; case 'star': return [42, 0]; case 'cross': return [m * 0.34, 0]; case 'ushape': return [m * 0.25, 0]; case 'tee': return [U * 0.34, V * 0.3];
      default: return [U * 0.15, 0];
    }
  };
  /** 모양의 조절점과 둥근 모서리·휜 변: { pts: [[u, v]…] (u 0~U, v 0~V), rv?, bw? }. a·b는 SHAPE_ARGS의 값 */
  function shapeDef(kind, U, V, a, b) {
    const out = (pts, o = {}) => ({ pts, ...o });
    /** 바깥으로 휘는 깊이 → 저장 값 (점 차례로 갈 때 왼쪽이 +) */
    const outward = (pts, i, d) => { const bw = pts.map(() => 0); bw[i] = -Math.sign(signedArea(pts) || 1) * d; return bw; };
    switch (kind) {
      case 'trap': return out([[0, 0], [U, 0], [U - a, V], [a, V]]);
      case 'slope': return out([[0, 0], [U, 0], [U, V], [a, V]]);
      case 'para': return out([[0, 0], [U - a, 0], [U, V], [a, V]]);
      case 'tri': return out([[0, 0], [U, 0], [0, V]]);
      case 'cham': return out([[a, 0], [U - a, 0], [U, a], [U, V - a], [U - a, V], [a, V], [0, V - a], [0, a]]);
      case 'hex': return out([[0, V / 2], [U / 4, 0], [(3 * U) / 4, 0], [U, V / 2], [(3 * U) / 4, V], [U / 4, V]]);
      case 'oct': { const c = Math.min(U, V) * 0.2929; return out([[c, 0], [U - c, 0], [U, c], [U, V - c], [U - c, V], [c, V], [0, V - c], [0, c]]); }
      case 'house': return out([[0, 0], [U, 0], [U, V - a], [U / 2, V], [0, V - a]]);
      case 'notch': return out([[0, 0], [U, 0], [U, V - b], [U - a, V - b], [U - a, V], [0, V]]);
      case 'rrect': return out([[0, 0], [U, 0], [U, V], [0, V]], { rv: [a, a, a, a] });
      case 'arch': { const P = [[0, 0], [U, 0], [U, V - a], [0, V - a]]; return out(P, { bw: outward(P, 2, a) }); }
      case 'diamond': return out([[U / 2, 0], [U, V / 2], [U / 2, V], [0, V / 2]]);
      case 'arrow': return out([[0, (V - b) / 2], [U - a, (V - b) / 2], [U - a, 0], [U, V / 2], [U - a, V], [U - a, (V + b) / 2], [0, (V + b) / 2]]);
      case 'arrow2': return out([[0, V / 2], [a, 0], [a, (V - b) / 2], [U - a, (V - b) / 2], [U - a, 0], [U, V / 2], [U - a, V], [U - a, (V + b) / 2], [a, (V + b) / 2], [a, V]]);
      case 'chev': return out([[0, 0], [U - a, 0], [U, V / 2], [U - a, V], [0, V], [a, V / 2]]);
      case 'star': {
        const k = Math.max(15, Math.min(85, a)) / 100, raw = Array.from({ length: 10 }, (_, i) => { const t = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? k : 1; return [Math.cos(t) * r, Math.sin(t) * r]; });
        const x0 = Math.min(...raw.map((p) => p[0])), x1 = Math.max(...raw.map((p) => p[0])), y0 = Math.min(...raw.map((p) => p[1])), y1 = Math.max(...raw.map((p) => p[1]));
        const sk = Math.min(U / (x1 - x0), V / (y1 - y0)), ox = (U - (x1 - x0) * sk) / 2, oy = (V - (y1 - y0) * sk) / 2; // 찌그러지지 않게 같은 비율로, 판 가운데에
        return out(raw.map(([x, y]) => [ox + (x - x0) * sk, oy + (y - y0) * sk]));
      }
      case 'cross': { const c = (U - a) / 2, e = (V - a) / 2; return out([[c, 0], [c + a, 0], [c + a, e], [U, e], [U, e + a], [c + a, e + a], [c + a, V], [c, V], [c, e + a], [0, e + a], [0, e], [c, e]]); }
      case 'ushape': return out([[0, 0], [U, 0], [U, V], [U - a, V], [U - a, a], [a, a], [a, V], [0, V]]);
      case 'tee': return out([[(U - a) / 2, 0], [(U + a) / 2, 0], [(U + a) / 2, V - b], [U, V - b], [U, V], [0, V], [0, V - b], [(U - a) / 2, V - b]]);
      case 'heart': { // 두 둥근 볼(휜 변) + 아래 꼭지 — 그린 뒤 둘러싼 네모를 U × V에 맞춤
        const P = [[0.5, 0], [1, 0.62], [0.5, 0.8], [0, 0.62]], L = Math.hypot(0.5, 0.18), bw = P.map(() => 0), sg = -Math.sign(signedArea(P));
        bw[1] = sg * L * 0.62; bw[2] = sg * L * 0.62;
        const E = D().expandOutline(P, null, bw), x0 = Math.min(...E.map((p) => p[0])), x1 = Math.max(...E.map((p) => p[0])), y0 = Math.min(...E.map((p) => p[1])), y1 = Math.max(...E.map((p) => p[1]));
        const sk = Math.min(U / (x1 - x0), V / (y1 - y0)), ox = (U - (x1 - x0) * sk) / 2, oy = (V - (y1 - y0) * sk) / 2; // 같은 비율로 (찌그러진 하트가 되지 않게), 판 가운데에
        return out(P.map(([x, y]) => [ox + (x - x0) * sk, oy + (y - y0) * sk]), { bw: bw.map((v) => v * sk) });
      }
      default: return out([[0, 0], [U, 0], [U, V], [0, V]]);
    }
  }
  /** 예전 이름 (시험·다른 곳에서 씀): 꼭짓점만 */
  const shapePts = (kind, U, V, a, b) => shapeDef(kind, U, V, a, b).pts;
  /** 모양 고르기 단추의 작은 그림 (그 판의 가로세로 비율로) */
  function shapeSvg(kind, U, V) {
    const W = 46, H = 30, k = Math.min(W / Math.max(1, U), H / Math.max(1, V)), u = U * k, v = V * k, [a0, b0] = shapeDefaults(kind, U, V);
    if (kind === 'round') return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><ellipse cx="${W / 2}" cy="${H / 2}" rx="${u / 2}" ry="${v / 2}"/></svg>`;
    if (kind === 'box') return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><rect x="${(W - u) / 2}" y="${(H - v) / 2}" width="${u}" height="${v}"/></svg>`;
    const d = shapeDef(kind, U, V, a0, b0), E = D().expandOutline(d.pts, d.rv, d.bw);
    const pts = E.map(([x, y]) => `${((W - u) / 2 + x * k).toFixed(1)},${((H + v) / 2 - y * k).toFixed(1)}`).join(' ');
    return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><polygon points="${pts}"/></svg>`;
  }
  async function shapePart() {
    const el = cur(), q = curPart();
    if (!el || !q) { App.ui.toast('모양을 바꿀 판을 먼저 고르세요 (직접 넣은 부재).'); return null; }
    if (q.s === 'bar' || q.s === 'arc') { App.ui.toast('막대·휘는 띠는 모양을 바꿀 수 없습니다.'); return null; }
    const built = D().build(el).parts.find((x) => x.id === q.id), sheetLike = built && built.role === 'panel';
    if (!sheetLike || D().turned(q)) return D().turned(q) ? (App.ui.toast('돌린 판은 ‘돌리기 → 곧게’ 한 뒤에 모양을 바꾸세요.'), null) : roundPart(); // 각재·상판·기기는 둥글게만
    const z = sizesOf(q), ka = q.s === 'poly' ? D().planeOf(q)[2] : z.indexOf(Math.min(...z)), ax = 'xyz'[ka], [ku, kv] = D().PLANE[ax], U = z[ku], V = z[kv];
    let kind = 'trap';
    const back = q.s === 'poly' || q.s === 'rnd';
    const btn = (v, t, sub) => `<button type="button" class="btn ds-shape" role="radio" data-v="${v}" aria-checked="${v === kind}" title="${esc(sub)}">${shapeSvg(v, U, V)}<b>${esc(t)}</b></button>`;
    const r = await App.ui.dialog({
      title: `모양 — ${q.n || '부재'}`,
      html: `<div class="ds-shapes" role="radiogroup" id="dsShape">
          ${btn('round', '둥글게', '원·타원 · 모서리 R')}
          ${POLY_SHAPES.map(([v, t, sub]) => btn(v, t, sub)).join('')}
          ${back ? btn('box', '네모로', '되돌리기') : ''}
        </div>
        <div class="field-grid ds-shape-args">${numField('dsShapeA', '들이는 길이', '')}${numField('dsShapeB', '따내는 높이', '')}${numField('dsShapeR', '모서리 둥글게 (R)', 0)}</div>
        <div class="ds-shape-flips"><label class="check-row"><input type="checkbox" id="dsShapeFu"><span>좌우 뒤집기</span></label><label class="check-row"><input type="checkbox" id="dsShapeFv"><span>위아래 뒤집기</span></label></div>
        <p class="props-meta">이 판의 넓은 면(${fmt(U)} × ${fmt(V)})을 그 모양으로 자릅니다 — ${{ y: '정면도', z: '평면도', x: '측면도' }[ax]}에서 보입니다. 바꾼 뒤에는 그 그림에서 <b>꼭짓점을 끌어</b> 마음대로 고치고, 꼭짓점·변 가운데를 <b>누르면</b> 하나씩 둥글게·곡선으로 바꿀 수 있습니다. 부재표에는 둘러싼 네모 크기와 ‘다각형’(곡선이 있으면 ‘곡선’)이 나옵니다.</p>`,
      actions: [{ id: 'cancel', label: '취소' }, { id: 'ok', label: '바꾸기', primary: true }],
      onOpen(body) {
        const A = body.querySelector('#dsShapeA'), B = body.querySelector('#dsShapeB'), R = body.querySelector('#dsShapeR'), box = body.querySelector('#dsShape');
        const sync = () => {
          const names = SHAPE_ARGS[kind] || [], [da, db] = shapeDefaults(kind, U, V);
          [[A, names[0], da], [B, names[1], db]].forEach(([inp, nm, dv]) => {
            const f = inp.closest('.field');
            inp.disabled = !nm; f.classList.toggle('is-off', !nm);
            f.querySelector('.field-label').textContent = nm || '—';
            f.querySelector('.field-unit').textContent = kind === 'star' && inp === A ? '%' : 'mm';
            inp.value = nm ? r1(dv) : '';
          });
          const noR = kind === 'round' || kind === 'box' || kind === 'rrect';
          R.disabled = noR; R.closest('.field').classList.toggle('is-off', noR);
        };
        box.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (!b) return; kind = b.dataset.v; box.querySelectorAll('[data-v]').forEach((x) => x.setAttribute('aria-checked', String(x === b))); sync(); });
        sync();
      },
    });
    if (r.id !== 'ok') return null;
    if (kind === 'round') { if (q.s === 'poly') { App.ui.toast('다각형은 먼저 ‘네모로’ 되돌린 뒤 둥글게 하세요.'); return null; } return roundPart(); }
    const lo = [q.x, q.y, q.z];
    if (kind === 'box') return replacePart(el, q, [{ s: 'box', x: q.x, y: q.y, z: q.z, w: q.w, d: q.d, h: q.h, pts: undefined, pg: undefined, ax: undefined, t: undefined, r: undefined, full: undefined, rv: undefined, bw: undefined }], '네모로 되돌리기');
    const val = (id) => calc(r.body.querySelector(`#${id}`).value);
    const lim = { trap: Math.min(U, V * 99) / 2 - 1, cham: Math.min(U, V) / 2 - 1, house: V - 1, rrect: Math.min(U, V) / 2, arch: Math.min(V, U * 0.95), arrow: U - 1, arrow2: U / 2 - 1, chev: U - 1, star: 85, cross: Math.min(U, V) - 1, ushape: Math.min(U, V) / 2 - 1, tee: U - 1 }[kind] || U - 1;
    const a = Math.max(1, Math.min(Number.isFinite(val('dsShapeA')) ? val('dsShapeA') : shapeDefaults(kind, U, V)[0], lim));
    const b = Math.max(1, Math.min(Number.isFinite(val('dsShapeB')) ? val('dsShapeB') : shapeDefaults(kind, U, V)[1], V - 1));
    const R0 = Math.max(0, Number.isFinite(val('dsShapeR')) ? val('dsShapeR') : 0);
    const fu = r.body.querySelector('#dsShapeFu').checked, fv = r.body.querySelector('#dsShapeFv').checked;
    const def = shapeDef(kind, U, V, a, b);
    const pts = def.pts.map(([u, v]) => [fu ? U - u : u, fv ? V - v : v]);
    const bw = def.bw && fu !== fv ? def.bw.map((x) => -x) : def.bw; // 한 번 뒤집으면 왼쪽·오른쪽이 바뀜
    let rv = def.rv || null;
    if (R0 > 0 && kind !== 'rrect') rv = pts.map((_, i) => Math.max(R0, rv ? rv[i] : 0));
    const S = D().SHEETS.find((x) => x.id === q.m) ? q.m : 'ply18';
    const P = D().polyOn(ax, q.n, S, pts.map(([u, v]) => [lo[ku] + u, lo[kv] + v]), lo[ka], z[ka], { rv: rv || undefined, bw: bw || undefined });
    const made = replacePart(el, q, [{ s: 'poly', m: S, x: P.x, y: P.y, z: P.z, w: P.w, d: P.d, h: P.h, pts: P.pts, ax: ax === 'y' ? undefined : ax, pg: true, r: undefined, full: undefined, mv: ax === 'y' ? q.mv : undefined, rv: rv || undefined, bw: bw || undefined }], `${(POLY_SHAPES.find((x) => x[0] === kind) || ['', '모양'])[1]}(으)로`);
    vsel = null; quickKey = ''; renderQuick();
    if (ORTHO.includes(viewNow()) && FACE_VIEW[ax] !== viewNow()) App.ui.toast(`${{ y: '정면', z: '평면', x: '측면' }[ax]}도에서 보면 바뀐 모양과 꼭짓점이 보입니다.`);
    return made;
  }
  /* ── 구멍 (3.17): 판에 원·네모·긴 구멍. 네모 판·원판은 같은 크기의 다각형 판으로 바꿔서 뚫음 (모양·부재표는 그대로).
     그림(윤곽을 마주 보는 그림)에서 청록 점을 끌어 옮기고, 누르면 아래 막대에서 크기·복제·지우기 ── */
  /** 그 그림에서 구멍 자리를 재는 두 끝의 이름: [가로, 세로] — 평면도의 세로는 앞, 측면도의 가로는 앞 */
  const holeEnds = (view) => [view === 'side' ? '앞' : '왼쪽', view === 'top' ? '앞' : '아래'];
  /** 긴 구멍(양 끝이 반원)인지 */
  const isSlot = (h) => !!h && h.k === 'r' && h.r > 0 && Math.abs(h.r - Math.min(h.w, h.h) / 2) < 0.06;
  /** 구멍 이름: Ø60 · 100×40 R10 · 긴 120×30 */
  const holeName = (h) => (!h ? '' : h.k !== 'r' ? `Ø${fmt(h.w)}` : isSlot(h) ? `긴 ${fmt(h.w)}×${fmt(h.h)}` : `${fmt(h.w)}×${fmt(h.h)}${h.r > 0 ? ` R${fmt(h.r)}` : ''}`);
  const HOLE_PRE = [['c60', '전선 Ø60', { k: 'c', w: 60 }], ['c80', '전선 Ø80', { k: 'c', w: 80 }], ['grip', '손잡이 120×30', { k: 'r', w: 120, h: 30, r: 15 }], ['sink', '싱크 760×440', { k: 'r', w: 760, h: 440, r: 30 }]];
  /** 새 구멍 자리: 판 가운데부터, 막히면 1/4 자리들로 (다 막히면 가운데) */
  function holeSpot(q, h) {
    const [ku, kv] = D().planeOf(q), z = [q.w, q.d, q.h], U = z[ku], V = z[kv], have = Array.isArray(q.hl) ? q.hl : [];
    for (const [a, b] of [[0.5, 0.5], [0.25, 0.5], [0.75, 0.5], [0.5, 0.25], [0.5, 0.75], [0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
      const c = { ...h, u: r1(U * a), v: r1(V * b) }, R = D().holeRings({ ...q, hl: [...have, c] });
      if (R[R.length - 1].ok) return c;
    }
    return { ...h, u: r1(U / 2), v: r1(V / 2) };
  }
  /** 구멍 모양·크기·자리 창: 고친 구멍 (취소면 null) */
  async function holeDialog(q, h0, title, okLabel) {
    const [ku, kv] = D().planeOf(q), z = [q.w, q.d, q.h], U = z[ku], V = z[kv], view = FACE_VIEW[q.ax] || 'front', en = holeEnds(view);
    let kind = h0.k !== 'r' ? 'c' : isSlot(h0) ? 's' : 'r';
    const pr = App.ui.dialog({
      title,
      html: `<div class="btn-row ds-hole-pre">${HOLE_PRE.map(([id, t]) => `<button type="button" class="btn btn-sm" data-pre="${id}">${esc(t)}</button>`).join('')}</div>
        <div class="field"><span class="field-label">모양</span>${segHtml('dsHoleK', [['c', '원'], ['r', '네모'], ['s', '긴 구멍']], kind)}</div>
        <div class="field-grid ds-hole-size">${numField('dsHoleW', '지름', r1(h0.w))}${numField('dsHoleH', '세로', r1(h0.h || h0.w))}${numField('dsHoleR', '모서리 R', r1(h0.r || 0))}${numField('dsHoleA', '각도', r1(h0.a || 0), '°')}</div>
        <div class="field-grid">${numField('dsHoleU', `${en[0]} 끝에서`, r1(h0.u))}${numField('dsHoleV', `${en[1]} 끝에서`, r1(h0.v))}</div>
        <div class="btn-row"><button type="button" class="btn btn-sm" data-pre="mid">판 가운데로</button></div>
        <p class="props-meta">자리는 구멍 <b>가운데</b>까지 — 판(${esc(fmt(U))} × ${esc(fmt(V))})의 ${en[0]}·${en[1]} 끝에서 ${{ front: '정면도', top: '평면도', side: '측면도' }[view]} 기준으로 잽니다. 그림에서 청록 점을 끌어 옮겨도 되고, 누르면 아래 막대에서 크기·복제·지우기를 고릅니다. 1200-36 처럼 셈도 됩니다.</p>`,
      actions: [{ id: 'cancel', label: '취소' }, { id: 'ok', label: okLabel, primary: true }],
      onOpen(body) {
        const $ = (id) => body.querySelector(`#${id}`);
        const sync = () => {
          const lab = (id, t, on) => { const f = $(id).closest('.field'); f.querySelector('.field-label').textContent = t; $(id).disabled = !on; f.classList.toggle('is-off', !on); };
          lab('dsHoleW', kind === 'c' ? '지름' : kind === 's' ? '길이' : '가로', true);
          lab('dsHoleH', kind === 's' ? '폭' : '세로', kind !== 'c');
          lab('dsHoleR', '모서리 R', kind === 'r');
          lab('dsHoleA', '각도', kind !== 'c');
        };
        segOn(body, 'dsHoleK', (v) => { kind = v; sync(); });
        body.addEventListener('click', (e) => {
          const b = e.target.closest('[data-pre]');
          if (!b) return;
          if (b.dataset.pre === 'mid') { $('dsHoleU').value = r1(U / 2); $('dsHoleV').value = r1(V / 2); return; }
          const p = (HOLE_PRE.find((x) => x[0] === b.dataset.pre) || [])[2];
          if (!p) return;
          kind = p.k === 'c' ? 'c' : isSlot(p) ? 's' : 'r';
          body.querySelectorAll('#dsHoleK [data-v]').forEach((x) => x.setAttribute('aria-checked', String(x.dataset.v === kind)));
          $('dsHoleW').value = p.w; $('dsHoleH').value = p.h || p.w; $('dsHoleR').value = p.r || 0;
          sync();
        });
        sync();
      },
    });
    const inp = document.querySelector('#dialogBody #dsHoleW');
    if (inp && !App.pointerTouch) { inp.focus(); inp.select(); }
    const r = await pr;
    if (r.id !== 'ok') return null;
    const val = (id, d) => { const v = calc(r.body.querySelector(`#${id}`).value); return Number.isFinite(v) ? v : d; };
    const w = val('dsHoleW', h0.w), hh = val('dsHoleH', h0.h || w), rr = val('dsHoleR', 0), a = val('dsHoleA', h0.a || 0), u = val('dsHoleU', h0.u), v = val('dsHoleV', h0.v);
    if (!(w >= 2) || (kind !== 'c' && !(hh >= 2))) { App.ui.toast('구멍 크기는 2mm 넘게 넣어 주세요.'); return null; }
    const h = kind === 'c' ? { k: 'c', u, v, w } : { k: 'r', u, v, w, h: hh, ...(kind === 's' ? { r: Math.min(w, hh) / 2 } : rr > 0 ? { r: rr } : {}), ...(Math.abs(a) > 0.05 ? { a } : {}) };
    return (D().cleanHoles([h]) || [])[0] || null;
  }
  const holeWarn = () => App.ui.toast('구멍이 판 밖으로 나가거나 다른 구멍과 겹쳐서 뚫리지 않습니다 — 빨간 점선을 끌어 옮기거나 크기를 줄이세요.');
  /** 구멍 넣기: 고른 판에 (네모 판·원판은 다각형 판으로 바꿔서) */
  async function holeAdd() {
    const el = cur(), q = curPart();
    if (!el || !q) { App.ui.toast('구멍을 낼 판을 먼저 고르세요 (직접 넣은 부재).'); return null; }
    const built = D().build(el).parts.find((x) => x.id === q.id);
    if (q.s === 'bar' || q.s === 'arc' || !built || built.role !== 'panel') { App.ui.toast('구멍은 판에만 낼 수 있습니다 (막대·휘는 띠·상판·기기는 안 됩니다).'); return null; }
    if (D().turned(q)) { App.ui.toast('돌린 판은 ‘돌리기 → 곧게’ 한 뒤에 구멍을 내세요.'); return null; }
    const conv = D().holeable(q);
    if (!conv) { App.ui.toast(q.s === 'rnd' ? '타원 판에는 구멍을 낼 수 없습니다 — 원·네모·모서리 R·다각형 판은 됩니다.' : '이 부재에는 구멍을 낼 수 없습니다.'); return null; }
    if ((q.hl || []).length >= 20) { App.ui.toast('구멍은 판 하나에 20개까지입니다.'); return null; }
    if (conv.s && !D().SHEETS.find((x) => x.id === q.m)) conv.m = 'ply18'; // 다각형 판은 판재로 (모양 바꾸기와 같게)
    const q2 = { ...q, ...conv };
    Object.keys(q2).forEach((k) => { if (q2[k] === undefined) delete q2[k]; });
    const h = await holeDialog(q2, holeSpot(q2, { k: 'c', w: 60 }), `구멍 뚫기 — ${q.n || '판'}`, '뚫기');
    const now = cur();
    if (!h || !now || !userParts(now).some((x) => x.id === q.id)) return null;
    const hl = [...(q2.hl || []), h];
    setPart(now, q.id, { ...conv, hl }, '구멍 뚫기');
    hsel = { id: q.id, i: hl.length - 1 }; vsel = null; formKey = ''; quickKey = '';
    refreshPanes(); renderQuick(); render();
    const view = FACE_VIEW[q2.ax] || 'front', R = D().holeRings({ ...q2, hl });
    if (!R[R.length - 1].ok) holeWarn();
    else if (ORTHO.includes(viewNow()) && view !== viewNow()) App.ui.toast(`${{ front: '정면', top: '평면', side: '측면' }[view]}도에서 보면 구멍을 끌어 옮기고 자리 치수를 고칠 수 있습니다.`);
    return h;
  }
  /** 고른 구멍 (지금 판에 있는 것): { el, q, i } 또는 null */
  const curHole = () => { const el = cur(), q = curPart(); return el && q && hsel && hsel.id === q.id && Array.isArray(q.hl) && hsel.i < q.hl.length ? { el, q, i: hsel.i } : null; };
  async function holeEdit() {
    const c = curHole();
    if (!c) return null;
    const h = await holeDialog(c.q, c.q.hl[c.i], `구멍 ${c.i + 1} — ${c.q.n || '판'}`, '바꾸기');
    const now = cur(), q2 = now && userParts(now).find((x) => x.id === c.q.id);
    if (!h || !q2 || !Array.isArray(q2.hl) || c.i >= q2.hl.length) return null;
    const hl = q2.hl.map((x, k) => (k === c.i ? h : x));
    setPart(now, q2.id, { hl }, '구멍 고치기');
    formKey = ''; quickKey = ''; refreshPanes(); renderQuick(); render();
    if (!D().holeRings({ ...q2, hl })[c.i].ok) holeWarn();
    return h;
  }
  /** 구멍 자리 숫자를 눌러 고침 (그림의 청록 치수 글자) */
  async function holePosEdit(t) {
    const el = cur(), q = el && userParts(el).find((x) => x.id === t.id);
    if (!q || !Array.isArray(q.hl) || t.i >= q.hl.length) return;
    const key = t.kind === 'hu' ? 'u' : 'v', en = holeEnds(t.view || FACE_VIEW[q.ax] || 'front')[key === 'u' ? 0 : 1];
    hsel = { id: q.id, i: t.i }; vsel = null; quickKey = ''; renderQuick(); render();
    const v = await askNumber(`구멍 ${t.i + 1} — ${en} 끝에서 가운데까지`, q.hl[t.i][key], '구멍 크기는 그대로 두고 옮깁니다. 1200-36 처럼 셈도 됩니다.');
    const now = cur(), q2 = now && userParts(now).find((x) => x.id === q.id);
    if (v == null || !q2 || !Array.isArray(q2.hl) || t.i >= q2.hl.length) return;
    const hl = q2.hl.map((x, k) => (k === t.i ? { ...x, [key]: r1(v) } : x));
    setPart(now, q2.id, { hl }, '구멍 옮기기');
    formKey = ''; quickKey = ''; refreshPanes(); renderQuick(); render();
    if (!D().holeRings({ ...q2, hl })[t.i].ok) holeWarn();
  }
  /** 고른 구멍 옆에 같은 구멍 하나 더 (오른쪽 → 왼쪽 → 위 → 아래 …에서 뚫리는 첫 자리) */
  function holeDup() {
    const c = curHole();
    if (!c) return null;
    const { el, q, i } = c, h = q.hl[i];
    if (q.hl.length >= 20) { App.ui.toast('구멍은 판 하나에 20개까지입니다.'); return null; }
    const g = (h.k === 'r' ? Math.max(h.w, h.h) : h.w) + 20;
    let to = null;
    for (const [du, dv] of [[g, 0], [-g, 0], [0, g], [0, -g], [g, g], [-g, g], [g, -g], [-g, -g]]) {
      const t = { ...h, u: r1(h.u + du), v: r1(h.v + dv) }, R = D().holeRings({ ...q, hl: [...q.hl, t] });
      if (R[R.length - 1].ok) { to = t; break; }
    }
    if (!to) { App.ui.toast('옆에 같은 구멍을 넣을 자리가 없습니다 — 판을 키우거나 구멍을 옮긴 뒤 하세요.'); return null; }
    setPart(el, q.id, { hl: [...q.hl, to] }, '구멍 복제');
    hsel = { id: q.id, i: q.hl.length }; formKey = ''; quickKey = ''; refreshPanes(); renderQuick(); render();
    return to;
  }
  /** 고른 구멍 지우기 — 마지막 구멍을 지운 네모 판은 다시 네모 판으로 (자르기·꺾기·문짝이 되게) */
  function holeDelete(i0) {
    const c = curHole(), el = cur(), q = curPart(), i = Number.isInteger(i0) ? i0 : c ? c.i : -1;
    if (!el || !q || !Array.isArray(q.hl) || i < 0 || i >= q.hl.length) return null;
    const hl = q.hl.filter((_, k) => k !== i), back = !hl.length && D().rectPoly(q);
    setPart(el, q.id, back ? { s: 'box', pts: undefined, pg: undefined, ax: undefined, rv: undefined, bw: undefined, hl: undefined } : { hl: hl.length ? hl : undefined }, '구멍 지우기');
    hsel = null; formKey = ''; quickKey = ''; refreshPanes(); renderQuick(); render();
    return true;
  }
  /** 테이퍼: 막대 한쪽 끝을 가늘게 (가늘어지는 다리). 곧은 각재(상자)는 비스듬한 막대(끝 점 둘)로 바뀜 — 세운 다리는 바닥 쪽이 가늘어짐 */
  async function taperPart() {
    const el = cur(), q = curPart();
    if (!el || !q) { App.ui.toast('가늘게 할 막대를 먼저 고르세요 (직접 넣은 부재).'); return null; }
    const built = D().build(el).parts.find((x) => x.id === q.id);
    if (!built || built.role !== 'bar' || q.s === 'rnd' || D().turned(q)) { App.ui.toast('각재·파이프(막대)만 가늘게 할 수 있습니다 (돌린 각재는 먼저 ‘돌리기 → 곧게’).'); return null; }
    const now = q.s === 'bar' && q.tp > 0 && q.tp < 1 ? Math.round(q.tp * 100) : 60;
    let end = 'b';
    const r = await App.ui.dialog({
      title: `테이퍼 — ${q.n || '막대'}`,
      html: `${numField('dsTaper', '가는 끝의 굵기 (100이면 곧은 막대)', now, '%')}
        ${q.s === 'bar' ? `<div class="field"><span class="field-label">어느 끝을 가늘게</span>${segHtml('dsTaperEnd', [['b', '끝 점 쪽'], ['a', '시작 점 쪽']], end)}</div>` : '<p class="props-meta">세운 각재는 <b>아래(바닥) 쪽</b>이, 눕힌 각재는 오른쪽·뒤쪽 끝이 가늘어집니다.</p>'}
        <p class="props-meta">다리처럼 한쪽으로 갈수록 가늘어지는 막대가 됩니다. 부재표에는 길이와 ‘끝을 가늘게 (테이퍼 ○%)’가 나옵니다.</p>`,
      actions: [{ id: 'cancel', label: '취소' }, { id: 'ok', label: '바꾸기', primary: true }],
      onOpen(body) { segOn(body, 'dsTaperEnd', (x) => { end = x; }); },
    });
    if (r.id !== 'ok') return null;
    const pc = calc(r.body.querySelector('#dsTaper').value);
    if (!(pc >= 20 && pc <= 100)) { App.ui.toast('20~100 사이의 값을 넣어 주세요.'); return null; }
    const tp = pc >= 99.5 ? undefined : Math.round(pc) / 100;
    if (q.s === 'bar') {
      setPart(el, q.id, end === 'a' && tp ? { a: q.b.slice(), b: q.a.slice(), tp } : { tp }, tp ? '막대 끝 가늘게' : '곧은 막대로');
      formKey = ''; quickKey = ''; refreshPanes(); renderQuick();
      return tp || 1;
    }
    if (!tp) return 1;
    // 곧은 각재(상자) → 끝 점 둘인 막대: 긴 쪽이 길이. 세운 것은 위 → 아래(아래가 가늘게), 눕힌 것은 왼쪽·앞 → 오른쪽·뒤
    const k = longAx(q), cen = [q.x + q.w / 2, q.y + q.d / 2, q.z + q.h / 2], lo = cen.slice(), hi = cen.slice();
    lo[k] = [q.x, q.y, q.z][k]; hi[k] = lo[k] + sizesOf(q)[k];
    const made = replacePart(el, q, [{ s: 'bar', a: (k === 2 ? hi : lo).map(r1), b: (k === 2 ? lo : hi).map(r1), tp, x: undefined, y: undefined, z: undefined, w: undefined, d: undefined, h: undefined, axis: undefined }], '막대 끝 가늘게');
    quickKey = ''; renderQuick();
    return made;
  }
  /** 둥글게: 원·타원으로, 모서리만 둥글게(반지름), 네모로 되돌리기. 둥근 면은 판이면 넓은 면, 기둥이면 단면 */
  async function roundPart() {
    const el = cur(), q = curPart();
    if (!el || !q) { App.ui.toast('둥글게 할 부재를 먼저 고르세요 (직접 넣은 부재).'); return null; }
    if (q.s === 'bar' || q.s === 'poly' || q.s === 'arc') { App.ui.toast(q.s === 'bar' ? '비스듬한 막대·LED는 둥글게 할 수 없습니다. 둥근 파이프는 자재에서 고르세요.' : '곡선·다각형 부재는 둥글게 바꿀 수 없습니다 (‘모양 → 네모로 되돌리기’ 한 뒤에).'); return null; }
    if (D().turned(q)) { App.ui.toast('돌린 판은 둥글게 할 수 없습니다. ‘돌리기 → 곧게’ 한 뒤에 하세요.'); return null; }
    const z = sizesOf(q), sorted = z.slice().sort((a, b) => a - b);
    const auto = sorted[0] < sorted[1] * 0.35 ? 'xyz'[z.indexOf(sorted[0])] : sorted[2] > sorted[1] * 2.5 ? 'xyz'[z.indexOf(sorted[2])] : 'z';
    let ax = q.s === 'rnd' ? q.ax : auto, how = q.s === 'rnd' ? (q.full ? 'full' : 'r') : 'full';
    const inPlane = (a) => { const [ku, kv] = D().RND_AX[a]; return Math.min(z[ku], z[kv]); };
    const r = await App.ui.dialog({
      title: `둥글게 — ${q.n || '부재'}`,
      html: `<div class="field"><span class="field-label">모양</span>${segHtml('dsRndHow', [['full', '원·타원'], ['r', '모서리만 둥글게'], ...(q.s === 'rnd' ? [['box', '네모로 되돌리기']] : [])], how)}</div>
        ${numField('dsRndR', '모서리 반지름', q.s === 'rnd' && !q.full ? q.r : r1(Math.min(50, inPlane(ax) / 2)))}
        <div class="field"><span class="field-label">둥근 면</span>${segHtml('dsRndAx', [['z', '위에서 보면 둥근'], ['y', '앞에서 보면 둥근'], ['x', '옆에서 보면 둥근']], ax)}</div>
        <p class="props-meta">상판·판은 넓은 면이, 기둥·각재는 단면이 둥글게 됩니다 (지금 크기를 둘러싼 네모 안에서). 부재표에는 둘러싼 네모 크기와 ‘둥글게 자름’이 나옵니다.</p>`,
      actions: [{ id: 'cancel', label: '취소' }, { id: 'ok', label: '바꾸기', primary: true }],
      onOpen(body) {
        const rr = body.querySelector('#dsRndR');
        const sync = () => { rr.disabled = how !== 'r'; };
        segOn(body, 'dsRndHow', (v) => { how = v; sync(); });
        segOn(body, 'dsRndAx', (v) => { ax = v; });
        sync();
      },
    });
    if (r.id !== 'ok') return null;
    if (how === 'box') { const c = { ...q, s: 'box' }; delete c.ax; delete c.r; delete c.full; return replacePart(el, q, [c], '네모로 되돌리기'); }
    const rad = how === 'r' ? Math.max(1, Math.min(inPlane(ax) / 2, calc(r.body.querySelector('#dsRndR').value) || 0)) : 0;
    return replacePart(el, q, [{ s: 'rnd', ax, ...(how === 'full' ? { full: true, r: 0 } : { full: false, r: r1(rad) }) }], how === 'full' ? '원·타원으로' : '모서리 둥글게');
  }

  /* ── 서랍(속성·집계)을 여닫을 때, 창 크기가 바뀔 때: 휴대폰은 설계물 줄·빠른 막대를 접고 보이는 칸에 다시 맞춤 ── */
  let sheetTimer = 0;
  function refitSoon(auto = autoFitted(), how = false) {
    clearTimeout(sheetTimer);
    sheetTimer = setTimeout(() => {
      if (!isMode() || !cur()) return;
      if (App.design3d && App.design3d.active()) { App.design3d.refit(); return; }
      if (auto) fit(); else keepInView(how);
    }, 140);
  }
  function syncSheet() {
    const stage = document.getElementById('stage'), sh = App.ui.sheet;
    if (!stage || !sh) return;
    const open = !!(App.ui.mobile && App.ui.mobile.matches) && sh.isOpen(), was = stage.classList.contains('ds-sheet-open'), auto = autoFitted();
    if (was !== open) { stage.classList.toggle('ds-sheet-open', open); previewSync(); quickKey = ''; renderQuick(); }
    // 서랍을 여닫음: 맞춘 그대로였으면 남은 칸에 다시 맞추고, 손으로 확대해 둔 화면이면 배율은 그대로 (고른 부재만 보이게)
    refitSoon(auto, was !== open ? 'sheet' : false);
  }
  /** 설계물이 하나도 없으면 가운데 안내 카드 */
  function syncEmpty() {
    const box = document.getElementById('dsEmpty');
    if (box) box.hidden = !(isMode() && !cur());
  }
  /** 쓰는 법 (표시 → 쓰는 법) */
  function helpDialog() {
    return App.ui.dialog({
      title: '설계 모드 쓰는 법',
      html: `<div class="ds-help">
        <h3>1. 그림 고르기</h3>
        <ul><li>위쪽 <b>정면 · 평면 · 측면</b>으로 보는 방향을 바꿉니다. <b>입체</b>는 돌려 보며 고치는 3D 화면, <b>전체</b>는 네 그림 한 장(PDF와 같음), <b>조립</b>은 부재를 벌려 놓고 부품 기호(A, B, C…)를 붙인 조립도입니다 (기호는 집계·부재표와 같음).</li>
          <li>휠·두 손가락으로 확대하고 빈 곳을 끌면 화면이 움직입니다. 부재를 고치는 동안 화면은 저절로 움직이지 않습니다 (전체를 보려면 <b>화면 맞춤</b>).</li>
          ${!(App.ui.mobile && App.ui.mobile.matches) ? '' : foldedPhone()
    ? '<li><b>휴대폰</b>: 막대를 접어 두었습니다 — 위쪽 단추(<b>정면 ▾</b>)로 보는 그림을 바꾸고, <b>왼쪽 위 ☰</b>를 열면 모드·파일·설정과 <b>설계물 이름</b> 단추(설계물 바꾸기·＋ 새 설계·치수/숨은선/미리보기)가 나옵니다. 아래에는 <b>도구</b>·<b>＋ 넣기</b>·<b>3D</b>(큰 3D 보기)·화면 맞춤·<b>속성·집계</b> 단추가 있고, 부재나 빈 칸을 고르면 그 자리가 고른 것의 단추(<b>편집</b>·복제·삭제…)로 바뀝니다.</li>'
    : '<li><b>휴대폰</b>: 위쪽의 <b>설계물 이름</b> 단추에 설계물 바꾸기·＋ 새 설계·치수/숨은선/미리보기가 있고, 큰 3D 보기는 오른쪽 아래 <b>3D</b> 단추, 속성·집계는 아래 도구 줄 오른쪽 끝의 <b>속성·집계</b>로 엽니다.</li>'}</ul>
        <h3>2. 부재 넣기</h3>
        <ul><li>빈 자유 설계는 <b>＋ 통 만들기</b>로 시작하면 쉽습니다 — 폭·높이·깊이만 넣으면 옆판·천판·지판·뒤판이 한 번에 생깁니다.</li>
          <li>아래 <b>+가로판 · +세로판 · +정면판 · +막대 · +LED</b>(휴대폰은 <b>＋ 넣기</b>를 누르면 펼쳐짐)를 누르면 바로 생깁니다. 가로판은 양옆 판 사이에 맞는 크기로 가장 넓은 칸 가운데에, 세로판은 위아래 판 사이에 맞춰 들어갑니다 (확대해 보고 있으면 보는 칸에).</li>
          <li><b>빈 칸을 누르면</b> 그 칸이 표시되고, 아래의 <b>선반 · 칸막이 · 서랍 · 문짝 · 봉</b>으로 한 번에 채웁니다 (선반 3장을 같은 간격으로, 서랍 3단 …).</li>
          <li>왼쪽(아래) 도구 <b>판 · 막대 · LED</b>로 끌어서 그려도 됩니다.</li></ul>
        <h3>3. 고치기</h3>
        <ul><li><b>속성</b>은 비슷한 것끼리 묶은 <b>서랍</b>입니다 (크기 · 모양·구성 · 재료·색 · 세부 치수 · LED 조명 · 치수 정보). 머리를 누르면 열리고 닫히며, 닫아 둔 서랍 머리에 지금 값이 보이고, 열어 둔 서랍은 다음에도 열려 있습니다. 맨 위에 <b>3D 보기</b> · 설계도면 PDF · 사물로 등록.</li>
          <li>부재를 누르면 아래 막대 첫 단추가 <b>편집</b>이 됩니다 — 누르면 속성 칸이 <b>그 부재만 고치는 칸</b>으로 바뀝니다: 직접 넣은 부재는 <b>크기 · 자리·옮기기(← → 앞뒤 위아래 단추) · 돌리기 · 모양 고치기 · 이름·자재</b>와 복제·지우기, 값으로 만든 부재(수납장의 문·선반…)는 <b>그 부재에 해당하는 값</b>(문짝 판재·색·손잡이 …)만 모아 보여 줍니다. <b>‹ 설계 전체</b>로 돌아갑니다.</li>
          <li>부재를 눌러 고르고 <b>끌면 옮겨집니다</b> (다른 판의 면에 붙으면 분홍 선이 보임). 둘레의 <b>청록 화살표</b>는 누르면 한 칸, <b>꾹 누르면 계속</b>, 끌면 그 방향으로만 옮깁니다 (꾹 누른 것은 되돌리기 한 번에 돌아감).</li>
          <li><b>주황 돌리기 점</b>(휜 화살)을 끌면 그 그림에서 돌아갑니다 — 5°씩, 15°·90° 가까이면 붙고 Alt는 1°씩. 그냥 누르면 <b>돌리기 창</b>(각도 칩·숫자·좌우/위아래 뒤집기·곧게). 다른 그림(평면·측면)에서 한 번 더 돌리면 <b>어느 방향으로든</b> 돌아갑니다 — 재단 치수는 그대로이고 부재표에 ‘비스듬히 붙임’이 적힙니다. 기운 판은 판을 따라 늘이고 줄이는 주황 점이 생깁니다.</li>
          <li><span class="ds-dot"></span> <b>주황 점</b>을 끌면 크기가 바뀝니다. <b>주황 치수 숫자</b>를 누르면 숫자로 고칩니다 (1200-36 같은 셈도 됨).</li>
          <li>아래 막대: <b>90°</b> 세우기·눕히기(돌린 판·다각형은 지금 그림에서 90° 돌림), <b>복제</b>, <b>삭제</b>, <b>더보기</b>(조금씩 옮기기 · 여러 개 · 자르기 · 꺾기 · 모양 · 구멍 · 돌리기 · 테이퍼 · 더 고르기).</li>
          <li><b>모양</b>(더보기): 그림을 보고 21가지에서 고릅니다 — 사다리꼴·사선·삼각형·육각형·팔각형·집·ㄱ자·둥근 네모·아치·마름모·화살표·양쪽 화살표·꺾쇠·별·십자·ㄷ자·T자·하트·둥글게 (좌우·위아래 뒤집기, 모든 모서리 R). 바꾼 뒤 <b>꼭짓점을 끌어</b> 마음대로 고칩니다.</li>
          <li><b>꼭짓점을 누르면</b> 아래에 <b>R − · R ＋</b>(그 모서리만 둥글게)와 지우기, <b>변 가운데를 누르면</b> <b>곡선으로 · 반대로 · 점 넣기</b>가 나옵니다. 휜 변은 호 꼭대기의 마름모를 끌어 휘는 정도를 바꿉니다. 변 가운데를 끌면 그 자리에 꼭짓점이 생깁니다.</li>
          <li>모양 판을 고르면 그림에 <b>변마다 길이</b>와 둥근 꼭짓점의 <b>R</b>이 적힙니다. 꼭짓점을 끌면 같은 판의 다른 꼭짓점과 <b>수평·수직</b>인 자리에 붙습니다 (분홍 점선). 숫자로 맞추려면 <b>편집 → 꼭짓점 치수</b> 표에서 꼭짓점마다 가로·높이·R·변 길이를 고칩니다.</li>
          <li>그림에 적힌 <b>변 길이 글자를 누르면</b> 그 변의 길이를 숫자로 바꿉니다. <b>늘어나는 쪽</b>(← 양쪽 →)을 고르면 그쪽 끝 점과, 거기서 직각으로 이어진 꼭짓점이 같이 옮겨져 모양 그대로 늘어납니다 (네모의 아랫변을 늘이면 오른쪽 변이 통째로). <b>R 글자</b>를 누르면 그 꼭짓점의 반지름을 바꿉니다.</li>
          <li><b>모양 그리기</b>: 왼쪽 도구 <b>모양</b>(P)을 고르고 꼭짓점을 차례로 찍습니다 (간격·가로세로·45°·앞서 찍은 점과 줄 맞춤에 붙음, Alt는 자유롭게 · 찍은 변마다 길이가 보임). <b>처음 점을 누르거나 완료</b>(Enter·두 번 누르기)로 닫으면 그 모양의 판이 생기고, 다른 부재와 겹치는 자리면 그 앞에 붙습니다. 잘못 찍은 점은 <b>점 지우기</b>(Backspace).</li>
          <li><b>치수로 찍기</b>: 첫 점을 찍은 뒤 아래 <b>길이 칸</b>에 mm를 넣고 <b>← ↑ ↓ →</b>를 누르면 앞 점에서 그만큼 떨어진 자리에 점이 찍힙니다. 비스듬한 변은 <b>∠</b>(길이와 각도, 오른쪽 0°·위 90°). 처음 점으로 돌아오면 닫혀 판이 됩니다 — 600 →, 400 ↑, 600 ←, 400 ↓ 이면 600×400 판. PC는 숫자를 치면 길이 칸으로 가고 화살표 글쇠로 찍습니다. 줄은 <b>숫자</b> 단추로 접고 폅니다.</li>
          <li><b>재기</b>(M): 두 점을 차례로 누르거나 끌면 길이·가로·세로가 나옵니다 (구석·꼭짓점·변 가운데·변 위에 붙음). <b>남기기</b>로 그림·PDF에 치수선을 남기고, 남긴 치수의 <b>숫자</b>를 누르면 골라서 <b>지우기</b>.</li>
          <li><b>테이퍼</b>로 다리 끝을 가늘게 합니다.</li>
          <li><b>문·서랍</b>: 판을 고르고 <b>더보기 → 문·서랍</b>에서 문(왼쪽·오른쪽 경첩)·서랍 앞판·서랍 통으로 정하면 <b>3D 보기</b>에서 열립니다 (속성의 ‘3D에서 움직임’과 같음). 빈 칸에 맞는 문짝·서랍은 빈 칸을 눌러 넣습니다.</li>
          <li>같은 자리를 다시 누르면 <b>뒤에 있는 부재</b>가 골라집니다.</li>
          <li><b>함께 고르기</b>: PC는 <b>Shift·Ctrl을 누른 채 부재를 누르면</b> 더하고 빼고, <b>Shift를 누른 채 빈 곳을 끌면</b> 상자 안에 다 들어간 부재를 고릅니다 (<b>Ctrl+A</b>는 직접 넣은 부재 모두). 휴대폰은 부재를 <b>꾹 누르거나</b> 더보기의 <b>더 고르기</b>를 켜고, 누를 때마다 더하고 빼며 빈 곳을 끌면 상자로 고릅니다. 함께 고른 것은 끌거나 화살표로 <b>같이 옮기고</b>, 아래 막대의 <b>복제 · 삭제</b>, 더보기의 <b>맞추기 · 묶기 · 여러 개 · 자재·색</b>을 한 번에 합니다 (실행 취소도 한 번에). <b>편집</b>을 누르면 고른 부재 목록 · 자재·마감 색 · 자리를 한 칸에서 고치고, 목록에서 하나를 누르면 그것만 고릅니다. 풀려면 <b>✕</b>나 Esc.</li>
          <li><b>맞추기</b>: 함께 고른 것의 왼쪽·가운데·오른쪽, 위·가운데·아래, 앞·뒤 끝을 맞춥니다. <b>같은 간격</b>은 양 끝 것은 그대로 두고 사이 틈을 고르게 (셋 이상), 틈을 숫자로 넣으면 첫째부터 그 틈으로 붙여 놓습니다. 좌우·위아래 뒤집기도 이 창에 있습니다.</li>
          <li><b>묶기</b>: 서랍 한 벌처럼 늘 같이 움직이는 부재를 한 묶음으로 (PC: <b>Ctrl+G</b>). 그다음부터는 하나만 눌러도 <b>묶음 전체</b>가 골라지고 끌면 통째로 옮겨집니다. <b>한 번 더 누르면 그 부재 하나만</b> 골라 고칩니다 (편집 칸의 ‘묶음 고르기 · 묶음에서 빼기’). 풀려면 묶음을 고르고 <b>묶음 풀기</b> (Ctrl+Shift+G). 복제·여러 개로 만든 것은 새 묶음이 됩니다.</li>
          <li><b>숨기기 · 잠그기</b>: 부재를 고르고 편집 칸(여럿이면 더보기의 <b>숨김·잠금</b>)에서. <b>숨기기</b>는 문짝·천판을 치우고 속을 고칠 때 — 2D·3D 작업 화면에서만 빠지고 PDF·부재표·재단에는 그대로 들어갑니다. <b>이것만 보기</b>는 고른 것만 남기고 나머지를 숨깁니다. <b>잠그기</b>는 뒤판·벽처럼 큰 판을 잘못 옮기지 않게 — 눌러도 안 골라지고 그 뒤 부재가 골라지며, 끌면 화면이 움직입니다. 숨기거나 잠근 것이 있으면 위쪽에 <b>주황 단추</b>가 생기고, 누르면 하나씩 또는 모두 풉니다 (PC: <b>Ctrl+Shift+H</b> 숨기기 · <b>Ctrl+Shift+L</b> 잠그기 — 아무것도 안 고르고 누르면 모두 풀기).</li>
          <li><b>내 부품</b>: 서랍 한 벌·손잡이 세트처럼 자주 쓰는 것을 고르고 편집 칸의 <b>내 부품에 저장</b> (여럿이면 더보기의 <b>부품 저장</b>)으로 이름 붙여 이 기기에 모아 둡니다. 다른 설계에서 <b>＋ 넣기 → 내 부품</b>을 열어 그림을 누르면 지금 부재들 오른쪽 바닥에 한 묶음으로 들어갑니다. 휴대폰↔PC는 내 부품 창의 <b>파일로 내보내기 · 파일 가져오기</b>로 옮깁니다. PC는 <b>Ctrl+C · Ctrl+X · Ctrl+V</b>로 복사·잘라내기·붙여넣기 — 다른 설계에 붙이면 같은 자리, 같은 설계면 옆이나 위로 한 벌씩.</li>
          <li><span class="ds-dot is-teal"></span> 수납장·테이블처럼 값으로 만든 설계는 청록 점을 끌거나 전체 치수 숫자를 눌러 크기를 바꾸고, 하나씩 고치려면 부재를 눌러 <b>부재로 풀어 고치기</b>.</li>
          <li><b>아트월</b>은 정면도에서 바로: <b>구역을 누르면</b> 아래에 마감(도장·웨인스코팅·템바·루바·타일…)·색·치수·나누기가 나오고, 구역 사이의 청록 <b>↔ 점</b>을 끌면 폭이 바뀝니다. <b>니치·TV 자리·선반·하부장·벽난로 자리</b>는 누르고 끌어 옮기고 주황 점으로 크기를 바꿉니다. 아무것도 안 골랐을 때의 <b>＋구역 · ＋니치 · ＋TV · ＋선반 · ＋하부장 · ＋벽난로 · ＋통로</b>로 넣습니다. 구역 <b>치수</b>에서 경계에 세로 조명을 켤 수 있습니다.</li>
          <li><b>틀만</b>(아트월·게이트): 위쪽 표시 단추 <b>틀만</b>을 켜면 마감·바탕판이 빠지고 속 틀과 부재 이름(샛기둥·킹스터드·헤더·크리플…), 개구부의 틀 안치수가 나옵니다 — 그때는 틀 부재를 눌러 길이를 봅니다.</li></ul>
        <h3>4. 입체(3D)에서</h3>
        <ul><li>빈 곳을 끌면 돌아가고, 방향 단추(앞·오른쪽·뒤·왼쪽·위)로 보는 쪽을 정합니다.</li>
          <li>고른 부재를 끌면 바닥을 따라(옆에서 보면 좌우·위아래로) 옮겨집니다. 직접 넣은 부재를 고르면 왼쪽에 <b>크기 · 옮기기 · 돌리기</b> 단추가 나옵니다.</li>
          <li><b>크기</b>: 주황 점을 끌어 그 면을 늘이고 줄이고, 위쪽 <b>↕</b> 점은 높이, 그 옆 <b>주황 돌리기 점</b>은 위에서 본 방향으로 돌립니다.</li>
          <li><b>옮기기</b>: 부재 가운데에서 뻗은 <b>X(빨강) · Y(초록) · Z(파랑)</b> 화살표 끝 점을 끌면 그 방향으로만 옮겨집니다 (10mm·다른 부재 면에 붙음, Alt는 1mm).</li>
          <li><b>돌리기</b>: 부재를 두른 <b>X · Y · Z 고리</b>를 끌면 그 축으로 돕니다 (5°씩 · 15°·90°에 붙음) — 세 방향 어디로든.</li>
          <li>점을 끌지 않고 누르면 숫자로 넣습니다 (화살표는 옮길 거리, 고리는 돌리기 창).</li>
          <li>3D에서도 <b>Shift·Ctrl을 누른 채 누르면</b>(휴대폰은 더보기의 <b>더 고르기</b>를 켜고 누르면) 여럿을 고르고, 고른 것 가운데 하나를 끌면 모두 같이 옮겨집니다.</li>
          <li><b>모양</b> 도구를 고르면 입체에서 그립니다: 부재의 면을 누르고(청록 점선) 그 면 위에 점을 차례로 찍은 뒤 처음 점이나 <b>완료</b> — 그 면 앞에 모양 판이 생깁니다. 여기서도 길이 칸과 ← ↑ ↓ →로 치수대로 찍습니다 (마지막 점의 청록 화살이 → ↑ 방향).</li></ul>
        <h3>5. 뽑기</h3>
        <ul><li><b>집계</b>에 부재표(부품 기호·재단 치수·원장 수·재료비), <b>설계도면</b>(PDF: 도면 · 틀 도면 · 조립도 · 부재표)·DXF·CSV. <b>사물로 등록</b>하면 인테리어·조감도 도면에 놓을 수 있습니다.</li>
          <li>재단한 판에 부품 기호를 적어 두고 <b>조립</b> 그림대로 맞추면 됩니다 (벌린 거리는 보기 좋게 잡은 것).</li></ul>
      </div>`,
      actions: [{ id: 'close', label: '닫기', primary: true }],
    });
  }

  /** 보는 그림 바꾸기 (정면·평면·측면·입체·전체·조립) */
  function setView(v, doFit = true) {
    if (!DD().VIEWS.includes(v)) return;
    if (v === 'asm' && ['dbox', 'dbar', 'dled', 'dpen', 'dmeasure'].includes(App.ui.tool)) App.ui.pickTool('dselect'); // 조립도는 보기만: 그리기 도구는 내려놓음
    if (v === 'iso' && App.ui.tool === 'dmeasure') App.ui.pickTool('dselect'); // 재기는 정면·평면·측면에서
    if (App.design3d && App.design3d.pen && v !== 'iso') App.design3d.pen.reset(); // 입체에서 그리던 모양은 버림
    if (v !== App.current.designView) { meas = null; msel = null; const T = App.tools.current; if (T && T.first) T.first = null; }
    App.current.designView = v;
    App.ui.emit('current');
    syncBar();
    quickKey = '';
    renderQuick();
    sync3d();
    previewSync();
    if (doFit && isMode()) fit();
    render();
  }
  /** 입체 그림이면 3D 작업 화면을 띄움 (위쪽 줄 높이가 정해진 뒤) */
  function sync3d() {
    if (!App.design3d) return;
    App.design3d.sync();
    const stage = document.getElementById('stage');
    if (stage) stage.classList.toggle('is-3d', App.design3d.active());
  }

  /* ── 전체 미리보기: 작업하는 동안 오른쪽 위에 전체 모습을 3D로 (고치는 대로 바로 바뀜, 고른 부재는 주황, 끌어서 돌리기, 누르면 3D 창) ── */
  const pv = { orbit: null, cv2: null, raf: 0, last: 0, el: null, B: null, sel: undefined, doors: null, id: null, big: false, ver: 0, down: null, failed: false };
  const pvOn = () => App.current.designPreview !== false;
  const pvBox = () => document.getElementById('dsPreview');
  /** 보일지·자리·크기를 맞춤 (모드·설계물·설정이 바뀔 때) */
  function previewSync(refit = false) {
    const box = pvBox();
    if (!box) return;
    const el = isMode() ? cur() : null, show = !!el && pvOn() && viewNow() !== 'iso'; // 입체(3D 작업 화면)에서는 미리보기가 필요 없음
    const was = !box.hidden, mobile = !!(App.ui.mobile && App.ui.mobile.matches), stage0 = document.getElementById('stage');
    if (mobile) pv.big = false; // 휴대폰은 작은 타일만 (크게 보려면 눌러서 입체 화면으로)
    box.hidden = !show;
    box.classList.toggle('is-big', pv.big);
    if (stage0) stage0.classList.toggle('has-pv', show && mobile);
    const btn = document.getElementById('btnDsPreview');
    if (btn) btn.setAttribute('aria-pressed', String(pvOn()));
    if (!show) {
      if (!isMode() && pv.orbit) { // 다른 모드에서는 3D 자원을 놓아 줌 (다시 올 때는 새 캔버스로: 놓은 캔버스는 3D를 다시 못 씀)
        pv.orbit.dispose(); pv.orbit = null; pv.el = null; pv.B = null; pv.id = null;
        const old = box.querySelector('canvas'), fresh = old.cloneNode(false);
        old.replaceWith(fresh);
      }
      if (was && isMode()) fit();
      return;
    }
    // 자리: 위쪽 버튼 줄(보는 그림·설계물 막대)과 겹치지 않게. PC에서 버튼 줄이 오른쪽까지 오지 않으면 맨 위에.
    // 휴대폰: 설계물 줄(둘째 줄) 옆에 — 줄은 타일 앞에서 끝남 (style.css .has-pv)
    const st = document.getElementById('stageTop'), stage = document.getElementById('stage');
    if (st && stage) {
      const sr = stage.getBoundingClientRect(), tr = st.getBoundingClientRect(), bw = box.offsetWidth || 120;
      const chips = document.getElementById('designBar'), cr = chips && chips.offsetParent ? chips.getBoundingClientRect() : null;
      const clear = tr.right < sr.right - bw - 24;
      box.style.top = `${Math.round(mobile ? (cr ? cr.top - sr.top : tr.bottom - sr.top + 6) : clear ? 12 : tr.bottom - sr.top + 8)}px`;
    }
    if (!pv.orbit && !pv.failed) {
      const cv = box.querySelector('canvas');
      pv.orbit = new App.libraryUI.Orbit(cv);
      if (!pv.orbit.ok) { pv.orbit = null; pv.failed = true; }
    }
    pv.el = null; // 다음 번에 새로 그림
    if (!was || refit) setTimeout(() => { if (isMode()) fit(); }, 0);
    previewKick();
  }
  function previewKick() {
    const box = pvBox();
    if (!box || box.hidden || pv.raf) return;
    pv.raf = requestAnimationFrame(previewStep);
  }
  function previewStep(now) {
    pv.raf = 0;
    const box = pvBox(), el = isMode() ? cur() : null;
    if (!box || box.hidden || !el) return;
    const dlg = document.getElementById('dialog');
    if (!dlg.hidden && dlg.querySelector('canvas')) return; // 3D 보기처럼 그림을 그리는 창이 덮는 동안은 쉼 (닫히면 dialogclose로 다시)
    const doors = App.current.designDoors !== false, B = el.kind === 'model' ? el.objId : D().build(el); // 부재가 바뀌면 build가 새 결과를 돌려줌 (설계물은 그 자리에서 고쳐질 수 있어 결과로 비교)
    if (pv.el === el && pv.B === B && pv.sel === sel && pv.doors === doors) return;
    if (now - pv.last < 90) { pv.raf = requestAnimationFrame(previewStep); return; } // 끄는 동안은 1초에 10번쯤
    pv.last = now;
    pv.el = el; pv.B = B; pv.sel = sel; pv.doors = doors; pv.ver++;
    box.dataset.ver = String(pv.ver);
    if (el.kind === 'model') return previewModel(el);
    const m = D().toModel(el, { pick: sel, hideDoors: !doors, hideHidden: true }), wasEmpty = box.classList.contains('is-empty'); // 숨긴 부재는 작업 화면처럼 미리보기에서도 뺌 (3.20)
    box.classList.toggle('is-empty', !m);
    if (wasEmpty !== !m && App.ui.mobile && App.ui.mobile.matches) refitSoon(); // 휴대폰: 타일이 나타나거나 사라지면(첫 부재를 넣음·다 지움) 도면 자리를 다시 맞춤
    if (!m) return;
    if (pv.orbit) {
      const scene = App.library.sceneOf(m), same = pv.id === el.id;
      if (!same && typeof D().build(el).cam === 'number') pv.orbit.cam.yaw = D().build(el).cam;
      pv.orbit.set(scene, same);
      if (same) { // 같은 설계: 보는 방향·거리는 그대로 두고 가운데만 따라감 (크기가 크게 바뀌면 다시 맞춤)
        const b = scene.bounds, c = [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2];
        const r = Math.hypot(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]) / 2 || 0.5, cam = pv.orbit.cam;
        cam.target = c;
        if (r > cam.r * 1.25 || r < cam.r * 0.7) cam.dist = Math.max((r / Math.sin(0.25)) * 1.08, pv.orbit.fitDist(b, c) * 1.06);
        cam.r = r;
        pv.orbit.draw();
      }
      pv.id = el.id;
    } else previewFlat(el);
  }
  /** 내려받은 3D 모델 */
  async function previewModel(el) {
    const m = el.objId ? App.library.byId(el.objId) : null;
    if (!m || !pv.orbit) return;
    await App.library.ready(m.id);
    const e = App.library.data(m.id), model = e ? e.view || e.mesh : null;
    if (model && pv.orbit && pv.el === el) { pv.orbit.set(App.library.sceneOf(model), pv.id === el.id); pv.id = el.id; }
  }
  /** 3D를 못 쓰는 기기: 입체도(2D)를 작게 */
  function previewFlat(el) {
    const box = pvBox();
    let cv = pv.cv2;
    if (!cv) { cv = pv.cv2 = document.createElement('canvas'); cv.className = 'ds-prev-cv'; box.querySelector('canvas').replaceWith(cv); }
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth || 120, h = cv.clientHeight || 120;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    const ctx = cv.getContext('2d'), L = DD().layout(el), V = L.views.iso, k = Math.min((w - 16) / V.w, (h - 16) / V.h);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    ctx.translate((w - V.w * k) / 2, (h - V.h * k) / 2); ctx.scale(k, k); ctx.translate(-V.x, -V.y);
    DD().drawSheet(ctx, el, { px: 1 / k, view: 'iso', dims: false, sel, doors: App.current.designDoors !== false, caption: false });
  }
  function previewToggle(on = !pvOn()) {
    App.current.designPreview = on;
    App.ui.emit('current');
    previewSync(true);
  }

  /* ── 눌린 버튼·바뀐 칸 처리 (속성·집계 칸, 위쪽 막대) ── */
  async function act(name, btn = null) {
    const el = cur();
    switch (name) {
      case 'ds-li-add': case 'ds-li-del': case 'ds-li-up': case 'ds-li-down': { // 칸·모듈 목록
        const box = btn && btn.closest('[data-list]');
        if (!el || !box) return null;
        const k = box.dataset.list, f = fieldsOf(el).find((x) => x.k === k), row = btn.closest('[data-i]'), i = row ? +row.dataset.i : -1;
        const list = (Array.isArray(el.p[k]) ? el.p[k] : []).map((x) => ({ ...x }));
        if (name === 'ds-li-add') { if (list.length >= 24) { App.ui.toast('더 넣을 수 없습니다 (24개까지).'); return null; } list.push({ ...(f ? f.add : { t: 'door', w: 600 }) }); }
        else if (name === 'ds-li-del') list.splice(i, 1);
        else { const j = name === 'ds-li-up' ? i - 1 : i + 1; if (j < 0 || j >= list.length) return null; [list[i], list[j]] = [list[j], list[i]]; }
        patch(el, name === 'ds-li-add' ? '모듈 넣기' : name === 'ds-li-del' ? '모듈 지우기' : '모듈 차례 바꾸기', { p: { ...el.p, [k]: list } });
        formKey = ''; refreshPanes();
        return null;
      }
      case 'ds-new': return newDialog();
      case 'ds-3d': return open3d(el);
      case 'ds-pdf': return el ? App.designOut.exportPdf() : null;
      case 'ds-csv': return el ? App.designOut.exportCsv(el) : null;
      case 'ds-dxf': return el ? App.designOut.exportDxf(el) : null;
      case 'ds-glb': return el ? App.designOut.exportGlb(el) : null;
      case 'ds-object': return toObject(el);
      case 'ds-estimate': return el ? toEstimate(el) : null;
      case 'ds-copy': return el ? duplicate(el) : null;
      case 'ds-explode': {
        if (!el) return null;
        const r = await App.ui.dialog({ title: '부재로 풀기', html: `<p>‘${esc(el.name)}’의 부재를 하나씩 옮기고 고칠 수 있게 풉니다. 풀고 나면 폭·높이·선반 수 같은 값으로는 더 바꿀 수 없습니다.${el.kind === 'led' ? ' 전광판 캐비닛과 전력·무게 계산은 빠지고 틀만 남습니다.' : ''}</p><p class="props-meta">실행 취소(Ctrl+Z)로 되돌릴 수 있습니다.</p>`, actions: [{ id: 'cancel', label: '취소' }, { id: 'ok', label: '풀기', primary: true }] });
        if (r.id === 'ok') explode(el);
        return null;
      }
      case 'ds-del': {
        if (!el) return null;
        const r = await App.ui.dialog({ title: '설계 지우기', html: `<p>‘${esc(el.name)}’ 설계를 지울까요?</p><p class="props-meta">이미 ‘사물로 등록’한 것은 내 사물에 그대로 남습니다.</p>`, actions: [{ id: 'cancel', label: '취소' }, { id: 'ok', label: '지우기', danger: true }] });
        if (r.id === 'ok') remove(el);
        return null;
      }
      case 'ds-part-del': return deletePart();
      case 'ds-part-back': sel = null; vsel = null; pick = []; pickMode = false; formKey = ''; quickKey = ''; refreshPanes(); render(); return true; // ‹ 설계 전체
      case 'ds-part-nudge': { // 편집 칸의 조금씩 옮기기 (X·Y·Z 그대로의 방향). 함께 고른 것이면 모두
        const q = curPart(), many = el ? picks(el) : [];
        if (!el || (!q && !many.length) || !btn) return null;
        const sh = [0, 0, 0]; sh[+btn.dataset.ax] = (+btn.dataset.d || 0) * step;
        if (many.length) return moveParts(el, many, sh, '함께 옮기기');
        setPart(el, q.id, moved(q, sh), '부재 옮기기');
        return true;
      }
      case 'ds-pick-one': return btn ? setPicks([btn.dataset.id]) : null; // 함께 고른 것 중 하나만 (3.18)
      case 'ds-pick-out': return btn ? togglePick(btn.dataset.id) : null;
      case 'ds-pick-dup': return dupPart();
      case 'ds-mp-save': return mpSaveDialog(); // 내 부품에 저장 (3.20)
      case 'ds-pick-flip': return flipPicked(btn && btn.dataset.k === 'v' ? 'v' : 'h');
      case 'ds-pick-align': return alignDialog();
      case 'ds-lh-hide': case 'ds-lh-lock': { const n = lockHide(name === 'ds-lh-hide' ? 'hide' : 'lock'); if (n && compactBar() && App.ui.sheet) App.ui.sheet.set(0); return n; } // 휴대폰: 편집 칸을 닫아 도면을 보이게 (3.20)
      case 'ds-lh-iso': return isolatePicked();
      case 'ds-pick-group': return pickGroup(cur(), picks()) ? ungroupPicked() : groupPicked();
      case 'ds-pick-ungroup': return ungroupPicked();
      case 'ds-gp-pick': { const el = cur(); if (!el || !sel) return null; return setPicks(lastAs(unitOf(el, sel), sel)); }
      case 'ds-gp-out': return leaveGroup();
      case 'ds-part-step': {
        step = STEPS[(STEPS.indexOf(step) + 1) % STEPS.length]; quickKey = ''; renderQuick();
        document.querySelectorAll('.ds-nudge-step').forEach((b) => { b.textContent = `${step}mm`; });
        return step;
      }
      case 'ds-part-array': return arrayPart();
      case 'ds-part-cut': return cutPart();
      case 'ds-part-bend': return bendPart();
      case 'ds-part-round': return roundPart();
      case 'ds-part-shape': return shapePart();
      case 'ds-part-hole': return holeAdd();
      case 'ds-hole-edit': { const q = curPart(), i = btn ? +btn.dataset.i : -1; if (!q || !Array.isArray(q.hl) || !(i >= 0 && i < q.hl.length)) return null; hsel = { id: q.id, i }; vsel = null; quickKey = ''; renderQuick(); render(); return holeEdit(); }
      case 'ds-hole-del': return holeDelete(btn ? +btn.dataset.i : -1);
      case 'ds-part-tilt': return tiltPart();
      case 'ds-part-flat': { const el = cur(), q = curPart(); if (!el || !q) return null; setPart(el, q.id, { ra: undefined, rd: undefined, rm: undefined }, '곧게 되돌리기'); formKey = ''; quickKey = ''; refreshPanes(); renderQuick(); render(); return true; }
      case 'ds-part-taper': return taperPart();
      case 'ds-part-rot': { // 가운데를 지키며 두 치수를 맞바꿈
        const q = el && userParts(el).find((x) => x.id === sel);
        if (!q || q.s === 'bar' || q.s === 'poly' || q.s === 'arc') return null;
        const ax = btn && btn.dataset.ax, [a, b] = ax === 'z' ? ['w', 'd'] : ax === 'x' ? ['d', 'h'] : ['w', 'h'], pos = { w: 'x', d: 'y', h: 'z' };
        const r = (v) => Math.round(v * 10) / 10;
        setPart(el, sel, { [a]: q[b], [b]: q[a], [pos[a]]: r(q[pos[a]] + (q[a] - q[b]) / 2), [pos[b]]: r(q[pos[b]] + (q[b] - q[a]) / 2), ...swapAx(q, SIZE.indexOf(a), SIZE.indexOf(b)) }, '부재 돌리기');
        formKey = ''; refreshPanes();
        return null;
      }
      case 'ds-part-copy': {
        const q = el && userParts(el).find((x) => x.id === sel);
        if (!q) return null;
        const c = JSON.parse(JSON.stringify(q));
        delete c.id;
        if (c.s === 'bar') { c.a[0] += 100; c.b[0] += 100; } else c.x += 100;
        return addPart(el, c, '부재 복제');
      }
      default: return null;
    }
  }
  function onChange(e) {
    const t = e.target, el = cur();
    if (t.dataset.draw) { App.current[t.dataset.draw] = t.value; App.ui.emit('current'); return; }
    if (!el) return;
    if (t.dataset.dprice != null) { // 재료비 단가 (이 기기에 기억)
      D().setPrice(t.dataset.dprice, numIn(t.value) || 0);
      costOpen = true;
      refreshPanes();
      return;
    }
    if (t.dataset.li) { // 칸·모듈 목록의 값
      const box = t.closest('[data-list]'), row = t.closest('[data-i]');
      if (!box || !row) return;
      const k = box.dataset.list, i = +row.dataset.i, f = fieldsOf(el).find((x) => x.k === k);
      const list = (Array.isArray(el.p[k]) ? el.p[k] : []).map((x) => ({ ...x }));
      if (!list[i]) return;
      if (t.tagName === 'INPUT') { // 숫자 칸 (폭·높이·바닥에서). 칸마다 가장 작은 값(min)과 비워도 되는지(opt)를 정할 수 있음
        const k2 = t.dataset.li, v = numIn(t.value), def = f && f.item.find((c) => c.k === k2 && !c.options && (!c.when || c.when(list[i]))), min = def && def.min != null ? def.min : k2 === 'w' ? 20 : 0;
        if (def && def.opt && !t.value.trim()) { if (list[i][k2] == null) return; delete list[i][k2]; }
        else if (Number.isNaN(v) || v < min) { t.value = list[i][k2] == null ? '' : list[i][k2]; return; }
        else list[i][k2] = Math.round(v);
      } else {
        // 종류를 바꾸면: 폭이 예전 종류의 기본 폭 그대로였으면 새 종류의 기본 폭으로
        if (t.dataset.li === 't' && f && f.defw && list[i].w === f.defw[list[i].t] && f.defw[t.value]) list[i].w = f.defw[t.value];
        // 종류마다 기본값이 있는 칸(높이·바닥에서): 예전 종류의 기본값 그대로였으면 새 종류의 기본값으로
        // (예전 종류에 없던 칸이면 다른 종류에서 쓰던 값이 남아 있을 수 있으므로 새 종류의 기본값으로)
        if (t.dataset.li === 't' && f && f.defs && f.defs[t.value]) Object.entries(f.defs[t.value]).forEach(([k3, v3]) => { const od = f.defs[list[i].t] || {}, old = od[k3]; if (list[i][k3] == null || list[i][k3] === old || !(k3 in od)) list[i][k3] = v3; });
        list[i][t.dataset.li] = t.value;
        formKey = '';
      }
      patch(el, '모듈 바꾸기', { p: { ...el.p, [k]: list } });
      refreshPanes();
      return;
    }
    if (t.id === 'dsName') { const v = t.value.replace(/\s+/g, ' ').trim().slice(0, 30); if (v && v !== el.name) { patch(el, '이름 바꾸기', { name: v }); syncBar(); } else t.value = el.name; return; }
    if (t.id === 'dsPreset') {
      const pr = (D().KINDS[el.kind].presets || [])[+t.value];
      if (t.value !== '' && pr) { patch(el, '규격 바꾸기', { p: { ...D().KINDS[el.kind].defaults, ...pr[1] } }); formKey = ''; refreshPanes(); App.plan.fitToContent(); }
      return;
    }
    if (t.dataset.p) {
      const k = t.dataset.p;
      let v;
      if (t.type === 'checkbox') v = t.checked;
      else if (t.tagName === 'SELECT') v = t.dataset.num ? Number(t.value) : t.value;
      else {
        v = numIn(t.value);
        if (Number.isNaN(v)) { if (t.dataset.optional && !t.value.trim()) v = null; else { t.value = el.p[k] == null ? '' : el.p[k]; return; } }
        else if (t.dataset.int) v = Math.round(v);
        if (v != null && v < 0) v = 0;
      }
      if (v === el.p[k]) return;
      if (['ledType', 'ledK', 'ledProf'].includes(k) && userParts(el).some((q) => q.role === 'lite' || q.m === 'ledline')) { // 직접 그린 LED 라인도 같은 종류로
        const L = App.ledstrip, nk = { ledType: 'lt', ledK: 'k', ledProf: 'pf' }[k];
        patch(el, 'LED 바꾸기', { p: { ...el.p, [k]: v }, parts: userParts(el).map((q) => (q.role === 'lite' || q.m === 'ledline' ? { ...q, [nk]: v, ...(k === 'ledK' ? { c: L.light(v) } : {}) } : q)) });
        return;
      }
      setParam(el, k, v);
      if (t.dataset.rebuild) { formKey = ''; refreshPanes(); } // 모양(일자·ㄱ자)처럼 칸 구성이 달라지는 값
      return;
    }
    if (t.dataset.pick != null) { pickField(el, t); return; } // 함께 고른 것 (3.18)
    if (t.dataset.part && sel) {
      const q = userParts(el).find((x) => x.id === sel);
      if (!q) return;
      const k = t.dataset.part;
      if (k === 'n') { setPart(el, sel, { n: t.value.trim().slice(0, 30) || q.n }); return; }
      if (k === 'fin') { // 마감 색
        if (t.value === 'keep') return;
        const f = D().finish(t.value);
        setPart(el, sel, f.color ? { c: f.color, fin: f.name } : { c: undefined, fin: undefined }, '마감 색 바꾸기');
        return;
      }
      if (k === 'mv') { setPart(el, sel, { mv: t.value || undefined, ...(t.value === 'dl' || t.value === 'dr' || !t.value ? { mx: undefined } : {}) }, '움직임 바꾸기'); formKey = ''; refreshPanes(); syncBar(); return; }
      if (k === 'm') {
        const mp = matPatch(q, t.value);
        if (mp) setPart(el, sel, mp);
        formKey = ''; refreshPanes();
        return;
      }
      if (k === 'ra') { if (D().PLANE[t.value]) setPart(el, sel, { ra: t.value }, '기울기 바꾸기'); return; }
      const v = numIn(t.value);
      if (Number.isNaN(v)) { formKey = ''; refreshPanes(); return; }
      if (k === 'rd') { const rd = ((((v + 180) % 360) + 360) % 360) - 180; setPart(el, sel, Math.abs(rd) > 0.05 ? { rd: Math.round(rd * 10) / 10 } : { ra: undefined, rd: undefined }, '기울기 바꾸기'); formKey = ''; quickKey = ''; refreshPanes(); renderQuick(); return; }
      if (k === 'tp100') { const pc = Math.max(20, Math.min(100, v)); setPart(el, sel, { tp: pc >= 99.5 ? undefined : Math.round(pc) / 100 }, '막대 끝 굵기'); formKey = ''; refreshPanes(); return; }
      const hm = /^h([uv])(\d+)$/.exec(k);
      if (hm && q.s === 'poly' && Array.isArray(q.hl)) { // 구멍 표의 자리 (3.17)
        const i = +hm[2];
        if (i >= q.hl.length) return;
        const hl = q.hl.map((x, j) => (j === i ? { ...x, [hm[1]]: r1(v) } : x));
        setPart(el, sel, { hl }, '구멍 옮기기');
        if (!D().holeRings({ ...q, hl })[i].ok) holeWarn();
        formKey = ''; quickKey = ''; refreshPanes(); renderQuick(); render();
        return;
      }
      const vm = /^v([uvrl])(\d+)$/.exec(k);
      if (vm && q.s === 'poly') { // 꼭짓점 치수 표: 그 꼭짓점의 자리(왼쪽 아래 기준)·둥글게 R·다음 변 길이
        const i = +vm[2], P = absPts(q), n = P.length;
        if (i >= n) return;
        if (vm[1] === 'l') { // 변 길이: 오른쪽(세로 변은 위) 끝을 옮겨 늘이고 줄임 (그림의 길이 글자를 누르면 쪽을 고름)
          if (v < 1) { App.ui.toast('1mm 넘는 길이를 넣어 주세요.'); formKey = ''; refreshPanes(); return; }
          if (!setEdgeLen(el, sel, i, v, edgeSides(P, i).def)) { formKey = ''; refreshPanes(); }
          return;
        }
        if (vm[1] === 'r') {
          const bw = Array.isArray(q.bw) ? q.bw : [];
          if (v > 0 && (Math.abs(+bw[(i + n - 1) % n] || 0) > 0.05 || Math.abs(+bw[i] || 0) > 0.05)) { App.ui.toast('휜 변에 닿은 꼭짓점은 둥글게 할 수 없습니다 (그 변을 곧게 한 뒤에).'); formKey = ''; refreshPanes(); return; }
          const rmax = Math.floor(maxRound(P, i)), rad = Math.max(0, Math.min(rmax, Math.round(v)));
          if (v > rmax + 0.5) App.ui.toast(rmax < 1 ? '이 꼭짓점은 곧게 이어져 있어 둥글게 할 수 없습니다.' : `이 꼭짓점은 가장 크게 R${fmt(rmax)}까지입니다.`);
          const rv = Array.isArray(q.rv) && q.rv.length === n ? q.rv.slice() : P.map(() => 0);
          rv[i] = rad;
          setPart(el, sel, refit(q, P, { rv: rv.some((x) => x > 0) ? rv : undefined }), rad ? '모서리 둥글게' : '모서리 뾰족하게');
        } else {
          const [bu, bv] = ctrlBase(q), c = vm[1] === 'u' ? 0 : 1;
          P[i] = P[i].slice(); P[i][c] = r1((c ? bv : bu) + v);
          if (P.some((p, j) => j !== i && Math.hypot(p[0] - P[i][0], p[1] - P[i][1]) < 1)) { App.ui.toast('다른 꼭짓점과 같은 자리입니다.'); formKey = ''; refreshPanes(); return; }
          setPart(el, sel, refit(q, P), '꼭짓점 옮기기');
        }
        render();
        return;
      }
      if (q.s === 'poly' && ['w', 'd', 'h'].includes(k)) { // 다각형: 윤곽이 놓인 면의 치수를 바꾸면 윤곽이 그 비율로, 미는 쪽 치수는 두께
        const [ku, kv, ka] = D().planeOf(q), i = SIZE.indexOf(k), nv = Math.max(1, v);
        if (i === ka) setPart(el, sel, { [k]: nv });
        else if (!D().curvy(q)) { const fct = nv / Math.max(1, q[k]); setPart(el, sel, { [k]: nv, pts: q.pts.map(([u, w2]) => (i === ku ? [r1(u * fct), w2] : [u, r1(w2 * fct)])), ...(Array.isArray(q.hl) ? { hl: q.hl.map((h) => (i === ku ? { ...h, u: r1(h.u * fct) } : { ...h, v: r1(h.v * fct) })) } : {}) }); } // 구멍: 가운데만 그 비율로 (크기는 그대로)
        else { // 둥근 모서리·휜 변이 있으면: 조절점을 그 비율로 늘이고(휜 깊이는 변 방향에 맞춰) 둘러싼 네모를 다시.
          // 둥근 반지름은 그대로라 윤곽이 꼭 그 비율로 늘지는 않음 → 적은 치수와 맞을 때까지 비율을 몇 번 고쳐 셈 (3.15: 적은 값과 실제 크기가 어긋나던 것)
          const lo = [q.x, q.y, q.z], P0 = absPts(q), HA = D().holesAbs(q), at = (fct) => {
            const abs = P0.map(([u, w2]) => (i === ku ? [lo[ku] + (u - lo[ku]) * fct, w2] : [u, lo[kv] + (w2 - lo[kv]) * fct]));
            const bw = Array.isArray(q.bw) ? q.bw.map((b2, j) => { const A = abs[j], B = abs[(j + 1) % abs.length], L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, nk = i === ku ? -(B[1] - A[1]) / L : (B[0] - A[0]) / L; return r1(b2 * (1 + (fct - 1) * nk * nk)); }) : undefined;
            const hla = HA && HA.map((h) => (i === ku ? { ...h, u: lo[ku] + (h.u - lo[ku]) * fct } : { ...h, v: lo[kv] + (h.v - lo[kv]) * fct })); // 구멍 가운데도 그 비율로
            return refit(q, abs, { bw, ...(hla ? { hla } : {}) });
          };
          let f0 = nv / Math.max(1, q[k]), r0 = at(f0);
          for (let it = 0; it < 6 && Math.abs(r0[k] - nv) > 0.25; it++) { const f1 = f0 * (nv / Math.max(1, r0[k])); if (!Number.isFinite(f1) || f1 <= 0) break; f0 = f1; r0 = at(f0); }
          setPart(el, sel, r0);
        }
        return;
      }
      if (/^[ab][012]$/.test(k)) { const arr = (k[0] === 'a' ? q.a : q.b).slice(); arr[+k[1]] = v; setPart(el, sel, { [k[0]]: arr }); }
      else setPart(el, sel, { [k]: ['w', 'd', 'h'].includes(k) ? Math.max(1, v) : v });
    }
  }

  function init() {
    const T = App.model && App.model.TYPES;
    if (T && !T.design) T.design = { label: '설계', catalog: true, pick: 0, bounds: () => null }; // 평면 도면에는 그리지 않는 요소
    App.tools.register('dselect', () => new DSelect());
    App.tools.register('dbox', () => new DDraw(false));
    App.tools.register('dbar', () => new DDraw(true));
    App.tools.register('dled', () => new DDraw('led'));
    App.tools.register('dpen', () => new DPen());
    App.tools.register('dmeasure', () => new DMeasure());
    const bar = document.getElementById('designBar');
    if (bar) bar.addEventListener('click', (e) => {
      const b = e.target.closest('[data-design], [data-act]');
      if (!b) return;
      if (b.dataset.design) setCurrent(b.dataset.design); else act(b.dataset.act);
    });
    const toggle = (id, key, off = false) => { const b = document.getElementById(id); if (b) b.addEventListener('click', () => { App.current[key] = off ? App.current[key] !== true : App.current[key] === false; App.ui.emit('current'); syncBar(); if (off) { sel = null; formKey = ''; quickKey = ''; refreshPanes(); renderQuick(); } render(); }); }; // off: 처음에 꺼져 있는 것
    toggle('btnDsFrame', 'designFrame', true);
    toggle('btnDsDims', 'designDims');
    toggle('btnDsHidden', 'designHidden');
    toggle('btnDsDoors', 'designDoors');
    const lhb = document.getElementById('btnDsLocks'); // 잠금·숨김 단추 (3.20): 풀기·다시 보이기 창
    if (lhb) lhb.addEventListener('click', () => { closeShow(); lhDialog(); });
    // 보는 그림 (정면·평면·측면·입체·전체)
    const views = document.getElementById('dsViews');
    if (views) views.addEventListener('click', (e) => {
      const b = e.target.closest('[data-dview]'), B = App.ui.bars;
      if (!b) return;
      // 접어 둔 휴대폰 화면: 지금 그림 단추 하나만 보임 — 누르면 여섯 탭이 펼쳐지고, 고르면 다시 접힘
      if (B && B.folded('top') && !B.top && !B.views) { B.set('views', true); return; }
      if (B) B.set('views', false);
      closeShow();
      setView(b.dataset.dview);
    });
    // 휴대폰: 치수·숨은선·문짝을 ‘표시’ 메뉴로 접음
    const showBtn = document.getElementById('btnDsShow'), shows = document.getElementById('dsShows');
    if (showBtn && shows) {
      const setOpen = (on) => { shows.classList.toggle('is-open', on); showBtn.setAttribute('aria-expanded', String(on)); if (on) shows.scrollTop = 0; };
      closeShow = () => setOpen(false);
      showBtn.addEventListener('click', (e) => { e.stopPropagation(); setOpen(!shows.classList.contains('is-open')); });
      document.addEventListener('pointerdown', (e) => { if (shows.classList.contains('is-open') && !e.target.closest('.ds-show-wrap')) setOpen(false); });
      // 메뉴 안의 설계물 목록·새 설계·3D 보기: 고르면 메뉴를 닫음 (치수·숨은선 같은 켜고 끄기는 열어 둠)
      const list = document.getElementById('dsMenuList');
      if (list) list.addEventListener('click', (e) => {
        const b = e.target.closest('[data-design], [data-act]');
        if (!b) return;
        setOpen(false);
        closeTopBar();
        if (b.dataset.design) setCurrent(b.dataset.design); else act(b.dataset.act);
      });
      const big = document.getElementById('btnDsBig3d');
      if (big) big.addEventListener('click', () => { setOpen(false); closeTopBar(); open3d(); });
    }
    const pbox = document.getElementById('dsPreview');
    if (pbox) {
      pbox.addEventListener('pointerdown', (e) => { pv.down = { x: e.clientX, y: e.clientY }; });
      pbox.addEventListener('click', (e) => {
        const b = e.target.closest('[data-pv]');
        if (b) { e.stopPropagation(); if (b.dataset.pv === 'close') previewToggle(false); else { pv.big = !pv.big; b.setAttribute('aria-label', pv.big ? '미리보기 작게' : '미리보기 크게'); previewSync(true); if (pv.orbit) { pv.el = null; pv.id = null; previewKick(); } } return; }
        const d = pv.down; pv.down = null;
        if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return; // 돌리려고 끈 것
        if (isMode() && cur()) setView('iso'); // 누르면 입체(3D) 작업 화면으로
      });
    }
    const pbtn = document.getElementById('btnDsPreview');
    if (pbtn) pbtn.addEventListener('click', () => previewToggle());
    window.addEventListener('resize', () => { if (isMode()) { const auto = autoFitted(); previewSync(); quickKey = ''; renderQuick(); refitSoon(auto); } });
    // 맞춤이 어디서 불리든(화면 맞춤 단추·값 바꾸기) 맞춘 화면 값을 기억
    if (App.plan && !App.plan._dsFitHook) {
      const orig = App.plan.fitToContent.bind(App.plan);
      App.plan.fitToContent = (...a) => { const r = orig(...a); if (isMode()) { fitSig = viewSig(); anchor = anchorNow(); } return r; };
      App.plan._dsFitHook = true;
    }
    App.ui.on('sheet', () => { if (isMode()) syncSheet(); });
    App.ui.on('dialogclose', () => { if (isMode()) previewKick(); }); // 창이 열려 있는 동안 못 그린 미리보기 (모드를 바꾸자마자 연 도면 목록 따위)
    const help = document.getElementById('btnDsHelp');
    if (help) help.addEventListener('click', () => { closeShow(); closeTopBar(); helpDialog(); });
    // 접어 둔 휴대폰 화면: 위 막대를 닫으면 설계물 메뉴도 닫고, 접기 ↔ 늘 보이기가 바뀌면 빠른 막대를 다시 그림
    App.ui.on('bars', () => { const B = App.ui.bars; if (B && B.folded('top') && !B.top) closeShow(); if (isMode()) renderQuick(); });
    // 도면을 만지면 펴 둔 ‘넣기’ 줄을 접음 (빈 설계는 그대로 펴 둠)
    ['plan', 'ds3dView'].forEach((id) => { const c = document.getElementById(id); if (c) c.addEventListener('pointerdown', () => { if (isMode() && foldedPhone() && addOpen) { addOpen = null; quickKey = ''; renderQuick(); } }, true); });
    const empty = document.getElementById('dsEmpty');
    if (empty) empty.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b) act(b.dataset.act); });
    const quick = document.getElementById('dsQuick');
    if (quick) quick.addEventListener('click', (e) => { const b = e.target.closest('[data-dq]'); if (b && isMode()) quickAct(b.dataset.dq, b); });
    if (quick) { // 치수로 찍기의 길이 칸: 화살표 글쇠로 찍기, Enter는 (비었으면) 완료, 빈 칸의 Backspace는 점 지우기
      quick.addEventListener('input', (e) => { if (e.target.id === 'dsPenLen') penLenText = e.target.value; });
      quick.addEventListener('keydown', (e) => {
        if (e.target.id !== 'dsPenLen' || !isMode() || e.isComposing || e.keyCode === 229) return;
        const dir = { ArrowRight: 'r', ArrowLeft: 'l', ArrowUp: 'u', ArrowDown: 'd' }[e.key], T = App.tools.current;
        if (dir && !e.altKey && !e.ctrlKey && !e.metaKey) { e.preventDefault(); penDir(dir); }
        else if (e.key === 'Enter') {
          e.preventDefault();
          if (!e.target.value.trim()) { if (T && T.finish) T.finish(); }
          else { e.target.blur(); if (!penEnterTip) { penEnterTip = true; App.ui.toast('방향(← ↑ ↓ →)을 누르면 그 길이만큼 떨어진 자리에 점이 찍힙니다.'); } }
        } else if (e.key === 'Backspace' && !e.target.value) { e.preventDefault(); if (T && T.undo) T.undo(); }
        else if (e.key === 'Escape') { e.preventDefault(); e.target.blur(); }
      });
      quick.addEventListener('mousedown', (e) => { if (e.target.closest('.ds-q-pnum .btn') && document.activeElement && document.activeElement.id === 'dsPenLen') e.preventDefault(); }); // 방향 단추를 눌러도 길이 칸(휴대폰 자판)이 그대로
    }
    ['pane-props', 'pane-summary'].forEach((id) => {
      const pane = document.getElementById(id);
      pane.addEventListener('click', (e) => { if (!isMode()) return; const b = e.target.closest('[data-act^="ds"]'); if (b) act(b.dataset.act, b); });
      pane.addEventListener('toggle', (e) => { const d = e.target; if (isMode() && d && d.matches && d.matches('details.ds-sec') && d.dataset.sec) secSave(d.dataset.sec, d.open); }, true); // 연 서랍은 이 기기에 기억
      pane.addEventListener('change', (e) => { if (isMode() && (e.target.closest('.ds-props') || e.target.dataset.dprice != null)) onChange(e); });
      pane.addEventListener('keydown', (e) => { if (isMode() && e.key === 'Enter' && e.target.tagName === 'INPUT' && (e.target.closest('.ds-props') || e.target.dataset.dprice != null) && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); e.target.blur(); } });
    });
    App.ui.on('mode', () => {
      closeShow();
      sel = null; formKey = '';
      syncBar();
      renderQuick();
      previewSync();
      sync3d();
      const stg = document.getElementById('stage');
      if (stg) stg.classList.toggle('ds-sheet-open', isMode() && !!(App.ui.mobile && App.ui.mobile.matches) && !!App.ui.sheet && App.ui.sheet.isOpen());
      if (!isMode() && stg) stg.classList.remove('has-pv');
      if (isMode()) { const el = cur(); if (el && App.current.designId !== el.id) App.current.designId = el.id; setTimeout(() => { if (isMode()) fit(); }, 0); }
    });
    App.ui.on('project', () => { sel = null; formKey = ''; syncBar(); renderQuick(); previewSync(); sync3d(); });
    App.ui.on('tool', () => {
      if (isMode()) {
        formKey = ''; refreshPanes();
        // 그리기 도구(판·막대·LED)는 정면·평면·측면에서 끌어 그림: 입체(3D)에서 고르면 정면도로
        const can3d = viewNow() === 'iso' && App.design3d && App.design3d.active() && App.design3d.state().gl && cur() && D().build(cur()).parts.length;
        if (App.ui.tool === 'dpen' && can3d) App.ui.toast('입체에서 그립니다 — 그릴 면(부재의 면)을 누르고 그 위에 점을 차례로 찍으세요. 끌면 돌려 봅니다.');
        else if (['iso', 'asm'].includes(viewNow()) && ['dbox', 'dbar', 'dled', 'dpen'].includes(App.ui.tool)) { setView('front'); App.ui.toast('그리기는 정면·평면·측면에서 합니다 — 정면도로 바꿨습니다.'); }
        if (['iso', 'asm'].includes(viewNow()) && App.ui.tool === 'dmeasure') { setView('front'); App.ui.toast('재기는 정면·평면·측면에서 합니다 — 정면도로 바꿨습니다.'); }
      }
      renderQuick();
    });
    App.ui.on('library', () => { if (isMode()) { refreshPanes(); render(); } });
    App.doc.onChange(() => {
      if (!isMode()) return;
      // 실행 취소로 설계물이 사라졌으면 고른 것을 비움
      const el = cur();
      if (sel && el && !D().build(el).parts.some((q) => q.id === sel)) { sel = null; formKey = ''; }
      if (sel && el && offLimits(userParts(el).find((q) => q.id === sel))) { sel = null; pick = []; formKey = ''; } // 다시 하기로 잠기거나 숨겨짐 (3.20)
      if (pick.length) picks(el); // 함께 고른 것 중 없어진 부재는 뺌
      holdAnchor(); // 되돌리기·다시 하기로 그림의 기준점이 밀려도 화면에서는 제자리에
      syncBar();
      renderQuick();
      previewKick();
      if (App.design3d) App.design3d.kick();
    });
    if (App.design3d) App.design3d.init();
    // 화면 맞춤 단추: 3D 작업 화면이면 3D를 맞춤
    const fitBtn = document.getElementById('btnFit');
    if (fitBtn) fitBtn.addEventListener('click', () => { if (isMode() && App.design3d && App.design3d.active()) App.design3d.fit(!!sel); });
    syncBar();
    renderQuick();
    previewSync();
    sync3d();
  }

  App.designUI = {
    init, renderProps, renderSummary, newDialog, openModel, open3d, toObject, toEstimate, add, remove, duplicate, explode, setCurrent, deletePart, addPart, setParam, act,
    selected: () => sel,
    /** 재기: 고른 남긴 치수 id · 지금 잰 것 · 남기기 · 지우기 */
    measureSel: () => msel, measureNow: () => (meas ? { view: meas.view, a: meas.a.slice(), b: meas.b.slice() } : null), measureKeep, measureDelete, penShape,
    /** 모양 판의 변 길이 (3.16): 고친 조절점 · 고른 모양 판에 적용 · 그림에 적은 변 길이·R 글자 자리 */
    stretchEdge, setEdgeLen: (i, L1, side) => setEdgeLen(cur(), sel, i, L1, side || 'b'), polyTaps: () => polyTaps.map((t) => ({ ...t, r: { ...t.r } })),
    /** 치수로 찍기 (3.16): 앞 점에서 (오른쪽, 위) mm · 줄이 펴져 있는지 · PC 숫자 글쇠 */
    penStep, penNum: () => penNumOpen, penKey, segLabelSpots,
    /** 구멍 (3.17): 넣기(창) · 고친 것(창) · 복제 · 지우기 · 고른 구멍 { id, i } · 고르기 */
    hole: { add: holeAdd, edit: holeEdit, dup: holeDup, del: holeDelete, sel: () => (hsel ? { ...hsel } : null), pick(i) { const q = curPart(); hsel = q && Array.isArray(q.hl) && i >= 0 && i < q.hl.length ? { id: q.id, i } : null; vsel = null; quickKey = ''; renderQuick(); render(); return !!hsel; }, name: (h) => holeName(h) },
    /** 설계 종류의 화면(design-art-ui.js)이 쓰는 도구 */
    x: {
      patch, askNumber, calc, fmt, esc, numField, segHtml, segOn, segVal, autoFitted, refitSoon,
      grid: () => grid(), dragged: (a, b) => dragged(a, b), hitPx: () => hitPx(), openProps: (o) => openPartFields(o),
      refresh() { formKey = ''; refreshPanes(); }, requick() { quickKey = ''; renderQuick(); }, render: () => render(),
    },
    // 칸 채우기 · 멀리 떨어진 부재
    cell: () => (cell ? { x: cell.x.slice(), y: cell.y.slice(), z: cell.z.slice(), bound: { ...cell.bound }, front: cell.front } : null),
    cellAt: (x, z) => { const c = cellAt(cur(), x, z); return c ? { x: c.x, y: c.y, z: c.z, bound: c.bound, front: c.front } : null; },
    pickCell: (x, z) => { setCell(x == null ? null : cellAt(cur(), x, z)); return !!cell; },
    makeBox, boxParts, fillCell, strays: () => { const S = strays(); return S ? { count: S.count, list: S.list.map((g) => ({ names: g.names, gap: g.gap })) } : null; }, bringStrays,
    cutPart, bendPart, roundPart, movePart, tiltPart, shapePart, taperPart, shapePts, helpDialog, setView, previewToggle,
    /** 고른 부재(직접 넣은 것)의 값을 바꿈 — 3D 작업 화면에서 숫자로 고칠 때 */
    setPart(id, p, label) { const el = cur(); if (!el || !userParts(el).some((q) => q.id === id)) return false; setPart(el, id, p, label); refreshPanes(); return true; },
    autoFitted: () => autoFitted(), preview: () => ({ on: pvOn(), shown: !!pvBox() && !pvBox().hidden, gl: !!pv.orbit, ver: pv.ver, big: pv.big, yaw: pv.orbit ? pv.orbit.cam.yaw : null }),
    /** 시험용: 전체 미리보기를 지금 그려 그림 주소로 */
    previewShot: () => { if (!pv.orbit) return null; pv.orbit.now(); return pvBox().querySelector('canvas').toDataURL('image/png'); }, addShape, nudge, rotateInView, dupPart, arrayPart, renderQuick, editDim, askNumber, calc,
    /** 시험용: 지금 보이는 손잡이들 (고른 부재의 크기·끝, 값으로 만든 설계의 전체 크기) */
    handles: () => { const el = cur(); return el ? (sel ? handlesOf(el) : sizeHandles(el)) : []; },
    /** 시험용: 부재 둘레 상자 (함께 고른 것이면 그 둘레) */
    spanOf: (ids) => { const el = cur(); return el ? spanOfIds(el, ids) : null; },
    step: () => step,
    /** 3D 창의 지금 상태 (시험·예시용): 여는 정도·문 떼기·분해 정도와 보는 방향·거리 */
    state3d: () => (st3d ? { ...st3d, dist: orbit ? orbit.cam.dist : null, yaw: orbit ? orbit.cam.yaw : null } : null),
    select(id) { selectOne(id); },
    /** 묶음 · 맞추기 (3.19): 그냥 누름(묶음이면 통째로) · 여럿 중 하나를 누름 · 묶기 · 묶음 풀기 · 이 부재가 든 덩어리 · 고른 것이 묶음 하나인지 · 맞추기 · 같은 간격 · 맞추기 창 */
    tapPart, reducePick, group: groupPicked, ungroup: ungroupPicked, unitOf: (id) => (cur() ? unitOf(cur(), id) : [id]), pickGroup: () => pickGroup(cur(), picks()),
    align: alignPicked, spread: spreadPicked, alignDialog,
    /** 잠금·숨김 (3.20): 고른 것 잠그기 · 숨기기 · 이것만 보기 · 풀기('lock'|'hide'|'all', ids) · 관리 창 · 고르기 창 · 잠근 부재 안내 · 개수 */
    lock: () => lockHide('lock'), hide: () => lockHide('hide'), isolate: isolatePicked, release: lhRelease, lhDialog, lhChooser, lockTip, lhCount: () => lhCount(cur()),
    /** 내 부품 (3.20): 목록 · 고른 것 저장(창) · 넣기 · 창 · 파일로 내보내기 · 파일 글 합치기 / PC 복사·잘라내기·붙여넣기 */
    myParts: { list: mpList, save: mpSaveDialog, insert: mpInsert, dialog: mpDialog, export: mpExport, merge: mpMerge, max: MP_MAX },
    copy: () => copyParts(false), cut: () => copyParts(true), paste: pasteParts, hasClip: () => !!lsGet(CLIP_KEY),
    /** PC 글쇠: 고른 것이 있으면 숨기기·잠그기, 없으면 모두 다시 보이기·잠금 풀기 */
    lhKey(kind) { const el = cur(); if (el && pickedIds(el).some((id) => userParts(el).some((q) => q.id === id))) return lockHide(kind); const n = lhRelease(kind); App.ui.toast(n ? (kind === 'hide' ? `숨긴 부재 ${n}개를 다시 보입니다.` : `잠근 부재 ${n}개를 풀었습니다.`) : `${kind === 'hide' ? '숨길' : '잠글'} 부재를 먼저 고르세요.`); return n; },
    /** 함께 고르기 (3.18): 고른 것들(둘 이상일 때) · 바꾸기 · 더하고 빼기 · 모두 · 켜기/끄기 · 둘레 상자 · 뒤집기 · 함께 옮기기 */
    picked: () => picks(), setPicks, togglePick, pickAll, pickMode: () => pickMode,
    setPickMode(on) { pickMode = !!on; quickKey = ''; renderQuick(); render(); return pickMode; },
    pickBox: () => { const el = cur(), ids = el ? picks(el) : []; return ids.length ? pickBox(el, ids) : null; },
    flipPicked, movePicked: (sh) => { const el = cur(), ids = el ? picks(el) : []; return ids.length ? moveParts(el, ids, sh) : false; },
  };
})();
