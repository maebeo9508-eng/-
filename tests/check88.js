// 3.17: 판에 구멍 뚫기 (원·네모·긴 구멍) — 더보기 → 구멍, 미리 정한 크기(전선 Ø60·Ø80·손잡이·싱크), 청록 점 끌기(판 가운데 선에 붙음),
//       자리 치수 글자 누르기, 아래 막대의 복제·지우기(마지막 구멍을 지우면 다시 네모 판), 크기·변 길이·90° 돌리기에도 구멍이 따라감,
//       원탁·문짝, 안 되는 판(기울인 판·타원), PC 편집 창의 구멍 표·Delete 글쇠·DXF
// 쓰는 법: (cd www && python3 -m http.server 8765 --bind 127.0.0.1 &)  →  node tests/check88.js [그림 폴더]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.resolve(process.argv[2] || '.localtest/shots');
const URL = process.env.HJDM_URL || 'http://127.0.0.1:8765/index.html';
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const ok = (name, cond, extra = '') => { results.push(`${cond ? 'PASS' : 'FAIL'}  ${name} ${cond ? '' : extra}`); console.log(results[results.length - 1]); };
const J = (v) => JSON.stringify(v);
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const watch = (pg) => { pg.on('pageerror', (e) => errors.push(String(e.stack))); pg.on('console', (m) => { if (m.type() === 'error' && !/GL Driver|GPU stall|WebGL/.test(m.text())) errors.push(m.text()); }); };
  const shot = (pg, name) => pg.screenshot({ path: path.join(OUT, `88-${name}.png`) });
  const noToast = (pg) => pg.evaluate(() => { document.querySelectorAll('#toast, #toolHint').forEach((t) => t.classList.remove('is-show')); });
  const toast = (pg) => pg.evaluate(() => (document.getElementById('toast') || {}).textContent || '');
  const part = (pg, id) => pg.evaluate((i) => JSON.parse(JSON.stringify(App.design.current().parts.find((x) => x.id === i) || null)), id);
  const hsel = (pg) => pg.evaluate(() => App.designUI.hole.sel());
  const plates = (pg) => pg.evaluate(() => App.design.bomRows(App.design.current()).filter((r) => r[0] === '판재').map((r) => r.join('|')));
  /** 설계 좌표(그 그림의 가로·세로 mm) → 화면 */
  const scr = (pg, u, v, vw) => pg.evaluate(([U, V, W]) => { const el = App.design.current(), p = App.designDraw.paperOf(App.designDraw.layout(el), W, U, V), s = App.plan.view.toScreen(p.x, p.y), r = App.plan.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [u, v, vw]);
  /** 그림에 적은 글자(구멍 자리 hu·hv, 크기 hs)의 가운데 (화면) */
  const lblAt = (pg, kind, i) => pg.evaluate(([k, I]) => { const t = App.designUI.polyTaps().find((x) => x.kind === k && x.i === I); if (!t) return null; const s = App.plan.view.toScreen((t.r.x0 + t.r.x1) / 2, (t.r.y0 + t.r.y1) / 2), r = App.plan.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [kind, i]);
  const ptr = (pg, type, x, y, id = 5) => pg.evaluate(([t, X, Y, I]) => { App.plan.canvas.dispatchEvent(new PointerEvent(t, { pointerId: I, pointerType: 'touch', clientX: X, clientY: Y, bubbles: true, isPrimary: true, button: 0, buttons: t === 'pointerup' ? 0 : 1 })); }, [type, x, y, id]);
  const tap = async (pg, p) => { await ptr(pg, 'pointerdown', p.x, p.y); await pg.waitForTimeout(40); await ptr(pg, 'pointerup', p.x, p.y); await pg.waitForTimeout(400); };
  const field = (pg, key, val) => pg.evaluate(([k, v]) => { const i = document.querySelector(`#dsPart [data-part="${k}"]`); if (!i) return false; i.value = String(v); i.dispatchEvent(new Event('change', { bubbles: true })); return true; }, [key, val]);
  const dialog = (pg) => pg.evaluate(() => { const d = document.getElementById('dialog'); return { open: !d.hidden, title: document.getElementById('dialogTitle').textContent, num: (document.querySelector('#dialogBody #dsNum') || {}).value, pre: [...document.querySelectorAll('#dialogBody [data-pre]')].map((b) => b.dataset.pre), u: (document.querySelector('#dialogBody #dsHoleU') || {}).value, v: (document.querySelector('#dialogBody #dsHoleV') || {}).value }; });
  /** 부재를 통째로 바꾸고 고른 뒤 그 그림으로 (화면이 맞춰질 때까지 기다림) */
  const setParts = async (pg, list, pick, view) => { await pg.evaluate(([L, s, v]) => { const el = App.design.current(); App.designUI.select(null); App.doc.transact('시험', () => App.doc.update(el.id, { parts: L })); App.designUI.select(s); App.designUI.setView(v); App.plan.fitToContent(); }, [list, pick, view]); await pg.waitForTimeout(1200); await noToast(pg); };
  const openMore = async (pg) => { if ((await pg.getAttribute('#dsQuick [data-dq="more"]', 'aria-expanded')) !== 'true') await pg.tap('#dsQuick [data-dq="more"]'); await pg.waitForTimeout(300); };
  const TOP = { id: 'top', s: 'box', n: '상판', m: 'ply18', user: true, x: 0, y: 0, z: 720, w: 1200, d: 600, h: 24 };
  const LEGS = [{ id: 'lg', s: 'box', n: '옆판', m: 'ply18', user: true, x: 0, y: 0, z: 0, w: 24, d: 600, h: 720 }, { id: 'rg', s: 'box', n: '옆판', m: 'ply18', user: true, x: 1176, y: 0, z: 0, w: 24, d: 600, h: 720 }];
  const RECT = [[0, 0], [1200, 0], [1200, 600], [0, 600]];
  const TOPP = (hl) => ({ id: 'top', s: 'poly', n: '상판', m: 'ply18', user: true, x: 0, y: 0, z: 720, w: 1200, d: 600, h: 24, ax: 'z', pg: true, pts: RECT, hl });

  /* ══ 1) 휴대폰 ══ */
  const mc = await browser.newContext({ viewport: { width: 412, height: 890 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await mc.addInitScript(() => { try { localStorage.setItem('hjdm.foldHint', '1'); } catch (e) { /* */ } });
  const m = await mc.newPage(); watch(m);
  await m.goto(URL); await m.waitForTimeout(900);
  await m.evaluate(async () => { await App.modes.set('design', true); await App.projects.create('구멍', 'design-blank'); App.designUI.add('free', null, '책상'); App.ui.pickTool('dselect'); });
  await m.waitForTimeout(400);
  await setParts(m, [TOP, ...LEGS], 'top', 'top');

  /* 더보기 → 구멍 → 전선 Ø80 → 뚫기: 네모 판이 다각형 판(누운 면)이 되고 가운데에 구멍 */
  await openMore(m);
  const hb = await m.evaluate(() => { const b = document.querySelector('#dsQuick [data-dq="hole"]'); return b ? b.textContent.trim() : null; });
  ok('the “더보기” row of a selected board has a “구멍” button', hb === '구멍', J(hb));
  await m.tap('#dsQuick [data-dq="hole"]'); await m.waitForTimeout(400);
  let dg = await dialog(m);
  ok('…it opens the hole box with the ready sizes (Ø60 · Ø80 · handle · sink), centred on the board', dg.open && /구멍 뚫기/.test(dg.title) && dg.pre.join() === 'c60,c80,grip,sink,mid' && dg.u === '600' && dg.v === '300', J(dg));
  await shot(m, 'phone-dialog');
  await m.tap('#dialogBody [data-pre="c80"]'); await m.waitForTimeout(100);
  await m.tap('#dialogFoot [data-id="ok"]'); await m.waitForTimeout(500);
  let q = await part(m, 'top');
  ok('…“전선 Ø80” makes the plain board a lying shape board with a Ø80 hole in the middle', q.s === 'poly' && q.ax === 'z' && J(q.pts) === J(RECT) && q.w === 1200 && q.d === 600 && q.h === 24 && J(q.hl) === J([{ k: 'c', u: 600, v: 300, w: 80 }]), J(q));
  ok('…and the new hole is the one picked', J(await hsel(m)) === J({ id: 'top', i: 0 }), J(await hsel(m)));
  const bar = await m.evaluate(() => ({ name: (document.querySelector('#dsQuick [data-dq="h-edit"]') || {}).textContent, dup: !!document.querySelector('#dsQuick [data-dq="h-dup"]'), del: !!document.querySelector('#dsQuick [data-dq="h-del"]'), x: !!document.querySelector('#dsQuick [data-dq="hclose"]'), w: document.documentElement.scrollWidth, r: Math.round(document.getElementById('dsQuick').getBoundingClientRect().right) }));
  ok('the bar shows that hole (size · where) with copy · delete · ✕, fitting the phone', /구멍 1 · Ø80/.test(bar.name) && /왼쪽 600 · 앞 300/.test(bar.name) && bar.dup && bar.del && bar.x && bar.w <= 413 && bar.r <= 412, J(bar));
  const tk = await m.evaluate(() => App.designUI.polyTaps().map((t) => t.kind + t.i));
  ok('the hole’s place (from the left · front edges) and size are tap targets', ['hu0', 'hv0', 'hs0'].every((k) => tk.includes(k)), J(tk));
  ok('the cut list says “구멍 Ø80”', (await plates(m)).some((r) => /구멍 Ø80/.test(r)), J(await plates(m)));
  await shot(m, 'phone-added');

  /* 자리 글자를 눌러 숫자로: 왼쪽 300 · 앞 200 */
  await tap(m, await lblAt(m, 'hu', 0));
  dg = await dialog(m);
  ok('tapping the hole’s “from the left” number asks for it', dg.open && /왼쪽 끝에서/.test(dg.title) && dg.num === '600', J(dg));
  await m.fill('#dialogBody #dsNum', '300'); await m.tap('#dialogFoot [data-id="ok"]'); await m.waitForTimeout(400);
  await tap(m, await lblAt(m, 'hv', 0));
  await m.fill('#dialogBody #dsNum', '200'); await m.tap('#dialogFoot [data-id="ok"]'); await m.waitForTimeout(400);
  q = await part(m, 'top');
  ok('…300 and 200 move the hole there (its size stays)', J(q.hl) === J([{ k: 'c', u: 300, v: 200, w: 80 }]), J(q.hl));

  /* 청록 점을 끌어 가운데 가까이 → 판 가운데 선에 붙음 */
  const c0 = await scr(m, 300, 200, 'top'), c1 = await scr(m, 596, 297, 'top');
  await ptr(m, 'pointerdown', c0.x, c0.y); await m.waitForTimeout(30);
  for (let i = 1; i <= 8; i++) { await ptr(m, 'pointermove', c0.x + ((c1.x - c0.x) * i) / 8, c0.y + ((c1.y - c0.y) * i) / 8); await m.waitForTimeout(20); }
  const hint = await m.evaluate(() => { const g = App.tools.current.drag; return (g && g.text) || ''; });
  await shot(m, 'phone-drag');
  await ptr(m, 'pointerup', c1.x, c1.y); await m.waitForTimeout(400);
  q = await part(m, 'top');
  ok('dragging the hole’s teal dot near the middle snaps it onto the board’s centre lines (the board stays put)', J(q.hl) === J([{ k: 'c', u: 600, v: 300, w: 80 }]) && q.x === 0 && q.y === 0 && q.z === 720, J([q.hl, q.x, q.y, q.z]));
  ok('…while dragging, the hint says where it is', /구멍 1 · 왼쪽 600 · 앞 300/.test(hint), J(hint));

  /* 복제 → 옆에 같은 구멍, 부재표 ×2 */
  await m.tap('#dsQuick [data-dq="h-dup"]'); await m.waitForTimeout(400);
  q = await part(m, 'top');
  ok('“복제” puts the same hole beside it and picks the copy', q.hl.length === 2 && J(q.hl[1]) === J({ k: 'c', u: 700, v: 300, w: 80 }) && J(await hsel(m)) === J({ id: 'top', i: 1 }), J([q.hl, await hsel(m)]));
  ok('…the cut list says “구멍 Ø80 ×2”', (await plates(m)).some((r) => /구멍 Ø80 ×2/.test(r)), J(await plates(m)));

  /* 지우기 → 하나, 마지막도 지우면 다시 네모 판 → 되돌리기 */
  await m.tap('#dsQuick [data-dq="h-del"]'); await m.waitForTimeout(300);
  q = await part(m, 'top');
  ok('“지우기” takes only the picked hole off', q.s === 'poly' && J(q.hl) === J([{ k: 'c', u: 600, v: 300, w: 80 }]) && (await hsel(m)) === null, J([q.s, q.hl, await hsel(m)]));
  await m.evaluate(() => App.designUI.hole.pick(0)); await m.waitForTimeout(200);
  await m.tap('#dsQuick [data-dq="h-del"]'); await m.waitForTimeout(300);
  q = await part(m, 'top');
  ok('…deleting the last hole turns it back into a plain board (so cutting · doors work again)', q.s === 'box' && !q.hl && !q.pts && !q.ax && q.w === 1200 && q.d === 600 && q.h === 24 && q.z === 720, J(q));
  await m.evaluate(() => App.actions.undo()); await m.waitForTimeout(300);
  q = await part(m, 'top');
  ok('…one undo brings the hole back', q.s === 'poly' && J(q.hl) === J([{ k: 'c', u: 600, v: 300, w: 80 }]), J([q.s, q.hl]));

  /* 편집 창: 구멍 서랍 (표 + 구멍 뚫기), 가로 1200 → 1500이면 구멍 가운데도 그 비율로 */
  await m.evaluate(() => App.designUI.select('top')); await m.waitForTimeout(300);
  await m.tap('#dsQuick [data-dq="edit"]'); await m.waitForTimeout(700);
  const ht = await m.evaluate(() => { const s = document.querySelector('#dsPart .ds-sec[data-sec="p-hole"]'); if (!s) return null; s.open = true; const t = s.querySelector('.ds-htab'); return { rows: t ? [...t.querySelectorAll('tbody tr')].map((tr) => [tr.querySelector('[data-act="ds-hole-edit"]').textContent, ...[...tr.querySelectorAll('input')].map((i) => i.value)].join()) : [], add: !!s.querySelector('[data-act="ds-part-hole"]'), r: t ? Math.round(t.getBoundingClientRect().right) : 0, w: document.documentElement.scrollWidth }; });
  ok('the edit sheet has a “구멍” drawer with the hole table and “＋ 구멍 뚫기” (fits the phone)', !!ht && J(ht.rows) === J(['Ø80,600,300']) && ht.add && ht.r <= 412 && ht.w <= 413, J(ht));
  await shot(m, 'phone-sheet');
  await field(m, 'w', 1500); await m.waitForTimeout(400);
  q = await part(m, 'top');
  ok('…width 1200 → 1500 moves the hole’s centre with it (its size stays)', q.w === 1500 && J(q.hl) === J([{ k: 'c', u: 750, v: 300, w: 80 }]), J([q.w, q.hl]));
  await m.evaluate(() => App.actions.undo()); await m.waitForTimeout(300);
  await m.evaluate(() => App.ui.sheet.collapse()); await m.waitForTimeout(400);

  /* 변 길이를 왼쪽으로 늘여도 구멍은 제자리 (판 안에서의 자리 수만 바뀜) */
  await setParts(m, [TOPP([{ k: 'c', u: 600, v: 300, w: 80 }]), ...LEGS], 'top', 'top');
  const se = await m.evaluate(() => App.designUI.setEdgeLen(0, 1500, 'a'));
  q = await part(m, 'top');
  ok('stretching the front side 300 to the left keeps the hole where it was on the floor', se !== false && q.x === -300 && q.w === 1500 && J(q.hl) === J([{ k: 'c', u: 900, v: 300, w: 80 }]), J([se, q.x, q.w, q.hl]));

  /* 판 밖으로 나간 구멍: 막대에 ‘안 뚫림’, 빨간 줄 */
  await setParts(m, [TOPP([{ k: 'c', u: 1180, v: 300, w: 100 }]), ...LEGS], 'top', 'top');
  await m.evaluate(() => App.designUI.hole.pick(0)); await m.waitForTimeout(300);
  const bad = await m.evaluate(() => (document.querySelector('#dsQuick [data-dq="h-edit"]') || {}).textContent || '');
  ok('a hole that runs off the board says “안 뚫림” in the bar (it is not cut)', /안 뚫림/.test(bad), J(bad));
  await shot(m, 'phone-bad');

  /* 90° 돌리기: 구멍도 같이 돈다 */
  await setParts(m, [TOPP([{ k: 'c', u: 300, v: 200, w: 80 }]), ...LEGS], 'top', 'top');
  await m.tap('#dsQuick [data-dq="rot"]'); await m.waitForTimeout(400);
  q = await part(m, 'top');
  const rel = q.hl && q.hl[0] ? [Math.round(q.hl[0].u - q.w / 2), Math.round(q.hl[0].v - q.d / 2)] : null;
  ok('the 90° button turns the board and its hole together', q.w === 600 && q.d === 1200 && !!rel && (J(rel) === J([100, -300]) || J(rel) === J([-100, 300])), J([q.w, q.d, q.hl, rel]));

  /* 원탁 (둥근 판) → 가운데 구멍, 둥근 윤곽 그대로 */
  await setParts(m, [{ id: 'rt', s: 'rnd', n: '원탁 상판', m: 'ply18', user: true, x: 0, y: 0, z: 720, w: 900, d: 900, h: 24, full: true, ax: 'z' }], 'rt', 'top');
  await openMore(m);
  await m.tap('#dsQuick [data-dq="hole"]'); await m.waitForTimeout(400);
  await m.tap('#dialogBody [data-pre="c60"]'); await m.waitForTimeout(100);
  await m.tap('#dialogFoot [data-id="ok"]'); await m.waitForTimeout(500);
  q = await part(m, 'rt');
  ok('a round table top gets a hole in its centre and stays round', q.s === 'poly' && q.ax === 'z' && J(q.rv) === J([450, 450, 450, 450]) && J(q.hl) === J([{ k: 'c', u: 450, v: 450, w: 60 }]) && !q.full, J(q));
  await shot(m, 'phone-round');

  /* 문짝 (세운 판) → 손잡이 긴 구멍 (정면) */
  await setParts(m, [{ id: 'dr', s: 'box', n: '문짝', m: 'ply18', user: true, x: 0, y: 0, z: 0, w: 450, d: 18, h: 700 }], 'dr', 'front');
  await openMore(m);
  await m.tap('#dsQuick [data-dq="hole"]'); await m.waitForTimeout(400);
  await m.tap('#dialogBody [data-pre="grip"]'); await m.waitForTimeout(100);
  await m.fill('#dialogBody #dsHoleV', '600');
  await m.tap('#dialogFoot [data-id="ok"]'); await m.waitForTimeout(500);
  q = await part(m, 'dr');
  ok('a standing door gets the “손잡이” slot (120×30, round ends) where it was typed', q.s === 'poly' && !q.ax && q.y === 0 && q.d === 18 && J(q.hl) === J([{ k: 'r', u: 225, v: 600, w: 120, h: 30, r: 15 }]), J(q));
  const dn = await m.evaluate(() => (document.querySelector('#dsQuick [data-dq="h-edit"]') || {}).textContent || '');
  ok('…the bar calls it “긴 120×30” measured from the left · bottom', /긴 120×30/.test(dn) && /왼쪽 225 · 아래 600/.test(dn), J(dn));
  ok('…the cut list shows it on the door (120×30 R15, exact for the workshop)', (await plates(m)).some((r) => /문짝/.test(r) && /구멍 120×30 R15/.test(r)), J(await plates(m)));
  await shot(m, 'phone-door');

  /* 안 되는 판: 기울인 판 · 타원 */
  await setParts(m, [{ id: 'tl', s: 'box', n: '기운 판', m: 'ply18', user: true, x: 0, y: 0, z: 0, w: 600, d: 18, h: 400, ra: 'x', rd: 20 }], 'tl', 'front');
  let rf = await m.evaluate(async () => { const r = await App.designUI.hole.add(); return r; });
  ok('a tilted board is refused with a hint (straighten it first)', rf === null && /돌린 판/.test(await toast(m)) && (await part(m, 'tl')).s === 'box', J([rf, await toast(m)]));
  await noToast(m);
  await setParts(m, [{ id: 'el', s: 'rnd', n: '타원 판', m: 'ply18', user: true, x: 0, y: 0, z: 720, w: 900, d: 500, h: 24, full: true, ax: 'z' }], 'el', 'top');
  rf = await m.evaluate(async () => { const r = await App.designUI.hole.add(); return r; });
  ok('an oval board is refused and says which ones work', rf === null && /타원/.test(await toast(m)) && (await part(m, 'el')).s === 'rnd', J([rf, await toast(m)]));
  await noToast(m);
  await m.close();

  /* ══ 2) PC: 편집 창의 구멍 서랍 · 표 · Delete 글쇠 · DXF ══ */
  const c = await browser.newContext({ viewport: { width: 1280, height: 860 } }), p = await c.newPage(); watch(p);
  await p.goto(URL); await p.waitForTimeout(800);
  await p.evaluate(async () => { await App.modes.set('design', true); await App.projects.create('구멍 PC', 'design-blank'); App.designUI.add('free', null, '책상'); App.ui.pickTool('dselect'); });
  await p.waitForTimeout(400);
  await setParts(p, [TOP, ...LEGS], 'top', 'top');
  await p.evaluate(() => App.designUI.x.openProps({ sec: 'p-hole' })); await p.waitForTimeout(500);
  const sec = await p.evaluate(() => { const s = document.querySelector('#dsPart .ds-sec[data-sec="p-hole"]'); return s ? { open: s.open, add: !!s.querySelector('[data-act="ds-part-hole"]') } : null; });
  ok('PC: a plain board’s edit panel has the “구멍” drawer with “＋ 구멍 뚫기”', !!sec && sec.open && sec.add, J(sec));
  await p.click('#dsPart [data-act="ds-part-hole"]'); await p.waitForTimeout(400);
  await p.click('#dialogBody #dsHoleK [data-v="r"]');
  await p.fill('#dialogBody #dsHoleW', '300'); await p.fill('#dialogBody #dsHoleH', '200'); await p.fill('#dialogBody #dsHoleR', '20');
  await p.click('#dialogFoot [data-id="ok"]'); await p.waitForTimeout(500);
  q = await part(p, 'top');
  ok('PC: “네모” 300 × 200 R20 cuts a rounded square hole in the middle', q.s === 'poly' && J(q.hl) === J([{ k: 'r', u: 600, v: 300, w: 300, h: 200, r: 20 }]), J(q.hl));
  await p.evaluate(() => App.designUI.x.openProps({ sec: 'p-hole' })); await p.waitForTimeout(400);
  await field(p, 'hu0', 400); await p.waitForTimeout(400);
  q = await part(p, 'top');
  ok('PC: typing 400 in the table’s “왼쪽” box moves the hole', J(q.hl) === J([{ k: 'r', u: 400, v: 300, w: 300, h: 200, r: 20 }]), J(q.hl));
  await p.click('#tab-summary'); await p.waitForTimeout(500);
  const sumTxt = await p.evaluate(() => (document.getElementById('pane-summary') || {}).textContent || '');
  ok('PC: the 집계 tab’s cut list shows the hole on the top’s line', /상판[\s\S]{0,80}구멍 300×200 R20/.test(sumTxt), J(sumTxt.slice(0, 300)));
  await p.click('#tab-props'); await p.waitForTimeout(300);
  await p.evaluate(() => { App.designUI.select('top'); App.designUI.setView('all'); App.plan.fitToContent(); }); await p.waitForTimeout(900);
  await shot(p, 'pc-form');
  const ol = await p.evaluate(() => { const o = App.designDraw.outlines(App.design.current()); return { hole: o.lines.filter((l) => l.hole).map((l) => l.view), hid: o.lines.filter((l) => l.hid).map((l) => l.view) }; });
  ok('PC: the DXF lines have the hole outline (plan) and dashed hidden lines (front · side)', ol.hole.includes('top') && ol.hid.includes('front') && ol.hid.includes('side'), J(ol));
  const pdfTxt = await p.evaluate(() => { const seen = [], C = CanvasRenderingContext2D.prototype, orig = C.fillText; C.fillText = function (t, ...a) { seen.push(String(t)); return orig.call(this, t, ...a); }; try { return { kinds: App.designOut.pagesOf([App.design.current()]).map((x) => x.kind), seen }; } finally { C.fillText = orig; } });
  ok('PC: the PDF tags the hole “H1” on the drawing and lists it under “구멍 자리” with its size and place', pdfTxt.kinds[0] === 'sheet' && pdfTxt.seen.includes('H1') && pdfTxt.seen.includes('구멍 자리') && pdfTxt.seen.includes('300×200 R20') && pdfTxt.seen.some((t) => t === '왼쪽 400 · 앞 300 (평면도)') && pdfTxt.seen.some((t) => /상판 · 구멍 1개/.test(t)), J(pdfTxt.seen.filter((t) => /H\d|구멍|R20|평면도/.test(t)).slice(0, 12)));
  await p.evaluate(() => { App.designUI.setView('top'); App.plan.fitToContent(); App.designUI.hole.pick(0); }); await p.waitForTimeout(600);
  await p.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });
  await p.keyboard.press('Delete'); await p.waitForTimeout(400);
  q = await part(p, 'top');
  ok('PC: Delete with a hole picked removes just the hole, not the board', !!q && q.s === 'box' && !q.hl && q.w === 1200, J(q));
  await p.keyboard.press('Control+z'); await p.waitForTimeout(400);
  q = await part(p, 'top');
  ok('PC: Ctrl+Z brings it back', !!q && q.s === 'poly' && (q.hl || []).length === 1, J(q && q.hl));

  ok('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  const fail = results.filter((x) => x.startsWith('FAIL')).length;
  console.log(`check88: ${results.length - fail}/${results.length} passed`);
  process.exit(fail ? 1 : 0);
})();
