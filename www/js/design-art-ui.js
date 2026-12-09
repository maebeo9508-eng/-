/* 설계 — 아트월을 화면에서 바로 다루기 (정면도):
   - 구역을 누르면 골라지고 아래 막대에서 마감(도장·웨인스코팅·템바·루바·타일…)을 바로 바꿈. 색·치수·나누기·삭제도 거기서
   - 구역 사이의 청록 점(↔)을 끌면 구역 폭이 바뀜
   - 니치·TV 자리·선반·통로를 누르면 골라지고, 끌면 옮겨지고, 주황 점을 끌면 폭·높이가 바뀜. 종류·치수·선반 수·삭제는 아래 막대에서
   - 아무것도 안 골랐으면 아래 막대에서 ＋구역·＋니치·＋TV·＋선반·＋통로
   속성 칸의 ‘구역’·‘개구부·선반’ 목록과 같은 값(p.zones·p.ops)을 고침. design-ui.js가 KINDS.artwall.ui의 down·move·up·overlay·quick·act를 부름 */
(function () {
  'use strict';
  const App = (window.App = window.App || {});
  const D = App.design;
  if (!D || !D.KINDS.artwall || !D.artwall) return;
  const AW = D.artwall, A = App.arch;
  const DD = () => App.designDraw, UI = () => App.designUI, X = () => App.designUI.x;
  const FIN_SHORT = { paint: '도장', wains: '웨인스코팅', slat: '템바', board: '루바', hex: '육각 타일', tile: '타일', brick: '브릭', panel: '패널', open: '바탕판' };
  const OP_SHORT = { niche: '니치', tv: 'TV', shelf: '선반', pass: '통로', cab: '하부장', fire: '벽난로' };
  /** 개수로 세는 것: 니치의 선반(0~8) · 무지주 선반의 단(1~6) · 하부장의 문짝(1~6, 적어 둔 게 없으면 폭에 맞춤) */
  const COUNT = { niche: [0, 8], shelf: [1, 6], cab: [1, 6] };
  const countOf = (t, r, w) => (t === 'cab' ? (r.n > 0 ? Math.round(r.n) : Math.max(1, Math.min(6, Math.round((w || r.w || 1800) / 500)))) : t === 'shelf' ? Math.max(1, Math.round(Number(r.n) || 1)) : Math.round(Number(r.n) || 0));
  const countText = (t, n) => (t === 'cab' ? `문 ${n}` : t === 'shelf' ? `${n}단` : `선반 ${n}`);
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const r10 = (v) => Math.round(v / 10) * 10;
  let pick = null;      // { id(설계물), kind: 'zone'|'op', i(p.zones·p.ops에서의 차례) }
  let tipShown = false;

  const artOf = (el) => (el && el.kind === 'artwall' ? D.build(el).art || null : null);
  const frontShown = () => ['front', 'all'].includes(DD().viewNow()) && !(App.current && App.current.designFrame === true); // 틀만 보기에서는 쉼 (구역이 보이지 않음 — 그때는 틀 부재를 눌러 고름)
  const picked = (el) => (pick && el && pick.id === el.id ? pick : null);
  /** 경계가 높이 z에서 밀린 거리 (o: [아래, 가운데, 위]) */
  const offAt = (o, z, H) => (z <= H / 2 ? o[0] + ((o[1] - o[0]) * z) / (H / 2) : o[1] + ((o[2] - o[1]) * (z - H / 2)) / (H / 2));
  /** 정면도의 (x, z)에 있는 것: 개구부(선반 포함)가 먼저, 아니면 구역 */
  function at(el, x, z, pad = 0) {
    const R = artOf(el);
    if (!R || x < 0 || x > R.W || z < 0 || z > R.H) return null;
    const op = R.ops.slice().reverse().find((o) => { const h = Math.max(o.h, 40), py = o.t === 'shelf' ? Math.max(pad, 25) : pad; return x >= o.x - pad && x <= o.x + o.w + pad && z >= o.s - py && z <= o.s + h + py; });
    if (op) return { kind: 'op', i: op.i };
    const zn = R.zones.find((q) => x >= q.x0 + offAt(q.lo, z, R.H) - 0.01 && x <= q.x1 + offAt(q.ro, z, R.H) + 0.01);
    return zn ? { kind: 'zone', i: zn.i } : null;
  }
  const paper = (L, x, z) => DD().paperOf(L, 'front', x, z);
  /** 손잡이: 구역 사이(↔), 고른 개구부의 오른쪽(폭)·위(높이) */
  function handles(el, L) {
    const R = artOf(el), out = [], pk = picked(el);
    if (!R) return out;
    R.zones.slice(0, -1).forEach((q, k) => { const p = paper(L, q.x1 + q.ro[1], R.H / 2); out.push({ kind: 'zb', k, x: p.x, y: p.y }); });
    if (pk && pk.kind === 'op') {
      const o = R.ops.find((q) => q.i === pk.i && !q.tier);
      if (o) {
        const a = paper(L, o.x + o.w, o.s + Math.max(o.h, 18) / 2); out.push({ kind: 'opw', i: o.i, x: a.x, y: a.y });
        if (o.t !== 'shelf') { const b = paper(L, o.x + o.w / 2, o.s + o.h); out.push({ kind: 'oph', i: o.i, x: b.x, y: b.y }); }
      }
    }
    return out;
  }
  const setPick = (el, t) => { pick = t ? { id: el.id, ...t } : null; if (UI().selected()) UI().select(null); X().requick(); X().render(); };

  /* ── 누르기·끌기 (design-ui의 고르기 도구가 부름) ── */
  function down(tool, el, ev, h) {
    if (!frontShown() || App.ui.tool !== 'dselect') return false;
    const R = artOf(el);
    if (!R) return false;
    const s = App.plan.view.scale, L = DD().layout(el), w = ev.world;
    let best = null, bd = X().hitPx() / s;
    handles(el, L).forEach((k) => { const d = Math.hypot(k.x - w.x, k.y - w.y); if (d < bd) { bd = d; best = k; } });
    if (best) { tool.xd = { kind: best.kind, k: best.k, i: best.i, orig: clone(el.p), R: clone(R), started: false }; return true; }
    if (!h || h.view !== 'front' || !h.at) return false;
    const t = at(el, h.at[0], h.at[1], 12 / s);
    if (!t) { if (picked(el)) setPick(el, null); return false; }
    tool.xtap = t;
    if (t.kind === 'op') tool.xd = { kind: 'opmove', i: t.i, orig: clone(el.p), R: clone(R), started: false };  // 개구부: 끌면 옮김
    else tool.pan = { x: ev.x, y: ev.y };                                                                     // 구역: 끌면 화면 이동, 누르면 고름
    return true;
  }
  function move(tool, ev) {
    const g = tool.xd, el = D.current();
    if (!g || !el || !tool.press) return;
    if (!g.started && !X().dragged(ev, tool.press)) return;
    if (!g.started) { g.started = true; App.doc.begin(g.kind === 'zb' ? '구역 폭 바꾸기' : g.kind === 'opmove' ? '개구부 옮기기' : '개구부 크기 바꾸기'); if (g.kind !== 'zb' && !(picked(el) && pick.kind === 'op' && pick.i === g.i)) pick = { id: el.id, kind: 'op', i: g.i }; }
    const du = ev.world.x - tool.press.world.x, dv = -(ev.world.y - tool.press.world.y), step = Math.max(10, ev.alt ? 1 : X().grid()), snap = (v) => Math.round(v / step) * step;
    const R = g.R, p = clone(g.orig), zones = Array.isArray(p.zones) ? p.zones : [], ops = Array.isArray(p.ops) ? p.ops : [];
    tool.xat = ev.world;
    if (g.kind === 'zb') { // 구역 k의 오른쪽 경계: 그 구역 폭을 바꾸고, 다음 구역이 폭을 정해 둔 것이면 그만큼 줄이거나 늘림 (마지막 구역은 남는 폭)
      const a = R.zones[g.k], b = R.zones[g.k + 1], wa = a.x1 - a.x0, wb = b.x1 - b.x0;
      const nw = Math.max(100, Math.min(wa + wb - 100, snap(wa + du)));
      if (zones[a.i]) zones[a.i].w = nw;
      if (g.k + 1 < R.zones.length - 1 && zones[b.i] && b.w > 0) zones[b.i].w = Math.max(100, Math.round(wb - (nw - wa)));
      g.text = `구역 ${g.k + 1} 폭 ${X().fmt(nw)} · 구역 ${g.k + 2} 폭 ${X().fmt(wa + wb - nw)}`;
    } else {
      const o = R.ops.find((q) => q.i === g.i && !q.tier), c = ops[g.i];
      if (!o || !c) return;
      if (g.kind === 'opmove') {
        const nx = Math.max(0, Math.min(R.W - o.w, snap(o.x + du)));
        c.x = nx;
        if (o.t !== 'pass') { const ns = Math.max(o.t === 'niche' ? 0 : 60, Math.min(R.H - Math.max(o.h, 18) - 60, snap(o.s + dv))); if (Math.abs(dv) > 6 / App.plan.view.scale) c.s = ns; }
        g.text = `왼쪽에서 ${X().fmt(nx)}${o.t !== 'pass' ? ` · 바닥에서 ${X().fmt(c.s != null ? c.s : o.s)}` : ''}`;
      } else if (g.kind === 'opw') { c.w = Math.max(150, Math.min(R.W - o.x, snap(o.w + du))); if (c.x == null) c.x = o.x; g.text = `폭 ${X().fmt(c.w)}`; }
      else if (g.kind === 'oph') { c.h = Math.max(150, Math.min(R.H - o.s - 60, snap(o.h + dv))); g.text = `높이 ${X().fmt(c.h)}`; }
    }
    const now = App.doc.get(el.id);
    if (now && JSON.stringify(now.p) !== JSON.stringify(p)) App.doc.update(el.id, { p });
    X().render();
  }
  function up(tool, ev, press, g, t) {
    const el = D.current();
    tool.xat = null;
    if (g && g.started) { App.doc.commit(); X().refresh(); X().requick(); X().render(); return; }
    if (!el || !press || X().dragged(ev, press) || !t) return;
    const same = picked(el) && pick.kind === t.kind && pick.i === t.i;
    setPick(el, same ? null : t);
    if (!same && !tipShown) { tipShown = true; App.ui.toast(t.kind === 'zone' ? '아래에서 마감을 고르고, ↔ 점을 끌면 폭이 바뀝니다.' : '끌면 옮겨지고, 주황 점을 끌면 크기가 바뀝니다.'); }
  }
  function cancel(tool, g) { if (g && g.started) App.doc.rollback(); tool.xat = null; }
  function escape() { if (!pick) return false; pick = null; return true; }

  /* ── 그리기: 고른 구역·개구부 표시, 손잡이, 끄는 동안의 값 ── */
  function overlay(plan, el, tool) {
    if (!frontShown() || App.ui.tool !== 'dselect') return;
    const R = artOf(el);
    if (!R) return;
    const ctx = plan.ctx, px = 1 / plan.view.scale, touch = !!App.pointerTouch, L = DD().layout(el), pk = picked(el), col = plan.colors.accent || '#0b7285';
    const P = (x, z) => paper(L, x, z);
    ctx.save();
    if (pk && pk.kind === 'zone') {
      const q = R.zones.find((z) => z.i === pk.i);
      if (q) {
        const H = R.H, pts = [[q.x0 + q.lo[0], 0], [q.x1 + q.ro[0], 0], [q.x1 + q.ro[1], H / 2], [q.x1 + q.ro[2], H], [q.x0 + q.lo[2], H], [q.x0 + q.lo[1], H / 2]].map(([x, z]) => P(x, z));
        ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath();
        ctx.globalAlpha = 0.1; ctx.fillStyle = col; ctx.fill();
        ctx.globalAlpha = 1; ctx.strokeStyle = col; ctx.lineWidth = 2.2 * px; ctx.setLineDash([8 * px, 5 * px]); ctx.stroke(); ctx.setLineDash([]);
      }
    } else if (pk && pk.kind === 'op') {
      R.ops.filter((o) => o.i === pk.i).forEach((o) => {
        const a = P(o.x, o.s + Math.max(o.h, 18)), b = P(o.x + o.w, o.s);
        ctx.strokeStyle = '#e8590c'; ctx.lineWidth = 2.2 * px; ctx.setLineDash([7 * px, 4 * px]); ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y); ctx.setLineDash([]);
      });
    }
    handles(el, L).forEach((k) => {
      if (k.kind === 'zb') { // 구역 경계: 청록 동그라미에 ↔
        const r = (touch ? 12 : 9) * px, a = r * 0.55;
        ctx.beginPath(); ctx.arc(k.x, k.y, r, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2 * px; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(k.x - a, k.y); ctx.lineTo(k.x + a, k.y); ctx.moveTo(k.x + a - a * 0.6, k.y - a * 0.6); ctx.lineTo(k.x + a, k.y); ctx.lineTo(k.x + a - a * 0.6, k.y + a * 0.6);
        ctx.moveTo(k.x - a + a * 0.6, k.y - a * 0.6); ctx.lineTo(k.x - a, k.y); ctx.lineTo(k.x - a + a * 0.6, k.y + a * 0.6); ctx.lineWidth = 1.8 * px; ctx.lineCap = 'round'; ctx.stroke();
      } else { // 개구부 폭·높이: 흰 점에 주황 테
        const r = (touch ? 8 : 5.5) * px;
        ctx.beginPath(); ctx.arc(k.x, k.y, r, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.lineWidth = 2.2 * px; ctx.strokeStyle = '#e8590c'; ctx.stroke();
      }
    });
    const g = tool && tool.xd;
    if (g && g.started && g.text) { // 끄는 동안의 값 (손가락에 가리지 않게 위쪽에)
      const at0 = tool.xat, vr = plan.view.worldRect(plan.width, plan.height);
      ctx.font = `700 ${13 * px}px system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans KR", sans-serif`;
      const w = ctx.measureText(g.text).width + 14 * px, hh = 22 * px;
      const x = Math.max(vr.minX + 6 * px, Math.min(vr.maxX - w - 6 * px, (at0 ? at0.x : (vr.minX + vr.maxX) / 2) - w / 2)), y = Math.max(vr.minY + 70 * px, (at0 ? at0.y : vr.minY + 90 * px) - (touch ? 70 : 34) * px);
      ctx.fillStyle = 'rgba(33,37,41,0.88)'; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, hh, 6 * px); else ctx.rect(x, y, w, hh); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(g.text, x + 7 * px, y + hh / 2);
    }
    ctx.restore();
  }

  /* ── 아래 막대 ── */
  const esc = (s) => X().esc(s);
  function quick(el, c) {
    const R = artOf(el);
    if (!R || !['front', 'all', 'top', 'side'].includes(c.v) || (App.current && App.current.designFrame === true)) return null;
    let pk = picked(el);
    const zones = Array.isArray(el.p.zones) ? el.p.zones : [], ops = Array.isArray(el.p.ops) ? el.p.ops : [];
    if (pk && ((pk.kind === 'zone' && !R.zones.some((z) => z.i === pk.i)) || (pk.kind === 'op' && !ops[pk.i]))) { pick = null; pk = null; } // 되돌리기 따위로 없어진 것
    if (pk && pk.kind === 'zone') {
      const q = R.zones.find((z) => z.i === pk.i), z = zones[pk.i] || {}, k = R.zones.indexOf(q), f = D.finish(z.c);
      const html = `
        <div class="ds-q-row ds-q-main">
          <button type="button" class="btn ds-q-name" data-dq="x-edit" title="속성 칸의 구역 목록 열기">${c.compact ? `<b>구역 ${k + 1}</b><small>폭 ${esc(X().fmt(q.x1 - q.x0))}</small>` : `<b>구역 ${k + 1} · ${esc(FIN_SHORT[q.t])}</b><small>폭 ${esc(X().fmt(q.x1 - q.x0))}${f.color ? ` · ${esc(f.name)}` : ''}</small>`}</button>
          <button type="button" class="btn" data-dq="x-color" title="이 구역의 색">색</button>
          <button type="button" class="btn" data-dq="x-dims" title="폭 · 살·타일 크기 · 하단 웨인스코팅 · 경계 기울기">치수</button>
          <button type="button" class="btn" data-dq="x-split" title="이 구역을 반으로 나눔">나누기</button>
          ${R.zones.length > 1 ? '<button type="button" class="btn btn-danger" data-dq="x-del" title="이 구역 지우기 (옆 구역이 넓어짐)">삭제</button>' : ''}
        </div>
        <div class="ds-q-row ds-q-chips" role="group" aria-label="이 구역의 마감">${AW.FIN_TYPES.map(([t]) => `<button type="button" class="btn" data-dq="x-fin" data-t="${t}" aria-pressed="${t === q.t}">${esc(FIN_SHORT[t])}</button>`).join('')}</div>`;
      return { key: `${el.id}|xz|${pk.i}|${q.t}|${q.x0}|${q.x1}|${z.c || ''}|${R.zones.length}|${c.compact}`, state: 'xzone', busy: true, html };
    }
    if (pk && pk.kind === 'op') {
      const o = R.ops.find((q) => q.i === pk.i && !q.tier) || {}, r = ops[pk.i] || {}, t = AW.OP_DEF[r.t] ? r.t : 'niche', cnt = !!COUNT[t], n = cnt ? countOf(t, r, o.w) : 0;
      const hid = !R.ops.some((q) => q.i === pk.i); // 겹쳐서 그려지지 않은 것
      const html = `
        <div class="ds-q-row ds-q-main">
          <button type="button" class="btn ds-q-name" data-dq="x-edit" title="속성 칸의 개구부·선반 목록 열기">${c.compact && cnt
            ? `<b>${esc(OP_SHORT[t])}</b><small>${hid ? '겹쳐 빠짐' : countText(t, n)}</small>`
            : `<b>${esc(OP_SHORT[t])}${cnt ? ` · ${countText(t, n)}` : ''}</b><small>${hid ? '다른 것과 겹쳐 빠짐' : `${esc(X().fmt(o.w))}${t === 'shelf' ? '' : ` × ${esc(X().fmt(o.h))}`}${c.compact ? '' : ` · 바닥에서 ${esc(X().fmt(o.s))}`}`}</small>`}</button>
          <button type="button" class="btn" data-dq="x-odims" title="폭 · 높이 · 바닥에서 · 왼쪽에서 · 윗모양 · LED">치수</button>
          ${cnt ? `<button type="button" class="btn ds-q-sq" data-dq="x-shelf" data-d="-1" aria-label="${t === 'cab' ? '문짝' : '선반'} 하나 줄이기" title="${t === 'cab' ? '문짝' : '선반'} 하나 줄이기">−</button><button type="button" class="btn ds-q-sq" data-dq="x-shelf" data-d="1" aria-label="${t === 'cab' ? '문짝' : '선반'} 하나 늘리기" title="${t === 'cab' ? '문짝' : '선반'} 하나 늘리기">＋</button>` : ''}
          <button type="button" class="btn btn-danger" data-dq="x-odel" title="지우기">삭제</button>
        </div>
        <div class="ds-q-row ds-q-chips" role="group" aria-label="종류">${AW.OP_KINDS.map(([k]) => `<button type="button" class="btn" data-dq="x-otype" data-t="${k}" aria-pressed="${k === t}">${esc(OP_SHORT[k])}</button>`).join('')}</div>`;
      return { key: `${el.id}|xo|${pk.i}|${JSON.stringify(r)}|${hid}|${c.compact}`, state: 'xop', busy: true, html };
    }
    const add = (k, label, tip) => `<button type="button" class="btn ds-q-add" data-dq="x-add" data-k="${k}" title="${tip}">${label}</button>`;
    const html = `<div class="ds-q-row ds-q-main">${c.open ? `
        <div class="ds-q-scroll">${add('zone', '＋구역', '마감이 다른 구역을 하나 더 (오른쪽 끝에)')}${add('niche', '＋니치', '움푹한 칸 (선반을 넣을 수 있음)')}${add('tv', '＋TV', 'TV를 매립하는 자리')}${add('shelf', '＋선반', '벽 앞으로 나오는 무지주 선반')}${add('cab', '＋하부장', '벽 앞에 띄워 다는 장 (TV장)')}${add('fire', '＋벽난로', '전기 벽난로를 매립하는 자리')}${add('pass', '＋통로', '뚫린 통로')}</div>
        ${c.tight ? '<button type="button" class="btn ds-q-x" data-dq="add-close" aria-label="넣기 접기" title="접기">✕</button>' : ''}` : '<button type="button" class="btn ds-q-add" data-dq="add-open" title="구역·니치·TV 자리·선반·하부장·벽난로·통로 넣기">＋ 넣기</button>'}</div>
      ${c.open && !c.compact ? '<p class="ds-q-note">정면도에서 구역이나 니치를 누르면 골라집니다 — 마감 바꾸기 · 끌어 옮기기 · 구역 사이 ↔ 점으로 폭 바꾸기</p>' : ''}`;
    return { key: `${el.id}|xn|${c.open}|${c.compact}|${c.tight}`, state: 'add', busy: !!c.open && c.tight, addopen: !!c.open, html };
  }

  /* ── 막대의 단추 ── */
  const setP = (el, label, p) => { X().patch(el, label, { p: { ...el.p, ...p } }); X().refresh(); X().requick(); X().render(); };
  /** 새 개구부가 들어갈 빈 자리 (왼쪽에서): 가운데부터, 겹치면 왼쪽 끝부터 50씩 */
  function freeX(R, w, s, h) {
    const hit = (x) => R.ops.some((o) => x < o.x + o.w + 90 && x + w > o.x - 90 && s < o.s + Math.max(o.h, 18) + 60 && s + h > o.s - 60);
    const mid = r10((R.W - w) / 2);
    if (!hit(mid)) return mid;
    for (let x = 100; x + w <= R.W - 100; x += 50) if (!hit(x)) return x;
    return mid;
  }
  function act(name, btn, el) {
    if (!/^x-/.test(name)) return undefined;
    const R = artOf(el);
    if (!R) return undefined;
    const zones = clone(Array.isArray(el.p.zones) && el.p.zones.length ? el.p.zones : [{ t: 'paint', w: 0 }]), ops = clone(Array.isArray(el.p.ops) ? el.p.ops : []), pk = picked(el);
    switch (name) {
      case 'x-edit': X().openProps(pk ? { sec: pk.kind === 'zone' ? 'list-zones' : 'list-ops', i: pk.i } : null); return true;
      case 'x-add': {
        const k = btn.dataset.k;
        if (k === 'zone') { // 오른쪽 끝에 새 구역: 지금 마지막 구역을 반으로
          if (zones.length >= 8) { App.ui.toast('구역은 8곳까지입니다.'); return false; }
          const last = R.zones[R.zones.length - 1], lw = last.x1 - last.x0;
          if (lw < 300) { App.ui.toast('마지막 구역이 좁아 더 나눌 수 없습니다. 구역 사이의 ↔ 점으로 폭을 넓힌 뒤 넣으세요.'); return false; }
          zones[last.i] = { ...zones[last.i], w: r10(lw / 2) };
          zones.push({ t: zones[last.i].t === 'paint' ? 'slat' : 'paint', w: 0, ...(zones[last.i].t === 'paint' ? AW.FIN_DEF.slat : {}) });
          setP(el, '구역 넣기', { zones });
          setPick(el, { kind: 'zone', i: zones.length - 1 });
          return true;
        }
        if (ops.length >= 12) { App.ui.toast('개구부·선반은 12개까지입니다.'); return false; }
        const d = AW.OP_DEF[k] || AW.OP_DEF.niche, w = Math.min(d.w, R.W - 300), h = k === 'shelf' ? 24 : Math.min(d.h, R.H - (k === 'pass' ? 0 : d.s) - 150), s = k === 'pass' ? 0 : Math.min(d.s, R.H - h - 150);
        ops.push({ t: k, w, ...(k === 'shelf' ? {} : { h }), s, x: freeX(R, w, s, h), ...(k === 'niche' ? { head: 'flat', n: 2 } : k === 'shelf' ? { n: 1, dp: 220 } : k === 'pass' ? { head: 'flat' } : k === 'cab' ? { dp: 400 } : {}) });
        setP(el, `${OP_SHORT[k]} 넣기`, { ops });
        setPick(el, { kind: 'op', i: ops.length - 1 });
        if (!D.build(D.current()).art.ops.some((o) => o.i === ops.length - 1)) App.ui.toast('빈 자리가 없어 다른 것과 겹칩니다 — 끌어 옮기거나 ‘치수’에서 자리를 바꾸세요.');
        return true;
      }
      default:
    }
    if (!pk) return false;
    if (pk.kind === 'zone') {
      const z = zones[pk.i], q = R.zones.find((x) => x.i === pk.i), k = R.zones.indexOf(q);
      if (!z || !q) return false;
      switch (name) {
        case 'x-fin': {
          const t = btn.dataset.t, od = AW.FIN_DEF[z.t] || {}, nd = AW.FIN_DEF[t] || {};
          if (t === z.t) return true;
          Object.entries(nd).forEach(([key, v]) => { if (z[key] == null || z[key] === od[key] || !(key in od)) z[key] = v; });
          z.t = t;
          setP(el, '구역 마감 바꾸기', { zones });
          return true;
        }
        case 'x-split': {
          const w = q.x1 - q.x0;
          if (zones.length >= 8 || w < 300) { App.ui.toast(zones.length >= 8 ? '구역은 8곳까지입니다.' : '구역이 좁아 나눌 수 없습니다.'); return false; }
          const half = r10(w / 2), second = { ...z, w: k === R.zones.length - 1 ? 0 : Math.round(w - half) };
          zones[pk.i] = { ...z, w: half }; delete zones[pk.i].lean; delete zones[pk.i].chev; // 오른쪽 경계의 기울기·꺾임은 뒤쪽 반이 이어받음
          zones.splice(pk.i + 1, 0, second);
          setP(el, '구역 나누기', { zones });
          return true;
        }
        case 'x-del': {
          if (zones.length <= 1) return false;
          zones.splice(pk.i, 1);
          pick = null;
          setP(el, '구역 지우기', { zones });
          return true;
        }
        case 'x-color': colorDialog(el, pk.i); return true;
        case 'x-dims': zoneDialog(el, pk.i); return true;
        default: return false;
      }
    }
    const o = ops[pk.i];
    if (!o) return false;
    switch (name) {
      case 'x-otype': {
        const t = btn.dataset.t, od = AW.OP_DEF[o.t] || {}, nd = AW.OP_DEF[t] || {};
        if (t === o.t) return true;
        Object.entries(nd).forEach(([key, v]) => { if (o[key] == null || o[key] === od[key]) o[key] = v; });
        const was = o.t;
        o.t = t;
        if (t === 'pass') o.s = 0; else if (!(o.s > 0) && t !== 'niche') o.s = nd.s;
        if (t === 'shelf' && !(o.n >= 1)) o.n = 1;
        if (t === 'cab') { if (!(o.dp >= 250)) o.dp = 400; if (was !== 'cab') delete o.n; }  // 하부장: 깊이 400부터, 문짝 수는 폭에 맞춰 다시
        else if (was === 'cab') { delete o.n; if (t === 'shelf') { o.n = 1; o.dp = 220; } else if (t === 'niche') o.n = 2; }
        if (t === 'fire' || t === 'tv' || t === 'cab') delete o.head;
        if (t === 'fire') delete o.led;
        setP(el, '개구부 종류 바꾸기', { ops });
        return true;
      }
      case 'x-shelf': { // 니치의 선반 · 무지주 선반의 단 · 하부장의 문짝
        const d = Number(btn.dataset.d) || 0, lim = COUNT[o.t];
        if (!lim) return false;
        const R1 = R.ops.find((q) => q.i === pk.i && !q.tier) || {};
        o.n = Math.max(lim[0], Math.min(lim[1], countOf(o.t, o, R1.w) + d));
        setP(el, o.t === 'cab' ? '문짝 수 바꾸기' : '선반 수 바꾸기', { ops });
        return true;
      }
      case 'x-odel': ops.splice(pk.i, 1); pick = null; setP(el, '개구부 지우기', { ops }); return true;
      case 'x-odims': opDialog(el, pk.i); return true;
      default: return false;
    }
  }

  /* ── 창: 색 · 구역 치수 · 개구부 치수 ── */
  async function colorDialog(el, i) {
    const cur0 = (el.p.zones[i] || {}).c || '';
    let chosen = null;
    await App.ui.dialog({
      title: '구역 색',
      html: `<div class="ds-swatches" id="dsArtColors">${[['', '기본 (벽 색·자재 색)', null], ...D.FINISHES.filter((f) => f.color).map((f) => [f.id, f.name, f.color])].map(([id, nm, col]) => `<button type="button" class="btn ds-swatch" data-c="${id}" aria-pressed="${id === cur0}"><i style="${col ? `background:${col}` : 'background:linear-gradient(135deg,#f4f3ef 50%,#cfa46c 50%)'}"></i><span>${X().esc(nm)}</span></button>`).join('')}</div>
        <p class="props-meta">도장·웨인스코팅은 칠 색, 템바·루바·타일·패널은 그 마감재의 색입니다. 몰딩·걸레받이 색과 벽 전체의 기본 색은 속성에서 고릅니다.</p>`,
      actions: [{ id: 'close', label: '닫기', primary: true }],
      onOpen(body) { body.querySelector('#dsArtColors').addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (!b) return; chosen = b.dataset.c; document.querySelector('#dialogFoot [data-id="close"]').click(); }); },
    });
    const now = D.current();
    if (chosen == null || !now || now.id !== el.id || !now.p.zones[i]) return;
    const zones = clone(now.p.zones);
    if (chosen) zones[i].c = chosen; else delete zones[i].c;
    setP(now, '구역 색 바꾸기', { zones });
  }
  async function zoneDialog(el, i) {
    const R = artOf(el), q = R.zones.find((z) => z.i === i), z = el.p.zones[i] || {}, k = R.zones.indexOf(q), last = k === R.zones.length - 1, t = q.t, d = AW.FIN_DEF[t] || {};
    const F = X().numField, tile = t === 'hex' || t === 'tile' || t === 'brick';
    let edge = z.edge || 'full', vled = z.led && z.led !== '0' && z.led !== 'none' ? '1' : '';
    const r = await App.ui.dialog({
      title: `구역 ${k + 1} — ${FIN_SHORT[t]}`,
      html: `<div class="field-grid">
          ${last ? '' : F('dsAzW', '폭 (0 = 남는 폭)', Math.round(z.w > 0 ? z.w : 0))}
          ${t === 'slat' ? F('dsAzA', '살 폭', z.a != null ? z.a : d.a) + F('dsAzB', '살 사이', z.b != null ? z.b : d.b) : ''}
          ${t === 'board' ? F('dsAzA', '널 폭', z.a != null ? z.a : d.a) : ''}
          ${t === 'hex' ? F('dsAzA', '타일 크기', z.a != null ? z.a : d.a) : ''}
          ${t === 'tile' || t === 'brick' ? F('dsAzA', '타일 가로', z.a != null ? z.a : d.a) + F('dsAzB', '타일 세로', z.b != null ? z.b : d.b) : ''}
          ${t === 'panel' ? F('dsAzA', '패널 폭', z.a != null ? z.a : d.a) : ''}
          ${t === 'wains' ? '' : F('dsAzDado', '하단 웨인스코팅', Math.round(z.dado > 0 ? z.dado : 0))}
          ${last ? '' : F('dsAzLean', '경계 기울기', Math.round(z.lean || 0)) + F('dsAzChev', '경계 꺾임 (− <, + >)', Math.round(z.chev || 0))}
        </div>
        ${tile ? `<div class="field"><span class="field-label">타일 가장자리</span>${X().segHtml('dsAzEdge', [['full', '반듯하게'], ['right', '오른쪽 흩어짐'], ['left', '왼쪽 흩어짐'], ['both', '양쪽']], edge)}</div>` : ''}
        ${last ? '' : `<div class="field"><span class="field-label">오른쪽 경계 조명</span>${X().segHtml('dsAzLed', [['', '없음'], ['1', '세로 LED (라인조명)']], vled)}</div>`}
        <p class="props-meta">${last ? '마지막 구역은 남는 폭을 차지합니다 (폭은 왼쪽 구역이나 ↔ 점으로 바꿈). ' : '폭이 0이면 남는 폭을 나눠 가집니다. '}${t === 'wains' ? '' : '하단 웨인스코팅에 높이(예: 900)를 넣으면 그 아래는 몰딩 프레임과 허리 몰딩, 위는 이 마감이 됩니다. '}${t === 'hex' ? '육각 타일 크기는 마주 보는 변 사이입니다. ' : ''}${t === 'panel' ? '패널은 구역을 고르게 나눕니다. ' : ''}${last ? '' : '경계 기울기는 오른쪽 경계의 위쪽이 밀리는 거리, 꺾임은 가운데가 밀리는 거리입니다 (− 는 &lt; 모양, + 는 &gt; 모양 · 둘 중 하나만, 꺾임이 먼저).'}</p>`,
      actions: [{ id: 'cancel', label: '취소' }, { id: 'ok', label: '바꾸기', primary: true }],
      onOpen(body) { X().segOn(body, 'dsAzEdge', (v) => { edge = v; }); X().segOn(body, 'dsAzLed', (v) => { vled = v; }); },
    });
    const now = D.current();
    if (r.id !== 'ok' || !now || now.id !== el.id || !now.p.zones[i]) return;
    const zones = clone(now.p.zones), n = zones[i], val = (id) => { const e = r.body.querySelector(`#${id}`); return e ? X().calc(e.value) : NaN; };
    const put = (key, id, lo, hi, zeroDel) => { const v = val(id); if (!Number.isFinite(v)) return; const c = Math.max(lo, Math.min(hi, Math.round(v))); if (zeroDel && !c) delete n[key]; else n[key] = c; };
    put('w', 'dsAzW', 0, R.W, false);
    put('a', 'dsAzA', 10, 2400, false); put('b', 'dsAzB', 0, 2400, false);
    put('dado', 'dsAzDado', 0, R.H - 300, true); put('lean', 'dsAzLean', -3000, 3000, true); put('chev', 'dsAzChev', -3000, 3000, true);
    if (tile) { if (edge === 'full') delete n.edge; else n.edge = edge; }
    if (!last) { if (vled) n.led = '1'; else delete n.led; }
    setP(now, '구역 치수 바꾸기', { zones });
  }
  async function opDialog(el, i) {
    const R = artOf(el), o = R.ops.find((q) => q.i === i && !q.tier) || {}, c = el.p.ops[i] || {}, t = AW.OP_DEF[c.t] ? c.t : 'niche', F = X().numField;
    let head = A.isArch(c.head) ? c.head : 'flat', led = ['inner', 'shelf'].includes(c.led) ? c.led : 'none';
    const r = await App.ui.dialog({
      title: `${OP_SHORT[t]} 치수`,
      html: `<div class="field-grid">
          ${F('dsAoW', '폭', Math.round(o.w != null ? o.w : c.w || 600))}
          ${t === 'shelf' ? F('dsAoDp', '선반 깊이', Math.round(c.dp || 220)) : F('dsAoH', '높이', Math.round(o.h != null ? o.h : c.h || 900))}
          ${t === 'cab' ? F('dsAoDp', '깊이 (벽에서)', Math.round(c.dp || 400)) : ''}
          ${F('dsAoX', '왼쪽에서', Math.round(o.x != null ? o.x : c.x || 0))}
          ${t === 'pass' ? '' : F('dsAoS', '바닥에서', Math.round(o.s != null ? o.s : c.s || 0))}
          ${t === 'niche' || t === 'shelf' ? F('dsAoN', t === 'shelf' ? '선반 단 수' : '선반 수 (0 없음)', Math.round(Number(c.n) || (t === 'shelf' ? 1 : 0)), t === 'shelf' ? '단' : '장') : ''}
          ${t === 'cab' ? F('dsAoN', '문짝 수 (0 = 폭에 맞춤)', Math.round(Number(c.n) || 0), '짝') : ''}
          ${t === 'shelf' ? F('dsAoGap', '단 사이', Math.round(c.gap || 350)) : ''}
        </div>
        ${t === 'niche' || t === 'pass' ? `<div class="field"><span class="field-label">윗모양</span>${X().segHtml('dsAoHead', A.HEADS.map((h) => [h[0], h[1].replace(' (기본)', '')]), head)}</div>` : ''}
        ${t === 'tv' || t === 'fire' ? '' : `<div class="field"><span class="field-label">LED</span>${X().segHtml('dsAoLed', t === 'cab' ? [['none', '없음'], ['shelf', '아래 간접조명']] : [['none', '없음'], ...(t === 'shelf' ? [] : [['inner', '안쪽 둘레']]), ...(t === 'pass' ? [] : [['shelf', '선반 아래']])], t === 'cab' && led === 'inner' ? 'none' : led)}</div>`}
        <p class="props-meta">${t === 'tv' ? 'TV 크기 어림: 55인치 1,230 × 710 · 65인치 1,450 × 830 · 75인치 1,680 × 960 · 85인치 1,900 × 1,080 (둘레에 여유를 더해 넣으세요). ' : ''}${t === 'fire' ? '매립형 전기 벽난로는 제품마다 자리 치수가 다릅니다 — 사양서의 매립 치수(폭 × 높이 × 깊이 150~200)를 넣으세요. ' : ''}${t === 'cab' ? '띄운 하부장은 벽 앞에 다는 장입니다. 문짝은 누르면 열리는 래치로 달리고(둘씩 짝지어 열림), 벽 속에 받침목이 들어갑니다. ' : ''}${t === 'shelf' || t === 'cab' ? '' : '니치·TV·벽난로 자리의 깊이는 벽 두께에서 바탕판을 뺀 만큼입니다 (벽 두께는 속성에서). '}1200-36 같은 셈도 됩니다.</p>`,
      actions: [{ id: 'cancel', label: '취소' }, { id: 'ok', label: '바꾸기', primary: true }],
      onOpen(body) { X().segOn(body, 'dsAoHead', (v) => { head = v; }); X().segOn(body, 'dsAoLed', (v) => { led = v; }); },
    });
    const now = D.current();
    if (r.id !== 'ok' || !now || now.id !== el.id || !now.p.ops[i]) return;
    const ops = clone(now.p.ops), n = ops[i], val = (id) => { const e = r.body.querySelector(`#${id}`); return e ? X().calc(e.value) : NaN; };
    const put = (key, id, lo, hi) => { const v = val(id); if (Number.isFinite(v)) n[key] = Math.max(lo, Math.min(hi, Math.round(v))); };
    put('w', 'dsAoW', 150, R.W); put('h', 'dsAoH', 150, R.H); put('x', 'dsAoX', 0, R.W); put('s', 'dsAoS', 0, R.H); put('dp', 'dsAoDp', t === 'cab' ? 200 : 80, t === 'cab' ? 700 : 600); put('gap', 'dsAoGap', 150, 900);
    put('n', 'dsAoN', t === 'shelf' ? 1 : 0, t === 'niche' ? 8 : 6);
    if (t === 'cab' && !(n.n > 0)) delete n.n;
    if (t === 'niche' || t === 'pass') n.head = head;
    if (t !== 'tv' && t !== 'fire') { if (led === 'none') delete n.led; else n.led = led; }
    setP(now, '개구부 치수 바꾸기', { ops });
  }

  D.KINDS.artwall.ui = { down, move, up, cancel, escape, overlay, quick, act };
  D.artwall.ui = { picked: () => (pick ? { ...pick } : null), pick: (kind, i) => { const el = D.current(); if (el && el.kind === 'artwall') setPick(el, kind ? { kind, i } : null); return !!pick; }, at: (x, z) => at(D.current(), x, z), handles: () => { const el = D.current(); return el && el.kind === 'artwall' ? handles(el, DD().layout(el)) : []; }, freeX };
})();
