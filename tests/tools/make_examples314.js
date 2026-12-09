// 3.14 예시 그림: 모드마다 따로인 새 도면 창·도면 목록, 설계 속성 서랍, 부재 ‘편집’ 칸, 3D 크기·옮기기·돌리기 손잡이, 휴대폰 화면
//   (cd www && python3 -m http.server 8765 --bind 127.0.0.1 &)  →  node tests/tools/make_examples314.js [결과 폴더]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.resolve(process.argv[2] || '.localtest/out/examples314');
const URL = process.env.HJDM_URL || 'http://127.0.0.1:8765/index.html';
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const open = async (vp, extra = {}) => { const c = await b.newContext({ viewport: vp, deviceScaleFactor: 2, ...extra }); await c.addInitScript(() => { try { localStorage.setItem('hjdm.foldHint', '1'); } catch (e) { /* */ } }); const p = await c.newPage(); p.on('pageerror', (e) => errs.push(String(e))); await p.goto(URL); await p.waitForTimeout(900); return p; };
  const noToast = (p) => p.evaluate(() => { document.querySelectorAll('#toast, #toolHint, .toast').forEach((t) => t.classList.remove('is-show')); });
  const foot = (p, id) => p.evaluate((i) => { const x = document.querySelector(`#dialogFoot [data-id="${i}"]`); if (x) x.click(); }, id);
  const H3 = (p) => p.evaluate(() => { const r = document.getElementById('ds3dView').getBoundingClientRect(); return App.design3d.handles().map((h) => ({ kind: h.kind, k: h.k, x: Math.round(r.left + h.x), y: Math.round(r.top + h.y) })); });
  const centre3 = (p, id) => p.evaluate((i) => { const q = App.design.current().parts.find((x) => x.id === i); return App.design3d.screenOf([q.x + q.w / 2, q.y + q.d / 2, q.z + q.h / 2]); }, id);
  const BOX = [
    { id: 'l', s: 'box', n: '옆판', m: 'ply18', x: 0, y: 0, z: 0, w: 18, d: 350, h: 1200 },
    { id: 'r', s: 'box', n: '옆판', m: 'ply18', x: 782, y: 0, z: 0, w: 18, d: 350, h: 1200 },
    { id: 't', s: 'box', n: '천판', m: 'ply18', x: 18, y: 0, z: 1182, w: 764, d: 350, h: 18 },
    { id: 'b', s: 'box', n: '지판', m: 'ply18', x: 18, y: 0, z: 0, w: 764, d: 350, h: 18 },
    { id: 'sh', s: 'box', n: '선반', m: 'ply18', x: 18, y: 0, z: 600, w: 764, d: 350, h: 18 },
  ];
  const free = (p, name) => p.evaluate(([nm, ps]) => { App.designUI.add('free', null, nm); App.ui.pickTool('dselect'); const el = App.design.current(); App.doc.transact('예시', () => App.doc.update(el.id, { parts: ps })); App.designUI.select('sh'); App.designUI.setView('front'); App.plan.fitToContent(); }, [name, BOX]);
  let n = 0;
  const num = () => String(++n).padStart(2, '0');
  const shot = (p, label) => p.screenshot({ path: path.join(OUT, `${num()}-${label}.png`) });

  /* PC */
  const p = await open({ width: 1280, height: 820 });
  // 모드마다 도면 몇 개씩
  await p.evaluate(async () => {
    await App.modes.set('interior', true); await App.projects.create('우리집 거실', 'room');
    await App.modes.set('event', true); await App.projects.create('가을 축제', 'festival');
    await App.modes.set('design', true); await App.projects.create('거실 책장', 'design-shape'); await App.projects.create('주방 하부장', 'design-cabinet');
  });
  await p.waitForTimeout(800); await noToast(p);
  await p.evaluate(() => { App.projects.newDialog(); }); await p.waitForTimeout(400); // 창이 닫힐 때까지 기다리는 약속은 돌려받지 않음
  await shot(p, '새-도면-창-설계-모드는-설계만');
  await foot(p, 'cancel'); await p.waitForTimeout(200);
  await p.evaluate(async () => { await App.modes.set('interior', true); App.projects.newDialog(); }); await p.waitForTimeout(500);
  await shot(p, '새-도면-창-인테리어-모드는-인테리어만');
  await foot(p, 'cancel'); await p.waitForTimeout(200);
  await p.evaluate(async () => { await App.modes.set('design', true); App.projects.listDialog(); }); await p.waitForTimeout(500);
  await shot(p, '도면-목록-지금-모드만-다른-모드는-한-줄로');
  await foot(p, 'close'); await p.waitForTimeout(200);

  // 설계 속성 서랍 (주방 하부장)
  await p.evaluate(() => { App.designUI.select(null); App.designUI.setView('front'); App.plan.fitToContent(); }); await p.waitForTimeout(600); await noToast(p);
  await shot(p, '설계-속성-서랍-3D-보기-맨-위');
  await p.evaluate(() => { document.querySelectorAll('#pane-props .ds-sec').forEach((d) => { d.open = false; }); document.getElementById('pane-props').scrollTop = 0; }); await p.waitForTimeout(300);
  await (await p.$('#panel')).screenshot({ path: path.join(OUT, `${num()}-서랍을-닫으면-머리에-지금-값.png`) });
  await p.evaluate(() => { ['size', 'build'].forEach((k) => { const d = document.querySelector(`#pane-props .ds-sec[data-sec="${k}"]`); if (d) d.open = true; }); }); await p.waitForTimeout(200);

  // 값으로 만든 부재 (문짝) → 편집
  await p.evaluate(() => { const el = App.design.current(); App.designUI.select(App.design.build(el).parts.find((q) => /문/.test(q.n)).id); }); await p.waitForTimeout(500); await noToast(p);
  await shot(p, '문짝을-고르면-편집-단추-문짝에-해당하는-값');
  await p.evaluate(() => { const el = App.design.current(); App.designUI.select(App.design.build(el).parts.find((q) => /선반/.test(q.n)).id); }); await p.waitForTimeout(400);
  await p.click('#dsQuick [data-dq="edit"]'); await p.waitForTimeout(500); await noToast(p);
  await shot(p, '선반을-고르면-선반에-해당하는-값');
  await p.click('#dsPart [data-act="ds-part-back"]'); await p.waitForTimeout(300);

  // 직접 그린 판 → 편집
  await p.evaluate(async () => { await App.projects.create('내 책장', 'design-blank'); }); await p.waitForTimeout(500);
  await free(p, '내 책장'); await p.waitForTimeout(500); await noToast(p);
  await p.click('#dsQuick [data-dq="edit"]'); await p.waitForTimeout(500);
  await p.evaluate(() => { const d = document.querySelector('#dsPart .ds-sec[data-sec="p-rot"]'); if (d) d.open = true; }); await p.waitForTimeout(200); await noToast(p);
  await shot(p, '직접-그린-선반-편집-크기-자리-돌리기');

  // 3D 손잡이: 크기 · 옮기기 · 돌리기
  await p.evaluate(() => { App.designUI.select('sh'); App.designUI.setView('iso'); }); await p.waitForTimeout(1400); await noToast(p);
  await shot(p, '입체-왼쪽-단추-크기-손잡이');
  await p.click('.ds-gz [data-gz="move"]'); await p.waitForTimeout(500); await noToast(p);
  await shot(p, '입체-옮기기-X빨강-Y초록-Z파랑-화살표');
  let h = (await H3(p)).find((x) => x.kind === 'axis' && x.k === 2);
  await p.mouse.move(h.x, h.y); await p.mouse.down();
  for (let i = 1; i <= 8; i++) { await p.mouse.move(h.x, h.y - i * 10); await p.waitForTimeout(30); }
  await p.waitForTimeout(150);
  await shot(p, '입체-Z-화살표를-끌어-올리는-중');
  await p.mouse.up(); await p.waitForTimeout(300);
  await p.evaluate(() => App.actions.undo()); await p.waitForTimeout(300);
  await p.click('.ds-gz [data-gz="turn"]'); await p.waitForTimeout(500); await noToast(p);
  await shot(p, '입체-돌리기-X-Y-Z-고리');
  h = (await H3(p)).find((x) => x.kind === 'ring' && x.k === 2);
  const c = await centre3(p, 'sh'), a0 = Math.atan2(h.y - c.y, h.x - c.x), rr = Math.hypot(h.x - c.x, h.y - c.y);
  await p.mouse.move(h.x, h.y); await p.mouse.down();
  for (let i = 1; i <= 10; i++) { const a = a0 + (i / 10) * 0.6; await p.mouse.move(c.x + rr * Math.cos(a), c.y + rr * Math.sin(a)); await p.waitForTimeout(30); }
  await p.waitForTimeout(150);
  await shot(p, '입체-Z-고리를-끌어-돌리는-중');
  await p.mouse.up(); await p.waitForTimeout(400); await noToast(p);
  await shot(p, '입체-돌린-선반');
  await p.evaluate(() => { App.actions.undo(); App.design3d.gizmo('size'); App.designUI.setView('front'); }); await p.waitForTimeout(300);

  /* 휴대폰 */
  const m = await open({ width: 360, height: 780 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  await m.evaluate(async () => { await App.modes.set('design', true); await App.projects.create('하부장', 'design-cabinet'); }); await m.waitForTimeout(700);
  await m.evaluate(() => { App.ui.sheet.collapse(); App.designUI.select(null); App.plan.fitToContent(); }); await m.waitForTimeout(500); await noToast(m);
  await shot(m, '휴대폰-설계-오른쪽-아래-3D-단추');
  await m.evaluate(() => { if (App.ui.sheet && App.ui.sheet.open) App.ui.sheet.open('props'); else document.getElementById('tab-props').click(); }); await m.waitForTimeout(600);
  await noToast(m);
  await shot(m, '휴대폰-속성-서랍');
  await m.evaluate(async () => { App.ui.sheet.collapse(); await App.projects.create('폰 책장', 'design-blank'); }); await m.waitForTimeout(500);
  await free(m, '폰 책장'); await m.waitForTimeout(400);
  await m.evaluate(() => App.ui.sheet.collapse()); await m.waitForTimeout(400); await noToast(m);
  await shot(m, '휴대폰-부재를-고르면-편집-단추');
  await m.tap('#dsQuick [data-dq="edit"]'); await m.waitForTimeout(600); await noToast(m);
  await shot(m, '휴대폰-부재-편집-칸');
  await m.evaluate(() => App.ui.sheet.collapse()); await m.waitForTimeout(400);
  await m.evaluate(() => { App.designUI.select('sh'); App.designUI.setView('iso'); }); await m.waitForTimeout(1500); await noToast(m);
  await m.tap('.ds-gz [data-gz="move"]'); await m.waitForTimeout(500); await noToast(m);
  await shot(m, '휴대폰-입체-옮기기-화살표');
  await m.tap('.ds-gz [data-gz="turn"]'); await m.waitForTimeout(500); await noToast(m);
  await shot(m, '휴대폰-입체-돌리기-고리');
  await b.close();
  console.log(`${fs.readdirSync(OUT).length} images → ${OUT}${errs.length ? `\nERRORS ${errs.slice(0, 3).join(' | ')}` : ''}`);
})();
