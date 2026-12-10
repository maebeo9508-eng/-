// 3.15 예시 그림: 모양 판의 실제 범위·변 길이·R, 꼭짓점 끌 때 수평 줄 맞춤, 꼭짓점 치수 표, 재기 도구(남기기·PDF),
//   모양 그리기의 변 길이·줄 맞춤, 입체(3D)에서 모양 그리기, 휴대폰 화면
//   (cd www && python3 -m http.server 8765 --bind 127.0.0.1 &)  →  node tests/tools/make_examples315.js [결과 폴더]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.resolve(process.argv[2] || '.localtest/out/examples315');
const URL = process.env.HJDM_URL || 'http://127.0.0.1:8765/index.html';
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const open = async (vp, extra = {}) => { const c = await b.newContext({ viewport: vp, deviceScaleFactor: 2, ...extra }); await c.addInitScript(() => { try { localStorage.setItem('hjdm.foldHint', '1'); } catch (e) { /* */ } }); const p = await c.newPage(); p.on('pageerror', (e) => errs.push(String(e))); await p.goto(URL); await p.waitForTimeout(900); return p; };
  const noToast = (p) => p.evaluate(() => { document.querySelectorAll('#toast, #toolHint, .toast').forEach((t) => t.classList.remove('is-show')); });
  const SHAPE = [[0, 573], [448, 573], [148, 400], [0, 0]], RV = [100, 200, 30, 200];
  /** 사진 속 정면판(둥근 꼭짓점 넷)과 뒤판 */
  const setup = (p, name) => p.evaluate(([nm, P, rv]) => {
    App.designUI.add('free', null, nm); App.ui.pickTool('dselect');
    const el = App.design.current();
    const q = { ...App.design.polyOn('y', '정면판', 'ply18', P, 0, 18, { rv }), id: 'pg', user: true };
    const bk = { id: 'bk', s: 'box', n: '뒤판', m: 'ply18', user: true, x: -300, y: 18, z: -100, w: 1200, d: 18, h: 900 };
    App.doc.transact('예시', () => App.doc.update(el.id, { parts: [bk, q] }));
    App.designUI.select('pg'); App.designUI.setView('front'); App.plan.fitToContent();
  }, [name, SHAPE, RV]);
  const scr = (p, u, v) => p.evaluate(([U, V]) => { const el = App.design.current(), q = App.designDraw.paperOf(App.designDraw.layout(el), 'front', U, V), s = App.plan.view.toScreen(q.x, q.y), r = App.plan.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [u, v]);
  const ptr = (p, type, x, y) => p.evaluate(([t, X, Y]) => { App.plan.canvas.dispatchEvent(new PointerEvent(t, { pointerId: 5, pointerType: 'touch', clientX: X, clientY: Y, bubbles: true, isPrimary: true, button: 0, buttons: t === 'pointerup' ? 0 : 1 })); }, [type, x, y]);
  const tap = async (p, q) => { await ptr(p, 'pointerdown', q.x, q.y); await p.waitForTimeout(40); await ptr(p, 'pointerup', q.x, q.y); await p.waitForTimeout(380); };
  const tap3 = (p, q) => p.evaluate(([X, Y]) => { const box = document.getElementById('ds3dView'), mk = (t) => new PointerEvent(t, { pointerId: 9, pointerType: 'touch', clientX: X, clientY: Y, bubbles: true, isPrimary: true, button: 0, buttons: t === 'pointerup' ? 0 : 1 }); box.dispatchEvent(mk('pointerdown')); box.dispatchEvent(mk('pointerup')); }, [q.x, q.y]);
  const S3 = (p, pt) => p.evaluate((P) => App.design3d.screenOf(P), pt);
  let n = 0;
  const num = () => String(++n).padStart(2, '0');
  const shot = (p, label) => p.screenshot({ path: path.join(OUT, `${num()}-${label}.png`) });

  /* PC */
  const p = await open({ width: 1280, height: 820 });
  await p.evaluate(async () => { await App.modes.set('design', true); await App.projects.create('정면판', 'design-blank'); });
  await p.waitForTimeout(500);
  await setup(p, '정면판'); await p.waitForTimeout(600); await noToast(p);
  await shot(p, '모양-판을-고르면-실제-범위-치수와-변-길이-R');

  // 꼭짓점을 끄는 중: 다른 꼭짓점과 수평이 맞는 자리 (분홍 점선 · 수평)
  const v2 = await scr(p, 148, 400), to = await scr(p, 300, 571);
  await p.mouse.move(v2.x, v2.y); await p.mouse.down();
  for (let i = 1; i <= 10; i++) { await p.mouse.move(v2.x + ((to.x - v2.x) * i) / 10, v2.y + ((to.y - v2.y) * i) / 10); await p.waitForTimeout(30); }
  await p.waitForTimeout(150);
  await shot(p, '꼭짓점을-끌면-다른-꼭짓점과-수평에-붙음');
  await p.mouse.up(); await p.waitForTimeout(300);
  await p.evaluate(() => App.actions.undo()); await p.waitForTimeout(300); await noToast(p);

  // 꼭짓점 치수 표
  await p.click('#dsQuick [data-dq="edit"]'); await p.waitForTimeout(500);
  await p.evaluate(() => { const s = document.querySelector('#dsPart .ds-sec[data-sec="p-vtx"]'); if (s) { s.open = true; s.scrollIntoView({ block: 'center' }); } }); await p.waitForTimeout(300); await noToast(p);
  await shot(p, '편집-꼭짓점-치수-표-가로-높이-R-변');
  await p.click('#dsPart [data-act="ds-part-back"]').catch(() => {}); await p.waitForTimeout(300);

  // 재기 도구
  await p.evaluate(() => { App.designUI.select(null); App.ui.pickTool('dmeasure'); }); await p.waitForTimeout(300); await noToast(p);
  const m1 = await scr(p, 0, 573), m2 = await scr(p, 0, 0);
  await p.mouse.click(m1.x + 2, m1.y + 2); await p.waitForTimeout(250);
  const m3 = await scr(p, 448, 573);
  await p.mouse.move(m3.x - 30, m3.y + 40); await p.mouse.move(m3.x + 1, m3.y + 1); await p.waitForTimeout(250);
  await shot(p, '재기-첫-점을-누르고-움직이면-길이가-따라옴');
  await p.mouse.click(m3.x + 1, m3.y + 1); await p.waitForTimeout(300); await noToast(p);
  await shot(p, '재기-두-점-길이-가로-세로-남기기');
  await p.click('#dsQuick [data-dq="ms-keep"]'); await p.waitForTimeout(300);
  await p.mouse.click(m1.x + 2, m1.y - 2); await p.waitForTimeout(250); await p.mouse.click(m2.x + 2, m2.y - 2); await p.waitForTimeout(300);
  await p.click('#dsQuick [data-dq="ms-keep"]'); await p.waitForTimeout(300);
  const g1 = await scr(p, 900, 800), g2 = await scr(p, 900, -100);
  await p.mouse.click(g1.x - 2, g1.y + 2); await p.waitForTimeout(250); await p.mouse.click(g2.x - 2, g2.y - 2); await p.waitForTimeout(300);
  await p.click('#dsQuick [data-dq="ms-keep"]'); await p.waitForTimeout(300); await noToast(p);
  await shot(p, '남긴-치수는-파랗게-그림에-남음');
  const sheet = await p.evaluate(() => App.designOut.sheetCanvas(App.design.current()).canvas.toDataURL('image/jpeg', 0.9));
  fs.writeFileSync(path.join(OUT, `${num()}-설계도면-PDF-쪽에도-남긴-치수.jpg`), Buffer.from(sheet.split(',')[1], 'base64'));

  // 모양 그리기: 찍은 변마다 길이 · 앞서 찍은 점과 줄 맞춤
  await p.evaluate(() => App.ui.pickTool('dpen')); await p.waitForTimeout(300); await noToast(p);
  for (const [u, v] of [[500, 100], [800, 100], [800, 300]]) { const q = await scr(p, u, v); await p.mouse.click(q.x, q.y); await p.waitForTimeout(250); }
  const hv = await scr(p, 503, 290);
  await p.mouse.move(hv.x - 20, hv.y); await p.mouse.move(hv.x, hv.y); await p.waitForTimeout(250); await noToast(p);
  await shot(p, '모양-그리기-찍은-변마다-길이-첫-점과-줄-맞춤');
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  await p.evaluate(() => App.ui.pickTool('dselect')); await p.waitForTimeout(200);

  // 입체에서 모양 그리기
  await p.evaluate(() => { App.designUI.select(null); App.designUI.setView('iso'); }); await p.waitForTimeout(1500);
  await p.evaluate(() => App.ui.pickTool('dpen')); await p.waitForTimeout(400); await noToast(p);
  const f0 = await S3(p, [700, 18, 650]);
  await p.mouse.click(f0.x, f0.y); await p.waitForTimeout(300); await noToast(p);
  await shot(p, '입체-모양-도구-면을-누르면-청록-점선');
  for (const pt of [[300, 18, 450], [600, 18, 450], [600, 18, 700]]) { const q = await S3(p, pt); await p.mouse.click(q.x, q.y); await p.waitForTimeout(250); }
  const h3 = await S3(p, [302, 18, 690]);
  await p.mouse.move(h3.x - 15, h3.y); await p.mouse.move(h3.x, h3.y); await p.waitForTimeout(250); await noToast(p);
  await shot(p, '입체-그-면-위에-점을-찍어-그리기');
  const q4 = await S3(p, [300, 18, 700]); await p.mouse.click(q4.x, q4.y); await p.waitForTimeout(250);
  await p.click('#dsQuick [data-dq="pen-done"]'); await p.waitForTimeout(600); await noToast(p);
  await shot(p, '입체-완료하면-그-면-앞에-모양-판');

  /* 휴대폰 */
  const m = await open({ width: 412, height: 890 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  await m.evaluate(async () => { await App.modes.set('design', true); await App.projects.create('폰 정면판', 'design-blank'); }); await m.waitForTimeout(500);
  await setup(m, '정면판'); await m.waitForTimeout(600); await noToast(m);
  await shot(m, '휴대폰-모양-판-치수-변-길이-R');
  const a = await scr(m, 0, 0);
  await m.evaluate(([x, y]) => { const r = App.plan.canvas.getBoundingClientRect(); App.plan.view.zoomAt(x - r.left, y - r.top, 6); App.plan.requestRender(); }, [a.x, a.y]);
  await m.waitForTimeout(300);
  const a1 = await scr(m, 0, 0), b1 = await scr(m, 151, 0);
  await ptr(m, 'pointerdown', a1.x, a1.y);
  for (let i = 1; i <= 10; i++) { await ptr(m, 'pointermove', a1.x + ((b1.x - a1.x) * i) / 10, a1.y); await m.waitForTimeout(25); }
  await m.waitForTimeout(120); await noToast(m);
  await shot(m, '휴대폰-확대해서-꼭짓점-끌기-다른-꼭짓점과-수직');
  await ptr(m, 'pointerup', b1.x, b1.y); await m.waitForTimeout(700); await noToast(m);
  await shot(m, '휴대폰-손을-떼도-화면-그대로');
  await m.evaluate(() => { App.actions.undo(); App.plan.fitToContent(); }); await m.waitForTimeout(400); await noToast(m);
  await m.tap('#dsQuick [data-dq="edit"]'); await m.waitForTimeout(700);
  await m.evaluate(() => { const s = document.querySelector('#dsPart .ds-sec[data-sec="p-vtx"]'); if (s) { s.open = true; s.scrollIntoView({ block: 'start' }); } }); await m.waitForTimeout(300); await noToast(m);
  await shot(m, '휴대폰-꼭짓점-치수-표');
  await m.evaluate(() => App.ui.sheet.collapse()); await m.waitForTimeout(400);
  await m.evaluate(() => { App.designUI.select(null); App.ui.pickTool('dmeasure'); App.plan.fitToContent(); }); await m.waitForTimeout(400); await noToast(m);
  const c1 = await scr(m, -300, 800), c2 = await scr(m, 900, 800);
  await tap(m, { x: c1.x + 3, y: c1.y + 2 }); await tap(m, { x: c2.x - 2, y: c2.y + 3 }); await noToast(m);
  await shot(m, '휴대폰-재기-두-점을-누르면-길이');
  await m.evaluate(() => { App.ui.pickTool('dselect'); App.designUI.setView('iso'); }); await m.waitForTimeout(1500);
  await m.evaluate(() => App.ui.pickTool('dpen')); await m.waitForTimeout(400); await noToast(m);
  await tap3(m, await S3(m, [700, 18, 650])); await m.waitForTimeout(250);
  for (const pt of [[300, 18, 450], [600, 18, 450], [600, 18, 700], [300, 18, 700]]) { await tap3(m, await S3(m, pt)); await m.waitForTimeout(150); }
  await noToast(m);
  await shot(m, '휴대폰-입체에서-모양-그리기');
  await b.close();
  console.log(`${fs.readdirSync(OUT).length} images → ${OUT}${errs.length ? `\nERRORS ${errs.slice(0, 3).join(' | ')}` : ''}`);
})();
