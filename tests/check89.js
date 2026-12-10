// 3.18: 여러 부재 같이 고르기 (3.19: 뒤집기는 ‘맞추기’ 창으로 옮김) — 휴대폰(더보기 → 함께 고르기 · 길게 누르기 · 빈 곳을 끌어 상자), PC(Shift·Ctrl+누르기 · Shift+끌기 상자 · Ctrl+A),
//       고른 묶음을 같이 옮기기(끌기·화살표·조금씩) · 복제 · 지우기 · 좌우/위아래 뒤집기 · 자재·마감 색 · 편집 칸(목록·자리) · 둘레 치수 글자,
//       3D에서 Shift+누르기·같이 끌기, 고른 부재의 치수 글자와 화살표 단추가 겹치지 않음
// 쓰는 법: (cd www && python3 -m http.server 8765 --bind 127.0.0.1 &)  →  node tests/check89.js [그림 폴더]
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
  const shot = (pg, name) => pg.screenshot({ path: path.join(OUT, `89-${name}.png`) });
  const noToast = (pg) => pg.evaluate(() => { document.querySelectorAll('#toast, #toolHint').forEach((t) => t.classList.remove('is-show')); });
  const parts = (pg) => pg.evaluate(() => JSON.parse(JSON.stringify(App.design.current().parts)));
  const part = (pg, id) => pg.evaluate((i) => JSON.parse(JSON.stringify(App.design.current().parts.find((x) => x.id === i) || null)), id);
  const picked = (pg) => pg.evaluate(() => App.designUI.picked().slice().sort());
  const state = (pg) => pg.evaluate(() => { const b = document.getElementById('dsQuick'); return { st: b.dataset.state, text: b.textContent.replace(/\s+/g, ' ').trim(), sel: App.designUI.selected(), pm: App.designUI.pickMode(), n: App.designUI.picked().length }; });
  /** 설계 좌표(그 그림의 가로·세로 mm) → 화면 */
  const scr = (pg, u, v, vw = 'front') => pg.evaluate(([U, V, W]) => { const el = App.design.current(), p = App.designDraw.paperOf(App.designDraw.layout(el), W, U, V), s = App.plan.view.toScreen(p.x, p.y), r = App.plan.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [u, v, vw]);
  const ptr = (pg, type, x, y, id = 5) => pg.evaluate(([t, X, Y, I]) => { App.plan.canvas.dispatchEvent(new PointerEvent(t, { pointerId: I, pointerType: 'touch', clientX: X, clientY: Y, bubbles: true, isPrimary: true, button: 0, buttons: t === 'pointerup' ? 0 : 1 })); }, [type, x, y, id]);
  const tap = async (pg, p) => { await ptr(pg, 'pointerdown', p.x, p.y); await pg.waitForTimeout(40); await ptr(pg, 'pointerup', p.x, p.y); await pg.waitForTimeout(350); };
  const drag = async (pg, a, b, n = 8) => { await ptr(pg, 'pointerdown', a.x, a.y); await pg.waitForTimeout(40); for (let i = 1; i <= n; i++) { await ptr(pg, 'pointermove', a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n); await pg.waitForTimeout(25); } await ptr(pg, 'pointerup', b.x, b.y); await pg.waitForTimeout(400); };
  const quick = (pg, dq, k) => pg.evaluate(([d, kk]) => { const b = document.querySelector(`#dsQuick [data-dq="${d}"]${kk ? `[data-k="${kk}"]` : ''}`); if (!b) return false; b.click(); return true; }, [dq, k]);
  const setParts = async (pg, list, pick, view = 'front') => { await pg.evaluate(([L, s, v]) => { const el = App.design.current(); App.designUI.select(null); App.designUI.setPickMode(false); App.doc.transact('시험', () => App.doc.update(el.id, { parts: L })); App.designUI.select(s); App.designUI.setView(v); App.plan.fitToContent(); }, [list, pick, view]); await pg.waitForTimeout(1200); await noToast(pg); };
  /** 3.19: 뒤집기는 더보기의 ‘맞추기’ 창 안에 */
  const flipVia = async (pg, k) => { await openMore(pg); await quick(pg, 'palign'); await pg.waitForTimeout(300); await pg.evaluate((kk) => document.querySelector(`#dialogBody [data-fl="${kk}"]`).click(), k); await pg.waitForTimeout(350); };
  const openMore = async (pg) => { const e = await pg.getAttribute('#dsQuick [data-dq="more"]', 'aria-expanded'); if (e !== 'true') await quick(pg, 'more'); await pg.waitForTimeout(300); };
  /** 고른 부재의 화살표·돌리기 손잡이가 치수 글자에 겹치는지 (화면 픽셀로 잼): 겹치는 것들 */
  const overlaps = (pg, touch) => pg.evaluate((T) => {
    const R = App.designDraw.labelRects(), sc = App.plan.view.scale, rad = ((T ? 12 : 9) + 1) / sc, out = [];
    App.designUI.handles().filter((h) => h.kind === 'arw' || h.kind === 'turn').forEach((h) => R.forEach((r) => {
      const cx = Math.max(r.x0, Math.min(h.x, r.x1)), cy = Math.max(r.y0, Math.min(h.y, r.y1));
      if (Math.hypot(h.x - cx, h.y - cy) < rad) out.push(`${h.kind}${h.ax != null ? h.ax : ''}${h.sg != null ? (h.sg > 0 ? '+' : '-') : ''}`);
    }));
    return { out, n: App.designUI.handles().filter((h) => h.kind === 'arw').length, labs: R.length };
  }, touch);
  const BOX = (id, n, x, y, z, w, d, h, m = 'ply18') => ({ id, s: 'box', n, m, user: true, x, y, z, w, d, h });
  const CAB = [BOX('lp', '옆판', 0, 0, 0, 18, 400, 720), BOX('rp', '옆판', 782, 0, 0, 18, 400, 720), BOX('tp', '천판', 18, 0, 702, 764, 400, 18), BOX('bp', '지판', 18, 0, 0, 764, 400, 18), BOX('sh', '선반', 18, 0, 351, 764, 380, 18)];
  const at = { lp: [9, 500], rp: [791, 500], tp: [400, 711], bp: [400, 9], sh: [250, 360] }; // 정면에서 부재 위의 한 점 (x, z)

  /* ══ 1) 휴대폰 ══ */
  const mc = await browser.newContext({ viewport: { width: 412, height: 890 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await mc.addInitScript(() => { try { localStorage.setItem('hjdm.foldHint', '1'); } catch (e) { /* */ } });
  const m = await mc.newPage(); watch(m);
  await m.goto(URL); await m.waitForTimeout(900);
  await m.evaluate(async () => { await App.modes.set('design', true); await App.projects.create('함께', 'design-blank'); App.designUI.add('free', null, '수납장'); App.ui.pickTool('dselect'); });
  await m.waitForTimeout(400);
  await setParts(m, CAB, 'lp');

  /* 치수 글자와 화살표 단추가 겹치지 않음 (위·오른쪽·아래·왼쪽 판) */
  for (const id of ['tp', 'rp', 'bp', 'lp']) {
    await m.evaluate((i) => { App.pointerTouch = true; App.designUI.select(i); }, id); await m.waitForTimeout(350); // 휴대폰은 손가락으로 골랐다고 치고 (화살표가 큼)
    const o = await overlaps(m, true);
    ok(`phone: with “${id}” picked no arrow button sits on a dimension number`, o.n === 4 && o.labs >= 2 && !o.out.length, J(o));
  }
  await shot(m, 'phone-one');

  /* 더보기 → 함께 고르기 (여덟째 단추, 네 개씩 두 줄) */
  await openMore(m);
  const ops = await m.evaluate(() => { const bs = [...document.querySelectorAll('#dsQuick .ds-q-ops .btn')]; return { t: bs.map((b) => b.textContent.trim()), rows: new Set(bs.map((b) => Math.round(b.getBoundingClientRect().top))).size, w: document.documentElement.scrollWidth, r: Math.max(...bs.map((b) => Math.round(b.getBoundingClientRect().right))) }; });
  ok('phone: “더보기” of a picked board ends with “더 고르기” (8 buttons, 4 + 4 in two lines, fitting)', ops.t.length === 8 && ops.t[7] === '더 고르기' && ops.rows === 2 && ops.w <= 413 && ops.r <= 412, J(ops));
  await quick(m, 'pickmode'); await m.waitForTimeout(300); await noToast(m);
  let s = await state(m);
  ok('…tapping it turns picking-together on: the bar says “함께 고르기 · 1개 — 더 누르세요”', s.pm && s.st === 'pick' && /함께 고르기/.test(s.text) && /1개/.test(s.text) && s.sel === 'lp', J(s));
  await tap(m, await scr(m, ...at.rp));
  ok('…then tapping the other side board picks both', J(await picked(m)) === J(['lp', 'rp']), J(await picked(m)));
  s = await state(m);
  ok('…the bar shows “부재 2개” with their overall size 800 × 400 × 720 and 복제 · 삭제 · 더보기 · ✕', /부재 2개/.test(s.text) && /800 × 400 × 720/.test(s.text) && /복제/.test(s.text) && /삭제/.test(s.text) && s.st === 'pick', J(s));
  await tap(m, await scr(m, ...at.sh));
  ok('…tapping the shelf adds it (3)', J(await picked(m)) === J(['lp', 'rp', 'sh']), J(await picked(m)));
  await tap(m, await scr(m, ...at.rp));
  ok('…tapping a picked board again takes it out', J(await picked(m)) === J(['lp', 'sh']), J(await picked(m)));
  await noToast(m);
  await shot(m, 'phone-picked');

  /* 고른 것 하나를 끌면 모두 같이 (한 번에 되돌림) */
  await drag(m, await scr(m, ...at.sh), await scr(m, at.sh[0] + 100, at.sh[1]));
  let lp = await part(m, 'lp'), sh = await part(m, 'sh');
  ok('phone: dragging one of them moves both by the same amount (~100 mm)', lp.x >= 90 && lp.x <= 110 && sh.x - 18 === lp.x && lp.z === 0 && sh.z === 351, J([lp.x, sh.x, lp.z, sh.z]));
  ok('…both stay picked after the drag', J(await picked(m)) === J(['lp', 'sh']), J(await picked(m)));
  await m.evaluate(() => App.actions.undo()); await m.waitForTimeout(300);
  lp = await part(m, 'lp'); sh = await part(m, 'sh');
  ok('…one undo puts both back', lp.x === 0 && sh.x === 18, J([lp.x, sh.x]));

  /* 더보기: 조금씩 옮기기 · 뒤집기 · 자재·색 */
  await openMore(m);
  const ops2 = await m.evaluate(() => { const bs = [...document.querySelectorAll('#dsQuick .ds-q-ops .btn')]; return { t: bs.map((b) => b.textContent.trim()), rows: new Set(bs.map((b) => Math.round(b.getBoundingClientRect().top))).size, r: Math.max(...bs.map((b) => Math.round(b.getBoundingClientRect().right))), nudge: document.querySelectorAll('#dsQuick .ds-q-nudge .btn').length }; });
  ok('phone: the group’s “더보기” has nudge arrows and 더 고르기 · 모두 · 맞추기 · 묶기 · 여러 개 · 자재·색 · 숨김·잠금 · 부품 저장 (3.19: flips moved into 맞추기; 3.20: four a line, two lines, fitting)', J(ops2.t) === J(['더 고르기', '모두', '맞추기', '묶기', '여러 개', '자재·색', '숨김·잠금', '부품 저장']) && ops2.rows === 2 && ops2.r <= 412 && ops2.nudge >= 7, J(ops2));
  await shot(m, 'phone-more');
  await m.evaluate(() => { document.querySelector('#dsQuick [data-dq="nudge"][data-d="1,0"]').click(); }); await m.waitForTimeout(300);
  lp = await part(m, 'lp'); sh = await part(m, 'sh');
  ok('…the → nudge moves both 10 mm', lp.x === 10 && sh.x === 28, J([lp.x, sh.x]));
  await m.evaluate(() => App.actions.undo()); await m.waitForTimeout(300);
  await flipVia(m, 'h');
  lp = await part(m, 'lp'); sh = await part(m, 'sh');
  ok('…좌우 뒤집기 mirrors them about their middle (side board goes to the right end, shelf stays across)', lp.x === 764 && sh.x === 0 && lp.w === 18 && sh.w === 764, J([lp.x, sh.x]));
  await m.evaluate(() => App.actions.undo()); await m.waitForTimeout(300);
  await m.evaluate(() => App.designUI.setPicks(['tp', 'sh'])); await m.waitForTimeout(300);
  await flipVia(m, 'v');
  let tp = await part(m, 'tp'); sh = await part(m, 'sh');
  ok('…위아래 뒤집기 on top + shelf swaps them top-to-bottom (top to 351, shelf to 702)', tp.z === 351 && sh.z === 702 && tp.x === 18 && sh.x === 18, J([tp.z, sh.z]));
  await m.evaluate(() => App.actions.undo()); await m.waitForTimeout(300);
  tp = await part(m, 'tp');
  ok('…one undo puts them back', tp.z === 702, J(tp.z));
  await m.evaluate(() => App.designUI.setPicks(['lp', 'sh'])); await m.waitForTimeout(300);

  /* 복제: 한 벌 더 → 새것들이 골라짐 · 한 번에 되돌림 */
  await quick(m, 'dup'); await m.waitForTimeout(400); await noToast(m);
  let all = await parts(m), pk = await picked(m);
  const cp = all.filter((q) => pk.includes(q.id));
  ok('phone: 복제 copies both (7 parts) and picks the copies, keeping their layout', all.length === 7 && cp.length === 2 && !pk.includes('lp') && !pk.includes('sh') && cp.some((q) => q.w === 18 && q.h === 720) && cp.some((q) => q.w === 764 && q.h === 18) && (() => { const a = cp.find((q) => q.w === 18), b = cp.find((q) => q.w === 764); return b.x - a.x === 18 && b.z - a.z === 351; })(), J(cp));
  await m.evaluate(() => App.actions.undo()); await m.waitForTimeout(300);
  ok('…one undo removes both copies', (await parts(m)).length === 5);

  /* 자재·색: 편집 칸의 자재 칸 → 판 두께도 */
  await m.evaluate(() => App.designUI.setPicks(['lp', 'sh'])); await m.waitForTimeout(300);
  await openMore(m);
  await quick(m, 'pmat'); await m.waitForTimeout(700);
  const gp = await m.evaluate(() => { const p = document.getElementById('dsPart'); return p ? { head: (p.querySelector('.ds-ph') || {}).textContent.replace(/\s+/g, ' ').trim(), rows: p.querySelectorAll('.ds-pick-row').length, m: !!p.querySelector('[data-pick="m"]'), fin: !!p.querySelector('[data-pick="fin"]'), open: !!p.querySelector('details[data-sec="m-mat"][open]'), xyz: ['x', 'y', 'z'].map((k) => (p.querySelector(`[data-pick="${k}"]`) || {}).value) } : null; });
  ok('phone: “자재·색” opens the group panel (부재 2개 · list · material and finish open · place)', gp && /부재 2개/.test(gp.head) && gp.rows === 2 && gp.m && gp.fin && gp.open && J(gp.xyz) === J(['0', '0', '0']), J(gp));
  await shot(m, 'phone-panel');
  await m.evaluate(() => { const t = document.querySelector('#dsPart [data-pick="m"]'); t.value = 'ply12'; t.dispatchEvent(new Event('change', { bubbles: true })); }); await m.waitForTimeout(400);
  lp = await part(m, 'lp'); sh = await part(m, 'sh');
  ok('…picking 12 mm plywood changes both, thickness included (side: w 12 · shelf: h 12)', lp.m === 'ply12' && sh.m === 'ply12' && lp.w === 12 && sh.h === 12 && lp.h === 720 && sh.w === 764, J([lp.m, lp.w, sh.m, sh.h]));
  await m.evaluate(() => App.actions.undo()); await m.waitForTimeout(300);
  lp = await part(m, 'lp'); sh = await part(m, 'sh');
  ok('…one undo puts both back', lp.m === 'ply18' && lp.w === 18 && sh.h === 18, J([lp.m, lp.w, sh.h]));
  await m.evaluate(() => { const b = document.querySelector('#dsPart [data-act="ds-pick-out"][data-id="sh"]'); if (b) b.click(); }); await m.waitForTimeout(400);
  s = await state(m);
  ok('…“빼기” in the list takes the shelf out, leaving the side board alone picked', s.n === 0 && s.sel === 'lp', J(s));
  await m.evaluate(() => { if (App.ui.sheet && App.ui.sheet.isOpen()) App.ui.sheet.set(0); }); await m.waitForTimeout(300);

  /* 삭제: 한 번에 · 한 번에 되돌림 */
  await m.evaluate(() => App.designUI.setPicks(['lp', 'sh'])); await m.waitForTimeout(300);
  await quick(m, 'del'); await m.waitForTimeout(400);
  all = await parts(m); s = await state(m);
  ok('phone: 삭제 removes both and clears the picking', all.length === 3 && !all.some((q) => q.id === 'lp' || q.id === 'sh') && !s.n && !s.sel, J([all.map((q) => q.id), s]));
  await m.evaluate(() => App.actions.undo()); await m.waitForTimeout(300);
  ok('…one undo brings both back', (await parts(m)).length === 5);

  /* 빈 곳을 끌어 상자로 고르기 (함께 고르기를 켜고) */
  await m.evaluate(() => { App.designUI.select(null); App.designUI.setPickMode(true); }); await m.waitForTimeout(300);
  await drag(m, await scr(m, -60, 760), await scr(m, 850, 330), 10);
  ok('phone: with picking-together on, dragging a box from an empty spot picks the boards fully inside it (천판 · 선반)', J(await picked(m)) === J(['sh', 'tp']), J(await picked(m)));
  await noToast(m);
  await shot(m, 'phone-box');
  /* 화면 맞춤 묶음의 둘레 치수 · 화살표 */
  const go = await overlaps(m, true);
  ok('…the group gets four arrow buttons, none on a dimension number', go.n === 4 && !go.out.length, J(go));
  await m.evaluate(() => App.tools.escape()); await m.waitForTimeout(300);
  s = await state(m);
  ok('…Esc (✕) lets go of the group and picking-together', !s.n && !s.pm && !s.sel, J(s));

  /* 길게 누르기: 함께 고르기가 켜지고 그 부재가 골라짐 → 다른 부재를 누르면 더해짐 */
  const lpP = await scr(m, ...at.lp);
  await ptr(m, 'pointerdown', lpP.x, lpP.y); await m.waitForTimeout(650); await ptr(m, 'pointerup', lpP.x, lpP.y); await m.waitForTimeout(350);
  s = await state(m);
  ok('phone: a long press on a board turns picking-together on with that board picked', s.pm && s.sel === 'lp' && s.st === 'pick', J(s));
  await noToast(m);
  await tap(m, await scr(m, ...at.bp));
  ok('…a tap on another board then adds it', J(await picked(m)) === J(['bp', 'lp']), J(await picked(m)));
  await m.evaluate(() => App.tools.escape()); await m.waitForTimeout(300);

  /* 함께 고르기가 꺼져 있을 때 고른 것 하나를 그냥 누르면 그것만 */
  await m.evaluate(() => App.designUI.setPicks(['lp', 'rp', 'tp'])); await m.waitForTimeout(300);
  await tap(m, await scr(m, ...at.tp));
  s = await state(m);
  ok('phone: (picking-together off) tapping one of the group picks just that one', !s.n && s.sel === 'tp', J(s));
  await shot(m, 'phone-end');

  /* ══ 2) PC ══ */
  const pc = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const p = await pc.newPage(); watch(p);
  await p.goto(URL); await p.waitForTimeout(900);
  await p.evaluate(async () => { await App.modes.set('design', true); await App.projects.create('함께 PC', 'design-blank'); App.designUI.add('free', null, '수납장'); App.ui.pickTool('dselect'); });
  await p.waitForTimeout(400);
  await setParts(p, CAB, 'lp');
  for (const id of ['tp', 'rp', 'bp', 'lp']) {
    await p.evaluate((i) => App.designUI.select(i), id); await p.waitForTimeout(350);
    const o = await overlaps(p, false);
    ok(`PC: with “${id}” picked no arrow button sits on a dimension number`, o.n === 4 && !o.out.length, J(o));
  }
  const click = async (pt, mod) => { if (mod) await p.keyboard.down(mod); await p.mouse.click(pt.x, pt.y); if (mod) await p.keyboard.up(mod); await p.waitForTimeout(300); };
  await click(await scr(p, ...at.rp), 'Shift');
  ok('PC: Shift+click adds the other side board', J(await picked(p)) === J(['lp', 'rp']), J(await picked(p)));
  await click(await scr(p, ...at.sh), 'Control');
  ok('…Ctrl+click adds the shelf', J(await picked(p)) === J(['lp', 'rp', 'sh']), J(await picked(p)));
  await click(await scr(p, ...at.rp), 'Shift');
  ok('…Shift+click on a picked one takes it out', J(await picked(p)) === J(['lp', 'sh']), J(await picked(p)));
  await noToast(p);
  await shot(p, 'pc-picked');
  /* 편집 칸 (PC는 오른쪽에 바로) */
  const gq = await p.evaluate(() => { const q = document.getElementById('dsPart'); return q ? { head: (q.querySelector('.ds-ph') || {}).textContent.replace(/\s+/g, ' ').trim(), rows: q.querySelectorAll('.ds-pick-row').length, foot: [...q.querySelectorAll('.ds-pick-foot .btn')].map((b) => b.textContent.trim()) } : null; });
  ok('PC: the side panel shows the group (부재 2개 · two rows · 맞추기 · 묶기 · 함께 복제 · 내 부품에 저장 · 뒤집기 · 모두 지우기)', gq && /부재 2개/.test(gq.head) && /782 × 400 × 720/.test(gq.head) && gq.rows === 2 && J(gq.foot) === J(['맞추기', '묶기', '함께 복제', '내 부품에 저장', '좌우 뒤집기', '위아래 뒤집기', '모두 지우기']), J(gq));
  await p.evaluate(() => { const t = document.querySelector('#dsPart [data-pick="x"]'); t.value = '100'; t.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(400);
  lp = await part(p, 'lp'); sh = await part(p, 'sh');
  ok('…typing X 100 moves the group so its left end is at 100', lp.x === 100 && sh.x === 118, J([lp.x, sh.x]));
  await p.evaluate(() => App.actions.undo()); await p.waitForTimeout(300);
  await p.evaluate(() => { const t = document.querySelector('#dsPart [data-pick="fin"]'); t.value = 'walnut'; t.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(400);
  lp = await part(p, 'lp'); sh = await part(p, 'sh');
  ok('…picking the walnut finish colours both', lp.c === '#7a5235' && sh.c === '#7a5235', J([lp.c, sh.c]));
  await p.evaluate(() => App.actions.undo()); await p.waitForTimeout(300);
  /* 둘레 치수 글자: 떨어진 거리를 고치면 모두 옮겨짐, 크기는 안 됨 (천판 + 선반: 바닥에서 351) */
  await p.evaluate(() => App.designUI.setPicks(['tp', 'sh'])); await p.waitForTimeout(400);
  const dl = await p.evaluate(() => { const t = App.designDraw.tapDims().find((x) => x.id === '@pick' && x.key === 'lo' && x.ax === 1); if (!t) return null; const s0 = App.plan.view.toScreen((t.r.x0 + t.r.x1) / 2, (t.r.y0 + t.r.y1) / 2), r = App.plan.canvas.getBoundingClientRect(); return { x: r.left + s0.x, y: r.top + s0.y, v: t.v, view: t.view }; });
  ok('PC: the group has its own place numbers (351 from the bottom)', !!dl && dl.v === 351, J(dl));
  if (dl) {
    await p.mouse.click(dl.x, dl.y); await p.waitForTimeout(400);
    const t = await p.evaluate(() => ({ open: !document.getElementById('dialog').hidden, title: document.getElementById('dialogTitle').textContent }));
    ok('…clicking it asks how far from the bottom', t.open && /아래 끝에서/.test(t.title), J(t));
    await p.fill('#dialogBody #dsNum', '300'); await p.click('#dialogFoot [data-id="ok"]'); await p.waitForTimeout(400);
    const tq = await part(p, 'tp'); sh = await part(p, 'sh');
    ok('…300 moves both down so the group starts 300 from the bottom', sh.z === 300 && tq.z === 651, J([sh.z, tq.z]));
    await p.evaluate(() => App.actions.undo()); await p.waitForTimeout(300);
  }
  const ds = await p.evaluate(async () => { const t = App.designDraw.tapDims().find((x) => x.id === '@pick' && x.key === 'size'); if (!t) return null; App.designUI.editDim(t); await new Promise((r) => setTimeout(r, 200)); return (document.getElementById('toast') || {}).textContent || ''; });
  ok('…its overall size number says it can’t be changed for a group', /바꿀 수 없습니다/.test(ds || ''), J(ds));
  await noToast(p);
  /* Esc · Ctrl+A · 화살표 글쇠 */
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  s = await state(p);
  ok('PC: Esc lets go of the group', !s.n && !s.sel, J(s));
  await p.keyboard.press('Control+a'); await p.waitForTimeout(300);
  ok('…Ctrl+A picks every part', J(await picked(p)) === J(['bp', 'lp', 'rp', 'sh', 'tp']), J(await picked(p)));
  s = await state(p);
  ok('…the bar says “부재 5개 · 800 × 400 × 720”', /부재 5개/.test(s.text) && /800 × 400 × 720/.test(s.text), J(s));
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(300);
  all = await parts(p);
  ok('…→ moves all five 10 mm', all.every((q) => q.x === CAB.find((c) => c.id === q.id).x + 10), J(all.map((q) => q.x)));
  await p.keyboard.press('Control+z'); await p.waitForTimeout(300);
  all = await parts(p);
  ok('…Ctrl+Z puts all back in one step', all.every((q) => q.x === CAB.find((c) => c.id === q.id).x), J(all.map((q) => q.x)));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  /* Shift+끌기 상자 */
  const a0 = await scr(p, -60, 760), a1 = await scr(p, 850, 330);
  await p.keyboard.down('Shift'); await p.mouse.move(a0.x, a0.y); await p.mouse.down();
  for (let i = 1; i <= 10; i++) { await p.mouse.move(a0.x + ((a1.x - a0.x) * i) / 10, a0.y + ((a1.y - a0.y) * i) / 10); await p.waitForTimeout(25); }
  await shot(p, 'pc-box');
  await p.mouse.up(); await p.keyboard.up('Shift'); await p.waitForTimeout(400);
  ok('PC: Shift+drag from an empty spot draws a box and picks the boards fully inside (천판 · 선반)', J(await picked(p)) === J(['sh', 'tp']), J(await picked(p)));
  /* Ctrl+D · Delete */
  await p.keyboard.press('Control+d'); await p.waitForTimeout(400);
  all = await parts(p); pk = await picked(p);
  ok('…Ctrl+D copies the two and picks the copies', all.length === 7 && pk.length === 2 && !pk.includes('tp') && !pk.includes('sh'), J([all.length, pk]));
  await p.keyboard.press('Control+z'); await p.waitForTimeout(300);
  await p.evaluate(() => App.designUI.setPicks(['sh', 'tp'])); await p.waitForTimeout(250);
  await p.keyboard.press('Delete'); await p.waitForTimeout(300);
  all = await parts(p);
  ok('…Delete removes both', all.length === 3 && !all.some((q) => q.id === 'tp' || q.id === 'sh'), J(all.map((q) => q.id)));
  await p.keyboard.press('Control+z'); await p.waitForTimeout(300);
  ok('…Ctrl+Z brings both back', (await parts(p)).length === 5);
  /* 끌어서 함께 옮기기 (마우스) */
  await p.evaluate(() => App.designUI.setPicks(['lp', 'rp'])); await p.waitForTimeout(300);
  const d0 = await scr(p, ...at.lp), d1 = await scr(p, at.lp[0], at.lp[1] + 100);
  await p.mouse.move(d0.x, d0.y); await p.mouse.down();
  for (let i = 1; i <= 8; i++) { await p.mouse.move(d0.x, d0.y + ((d1.y - d0.y) * i) / 8); await p.waitForTimeout(25); }
  await p.mouse.up(); await p.waitForTimeout(400);
  lp = await part(p, 'lp'); let rp = await part(p, 'rp');
  ok('PC: dragging one picked side board lifts both by the same amount', lp.z >= 90 && lp.z <= 110 && rp.z === lp.z && lp.x === 0 && rp.x === 782, J([lp.z, rp.z, lp.x, rp.x]));
  await p.keyboard.press('Control+z'); await p.waitForTimeout(300);

  /* 3D: Shift+누르기로 더하고, 하나를 끌면 같이 */
  await p.evaluate(() => { App.designUI.select('tp'); App.designUI.setView('iso'); }); await p.waitForTimeout(1500);
  const has3d = await p.evaluate(() => !!(App.design3d && App.design3d.state().gl));
  if (has3d) {
    const c3 = await p.evaluate(() => { const f = (q) => App.design3d.screenOf([q.x + q.w / 2, q.y + q.d / 2, q.z + q.h / 2]); const P = App.design.current().parts; return { tp: f(P.find((q) => q.id === 'tp')), bp: f(P.find((q) => q.id === 'bp')), sh: f(P.find((q) => q.id === 'sh')) }; });
    // 천판 앞쪽 위 (앞에서 보이는 자리)
    const tpF = await p.evaluate(() => { const q = App.design.current().parts.find((x) => x.id === 'tp'); return App.design3d.screenOf([q.x + q.w / 2, q.y + 20, q.z + q.h]); });
    const shF = await p.evaluate(() => { const q = App.design.current().parts.find((x) => x.id === 'sh'); return App.design3d.screenOf([q.x + q.w * 0.3, q.y + 10, q.z + q.h]); });
    const at3 = await p.evaluate((pt) => { const r = document.getElementById('ds3dView').getBoundingClientRect(); return App.design3d.pickAll(pt.x - r.left, pt.y - r.top).map((x) => x.q.id); }, shF);
    await p.keyboard.down('Shift'); await p.mouse.click(shF.x, shF.y); await p.keyboard.up('Shift'); await p.waitForTimeout(500);
    const pk3 = await picked(p);
    ok('3D: Shift+click adds the shelf to the picked top', J(pk3) === J(['sh', 'tp']), J([pk3, at3, c3]));
    const h3 = await p.evaluate(() => ({ n: App.design3d.handles().length, gz: document.querySelector('.ds-gz') ? document.querySelector('.ds-gz').hidden : true }));
    ok('…with a group picked the 3D handles and mode buttons hide', h3.n === 0 && h3.gz, J(h3));
    await shot(p, '3d-picked');
    const tp0 = await part(p, 'tp'), sh0 = await part(p, 'sh');
    await p.mouse.move(tpF.x, tpF.y); await p.mouse.down();
    for (let i = 1; i <= 10; i++) { await p.mouse.move(tpF.x + i * 8, tpF.y); await p.waitForTimeout(30); }
    await p.mouse.up(); await p.waitForTimeout(500);
    const tp1 = await part(p, 'tp'), sh1 = await part(p, 'sh'), lp1 = await part(p, 'lp');
    const dx = tp1.x - tp0.x, dy = tp1.y - tp0.y;
    ok('3D: dragging the top moves the shelf with it (same shift), the rest stays', (dx || dy) && sh1.x - sh0.x === dx && sh1.y - sh0.y === dy && tp1.z === tp0.z && sh1.z === sh0.z && lp1.x === 0, J([dx, dy, sh1.x - sh0.x, sh1.y - sh0.y]));
    await p.keyboard.press('Control+z'); await p.waitForTimeout(400);
    const tp2 = await part(p, 'tp'), sh2 = await part(p, 'sh');
    ok('…one undo puts both back', tp2.x === tp0.x && tp2.y === tp0.y && sh2.x === sh0.x && sh2.y === sh0.y, J([tp2, sh2]));
  } else ok('3D view could not start (no WebGL) — skipped', true);
  await p.evaluate(() => App.designUI.setView('front')); await p.waitForTimeout(300);

  ok('no page errors', !errors.length, errors.join('\n').slice(0, 1500));
  await browser.close();
  const fail = results.filter((r) => r.startsWith('FAIL')).length;
  console.log(`\n${results.length - fail}/${results.length} passed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
