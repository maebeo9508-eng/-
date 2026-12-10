// 3.16 예시 그림: 변 길이·R 글자를 눌러 고치기(늘어나는 쪽 ← 양쪽 →), 꼭짓점 치수 표의 →변 칸,
//   치수로 찍기(길이 칸 + ← ↑ ↓ → · ∠ 각도) — 평면 그림·입체, PC 글쇠, 휴대폰 화면
//   (cd www && python3 -m http.server 8765 --bind 127.0.0.1 &)  →  node tests/tools/make_examples316.js [결과 폴더]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.resolve(process.argv[2] || '.localtest/out/examples316');
const URL = process.env.HJDM_URL || 'http://127.0.0.1:8765/index.html';
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const open = async (vp, extra = {}) => { const c = await b.newContext({ viewport: vp, deviceScaleFactor: 2, ...extra }); await c.addInitScript(() => { try { localStorage.setItem('hjdm.foldHint', '1'); } catch (e) { /* */ } }); const p = await c.newPage(); p.on('pageerror', (e) => errs.push(String(e))); await p.goto(URL); await p.waitForTimeout(900); return p; };
  const noToast = (p) => p.evaluate(() => { document.querySelectorAll('#toast, #toolHint, .toast').forEach((t) => t.classList.remove('is-show')); });
  const SHAPE = [[0, 573], [448, 573], [148, 400], [0, 0]], RV = [100, 200, 30, 200];
  const HOUSE = [[0, 0], [600, 0], [600, 400], [300, 600], [0, 400]];
  /** 뒤판 + 모양 판들 ({ id, P, rv, x0 }) */
  const setup = (p, name, list, pick) => p.evaluate(([nm, L, s]) => {
    if (nm) App.designUI.add('free', null, nm);
    App.ui.pickTool('dselect');
    const el = App.design.current(), D = App.design;
    const bk = { id: 'bk', s: 'box', n: '뒤판', m: 'ply18', user: true, x: -300, y: 18, z: -150, w: 2000, d: 18, h: 1000 };
    const ps = L.map((x) => ({ ...D.polyOn('y', x.n || '모양 판', 'ply18', x.P.map(([u, v]) => [u + (x.x0 || 0), v]), 0, 18, x.rv ? { rv: x.rv } : {}), id: x.id, user: true }));
    App.doc.transact('예시', () => App.doc.update(el.id, { parts: [bk, ...ps] }));
    App.designUI.select(s); App.designUI.setView('front'); App.plan.fitToContent();
  }, [name, list, pick]);
  const scr = (p, u, v) => p.evaluate(([U, V]) => { const el = App.design.current(), q = App.designDraw.paperOf(App.designDraw.layout(el), 'front', U, V), s = App.plan.view.toScreen(q.x, q.y), r = App.plan.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [u, v]);
  const lbl = (p, kind, i) => p.evaluate(([k, I]) => { const t = App.designUI.polyTaps().find((x) => x.kind === k && x.i === I); if (!t) return null; const s = App.plan.view.toScreen((t.r.x0 + t.r.x1) / 2, (t.r.y0 + t.r.y1) / 2), r = App.plan.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [kind, i]);
  const ptr = (p, type, x, y) => p.evaluate(([t, X, Y]) => { App.plan.canvas.dispatchEvent(new PointerEvent(t, { pointerId: 5, pointerType: 'touch', clientX: X, clientY: Y, bubbles: true, isPrimary: true, button: 0, buttons: t === 'pointerup' ? 0 : 1 })); }, [type, x, y]);
  const tap = async (p, q) => { await ptr(p, 'pointerdown', q.x, q.y); await p.waitForTimeout(40); await ptr(p, 'pointerup', q.x, q.y); await p.waitForTimeout(400); };
  const tap3 = (p, q) => p.evaluate(([X, Y]) => { const box = document.getElementById('ds3dView'), mk = (t) => new PointerEvent(t, { pointerId: 9, pointerType: 'touch', clientX: X, clientY: Y, bubbles: true, isPrimary: true, button: 0, buttons: t === 'pointerup' ? 0 : 1 }); box.dispatchEvent(mk('pointerdown')); box.dispatchEvent(mk('pointerup')); }, [q.x, q.y]);
  const S3 = (p, pt) => p.evaluate((P) => App.design3d.screenOf(P), pt);
  let n = 0;
  const num = () => String(++n).padStart(2, '0');
  const shot = (p, label) => p.screenshot({ path: path.join(OUT, `${num()}-${label}.png`) });

  /* PC */
  const p = await open({ width: 1280, height: 820 });
  await p.evaluate(async () => { await App.modes.set('design', true); await App.projects.create('변 길이', 'design-blank'); });
  await p.waitForTimeout(500);
  await setup(p, '정면판', [{ id: 'pg', n: '정면판', P: SHAPE, rv: RV }, { id: 'hs', n: '집 모양', P: HOUSE, x0: 900 }], 'pg'); await p.waitForTimeout(600); await noToast(p);
  let at = await lbl(p, 'edge', 0);
  await p.mouse.click(at.x, at.y); await p.waitForTimeout(500);
  await shot(p, '변-길이-글자를-누르면-길이-창-늘어나는-쪽');
  await p.fill('#dialogBody #dsNum', '520'); await p.click('#dialogFoot [data-id="ok"]'); await p.waitForTimeout(500); await noToast(p);
  await shot(p, '윗변-520-오른쪽-끝-점만-옮겨짐-비스듬한-변까지');
  await p.evaluate(() => { App.designUI.select('hs'); }); await p.waitForTimeout(400); await noToast(p);
  at = await lbl(p, 'edge', 0);
  await p.mouse.click(at.x, at.y); await p.waitForTimeout(500);
  await p.click('#dialogBody .ds-side [data-side="both"]'); await p.fill('#dialogBody #dsNum', '800'); await p.waitForTimeout(200);
  await shot(p, '집-모양-아랫변-양쪽으로-800');
  await p.click('#dialogFoot [data-id="ok"]'); await p.waitForTimeout(500); await noToast(p);
  await shot(p, '양쪽으로-늘어나-지붕-꼭대기는-가운데');
  await p.click('#dsQuick [data-dq="edit"]'); await p.waitForTimeout(500);
  await p.evaluate(() => { const s = document.querySelector('#dsPart .ds-sec[data-sec="p-vtx"]'); if (s) { s.open = true; s.scrollIntoView({ block: 'center' }); } }); await p.waitForTimeout(300); await noToast(p);
  await shot(p, '꼭짓점-치수-표-변-칸도-고침');
  await p.click('#dsPart [data-act="ds-part-back"]').catch(() => {}); await p.waitForTimeout(300);

  // 치수로 찍기 (PC 글쇠): 첫 점 → 600 → · 400 ↑ · ∠
  await p.evaluate(() => { App.designUI.select(null); App.ui.pickTool('dpen'); }); await p.waitForTimeout(300); await noToast(p);
  const s0 = await scr(p, 0, 700);
  await p.mouse.click(s0.x, s0.y); await p.waitForTimeout(300);
  await p.keyboard.type('600'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(150);
  await p.keyboard.type('150'); await p.keyboard.press('ArrowUp'); await p.waitForTimeout(150);
  await p.keyboard.type('250'); await p.waitForTimeout(200); await noToast(p);
  await shot(p, '치수로-찍기-길이를-치고-화살표-글쇠');
  await p.click('#dsQuick [data-dq="pn-ang"]'); await p.waitForTimeout(400);
  await p.fill('#dialogBody #dsPaL', '250'); await p.fill('#dialogBody #dsPaA', '135'); await p.waitForTimeout(150);
  await shot(p, '각도로-찍기-길이와-각도');
  await p.click('#dialogFoot [data-id="ok"]'); await p.waitForTimeout(300);
  const last = await p.evaluate(() => App.tools.current.pts.map((x) => x.slice()));
  const f = last[0], l = last[last.length - 1];
  await p.evaluate(([dx, dy]) => App.designUI.penStep(dx, dy), [f[0] - l[0], 0]); await p.waitForTimeout(200);
  await p.evaluate(() => { const T = App.tools.current; return T.finish(); }); await p.waitForTimeout(500); await noToast(p);
  await shot(p, '치수대로-그린-모양-판');

  // 입체에서 치수로 찍기
  await p.evaluate(() => { App.ui.pickTool('dselect'); App.designUI.select(null); App.designUI.setView('iso'); }); await p.waitForTimeout(1500);
  await p.evaluate(() => App.ui.pickTool('dpen')); await p.waitForTimeout(400); await noToast(p);
  const f3 = await S3(p, [1300, 18, 700]); await p.mouse.click(f3.x, f3.y); await p.waitForTimeout(300);
  const p3 = await S3(p, [1100, 18, 200]); await p.mouse.click(p3.x, p3.y); await p.waitForTimeout(300);
  for (const [v, k] of [['500', 'ArrowRight'], ['300', 'ArrowUp']]) { await p.click('#dsPenLen'); await p.keyboard.press('Control+A'); await p.keyboard.type(v); await p.keyboard.press(k); await p.waitForTimeout(200); }
  await noToast(p);
  await shot(p, '입체에서도-길이와-방향으로-찍기-청록-화살');

  /* 휴대폰 */
  const m = await open({ width: 412, height: 890 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  await m.evaluate(async () => { await App.modes.set('design', true); await App.projects.create('폰 변 길이', 'design-blank'); }); await m.waitForTimeout(500);
  await setup(m, '판', [{ id: 'pg', n: '정면판', P: [[0, 0], [600, 0], [600, 400], [0, 400]], rv: [0, 0, 80, 0] }], 'pg'); await m.waitForTimeout(600); await noToast(m);
  await shot(m, '휴대폰-변-길이-R-글자를-누르면-고침');
  await tap(m, await lbl(m, 'edge', 0)); await m.waitForTimeout(300);
  await m.fill('#dialogBody #dsNum', '750'); await m.waitForTimeout(150);
  await shot(m, '휴대폰-변-길이-창');
  await m.tap('#dialogFoot [data-id="ok"]'); await m.waitForTimeout(500); await noToast(m);
  await shot(m, '휴대폰-750으로-늘어남');
  await m.evaluate(() => { App.designUI.select(null); App.ui.pickTool('dpen'); App.plan.fitToContent(); }); await m.waitForTimeout(400); await noToast(m);
  await tap(m, await scr(m, 1000, 600));
  await m.fill('#dsPenLen', '500'); await m.tap('#dsQuick [data-dq="pn"][data-dir="r"]'); await m.waitForTimeout(200);
  await m.fill('#dsPenLen', '300'); await m.tap('#dsQuick [data-dq="pn"][data-dir="d"]'); await m.waitForTimeout(200);
  await m.fill('#dsPenLen', '500'); await noToast(m);
  await shot(m, '휴대폰-치수로-찍기-길이-칸과-방향');
  await m.tap('#dsQuick [data-dq="pn-ang"]'); await m.waitForTimeout(400);
  await m.fill('#dialogBody #dsPaL', '300'); await m.fill('#dialogBody #dsPaA', '150'); await m.waitForTimeout(150);
  await shot(m, '휴대폰-각도로-찍기');
  await m.tap('#dialogFoot [data-id="cancel"]'); await m.waitForTimeout(300);
  await m.tap('#dsQuick [data-dq="pen-num"]'); await m.waitForTimeout(300); await noToast(m);
  await shot(m, '휴대폰-숫자-줄을-접으면-그림이-넓게');
  await m.tap('#dsQuick [data-dq="pen-num"]'); await m.waitForTimeout(300);
  await m.tap('#dsQuick [data-dq="pen-quit"]'); await m.waitForTimeout(300);
  await m.evaluate(() => { App.ui.pickTool('dselect'); App.designUI.select(null); App.designUI.setView('iso'); }); await m.waitForTimeout(1500);
  await m.evaluate(() => App.ui.pickTool('dpen')); await m.waitForTimeout(400); await noToast(m);
  await tap3(m, await S3(m, [1300, 18, 700])); await m.waitForTimeout(250);
  await tap3(m, await S3(m, [200, 18, 100])); await m.waitForTimeout(250);
  for (const [v, d] of [['600', 'r'], ['400', 'u']]) { await m.fill('#dsPenLen', v); await m.tap(`#dsQuick [data-dq="pn"][data-dir="${d}"]`); await m.waitForTimeout(200); }
  await noToast(m);
  await shot(m, '휴대폰-입체에서-치수로-찍기');
  await b.close();
  console.log(`${fs.readdirSync(OUT).length} images → ${OUT}${errs.length ? `\nERRORS ${errs.slice(0, 3).join(' | ')}` : ''}`);
})();
