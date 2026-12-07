// 3.12: 아트월의 띄운 하부장·벽난로 자리·구역 경계 세로 조명, 틀만 보기(틀 도면)와 PDF 틀 도면 쪽,
//       아치 책장·계단형 책장·A자 선반·ㄱ자 책상
// 쓰는 법: (cd www && python3 -m http.server 8765 --bind 127.0.0.1 &)  →  node tests/check83.js [그림 폴더]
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
  const shot = (pg, name) => pg.screenshot({ path: path.join(OUT, `83-${name}.png`) });
  const xy = (pg, x, z) => pg.evaluate(([X, Z]) => { const el = App.design.current(), L = App.designDraw.layout(el), q = App.designDraw.paperOf(L, 'front', X, Z), s = App.plan.view.toScreen(q.x, q.y), r = App.plan.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [x, z]);
  const bar = (pg) => pg.evaluate(() => { const q = document.getElementById('dsQuick'), r = q.getBoundingClientRect(); return { hidden: q.hidden, state: q.dataset.state, text: q.innerText.replace(/\s+/g, ' ').trim(), right: Math.round(r.right), left: Math.round(r.left), btn: [...q.querySelectorAll('button')].map((b) => { const k = b.getBoundingClientRect(); return { dq: b.dataset.dq, t: b.dataset.t || b.dataset.k || '', on: b.getAttribute('aria-pressed') === 'true', h: Math.round(k.height), w: Math.round(k.width), clip: [b, ...b.querySelectorAll('b, small')].some((e) => e.scrollWidth > e.clientWidth + 1) }; }) }; });
  const P = (pg) => pg.evaluate(() => JSON.parse(JSON.stringify(App.design.current().p)));
  const picked = (pg) => pg.evaluate(() => App.design.artwall.ui.picked());
  const parts = (pg, re) => pg.evaluate((src) => { const r = new RegExp(src); return App.design.build(App.design.current()).parts.filter((q) => r.test(q.n)).map((q) => ({ n: q.n, x: q.x, y: q.y, z: q.z, w: q.w, d: q.d, h: q.h, door: !!q.door })); }, re.source);
  const scale = (pg) => pg.evaluate(() => App.plan.view.scale);
  const drag = async (pg, a, dx, dy) => { await pg.mouse.move(a.x, a.y); await pg.mouse.down(); await pg.mouse.move(a.x + dx / 2, a.y + dy / 2, { steps: 4 }); await pg.mouse.move(a.x + dx, a.y + dy, { steps: 4 }); await pg.mouse.up(); await pg.waitForTimeout(250); };
  const dq = (pg, sel) => pg.evaluate((s) => { const b = document.querySelector(`#dsQuick ${s}`); if (b) b.click(); return !!b; }, sel);
  const setField = (pg, id, v) => pg.evaluate(([i, val]) => { const e = document.querySelector(`#${i}`); if (!e) return false; e.value = String(val); e.dispatchEvent(new Event('input', { bubbles: true })); return true; }, [id, v]);
  const foot = (pg, id) => pg.evaluate((i) => { const b = document.querySelector(`#dialogFoot [data-id="${i}"]`); if (b) b.click(); return !!b; }, id);
  const addDesign = (pg, kind, i, name) => pg.evaluate(([k, idx, n]) => { App.current.designFrame = false; const K = App.design.KINDS[k]; App.designUI.add(k, K.presets[idx][1], n || K.presets[idx][0]); App.designUI.setView('front'); App.plan.fitToContent(); }, [kind, i, name]);
  const setP = async (pg, key, value) => { const sel = `#pane-props [data-p="${key}"]`; const tag = await pg.evaluate((s) => { const e = document.querySelector(s); return e ? e.tagName : ''; }, sel); if (tag === 'SELECT') await pg.selectOption(sel, String(value)); else { await pg.fill(sel, String(value)); await pg.keyboard.press('Tab'); } await pg.waitForTimeout(400); return !!tag; };

  /* ══ 1) PC: 새 설계 창에 새 종류 ══ */
  const c = await browser.newContext({ viewport: { width: 1280, height: 860 } }), p = await c.newPage(); watch(p);
  await p.goto(URL); await p.waitForTimeout(700);
  await p.evaluate(async () => { await App.projects.create('3.12 시험', 'design-blank'); }); await p.waitForTimeout(400);
  await p.evaluate(() => { App.designUI.newDialog(); }); await p.waitForTimeout(350);
  const nd = await p.evaluate(() => ({ arch: document.querySelectorAll('.ds-new [data-kind="archcase"]').length, stair: document.querySelectorAll('.ds-new [data-kind="stairshelf"]').length, a: document.querySelectorAll('.ds-new [data-kind="ashelf"]').length, wall: document.querySelectorAll('.ds-new [data-kind="artwall"]').length, table: document.querySelectorAll('.ds-new [data-kind="table"]').length, over: [...document.querySelectorAll('.ds-new button')].filter((b) => b.getBoundingClientRect().right > innerWidth).length }));
  ok('the new-design dialog lists the arched bookcase, stair bookcase, A-frame shelf and the new wall and desk examples', nd.arch === 3 && nd.stair === 3 && nd.a === 3 && nd.wall === 11 && nd.table === 13 && nd.over === 0, JSON.stringify(nd));
  await shot(p, 'new-dialog');
  await p.evaluate(() => { document.querySelector('.ds-new [data-kind="artwall"][data-preset="9"]').click(); }); await p.waitForTimeout(700);

  /* ══ 2) 띄운 하부장 ══ */
  let b0 = await bar(p);
  ok('the add row offers seven things', b0.state === 'add' && b0.btn.filter((b) => b.dq === 'x-add').map((b) => b.t).join() === 'zone,niche,tv,shelf,cab,fire,pass', JSON.stringify(b0).slice(0, 300));
  ok('the wall has a white five-door cabinet hanging in front', (await parts(p, /^하부장 문짝$/)).length === 5 && (await parts(p, /^하부장 문짝$/)).every((q) => q.door && q.y === -400) && (await p.evaluate(() => !document.getElementById('btnDsDoors').hidden)));
  await shot(p, 'cab-wall');
  let a = await xy(p, 1800, 420); await p.mouse.click(a.x, a.y); await p.waitForTimeout(300);
  b0 = await bar(p);
  ok('clicking the cabinet picks it: door count, six type chips', JSON.stringify(await picked(p)).includes('"kind":"op","i":1') && b0.state === 'xop' && /하부장 · 문 5/.test(b0.text) && b0.btn.filter((b) => b.dq === 'x-otype').length === 6 && b0.btn.filter((b) => b.dq === 'x-otype' && b.on).map((b) => b.t).join() === 'cab' && b0.btn.filter((b) => b.dq === 'x-shelf').length === 2, JSON.stringify(b0).slice(0, 400));
  await shot(p, 'cab-picked');
  await dq(p, '[data-dq="x-shelf"][data-d="-1"]'); await p.waitForTimeout(300);
  const d4 = (await parts(p, /^하부장 문짝$/)).length;
  await dq(p, '[data-dq="x-shelf"][data-d="1"]'); await dq(p, '[data-dq="x-shelf"][data-d="1"]'); await p.waitForTimeout(300);
  ok('− and ＋ change the number of doors', d4 === 4 && (await parts(p, /^하부장 문짝$/)).length === 6 && (await P(p)).ops[1].n === 6 && /문 6/.test((await bar(p)).text));
  const s = await scale(p);
  await drag(p, a, 200 * s, 0);
  ok('dragging moves it along the wall', (await P(p)).ops[1].x === 800 && (await parts(p, /^하부장 천판$/))[0].x === 800, JSON.stringify((await P(p)).ops[1]));
  await dq(p, '[data-dq="x-odims"]'); await p.waitForTimeout(300);
  ok('its dialog has depth and door count, no arch choice', await p.evaluate(() => ['dsAoW', 'dsAoH', 'dsAoDp', 'dsAoX', 'dsAoS', 'dsAoN'].every((i) => !!document.getElementById(i)) && !document.querySelector('#dsAoHead') && document.getElementById('dsAoN').value === '6' && document.getElementById('dsAoDp').value === '400' && !!document.querySelector('#dsAoLed')));
  await setField(p, 'dsAoDp', 450); await setField(p, 'dsAoN', 0); await foot(p, 'ok'); await p.waitForTimeout(400);
  let o = (await P(p)).ops[1];
  ok('depth typed there moves the doors out; zero doors means by width', o.dp === 450 && o.n == null && (await parts(p, /^하부장 문짝$/)).length === 5 && (await parts(p, /^하부장 문짝$/))[0].y === -450, JSON.stringify(o));

  /* ══ 3) 벽난로 자리 ══ */
  await dq(p, '[data-dq="x-otype"][data-t="fire"]'); await p.waitForTimeout(350);
  o = (await P(p)).ops[1];
  ok('a chip turns it into a fireplace recess with the unit inside', o.t === 'fire' && o.led == null && o.head == null && (await parts(p, /^전기 벽난로$/)).length === 1 && (await parts(p, /^벽난로 자리/)).length >= 4 && (await parts(p, /^하부장/)).length === 0, JSON.stringify(o));
  await dq(p, '[data-dq="x-odims"]'); await p.waitForTimeout(300);
  ok('its dialog is just size and place', await p.evaluate(() => ['dsAoW', 'dsAoH', 'dsAoX', 'dsAoS'].every((i) => !!document.getElementById(i)) && !document.getElementById('dsAoN') && !document.getElementById('dsAoDp') && !document.querySelector('#dsAoLed') && !document.querySelector('#dsAoHead')));
  await foot(p, 'cancel'); await p.waitForTimeout(200);
  await shot(p, 'fire-converted');
  await dq(p, '[data-dq="x-otype"][data-t="cab"]'); await p.waitForTimeout(350);
  ok('and back into a cabinet at a sensible depth', (await P(p)).ops[1].t === 'cab' && (await P(p)).ops[1].dp >= 250 && (await parts(p, /^하부장 문짝$/)).length >= 1);
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  await addDesign(p, 'artwall', 6, '웨인스코팅 벽'); await p.waitForTimeout(500);
  await dq(p, '[data-dq="x-add"][data-k="fire"]'); await p.waitForTimeout(400);
  let ops = (await P(p)).ops;
  ok('＋벽난로 adds a recess in the middle of an empty wall and picks it', ops.length === 1 && ops[0].t === 'fire' && ops[0].w === 1200 && ops[0].x === 900 && (await picked(p)).i === 0 && (await p.evaluate(() => App.design.build(App.design.current()).art.ops.some((q) => q.i === 0 && q.t === 'fire'))), JSON.stringify(ops[0]));
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  await dq(p, '[data-dq="x-add"][data-k="cab"]'); await p.waitForTimeout(400);
  ops = (await P(p)).ops;
  ok('a cabinet that finds no free spot beside it is still added, and the bar says it is left out', ops.length === 2 && ops[1].t === 'cab' && (await picked(p)).i === 1 && /겹쳐/.test((await bar(p)).text) && (await p.evaluate(() => !App.design.build(App.design.current()).art.ops.some((q) => q.i === 1))), JSON.stringify(ops[1]));
  await addDesign(p, 'artwall', 4, '루바 벽'); await p.waitForTimeout(500);
  await dq(p, '[data-dq="x-add"][data-k="cab"]'); await p.waitForTimeout(400);
  ops = (await P(p)).ops;
  ok('＋하부장 under the shelves adds a cabinet with its depth', ops.length === 2 && ops[1].t === 'cab' && ops[1].dp === 400 && ops[1].w === 1800 && (await picked(p)).i === 1 && (await parts(p, /^하부장 문짝$/)).length === 4, JSON.stringify(ops[1]));

  /* ══ 4) 구역 경계 세로 조명 ══ */
  await addDesign(p, 'artwall', 10, '벽난로 벽'); await p.waitForTimeout(600);
  const runs0 = await p.evaluate(() => App.design.build(App.design.current()).parts.filter((q) => q.role === 'lite' && !q.halo).length);
  await shot(p, 'fire-wall');
  a = await xy(p, 450, 2200); await p.mouse.click(a.x, a.y); await p.waitForTimeout(300);
  await dq(p, '[data-dq="x-dims"]'); await p.waitForTimeout(300);
  ok('the zone dialog has the boundary light switch, on for this zone', await p.evaluate(() => { const g = document.querySelector('#dsAzLed'); return !!g && [...g.querySelectorAll('button')].length === 2 && g.querySelector('[aria-pressed="true"], .is-on, [aria-checked="true"]') != null; }));
  await p.evaluate(() => { const g = document.querySelector('#dsAzLed'); g.querySelectorAll('button')[0].click(); }); await foot(p, 'ok'); await p.waitForTimeout(400);
  const runs1 = await p.evaluate(() => App.design.build(App.design.current()).parts.filter((q) => q.role === 'lite' && !q.halo).length);
  ok('switching it off removes that light line', runs0 === 2 && runs1 === 1 && (await P(p)).zones[0].led == null && (await P(p)).zones[1].led === '1');
  await p.evaluate(() => App.actions.undo()); await p.waitForTimeout(300);
  ok('undo brings it back', (await p.evaluate(() => App.design.build(App.design.current()).parts.filter((q) => q.role === 'lite' && !q.halo).length)) === 2);
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);

  /* ══ 5) 틀만 보기 (틀 도면) ══ */
  ok('“틀만” is offered for a wall and starts off', await p.evaluate(() => { const b = document.getElementById('btnDsFrame'); return !!b && !b.hidden && b.getAttribute('aria-pressed') === 'false' && b.textContent.trim() === '틀만'; }));
  await p.click('#btnDsFrame'); await p.waitForTimeout(500);
  const fr = await p.evaluate(() => { const el = App.design.current(), L = App.designDraw.layout(el); return { on: App.current.designFrame, pressed: document.getElementById('btnDsFrame').getAttribute('aria-pressed'), mode: L.frameMode, cx: App.designDraw.chain(L, 'x').join(), state: document.getElementById('dsQuick').dataset.state || '', spec: App.designDraw.specLines(L, 600)[0] }; });
  ok('turning it on shows the frame drawing with rough openings', fr.on === true && fr.pressed === 'true' && fr.mode && fr.cx === '0,1141,1191,2409,2459,3600' && !/^x/.test(fr.state) && /^틀 도면/.test(fr.spec), JSON.stringify(fr));
  await shot(p, 'frame-view');
  a = await xy(p, 450, 2200); await p.mouse.click(a.x, a.y); await p.waitForTimeout(250);
  const none = await picked(p);
  const stud = await p.evaluate(() => { const el = App.design.current(), q = App.design.build(el).parts.find((x) => x.n === '샛기둥'), L = App.designDraw.layout(el), a2 = App.designDraw.paperOf(L, 'front', q.x + q.w / 2, q.z + q.h * 0.3), s2 = App.plan.view.toScreen(a2.x, a2.y), r = App.plan.canvas.getBoundingClientRect(); return { x: r.left + s2.x, y: r.top + s2.y }; });
  await p.mouse.click(stud.x, stud.y); await p.waitForTimeout(300);
  ok('there, zones are not picked; a tap on a stud selects the stud', none === null && (await p.evaluate(() => { const id = App.designUI.selected(), q = id && App.design.build(App.design.current()).parts.find((x) => x.id === id); return q ? q.n : ''; })) === '샛기둥');
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  await p.evaluate(() => App.designUI.setView('all')); await p.waitForTimeout(400);
  await shot(p, 'frame-all');
  await p.evaluate(() => App.designUI.setView('front')); await p.waitForTimeout(200);
  const pages = await p.evaluate(() => App.designOut.pagesOf([App.design.current()]).map((x) => `${x.kind}:${x.w}x${x.h}`));
  ok('the PDF has a frame page after the drawing, before the assembly page', pages[0] === 'sheet:2339x1654' && pages[1] === 'frame:2339x1654' && pages[2] === 'asm:2339x1654' && pages.slice(3).every((x) => /^bom:/.test(x)), pages.join());
  const two = await p.evaluate(() => { const pg = App.designOut.pagesOf([App.design.current()]), ink = (cv) => { const d = cv.getContext('2d').getImageData(300, 200, 1700, 1000).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 150 && d[i + 1] > 100 && d[i + 2] < 120) n++; return n; }; return { sheet: ink(pg[0].canvas), frame: ink(pg[1].canvas), scale: [pg[0].scale, pg[1].scale] }; });
  ok('the frame page is the front view alone at a larger scale, and the drawing page keeps the finish', two.scale[1] < two.scale[0] && two.scale[1] <= 25, JSON.stringify(two));
  fs.writeFileSync(path.join(OUT, '83-frame-page.jpg'), Buffer.from((await p.evaluate(() => App.designOut.pagesOf([App.design.current()])[1].canvas.toDataURL('image/jpeg', 0.85))).split(',')[1], 'base64'));
  const pdf = await p.evaluate(async () => { const r = await App.designOut.exportPdf({ noSave: true, only: true }); return r ? { kinds: r.pages.map((x) => x.kind).join(), size: r.blob.size } : null; });
  ok('the PDF builds with it', !!pdf && /^sheet,frame,asm,bom/.test(pdf.kinds) && pdf.size > 50000, JSON.stringify(pdf));
  await p.click('#btnDsFrame'); await p.waitForTimeout(400);
  a = await xy(p, 450, 2200); await p.mouse.click(a.x, a.y); await p.waitForTimeout(250);
  ok('turning it off brings the finish and zone picking back', (await p.evaluate(() => App.current.designFrame)) === false && (await picked(p)) != null && (await picked(p)).kind === 'zone');
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  await addDesign(p, 'gate', 0); await p.waitForTimeout(400);
  const gate = await p.evaluate(() => ({ hidden: document.getElementById('btnDsFrame').hidden, pages: App.designOut.pagesOf([App.design.current()]).map((x) => x.kind).join() }));
  ok('a gate has it too', !gate.hidden && /^sheet,frame,asm/.test(gate.pages), JSON.stringify(gate));
  await addDesign(p, 'cabinet', 0); await p.waitForTimeout(400);
  const cabp = await p.evaluate(() => ({ hidden: document.getElementById('btnDsFrame').hidden, pages: App.designOut.pagesOf([App.design.current()]).map((x) => x.kind).join() }));
  ok('furniture has no frame button and no frame page', cabp.hidden && /^sheet,asm,bom/.test(cabp.pages), JSON.stringify(cabp));

  /* ══ 6) 가구 ══ */
  await p.click('#tab-props'); await p.waitForTimeout(150);
  await addDesign(p, 'archcase', 0); await p.waitForTimeout(500);
  let sz = await p.evaluate(() => { const B = App.design.build(App.design.current()); return { size: B.size, arcs: B.parts.filter((q) => q.s === 'arc').length, sides: B.parts.filter((q) => q.n === '옆판').map((q) => q.h) }; });
  ok('the arched bookcase: bent top on two sides', sz.arcs === 3 && sz.size.w === 800 && Math.abs(sz.size.h - 1800) < 0.2 && sz.sides.join() === '1403,1403', JSON.stringify(sz));
  await p.evaluate(() => App.designUI.setView('all')); await p.waitForTimeout(400); await shot(p, 'archcase');
  await setP(p, 'arch', 'low');
  sz = await p.evaluate(() => { const B = App.design.build(App.design.current()); return { h: B.size.h, sides: B.parts.filter((q) => q.n === '옆판').map((q) => q.h) }; });
  ok('a low arch keeps the height and raises the sides', Math.abs(sz.h - 1800) < 0.2 && sz.sides[0] === 1800 - 191 - 15, JSON.stringify(sz));
  await addDesign(p, 'stairshelf', 0); await p.waitForTimeout(500);
  await p.evaluate(() => App.designUI.setView('all')); await p.waitForTimeout(400); await shot(p, 'stairshelf');
  await setP(p, 'dir', 'left');
  ok('the stair bookcase flips to the other hand', await p.evaluate(() => { const v = App.design.build(App.design.current()).parts.filter((q) => q.n === '세로판').sort((x, y) => x.x - y.x); return v.length === 5 && v[0].h === 1600 && v[4].h < 450; }));
  await setP(p, 'cols', 5);
  ok('more steps make more cubbies', await p.evaluate(() => { const B = App.design.build(App.design.current()); return B.info[0][1] === '15칸' && B.parts.filter((q) => q.n === '세로판').length === 6; }));
  await addDesign(p, 'ashelf', 0); await p.waitForTimeout(500);
  await p.evaluate(() => App.designUI.setView('side')); await p.waitForTimeout(400); await shot(p, 'ashelf-side');
  await setP(p, 'levels', 5);
  ok('the A-frame shelf: four leaning legs, one more shelf when asked', await p.evaluate(() => { const B = App.design.build(App.design.current()); return B.parts.filter((q) => /^다리/.test(q.n)).length === 4 && B.parts.filter((q) => q.n === '선반').length === 4 && B.parts.filter((q) => q.n === '윗선반').length === 1; }));
  await addDesign(p, 'table', 12); await p.waitForTimeout(500);
  await p.evaluate(() => App.designUI.setView('top')); await p.waitForTimeout(400); await shot(p, 'elldesk-top');
  let tf = await p.evaluate(() => ({ w2: !!document.querySelector('#pane-props [data-p="W2"]'), d2: !!document.querySelector('#pane-props [data-p="D2"]'), dr: !!document.querySelector('#pane-props [data-p="drawers"]'), legs: App.design.build(App.design.current()).parts.filter((q) => q.n === '다리').length }));
  ok('the corner desk shows its wing sizes and stands on six legs', tf.w2 && tf.d2 && !tf.dr && tf.legs === 6, JSON.stringify(tf));
  await setP(p, 'W2', 700);
  ok('the wing width typed there is used', await p.evaluate(() => App.design.build(App.design.current()).parts.find((q) => /^상판 \(날개\)/.test(q.n)).w === 700));
  await setP(p, 'shape', 'rect');
  tf = await p.evaluate(() => ({ w2: !!document.querySelector('#pane-props [data-p="W2"]'), dr: !!document.querySelector('#pane-props [data-p="drawers"]'), legs: App.design.build(App.design.current()).parts.filter((q) => q.n === '다리').length }));
  ok('back to a plain top: four legs, the drawer field returns', !tf.w2 && tf.dr && tf.legs === 4, JSON.stringify(tf));
  await p.evaluate(() => { const el = App.design.all().find((e) => e.kind === 'archcase'); App.current.designId = el.id; App.ui.emit('current'); App.designUI.setView('asm'); }); await p.waitForTimeout(600);
  ok('the arched bookcase has an assembly drawing with a letter for every row', await p.evaluate(() => { const A = App.designAsm.layout(App.design.current()); return App.design.current().kind === 'archcase' && A.rows.length >= 8 && A.tags.length === A.rows.length; }));
  await shot(p, 'archcase-asm');
  for (const [tpl, n] of [['design-artwall', 8], ['design-shape', 12]]) {
    const made = await p.evaluate(async (id) => { await App.projects.create('예시', id); return App.design.all().map((e) => `${e.kind}:${App.design.build(e).parts.length}`); }, tpl); await p.waitForTimeout(400);
    ok(`template ${tpl} opens with ${n} designs, all with parts`, made.length === n && made.every((x) => +x.split(':')[1] > 3), made.join());
  }

  /* ══ 7) 휴대폰 ══ */
  const pc = await browser.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const m = await pc.newPage(); watch(m);
  await m.goto(URL); await m.waitForTimeout(700);
  await m.evaluate(async () => { await App.projects.create('폰 시험', 'design-blank'); }); await m.waitForTimeout(400);
  await addDesign(m, 'artwall', 9, '하부장 벽'); await m.waitForTimeout(600);
  await m.tap('#dsQuick [data-dq="add-open"]'); await m.waitForTimeout(300);
  b0 = await bar(m);
  const sc = await m.evaluate(() => { const e = document.querySelector('#dsQuick .ds-q-scroll'), x = document.querySelector('#dsQuick [data-dq="add-close"]').getBoundingClientRect(); return { sw: e.scrollWidth, cw: e.clientWidth, xr: Math.round(x.right), xw: Math.round(x.width) }; });
  ok('phone: seven choices in one row that slides, the close button stays put', b0.btn.filter((b) => b.dq === 'x-add').length === 7 && b0.right <= 360 && b0.btn.every((b) => b.h >= 40 && !b.clip) && sc.sw > sc.cw + 60 && sc.xr <= 360 && sc.xw >= 30, JSON.stringify({ sc, r: b0.right }));
  await shot(m, 'phone-add');
  await m.evaluate(() => { document.querySelector('#dsQuick .ds-q-scroll').scrollLeft = 400; });
  await m.tap('#dsQuick [data-dq="x-add"][data-k="pass"]'); await m.waitForTimeout(400);
  ok('phone: the last choice can be reached and tapped', (await P(m)).ops.length === 3 && (await P(m)).ops[2].t === 'pass' && (await picked(m)).i === 2);
  await dq(m, '[data-dq="x-odel"]'); await m.waitForTimeout(300);
  a = await xy(m, 1800, 420); await m.touchscreen.tap(a.x, a.y); await m.waitForTimeout(400);
  b0 = await bar(m);
  ok('phone: a tap picks the cabinet; the bar fits with − ＋ for doors', (await picked(m)).i === 1 && b0.state === 'xop' && b0.right <= 360 && b0.btn.every((b) => b.h >= 40 && !b.clip) && b0.btn.filter((b) => b.dq === 'x-shelf').length === 2 && /하부장/.test(b0.text), JSON.stringify(b0));
  ok('phone: six type chips slide sideways', await m.evaluate(() => { const r = document.querySelector('#dsQuick .ds-q-chips'); return r.querySelectorAll('button').length === 6 && r.scrollWidth > r.clientWidth + 10; }));
  await shot(m, 'phone-cab');
  await dq(m, '[data-dq="x-odims"]'); await m.waitForTimeout(400);
  const dlg = await m.evaluate(() => { const ins = ['dsAoW', 'dsAoH', 'dsAoDp', 'dsAoX', 'dsAoS', 'dsAoN'].map((i) => document.getElementById(i)).filter(Boolean), d = ins[0].closest('.field-grid').parentElement; return { n: ins.length, over: [...d.querySelectorAll('*'), ...document.querySelectorAll('#dialogFoot button')].filter((e) => { const r = e.getBoundingClientRect(); return r.right > innerWidth + 1 || r.left < -1; }).length, small: ins.filter((e) => e.getBoundingClientRect().height < 40).length }; });
  ok('phone: the cabinet dialog fits the width with finger-sized fields', dlg.n === 6 && dlg.over === 0 && dlg.small === 0, JSON.stringify(dlg));
  await shot(m, 'phone-cab-dialog');
  await foot(m, 'cancel'); await m.waitForTimeout(250);
  await m.keyboard.press('Escape'); await m.waitForTimeout(150);
  await m.evaluate(() => document.getElementById('btnDsFrame').click()); await m.waitForTimeout(500);
  const mf = await m.evaluate(() => { const el = App.design.current(), L = App.designDraw.layout(el), v = L.views.front, a1 = App.plan.view.toScreen(v.x, v.y), b1 = App.plan.view.toScreen(v.x + v.w, v.y + v.h); return { mode: L.frameMode, l: a1.x, r: b1.x, W: App.plan.width }; });
  ok('phone: the frame drawing stays on screen', mf.mode && mf.l >= 0 && mf.r <= mf.W + 1, JSON.stringify(mf));
  await shot(m, 'phone-frame');
  await m.evaluate(() => document.getElementById('btnDsFrame').click()); await m.waitForTimeout(300);
  await addDesign(m, 'archcase', 0); await m.waitForTimeout(600);
  await shot(m, 'phone-archcase');
  ok('phone: the arched bookcase is drawn inside the screen', await m.evaluate(() => { const el = App.design.current(), L = App.designDraw.layout(el), v = L.views.front, a1 = App.plan.view.toScreen(v.x, v.y), b1 = App.plan.view.toScreen(v.x + v.w, v.y + v.h); return a1.x >= 0 && b1.x <= App.plan.width + 1 && a1.y >= 0 && b1.y <= App.plan.height + 1 && b1.y - a1.y > 250; }));

  ok('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  const fail = results.filter((r) => r.startsWith('FAIL')).length;
  console.log(`\ncheck83: ${results.length - fail}/${results.length} passed`);
  process.exit(fail ? 1 : 0);
})();
