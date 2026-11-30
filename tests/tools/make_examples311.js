// 3.11 예시 그림: 아트월을 화면에서 바로(구역·경계·개구부), 꺾인 경계, 조립도, 서랍 테이블·판재 의자, 휴대폰 화면
//   (cd www && python3 -m http.server 8765 --bind 127.0.0.1 &)  →  node tests/tools/make_examples311.js [결과 폴더]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.resolve(process.argv[2] || '.localtest/out/examples311');
const URL = process.env.HJDM_URL || 'http://127.0.0.1:8765/index.html';
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const open = async (vp, extra = {}) => { const c = await b.newContext({ viewport: vp, deviceScaleFactor: 2, ...extra }); await c.addInitScript(() => { try { localStorage.setItem('hjdm.foldHint', '1'); } catch (e) { /* */ } }); const p = await c.newPage(); p.on('pageerror', (e) => errs.push(String(e))); await p.goto(URL); await p.waitForTimeout(700); await p.evaluate(async () => { await App.projects.create('3.11 예시', 'design-blank'); }); await p.waitForTimeout(400); return p; };
  const add = (p, kind, i, view = 'front') => p.evaluate(([k, idx, v]) => { App.design.all().forEach((e) => App.designUI.remove(e)); const K = App.design.KINDS[k], pr = K.presets[idx]; App.designUI.add(k, pr[1], pr[0].replace(/\s*\(.*$/, '')); App.designUI.setView(v); App.plan.fitToContent(); }, [kind, i, view]);
  const xy = (p, x, z) => p.evaluate(([X, Z]) => { const el = App.design.current(), L = App.designDraw.layout(el), q = App.designDraw.paperOf(L, 'front', X, Z), s = App.plan.view.toScreen(q.x, q.y), r = App.plan.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [x, z]);
  const handles = (p) => p.evaluate(() => App.design.artwall.ui.handles().map((h) => { const s = App.plan.view.toScreen(h.x, h.y), r = App.plan.canvas.getBoundingClientRect(); return { kind: h.kind, x: r.left + s.x, y: r.top + s.y }; }));
  const noToast = (p) => p.evaluate(() => { document.querySelectorAll('.toast').forEach((t) => t.remove()); });
  const shot3d = async (p, name, openIt = 0) => { await p.evaluate(() => { App.designUI.open3d(); }); await p.waitForTimeout(900); if (openIt) { await p.evaluate(() => { const r = document.querySelector('#ds3dOpen, [data-ds3d="open"] input, #dialogBody input[type="range"]'); if (r) { r.value = r.max; r.dispatchEvent(new Event('input', { bubbles: true })); } }); await p.waitForTimeout(500); } await (await p.$('#ds3dCanvas')).screenshot({ path: path.join(OUT, name) }); await p.evaluate(() => { document.querySelector('#dialogFoot [data-id="close"]').click(); }); await p.waitForTimeout(250); };
  let n = 0;
  const num = () => String(++n).padStart(2, '0');
  const shot = (p, label) => p.screenshot({ path: path.join(OUT, `${num()}-${label}.png`) });

  /* PC */
  const p = await open({ width: 1280, height: 820 });
  await add(p, 'artwall', 0); await p.waitForTimeout(450);
  let a = await xy(p, 450, 1200); await p.mouse.click(a.x, a.y); await p.waitForTimeout(350); await noToast(p);
  await shot(p, '아트월-구역을-눌러-마감-고르기');
  await p.evaluate(() => document.querySelector('#dsQuick [data-dq="x-fin"][data-t="hex"]').click()); await p.waitForTimeout(400);
  await shot(p, '아트월-육각타일로-바꿈');
  let hs = await handles(p), s = await p.evaluate(() => App.plan.view.scale);
  await p.mouse.move(hs[0].x, hs[0].y); await p.mouse.down(); await p.mouse.move(hs[0].x + 150 * s, hs[0].y, { steps: 5 }); await p.mouse.move(hs[0].x + 300 * s, hs[0].y, { steps: 5 }); await p.waitForTimeout(150);
  await shot(p, '아트월-경계를-끌어-폭-바꾸기');
  await p.mouse.up(); await p.waitForTimeout(300);
  a = await xy(p, 1900, 1250); await p.mouse.click(a.x, a.y); await p.waitForTimeout(350); await noToast(p);
  await shot(p, '아트월-TV자리를-골라-옮기기·크기');
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  await p.evaluate(() => document.querySelector('#dsQuick [data-dq="x-add"][data-k="niche"]').click()); await p.waitForTimeout(450); await noToast(p);
  await shot(p, '아트월-니치-넣기');
  await p.evaluate(() => document.querySelector('#dsQuick [data-dq="x-odims"]').click()); await p.waitForTimeout(350);
  await shot(p, '아트월-니치-치수-창');
  await p.evaluate(() => document.querySelector('#dialogFoot [data-id="cancel"]').click()); await p.waitForTimeout(250);
  await add(p, 'artwall', 8); await p.waitForTimeout(450);
  await shot(p, '아트월-세로루버-꺾인-흰패널-도면');
  await shot3d(p, `${num()}-아트월-세로루버-꺾인-흰패널-3D.png`);
  // 조립도
  for (const [kind, i, label] of [['cabinet', 0, '수납장'], ['table', 10, '협탁'], ['seat', 5, '판재의자'], ['table', 6, '육각테이블'], ['treeshelf', 0, '나무모양-책장'], ['artwall', 0, '아트월-켜마다']]) {
    await add(p, kind, i, 'asm'); await p.waitForTimeout(500);
    await shot(p, `조립도-${label}`);
  }
  for (const [kind, i, label] of [['cabinet', 0, '수납장'], ['table', 10, '협탁'], ['seat', 5, '판재의자'], ['artwall', 0, '아트월']]) {
    await add(p, kind, i); await p.waitForTimeout(300);
    fs.writeFileSync(path.join(OUT, `${num()}-설계도면PDF-조립도-쪽-${label}.jpg`), Buffer.from((await p.evaluate(() => App.designOut.asmCanvas(App.design.current()).toDataURL('image/jpeg', 0.88))).split(',')[1], 'base64'));
  }
  await add(p, 'table', 10); await p.waitForTimeout(300);
  await p.click('#tab-summary'); await p.waitForTimeout(300);
  await shot(p, '집계-부품-기호');
  await p.click('#tab-props'); await p.waitForTimeout(150);
  // 서랍 테이블·판재 의자
  for (const [kind, i, label, view] of [['table', 10, '협탁-서랍-아래선반', 'all'], ['table', 9, '서랍-책상', 'front'], ['table', 11, '콘솔-서랍-아래선반', 'front'], ['seat', 5, '판재의자-측면', 'side'], ['seat', 6, '판재벤치', 'all']]) {
    await add(p, kind, i, view); await p.waitForTimeout(400);
    const k = num();
    await p.screenshot({ path: path.join(OUT, `${k}-${label}-도면.png`) });
    await shot3d(p, `${k}-${label}-3D.png`);
  }
  /* 휴대폰 */
  const m = await open({ width: 360, height: 780 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  await add(m, 'artwall', 0); await m.waitForTimeout(600);
  await shot(m, '휴대폰-아트월-넣기-접힘');
  a = await xy(m, 450, 1200); await m.touchscreen.tap(a.x, a.y); await m.waitForTimeout(400); await noToast(m);
  await shot(m, '휴대폰-구역을-눌러-마감-고르기');
  await m.evaluate(() => document.querySelector('#dsQuick [data-dq="x-dims"]').click()); await m.waitForTimeout(400);
  await shot(m, '휴대폰-구역-치수-창');
  await m.evaluate(() => document.querySelector('#dialogFoot [data-id="cancel"]').click()); await m.waitForTimeout(250);
  await m.evaluate(() => document.querySelector('#dsQuick [data-dq="x-color"]').click()); await m.waitForTimeout(400);
  await shot(m, '휴대폰-구역-색-고르기');
  await m.evaluate(() => document.querySelector('#dialogFoot [data-id="close"]').click()); await m.waitForTimeout(250);
  a = await xy(m, 1800, 1250); await m.touchscreen.tap(a.x, a.y); await m.waitForTimeout(400); await noToast(m);
  await shot(m, '휴대폰-TV자리-고름');
  await m.touchscreen.tap(a.x, a.y); await m.waitForTimeout(300);
  await m.tap('#dsQuick [data-dq="add-open"]'); await m.waitForTimeout(300);
  await shot(m, '휴대폰-넣기-펼침');
  await m.tap('#dsQuick [data-dq="x-add"][data-k="niche"]'); await m.waitForTimeout(450); await noToast(m);
  await shot(m, '휴대폰-니치-넣고-선반수');
  await add(m, 'table', 10, 'asm'); await m.waitForTimeout(600);
  await shot(m, '휴대폰-조립도-협탁');
  await add(m, 'seat', 5, 'asm'); await m.waitForTimeout(600);
  await shot(m, '휴대폰-조립도-판재의자');
  await b.close();
  console.log(`${fs.readdirSync(OUT).length} images → ${OUT}${errs.length ? `\nERRORS ${errs.slice(0, 3).join(' | ')}` : ''}`);
})();
