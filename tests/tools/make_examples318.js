// 3.18 예시 그림: 여러 부재 같이 고르기 — PC(Shift·Ctrl+클릭, Shift+끌기 상자, Ctrl+A), 휴대폰(더보기 → 더 고르기, 길게 누르기, 빈 곳 끌어 상자),
//   같이 끌기·복제·뒤집기·자재·색, 편집 칸(목록·자재·자리), 3D에서 같이 고르고 끌기, 치수 숫자를 비키는 화살표
//   (cd www && python3 -m http.server 8765 --bind 127.0.0.1 &)  →  node tests/tools/make_examples318.js [결과 폴더]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.resolve(process.argv[2] || '.localtest/out/examples318');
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
  const openMore = async (p) => { const mb = p.locator('#dsQuick [data-dq="more"]'); if ((await mb.count()) && (await mb.isVisible()) && (await mb.getAttribute('aria-expanded')) !== 'true') await mb.click(); await p.waitForTimeout(300); }; // PC는 줄이 늘 다 펼쳐져 있음
  let n = 0;
  const num = () => String(++n).padStart(2, '0');
  const shot = (p, label) => p.screenshot({ path: path.join(OUT, `${num()}-${label}.png`) });
  const BX = (id, nm, x, y, z, w, d, h, m = 'ply18') => ({ id, s: 'box', n: nm, m, user: true, x, y, z, w, d, h });
  // 책장: 옆판 둘 · 천판 · 지판 · 걸레받이 · 선반 셋 · 아래 칸막이
  const CASE = [BX('L', '옆판', 0, 0, 0, 18, 350, 1800), BX('R', '옆판', 1182, 0, 0, 18, 350, 1800), BX('T', '천판', 18, 0, 1782, 1164, 350, 18), BX('B', '지판', 18, 0, 60, 1164, 350, 18), BX('K', '걸레받이', 18, 0, 0, 1164, 18, 60),
    BX('S1', '선반', 18, 0, 480, 1164, 330, 18), BX('S2', '선반', 18, 0, 900, 1164, 330, 18), BX('S3', '선반', 18, 0, 1320, 1164, 330, 18), BX('D', '칸막이', 591, 0, 78, 18, 330, 402)];
  const at = { L: [9, 1200], R: [1191, 1200], T: [600, 1791], S1: [300, 489], S2: [300, 909], S3: [300, 1329], D: [600, 300] };
  // 계단 선반 (왼쪽이 높음) — 좌우 뒤집기 예시
  const STAIR = [BX('a', '선반', 0, 0, 0, 900, 300, 18), BX('b', '선반', 0, 0, 300, 600, 300, 18), BX('c', '선반', 0, 0, 600, 300, 300, 18),
    BX('v1', '칸막이', 882, 0, 18, 18, 300, 282), BX('v2', '칸막이', 582, 0, 318, 18, 300, 282), BX('v3', '칸막이', 282, 0, 618, 18, 300, 282), BX('ls', '옆판', 0, 0, 18, 18, 300, 882)];

  /* PC */
  const p = await open({ width: 1280, height: 820 });
  await p.evaluate(async () => { await App.modes.set('design', true); await App.projects.create('함께 고르기', 'design-blank'); App.designUI.add('free', null, '책장'); });
  await p.waitForTimeout(500);
  await setup(p, CASE, 'T', 'front');
  await shot(p, '천판을-고르면-화살표가-치수-숫자를-비킴');
  const click = async (q, mod) => { if (mod) await p.keyboard.down(mod); await p.mouse.click(q.x, q.y); if (mod) await p.keyboard.up(mod); await p.waitForTimeout(350); };
  await p.evaluate(() => App.designUI.select('S1')); await p.waitForTimeout(300);
  await click(await scr(p, ...at.S2), 'Shift'); await click(await scr(p, ...at.S3), 'Control');
  await noToast(p);
  await shot(p, 'Shift·Ctrl-클릭으로-선반-셋-함께');
  // 선반 셋을 끌어 같이 올리기 (끄는 중)
  const g0 = await scr(p, ...at.S2), g1 = await scr(p, at.S2[0], at.S2[1] + 60);
  await p.mouse.move(g0.x, g0.y); await p.mouse.down();
  for (let i = 1; i <= 8; i++) { await p.mouse.move(g0.x, g0.y + ((g1.y - g0.y) * i) / 8); await p.waitForTimeout(30); }
  await shot(p, '고른-것-하나를-끌면-셋이-같이');
  await p.mouse.up(); await p.waitForTimeout(400);
  await p.evaluate(() => App.actions.undo()); await p.waitForTimeout(300);
  // 자재·색: 선반 셋을 월넛으로
  await p.evaluate(() => { const t = document.querySelector('#dsPart [data-pick="fin"]'); if (t) { t.value = 'walnut'; t.dispatchEvent(new Event('change', { bubbles: true })); } }); await p.waitForTimeout(600);
  await p.evaluate(() => { const d = document.querySelector('#dsPart details[data-sec="m-mat"]'); if (d) d.open = true; }); await p.waitForTimeout(200); await noToast(p);
  await shot(p, '편집-칸-목록·자재·마감-색-한꺼번에');
  // Shift+끌기 상자
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  const a0 = await scr(p, -80, 1000), a1 = await scr(p, 1300, 40);
  await p.keyboard.down('Shift'); await p.mouse.move(a0.x, a0.y); await p.mouse.down();
  for (let i = 1; i <= 10; i++) { await p.mouse.move(a0.x + ((a1.x - a0.x) * i) / 10, a0.y + ((a1.y - a0.y) * i) / 10); await p.waitForTimeout(25); }
  await noToast(p);
  await shot(p, 'Shift+끌기-상자로-고르기');
  await p.mouse.up(); await p.keyboard.up('Shift'); await p.waitForTimeout(500); await noToast(p);
  await shot(p, '상자-안에-다-들어간-부재만-골라짐');
  await p.keyboard.press('Control+d'); await p.waitForTimeout(600);
  await p.evaluate(() => App.plan.fitToContent()); await p.waitForTimeout(900); await noToast(p);
  await shot(p, 'Ctrl+D-한-벌-더-복제');
  await p.keyboard.press('Control+z'); await p.waitForTimeout(400);
  // 계단 선반: Ctrl+A → 좌우 뒤집기
  await p.evaluate(() => App.designUI.add('free', null, '계단 선반')); await p.waitForTimeout(500);
  await setup(p, STAIR, null, 'front');
  await p.keyboard.press('Control+a'); await p.waitForTimeout(400); await noToast(p);
  await shot(p, 'Ctrl+A-모두-고름');
  await quick(p, 'pflip', 'h'); await p.waitForTimeout(500); await noToast(p);
  await shot(p, '좌우-뒤집기-계단이-반대로');
  // 3D: 책장으로 돌아가 Shift+클릭으로 천판·선반을 같이
  await p.evaluate(() => { const el = App.design.all().find((x) => x.name === '책장'); if (el) App.designUI.setCurrent(el.id); });
  await p.waitForTimeout(400);
  await p.evaluate(() => { const el = App.design.current(); if (!el || !(el.parts || []).some((q) => q.id === 'S2')) return; App.designUI.select('S2'); App.designUI.setView('iso'); }); await p.waitForTimeout(1600);
  const ok3d = await p.evaluate(() => !!(App.design3d && App.design3d.state().gl && (App.design.current().parts || []).some((q) => q.id === 'S3')));
  if (ok3d) {
    const s3 = await p.evaluate(() => { const q = App.design.current().parts.find((x) => x.id === 'S3'); return App.design3d.screenOf([q.x + q.w * 0.3, q.y + 10, q.z + q.h]); });
    const s1 = await p.evaluate(() => { const q = App.design.current().parts.find((x) => x.id === 'S1'); return App.design3d.screenOf([q.x + q.w * 0.3, q.y + 10, q.z + q.h]); });
    await p.keyboard.down('Shift'); await p.mouse.click(s3.x, s3.y); await p.mouse.click(s1.x, s1.y); await p.keyboard.up('Shift'); await p.waitForTimeout(500); await noToast(p);
    await shot(p, '3D-Shift+클릭으로-선반-셋');
  }
  await p.evaluate(() => App.designUI.setView('front')); await p.waitForTimeout(300);

  /* 휴대폰 */
  const m = await open({ width: 412, height: 890 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  await m.evaluate(async () => { await App.modes.set('design', true); await App.projects.create('폰 함께', 'design-blank'); App.designUI.add('free', null, '책장'); }); await m.waitForTimeout(500);
  await setup(m, CASE, 'S1', 'front');
  await m.evaluate(() => { App.pointerTouch = true; }); await m.evaluate(() => App.designUI.select('S1')); await m.waitForTimeout(400);
  await openMore(m); await noToast(m);
  await shot(m, '휴대폰-더보기-더-고르기');
  await quick(m, 'pickmode'); await m.waitForTimeout(300); await noToast(m);
  await tap(m, await scr(m, ...at.S2)); await tap(m, await scr(m, ...at.S3)); await noToast(m);
  await shot(m, '휴대폰-누를-때마다-더해짐-부재-3개');
  await openMore(m); await noToast(m);
  await shot(m, '휴대폰-묶음-더보기-뒤집기·자재·색');
  await quick(m, 'edit'); await m.waitForTimeout(700); await noToast(m);
  await shot(m, '휴대폰-부재-3개-편집-칸');
  await m.evaluate(() => { if (App.ui.sheet && App.ui.sheet.isOpen()) App.ui.sheet.set(0); App.tools.escape(); }); await m.waitForTimeout(400);
  // 길게 누르기
  const lpP = await scr(m, ...at.L);
  await ptr(m, 'pointerdown', lpP.x, lpP.y); await m.waitForTimeout(650); await ptr(m, 'pointerup', lpP.x, lpP.y); await m.waitForTimeout(400); await noToast(m);
  await shot(m, '휴대폰-길게-누르면-함께-고르기-시작');
  // 빈 곳을 끌어 상자
  await m.evaluate(() => { App.designUI.select(null); App.designUI.setPickMode(true); }); await m.waitForTimeout(300);
  const b0 = await scr(m, -80, 1000), b1 = await scr(m, 1300, 40);
  await ptr(m, 'pointerdown', b0.x, b0.y); await m.waitForTimeout(40);
  for (let i = 1; i <= 10; i++) { await ptr(m, 'pointermove', b0.x + ((b1.x - b0.x) * i) / 10, b0.y + ((b1.y - b0.y) * i) / 10); await m.waitForTimeout(25); }
  await noToast(m);
  await shot(m, '휴대폰-빈-곳을-끌면-상자');
  await ptr(m, 'pointerup', b1.x, b1.y); await m.waitForTimeout(500); await noToast(m);
  await shot(m, '휴대폰-상자-안의-부재가-골라짐');
  await b.close();
  console.log(`${fs.readdirSync(OUT).length} images → ${OUT}${errs.length ? `\nERRORS ${errs.slice(0, 3).join(' | ')}` : ''}`);
})();
