// 3.19 예시 그림: 맞추기 · 같은 간격 · 묶기 — PC(벽선반 가운데 맞추기, 책장 선반 같은 간격, Ctrl+G 선반과 받침 묶기,
//   누르면 묶음 전체·끌면 통째로·한 번 더 누르면 하나, 여러 개로 두 벌 더, 3D에서 묶음), 휴대폰(더보기 → 맞추기·묶기, 맞추기 창, 묶음 안 편집 칸)
//   (cd www && python3 -m http.server 8765 --bind 127.0.0.1 &)  →  node tests/tools/make_examples319.js [결과 폴더]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.resolve(process.argv[2] || '.localtest/out/examples319');
const URL = process.env.HJDM_URL || 'http://127.0.0.1:8765/index.html';
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const open = async (vp, extra = {}) => { const c = await b.newContext({ viewport: vp, deviceScaleFactor: 2, ...extra }); await c.addInitScript(() => { try { localStorage.setItem('hjdm.foldHint', '1'); } catch (e) { /* */ } }); const p = await c.newPage(); p.on('pageerror', (e) => errs.push(String(e))); await p.goto(URL); await p.waitForTimeout(900); return p; };
  const noToast = (p) => p.evaluate(() => { document.querySelectorAll('#toast, #toolHint, .toast').forEach((t) => t.classList.remove('is-show')); });
  /** 부재를 통째로 넣고 고른 뒤 그 그림으로 (화면이 맞춰질 때까지 기다림) */
  const setup = async (p, list, pick, view) => { await p.evaluate(([L, s, v]) => { App.ui.pickTool('dselect'); App.designUI.select(null); App.designUI.setPickMode(false); const el = App.design.current(); App.doc.transact('예시', () => App.doc.update(el.id, { parts: L })); App.designUI.select(s); App.designUI.setView(v); App.plan.fitToContent(); }, [list, pick, view]); await p.waitForTimeout(1300); await noToast(p); };
  const scr = (p, u, v, vw = 'front') => p.evaluate(([U, V, W]) => { const el = App.design.current(), q = App.designDraw.paperOf(App.designDraw.layout(el), W, U, V), s = App.plan.view.toScreen(q.x, q.y), r = App.plan.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [u, v, vw]);
  const ptr = (p, type, x, y) => p.evaluate(([t, X, Y]) => { App.plan.canvas.dispatchEvent(new PointerEvent(t, { pointerId: 5, pointerType: 'touch', clientX: X, clientY: Y, bubbles: true, isPrimary: true, button: 0, buttons: t === 'pointerup' ? 0 : 1 })); }, [type, x, y]);
  const tap = async (p, q) => { await ptr(p, 'pointerdown', q.x, q.y); await p.waitForTimeout(40); await ptr(p, 'pointerup', q.x, q.y); await p.waitForTimeout(350); };
  const quick = (p, dq, k) => p.evaluate(([d, kk]) => { const x = document.querySelector(`#dsQuick [data-dq="${d}"]${kk ? `[data-k="${kk}"]` : ''}`); if (x) x.click(); return !!x; }, [dq, k]);
  const openMore = async (p) => { const mb = p.locator('#dsQuick [data-dq="more"]'); if ((await mb.count()) && (await mb.isVisible()) && (await mb.getAttribute('aria-expanded')) !== 'true') await mb.click(); await p.waitForTimeout(300); };
  const dlg = (p, css) => p.evaluate((c) => { const x = document.querySelector(`#dialogBody ${c}`); if (x) x.click(); return !!x; }, css);
  let n = 0;
  const num = () => String(++n).padStart(2, '0');
  const shot = (p, label) => p.screenshot({ path: path.join(OUT, `${num()}-${label}.png`) });
  const BX = (id, nm, x, y, z, w, d, h, m = 'ply18') => ({ id, s: 'box', n: nm, m, user: true, x, y, z, w, d, h });
  // 벽선반 넷: 폭·자리가 제각각 — 가운데 맞추기 예시
  const WALL = [BX('W1', '벽선반', 100, 0, 300, 600, 250, 18), BX('W2', '벽선반', 380, 0, 700, 500, 250, 18), BX('W3', '벽선반', 0, 0, 1100, 900, 250, 18), BX('W4', '벽선반', 220, 0, 1500, 380, 250, 18)];
  // 책장: 선반 셋의 높이가 제각각 — 같은 간격 예시
  const CASE = [BX('L', '옆판', 0, 0, 0, 18, 350, 1800), BX('R', '옆판', 1182, 0, 0, 18, 350, 1800), BX('T', '천판', 18, 0, 1782, 1164, 350, 18), BX('B', '지판', 18, 0, 60, 1164, 350, 18), BX('K', '걸레받이', 18, 0, 0, 1164, 18, 60),
    BX('S1', '선반', 18, 0, 430, 1164, 330, 18), BX('S2', '선반', 18, 0, 980, 1164, 330, 18), BX('S3', '선반', 18, 0, 1180, 1164, 330, 18)];
  const atC = { B: [600, 69], T: [600, 1791], S1: [300, 439], S2: [300, 989], S3: [300, 1189] };
  // 선반과 받침 둘: 묶기 예시
  const SBK = [BX('SB', '선반', 100, 0, 1400, 700, 250, 18), BX('K1', '받침', 160, 0, 1220, 18, 200, 180), BX('K2', '받침', 722, 0, 1220, 18, 200, 180)];
  const atS = { SB: [450, 1409], K1: [169, 1300], K2: [731, 1300] };

  /* PC */
  const p = await open({ width: 1280, height: 820 });
  await p.evaluate(async () => { await App.modes.set('design', true); await App.projects.create('맞추기·묶기', 'design-blank'); App.designUI.add('free', null, '벽선반'); });
  await p.waitForTimeout(500);
  await setup(p, WALL, null, 'front');
  await p.evaluate(() => App.designUI.setPicks(['W1', 'W2', 'W3', 'W4'])); await p.waitForTimeout(400); await noToast(p);
  await shot(p, '벽선반-넷-자리가-제각각');
  await openMore(p); await quick(p, 'palign'); await p.waitForTimeout(500);
  await shot(p, '맞추기-창-가로·세로·깊이-같은-간격-뒤집기');
  await dlg(p, '[data-al="h"][data-s="0"]'); await p.waitForTimeout(500);
  await shot(p, '가운데-맞추기-넷이-한가운데로');
  // 책장: 지판·선반 셋·천판 → 세로로 같은 간격
  await p.evaluate(() => App.designUI.add('free', null, '책장')); await p.waitForTimeout(500);
  await setup(p, CASE, null, 'front');
  await p.evaluate(() => App.designUI.setPicks(['B', 'S1', 'S2', 'S3', 'T'])); await p.waitForTimeout(400); await noToast(p);
  await shot(p, '책장-선반-높이가-제각각');
  await openMore(p); await quick(p, 'palign'); await p.waitForTimeout(400);
  await dlg(p, '[data-sp="v"]'); await p.waitForTimeout(600);
  await shot(p, '세로로-같은-간격-지판과-천판-사이-고르게');
  // 선반과 받침: Shift+클릭 → Ctrl+G
  await p.evaluate(() => App.designUI.add('free', null, '선반과 받침')); await p.waitForTimeout(500);
  await setup(p, SBK, null, 'front');
  const click = async (q, mod) => { if (mod) await p.keyboard.down(mod); await p.mouse.click(q.x, q.y); if (mod) await p.keyboard.up(mod); await p.waitForTimeout(350); };
  await click(await scr(p, ...atS.SB)); await click(await scr(p, ...atS.K1), 'Shift'); await click(await scr(p, ...atS.K2), 'Shift');
  await p.keyboard.press('Control+g'); await p.waitForTimeout(500);
  await shot(p, 'Ctrl+G-선반과-받침을-한-묶음으로');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await click(await scr(p, ...atS.K1)); await noToast(p);
  await shot(p, '받침-하나만-눌러도-묶음-전체-주황-점선');
  const g0 = await scr(p, ...atS.K1), g1 = await scr(p, atS.K1[0] + 200, atS.K1[1] - 300);
  await p.mouse.move(g0.x, g0.y); await p.mouse.down();
  for (let i = 1; i <= 8; i++) { await p.mouse.move(g0.x + ((g1.x - g0.x) * i) / 8, g0.y + ((g1.y - g0.y) * i) / 8); await p.waitForTimeout(30); }
  await shot(p, '끌면-묶음이-통째로');
  await p.mouse.up(); await p.waitForTimeout(400);
  await p.evaluate(() => App.actions.undo()); await p.waitForTimeout(400);
  await p.evaluate(() => { App.designUI.select(null); App.designUI.tapPart('K1'); }); await p.waitForTimeout(300);
  await click(await scr(p, ...atS.K1)); await noToast(p);
  await shot(p, '한-번-더-누르면-받침-하나만-묶음-안');
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  await openMore(p); await quick(p, 'array'); await p.waitForTimeout(500);
  await p.evaluate(() => { document.querySelector('#dsArrN').value = '2'; const d = document.querySelector('#dsArrDir [data-dir="d"]'); if (d) d.click(); }); await p.waitForTimeout(200);
  await p.evaluate(() => { document.querySelector('#dsArrP').value = '450'; document.querySelector('#dialogFoot [data-id="ok"]').click(); }); await p.waitForTimeout(700);
  await p.evaluate(() => App.plan.fitToContent()); await p.waitForTimeout(900); await noToast(p);
  await shot(p, '여러-개-묶음을-두-벌-더-벌마다-새-묶음');
  // 3D: 누르면 묶음 전체
  await p.evaluate(() => { App.designUI.select(null); App.designUI.setView('iso'); }); await p.waitForTimeout(1600);
  const ok3d = await p.evaluate(() => !!(App.design3d && App.design3d.state().gl));
  if (ok3d) {
    const pt = await p.evaluate(() => { const q = App.design.current().parts.find((x) => x.id === 'SB'); const r = document.getElementById('ds3dView').getBoundingClientRect(); for (const f of [0.5, 0.3, 0.7]) { const s0 = App.design3d.screenOf([q.x + q.w * f, q.y + 30, q.z + q.h]); const hit = App.design3d.pickAll(s0.x - r.left, s0.y - r.top).map((x) => x.q.id); if (hit[0] === 'SB') return s0; } return null; });
    if (pt) { await p.mouse.click(pt.x, pt.y); await p.waitForTimeout(600); await noToast(p); await shot(p, '3D-누르면-묶음-전체'); }
  }
  await p.evaluate(() => App.designUI.setView('front')); await p.waitForTimeout(300);

  /* 휴대폰 */
  const m = await open({ width: 412, height: 890 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  await m.evaluate(async () => { await App.modes.set('design', true); await App.projects.create('폰 맞추기', 'design-blank'); App.designUI.add('free', null, '책장'); App.pointerTouch = true; }); await m.waitForTimeout(500);
  await setup(m, CASE, null, 'front');
  await m.evaluate(() => App.designUI.setPicks(['B', 'S1', 'S2', 'S3', 'T'])); await m.waitForTimeout(400);
  await openMore(m); await noToast(m);
  await shot(m, '휴대폰-더보기-맞추기·묶기·여러-개');
  await quick(m, 'palign'); await m.waitForTimeout(500);
  await shot(m, '휴대폰-맞추기-창');
  await dlg(m, '[data-sp="v"]'); await m.waitForTimeout(600);
  await shot(m, '휴대폰-같은-간격-틈-412.5');
  await m.evaluate(() => App.designUI.setPicks(['S1', 'S2'])); await m.waitForTimeout(300);
  await openMore(m); await quick(m, 'pgroup'); await m.waitForTimeout(500);
  await m.evaluate(() => { App.designUI.select(null); }); await m.waitForTimeout(300); await noToast(m);
  await tap(m, await scr(m, atC.S2[0], 921 + 9)); await noToast(m);
  await shot(m, '휴대폰-누르면-묶음-전체-묶음-2개');
  await tap(m, await scr(m, atC.S2[0], 921 + 9)); await m.waitForTimeout(300);
  await quick(m, 'edit'); await m.waitForTimeout(700); await noToast(m);
  await shot(m, '휴대폰-한-번-더-누르면-하나-묶음-안-편집-칸');
  await b.close();
  console.log(`${fs.readdirSync(OUT).length} images → ${OUT}${errs.length ? `\nERRORS ${errs.slice(0, 3).join(' | ')}` : ''}`);
})();
