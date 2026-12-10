// 3.9: 휴대폰 — 막대를 접어 두고 필요할 때만 엶 (기본 화면).
//      위 막대(☰)·도구 줄(왼쪽 아래 단추)·팔레트·보는 그림 탭·넣기 줄이 접혀 있고, 눌러서 열고 고르면 닫힘. 고정(늘 보이기)·설정·PC는 그대로
const { chromium } = require('playwright');
const OUT = process.argv[2] || 'shots';
const URL = process.env.HJDM_URL || 'http://127.0.0.1:8765/index.html';
const results = [];
const ok = (name, cond, extra = '') => { results.push(`${cond ? 'PASS' : 'FAIL'}  ${name} ${cond ? '' : extra}`); console.log(results[results.length - 1]); };
const bookcase = () => {
  const el = App.design.current(), id = () => `u${Math.random().toString(36).slice(2, 9)}`;
  const P = (n, x, y, z, w, d, h) => ({ id: id(), s: 'box', n, m: 'ply18', x, y, z, w, d, h });
  App.doc.transact('예시', () => App.doc.update(el.id, { parts: [P('옆판', 0, 0, 0, 18, 300, 1200), P('옆판', 782, 0, 0, 18, 300, 1200), P('바닥판', 18, 0, 60, 764, 300, 18), P('천판', 18, 0, 1182, 764, 300, 18), P('뒤판', 18, 282, 60, 764, 18, 1122), P('선반', 18, 0, 600, 764, 282, 18)] }));
  App.designUI.select(null); App.plan.fitToContent();
};
// 화면에 보이는지 (크기가 있고 숨기지 않음)
const SEEN = `(sel) => { const e = document.querySelector(sel); if (!e) return false; const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 2 && r.height > 2 && s.visibility !== 'hidden' && s.display !== 'none' && r.bottom > 0 && r.top < innerHeight; }`;
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const watch = (pg) => { pg.on('pageerror', (e) => errors.push(String(e.stack))); pg.on('console', (m) => { if (m.type() === 'error' && !/GL Driver|GPU stall|WebGL/.test(m.text())) errors.push(m.text()); }); };
  const phone = async (w = 360, h = 780) => { const c = await browser.newContext({ viewport: { width: w, height: h }, screen: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await c.addInitScript(() => { try { localStorage.setItem('hjdm.foldHint', '1'); } catch (e) { /* */ } }); return c; };
  const seen = (pg, sel) => pg.evaluate(`(${SEEN})(${JSON.stringify(sel)})`);
  const rect = (pg, sel) => pg.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; }, sel);
  const cls = (pg) => pg.evaluate(() => [...document.documentElement.classList].filter((c) => /fold|open/.test(c)).sort().join(' '));

  /* ══ 1) 인테리어: 접힌 기본 화면, 도구 줄, 벽 종류, 팔레트, 위 막대, 빠른 막대, 서랍 ══ */
  {
    const c = await phone(), p = await c.newPage(); watch(p);
    await p.goto(URL); await p.waitForTimeout(700);
    await p.evaluate(async () => { await App.projects.create('우리 집', 'furnished'); }); await p.waitForTimeout(900);
    ok('phone: bars are folded by default', (await cls(p)) === 'fold-tools fold-top', await cls(p));
    const st = await rect(p, '#stage');
    ok('drawing area fills the whole screen', st.y === 0 && st.h === 780, JSON.stringify(st));
    const v = { mode: await seen(p, '#modeSwitch'), file: await seen(p, '#btnFile'), set: await seen(p, '#btnSettings'), bar: await seen(p, '#toolbar'), snap: await seen(p, '#btnSnap'), layers: await seen(p, '#btnLayers') };
    ok('mode switch · file · settings · tool row · snap · layers are folded away', !v.mode && !v.file && !v.set && !v.bar && !v.snap && !v.layers, JSON.stringify(v));
    const f = { top: await rect(p, '#btnTop'), undo: await rect(p, '#btnUndo'), redo: await rect(p, '#btnRedo'), tool: await rect(p, '#btnTool'), fit: await rect(p, '#btnFit'), d3: await rect(p, '#btn3d'), sheet: await rect(p, '#btnSheet') };
    ok('floating: ☰ top-left, undo·redo top-right', f.top.x <= 12 && f.top.y <= 12 && f.top.w >= 44 && f.redo.r >= 348 && f.undo.r < f.redo.x + 1 && f.undo.y <= 12, JSON.stringify(f));
    ok('floating bottom row: tool button left, 3D · fit · sheet right (finger sized, no overlap)', f.tool.x <= 12 && f.tool.b >= 768 && f.tool.h >= 44 && f.sheet.r >= 348 && f.fit.r <= f.sheet.x && f.d3.r <= f.fit.x && f.tool.r < f.d3.x && [f.fit, f.d3, f.sheet].every((q) => q.w >= 44 && q.h >= 44 && Math.abs(q.b - f.tool.b) <= 2), JSON.stringify(f));
    ok('tool button names the current tool', (await p.textContent('#btnToolLabel')) === '선택' && !(await p.evaluate(() => document.getElementById('btnTool').classList.contains('is-draw'))));
    // 화면 맞춤이 위·아래 줄을 피함
    await p.tap('#btnFit'); await p.waitForTimeout(300);
    const fitB = await p.evaluate(() => { const b = App.doc.bounds(), V = App.plan.view, a = V.toScreen(b.minX, b.minY), z = V.toScreen(b.maxX, b.maxY); return { top: Math.round(a.y), bottom: Math.round(z.y), ins: App.plan.insets }; });
    ok('fit keeps the drawing clear of the floating rows', fitB.ins.top >= 52 && fitB.ins.bottom >= 52 && fitB.top >= fitB.ins.top && fitB.bottom <= 780 - fitB.ins.bottom, JSON.stringify(fitB));

    // 도구 줄: 단추로 열고, 고르면 닫힘
    await p.tap('#btnTool'); await p.waitForTimeout(250);
    ok('tool button opens the tool row over the bottom (with a shade over the drawing)', (await seen(p, '#toolbar')) && (await seen(p, '#barsShade')) && (await cls(p)).includes('tools-open') && (await rect(p, '#toolbar')).b === 780);
    const count0 = await p.evaluate(() => [...App.doc.all()].length);
    await p.touchscreen.tap(180, 300); await p.waitForTimeout(250);
    ok('tapping the drawing only closes the row (nothing drawn, nothing deselected)', !(await seen(p, '#toolbar')) && (await p.evaluate(() => [...App.doc.all()].length)) === count0 && (await p.evaluate(() => App.ui.tool)) === 'select');
    await p.tap('#btnTool'); await p.waitForTimeout(200);
    await p.tap('#toolbar [data-tool="wall"]'); await p.waitForTimeout(300);
    ok('picking a tool closes the row and the button shows it', !(await seen(p, '#toolbar')) && (await p.evaluate(() => App.ui.tool)) === 'wall' && (await p.textContent('#btnToolLabel')) === '벽' && (await p.evaluate(() => document.getElementById('btnTool').classList.contains('is-draw'))));
    const opt = await rect(p, '#toolOpt');
    ok('the wall type chip sits in the top row between ☰ and undo', opt && opt.y <= 12 && opt.x >= f.top.r && opt.r <= f.undo.x && opt.h >= 44, JSON.stringify(opt));
    // 벽을 실제로 그림 (접힌 화면에서 도면을 바로 만짐)
    await p.touchscreen.tap(60, 640); await p.waitForTimeout(150); await p.touchscreen.tap(220, 640); await p.waitForTimeout(300);
    const da = await rect(p, '#btnFinish');
    ok('drawing works on the full screen; 그리기 끝내기 shows under the top row', (await p.evaluate(() => [...App.doc.all()].length)) === count0 + 1 && da && da.y >= f.top.b && da.r <= 360, JSON.stringify(da));
    await p.tap('#btnFinish'); await p.waitForTimeout(200);

    // 팔레트: 도구를 고르면 펼쳐지고, 고르면 접힘
    await p.tap('#btnTool'); await p.waitForTimeout(200);
    await p.tap('#toolbar [data-tool="furn"]'); await p.waitForTimeout(600);
    const pal = await rect(p, '#palette');
    ok('picking 가구 opens its palette across the screen', (await seen(p, '#palette')) && (await seen(p, '#paletteCats')) && pal.x <= 10 && pal.r >= 350 && (await cls(p)).includes('pal-open'), JSON.stringify(pal));
    const kind = await p.evaluate(() => document.querySelectorAll('#palette [data-kind]')[1].dataset.kind);
    await p.tap(`#palette [data-kind="${kind}"]`); await p.waitForTimeout(350);
    ok('choosing one folds the palette into a chip with its name', !(await seen(p, '#palette')) && (await seen(p, '#palChip')) && (await p.textContent('#palChipName')) === kind && (await rect(p, '#palChip')).r <= f.undo.x);
    const items0 = await p.evaluate(() => [...App.doc.all()].filter((e) => e.type === 'item').length);
    await p.touchscreen.tap(200, 560); await p.waitForTimeout(400);
    ok('then a tap on the drawing places it', (await p.evaluate(() => [...App.doc.all()].filter((e) => e.type === 'item').length)) === items0 + 1);
    await p.tap('#palChip'); await p.waitForTimeout(250);
    ok('the chip reopens the palette', (await seen(p, '#palette')));
    await p.touchscreen.tap(200, 700); await p.waitForTimeout(300);
    ok('touching the drawing folds the palette again (and still places)', !(await seen(p, '#palette')) && (await p.evaluate(() => [...App.doc.all()].filter((e) => e.type === 'item').length)) === items0 + 2);
    await p.evaluate(() => App.ui.pickTool('select')); await p.waitForTimeout(200);
    ok('back to 선택: the chip is gone', !(await seen(p, '#palChip')));

    // 위 막대: ☰
    await p.tap('#btnTop'); await p.waitForTimeout(300);
    const tb = await rect(p, '.topbar');
    ok('☰ opens the top panel: mode · file · settings, with snap · layers below', (await seen(p, '#modeSwitch')) && (await seen(p, '#btnFile')) && (await seen(p, '#btnSettings')) && (await seen(p, '#btnSnap')) && (await seen(p, '#btnLayers')) && tb.h > 90 && (await rect(p, '#btnSnap')).y >= tb.b, JSON.stringify(tb));
    const inRow = await p.evaluate(() => [...document.querySelectorAll('.topbar > *')].filter((e) => e.getBoundingClientRect().width > 0).every((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 0.5; }));
    ok('everything in the panel is inside the screen', inRow);
    await p.tap('#btnFile'); await p.waitForTimeout(250);
    ok('file menu opens from the panel', (await seen(p, '#fileMenu')) && (await seen(p, '#menuAiPlan')));
    await p.touchscreen.tap(330, 600); await p.waitForTimeout(300);
    ok('tapping outside closes the menu and the panel', !(await seen(p, '#fileMenu')) && !(await seen(p, '#modeSwitch')) && (await cls(p)) === 'fold-tools fold-top');
    await p.tap('#btnTop'); await p.waitForTimeout(250);
    ok('back closes the panel first', (await p.evaluate(() => App.ui.closeTop())) === true && !(await seen(p, '#modeSwitch')));
    await p.tap('#btnTop'); await p.waitForTimeout(250);
    await p.tap('#btnSettings'); await p.waitForTimeout(400);
    ok('settings opens and the panel closes behind it', (await seen(p, '#settingsModal')) && !(await cls(p)).includes('top-open'));
    ok('settings has the two phone bar choices', (await p.evaluate(() => document.querySelectorAll('[data-set="phoneTop"]').length)) === 2 && (await p.evaluate(() => document.querySelectorAll('[data-set="phoneTools"]').length)) === 2);
    await p.evaluate(() => App.settingsUI.close()); await p.waitForTimeout(150);

    // 고른 물건: 아래 줄이 그 빠른 막대로 바뀜
    const pt = await p.evaluate(() => { const w = [...App.doc.all()].find((e) => e.type === 'item' && !e.wallId && e.kind === '침대') || [...App.doc.all()].find((e) => e.type === 'item' && !e.wallId); const s = App.plan.view.toScreen(w.x, w.y), r = App.plan.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; });
    await p.touchscreen.tap(pt.x, pt.y); await p.waitForTimeout(500);
    const qb = await rect(p, '#quickBar'), sh = await rect(p, '#btnSheet');
    const qv = await p.evaluate(() => [...document.querySelectorAll('#quickBar .btn')].filter((b) => b.getBoundingClientRect().width > 0).map((b) => b.dataset.q).join());
    ok('selecting an item: one-row quick bar takes the bottom row (name · 90° · 복제 · 삭제 · 더보기)', qb && qb.h <= 56 && qb.b >= 768 && qb.r <= sh.x && qv === 'rot90,dup,del,more' && !(await seen(p, '#btnTool')) && !(await seen(p, '#btn3d')), JSON.stringify({ qb, qv }));
    const fit2 = await rect(p, '#btnFit');
    ok('fit moves just above the sheet button', (await seen(p, '#btnFit')) && fit2.b <= sh.y && fit2.x >= sh.x - 2, JSON.stringify(fit2));
    ok('sheet button shows how many are picked', (await p.textContent('#sheetBadge')) === '1');
    await p.tap('#quickBar [data-q="more"]'); await p.waitForTimeout(250);
    const qv2 = await p.evaluate(() => { const bar = document.getElementById('quickBar').getBoundingClientRect(); return [...document.querySelectorAll('#quickBar .btn')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.left >= bar.left - 1 && r.right <= bar.right + 1; }).map((b) => b.dataset.q).sort().join(); });
    ok('더보기 opens the rest above (15° · 줄 세우기), all inside', qv2 === 'array,del,dup,more,rot+,rot-,rot90', qv2);
    // 서랍
    await p.tap('#btnSheet'); await p.waitForTimeout(500);
    ok('sheet button opens the sheet; the button hides and the sheet has ✕', (await p.evaluate(() => App.ui.sheet.isOpen())) && !(await seen(p, '#btnSheet')) && (await seen(p, '#sheetClose')) && (await rect(p, '#panel')).b === 780);
    await p.tap('#sheetClose'); await p.waitForTimeout(450);
    ok('✕ closes it and the button comes back', !(await p.evaluate(() => App.ui.sheet.isOpen())) && (await seen(p, '#btnSheet')));
    await p.touchscreen.tap(30, 150); await p.waitForTimeout(350);
    ok('deselect: tool · 3D · fit are back in the bottom row', (await seen(p, '#btnTool')) && (await seen(p, '#btn3d')) && !(await seen(p, '#quickBar')) && Math.abs((await rect(p, '#btnFit')).b - (await rect(p, '#btnTool')).b) <= 2);
    await p.screenshot({ path: `${OUT}/78-phone-interior.png` });

    // 고정: 도구 줄을 늘 펴 두기 ↔ 접기
    const h0 = (await rect(p, '#plan')).h;
    await p.tap('#btnTool'); await p.waitForTimeout(200);
    await p.tap('#btnToolPin'); await p.waitForTimeout(500);
    const pinned = { cls: await cls(p), bar: await rect(p, '#toolbar'), plan: await rect(p, '#plan'), set: await p.evaluate(() => App.settings.phoneTools), label: await p.textContent('#btnToolPin .tool-label'), sheet: await rect(p, '#btnSheet') };
    ok('고정 keeps the tool row in place (drawing shrinks, sheet button docks at its end)', pinned.cls === 'fold-top' && pinned.set === 'open' && pinned.bar.h >= 60 && pinned.bar.b === 780 && pinned.plan.h === h0 - pinned.bar.h && pinned.label === '접기' && !(await seen(p, '#btnTool')) && pinned.sheet.y >= pinned.bar.y, JSON.stringify(pinned));
    await p.tap('#toolbar [data-tool="door"]'); await p.waitForTimeout(200);
    ok('a pinned row stays open after picking', (await seen(p, '#toolbar')) && (await p.evaluate(() => App.ui.tool)) === 'door');
    await p.evaluate(() => App.ui.pickTool('select'));
    await p.tap('#btnToolPin'); await p.waitForTimeout(500);
    ok('접기 folds it again', (await cls(p)) === 'fold-tools fold-top' && (await p.evaluate(() => App.settings.phoneTools)) === 'fold' && (await rect(p, '#plan')).h === h0 && (await seen(p, '#btnTool')));
    // 설정: 위 막대 늘 보이기
    await p.evaluate(() => { App.settings.phoneTop = 'open'; App.saveSettings(); App.ui.emit('settings'); }); await p.waitForTimeout(400);
    ok('설정 ‘늘 보이기’: the top bar is back in place (3.8 layout)', (await cls(p)) === 'fold-tools' && (await seen(p, '#modeSwitch')) && (await rect(p, '.topbar')).h === 48 && (await rect(p, '#stage')).y === 48 && !(await seen(p, '#btnTop')) && (await seen(p, '#btnSnap')));
    await p.evaluate(() => { App.settings.phoneTop = 'fold'; App.saveSettings(); App.ui.emit('settings'); }); await p.waitForTimeout(300);
    await c.close();
  }

  /* ══ 2) 설계 모드: 보는 그림 단추, 넣기 줄, 고른 부재, 입체 ══ */
  {
    const c = await phone(), p = await c.newPage(); watch(p);
    await p.goto(URL); await p.waitForTimeout(700);
    await p.evaluate(async () => { await App.projects.create('설계', 'design-blank'); }); await p.waitForTimeout(500);
    // 모드는 ☰에서
    await p.evaluate(async () => { await App.projects.create('집', 'blank'); }); await p.waitForTimeout(400);
    await p.tap('#btnTop'); await p.waitForTimeout(250);
    await p.tap('#modeSwitch [data-mode="design"]'); await p.waitForTimeout(600);
    ok('picking a mode in the panel switches and closes it', (await p.evaluate(() => App.modes.get())) === 'design' && !(await seen(p, '#modeSwitch')));
    await p.evaluate(() => App.designUI.add('free', null, '내 책장')); await p.waitForTimeout(500);
    const blank = await p.evaluate(() => [...document.querySelectorAll('#dsQuick [data-dq]')].filter((b) => b.getBoundingClientRect().width > 0).map((b) => b.dataset.dq + (b.dataset.k ? ':' + b.dataset.k : '')).join());
    ok('blank design: the add row is open with 통 만들기 first (and 내 부품 last)', blank === 'box,add:hp,add:vp,add:bar,mp', blank);
    await p.evaluate(bookcase); await p.waitForTimeout(700);
    const top = { views: await p.evaluate(() => [...document.querySelectorAll('#dsViews .ds-view')].filter((b) => b.getBoundingClientRect().width > 0).map((b) => b.dataset.dview).join()), pill: await rect(p, '#dsViews'), name: await seen(p, '#btnDsShow'), undo: await rect(p, '#btnUndo') };
    ok('views fold to one button showing the current view (design name menu is in ☰)', top.views === 'front' && top.pill.y <= 12 && top.pill.r <= top.undo.x && !top.name, JSON.stringify(top));
    const add = { q: await p.evaluate(() => [...document.querySelectorAll('#dsQuick [data-dq]')].filter((b) => b.getBoundingClientRect().width > 0).map((b) => b.dataset.dq).join()), bar: await rect(p, '#dsQuick'), tool: await rect(p, '#btnTool'), fit: await rect(p, '#btnFit') };
    ok('add row folds to one ＋ 넣기 button beside the tool button', add.q === 'add-open' && add.bar.x >= add.tool.r && add.bar.r <= add.fit.x && Math.abs(add.bar.b - add.tool.b) <= 4 && add.bar.h >= 44, JSON.stringify(add));
    // 접힌 화면에서 도면이 크게: 맞춘 그림이 화면 폭의 큰 부분을 씀
    const big = await p.evaluate(() => { const b = App.designDraw.bounds(), V = App.plan.view, a = V.toScreen(b.minX, b.minY), z = V.toScreen(b.maxX, b.maxY); return { w: Math.round(z.x - a.x), h: Math.round(z.y - a.y), top: Math.round(a.y), bottom: Math.round(z.y) }; });
    ok('the drawing is fitted as large as the screen allows, between the two floating rows', (big.w >= 300 || big.h >= 560) && big.top >= 52 && big.bottom <= 780 - 52, JSON.stringify(big));
    await p.tap('#dsViews [data-dview="front"]'); await p.waitForTimeout(250);
    const open = await p.evaluate(() => [...document.querySelectorAll('#dsViews .ds-view')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.right <= innerWidth; }).map((b) => b.dataset.dview).join());
    ok('tapping it opens all six, none past the screen edge (same view kept)', open === 'front,top,side,iso,all,asm' && (await p.evaluate(() => App.current.designView || 'front')) === 'front' && (await cls(p)).includes('views-open'), open);
    await p.tap('#dsViews [data-dview="top"]'); await p.waitForTimeout(500);
    ok('picking one switches the view and folds back', (await p.evaluate(() => App.current.designView)) === 'top' && !(await cls(p)).includes('views-open') && (await p.evaluate(() => [...document.querySelectorAll('#dsViews .ds-view')].filter((b) => b.getBoundingClientRect().width > 0).map((b) => b.dataset.dview).join())) === 'top');
    await p.tap('#dsViews [data-dview="top"]'); await p.waitForTimeout(200);
    await p.touchscreen.tap(180, 420); await p.waitForTimeout(250);
    ok('touching the drawing folds the open views', !(await cls(p)).includes('views-open'));
    await p.evaluate(() => App.designUI.setView('front')); await p.waitForTimeout(500);
    // 넣기
    await p.tap('#dsQuick [data-dq="add-open"]'); await p.waitForTimeout(250);
    const row = await p.evaluate(() => { const bar = document.getElementById('dsQuick').getBoundingClientRect(); return { k: [...document.querySelectorAll('#dsQuick [data-dq]')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.left >= bar.left - 1 && r.right <= bar.right + 1; }).map((b) => b.dataset.k || b.dataset.dq).join(), h: Math.round(bar.height), r: Math.round(bar.right) }; });
    ok('＋ 넣기 opens the kinds in two rows of four at 360px (가로판 · 세로판 · 정면판 · 막대 / LED · 내 부품 · ✕)', row.k === 'hp,vp,fp,bar,led,mp,add-close' && row.h <= 110 && row.r <= (await rect(p, '#btnSheet')).x && !(await seen(p, '#btnTool')), JSON.stringify(row));
    const n0 = await p.evaluate(() => App.design.current().parts.length);
    await p.tap('#dsQuick [data-k="hp"]'); await p.waitForTimeout(500);
    const part = { n: await p.evaluate(() => App.design.current().parts.length), sel: await p.evaluate(() => !!App.designUI.selected()), state: await p.evaluate(() => document.getElementById('dsQuick').dataset.state), q: await p.evaluate(() => [...document.querySelectorAll('#dsQuick .ds-q-main [data-dq]')].filter((b) => b.getBoundingClientRect().width > 0).map((b) => b.dataset.dq).join()), bar: await rect(p, '#dsQuick') };
    ok('adding one selects it: the bottom row becomes its bar (name · 90° · 복제 · 삭제 · 더보기)', part.n === n0 + 1 && part.sel && part.state === 'part' && part.q === 'edit,rot,dup,del,more' && part.bar.h <= 60 && part.bar.b >= 768, JSON.stringify(part));
    await p.evaluate(() => App.actions.undo()); await p.waitForTimeout(300);
    await p.evaluate(() => App.designUI.select(null)); await p.waitForTimeout(250);
    ok('after that the add row is folded again', (await p.evaluate(() => [...document.querySelectorAll('#dsQuick [data-dq]')].filter((b) => b.getBoundingClientRect().width > 0).map((b) => b.dataset.dq).join())) === 'add-open');
    await p.tap('#dsQuick [data-dq="add-open"]'); await p.waitForTimeout(200);
    await p.touchscreen.tap(20, 300); await p.waitForTimeout(250);
    ok('touching the drawing folds an opened add row', (await p.evaluate(() => [...document.querySelectorAll('#dsQuick [data-dq]')].filter((b) => b.getBoundingClientRect().width > 0).map((b) => b.dataset.dq).join())) === 'add-open');
    // 빈 칸 → 칸 채우기 줄
    const cellPt = await p.evaluate(() => { const el = App.design.current(), q = App.designDraw.toPaper(el, 'front', 400, 900), s = App.plan.view.toScreen(q.x, q.y), r = document.getElementById('plan').getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; });
    await p.touchscreen.tap(cellPt.x, cellPt.y); await p.waitForTimeout(400);
    const cell = { state: await p.evaluate(() => document.getElementById('dsQuick').dataset.state), k: await p.evaluate(() => { const bar = document.getElementById('dsQuick').getBoundingClientRect(); return [...document.querySelectorAll('#dsQuick [data-dq="cell"]')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.left >= bar.left - 1 && r.right <= bar.right + 1; }).map((b) => b.dataset.k).join(); }) };
    ok('tapping an empty compartment: the bottom row offers 선반 · 칸막이 · 서랍 · 문짝 · 봉', cell.state === 'cell' && cell.k === 'shelf,div,drawer,door,rod', JSON.stringify(cell));
    await p.screenshot({ path: `${OUT}/78-phone-design.png` });
    await p.touchscreen.tap(20, 300); await p.waitForTimeout(250);
    // ☰ 안의 설계물 메뉴
    await p.tap('#btnTop'); await p.waitForTimeout(300);
    ok('☰ in design mode: all views and the design name menu show below the panel', (await seen(p, '#btnDsShow')) && (await p.evaluate(() => [...document.querySelectorAll('#dsViews .ds-view')].filter((b) => b.getBoundingClientRect().width > 0).length)) === 6);
    await p.tap('#btnDsShow'); await p.waitForTimeout(250);
    ok('the design menu opens there', (await seen(p, '#dsShows')) && (await seen(p, '#btnDsHelp')));
    await p.tap('#btnDsHelp'); await p.waitForTimeout(400);
    ok('choosing 쓰는 법 closes menu and panel; the help mentions the folded bars', !(await cls(p)).includes('top-open') && (await p.textContent('#dialogBody')).includes('막대를 접어 두었습니다'));
    await p.evaluate(() => document.querySelector('#dialogFoot [data-id="close"]').click()); await p.waitForTimeout(200);
    // 입체
    await p.tap('#dsViews [aria-selected="true"]'); await p.waitForTimeout(200);
    await p.tap('#dsViews [data-dview="iso"]'); await p.waitForTimeout(1700);
    const dir = await rect(p, '#ds3dView .ds-dir');
    ok('입체: the direction button sits under the top row; fit is in the bottom row', (await seen(p, '#ds3dView')) && dir.y >= (await rect(p, '#btnTop')).b && dir.y <= 80 && (await seen(p, '#btnFit')), JSON.stringify(dir));
    await c.close();
  }

  /* ══ 3) 조감도 · 넓은 휴대폰 · 눈금자 ══ */
  {
    const c = await phone(412, 915), p = await c.newPage(); watch(p);
    await p.goto(URL); await p.waitForTimeout(700);
    await p.evaluate(async () => { await App.projects.create('행사', 'festival'); }); await p.waitForTimeout(900);
    ok('event mode on a 412 wide phone: folded, ☰ carries the mode colour', (await cls(p)) === 'fold-tools fold-top' && !(await seen(p, '#btnNames')) && (await seen(p, '#btn3d')));
    await p.tap('#btnTool'); await p.waitForTimeout(200);
    await p.tap('#toolbar [data-tool="event"]'); await p.waitForTimeout(700);
    ok('물건 tool opens the picture palette', (await seen(p, '#palette')) && (await p.evaluate(() => document.querySelectorAll('#palette .pal-pic').length)) > 2);
    await p.touchscreen.tap(200, 700); await p.waitForTimeout(300);
    await p.evaluate(() => { App.ui.pickTool('select'); App.settings.showRulers = true; App.saveSettings(); App.ui.emit('settings'); }); await p.waitForTimeout(350);
    const rl = { top: await rect(p, '#btnTop'), undo: await rect(p, '#btnUndo') };
    ok('with rulers on, the floating top row moves inside the rulers', rl.top.x >= 20 && rl.top.y >= 20 && rl.undo.y >= 20, JSON.stringify(rl));
    await c.close();
  }

  /* ══ 4) PC: 그대로 ══ */
  {
    const c = await browser.newContext({ viewport: { width: 1280, height: 800 } }), p = await c.newPage(); watch(p);
    await p.goto(URL); await p.waitForTimeout(700);
    await p.evaluate(async () => { await App.projects.create('우리 집', 'furnished'); }); await p.waitForTimeout(800);
    const pc = { cls: await cls(p), top: await seen(p, '#btnTop'), tool: await seen(p, '#btnTool'), pin: await seen(p, '#btnToolPin'), sheet: await seen(p, '#btnSheet'), chip: await seen(p, '#palChip'), shade: await seen(p, '#barsShade'), close: await seen(p, '#sheetClose'), bar: await rect(p, '#toolbar'), mode: await seen(p, '#modeSwitch') };
    ok('PC: nothing folds and none of the phone handles show', pc.cls === '' && !pc.top && !pc.tool && !pc.pin && !pc.sheet && !pc.chip && !pc.shade && !pc.close && pc.mode && pc.bar.h > 400 && pc.bar.w < 90, JSON.stringify(pc));
    await p.evaluate(() => { const it = [...App.doc.all()].find((e) => e.type === 'item' && !e.wallId); App.selection.set([it.id]); }); await p.waitForTimeout(250);
    const q = await p.evaluate(() => [...document.querySelectorAll('#quickBar .btn')].filter((b) => b.getBoundingClientRect().width > 0).map((b) => b.dataset.q).join());
    ok('PC quick bar shows every button in one row (no 더보기)', q === 'rot-,rot+,rot90,dup,array,del', q);
    await p.evaluate(() => App.ui.pickTool('furn')); await p.waitForTimeout(400);
    ok('PC palette shows as before', (await seen(p, '#palette')) && !(await seen(p, '#palChip')));
    await p.setViewportSize({ width: 360, height: 780 }); await p.waitForTimeout(500);
    ok('narrowing the window folds; widening unfolds', (await cls(p)).includes('fold-top') && (await cls(p)).includes('fold-tools'));
    await p.setViewportSize({ width: 1280, height: 800 }); await p.waitForTimeout(500);
    ok('…and back', (await cls(p)) === '' && (await rect(p, '#toolbar')).w < 90);
    await c.close();
  }

  ok('no console errors', errors.length === 0, errors.slice(0, 3).join(' || '));
  await browser.close();
  const pass = results.filter((r) => r.startsWith('PASS')).length;
  console.log(`\n${pass}/${results.length} passed`);
  process.exit(pass === results.length ? 0 : 1);
})().catch((e) => { console.error('CRASH', e); process.exit(2); });
