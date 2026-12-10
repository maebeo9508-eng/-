// 3.17 예시 그림: 판에 구멍 뚫기 — 더보기 → 구멍, 미리 정한 크기(전선·손잡이·싱크), 청록 점 끌기(가운데 선에 붙음),
//   고른 구멍의 막대(복제·지우기)와 자리 치수, 네 그림의 숨은선·입체도, 3D, 편집 창의 구멍 표, 부재표, 문짝·원탁, 안 뚫리는 구멍,
//   설계도면 PDF의 H 번호와 구멍 자리 표
//   (cd www && python3 -m http.server 8765 --bind 127.0.0.1 &)  →  node tests/tools/make_examples317.js [결과 폴더]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.resolve(process.argv[2] || '.localtest/out/examples317');
const URL = process.env.HJDM_URL || 'http://127.0.0.1:8765/index.html';
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const open = async (vp, extra = {}) => { const c = await b.newContext({ viewport: vp, deviceScaleFactor: 2, ...extra }); await c.addInitScript(() => { try { localStorage.setItem('hjdm.foldHint', '1'); } catch (e) { /* */ } }); const p = await c.newPage(); p.on('pageerror', (e) => errs.push(String(e))); await p.goto(URL); await p.waitForTimeout(900); return p; };
  const noToast = (p) => p.evaluate(() => { document.querySelectorAll('#toast, #toolHint, .toast').forEach((t) => t.classList.remove('is-show')); });
  /** 부재를 통째로 넣고 고른 뒤 그 그림으로 (화면이 맞춰질 때까지 기다림) */
  const setup = async (p, list, pick, view) => { await p.evaluate(([L, s, v]) => { App.ui.pickTool('dselect'); App.designUI.select(null); const el = App.design.current(); App.doc.transact('예시', () => App.doc.update(el.id, { parts: L })); App.designUI.select(s); App.designUI.setView(v); App.plan.fitToContent(); }, [list, pick, view]); await p.waitForTimeout(1300); await noToast(p); };
  const scr = (p, u, v, vw) => p.evaluate(([U, V, W]) => { const el = App.design.current(), q = App.designDraw.paperOf(App.designDraw.layout(el), W, U, V), s = App.plan.view.toScreen(q.x, q.y), r = App.plan.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [u, v, vw]);
  const ptr = (p, type, x, y) => p.evaluate(([t, X, Y]) => { App.plan.canvas.dispatchEvent(new PointerEvent(t, { pointerId: 5, pointerType: 'touch', clientX: X, clientY: Y, bubbles: true, isPrimary: true, button: 0, buttons: t === 'pointerup' ? 0 : 1 })); }, [type, x, y]);
  const openMore = async (p) => { const mb = p.locator('#dsQuick [data-dq="more"]'); if ((await mb.isVisible()) && (await mb.getAttribute('aria-expanded')) !== 'true') await mb.click(); await p.waitForTimeout(300); }; // PC는 줄이 늘 다 펼쳐져 있음
  let n = 0;
  const num = () => String(++n).padStart(2, '0');
  const shot = (p, label) => p.screenshot({ path: path.join(OUT, `${num()}-${label}.png`) });
  const DESK = [
    { id: 'top', s: 'box', n: '상판', m: 'ply18', user: true, x: 0, y: 0, z: 720, w: 1400, d: 650, h: 24 },
    { id: 'lg', s: 'box', n: '옆판', m: 'ply18', user: true, x: 0, y: 0, z: 0, w: 24, d: 650, h: 720 },
    { id: 'rg', s: 'box', n: '옆판', m: 'ply18', user: true, x: 1376, y: 0, z: 0, w: 24, d: 650, h: 720 },
    { id: 'bk', s: 'box', n: '뒤판', m: 'ply18', user: true, x: 24, y: 610, z: 300, w: 1352, d: 18, h: 420 },
  ];
  const SINK = [
    { id: 'ct', s: 'box', n: '싱크 상판', m: 'ply18', user: true, x: 0, y: 0, z: 850, w: 1800, d: 600, h: 30 },
    { id: 'c1', s: 'box', n: '옆판', m: 'ply18', user: true, x: 0, y: 0, z: 0, w: 18, d: 580, h: 850 },
    { id: 'c2', s: 'box', n: '칸막이', m: 'ply18', user: true, x: 891, y: 0, z: 0, w: 18, d: 580, h: 850 },
    { id: 'c3', s: 'box', n: '옆판', m: 'ply18', user: true, x: 1782, y: 0, z: 0, w: 18, d: 580, h: 850 },
    { id: 'dl', s: 'box', n: '문짝', m: 'ply18', user: true, x: 18, y: -18, z: 100, w: 437, d: 18, h: 720 },
    { id: 'dr', s: 'box', n: '문짝', m: 'ply18', user: true, x: 455, y: -18, z: 100, w: 436, d: 18, h: 720 },
  ];

  /* PC */
  const p = await open({ width: 1280, height: 820 });
  await p.evaluate(async () => { await App.modes.set('design', true); await App.projects.create('구멍 뚫기', 'design-blank'); App.designUI.add('free', null, '책상'); });
  await p.waitForTimeout(500);
  await setup(p, DESK, 'top', 'top');
  await openMore(p); await noToast(p);
  await shot(p, '판을-고르고-더보기-구멍');
  await p.click('#dsQuick [data-dq="hole"]'); await p.waitForTimeout(400);
  await p.click('#dialogBody [data-pre="c80"]'); await p.fill('#dialogBody #dsHoleU', '1250'); await p.fill('#dialogBody #dsHoleV', '520'); await p.waitForTimeout(200);
  await shot(p, '구멍-뚫기-창-미리-정한-크기-자리');
  await p.click('#dialogFoot [data-id="ok"]'); await p.waitForTimeout(600); await noToast(p);
  await shot(p, '전선-구멍-Ø80-자리-치수-아래-막대');
  await p.click('#dsQuick [data-dq="h-dup"]'); await p.waitForTimeout(500); await noToast(p);
  await shot(p, '복제-옆에-같은-구멍');
  await p.evaluate(() => { App.designUI.select(null); App.designUI.setView('all'); App.plan.fitToContent(); }); await p.waitForTimeout(1300); await noToast(p);
  await shot(p, '네-그림-평면도는-윤곽-정면·측면은-숨은선-입체도');
  await p.evaluate(() => { App.designUI.select('top'); App.designUI.x.openProps({ sec: 'p-hole' }); }); await p.waitForTimeout(500);
  await p.evaluate(() => { const s = document.querySelector('#dsPart .ds-sec[data-sec="p-hole"]'); if (s) s.scrollIntoView({ block: 'center' }); }); await p.waitForTimeout(300); await noToast(p);
  await shot(p, '편집-창-구멍-표-자리-숫자로');
  await p.click('#tab-summary'); await p.waitForTimeout(600);
  await p.evaluate(() => { const t = [...document.querySelectorAll('#pane-summary td, #pane-summary li, #pane-summary .ds-bom-note, #pane-summary *')].find((x) => /구멍 Ø80/.test(x.textContent) && x.children.length === 0); if (t) t.scrollIntoView({ block: 'center' }); }); await p.waitForTimeout(300); await noToast(p);
  await shot(p, '부재표에-구멍-크기와-개수');
  await p.click('#tab-props'); await p.waitForTimeout(300);

  // 싱크대: 상판에 싱크 자리, 문짝에 손잡이 긴 구멍
  await p.evaluate(() => App.designUI.add('free', null, '싱크대')); await p.waitForTimeout(500);
  await setup(p, SINK, 'ct', 'top');
  await openMore(p);
  await p.click('#dsQuick [data-dq="hole"]'); await p.waitForTimeout(400);
  await p.click('#dialogBody [data-pre="sink"]'); await p.fill('#dialogBody #dsHoleU', '450'); await p.fill('#dialogBody #dsHoleV', '300'); await p.waitForTimeout(150);
  await p.click('#dialogFoot [data-id="ok"]'); await p.waitForTimeout(600); await noToast(p);
  await shot(p, '싱크-상판에-760×440-자리');
  for (const id of ['dl', 'dr']) {
    await p.evaluate((i) => { App.designUI.select(i); App.designUI.setView('front'); }, id); await p.waitForTimeout(400);
    await openMore(p);
    await p.click('#dsQuick [data-dq="hole"]'); await p.waitForTimeout(400);
    await p.click('#dialogBody [data-pre="grip"]');
    await p.fill('#dialogBody #dsHoleA', '90');
    await p.fill('#dialogBody #dsHoleU', id === 'dl' ? '397' : '40'); await p.fill('#dialogBody #dsHoleV', '600');
    await p.click('#dialogFoot [data-id="ok"]'); await p.waitForTimeout(500);
  }
  await p.evaluate(() => { App.designUI.select('dl'); App.designUI.setView('front'); App.plan.fitToContent(); }); await p.waitForTimeout(1200); await noToast(p);
  await shot(p, '문짝-손잡이-긴-구멍-정면도');
  await p.evaluate(() => { App.designUI.select(null); App.designUI.setView('iso'); }); await p.waitForTimeout(1800); await noToast(p);
  await shot(p, '3D-싱크-자리와-손잡이-구멍');
  // 설계도면 PDF의 도면 쪽(H 번호)과 부재표 쪽(구멍 자리 표)
  const pdf = await p.evaluate(() => App.designOut.pagesOf([App.design.current()]).filter((x) => x.kind === 'sheet' || x.kind === 'bom').slice(0, 2).map((x) => x.canvas.toDataURL('image/png')));
  pdf.forEach((u, i) => fs.writeFileSync(path.join(OUT, `${num()}-${i ? 'PDF-부재표-구멍-자리-표' : 'PDF-도면-구멍마다-H-번호'}.png`), Buffer.from(u.split(',')[1], 'base64')));

  /* 휴대폰 */
  const m = await open({ width: 412, height: 890 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  await m.evaluate(async () => { await App.modes.set('design', true); await App.projects.create('폰 구멍', 'design-blank'); App.designUI.add('free', null, '책상'); }); await m.waitForTimeout(500);
  await setup(m, DESK, 'top', 'top');
  await openMore(m); await noToast(m);
  await shot(m, '휴대폰-더보기-구멍');
  await m.tap('#dsQuick [data-dq="hole"]'); await m.waitForTimeout(400);
  await m.tap('#dialogBody [data-pre="c80"]'); await m.waitForTimeout(150);
  await shot(m, '휴대폰-구멍-뚫기-창');
  await m.fill('#dialogBody #dsHoleU', '400'); await m.fill('#dialogBody #dsHoleV', '200');
  await m.tap('#dialogFoot [data-id="ok"]'); await m.waitForTimeout(600); await noToast(m);
  await shot(m, '휴대폰-구멍을-고르면-아래-막대에-복제·지우기');
  const c0 = await scr(m, 400, 200, 'top'), c1 = await scr(m, 696, 322, 'top');
  await ptr(m, 'pointerdown', c0.x, c0.y); await m.waitForTimeout(30);
  for (let i = 1; i <= 10; i++) { await ptr(m, 'pointermove', c0.x + ((c1.x - c0.x) * i) / 10, c0.y + ((c1.y - c0.y) * i) / 10); await m.waitForTimeout(20); }
  await noToast(m);
  await shot(m, '휴대폰-청록-점을-끌면-가운데-선에-붙음');
  await ptr(m, 'pointerup', c1.x, c1.y); await m.waitForTimeout(500);
  await setup(m, [{ id: 'rt', s: 'rnd', n: '원탁 상판', m: 'ply18', user: true, x: 0, y: 0, z: 720, w: 900, d: 900, h: 24, full: true, ax: 'z' }], 'rt', 'top');
  await openMore(m);
  await m.tap('#dsQuick [data-dq="hole"]'); await m.waitForTimeout(400);
  await m.tap('#dialogBody [data-pre="c60"]'); await m.tap('#dialogFoot [data-id="ok"]'); await m.waitForTimeout(600); await noToast(m);
  await shot(m, '휴대폰-원탁-가운데-구멍');
  await setup(m, [{ id: 'top', s: 'poly', n: '상판', m: 'ply18', user: true, x: 0, y: 0, z: 720, w: 1200, d: 600, h: 24, ax: 'z', pg: true, pts: [[0, 0], [1200, 0], [1200, 600], [0, 600]], hl: [{ k: 'c', u: 200, v: 450, w: 80 }, { k: 'r', u: 650, v: 300, w: 500, h: 300, r: 30 }, { k: 'r', u: 200, v: 150, w: 160, h: 40, r: 20, a: 30 }, { k: 'c', u: 1180, v: 300, w: 100 }] }], 'top', 'top');
  await m.evaluate(() => App.designUI.hole.pick(3)); await m.waitForTimeout(400); await noToast(m);
  await shot(m, '휴대폰-판-밖으로-나간-구멍은-빨간-점선');
  await m.evaluate(() => { App.designUI.select(null); App.designUI.setView('iso'); }); await m.waitForTimeout(1800); await noToast(m);
  await shot(m, '휴대폰-3D에서-구멍');
  await b.close();
  console.log(`${fs.readdirSync(OUT).length} images → ${OUT}${errs.length ? `\nERRORS ${errs.slice(0, 3).join(' | ')}` : ''}`);
})();
