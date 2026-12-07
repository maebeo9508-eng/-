// 3.11: 아트월을 화면에서 바로(구역·개구부 누르기·끌기·넣기), 꺾인 경계(<), 조립도(벌려 놓은 그림 + 부품 기호),
//       서랍·아래 선반이 달린 테이블, 판재 의자
// 쓰는 법: (cd www && python3 -m http.server 8765 --bind 127.0.0.1 &)  →  node tests/check82.js [그림 폴더]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.resolve(process.argv[2] || '.localtest/shots');
const URL = process.env.HJDM_URL || 'http://127.0.0.1:8765/index.html';
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const ok = (name, cond, extra = '') => { results.push(`${cond ? 'PASS' : 'FAIL'}  ${name} ${cond ? '' : extra}`); console.log(results[results.length - 1]); };
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const watch = (pg) => { pg.on('pageerror', (e) => errors.push(String(e.stack))); pg.on('console', (m) => { if (m.type() === 'error' && !/GL Driver|GPU stall|WebGL/.test(m.text())) errors.push(m.text()); }); };
  const shot = (pg, name) => pg.screenshot({ path: path.join(OUT, `82-${name}.png`) });
  /** 정면도의 벽 좌표 (왼쪽에서 x, 바닥에서 z) → 화면 좌표 */
  const xy = (pg, x, z) => pg.evaluate(([X, Z]) => { const el = App.design.current(), L = App.designDraw.layout(el), q = App.designDraw.paperOf(L, 'front', X, Z), s = App.plan.view.toScreen(q.x, q.y), r = App.plan.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [x, z]);
  const handles = (pg) => pg.evaluate(() => App.design.artwall.ui.handles().map((h) => { const s = App.plan.view.toScreen(h.x, h.y), r = App.plan.canvas.getBoundingClientRect(); return { kind: h.kind, x: r.left + s.x, y: r.top + s.y }; }));
  const bar = (pg) => pg.evaluate(() => { const q = document.getElementById('dsQuick'), r = q.getBoundingClientRect(); return { hidden: q.hidden, state: q.dataset.state, text: q.innerText.replace(/\s+/g, ' ').trim(), right: Math.round(r.right), left: Math.round(r.left), btn: [...q.querySelectorAll('button')].map((b) => { const k = b.getBoundingClientRect(); return { dq: b.dataset.dq, t: b.dataset.t || b.dataset.k || '', on: b.getAttribute('aria-pressed') === 'true', h: Math.round(k.height), w: Math.round(k.width), clip: [b, ...b.querySelectorAll('b, small')].some((e) => e.scrollWidth > e.clientWidth + 1) }; }) }; });
  const P = (pg) => pg.evaluate(() => JSON.parse(JSON.stringify(App.design.current().p)));
  const picked = (pg) => pg.evaluate(() => App.design.artwall.ui.picked());
  const art = (pg) => pg.evaluate(() => JSON.parse(JSON.stringify(App.design.build(App.design.current()).art)));
  const scale = (pg) => pg.evaluate(() => App.plan.view.scale);
  const drag = async (pg, a, dx, dy) => { await pg.mouse.move(a.x, a.y); await pg.mouse.down(); await pg.mouse.move(a.x + dx / 2, a.y + dy / 2, { steps: 4 }); await pg.mouse.move(a.x + dx, a.y + dy, { steps: 4 }); await pg.mouse.up(); await pg.waitForTimeout(250); };
  const dq = (pg, sel) => pg.evaluate((s) => { const b = document.querySelector(`#dsQuick ${s}`); if (b) b.click(); return !!b; }, sel);
  const setField = (pg, id, v) => pg.evaluate(([i, val]) => { const e = document.querySelector(`#${i}`); if (!e) return false; e.value = String(val); e.dispatchEvent(new Event('input', { bubbles: true })); return true; }, [id, v]);
  const foot = (pg, id) => pg.evaluate((i) => { const b = document.querySelector(`#dialogFoot [data-id="${i}"]`); if (b) b.click(); return !!b; }, id);
  /** 캔버스에서 풍선 색(청록)인 점의 수 */
  const teal = (pg) => pg.evaluate(() => { const cv = App.plan.canvas, d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 11) < 12 && Math.abs(d[i + 1] - 114) < 12 && Math.abs(d[i + 2] - 133) < 12) n++; return n; });
  const addDesign = (pg, kind, i, name) => pg.evaluate(([k, idx, n]) => { const K = App.design.KINDS[k]; App.designUI.add(k, K.presets[idx][1], n || K.presets[idx][0]); App.designUI.setView('front'); App.plan.fitToContent(); }, [kind, i, name]);

  /* ══ 1) PC: 아트월을 화면에서 바로 ══ */
  const c = await browser.newContext({ viewport: { width: 1280, height: 860 } }), p = await c.newPage(); watch(p);
  await p.goto(URL); await p.waitForTimeout(700);
  await p.evaluate(async () => { await App.projects.create('3.11 시험', 'design-blank'); }); await p.waitForTimeout(400);
  await addDesign(p, 'artwall', 0, '템바 벽'); await p.waitForTimeout(500);
  let b0 = await bar(p);
  ok('nothing picked: the bar offers zone, niche, TV, shelf, cabinet, fireplace and passage', b0.state === 'add' && b0.btn.filter((b) => b.dq === 'x-add').map((b) => b.t).join() === 'zone,niche,tv,shelf,cab,fire,pass', JSON.stringify(b0));
  let a = await xy(p, 450, 1200); await p.mouse.click(a.x, a.y); await p.waitForTimeout(300);
  b0 = await bar(p);
  ok('clicking a zone picks it and shows its finish chips', JSON.stringify(await picked(p)).includes('"kind":"zone","i":0') && b0.state === 'xzone' && b0.btn.filter((b) => b.dq === 'x-fin').length === 9 && b0.btn.filter((b) => b.dq === 'x-fin' && b.on).map((b) => b.t).join() === 'slat' && /구역 1 · 템바/.test(b0.text), JSON.stringify(b0).slice(0, 300));
  await shot(p, 'artwall-zone');
  await dq(p, '[data-dq="x-fin"][data-t="hex"]'); await p.waitForTimeout(350);
  let z = (await P(p)).zones;
  ok('a chip changes the finish of that zone only and brings its default sizes', z[0].t === 'hex' && z[0].a === 200 && z[0].w === 900 && z[1].t === 'paint' && z[2].t === 'slat', JSON.stringify(z));
  await p.evaluate(() => App.actions.undo()); await p.waitForTimeout(300);
  ok('one undo brings the old finish back, the zone stays picked', (await P(p)).zones[0].t === 'slat' && (await picked(p)).i === 0 && (await bar(p)).btn.find((b) => b.on).t === 'slat');
  // 경계 끌기
  let hs = await handles(p), s = await scale(p);
  ok('there is a handle on each boundary between zones', hs.filter((h) => h.kind === 'zb').length === 2 && hs.length === 2, JSON.stringify(hs));
  await drag(p, hs[0], 300 * s, 0);
  z = (await P(p)).zones;
  let A = await art(p);
  ok('dragging a boundary widens one zone and narrows the next', z[0].w === 1200 && z[1].w === 1500 && A.zones.map((q) => q.x1 - q.x0).join() === '1200,1500,900', JSON.stringify(z));
  await p.evaluate(() => App.actions.undo()); await p.waitForTimeout(250);
  ok('the whole drag is one undo step', (await P(p)).zones.map((q) => q.w).join() === '900,1800,0');
  // 개구부: 누르기 · 끌기 · 크기
  a = await xy(p, 1800, 1250); await p.mouse.click(a.x, a.y); await p.waitForTimeout(300);
  b0 = await bar(p); hs = await handles(p);
  ok('clicking the TV recess picks it: type chips and two size handles', JSON.stringify(await picked(p)).includes('"kind":"op","i":0') && b0.state === 'xop' && b0.btn.filter((b) => b.dq === 'x-otype' && b.on).map((b) => b.t).join() === 'tv' && hs.filter((h) => h.kind === 'opw').length === 1 && hs.filter((h) => h.kind === 'oph').length === 1, JSON.stringify(b0).slice(0, 300));
  await shot(p, 'artwall-op');
  await drag(p, a, 200 * s, -100 * s);
  let o = (await P(p)).ops[0];
  ok('dragging it moves it across and up', o.x === 1250 && o.s === 900 && o.w === 1500, JSON.stringify(o));
  hs = await handles(p);
  await drag(p, hs.find((h) => h.kind === 'opw'), 200 * s, 0);
  hs = await handles(p);
  await drag(p, hs.find((h) => h.kind === 'oph'), 0, -100 * s);
  o = (await P(p)).ops[0];
  ok('the orange handles change its width and height', o.w === 1700 && o.h === 1000 && o.x === 1250, JSON.stringify(o));
  await dq(p, '[data-dq="x-otype"][data-t="niche"]'); await p.waitForTimeout(300);
  const n0 = Math.round((await P(p)).ops[0].n || 0);
  await dq(p, '[data-dq="x-shelf"][data-d="1"]'); await p.waitForTimeout(250);
  o = (await P(p)).ops[0];
  ok('a chip turns it into a niche and ＋ adds a shelf', o.t === 'niche' && Math.round(o.n) === n0 + 1 && (await p.evaluate(() => App.design.build(App.design.current()).parts.filter((q) => /니치 선반/.test(q.n)).length)) === n0 + 1, JSON.stringify(o));
  await dq(p, '[data-dq="x-odims"]'); await p.waitForTimeout(300);
  ok('the size dialog shows width, height, place and shelf count', await p.evaluate(() => ['dsAoW', 'dsAoH', 'dsAoX', 'dsAoS', 'dsAoN'].every((i) => !!document.getElementById(i)) && !!document.querySelector('#dsAoHead') && document.getElementById('dsAoW').value === '1700'));
  await setField(p, 'dsAoW', '1200-200'); await setField(p, 'dsAoS', 600); await foot(p, 'ok'); await p.waitForTimeout(350);
  o = (await P(p)).ops[0];
  ok('numbers (and sums) typed there are applied', o.w === 1000 && o.s === 600, JSON.stringify(o));
  await p.keyboard.press('Escape'); await p.waitForTimeout(250);
  ok('Escape lets go of it', (await picked(p)) === null && (await bar(p)).state === 'add');
  await dq(p, '[data-dq="x-add"][data-k="shelf"]'); await p.waitForTimeout(350);
  let ops = (await P(p)).ops;
  ok('＋선반 adds a floating shelf in a free spot and picks it', ops.length === 2 && ops[1].t === 'shelf' && (await picked(p)).i === 1 && (await art(p)).ops.some((q) => q.i === 1), JSON.stringify(ops[1]));
  await dq(p, '[data-dq="x-odel"]'); await p.waitForTimeout(300);
  ok('삭제 removes it', (await P(p)).ops.length === 1 && (await picked(p)) === null);
  // 구역: 치수 창(하단 웨인스코팅·꺾임) · 색 · 나누기 · 삭제 · 넣기
  a = await xy(p, 450, 2250); await p.mouse.click(a.x, a.y); await p.waitForTimeout(300);
  await dq(p, '[data-dq="x-dims"]'); await p.waitForTimeout(300);
  ok('the zone dialog offers width, slat sizes, dado, slant and bend', await p.evaluate(() => ['dsAzW', 'dsAzA', 'dsAzB', 'dsAzDado', 'dsAzLean', 'dsAzChev'].every((i) => !!document.getElementById(i))));
  await setField(p, 'dsAzChev', -400); await setField(p, 'dsAzDado', 900); await foot(p, 'ok'); await p.waitForTimeout(400);
  z = (await P(p)).zones; A = await art(p);
  ok('a bend (<) and a dado typed there shape the wall', z[0].chev === -400 && z[0].dado === 900 && JSON.stringify(A.zones[0].ro) === '[0,-400,0]' && JSON.stringify(A.zones[1].lo) === '[0,-400,0]', JSON.stringify(z[0]));
  hs = await handles(p);
  const tip = await xy(p, 900 - 400, 1200);
  ok('the boundary handle follows the tip of the bend', Math.abs(hs[0].x - tip.x) < 2 && Math.abs(hs[0].y - tip.y) < 2, JSON.stringify([hs[0], tip]));
  await shot(p, 'artwall-chev');
  await dq(p, '[data-dq="x-color"]'); await p.waitForTimeout(300);
  ok('the colour dialog shows swatches', (await p.evaluate(() => document.querySelectorAll('#dsArtColors [data-c]').length)) >= 8);
  await p.evaluate(() => document.querySelector('#dsArtColors [data-c="walnut"]').click()); await p.waitForTimeout(350);
  ok('a swatch sets the colour of the zone', (await P(p)).zones[0].c === 'walnut');
  await dq(p, '[data-dq="x-split"]'); await p.waitForTimeout(300);
  z = (await P(p)).zones;
  ok('나누기 halves the zone; the bend stays on the right half', z.length === 4 && z[0].w === 450 && z[1].w === 450 && z[0].chev == null && z[1].chev === -400 && z[0].t === 'slat' && z[1].t === 'slat', JSON.stringify(z));
  await dq(p, '[data-dq="x-del"]'); await p.waitForTimeout(300);
  ok('삭제 removes the zone and lets go', (await P(p)).zones.length === 3 && (await picked(p)) === null);
  await dq(p, '[data-dq="x-add"][data-k="zone"]'); await p.waitForTimeout(300);
  z = (await P(p)).zones;
  ok('＋구역 splits the last zone and picks the new one', z.length === 4 && (await picked(p)).i === 3 && (await art(p)).zones.length === 4 && z[3].w === 0, JSON.stringify(z));
  // 다른 그림에서는 건드리지 않음
  await p.evaluate(() => App.designUI.setView('top')); await p.waitForTimeout(300);
  ok('in the plan view there are no zone handles', (await p.evaluate(() => App.designUI.handles().filter((h) => h.kind !== 'size').length)) === 0);
  await p.evaluate(() => App.designUI.setView('front')); await p.waitForTimeout(300);

  /* ══ 2) 조립도 ══ */
  const tabs = await p.evaluate(() => [...document.querySelectorAll('#dsViews [data-dview]')].map((b) => `${b.dataset.dview}:${b.textContent.trim()}`));
  ok('“조립” is the sixth view tab', tabs.join() === 'front:정면,top:평면,side:측면,iso:입체,all:전체,asm:조립', tabs.join());
  await addDesign(p, 'cabinet', 0, '수납장'); await p.waitForTimeout(400);
  const t0 = await teal(p);
  await p.click('#dsViews [data-dview="asm"]'); await p.waitForTimeout(500);
  const asm = await p.evaluate(() => { const A2 = App.designAsm.layout(App.design.current()); return { view: App.designDraw.viewNow(), rows: A2.rows.length, tags: A2.tags.map((t) => t.tag).sort().join(''), barHidden: document.getElementById('dsQuick').hidden }; });
  const t1 = await teal(p);
  ok('the assembly view draws lettered balloons and hides the bar', asm.view === 'asm' && asm.rows === 7 && asm.tags === 'ABCDEFG' && asm.barHidden && t1 > t0 + 200, JSON.stringify({ asm, t0, t1 }));
  await shot(p, 'asm-cabinet');
  const cvr = await p.evaluate(() => { const r = App.plan.canvas.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await p.mouse.click(cvr.x, cvr.y); await p.waitForTimeout(200);
  ok('nothing gets picked there', (await p.evaluate(() => App.designUI.selected())) == null);
  const fits = await p.evaluate(() => { const el = App.design.current(), v = App.designDraw.layout(el).views.asm, a1 = App.plan.view.toScreen(v.x, v.y), b1 = App.plan.view.toScreen(v.x + v.w, v.y + v.h); return { l: a1.x, t: a1.y, r: b1.x, b: b1.y, W: App.plan.width, H: App.plan.height }; });
  ok('drawing and parts list fit the screen', fits.l >= 0 && fits.t >= 0 && fits.r <= fits.W + 1 && fits.b <= fits.H + 1 && fits.b - fits.t > fits.H * 0.5, JSON.stringify(fits));
  await p.keyboard.press('1'); await p.waitForTimeout(250);
  const v1 = await p.evaluate(() => App.designDraw.viewNow());
  await p.keyboard.press('6'); await p.waitForTimeout(250);
  ok('keys 1 and 6 switch between front and assembly', v1 === 'front' && (await p.evaluate(() => App.designDraw.viewNow())) === 'asm');
  await p.click('#tab-summary'); await p.waitForTimeout(300);
  const sumTags = await p.evaluate(() => [...document.querySelectorAll('#pane-summary .ds-tag')].map((e) => e.textContent).join(''));
  ok('the summary shows the same letters next to each row', sumTags.split('').sort().join('') === 'ABCDEFG', sumTags);
  await shot(p, 'asm-summary');
  const pages = await p.evaluate(() => App.designOut.pagesOf([App.design.current()]).map((x) => `${x.kind}:${x.w}x${x.h}`));
  ok('the PDF gains an assembly page right after the drawing', pages[0] === 'sheet:2339x1654' && pages[1] === 'asm:2339x1654' && pages.slice(2).every((x) => /^bom:/.test(x)) && pages.length >= 3, pages.join());
  const pdf = await p.evaluate(async () => { const r = await App.designOut.exportPdf({ noSave: true, only: true }); return r ? { kinds: r.pages.map((x) => x.kind).join(), size: r.blob.size } : null; });
  ok('the PDF builds with it', !!pdf && /^sheet,asm,bom/.test(pdf.kinds) && pdf.size > 50000, JSON.stringify(pdf));
  const csv = await p.evaluate(() => App.design.bomRows(App.design.current()));
  ok('the CSV has the letter in a ninth column', csv[0].length === 9 && csv[0][8] === '기호' && csv[1][8] === 'A');
  fs.writeFileSync(path.join(OUT, '82-asm-page-cabinet.jpg'), Buffer.from((await p.evaluate(() => App.designOut.asmCanvas(App.design.current()).toDataURL('image/jpeg', 0.85))).split(',')[1], 'base64'));
  // 벽은 켜마다 앞뒤로
  await p.evaluate(() => { const el = App.design.all().find((x) => x.kind === 'artwall'); App.designUI.select && App.design.setCurrent ? App.design.setCurrent(el.id) : (App.current.designId = el.id); App.ui.emit('current'); App.designUI.setView('asm'); }); await p.waitForTimeout(600);
  const wall = await p.evaluate(() => { const el = App.design.current(), A2 = App.designAsm.layout(el); return { kind: el.kind, wall: A2.wall, rows: A2.rows.length, tags: A2.tags.length, cols: App.designAsm.rect(el).cols }; });
  ok('a wall is pulled apart by layer with a letter for every row', wall.kind === 'artwall' && wall.wall && wall.rows === wall.tags && wall.rows >= 15 && wall.cols >= 2, JSON.stringify(wall));
  await shot(p, 'asm-artwall');
  fs.writeFileSync(path.join(OUT, '82-asm-page-artwall.jpg'), Buffer.from((await p.evaluate(() => App.designOut.asmCanvas(App.design.current()).toDataURL('image/jpeg', 0.85))).split(',')[1], 'base64'));
  await p.evaluate(() => App.designUI.setView('front')); await p.waitForTimeout(200);

  /* ══ 3) 서랍·아래 선반 테이블, 판재 의자 ══ */
  await p.click('#tab-props'); await p.waitForTimeout(200);
  await addDesign(p, 'table', 10); await p.waitForTimeout(500);
  let f = await p.evaluate(() => ({ dr: (document.querySelector('#pane-props [data-p="drawers"]') || {}).value, sh: (document.querySelector('#pane-props [data-p="shelf2"]') || {}).checked, apron: !!document.querySelector('#pane-props [data-p="apron"]'), dh: !!document.querySelector('#pane-props [data-p="drawerH"]'), n: App.design.build(App.design.current()).parts.filter((q) => /^서랍 앞판$/.test(q.n)).length }));
  ok('the nightstand shows its drawer and shelf fields, not the rail choice', f.dr === '1' && f.sh === true && !f.apron && f.dh && f.n === 1, JSON.stringify(f));
  await shot(p, 'nightstand');
  await p.fill('#pane-props [data-p="drawers"]', '0'); await p.keyboard.press('Tab'); await p.waitForTimeout(400);
  f = await p.evaluate(() => ({ apron: !!document.querySelector('#pane-props [data-p="apron"]'), dh: !!document.querySelector('#pane-props [data-p="drawerH"]'), n: App.design.build(App.design.current()).parts.filter((q) => /^서랍/.test(q.n)).length, rails: App.design.build(App.design.current()).parts.filter((q) => /^가로대/.test(q.n)).length }));
  ok('zero drawers: the rails come back and the drawer fields go', f.apron && !f.dh && f.n === 0 && f.rails === 4, JSON.stringify(f));
  await p.fill('#pane-props [data-p="drawers"]', '1'); await p.keyboard.press('Tab'); await p.waitForTimeout(400);
  ok('one drawer again, and it opens in 3D', (await p.evaluate(() => { const el = App.design.current(); return App.design.build(el).parts.filter((q) => /^서랍 앞판$/.test(q.n)).length === 1 && App.design.movable(el).drawers >= 1; })));
  await p.evaluate(() => App.designUI.setView('asm')); await p.waitForTimeout(500);
  await shot(p, 'asm-nightstand');
  await addDesign(p, 'seat', 5); await p.waitForTimeout(400);
  await p.evaluate(() => { App.designUI.setView('side'); }); await p.waitForTimeout(500);
  f = await p.evaluate(() => ({ type: (document.querySelector('#pane-props [data-p="type"]') || {}).value, lw: !!document.querySelector('#pane-props [data-p="lw"]'), side: !!document.querySelector('#pane-props [data-p="side"]'), splay: !!document.querySelector('#pane-props [data-p="splay"]'), leg: !!document.querySelector('#pane-props [data-p="leg"]'), polys: App.designDraw.outlines(App.design.current()).lines.filter((l) => l.view === 'side' && l.pts.length === 11).length }));
  ok('the board chair: side-frame fields, and the side view shows the cut profile', f.type === 'ply' && f.lw && f.side && !f.splay && !f.leg && f.polys === 2, JSON.stringify(f));
  await shot(p, 'plychair-side');
  await p.evaluate(() => App.designUI.setView('all')); await p.waitForTimeout(500);
  await shot(p, 'plychair-all');
  for (const [tpl, n] of [['design-artwall', 8], ['design-shape', 12]]) {
    const made = await p.evaluate(async (id) => { await App.projects.create('예시', id); return App.design.all().map((e) => `${e.kind}:${App.design.build(e).parts.length}`); }, tpl); await p.waitForTimeout(400);
    ok(`template ${tpl} opens with ${n} designs, all with parts`, made.length === n && made.every((x) => +x.split(':')[1] > 3), made.join());
  }

  /* ══ 4) 휴대폰 ══ */
  const pc = await browser.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const m = await pc.newPage(); watch(m);
  await m.goto(URL); await m.waitForTimeout(700);
  await m.evaluate(async () => { await App.projects.create('폰 시험', 'design-blank'); }); await m.waitForTimeout(400);
  await addDesign(m, 'artwall', 0, '템바 벽'); await m.waitForTimeout(600);
  b0 = await bar(m);
  ok('phone: the add row is folded into one button', b0.state === 'add' && b0.btn.length === 1 && b0.btn[0].dq === 'add-open' && b0.btn[0].h >= 40, JSON.stringify(b0));
  a = await xy(m, 450, 1200); await m.touchscreen.tap(a.x, a.y); await m.waitForTimeout(400);
  b0 = await bar(m);
  ok('phone: a tap picks the zone; the bar fits and nothing is clipped', (await picked(m)).kind === 'zone' && b0.state === 'xzone' && b0.right <= 360 && b0.left >= 0 && b0.btn.every((b) => b.h >= 40) && b0.btn.filter((b) => b.dq !== 'x-fin').every((b) => !b.clip), JSON.stringify(b0));
  ok('phone: the finish chips scroll sideways inside the bar', await m.evaluate(() => { const r = document.querySelector('#dsQuick .ds-q-chips'); return r.scrollWidth > r.clientWidth + 20 && getComputedStyle(r).overflowX !== 'visible'; }));
  await shot(m, 'phone-zone');
  await m.evaluate(() => { const r = document.querySelector('#dsQuick .ds-q-chips'); r.scrollLeft = 120; });
  await m.tap('#dsQuick [data-dq="x-fin"][data-t="board"]'); await m.waitForTimeout(350);
  ok('phone: a chip changes the finish', (await P(m)).zones[0].t === 'board');
  await dq(m, '[data-dq="x-dims"]'); await m.waitForTimeout(400);
  const dlg = await m.evaluate(() => { const ins = ['dsAzW', 'dsAzA', 'dsAzDado', 'dsAzLean', 'dsAzChev'].map((i) => document.getElementById(i)).filter(Boolean), d = ins[0].closest('.field-grid').parentElement; return { over: [...d.querySelectorAll('*'), ...document.querySelectorAll('#dialogFoot button')].filter((e) => { const r = e.getBoundingClientRect(); return r.right > innerWidth + 1 || r.left < -1; }).length, n: ins.length, small: ins.filter((e) => e.getBoundingClientRect().height < 40).length, rows: new Set(ins.map((e) => Math.round(e.getBoundingClientRect().top))).size }; });
  ok('phone: the zone dialog fits the width, with finger-sized fields lined up in rows', dlg.over === 0 && dlg.n >= 4 && dlg.small === 0 && dlg.rows === Math.ceil(dlg.n / 2), JSON.stringify(dlg));
  await shot(m, 'phone-zone-dialog');
  await foot(m, 'cancel'); await m.waitForTimeout(250);
  a = await xy(m, 1800, 1250); await m.touchscreen.tap(a.x, a.y); await m.waitForTimeout(400);
  b0 = await bar(m);
  ok('phone: a tap on the TV recess picks it', (await picked(m)).kind === 'op' && b0.state === 'xop' && b0.right <= 360 && b0.btn.every((b) => b.h >= 40 && !b.clip), JSON.stringify(b0));
  await shot(m, 'phone-op');
  s = await scale(m);
  await drag(m, a, 150 * s, 0);
  ok('phone: dragging moves it', (await P(m)).ops[0].x === 1200, JSON.stringify((await P(m)).ops[0]));
  a = await xy(m, 1950, 1250); await m.touchscreen.tap(a.x, a.y); await m.waitForTimeout(400);
  ok('phone: tapping it again lets go and folds the bar', (await picked(m)) === null && (await bar(m)).btn.length === 1);
  await m.tap('#dsQuick [data-dq="add-open"]'); await m.waitForTimeout(300);
  b0 = await bar(m);
  ok('phone: ＋ 넣기 opens the choices in one row that scrolls sideways, with a close button', b0.btn.filter((b) => b.dq === 'x-add').length === 7 && b0.btn.some((b) => b.dq === 'add-close') && b0.right <= 360 && b0.btn.every((b) => b.h >= 40 && !b.clip) && (await m.evaluate(() => { const sc = document.querySelector('#dsQuick .ds-q-scroll'), x = document.querySelector('#dsQuick [data-dq="add-close"]').getBoundingClientRect(); return sc.scrollWidth > sc.clientWidth + 20 && x.right <= innerWidth && x.width >= 30; })), JSON.stringify(b0));
  await m.tap('#dsQuick [data-dq="x-add"][data-k="niche"]'); await m.waitForTimeout(400);
  b0 = await bar(m);
  ok('phone: a niche is added and picked; − and ＋ change its shelves', (await P(m)).ops.length === 2 && (await picked(m)).i === 1 && b0.btn.filter((b) => b.dq === 'x-shelf').length === 2 && b0.right <= 360 && b0.btn.every((b) => b.h >= 40 && !b.clip), JSON.stringify(b0));
  await shot(m, 'phone-niche');
  // 조립 그림
  await m.evaluate(() => App.designUI.setView('front'));
  await m.tap('#dsViews [data-dview="front"]'); await m.waitForTimeout(300);
  const vt = await m.evaluate(() => [...document.querySelectorAll('#dsViews [data-dview]')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 20 && r.height > 20; }).map((b) => b.dataset.dview));
  ok('phone: the view button opens six choices', vt.join() === 'front,top,side,iso,all,asm', vt.join());
  await m.tap('#dsViews [data-dview="asm"]'); await m.waitForTimeout(600);
  const ma = await m.evaluate(() => { const el = App.design.current(), v = App.designDraw.layout(el).views.asm, a1 = App.plan.view.toScreen(v.x, v.y), b1 = App.plan.view.toScreen(v.x + v.w, v.y + v.h); return { view: App.designDraw.viewNow(), l: a1.x, r: b1.x, t: a1.y, b: b1.y, W: App.plan.width, H: App.plan.height, hidden: document.getElementById('dsQuick').hidden }; });
  ok('phone: the assembly drawing and its parts list fill the width', ma.view === 'asm' && ma.hidden && ma.l >= 0 && ma.r <= ma.W + 1 && ma.r - ma.l > ma.W * 0.8 && ma.b <= ma.H + 1 && (await teal(m)) > 400, JSON.stringify(ma));
  await shot(m, 'phone-asm');

  ok('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  const fail = results.filter((r) => r.startsWith('FAIL')).length;
  console.log(`\ncheck82: ${results.length - fail}/${results.length} passed`);
  process.exit(fail ? 1 : 0);
})();
