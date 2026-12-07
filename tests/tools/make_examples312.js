// 3.12 예시 그림: 띄운 하부장·벽난로·세로 조명, 틀만 보기(틀 도면), 아치 책장·계단형 책장·A자 선반·ㄱ자 책상, 휴대폰 화면
//   (cd www && python3 -m http.server 8765 --bind 127.0.0.1 &)  →  node tests/tools/make_examples312.js [결과 폴더]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.resolve(process.argv[2] || '.localtest/out/examples312');
const URL = process.env.HJDM_URL || 'http://127.0.0.1:8765/index.html';
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const open = async (vp, extra = {}) => { const c = await b.newContext({ viewport: vp, deviceScaleFactor: 2, ...extra }); await c.addInitScript(() => { try { localStorage.setItem('hjdm.foldHint', '1'); } catch (e) { /* */ } }); const p = await c.newPage(); p.on('pageerror', (e) => errs.push(String(e))); await p.goto(URL); await p.waitForTimeout(700); await p.evaluate(async () => { await App.projects.create('3.12 예시', 'design-blank'); }); await p.waitForTimeout(400); return p; };
  const add = (p, kind, i, view = 'front') => p.evaluate(([k, idx, v]) => { App.current.designFrame = false; App.design.all().forEach((e) => App.designUI.remove(e)); const K = App.design.KINDS[k], pr = K.presets[idx]; App.designUI.add(k, pr[1], pr[0].replace(/\s*\(.*$/, '')); App.designUI.setView(v); App.plan.fitToContent(); }, [kind, i, view]);
  const xy = (p, x, z) => p.evaluate(([X, Z]) => { const el = App.design.current(), L = App.designDraw.layout(el), q = App.designDraw.paperOf(L, 'front', X, Z), s = App.plan.view.toScreen(q.x, q.y), r = App.plan.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [x, z]);
  const noToast = (p) => p.evaluate(() => { document.querySelectorAll('.toast').forEach((t) => t.remove()); });
  const frame = (p, on) => p.evaluate((v) => { if ((App.current.designFrame === true) !== v) document.getElementById('btnDsFrame').click(); }, on);
  const shot3d = async (p, name) => { await p.evaluate(() => { App.designUI.open3d(); }); await p.waitForTimeout(1000); await (await p.$('#ds3dCanvas')).screenshot({ path: path.join(OUT, name) }); await p.evaluate(() => { document.querySelector('#dialogFoot [data-id="close"]').click(); }); await p.waitForTimeout(250); };
  const page = async (p, kind, name) => fs.writeFileSync(path.join(OUT, name), Buffer.from((await p.evaluate((k) => App.designOut.pagesOf([App.design.current()]).find((x) => x.kind === k).canvas.toDataURL('image/jpeg', 0.88), kind)).split(',')[1], 'base64'));
  let n = 0;
  const num = () => String(++n).padStart(2, '0');
  const shot = (p, label) => p.screenshot({ path: path.join(OUT, `${num()}-${label}.png`) });

  /* PC */
  const p = await open({ width: 1280, height: 820 });
  await p.evaluate(() => { App.designUI.newDialog(); }); await p.waitForTimeout(350);
  await shot(p, '새-설계-창');
  await p.evaluate(() => { document.querySelector('#dialogFoot [data-id="cancel"], #dialogFoot [data-id="close"]').click(); }); await p.waitForTimeout(250);
  await add(p, 'artwall', 9); await p.waitForTimeout(500);
  let k = num();
  await p.screenshot({ path: path.join(OUT, `${k}-아트월-띄운-하부장-도면.png`) });
  await shot3d(p, `${k}-아트월-띄운-하부장-3D.png`);
  let a = await xy(p, 1800, 420); await p.mouse.click(a.x, a.y); await p.waitForTimeout(350); await noToast(p);
  await shot(p, '하부장을-골라-문짝수-옮기기');
  await p.evaluate(() => document.querySelector('#dsQuick [data-dq="x-odims"]').click()); await p.waitForTimeout(350);
  await shot(p, '하부장-치수-창');
  await p.evaluate(() => document.querySelector('#dialogFoot [data-id="cancel"]').click()); await p.waitForTimeout(250);
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  await frame(p, true); await p.waitForTimeout(500);
  await shot(p, '틀만-보기-하부장-벽');
  await page(p, 'frame', `${num()}-설계도면PDF-틀도면-쪽-하부장-벽.jpg`);
  await frame(p, false);
  await add(p, 'artwall', 10); await p.waitForTimeout(500);
  k = num();
  await p.screenshot({ path: path.join(OUT, `${k}-벽난로-아트월-세로조명-도면.png`) });
  await shot3d(p, `${k}-벽난로-아트월-세로조명-3D.png`);
  a = await xy(p, 450, 2200); await p.mouse.click(a.x, a.y); await p.waitForTimeout(300); await noToast(p);
  await p.evaluate(() => document.querySelector('#dsQuick [data-dq="x-dims"]').click()); await p.waitForTimeout(350);
  await shot(p, '구역-치수-창-경계-조명');
  await p.evaluate(() => document.querySelector('#dialogFoot [data-id="cancel"]').click()); await p.waitForTimeout(250);
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  await frame(p, true); await p.waitForTimeout(500);
  await shot(p, '틀만-보기-벽난로-벽');
  await page(p, 'frame', `${num()}-설계도면PDF-틀도면-쪽-벽난로-벽.jpg`);
  await frame(p, false);
  await add(p, 'artwall', 7); await p.waitForTimeout(400);
  await frame(p, true); await p.waitForTimeout(500);
  await shot(p, '틀만-보기-아치-통로-니치-벽');
  await frame(p, false);
  await add(p, 'gate', 1); await p.waitForTimeout(400);
  await frame(p, true); await p.waitForTimeout(500);
  await shot(p, '틀만-보기-게이트');
  await frame(p, false);
  for (const [kind, i, label, view] of [['archcase', 0, '아치-책장', 'all'], ['archcase', 2, '낮은-아치-수납장', 'front'], ['stairshelf', 0, '계단형-책장', 'all'], ['stairshelf', 2, '계단형-책장-왼쪽이-높게', 'front'], ['ashelf', 0, 'A자-선반', 'side'], ['ashelf', 2, 'A자-진열대-각파이프', 'all'], ['table', 12, 'ㄱ자-책상', 'top']]) {
    await add(p, kind, i, view); await p.waitForTimeout(450);
    k = num();
    await p.screenshot({ path: path.join(OUT, `${k}-${label}-도면.png`) });
    await shot3d(p, `${k}-${label}-3D.png`);
  }
  for (const [kind, i, label] of [['archcase', 0, '아치-책장'], ['ashelf', 0, 'A자-선반'], ['table', 12, 'ㄱ자-책상']]) {
    await add(p, kind, i, 'asm'); await p.waitForTimeout(500);
    await shot(p, `조립도-${label}`);
  }
  /* 휴대폰 */
  const m = await open({ width: 360, height: 780 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  await add(m, 'artwall', 9); await m.waitForTimeout(600);
  await m.tap('#dsQuick [data-dq="add-open"]'); await m.waitForTimeout(300);
  await shot(m, '휴대폰-넣기-줄-밀어서');
  await m.tap('#dsQuick [data-dq="add-close"]'); await m.waitForTimeout(250);
  a = await xy(m, 1800, 420); await m.touchscreen.tap(a.x, a.y); await m.waitForTimeout(400); await noToast(m);
  await shot(m, '휴대폰-하부장-고름');
  await m.evaluate(() => document.querySelector('#dsQuick [data-dq="x-odims"]').click()); await m.waitForTimeout(400);
  await shot(m, '휴대폰-하부장-치수-창');
  await m.evaluate(() => document.querySelector('#dialogFoot [data-id="cancel"]').click()); await m.waitForTimeout(250);
  await m.touchscreen.tap(a.x, a.y); await m.waitForTimeout(300);
  await frame(m, true); await m.waitForTimeout(500); await noToast(m);
  await shot(m, '휴대폰-틀만-보기');
  await frame(m, false);
  await add(m, 'archcase', 0); await m.waitForTimeout(600);
  await shot(m, '휴대폰-아치-책장');
  await add(m, 'stairshelf', 0); await m.waitForTimeout(600);
  await shot(m, '휴대폰-계단형-책장');
  await b.close();
  console.log(`${fs.readdirSync(OUT).length} images → ${OUT}${errs.length ? `\nERRORS ${errs.slice(0, 3).join(' | ')}` : ''}`);
})();
