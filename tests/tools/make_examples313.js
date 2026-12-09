// 3.13 예시 그림: 화살표·돌리기 점, 돌리기 창, 두 방향으로 돌린 판, 모양 그리기, 꼭짓점 R·곡선 변, 모양 21가지, 3D 돌리기, 휴대폰 화면
//   (cd www && python3 -m http.server 8765 --bind 127.0.0.1 &)  →  node tests/tools/make_examples313.js [결과 폴더]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.resolve(process.argv[2] || '.localtest/out/examples313');
const URL = process.env.HJDM_URL || 'http://127.0.0.1:8765/index.html';
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const open = async (vp, extra = {}) => { const c = await b.newContext({ viewport: vp, deviceScaleFactor: 2, ...extra }); await c.addInitScript(() => { try { localStorage.setItem('hjdm.foldHint', '1'); } catch (e) { /* */ } }); const p = await c.newPage(); p.on('pageerror', (e) => errs.push(String(e))); await p.goto(URL); await p.waitForTimeout(700); await p.evaluate(async () => { await App.projects.create('3.13 예시', 'design-blank'); }); await p.waitForTimeout(400); return p; };
  const free = (p, name, parts, sel, view = 'front') => p.evaluate(([nm, ps, s, v]) => { App.design.all().forEach((e) => App.designUI.remove(e)); App.designUI.add('free', null, nm); App.ui.pickTool('dselect'); const el = App.design.current(); App.doc.transact('예시', () => App.doc.update(el.id, { parts: ps })); App.designUI.select(s || null); App.designUI.setView(v); App.plan.fitToContent(); }, [name, parts, sel, view]);
  const H = (p) => p.evaluate(() => App.designUI.handles().map((h) => { const s = App.plan.view.toScreen(h.x, h.y), r = App.plan.canvas.getBoundingClientRect(); return { kind: h.kind, dir: h.dir, i: h.i, x: Math.round(r.left + s.x), y: Math.round(r.top + s.y) }; }));
  const xy = (p, x, z) => p.evaluate(([X, Z]) => { const el = App.design.current(), L = App.designDraw.layout(el), q = App.designDraw.paperOf(L, 'front', X, Z), s = App.plan.view.toScreen(q.x, q.y), r = App.plan.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [x, z]);
  const centre = (p, id) => p.evaluate((i) => { const el = App.design.current(), q = App.design.build(el).parts.find((x) => x.id === i), L = App.designDraw.layout(el), c = App.designDraw.paperOf(L, 'front', q.x + q.w / 2, q.z + q.h / 2), s = App.plan.view.toScreen(c.x, c.y), r = App.plan.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, id);
  const noToast = (p) => p.evaluate(() => { document.querySelectorAll('.toast').forEach((t) => t.classList.remove('is-show')); });
  const foot = (p, id) => p.evaluate((i) => { const x = document.querySelector(`#dialogFoot [data-id="${i}"]`); if (x) x.click(); }, id);
  const shot3d = async (p, name) => { await p.evaluate(() => { App.designUI.open3d(); }); await p.waitForTimeout(1000); await (await p.$('#ds3dCanvas')).screenshot({ path: path.join(OUT, name) }); await foot(p, 'close'); await p.waitForTimeout(250); };
  const shape = async (p, id, kind, a) => { await p.evaluate(([i]) => { App.designUI.select(i); App.designUI.shapePart(); }, [id]); await p.waitForTimeout(250); await p.evaluate((k) => document.querySelector(`#dsShape [data-v="${k}"]`).click(), kind); if (a != null) await p.fill('#dsShapeA', String(a)); await foot(p, 'ok'); await p.waitForTimeout(200); };
  let n = 0;
  const num = () => String(++n).padStart(2, '0');
  const shot = (p, label) => p.screenshot({ path: path.join(OUT, `${num()}-${label}.png`) });
  const BOX = [
    { id: 'l', s: 'box', n: '옆판', m: 'ply18', x: 0, y: 0, z: 0, w: 18, d: 350, h: 1200 },
    { id: 'r', s: 'box', n: '옆판', m: 'ply18', x: 782, y: 0, z: 0, w: 18, d: 350, h: 1200 },
    { id: 't', s: 'box', n: '천판', m: 'ply18', x: 18, y: 0, z: 1182, w: 764, d: 350, h: 18 },
    { id: 'b', s: 'box', n: '지판', m: 'ply18', x: 18, y: 0, z: 0, w: 764, d: 350, h: 18 },
    { id: 'sh', s: 'box', n: '선반', m: 'ply18', x: 18, y: 0, z: 600, w: 764, d: 350, h: 18 },
  ];

  /* PC */
  const p = await open({ width: 1280, height: 820 });
  await free(p, '화살표와 돌리기', BOX, 'sh'); await p.waitForTimeout(400); await noToast(p);
  await shot(p, '고른-판-화살표-4개와-돌리기-점');
  const t = (await H(p)).find((h) => h.kind === 'turn'), c = await centre(p, 'sh');
  const ang = Math.atan2(-(t.y - c.y), t.x - c.x), rr = Math.hypot(t.x - c.x, t.y - c.y), a2 = ang + (21 * Math.PI) / 180;
  await p.mouse.move(t.x, t.y); await p.mouse.down(); await p.mouse.move(c.x + rr * Math.cos(ang + 0.15), c.y - rr * Math.sin(ang + 0.15), { steps: 4 }); await p.mouse.move(c.x + rr * Math.cos(a2), c.y - rr * Math.sin(a2), { steps: 4 }); await p.waitForTimeout(150);
  await shot(p, '돌리기-점을-끄는-중-기울기-20도');
  await p.mouse.up(); await p.waitForTimeout(300); await noToast(p);
  await shot(p, '기운-선반-판을-따라-늘이는-점');
  await p.evaluate(() => { App.designUI.tiltPart(); }); await p.waitForTimeout(350);
  await shot(p, '돌리기-창-각도-뒤집기-곧게');
  await foot(p, 'cancel'); await p.waitForTimeout(200);
  // 두 방향으로 돌린 진열판 (받침 위에 앞으로 숙이고 옆으로 튼 판)
  await free(p, '비스듬한 진열판', [
    { id: 'base', s: 'box', n: '받침', m: 'ply18', x: 0, y: 0, z: 0, w: 900, d: 400, h: 400 },
    { id: 'pn', s: 'box', n: '진열판', m: 'ply18', x: 100, y: 60, z: 520, w: 700, d: 18, h: 500 },
  ], 'pn'); await p.waitForTimeout(300);
  await p.evaluate(() => { const el = App.design.current(), q = el.parts.find((x) => x.id === 'pn'); const base = { ...q, rm: undefined }; let nx = App.design.rotateBy(base, 'x', -25); let q2 = { ...base, ...nx }; nx = App.design.rotateBy(q2, 'z', 20); q2 = { ...q2, ...nx }; App.doc.transact('예시', () => App.doc.update(el.id, { parts: el.parts.map((x) => (x.id === 'pn' ? q2 : x)) })); App.designUI.select('pn'); App.plan.fitToContent(); }); await p.waitForTimeout(400); await noToast(p);
  let k = num();
  await p.screenshot({ path: path.join(OUT, `${k}-두-방향으로-돌린-진열판-도면.png`) });
  await shot3d(p, `${k}-두-방향으로-돌린-진열판-3D.png`);
  await p.evaluate(() => { App.designUI.select('pn'); App.designUI.setView('iso'); }); await p.waitForTimeout(1000); await noToast(p);
  await shot(p, '입체에서-돌리기-점');
  await p.evaluate(() => { App.designUI.setView('front'); App.plan.fitToContent(); }); await p.waitForTimeout(300);
  // 모양 그리기
  await free(p, '모양 그리기', [{ id: 'bk', s: 'box', n: '뒤판', m: 'ply18', x: 0, y: 0, z: 0, w: 1400, d: 18, h: 1000 }], null); await p.waitForTimeout(300);
  await p.evaluate(() => App.ui.pickTool('dpen')); await p.waitForTimeout(200);
  for (const [u, v] of [[200, 150], [1000, 150], [1250, 500], [1000, 850]]) { const pt = await xy(p, u, v); await p.mouse.click(pt.x, pt.y); await p.waitForTimeout(380); }
  const hv = await xy(p, 300, 850); await p.mouse.move(hv.x, hv.y); await p.waitForTimeout(200); await noToast(p);
  await shot(p, '모양-그리기-꼭짓점을-찍는-중');
  const p5 = await xy(p, 200, 850); await p.mouse.click(p5.x, p5.y); await p.waitForTimeout(380);
  const p1 = await xy(p, 200, 150); await p.mouse.click(p1.x, p1.y); await p.waitForTimeout(400);
  const id = await p.evaluate(() => App.designUI.selected());
  let hs = await H(p);
  const v2 = hs.find((h) => h.kind === 'vtx' && h.i === 2); await p.mouse.click(v2.x, v2.y); await p.waitForTimeout(250);
  for (let j = 0; j < 5; j++) { await p.evaluate(() => document.querySelector('#dsQuick [data-dq="vr"][data-d="1"]').click()); await p.waitForTimeout(100); }
  hs = await H(p);
  const e3 = hs.find((h) => h.kind === 'mid' && h.i === 3); await p.mouse.click(e3.x, e3.y); await p.waitForTimeout(250);
  await p.evaluate(() => document.querySelector('#dsQuick [data-dq="ebend"]').click()); await p.waitForTimeout(300); await noToast(p);
  await shot(p, '꼭짓점-둥글게-변을-곡선으로');
  k = num();
  await p.evaluate((i) => App.designUI.select(i), id); await p.waitForTimeout(200);
  await shot3d(p, `${k}-그린-모양-판-3D.png`);
  // 모양 창과 모양 모음
  await free(p, '모양 모음', [], null); await p.waitForTimeout(200);
  const kinds = [['star', 50], ['heart'], ['arrow'], ['arch'], ['cross', 200], ['rrect', 100], ['tee', 200], ['ushape', 150], ['arrow2'], ['chev'], ['diamond'], ['oct']];
  const parts = kinds.map((_, i) => ({ id: `s${i}`, s: 'box', n: `판 ${i + 1}`, m: 'ply18', x: (i % 4) * 750, y: 0, z: (2 - Math.floor(i / 4)) * 650, w: 600, d: 18, h: 500 }));
  await free(p, '모양 모음', parts, 's0'); await p.waitForTimeout(300);
  await p.evaluate(() => { App.designUI.select('s0'); App.designUI.shapePart(); }); await p.waitForTimeout(350);
  await shot(p, '모양-창-그림-21가지');
  await foot(p, 'cancel'); await p.waitForTimeout(200);
  for (let i = 0; i < kinds.length; i++) await shape(p, `s${i}`, kinds[i][0], kinds[i][1]);
  await p.evaluate(() => { App.designUI.select(null); App.plan.fitToContent(); }); await p.waitForTimeout(300); await noToast(p);
  k = num();
  await p.screenshot({ path: path.join(OUT, `${k}-모양-모음-도면.png`) });
  await shot3d(p, `${k}-모양-모음-3D.png`);

  /* 휴대폰 */
  const m = await open({ width: 360, height: 780 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  await free(m, '폰', BOX, 'sh'); await m.waitForTimeout(500); await noToast(m);
  await shot(m, '휴대폰-화살표와-돌리기-점');
  const mt = (await H(m)).find((h) => h.kind === 'turn'); await m.touchscreen.tap(mt.x, mt.y); await m.waitForTimeout(400);
  await shot(m, '휴대폰-돌리기-창');
  await m.evaluate(() => document.querySelector('#dsTiltCh [data-deg="15"]').click()); await foot(m, 'ok'); await m.waitForTimeout(300);
  await m.evaluate(() => App.ui.pickTool('dpen')); await m.waitForTimeout(250);
  for (const [u, v] of [[150, 750], [650, 750], [650, 1050]]) { const pt = await xy(m, u, v); await m.touchscreen.tap(pt.x, pt.y); await m.waitForTimeout(450); }
  await noToast(m);
  await shot(m, '휴대폰-모양-그리기');
  await m.evaluate(() => document.querySelector('#dsQuick [data-dq="pen-done"]').click()); await m.waitForTimeout(400);
  const mv = (await H(m)).find((h) => h.kind === 'vtx' && h.i === 1); await m.touchscreen.tap(mv.x, mv.y); await m.waitForTimeout(400);
  for (let j = 0; j < 3; j++) { await m.evaluate(() => document.querySelector('#dsQuick [data-dq="vr"][data-d="1"]').click()); await m.waitForTimeout(100); }
  await noToast(m);
  await shot(m, '휴대폰-꼭짓점-막대');
  await m.evaluate(() => { App.designUI.select('t'); App.designUI.shapePart(); }); await m.waitForTimeout(400);
  await shot(m, '휴대폰-모양-창');
  await b.close();
  console.log(`${fs.readdirSync(OUT).length} images → ${OUT}${errs.length ? `\nERRORS ${errs.slice(0, 3).join(' | ')}` : ''}`);
})();
