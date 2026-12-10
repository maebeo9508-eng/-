// 3.15: 둥근 꼭짓점이 있는 모양 판의 범위는 실제 윤곽만(조절점이 범위를 넓히던 것 바로잡음, 예전 도면은 열 때 맞춤 · 돌린 판도 자리 그대로),
//       꼭짓점을 끌어도 손을 떼면 화면이 그대로(확대가 풀리지 않음) · 다른 꼭짓점과 가로·세로 줄 맞춤, 꼭짓점 치수 표(숫자로 옮기기·R),
//       곡선 판의 크기를 숫자로 넣으면 그 크기 그대로, 재기 도구(두 점 → 길이, 남기기·고르기·지우기·되돌리기),
//       평면 모양 그리기, 입체(3D)에서 부재의 면을 눌러 그 면 위에 모양 그리기
// 쓰는 법: (cd www && python3 -m http.server 8765 --bind 127.0.0.1 &)  →  node tests/check86.js [그림 폴더]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.resolve(process.argv[2] || '.localtest/shots');
const URL = process.env.HJDM_URL || 'http://127.0.0.1:8765/index.html';
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const ok = (name, cond, extra = '') => { results.push(`${cond ? 'PASS' : 'FAIL'}  ${name} ${cond ? '' : extra}`); console.log(results[results.length - 1]); };
const near = (a, b, e = 0.3) => Math.abs(a - b) <= e;
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const watch = (pg) => { pg.on('pageerror', (e) => errors.push(String(e.stack))); pg.on('console', (m) => { if (m.type() === 'error' && !/GL Driver|GPU stall|WebGL/.test(m.text())) errors.push(m.text()); }); };
  const shot = (pg, name) => pg.screenshot({ path: path.join(OUT, `86-${name}.png`) });
  const noToast = (pg) => pg.evaluate(() => { document.querySelectorAll('#toast, #toolHint').forEach((t) => t.classList.remove('is-show')); });
  const toast = (pg) => pg.evaluate(() => (document.getElementById('toast') || {}).textContent || '');
  const part = (pg, id) => pg.evaluate((i) => JSON.parse(JSON.stringify(App.design.current().parts.find((x) => x.id === i) || null)), id);
  /** 다각형의 조절점 (절대 좌표, 정면: 가로·높이) */
  const abs = (q) => q.pts.map(([u, v]) => [Math.round((q.x + u) * 10) / 10, Math.round((q.z + v) * 10) / 10]);
  const view = (pg) => pg.evaluate(() => ({ s: +App.plan.view.scale.toFixed(4), ox: Math.round(App.plan.view.ox), oy: Math.round(App.plan.view.oy) }));
  /** 설계 좌표(그 그림의 가로·세로 mm) → 화면 */
  const scr = (pg, u, v, vw = 'front') => pg.evaluate(([U, V, W]) => { const el = App.design.current(), p = App.designDraw.paperOf(App.designDraw.layout(el), W, U, V), s = App.plan.view.toScreen(p.x, p.y), r = App.plan.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [u, v, vw]);
  const ptr = (pg, type, x, y, id = 5) => pg.evaluate(([t, X, Y, I]) => { App.plan.canvas.dispatchEvent(new PointerEvent(t, { pointerId: I, pointerType: 'touch', clientX: X, clientY: Y, bubbles: true, isPrimary: true, button: 0, buttons: t === 'pointerup' ? 0 : 1 })); }, [type, x, y, id]);
  const tap = async (pg, p) => { await ptr(pg, 'pointerdown', p.x, p.y); await pg.waitForTimeout(40); await ptr(pg, 'pointerup', p.x, p.y); await pg.waitForTimeout(380); };
  const drag = async (pg, a, b, steps = 10) => { await ptr(pg, 'pointerdown', a.x, a.y); for (let i = 1; i <= steps; i++) { await ptr(pg, 'pointermove', a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps); await pg.waitForTimeout(25); } await ptr(pg, 'pointerup', b.x, b.y); };
  const tap3 = (pg, p) => pg.evaluate(([X, Y]) => { const box = document.getElementById('ds3dView'), mk = (t) => new PointerEvent(t, { pointerId: 9, pointerType: 'touch', clientX: X, clientY: Y, bubbles: true, isPrimary: true, button: 0, buttons: t === 'pointerup' ? 0 : 1 }); box.dispatchEvent(mk('pointerdown')); box.dispatchEvent(mk('pointerup')); }, [p.x, p.y]);
  const field = (pg, key, val) => pg.evaluate(([k, v]) => { const i = document.querySelector(`#dsPart [data-part="${k}"]`); if (!i) return false; i.value = String(v); i.dispatchEvent(new Event('change', { bubbles: true })); return true; }, [key, val]);
  const SHAPE = [[0, 573], [448, 573], [148, 400], [0, 0]], RV = [100, 200, 30, 200];

  /* ══ 1) 휴대폰: 사진 속 정면판 (둥근 꼭짓점 넷) ══ */
  const mc = await browser.newContext({ viewport: { width: 412, height: 890 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await mc.addInitScript(() => { try { localStorage.setItem('hjdm.foldHint', '1'); } catch (e) { /* */ } });
  const m = await mc.newPage(); watch(m);
  await m.goto(URL); await m.waitForTimeout(900);
  await m.evaluate(async () => { await App.modes.set('design', true); await App.projects.create('모양 치수', 'design-blank'); });
  await m.waitForTimeout(400);
  await m.evaluate(([P, rv]) => {
    App.designUI.add('free', null, '정면판'); App.ui.pickTool('dselect');
    const el = App.design.current();
    const q = { ...App.design.polyOn('y', '정면판', 'ply18', P, 0, 18, { rv }), id: 'pg', user: true };
    const bk = { id: 'bk', s: 'box', n: '뒤판', m: 'ply18', user: true, x: -300, y: 18, z: -100, w: 1200, d: 18, h: 900 };
    App.doc.transact('시험', () => App.doc.update(el.id, { parts: [bk, q] }));
    App.designUI.select('pg'); App.designUI.setView('front'); App.plan.fitToContent();
  }, [SHAPE, RV]);
  await m.waitForTimeout(500); await noToast(m);
  const fr = await m.evaluate(() => { const q = App.design.current().parts.find((x) => x.id === 'pg'), B = App.design.build({ kind: 'free', p: {}, parts: [q] }); return { q: [q.x, q.z, q.w, q.h], min: B.min, size: B.size }; });
  ok('the rounded board’s range is its real outline, not the sharp corner points (no false range)', near(fr.q[0], fr.min[0]) && near(fr.q[1], fr.min[2]) && near(fr.q[2], fr.size.w) && near(fr.q[3], fr.size.h) && fr.q[2] < 400 && fr.q[3] < 500, JSON.stringify(fr));
  ok('…while the sharp corner points stay where they were drawn', JSON.stringify(abs(await part(m, 'pg'))) === JSON.stringify(SHAPE), JSON.stringify(abs(await part(m, 'pg'))));
  await shot(m, 'phone-dims');

  /* 크게 확대해서 꼭짓점을 끌고 손을 떼도 화면이 그대로 · 다른 꼭짓점과 세로 줄 맞춤 */
  const v3 = await scr(m, 0, 0);
  await m.evaluate(([x, y]) => { const r = App.plan.canvas.getBoundingClientRect(); App.plan.view.zoomAt(x - r.left, y - r.top, 6); App.plan.requestRender(); }, [v3.x, v3.y]);
  await m.waitForTimeout(300);
  const z0 = await view(m), a3 = await scr(m, 0, 0), b3 = await scr(m, 151, 0);
  await drag(m, a3, b3);
  await m.waitForTimeout(80);
  const z1 = await view(m);
  await m.waitForTimeout(600);
  const z2 = await view(m);
  ok('zoomed in, dragging a corner point and letting go keeps the view (no jump back out)', z0.s > 1 && JSON.stringify(z0) === JSON.stringify(z1) && JSON.stringify(z0) === JSON.stringify(z2), JSON.stringify([z0, z1, z2]));
  let q = await part(m, 'pg');
  ok('the dragged point lines up with another corner point (148, not the 10 mm step 150) and keeps its height', JSON.stringify(abs(q)[3]) === '[148,0]' && JSON.stringify(abs(q)[2]) === '[148,400]', JSON.stringify(abs(q)));
  await shot(m, 'phone-drag');

  /* 아래 서랍을 열고 닫아도 확대는 그대로 */
  await m.evaluate(() => App.ui.sheet.open('props')); await m.waitForTimeout(600);
  const z3 = await view(m);
  await m.evaluate(() => App.ui.sheet.collapse()); await m.waitForTimeout(600);
  const z4 = await view(m);
  ok('opening and closing the bottom drawer keeps the zoom', z3.s === z0.s && z4.s === z0.s, JSON.stringify([z0, z3, z4]));

  /* 꼭짓점 치수 표 (편집 → 꼭짓점 치수) */
  await m.evaluate(() => App.plan.fitToContent()); await m.waitForTimeout(300); await noToast(m);
  await m.tap('#dsQuick [data-dq="edit"]'); await m.waitForTimeout(700);
  const vt = await m.evaluate(() => { const s = document.querySelector('#dsPart .ds-sec[data-sec="p-vtx"]'); if (!s) return null; s.open = true; const rows = [...s.querySelectorAll('.ds-vtab tbody tr')].map((tr) => [...tr.querySelectorAll('input')].map((i) => i.value).concat(tr.querySelector('.ds-vt-l').textContent)); const t = s.querySelector('.ds-vtab'), r = t.getBoundingClientRect(); return { rows, head: [...s.querySelectorAll('.ds-vtab thead th')].map((x) => x.textContent), r: Math.round(r.right), w: document.documentElement.scrollWidth }; });
  ok('the part page has a corner table: each point’s 가로·높이 from the bottom left, its R and the side length to the next point', !!vt && vt.head.join() === '점,가로,높이,R,→변' && vt.rows.length === 4 && vt.rows[0].join() === '0,573,100,448' && vt.rows[1].slice(0, 2).join() === '448,573' && vt.rows[3].slice(0, 2).join() === '148,0', JSON.stringify(vt));
  ok('…and fits the phone width', !!vt && vt.r <= 412 && vt.w <= 413, JSON.stringify(vt && [vt.r, vt.w]));
  await shot(m, 'phone-vtable');
  await field(m, 'vv2', 380); await m.waitForTimeout(350);
  q = await part(m, 'pg');
  ok('typing a height in the table moves only that point', JSON.stringify(abs(q)) === JSON.stringify([[0, 573], [448, 573], [148, 380], [148, 0]]), JSON.stringify(abs(q)));
  await noToast(m);
  await field(m, 'vr0', 9999); await m.waitForTimeout(350);
  q = await part(m, 'pg');
  ok('a too-big R is cut to the largest that fits, and says so', q.rv[0] > 100 && q.rv[0] < 9999 && /가장 크게 R/.test(await toast(m)), JSON.stringify([q.rv, await toast(m)]));
  await noToast(m);
  const before = JSON.stringify(abs(q));
  await field(m, 'vv2', 0); await m.waitForTimeout(350);
  ok('moving a point onto another point is refused', JSON.stringify(abs(await part(m, 'pg'))) === before && /같은 자리/.test(await toast(m)), await toast(m));
  await noToast(m);
  await field(m, 'w', 400); await m.waitForTimeout(350);
  q = await part(m, 'pg');
  ok('typing the width of a rounded board gives exactly that width', near(q.w, 400, 0.25), String(q.w));
  await m.evaluate(() => App.ui.sheet.collapse()); await m.waitForTimeout(400);

  /* 재기 도구: 두 점을 누르면 길이 → 남기기 → 눌러 고르기 → 지우기 → 되돌리기 */
  const hasTool = await m.evaluate(() => !!document.querySelector('[data-tool="dmeasure"]'));
  ok('design mode has a “재기” (measure) tool', hasTool);
  await m.evaluate(() => { App.designUI.select(null); App.ui.pickTool('dmeasure'); App.plan.fitToContent(); }); await m.waitForTimeout(400); await noToast(m);
  const c1 = await scr(m, -300, 800), c2 = await scr(m, 900, 800);
  await tap(m, { x: c1.x + 3, y: c1.y + 2 }); await tap(m, { x: c2.x - 2, y: c2.y + 3 });
  const mn = await m.evaluate(() => App.designUI.measureNow());
  ok('tapping two corners measures between them (snapped to the corners)', !!mn && mn.view === 'front' && mn.a.join() === '-300,800' && mn.b.join() === '900,800', JSON.stringify(mn));
  const ql = await m.evaluate(() => { const b = document.querySelector('#dsQuick .ds-ms-len'); return b ? b.textContent : ''; });
  ok('the bottom bar shows the length', /1,?200/.test(ql), ql);
  await shot(m, 'phone-measure');
  await m.tap('#dsQuick [data-dq="ms-keep"]'); await m.waitForTimeout(350);
  let ms = await m.evaluate(() => (App.design.current().ms || []).map((x) => ({ id: x.id, v: x.v, a: x.a, b: x.b })));
  ok('“남기기” keeps the dimension on the drawing', ms.length === 1 && ms[0].v === 'front' && ms[0].a.join() === '-300,800' && ms[0].b.join() === '900,800', JSON.stringify(ms));
  await tap(m, await scr(m, 300, 800));
  ok('tapping a kept dimension picks it', (await m.evaluate(() => App.designUI.measureSel())) === ms[0].id);
  await m.tap('#dsQuick [data-dq="ms-del"]'); await m.waitForTimeout(350);
  ok('“지우기” removes it', (await m.evaluate(() => (App.design.current().ms || []).length)) === 0);
  await m.evaluate(() => App.actions.undo()); await m.waitForTimeout(300);
  ok('undo brings it back', (await m.evaluate(() => (App.design.current().ms || []).length)) === 1);
  const pdf = await m.evaluate(() => { try { return App.designOut.sheetCanvas(App.design.current()).canvas.toDataURL('image/png'); } catch (e) { return `ERR ${e}`; } });
  ok('the drawing sheet (PDF page) draws with the kept dimension', pdf.startsWith('data:image/png'), pdf.slice(0, 80));
  if (pdf.startsWith('data:image/png')) fs.writeFileSync(path.join(OUT, '86-sheet.png'), Buffer.from(pdf.split(',')[1], 'base64'));

  /* 평면(정면)에서 모양 그리기 — 점 넷 */
  await m.evaluate(() => App.ui.pickTool('dpen')); await m.waitForTimeout(300); await noToast(m);
  const n0 = await m.evaluate(() => App.design.current().parts.length);
  for (const [u, v] of [[500, 100], [800, 100], [800, 300], [503, 300]]) await tap(m, await scr(m, u, v));
  await m.tap('#dsQuick [data-dq="pen-done"]'); await m.waitForTimeout(400);
  const pn = await m.evaluate(() => { const ps = App.design.current().parts, q2 = ps[ps.length - 1]; return { n: ps.length, s: q2.s, ax: q2.ax, x: q2.x, z: q2.z, w: q2.w, h: q2.h }; });
  ok('drawing four points in the front view makes a board (the last point lines up with the first)', pn.n === n0 + 1 && pn.s === 'poly' && (pn.ax || 'y') === 'y' && pn.x === 500 && pn.z === 100 && pn.w === 300 && pn.h === 200, JSON.stringify(pn));

  /* 입체(3D)에서 모양 그리기: 뒤판의 앞면을 누르고 그 면 위에 점 넷 */
  await m.evaluate(() => { App.ui.pickTool('dselect'); App.designUI.select(null); App.designUI.setView('iso'); }); await m.waitForTimeout(1400); await noToast(m);
  const gl = await m.evaluate(() => App.design3d.state());
  await m.evaluate(() => App.ui.pickTool('dpen')); await m.waitForTimeout(400);
  const pt = await toast(m), vw = await m.evaluate(() => App.designDraw.viewNow());
  ok('3D: the shape tool stays in 3D and asks for a face', gl.on && gl.gl && /입체에서 그립니다/.test(pt) && vw === 'iso' && (await m.evaluate(() => App.design3d.active())), JSON.stringify([gl, pt, vw]));
  await noToast(m);
  const S3 = (p) => m.evaluate((P) => App.design3d.screenOf(P), p);
  await tap3(m, await S3([700, 18, 650])); await m.waitForTimeout(250);
  const pl = await m.evaluate(() => ({ ...App.design3d.pen.plane(), n: App.design3d.pen.count() }));
  ok('3D: tapping the back board picks its front face (no point yet)', !!pl && pl.ax === 'y' && pl.a === 18 && pl.out === -1 && pl.n === 0, JSON.stringify(pl));
  for (const P of [[300, 18, 450], [600, 18, 450], [600, 18, 700], [300, 18, 700]]) { await tap3(m, await S3(P)); await m.waitForTimeout(150); }
  const pp = await m.evaluate(() => App.design3d.pen.pts());
  ok('3D: the points land on that face (10 mm steps)', pp.length === 4 && JSON.stringify(pp) === JSON.stringify([[300, 450], [600, 450], [600, 700], [300, 700]]), JSON.stringify(pp));
  await shot(m, 'phone-3d-pen');
  const n1 = await m.evaluate(() => App.design.current().parts.length);
  await m.tap('#dsQuick [data-dq="pen-done"]'); await m.waitForTimeout(500);
  const p3 = await m.evaluate(() => { const ps = App.design.current().parts, q2 = ps[ps.length - 1]; return { n: ps.length, s: q2.s, ax: q2.ax, x: q2.x, y: q2.y, z: q2.z, w: q2.w, d: q2.d, h: q2.h, tool: App.ui.tool, sel: App.designUI.selected() === q2.id, on3d: App.design3d.active() }; });
  ok('3D: “완료” makes the board on the face (in front of it, 18 mm thick) and picks it', p3.n === n1 + 1 && p3.s === 'poly' && (p3.ax || 'y') === 'y' && p3.x === 300 && p3.y === 0 && p3.z === 450 && p3.w === 300 && p3.d === 18 && p3.h === 250 && p3.tool === 'dselect' && p3.sel && p3.on3d, JSON.stringify(p3));
  await shot(m, 'phone-3d-made');

  /* ══ 2) 예전(3.14) 도면을 열면: 둥근 판의 범위를 윤곽에 맞춤, 돌린 판은 보이는 자리 그대로 ══ */
  const c = await browser.newContext({ viewport: { width: 1280, height: 860 } }), p = await c.newPage(); watch(p);
  await p.goto(URL); await p.waitForTimeout(800);
  const exp = await p.evaluate(async ([P, rv]) => {
    await App.modes.set('design', true); await App.projects.create('옛 모양', 'design-blank');
    App.designUI.add('free', null, '옛 모양');
    const el = App.design.current(), D = App.design, R = D.planeRot('z', 30);
    const o1 = { id: 'o1', s: 'poly', ax: 'y', n: '정면판', m: 'ply18', x: 0, y: 0, z: 0, w: 448, d: 18, h: 573, pts: P, rv, user: true }; // 3.14: 조절점까지 둘러싼 네모
    const o2 = { ...o1, id: 'o2', x: 1000, rm: R };
    App.doc.transact('시험', () => App.doc.update(el.id, { parts: [o1, o2] }));
    // 3.14에서 보이던 자리: 돌리지 않은 윤곽을 예전 네모의 가운데로 돌림
    const flat = D.build({ kind: 'free', p: {}, parts: [{ ...o2, rm: undefined }] }).parts[0], c0 = [o2.x + o2.w / 2, o2.y + o2.d / 2, o2.z + o2.h / 2];
    const want = D.solidFaces(flat).map((f) => f.pts.map((pt) => D.rotAbout(R, c0, pt)));
    App.projects.saveNow();
    return want;
  }, [SHAPE, RV]);
  await p.reload(); await p.waitForTimeout(1300);
  const mg = await p.evaluate(() => {
    const el = App.design.current(), D = App.design, q1 = el.parts.find((x) => x.id === 'o1'), q2 = el.parts.find((x) => x.id === 'o2'), B = D.build(el), b2 = B.parts.find((x) => x.id === 'o2');
    const b1 = D.build({ kind: 'free', p: {}, parts: [q1] });
    return { name: App.projects.current.name, q1: [q1.x, q1.z, q1.w, q1.h], min: b1.min, size: b1.size, abs1: q1.pts.map(([u, v]) => [Math.round((q1.x + u) * 10) / 10, Math.round((q1.z + v) * 10) / 10]), faces: D.solidFaces(b2).map((f) => f.pts) };
  });
  ok('opening an older drawing fits the rounded board’s range to its outline', mg.name === '옛 모양' && near(mg.q1[0], mg.min[0]) && near(mg.q1[1], mg.min[2]) && near(mg.q1[2], mg.size.w) && near(mg.q1[3], mg.size.h), JSON.stringify(mg.q1.concat(mg.min, [mg.size.w, mg.size.h])));
  ok('…keeping its corner points', JSON.stringify(mg.abs1) === JSON.stringify(SHAPE), JSON.stringify(mg.abs1));
  let dmax = mg.faces.length === exp.length ? 0 : 99;
  mg.faces.forEach((f, i) => f.forEach((pt, j) => pt.forEach((v, k) => { const w = exp[i] && exp[i][j] ? exp[i][j][k] : NaN; dmax = Math.max(dmax, Math.abs(v - w) || (Number.isNaN(w) ? 99 : 0)); })));
  ok('…and a turned rounded board stays exactly where it was shown', dmax < 0.6, String(dmax));

  ok('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  const fail = results.filter((x) => x.startsWith('FAIL')).length;
  console.log(`check86: ${results.length - fail}/${results.length} passed`);
  process.exit(fail ? 1 : 0);
})();
