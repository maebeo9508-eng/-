// 3.19: 맞추기 · 같은 간격 · 묶기 — 함께 고른 부재의 끝·가운데 맞추기(가로·세로·깊이, 그림마다 이름이 맞게), 같은 간격(고르게 · 틈을 숫자로),
//       묶기(하나만 눌러도 묶음 전체 · 한 번 더 누르면 그 부재 하나 · Esc는 묶음으로 · 길게 누르기·Shift·상자도 묶음 단위),
//       묶음 복제·여러 벌은 새 묶음 · 지우다 하나 남으면 묶음 없어짐 · 묶음 풀기 · 묶음에서 빼기 · 저장 뒤에도 그대로 · 3D에서도 같게
// 쓰는 법: (cd www && python3 -m http.server 8765 --bind 127.0.0.1 &)  →  node tests/check90.js [그림 폴더]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.resolve(process.argv[2] || '.localtest/shots');
const URL = process.env.HJDM_URL || 'http://127.0.0.1:8765/index.html';
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const ok = (name, cond, extra = '') => { results.push(`${cond ? 'PASS' : 'FAIL'}  ${name} ${cond ? '' : extra}`); console.log(results[results.length - 1]); };
const J = (v) => JSON.stringify(v);
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const watch = (pg) => { pg.on('pageerror', (e) => errors.push(String(e.stack))); pg.on('console', (m) => { if (m.type() === 'error' && !/GL Driver|GPU stall|WebGL/.test(m.text())) errors.push(m.text()); }); };
  const shot = (pg, name) => pg.screenshot({ path: path.join(OUT, `90-${name}.png`) });
  const noToast = (pg) => pg.evaluate(() => { document.querySelectorAll('#toast, #toolHint').forEach((t) => t.classList.remove('is-show')); });
  const toastText = (pg) => pg.evaluate(() => { const t = document.getElementById('toast'); return t ? t.textContent.trim() : ''; });
  const parts = (pg) => pg.evaluate(() => JSON.parse(JSON.stringify(App.design.current().parts)));
  const part = (pg, id) => pg.evaluate((i) => JSON.parse(JSON.stringify(App.design.current().parts.find((x) => x.id === i) || null)), id);
  const val = (pg, k, ids) => pg.evaluate(([K, I]) => I.map((i) => { const q = App.design.current().parts.find((x) => x.id === i); return q ? q[K] : null; }), [k, ids]);
  const picked = (pg) => pg.evaluate(() => App.designUI.picked().slice().sort());
  const state = (pg) => pg.evaluate(() => { const b = document.getElementById('dsQuick'); return { st: b.dataset.state, text: b.textContent.replace(/\s+/g, ' ').trim(), sel: App.designUI.selected(), pm: App.designUI.pickMode(), n: App.designUI.picked().length, grp: !!App.designUI.pickGroup() }; });
  const scr = (pg, u, v, vw = 'front') => pg.evaluate(([U, V, W]) => { const el = App.design.current(), p = App.designDraw.paperOf(App.designDraw.layout(el), W, U, V), s = App.plan.view.toScreen(p.x, p.y), r = App.plan.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [u, v, vw]);
  const ptr = (pg, type, x, y, id = 5) => pg.evaluate(([t, X, Y, I]) => { App.plan.canvas.dispatchEvent(new PointerEvent(t, { pointerId: I, pointerType: 'touch', clientX: X, clientY: Y, bubbles: true, isPrimary: true, button: 0, buttons: t === 'pointerup' ? 0 : 1 })); }, [type, x, y, id]);
  const tap = async (pg, p) => { await ptr(pg, 'pointerdown', p.x, p.y); await pg.waitForTimeout(40); await ptr(pg, 'pointerup', p.x, p.y); await pg.waitForTimeout(350); };
  const drag = async (pg, a, b, n = 8) => { await ptr(pg, 'pointerdown', a.x, a.y); await pg.waitForTimeout(40); for (let i = 1; i <= n; i++) { await ptr(pg, 'pointermove', a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n); await pg.waitForTimeout(25); } await ptr(pg, 'pointerup', b.x, b.y); await pg.waitForTimeout(400); };
  const quick = (pg, dq, k) => pg.evaluate(([d, kk]) => { const b = document.querySelector(`#dsQuick [data-dq="${d}"]${kk ? `[data-k="${kk}"]` : ''}`); if (!b) return false; b.click(); return true; }, [dq, k]);
  const setParts = async (pg, list, pick, view = 'front') => { await pg.evaluate(([L, s, v]) => { const el = App.design.current(); App.designUI.select(null); App.designUI.setPickMode(false); App.doc.transact('시험', () => App.doc.update(el.id, { parts: L })); App.designUI.select(s); App.designUI.setView(v); App.plan.fitToContent(); }, [list, pick, view]); await pg.waitForTimeout(1200); await noToast(pg); };
  const openMore = async (pg) => { const e = await pg.getAttribute('#dsQuick [data-dq="more"]', 'aria-expanded'); if (e !== 'true') await quick(pg, 'more'); await pg.waitForTimeout(300); };
  const undo = async (pg) => { await pg.evaluate(() => App.actions.undo()); await pg.waitForTimeout(300); };
  /** 맞추기 창을 열고 그 안의 단추를 누름 (sel: CSS) — 창을 연 뒤의 모습을 먼저 돌려줌 */
  const alignOpen = async (pg) => { await openMore(pg); await quick(pg, 'palign'); await pg.waitForTimeout(350); };
  const dlgClick = async (pg, css) => { await pg.evaluate((c) => document.querySelector(`#dialogBody ${c}`).click(), css); await pg.waitForTimeout(350); };
  const align = async (pg, css, gap) => { await alignOpen(pg); if (gap != null) await pg.fill('#dsAlGap', String(gap)); await dlgClick(pg, css); };
  const rows = (pg) => pg.evaluate(() => [...document.querySelectorAll('#dialogBody .ds-al-row')].slice(0, 3).map((r) => [...r.querySelectorAll('[data-al]')].map((b) => b.textContent.trim())));
  const BOX = (id, n, x, y, z, w, d, h, m = 'ply18') => ({ id, s: 'box', n, m, user: true, x, y, z, w, d, h });
  // 수납장: 옆판 둘 · 천판 · 지판 + 폭·높이가 제각각인 선반 셋
  const CAB = [BOX('lp', '옆판', 0, 0, 0, 18, 400, 720), BOX('rp', '옆판', 782, 0, 0, 18, 400, 720), BOX('tp', '천판', 18, 0, 702, 764, 400, 18), BOX('bp', '지판', 18, 0, 0, 764, 400, 18),
    BOX('s1', '선반 1', 18, 0, 150, 764, 380, 18), BOX('s2', '선반 2', 100, 0, 300, 500, 380, 18), BOX('s3', '선반 3', 50, 20, 560, 600, 380, 18)];
  const at = { lp: [9, 500], s1: [250, 159], s2: [350, 309], s3: [350, 569] }; // 정면에서 부재 위의 한 점 (x, z)

  /* ══ 1) 휴대폰 ══ */
  const mc = await browser.newContext({ viewport: { width: 412, height: 890 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await mc.addInitScript(() => { try { localStorage.setItem('hjdm.foldHint', '1'); } catch (e) { /* */ } });
  const m = await mc.newPage(); watch(m);
  await m.goto(URL); await m.waitForTimeout(900);
  await m.evaluate(async () => { await App.modes.set('design', true); await App.projects.create('맞추기', 'design-blank'); App.designUI.add('free', null, '수납장'); App.ui.pickTool('dselect'); App.pointerTouch = true; });
  await m.waitForTimeout(400);
  await setParts(m, CAB, null);

  /* 더보기 줄: 더 고르기 · 모두 · 맞추기 · 묶기 · 여러 개 · 자재·색 (세 개씩 두 줄) */
  await m.evaluate(() => App.designUI.setPicks(['s1', 's2', 's3'])); await m.waitForTimeout(300);
  await openMore(m);
  const ops = await m.evaluate(() => { const bs = [...document.querySelectorAll('#dsQuick .ds-q-ops .btn')]; return { t: bs.map((b) => b.textContent.trim()), rows: new Set(bs.map((b) => Math.round(b.getBoundingClientRect().top))).size, r: Math.max(...bs.map((b) => Math.round(b.getBoundingClientRect().right))), clip: bs.some((b) => b.scrollWidth > b.clientWidth + 1) }; });
  ok('phone: the picked group’s “더보기” row is 더 고르기 · 모두 · 맞추기 · 묶기 · 여러 개 · 자재·색 · 숨김·잠금 · 부품 저장 (3.20: four a line, two lines, fitting)', J(ops.t) === J(['더 고르기', '모두', '맞추기', '묶기', '여러 개', '자재·색', '숨김·잠금', '부품 저장']) && ops.rows === 2 && ops.r <= 412 && !ops.clip, J(ops));

  /* 맞추기 창: 정면도에서 가로(왼쪽·가운데·오른쪽) · 세로(위·가운데·아래) · 깊이(앞·가운데·뒤) */
  await alignOpen(m);
  const dl = await m.evaluate(() => { const d = document.querySelector('#dialog .modal-card, #dialog > div') || document.getElementById('dialog'); const bs = [...document.querySelectorAll('#dialogBody .btn')]; return { title: document.getElementById('dialogTitle').textContent, n: bs.length, clip: bs.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent), r: Math.max(...bs.map((b) => Math.round(b.getBoundingClientRect().right))), sp: [...document.querySelectorAll('#dialogBody [data-sp]')].map((b) => b.textContent.trim() + (b.classList.contains('btn-primary') ? '*' : '')), fl: document.querySelectorAll('#dialogBody [data-fl]').length }; });
  const R0 = await rows(m);
  ok('phone: “맞추기” opens one dialog: 맞추기 — 부재 3개', /맞추기 — 부재 3개/.test(dl.title), J(dl));
  ok('…its rows are named for the front view: 왼쪽·가운데·오른쪽 / 위·가운데·아래 / 앞·가운데·뒤', J(R0) === J([['왼쪽', '가운데', '오른쪽'], ['위', '가운데', '아래'], ['앞', '가운데', '뒤']]), J(R0));
  ok('…with 같은 간격 (가로로 · 세로로 — the way the shelves spread is the default) and both flips, nothing clipped on the phone', J(dl.sp) === J(['가로로 ↔', '세로로 ↕*']) && dl.fl === 2 && !dl.clip.length && dl.r <= 412, J(dl));
  await shot(m, 'phone-dialog');
  await dlgClick(m, '[data-al="h"][data-s="-1"]');
  let x = await val(m, 'x', ['s1', 's2', 's3']);
  ok('phone: 왼쪽 lines up the left ends of the three shelves (18)', J(x) === J([18, 18, 18]), J(x));
  ok('…and says so', /왼쪽 끝을 맞췄습니다/.test(await toastText(m)), await toastText(m));
  await undo(m);
  x = await val(m, 'x', ['s1', 's2', 's3']);
  ok('…one undo puts all three back', J(x) === J([18, 100, 50]), J(x));
  await align(m, '[data-al="h"][data-s="1"]');
  x = await val(m, 'x', ['s1', 's2', 's3']);
  ok('phone: 오른쪽 lines up the right ends at 782', J(x) === J([18, 282, 182]), J(x));
  await undo(m);
  await align(m, '[data-al="h"][data-s="0"]');
  x = await val(m, 'x', ['s1', 's2', 's3']);
  ok('phone: 가운데 centres them on the middle of the three (400)', J(x) === J([18, 150, 100]), J(x));
  await undo(m);
  await align(m, '[data-al="d"][data-s="-1"]');
  let y = await val(m, 'y', ['s1', 's2', 's3']);
  ok('phone: 깊이 · 뒤 pushes them flush with the back (to 400)', J(y) === J([20, 20, 20]), J(y));
  await undo(m);
  await align(m, '[data-al="v"][data-s="1"]');
  let z = await val(m, 'z', ['s1', 's2', 's3']);
  ok('phone: 세로 · 위 lifts them to the top one', J(z) === J([560, 560, 560]), J(z));
  await undo(m);

  /* 같은 간격 */
  await m.evaluate(() => App.designUI.setPicks(['bp', 's1', 's2', 's3', 'tp'])); await m.waitForTimeout(300);
  await align(m, '[data-sp="v"]');
  z = await val(m, 'z', ['bp', 's1', 's2', 's3', 'tp']);
  ok('phone: 세로로 같은 간격 between the bottom and top keeps them and spaces the shelves evenly (gap 157.5)', J(z) === J([0, 175.5, 351, 526.5, 702]), J(z));
  ok('…and says the gap', /157\.5/.test(await toastText(m)), await toastText(m));
  await undo(m);
  await m.evaluate(() => App.designUI.setPicks(['s1', 's2', 's3'])); await m.waitForTimeout(300);
  await align(m, '[data-sp="v"]', 100);
  z = await val(m, 'z', ['s1', 's2', 's3']);
  ok('phone: a typed gap of 100 stacks them from the lowest one (150 · 268 · 386)', J(z) === J([150, 268, 386]), J(z));
  await undo(m);
  await m.evaluate(() => App.designUI.setPicks(['s1', 's2'])); await m.waitForTimeout(300);
  await align(m, '[data-sp="v"]');
  z = await val(m, 'z', ['s1', 's2']);
  ok('phone: even spacing needs three — with two it changes nothing and says to type a gap', J(z) === J([150, 300]) && /셋 이상/.test(await toastText(m)), J([z, await toastText(m)]));
  await noToast(m);

  /* 묶기 */
  await m.evaluate(() => App.designUI.setPicks(['s2', 's3'])); await m.waitForTimeout(300);
  await openMore(m);
  await quick(m, 'pgroup'); await m.waitForTimeout(400);
  let g2 = await val(m, 'gp', ['s2', 's3']), s = await state(m);
  ok('phone: 묶기 ties the two shelves into one group', !!g2[0] && g2[0] === g2[1], J(g2));
  ok('…the bar then says “묶음 2개” and offers 묶음 풀기', /묶음 2개/.test(s.text) && /묶음 풀기/.test(s.text) && s.grp, J(s));
  await noToast(m);
  await shot(m, 'phone-grouped');
  await quick(m, 'pclose'); await m.waitForTimeout(300);
  await tap(m, await scr(m, ...at.s2));
  s = await state(m);
  ok('phone: a tap on one shelf of the group picks the whole group', J(await picked(m)) === J(['s2', 's3']) && s.grp && /묶음 2개/.test(s.text), J([await picked(m), s]));
  await noToast(m);
  let z0 = await val(m, 'z', ['s2', 's3']);
  const a2 = await scr(m, ...at.s2), b2 = await scr(m, at.s2[0], at.s2[1] + 100);
  await drag(m, a2, b2);
  let z1 = await val(m, 'z', ['s2', 's3']);
  ok('phone: dragging it lifts both shelves by the same amount (the upper one may snap under the top board)', z1[0] - z0[0] >= 80 && z1[0] - z0[0] <= 130 && z1[1] - z0[1] === z1[0] - z0[0], J([z0, z1]));
  await undo(m);
  await m.evaluate(() => App.designUI.tapPart('s2')); await m.waitForTimeout(300); await noToast(m);
  await tap(m, await scr(m, ...at.s2));
  s = await state(m);
  ok('phone: tapping a shelf of the picked group again goes inside it — just that shelf', !s.n && s.sel === 's2' && s.st === 'part', J(s));
  await noToast(m);
  z0 = await val(m, 'z', ['s2', 's3']);
  await drag(m, await scr(m, ...at.s2), await scr(m, at.s2[0], at.s2[1] + 100));
  z1 = await val(m, 'z', ['s2', 's3']);
  ok('…then dragging moves only that shelf', z1[0] - z0[0] >= 80 && z1[1] === z0[1], J([z0, z1]));
  await undo(m);
  await m.evaluate(() => App.designUI.select('s2')); await m.waitForTimeout(300);
  await quick(m, 'edit'); await m.waitForTimeout(600);
  const pane = await m.evaluate(() => { const p = document.getElementById('dsPart'); const n = p && p.querySelector('.ds-gp-note'); return n ? n.textContent.replace(/\s+/g, ' ').trim() : null; });
  await shot(m, 'phone-inside');
  await m.evaluate(() => { if (App.ui.sheet && App.ui.sheet.isOpen()) App.ui.sheet.set(0); }); await m.waitForTimeout(300);
  ok('…its edit panel says it is in a group (묶음 안 · 묶음 고르기 · 묶음에서 빼기)', pane && /묶음 안/.test(pane) && /묶음 고르기/.test(pane) && /묶음에서 빼기/.test(pane), J(pane));
  await m.evaluate(() => App.tools.escape()); await m.waitForTimeout(300);
  ok('…Esc steps out to the whole group', J(await picked(m)) === J(['s2', 's3']), J(await picked(m)));
  await m.evaluate(() => App.tools.escape()); await m.waitForTimeout(300);
  s = await state(m);
  ok('…Esc again lets go', !s.n && !s.sel, J(s));

  /* 길게 누르기 · 더 고르기도 묶음 단위 */
  const p3 = await scr(m, ...at.s3);
  await ptr(m, 'pointerdown', p3.x, p3.y); await m.waitForTimeout(650); await ptr(m, 'pointerup', p3.x, p3.y); await m.waitForTimeout(350);
  s = await state(m);
  ok('phone: a long press on a grouped shelf turns picking-together on with the whole group', s.pm && J(await picked(m)) === J(['s2', 's3']), J([s, await picked(m)]));
  await noToast(m);
  await tap(m, await scr(m, ...at.s1));
  ok('…a tap on another shelf adds it', J(await picked(m)) === J(['s1', 's2', 's3']), J(await picked(m)));
  await tap(m, await scr(m, ...at.s2));
  s = await state(m);
  ok('…a tap on the group takes the whole group out again', !s.n && s.sel === 's1', J([s, await picked(m)]));
  await m.evaluate(() => { App.tools.escape(); App.tools.escape(); App.tools.escape(); }); await m.waitForTimeout(300);

  /* 맞추기: 묶음은 한 덩어리 · 묶음 하나만 고르면 그 안의 부재끼리 */
  await m.evaluate(() => App.designUI.setPicks(['s1', 's2', 's3'])); await m.waitForTimeout(300);
  await align(m, '[data-al="h"][data-s="-1"]');
  x = await val(m, 'x', ['s1', 's2', 's3']);
  ok('phone: 왼쪽 with a shelf and the group moves the group as one piece (its left end to 18, shapes kept)', J(x) === J([18, 68, 18]), J(x));
  await undo(m);
  await m.evaluate(() => App.designUI.tapPart('s3')); await m.waitForTimeout(300);
  await align(m, '[data-al="h"][data-s="-1"]');
  x = await val(m, 'x', ['s2', 's3']);
  ok('phone: with only the group picked, 왼쪽 lines up the shelves inside it', J(x) === J([50, 50]), J(x));
  await undo(m);

  /* 복제 · 여러 벌 · 지우기 */
  await m.evaluate(() => App.designUI.tapPart('s2')); await m.waitForTimeout(300);
  await quick(m, 'dup'); await m.waitForTimeout(400); await noToast(m);
  let all = await parts(m), pk = await picked(m);
  const cps = all.filter((q) => pk.includes(q.id));
  ok('phone: 복제 of the group makes a new group of two (its own group, picked)', all.length === 9 && cps.length === 2 && cps[0].gp && cps[0].gp === cps[1].gp && cps[0].gp !== g2[0] && (await state(m)).grp, J(cps.map((q) => [q.id, q.gp])));
  await undo(m);
  await m.evaluate(() => App.designUI.tapPart('s2')); await m.waitForTimeout(300);
  await openMore(m);
  await quick(m, 'array'); await m.waitForTimeout(400);
  const arrTitle = await m.evaluate(() => document.getElementById('dialogTitle').textContent);
  await m.fill('#dsArrN', '2'); await m.evaluate(() => document.querySelector('#dialogFoot [data-id="ok"]').click()); await m.waitForTimeout(500); await noToast(m);
  all = await parts(m);
  const nw = all.filter((q) => !CAB.some((c) => c.id === q.id)), gps = [...new Set(nw.map((q) => q.gp))];
  ok('phone: 여러 개 on the group lays out two more sets — each a group of its own', /여러 벌 늘어놓기 — 묶음 2개/.test(arrTitle) && nw.length === 4 && gps.length === 2 && gps.every((g) => g && g !== g2[0] && nw.filter((q) => q.gp === g).length === 2), J([arrTitle, nw.map((q) => [q.n, q.gp])]));
  await undo(m);
  await m.evaluate(() => { App.designUI.tapPart('s2'); App.designUI.reducePick('s2'); }); await m.waitForTimeout(300);
  await quick(m, 'del'); await m.waitForTimeout(400);
  const s3d = await part(m, 's3');
  ok('phone: deleting one shelf of a two-shelf group leaves the other without a group', !(await part(m, 's2')) && s3d && !s3d.gp, J(s3d));
  await undo(m);
  g2 = await val(m, 'gp', ['s2', 's3']);
  ok('…undo brings it back, grouped again', !!g2[0] && g2[0] === g2[1], J(g2));

  /* 묶음 풀기 */
  await m.evaluate(() => App.designUI.tapPart('s2')); await m.waitForTimeout(300);
  await openMore(m);
  await quick(m, 'pgroup'); await m.waitForTimeout(400);
  s = await state(m);
  ok('phone: 묶음 풀기 takes the group mark off both shelves', J(await val(m, 'gp', ['s2', 's3'])) === J([null, null]), J(await val(m, 'gp', ['s2', 's3'])));
  ok('…the bar is back to “부재 2개” with 묶기', /부재 2개/.test(s.text) && /묶기/.test(s.text) && !s.grp && s.n === 2, J(s));
  await undo(m);
  s = await state(m);
  ok('…undo groups them again (bar “묶음 2개”)', /묶음 2개/.test(s.text) && s.grp, J(s));
  await noToast(m);

  /* 평면도에서는 세로가 뒤·앞, 깊이가 위·아래 */
  await m.evaluate(() => App.designUI.setView('top')); await m.waitForTimeout(500);
  await m.evaluate(() => App.designUI.setPicks(['s1', 's2', 's3'])); await m.waitForTimeout(300);
  await alignOpen(m);
  const R1 = await rows(m);
  ok('phone (plan view): the rows read 왼쪽·가운데·오른쪽 / 뒤·가운데·앞 / 위·가운데·아래', J(R1) === J([['왼쪽', '가운데', '오른쪽'], ['뒤', '가운데', '앞'], ['위', '가운데', '아래']]), J(R1));
  await m.evaluate(() => document.querySelector('#dialogFoot [data-id="close"]').click()); await m.waitForTimeout(300);
  await m.evaluate(() => App.designUI.setView('front')); await m.waitForTimeout(500);

  /* 360px 휴대폰: 줄이 잘리지 않음 */
  await m.setViewportSize({ width: 360, height: 780 }); await m.waitForTimeout(500);
  await m.evaluate(() => { App.designUI.select(null); App.designUI.tapPart('s2'); }); await m.waitForTimeout(400);
  await openMore(m);
  const o360 = await m.evaluate(() => { const bs = [...document.querySelectorAll('#dsQuick .ds-q-ops .btn')]; return { t: bs.map((b) => b.textContent.trim()), rows: new Set(bs.map((b) => Math.round(b.getBoundingClientRect().top))).size, r: Math.max(...bs.map((b) => Math.round(b.getBoundingClientRect().right))), clip: bs.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent.trim()), h: Math.min(...bs.map((b) => Math.round(b.getBoundingClientRect().height))), w: document.documentElement.scrollWidth }; });
  ok('phone 360px: the group’s row (… 맞추기 · 묶음 풀기 · 여러 개 …) fits, labels not clipped, finger sized', o360.t.includes('묶음 풀기') && o360.rows === 2 && o360.r <= 360 && !o360.clip.length && o360.h >= 40 && o360.w <= 361, J(o360));
  await noToast(m);
  await shot(m, 'phone-360');
  await alignOpen(m);
  const d360 = await m.evaluate(() => { const bs = [...document.querySelectorAll('#dialogBody .btn')]; return { clip: bs.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent.trim()), r: Math.max(...bs.map((b) => Math.round(b.getBoundingClientRect().right))) }; });
  ok('phone 360px: the 맞추기 dialog fits too', !d360.clip.length && d360.r <= 360, J(d360));
  await shot(m, 'phone-360-dialog');
  await m.evaluate(() => document.querySelector('#dialogFoot [data-id="close"]').click()); await m.waitForTimeout(300);

  /* ══ 2) PC ══ */
  const pc = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const p = await pc.newPage(); watch(p);
  await p.goto(URL); await p.waitForTimeout(900);
  await p.evaluate(async () => { await App.modes.set('design', true); await App.projects.create('묶기 PC', 'design-blank'); App.designUI.add('free', null, '수납장'); App.ui.pickTool('dselect'); });
  await p.waitForTimeout(400);
  await setParts(p, CAB, null);
  const click = async (pt, mod) => { if (mod) await p.keyboard.down(mod); await p.mouse.click(pt.x, pt.y); if (mod) await p.keyboard.up(mod); await p.waitForTimeout(300); };
  await click(await scr(p, ...at.s1));
  await click(await scr(p, ...at.s2), 'Shift');
  await click(await scr(p, ...at.s3), 'Shift');
  await p.keyboard.press('Control+g'); await p.waitForTimeout(400);
  const g3 = await val(p, 'gp', ['s1', 's2', 's3']);
  s = await state(p);
  ok('PC: Shift+click three shelves, Ctrl+G ties them into one group', !!g3[0] && g3.every((g) => g === g3[0]) && /묶음 3개/.test(s.text), J([g3, s.text]));
  const foot = await p.evaluate(() => { const q = document.getElementById('dsPart'); return q ? { head: q.querySelector('.ds-ph').textContent.replace(/\s+/g, ' ').trim(), foot: [...q.querySelectorAll('.ds-pick-foot .btn')].map((b) => b.textContent.trim()), out: q.querySelectorAll('.ds-pick-out').length } : null; });
  ok('PC: the side panel says 묶음 3개 with 맞추기 · 묶음 풀기 · 함께 복제 · 내 부품에 저장 · 뒤집기 · 모두 지우기 (no 빼기 buttons in a group)', foot && /묶음 3개/.test(foot.head) && J(foot.foot) === J(['맞추기', '묶음 풀기', '함께 복제', '내 부품에 저장', '좌우 뒤집기', '위아래 뒤집기', '모두 지우기']) && foot.out === 0, J(foot));
  await noToast(p);
  await shot(p, 'pc-group');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await click(await scr(p, ...at.s1));
  ok('PC: a click on one grouped shelf picks all three', J(await picked(p)) === J(['s1', 's2', 's3']), J(await picked(p)));
  await click(await scr(p, ...at.s1));
  s = await state(p);
  ok('…a second click goes inside: just that shelf', !s.n && s.sel === 's1', J(s));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  ok('…Esc steps back out to the group', J(await picked(p)) === J(['s1', 's2', 's3']), J(await picked(p)));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  /* 상자로 고르기: 묶음은 통째로 감쌀 때만 */
  const boxDrag = async (u0, v0, u1, v1) => { const a = await scr(p, u0, v0), b = await scr(p, u1, v1); await p.keyboard.down('Shift'); await p.mouse.move(a.x, a.y); await p.mouse.down(); for (let i = 1; i <= 8; i++) { await p.mouse.move(a.x + ((b.x - a.x) * i) / 8, a.y + ((b.y - a.y) * i) / 8); await p.waitForTimeout(25); } await p.mouse.up(); await p.keyboard.up('Shift'); await p.waitForTimeout(400); };
  await boxDrag(-60, 340, 860, 130);
  ok('PC: a Shift+box around only two of the grouped shelves picks nothing and says to wrap the whole group', !(await picked(p)).length && /통째로/.test(await toastText(p)), J([await picked(p), await toastText(p)]));
  await noToast(p);
  await boxDrag(-60, 600, 860, 130);
  ok('…a box around all three picks the group', J(await picked(p)) === J(['s1', 's2', 's3']) && (await state(p)).grp, J(await picked(p)));
  await p.keyboard.press('Control+Shift+g'); await p.waitForTimeout(400);
  s = await state(p);
  ok('PC: Ctrl+Shift+G ungroups them (still picked, “부재 3개”)', J(await val(p, 'gp', ['s1', 's2', 's3'])) === J([null, null, null]) && /부재 3개/.test(s.text), J([await val(p, 'gp', ['s1', 's2', 's3']), s.text]));
  await p.keyboard.press('Control+z'); await p.waitForTimeout(400);
  ok('…Ctrl+Z groups them again', (await val(p, 'gp', ['s1', 's2', 's3'])).every((g) => g && g === g3[0]), J(await val(p, 'gp', ['s1', 's2', 's3'])));
  /* 묶음에서 빼기 */
  await p.evaluate(() => { App.designUI.tapPart('s1'); App.designUI.reducePick('s1'); }); await p.waitForTimeout(400);
  await p.evaluate(() => document.querySelector('#dsPart [data-act="ds-gp-out"]').click()); await p.waitForTimeout(400);
  let gg = await val(p, 'gp', ['s1', 's2', 's3']);
  ok('PC: “묶음에서 빼기” takes one shelf out, the other two stay grouped', !gg[0] && gg[1] && gg[1] === gg[2], J(gg));
  await p.evaluate(() => { App.designUI.tapPart('s2'); App.designUI.reducePick('s2'); }); await p.waitForTimeout(400);
  await p.evaluate(() => document.querySelector('#dsPart [data-act="ds-gp-out"]').click()); await p.waitForTimeout(400);
  gg = await val(p, 'gp', ['s1', 's2', 's3']);
  ok('…taking out one more leaves no group of one', J(gg) === J([null, null, null]), J(gg));
  await p.keyboard.press('Control+z'); await p.waitForTimeout(300); await p.keyboard.press('Control+z'); await p.waitForTimeout(300);
  /* Enter: 틈 칸에 숫자 → 퍼진 쪽(세로)으로 */
  await p.evaluate(() => { App.designUI.select(null); App.designUI.tapPart('s1'); }); await p.waitForTimeout(300); // (안에 들어가 있으면 같은 묶음의 다른 것을 눌러도 그것 하나라서 먼저 풂)
  await alignOpen(p);
  await p.fill('#dsAlGap', '50'); await p.press('#dsAlGap', 'Enter'); await p.waitForTimeout(400);
  z = await val(p, 'z', ['s1', 's2', 's3']);
  ok('PC: typing 50 in the gap and Enter stacks the group’s shelves 50 apart, upward (150 · 218 · 286)', J(z) === J([150, 218, 286]), J(z));
  await p.keyboard.press('Control+z'); await p.waitForTimeout(300);
  /* 저장했다 다시 열어도 묶음 그대로 */
  await p.evaluate(() => App.projects.saveNow()); await p.waitForTimeout(300);
  await p.reload(); await p.waitForTimeout(1500);
  const after = await p.evaluate(() => { const el = App.design.current(); return el ? { n: el.name, g: ['s1', 's2', 's3'].map((i) => (el.parts.find((q) => q.id === i) || {}).gp || null), b: ['s1', 's2', 's3'].map((i) => (App.design.build(el).parts.find((q) => q.id === i) || {}).gp || null) } : null; });
  ok('PC: after saving and opening again the three shelves are still one group (also in the built parts)', after && after.g.every((g) => g && g === after.g[0]) && J(after.b) === J(after.g), J(after));
  await p.evaluate(() => { App.modes.set('design', true); App.ui.pickTool('dselect'); App.designUI.setView('front'); App.plan.fitToContent(); }); await p.waitForTimeout(800);

  /* 3D: 누르면 묶음, 한 번 더 누르면 그것 하나 */
  await p.evaluate(() => { App.designUI.select(null); App.designUI.setView('iso'); }); await p.waitForTimeout(1500);
  const has3d = await p.evaluate(() => !!(App.design3d && App.design3d.state().gl));
  if (has3d) {
    const pt = await p.evaluate(() => { const q = App.design.current().parts.find((x) => x.id === 's2'); const r = document.getElementById('ds3dView').getBoundingClientRect(); for (const f of [0.3, 0.5, 0.7, 0.2]) { const s0 = App.design3d.screenOf([q.x + q.w * f, q.y + 10, q.z + q.h]); const hit = App.design3d.pickAll(s0.x - r.left, s0.y - r.top).map((x) => x.q.id); if (hit[0] === 's2') return s0; } return null; });
    if (pt) {
      await p.mouse.click(pt.x, pt.y); await p.waitForTimeout(500);
      ok('3D: a click on a grouped shelf picks the whole group', J(await picked(p)) === J(['s1', 's2', 's3']), J(await picked(p)));
      await noToast(p);
      await shot(p, '3d-group');
      await p.mouse.click(pt.x, pt.y); await p.waitForTimeout(500);
      s = await state(p);
      ok('…a second click goes inside: just that shelf', !s.n && s.sel === 's2', J(s));
    } else ok('3D: no clear spot on the shelf to click — skipped', true);
  } else ok('3D view could not start (no WebGL) — skipped', true);
  await p.evaluate(() => App.designUI.setView('front')); await p.waitForTimeout(300);

  ok('no page errors', !errors.length, errors.join('\n').slice(0, 1500));
  await browser.close();
  const fail = results.filter((r) => r.startsWith('FAIL')).length;
  console.log(`\n${results.length - fail}/${results.length} passed`);
  process.exit(fail ? 1 : 0);
})();
