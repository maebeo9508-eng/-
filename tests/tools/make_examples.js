// 3.10 예시 그림: 아트월·게이트·모양 가구(정면도·3D), 자유 설계의 기울이기·모양, 휴대폰 화면
//   (cd www && python3 -m http.server 8765 --bind 127.0.0.1 &)  →  node tests/tools/make_examples.js [결과 폴더]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.resolve(process.argv[2] || '.localtest/out/examples310');
const URL = process.env.HJDM_URL || 'http://127.0.0.1:8765/index.html';
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const open = async (vp, extra = {}) => { const c = await b.newContext({ viewport: vp, deviceScaleFactor: 2, ...extra }); await c.addInitScript(() => { try { localStorage.setItem('hjdm.foldHint', '1'); } catch (e) { /* */ } }); const p = await c.newPage(); p.on('pageerror', (e) => errs.push(String(e))); await p.goto(URL); await p.waitForTimeout(700); await p.evaluate(async () => { await App.projects.create('예시', 'design-blank'); }); await p.waitForTimeout(400); return p; };
  const add = (p, kind, i, view = 'front') => p.evaluate(([k, idx, v]) => { App.design.all().forEach((e) => App.designUI.remove(e)); const K = App.design.KINDS[k], pr = K.presets[idx]; App.designUI.add(k, pr[1], pr[0].replace(/\s*\(.*$/, '')); App.designUI.setView(v); App.plan.fitToContent(); }, [kind, i, view]);
  const shot3d = async (p, name) => { await p.evaluate(() => { App.designUI.open3d(); }); await p.waitForTimeout(1100); await (await p.$('#ds3dCanvas')).screenshot({ path: path.join(OUT, name) }); await p.evaluate(() => { document.querySelector('#dialogFoot [data-id="close"]').click(); }); await p.waitForTimeout(250); };
  // PC
  const p = await open({ width: 1280, height: 820 });
  let n = 0;
  const num = () => String(++n).padStart(2, '0');
  for (const [kind, i, label] of [['artwall', 0, '아트월-템바보드-TV매립-간접조명'], ['artwall', 1, '아트월-웨인스코팅-브릭타일'], ['artwall', 2, '아트월-육각타일-흩어지는-가장자리'], ['artwall', 3, '아트월-아치니치-선반'], ['artwall', 4, '아트월-루바-무지주선반'], ['artwall', 5, '아트월-세로루버-사선패널'], ['artwall', 7, '아트월-아치통로-수납니치'], ['gate', 1, '게이트-카운터']]) {
    await add(p, kind, i); await p.waitForTimeout(450);
    const k = num();
    await p.screenshot({ path: path.join(OUT, `${k}-${label}-도면.png`) });
    await shot3d(p, `${k}-${label}-3D.png`);
  }
  // 집계: 마감재
  await add(p, 'artwall', 1); await p.waitForTimeout(300);
  await p.click('#tab-summary'); await p.waitForTimeout(300);
  await p.evaluate(() => { const pane = document.getElementById('pane-summary'), t = [...pane.querySelectorAll('.sum-title')].find((e) => /^마감재/.test(e.textContent)); if (t) pane.scrollTop += t.getBoundingClientRect().top - pane.getBoundingClientRect().top - 110; }); await p.waitForTimeout(200); // 붙박이 머리줄(부재표·설계도면·CSV) 아래로 제목이 보이게
  await p.screenshot({ path: path.join(OUT, `${num()}-집계-마감재-수량.png`) });
  await p.click('#tab-props'); await p.waitForTimeout(150);
  for (const [kind, i, label] of [['treeshelf', 1, '나무모양-책장'], ['hexshelf', 0, '벌집-선반'], ['ladder', 0, '사다리-선반'], ['seat', 0, '스툴-벌어진-테이퍼-다리'], ['seat', 4, '의자-기운-등받이'], ['table', 4, '원형-테이블-십자받침'], ['table', 5, '식탁-벌어진-다리'], ['table', 6, '육각-테이블'], ['table', 7, 'X자-다리-식탁'], ['counter', 3, '둥근모서리-안내데스크-LED']]) {
    await add(p, kind, i); await p.waitForTimeout(350);
    const k = num();
    await p.screenshot({ path: path.join(OUT, `${k}-${label}-도면.png`) });
    await shot3d(p, `${k}-${label}-3D.png`);
  }
  // 자유 설계: 기울이기·모양·꼭짓점
  await p.evaluate(() => { App.design.all().forEach((e) => App.designUI.remove(e)); App.designUI.add('free', null, '직접 만들기'); App.ui.pickTool('dselect'); const el = App.design.current(); App.doc.transact('예시', () => App.doc.update(el.id, { parts: [
    { id: 'l', s: 'box', n: '옆판', m: 'gls18', x: 0, y: 0, z: 0, w: 18, d: 300, h: 1200 }, { id: 'r', s: 'box', n: '옆판', m: 'gls18', x: 882, y: 0, z: 0, w: 18, d: 300, h: 1200 },
    { id: 'b', s: 'box', n: '지판', m: 'gls18', x: 18, y: 0, z: 0, w: 864, d: 300, h: 18 }, { id: 't', s: 'box', n: '천판', m: 'gls18', x: 18, y: 0, z: 1182, w: 864, d: 300, h: 18 },
    { id: 's1', s: 'box', n: '사선 선반', m: 'gls18', x: 60, y: 0, z: 300, w: 780, d: 300, h: 18, ra: 'y', rd: 20 }, { id: 's2', s: 'box', n: '사선 선반', m: 'gls18', x: 60, y: 0, z: 760, w: 780, d: 300, h: 18, ra: 'y', rd: -20 },
  ] })); App.designUI.select('s1'); App.plan.fitToContent(); }); await p.waitForTimeout(400);
  await p.screenshot({ path: path.join(OUT, `${num()}-자유설계-기울인-선반-돌리기점.png`) });
  await p.evaluate(() => { App.designUI.tiltPart(); }); await p.waitForTimeout(300);
  await p.screenshot({ path: path.join(OUT, `${num()}-자유설계-기울이기-창.png`) });
  await p.evaluate(() => { document.querySelector('#dialogFoot [data-id="cancel"]').click(); }); await p.waitForTimeout(200);
  await p.evaluate(() => { App.designUI.select('l'); App.designUI.shapePart(); }); await p.waitForTimeout(300);
  await p.screenshot({ path: path.join(OUT, `${num()}-자유설계-모양-창.png`) });
  await p.click('#dsShape [data-v="slope"]'); await p.fill('#dsShapeA', '120'); await p.click('#dialogFoot [data-id="ok"]'); await p.waitForTimeout(300);
  await p.evaluate(() => { App.designUI.setView('side'); App.plan.fitToContent(); }); await p.waitForTimeout(300);
  await p.screenshot({ path: path.join(OUT, `${num()}-자유설계-측면도-꼭짓점-끌기.png`) });
  await p.evaluate(() => { App.designUI.select(null); }); await shot3d(p, `${num()}-자유설계-3D.png`);
  // 휴대폰
  const m = await open({ width: 360, height: 780 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  await m.evaluate(() => { App.designUI.newDialog(); }); await m.waitForTimeout(350);
  await m.screenshot({ path: path.join(OUT, `${num()}-휴대폰-새설계-창.png`) });
  await m.evaluate(() => { document.querySelector('.ds-new [data-kind="artwall"][data-preset="0"]').click(); }); await m.waitForTimeout(600);
  await m.screenshot({ path: path.join(OUT, `${num()}-휴대폰-아트월.png`) });
  await m.evaluate(() => { document.getElementById('btnSheet').click(); }); await m.waitForTimeout(500);
  await m.screenshot({ path: path.join(OUT, `${num()}-휴대폰-구역-마감-고르기.png`) });
  await m.evaluate(() => { document.getElementById('sheetClose').click(); }); await m.waitForTimeout(300);
  await m.evaluate(() => { App.designUI.add('free', null, '직접'); App.ui.pickTool('dselect'); const el = App.design.current(); App.doc.transact('예시', () => App.doc.update(el.id, { parts: [{ id: 'a', s: 'box', n: '옆판', m: 'gls18', x: 0, y: 0, z: 0, w: 18, d: 250, h: 800 }, { id: 'c', s: 'box', n: '선반', m: 'gls18', x: 18, y: 0, z: 350, w: 560, d: 250, h: 18, ra: 'y', rd: 15 }] })); App.designUI.select('c'); App.plan.fitToContent(); }); await m.waitForTimeout(400);
  await m.tap('#dsQuick [data-dq="more"]'); await m.waitForTimeout(350);
  await m.screenshot({ path: path.join(OUT, `${num()}-휴대폰-더보기-모양-기울기.png`) });
  await m.tap('#dsQuick [data-dq="shape"]'); await m.waitForTimeout(350);
  await m.screenshot({ path: path.join(OUT, `${num()}-휴대폰-모양-고르기.png`) });
  await b.close();
  console.log(`${fs.readdirSync(OUT).length} images → ${OUT}${errs.length ? `\nERRORS ${errs.slice(0, 3).join(' | ')}` : ''}`);
})();
