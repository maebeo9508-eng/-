// 3.16: 고른 모양 판의 변 길이·R 글자를 눌러 숫자로 고치기 (변은 늘어나는 쪽 ← 양쪽 →, 그 끝 점과 직각으로 이어진 꼭짓점이 같이 옮겨져 모양 그대로),
//       꼭짓점 치수 표의 →변 칸, 치수로 찍기 (길이 칸 + ← ↑ ↓ → · ∠ 각도, 처음 점으로 돌아오면 닫힘) — 평면 그림·입체, PC 글쇠(숫자 → 길이 칸, 화살표로 찍기)
// 쓰는 법: (cd www && python3 -m http.server 8765 --bind 127.0.0.1 &)  →  node tests/check87.js [그림 폴더]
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
  const shot = (pg, name) => pg.screenshot({ path: path.join(OUT, `87-${name}.png`) });
  const noToast = (pg) => pg.evaluate(() => { document.querySelectorAll('#toast, #toolHint').forEach((t) => t.classList.remove('is-show')); });
  const toast = (pg) => pg.evaluate(() => (document.getElementById('toast') || {}).textContent || '');
  const part = (pg, id) => pg.evaluate((i) => JSON.parse(JSON.stringify(App.design.current().parts.find((x) => x.id === i) || null)), id);
  const lastPart = (pg) => pg.evaluate(() => { const ps = App.design.current().parts, q = ps[ps.length - 1]; return { n: ps.length, id: q.id, s: q.s, ax: q.ax, x: q.x, y: q.y, z: q.z, w: q.w, d: q.d, h: q.h, np: q.pts ? q.pts.length : 0, tool: App.ui.tool, sel: App.designUI.selected() === q.id }; });
  /** 다각형의 조절점 (절대 좌표, 정면: 가로·높이) */
  const abs = (q) => q.pts.map(([u, v]) => [Math.round((q.x + u) * 10) / 10, Math.round((q.z + v) * 10) / 10]);
  /** 설계 좌표(그 그림의 가로·세로 mm) → 화면 */
  const scr = (pg, u, v, vw = 'front') => pg.evaluate(([U, V, W]) => { const el = App.design.current(), p = App.designDraw.paperOf(App.designDraw.layout(el), W, U, V), s = App.plan.view.toScreen(p.x, p.y), r = App.plan.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [u, v, vw]);
  /** 그림에 적은 변 길이·R 글자의 가운데 (화면) */
  const lblAt = (pg, kind, i) => pg.evaluate(([k, I]) => { const t = App.designUI.polyTaps().find((x) => x.kind === k && x.i === I); if (!t) return null; const s = App.plan.view.toScreen((t.r.x0 + t.r.x1) / 2, (t.r.y0 + t.r.y1) / 2), r = App.plan.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [kind, i]);
  const ptr = (pg, type, x, y, id = 5) => pg.evaluate(([t, X, Y, I]) => { App.plan.canvas.dispatchEvent(new PointerEvent(t, { pointerId: I, pointerType: 'touch', clientX: X, clientY: Y, bubbles: true, isPrimary: true, button: 0, buttons: t === 'pointerup' ? 0 : 1 })); }, [type, x, y, id]);
  const tap = async (pg, p) => { await ptr(pg, 'pointerdown', p.x, p.y); await pg.waitForTimeout(40); await ptr(pg, 'pointerup', p.x, p.y); await pg.waitForTimeout(400); };
  const tap3 = (pg, p) => pg.evaluate(([X, Y]) => { const box = document.getElementById('ds3dView'), mk = (t) => new PointerEvent(t, { pointerId: 9, pointerType: 'touch', clientX: X, clientY: Y, bubbles: true, isPrimary: true, button: 0, buttons: t === 'pointerup' ? 0 : 1 }); box.dispatchEvent(mk('pointerdown')); box.dispatchEvent(mk('pointerup')); }, [p.x, p.y]);
  const field = (pg, key, val) => pg.evaluate(([k, v]) => { const i = document.querySelector(`#dsPart [data-part="${k}"]`); if (!i) return false; i.value = String(v); i.dispatchEvent(new Event('change', { bubbles: true })); return true; }, [key, val]);
  const dialog = (pg) => pg.evaluate(() => { const d = document.getElementById('dialog'); return { open: !d.hidden, title: document.getElementById('dialogTitle').textContent, val: (document.querySelector('#dialogBody #dsNum') || {}).value, sides: [...document.querySelectorAll('#dialogBody .ds-side [data-side]')].map((b) => `${b.dataset.side}:${b.textContent}:${b.getAttribute('aria-checked')}`) }; });
  const setParts = (pg, list, pick) => pg.evaluate(([L, s]) => { const el = App.design.current(), D = App.design; const ps = L.map((x) => (x.P ? { ...D.polyOn('y', x.n || '모양 판', 'ply18', x.P, 0, 18, x.rv ? { rv: x.rv } : {}), id: x.id, user: true } : x)); App.doc.transact('시험', () => App.doc.update(el.id, { parts: ps })); App.designUI.select(s); App.designUI.setView('front'); App.plan.fitToContent(); }, [list, pick]);
  const BK = { id: 'bk', s: 'box', n: '뒤판', m: 'ply18', user: true, x: -400, y: 18, z: -200, w: 2200, d: 18, h: 1300 };
  const RECT = [[0, 0], [600, 0], [600, 400], [0, 400]];

  /* ══ 1) 휴대폰 ══ */
  const mc = await browser.newContext({ viewport: { width: 412, height: 890 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await mc.addInitScript(() => { try { localStorage.setItem('hjdm.foldHint', '1'); } catch (e) { /* */ } });
  const m = await mc.newPage(); watch(m);
  await m.goto(URL); await m.waitForTimeout(900);
  await m.evaluate(async () => { await App.modes.set('design', true); await App.projects.create('변 길이', 'design-blank'); App.designUI.add('free', null, '판'); App.ui.pickTool('dselect'); });
  await m.waitForTimeout(400);
  await setParts(m, [BK, { id: 'pg', P: RECT }], 'pg');
  await m.waitForTimeout(500); await noToast(m);
  const taps = await m.evaluate(() => App.designUI.polyTaps());
  ok('the selected board’s side lengths are written as tap targets', taps.filter((t) => t.kind === 'edge' && t.id === 'pg').length === 4, J(taps.map((t) => t.kind + t.i)));

  /* 아랫변 600 글자를 누름 → 길이 창 (늘어나는 쪽: ← 왼쪽 · 양쪽 · 오른쪽 →, 오른쪽이 기본) → 750 */
  await tap(m, await lblAt(m, 'edge', 0));
  let dg = await dialog(m);
  ok('tapping the “600” on the bottom side opens a length box with the side to grow (← left · both · right →, right by default)', dg.open && /변 길이/.test(dg.title) && dg.val === '600' && dg.sides.join('|') === 'a:← 왼쪽:false|both:양쪽:false|b:오른쪽 →:true', J(dg));
  await shot(m, 'phone-edge-dialog');
  await m.fill('#dialogBody #dsNum', '750'); await m.tap('#dialogFoot [data-id="ok"]'); await m.waitForTimeout(400);
  let q = await part(m, 'pg');
  ok('…750 stretches it to the right: the whole right side moves, the shape stays square', J(abs(q)) === J([[0, 0], [750, 0], [750, 400], [0, 400]]) && q.w === 750 && q.h === 400, J(abs(q)));

  /* 오른쪽 변 400 → 양쪽으로 500: 아랫변과 윗변이 50씩 */
  await tap(m, await lblAt(m, 'edge', 1));
  dg = await dialog(m);
  ok('a vertical side offers ↓ down · both · up ↑ (up by default)', dg.open && dg.val === '400' && dg.sides.join('|') === 'a:↓ 아래:false|both:양쪽:false|b:위 ↑:true', J(dg));
  await m.tap('#dialogBody .ds-side [data-side="both"]');
  await m.fill('#dialogBody #dsNum', '500'); await m.tap('#dialogFoot [data-id="ok"]'); await m.waitForTimeout(400);
  q = await part(m, 'pg');
  ok('…“both” grows it 50 down and 50 up', J(abs(q)) === J([[0, -50], [750, -50], [750, 450], [0, 450]]), J(abs(q)));
  await m.evaluate(() => App.actions.undo()); await m.waitForTimeout(300);
  ok('one undo puts it back', J(abs(await part(m, 'pg'))) === J([[0, 0], [750, 0], [750, 400], [0, 400]]), J(abs(await part(m, 'pg'))));

  /* 늘이는 셈 (그 끝 점 + 직각으로 이어진 꼭짓점) */
  const L = [[0, 0], [600, 0], [600, 200], [200, 200], [200, 500], [0, 500]];
  const st = await m.evaluate(([Lp]) => {
    const S = App.designUI.stretchEdge;
    return {
      lr: S(Lp, 2, 450, 'a'), ll: S(Lp, 2, 450, 'b'),
      house: S([[0, 0], [600, 0], [600, 400], [300, 600], [0, 400]], 0, 700, 'both'),
      tri: S([[0, 0], [400, 0], [0, 300]], 1, 1000, 'b'),
    };
  }, [L]);
  ok('ㄱ shape: the inner side made longer to the right moves the arm’s end (the outer bottom grows with it)', J(st.lr) === J([[0, 0], [650, 0], [650, 200], [200, 200], [200, 500], [0, 500]]), J(st.lr));
  ok('…made longer to the left moves the inner corner line (the upright gets thinner)', J(st.ll) === J([[0, 0], [600, 0], [600, 200], [150, 200], [150, 500], [0, 500]]), J(st.ll));
  ok('house shape, bottom “both”: the walls move out evenly and the roof top stays in the middle', J(st.house) === J([[-50, 0], [650, 0], [650, 400], [300, 600], [-50, 400]]), J(st.house));
  ok('a slanted side: only its end point moves, along the side', J(st.tri) === J([[0, 0], [400, 0], [-400, 600]]), J(st.tri));
  await setParts(m, [BK, { id: 'lg', P: L }], 'lg');
  await m.waitForTimeout(300); await noToast(m);
  const okSet = await m.evaluate(() => App.designUI.setEdgeLen(2, 700, 'b'));
  ok('a length that would make the lines cross is refused and says so', okSet === false && /엇갈/.test(await toast(m)) && J(abs(await part(m, 'lg'))) === J(L), J([okSet, await toast(m)]));
  await noToast(m);

  /* R 글자를 누르면 반지름 */
  await setParts(m, [BK, { id: 'rd', P: RECT, rv: [0, 60, 0, 0] }], 'rd');
  await m.waitForTimeout(400); await noToast(m);
  const rl = await lblAt(m, 'rad', 1);
  ok('a rounded corner’s “R60” is a tap target too', !!rl, J(await m.evaluate(() => App.designUI.polyTaps().map((t) => t.kind + t.i))));
  if (rl) {
    await tap(m, rl);
    dg = await dialog(m);
    ok('…tapping it asks for that corner’s radius', dg.open && /반지름/.test(dg.title) && dg.val === '60', J(dg));
    await m.fill('#dialogBody #dsNum', '40'); await m.tap('#dialogFoot [data-id="ok"]'); await m.waitForTimeout(400);
    q = await part(m, 'rd');
    ok('…40 rounds it to R40', J(q.rv) === J([0, 40, 0, 0]), J(q.rv));
  }

  /* 꼭짓점 치수 표의 →변 칸 */
  await setParts(m, [BK, { id: 'pg', P: RECT }], 'pg');
  await m.waitForTimeout(400); await noToast(m);
  await m.tap('#dsQuick [data-dq="edit"]'); await m.waitForTimeout(700);
  const vt = await m.evaluate(() => { const s = document.querySelector('#dsPart .ds-sec[data-sec="p-vtx"]'); if (!s) return null; s.open = true; const t = s.querySelector('.ds-vtab'), r = t.getBoundingClientRect(); return { rows: [...s.querySelectorAll('.ds-vtab tbody tr')].map((tr) => [...tr.querySelectorAll('input')].map((i) => i.value).join()), r: Math.round(r.right), w: document.documentElement.scrollWidth }; });
  ok('the corner table’s “→변” is a box you can type in (and still fits the phone)', !!vt && vt.rows[0] === '0,0,0,600' && vt.rows[1] === '600,0,0,400' && vt.r <= 412 && vt.w <= 413, J(vt));
  await shot(m, 'phone-vtable');
  await field(m, 'vl0', 800); await m.waitForTimeout(400);
  q = await part(m, 'pg');
  ok('…typing 800 there stretches the bottom side to the right', J(abs(q)) === J([[0, 0], [800, 0], [800, 400], [0, 400]]), J(abs(q)));
  await m.evaluate(() => App.ui.sheet.collapse()); await m.waitForTimeout(400);

  /* 치수로 찍기 (정면): 첫 점 → 600 → · 400 ↑ · ∠ 600/180° · 400 ↓ → 닫혀 600×400 판 */
  await m.evaluate(() => { App.designUI.select(null); App.ui.pickTool('dpen'); App.plan.fitToContent(); }); await m.waitForTimeout(400); await noToast(m);
  const row0 = await m.evaluate(() => !!document.getElementById('dsPenLen'));
  await tap(m, await scr(m, 1000, 100));
  let pts = await m.evaluate(() => App.tools.current.pts.map((p) => p.slice()));
  const p0 = pts[0];
  const row = await m.evaluate(() => ({ len: !!document.getElementById('dsPenLen'), dirs: [...document.querySelectorAll('#dsQuick [data-dq="pn"]')].map((b) => b.dataset.dir).join(''), ang: !!document.querySelector('#dsQuick [data-dq="pn-ang"]'), num: !!document.querySelector('#dsQuick [data-dq="pen-num"]'), w: document.documentElement.scrollWidth, r: Math.round(document.getElementById('dsQuick').getBoundingClientRect().right) }));
  ok('after the first point the bar shows a length box with ← ↑ ↓ → and ∠ (not before), fitting the phone', !row0 && pts.length === 1 && row.len && row.dirs === 'ludr' && row.ang && row.num && row.w <= 413 && row.r <= 412, J([row0, row]));
  await m.fill('#dsPenLen', '600'); await m.tap('#dsQuick [data-dq="pn"][data-dir="r"]'); await m.waitForTimeout(250);
  await m.fill('#dsPenLen', '400'); await m.tap('#dsQuick [data-dq="pn"][data-dir="u"]'); await m.waitForTimeout(250);
  pts = await m.evaluate(() => App.tools.current.pts.map((p) => p.slice()));
  ok('600 → then 400 ↑ put points exactly 600 right and 400 up', J(pts) === J([p0, [p0[0] + 600, p0[1]], [p0[0] + 600, p0[1] + 400]]), J(pts));
  await m.tap('#dsQuick [data-dq="pn-ang"]'); await m.waitForTimeout(350);
  await m.fill('#dialogBody #dsPaL', '600'); await m.fill('#dialogBody #dsPaA', '180'); await m.tap('#dialogFoot [data-id="ok"]'); await m.waitForTimeout(350);
  pts = await m.evaluate(() => App.tools.current.pts.map((p) => p.slice()));
  ok('∠ with 600 at 180° puts the point 600 to the left', pts.length === 4 && J(pts[3]) === J([p0[0], p0[1] + 400]), J(pts));
  await shot(m, 'phone-pen-num');
  const nb = (await lastPart(m)).n;
  await m.fill('#dsPenLen', '400'); await m.tap('#dsQuick [data-dq="pn"][data-dir="d"]'); await m.waitForTimeout(450);
  let mp = await lastPart(m);
  ok('400 ↓ comes back to the first point and closes it into a 600×400 board', mp.n === nb + 1 && mp.s === 'poly' && mp.x === p0[0] && mp.z === p0[1] && mp.w === 600 && mp.h === 400 && mp.np === 4 && mp.tool === 'dselect' && mp.sel, J(mp));
  /* 비스듬한 변: ∠ 200 / 30° */
  await m.evaluate(() => { App.designUI.select(null); App.ui.pickTool('dpen'); }); await m.waitForTimeout(300); await noToast(m);
  await tap(m, await scr(m, 1000, 700));
  const q0 = await m.evaluate(() => App.tools.current.pts[0].slice());
  await m.tap('#dsQuick [data-dq="pn-ang"]'); await m.waitForTimeout(350);
  await m.fill('#dialogBody #dsPaL', '200'); await m.fill('#dialogBody #dsPaA', '30'); await m.tap('#dialogFoot [data-id="ok"]'); await m.waitForTimeout(350);
  pts = await m.evaluate(() => App.tools.current.pts.map((p) => p.slice()));
  ok('∠ 200 at 30° goes 173.2 right and 100 up', pts.length === 2 && J(pts[1]) === J([Math.round((q0[0] + 173.205) * 10) / 10, q0[1] + 100]), J(pts));
  /* ‘숫자’로 줄을 접고 펴기 (이 기기에 기억) */
  await m.tap('#dsQuick [data-dq="pen-num"]'); await m.waitForTimeout(250);
  const fold = await m.evaluate(() => ({ len: !!document.getElementById('dsPenLen'), ls: localStorage.getItem('hjdm.penNum'), btn: (document.querySelector('#dsQuick [data-dq="pen-num"]') || {}).textContent }));
  await m.tap('#dsQuick [data-dq="pen-num"]'); await m.waitForTimeout(250);
  const unfold = await m.evaluate(() => ({ len: !!document.getElementById('dsPenLen'), ls: localStorage.getItem('hjdm.penNum') }));
  ok('“숫자” folds the length row away and back (remembered on this phone)', !fold.len && fold.ls === '0' && fold.btn === '숫자' && unfold.len && unfold.ls === '1', J([fold, unfold]));
  await m.tap('#dsQuick [data-dq="pen-quit"]'); await m.waitForTimeout(300);

  /* 입체(3D): 뒤판 앞면 → 첫 점 → 300 → · 200 ↑ · 300 ← · 200 ↓ → 닫힘 */
  await m.evaluate(() => { App.ui.pickTool('dselect'); App.designUI.select(null); App.designUI.setView('iso'); }); await m.waitForTimeout(1400); await noToast(m);
  await m.evaluate(() => App.ui.pickTool('dpen')); await m.waitForTimeout(400); await noToast(m);
  const S3 = (p) => m.evaluate((P) => App.design3d.screenOf(P), p);
  await tap3(m, await S3([900, 18, 700])); await m.waitForTimeout(250);
  await tap3(m, await S3([200, 18, 300])); await m.waitForTimeout(250);
  const t0 = await m.evaluate(() => App.design3d.pen.pts());
  ok('3D: after the face and the first point the length row is there too', t0.length === 1 && J(t0[0]) === '[200,300]' && (await m.evaluate(() => !!document.getElementById('dsPenLen'))), J(t0));
  for (const [v, d] of [['300', 'r'], ['200', 'u'], ['300', 'l']]) { await m.fill('#dsPenLen', v); await m.tap(`#dsQuick [data-dq="pn"][data-dir="${d}"]`); await m.waitForTimeout(200); }
  const t1 = await m.evaluate(() => App.design3d.pen.pts());
  ok('3D: → ↑ ← go along the face as seen on screen (right, up, left)', J(t1) === J([[200, 300], [500, 300], [500, 500], [200, 500]]), J(t1));
  await shot(m, 'phone-3d-num');
  const n3 = (await lastPart(m)).n;
  await m.fill('#dsPenLen', '200'); await m.tap('#dsQuick [data-dq="pn"][data-dir="d"]'); await m.waitForTimeout(500);
  mp = await lastPart(m);
  ok('3D: 200 ↓ closes it into a 300×200 board in front of the face', mp.n === n3 + 1 && mp.s === 'poly' && (mp.ax || 'y') === 'y' && mp.x === 200 && mp.y === 0 && mp.z === 300 && mp.w === 300 && mp.d === 18 && mp.h === 200, J(mp));

  /* ══ 2) PC 글쇠: 숫자를 치면 길이 칸으로 (보기가 바뀌지 않음) → 화살표로 찍기 → 빈 칸 Backspace는 점 지우기 → 빈 칸 Enter는 완료 ══ */
  const c = await browser.newContext({ viewport: { width: 1280, height: 860 } }), p = await c.newPage(); watch(p);
  await p.goto(URL); await p.waitForTimeout(800);
  await p.evaluate(async () => { await App.modes.set('design', true); await App.projects.create('글쇠', 'design-blank'); App.designUI.add('free', null, '판'); });
  await p.waitForTimeout(400);
  await setParts(p, [BK], null);
  await p.evaluate(() => { App.ui.pickTool('dpen'); }); await p.waitForTimeout(300); await noToast(p);
  const k0 = await scr(p, 0, 0);
  await p.mouse.click(k0.x, k0.y); await p.waitForTimeout(300);
  const r0 = await p.evaluate(() => App.tools.current.pts.map((x) => x.slice()));
  await p.keyboard.press('5'); await p.keyboard.type('00');
  const kv = await p.evaluate(() => ({ v: document.getElementById('dsPenLen').value, f: document.activeElement.id, view: App.designDraw.viewNow() }));
  ok('PC: typing digits while drawing goes into the length box (the 5 key does not switch the view)', kv.v === '500' && kv.f === 'dsPenLen' && kv.view === 'front', J(kv));
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(150);
  await p.keyboard.type('300'); await p.keyboard.press('ArrowUp'); await p.waitForTimeout(150);
  let kp = await p.evaluate(() => App.tools.current.pts.map((x) => x.slice()));
  ok('PC: → and ↑ keys put the points (the box stays ready for the next number)', J(kp) === J([r0[0], [r0[0][0] + 500, r0[0][1]], [r0[0][0] + 500, r0[0][1] + 300]]) && (await p.evaluate(() => document.activeElement.id)) === 'dsPenLen', J(kp));
  await p.keyboard.press('Control+A'); await p.keyboard.press('Backspace'); await p.keyboard.press('Backspace'); await p.waitForTimeout(150);
  kp = await p.evaluate(() => App.tools.current.pts.length);
  ok('PC: Backspace in the empty box takes the last point off', kp === 2, String(kp));
  await p.keyboard.type('300'); await p.keyboard.press('ArrowUp'); await p.waitForTimeout(150);
  await p.keyboard.press('Control+A'); await p.keyboard.press('Backspace');
  const kn = (await lastPart(p)).n;
  await p.keyboard.press('Enter'); await p.waitForTimeout(400);
  const kq = await lastPart(p);
  ok('PC: Enter in the empty box finishes the shape', kq.n === kn + 1 && kq.s === 'poly' && kq.w === 500 && kq.h === 300 && kq.np === 3, J(kq));
  await shot(p, 'pc-made');

  ok('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  const fail = results.filter((x) => x.startsWith('FAIL')).length;
  console.log(`check87: ${results.length - fail}/${results.length} passed`);
  process.exit(fail ? 1 : 0);
})();
