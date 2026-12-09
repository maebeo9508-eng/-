// 3.13: 설계 화면에서 자유롭게 — 고른 부재의 화살표(누르면 한 칸 · 꾹 누르면 계속 · 끌면 한 방향), 돌리기 점(끌기·누르면 돌리기 창),
//       어느 방향으로든 돌리기(두 그림에서 돌리면 회전 행렬), 3D 돌리기 점, 모양 그리기(점 찍기), 꼭짓점 둥글게·변 휘기·점 넣기, 모양 21가지
// 쓰는 법: (cd www && python3 -m http.server 8765 --bind 127.0.0.1 &)  →  node tests/check84.js [그림 폴더]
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
  const shot = (pg, name) => pg.screenshot({ path: path.join(OUT, `84-${name}.png`) });
  const H = (pg) => pg.evaluate(() => App.designUI.handles().map((h) => { const s = App.plan.view.toScreen(h.x, h.y), r = App.plan.canvas.getBoundingClientRect(); return { kind: h.kind, dir: h.dir, i: h.i, la: h.la, sg: h.sg, curved: !!h.curved, x: Math.round(r.left + s.x), y: Math.round(r.top + s.y) }; }));
  const part = (pg, id) => pg.evaluate((i) => JSON.parse(JSON.stringify(App.design.current().parts.find((x) => x.id === (i || App.designUI.selected())) || null)), id || null);
  const byName = (pg, n) => pg.evaluate((nm) => { const ps = App.design.current().parts.filter((x) => x.n === nm); return JSON.parse(JSON.stringify(ps[ps.length - 1] || null)); }, n);
  const xy = (pg, a, z, view = 'front') => pg.evaluate(([A, Z, v]) => { const el = App.design.current(), L = App.designDraw.layout(el), q = App.designDraw.paperOf(L, v, A, Z), s = App.plan.view.toScreen(q.x, q.y), r = App.plan.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [a, z, view]);
  const centre = (pg, id) => pg.evaluate((i) => { const el = App.design.current(), q = App.design.build(el).parts.find((x) => x.id === i), L = App.designDraw.layout(el), c = App.designDraw.paperOf(L, 'front', q.x + q.w / 2, q.z + q.h / 2), s = App.plan.view.toScreen(c.x, c.y), r = App.plan.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, id);
  const quick = (pg) => pg.evaluate(() => { const q = document.getElementById('dsQuick'), r = q.getBoundingClientRect(); return { hidden: q.hidden, state: q.dataset.state, text: q.innerText.replace(/\s+/g, ' ').trim(), right: Math.round(r.right), btn: [...q.querySelectorAll('button')].map((b) => { const k = b.getBoundingClientRect(); return { dq: b.dataset.dq, d: b.dataset.d || '', h: Math.round(k.height), w: Math.round(k.width), r: Math.round(k.right), off: b.disabled, clip: b.scrollWidth > b.clientWidth + 1 }; }) }; });
  const dq = (pg, sel) => pg.evaluate((s) => { const b = document.querySelector(`#dsQuick ${s}`); if (b && !b.disabled) b.click(); return !!b && !b.disabled; }, sel);
  const foot = (pg, id) => pg.evaluate((i) => { const b = document.querySelector(`#dialogFoot [data-id="${i}"]`); if (b) b.click(); return !!b; }, id);
  const scale = (pg) => pg.evaluate(() => App.plan.view.scale);
  const drag = async (pg, a, b, steps = 5) => { await pg.mouse.move(a.x, a.y); await pg.mouse.down(); await pg.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps }); await pg.mouse.move(b.x, b.y, { steps }); await pg.mouse.up(); await pg.waitForTimeout(250); };
  const undo = async (pg) => { await pg.evaluate(() => App.actions.undo()); await pg.waitForTimeout(200); };
  const SETUP = [
    { id: 'sh', s: 'box', n: '선반', m: 'ply18', x: 0, y: 0, z: 400, w: 600, d: 250, h: 18 },
    { id: 'sd', s: 'box', n: '옆판', m: 'ply18', x: 700, y: 0, z: 0, w: 18, d: 250, h: 900 },
    { id: 'bk', s: 'box', n: '뒤판', m: 'ply18', x: 1000, y: 0, z: 0, w: 1200, d: 18, h: 900 },
  ];
  const start = (pg, name) => pg.evaluate(([nm, parts]) => { App.designUI.add('free', null, nm); App.ui.pickTool('dselect'); const el = App.design.current(); App.doc.transact('시험', () => App.doc.update(el.id, { parts })); App.designUI.select('sh'); App.designUI.setView('front'); App.plan.fitToContent(); }, [name, SETUP]);

  /* ══ 1) PC: 화살표 ══ */
  const c = await browser.newContext({ viewport: { width: 1280, height: 860 } }), p = await c.newPage(); watch(p);
  await p.goto(URL); await p.waitForTimeout(700);
  await p.evaluate(async () => { await App.projects.create('3.13 시험', 'design-blank'); }); await p.waitForTimeout(400);
  await start(p, '자유 시험'); await p.waitForTimeout(400);
  let hs = await H(p);
  ok('a picked board shows four arrows, a rotate point and its size points', ['r', 'l', 'u', 'd'].every((d) => hs.some((h) => h.kind === 'arw' && h.dir === d)) && hs.filter((h) => h.kind === 'turn').length === 1 && hs.some((h) => h.kind === 'box'), JSON.stringify(hs.map((h) => h.kind + (h.dir || ''))));
  ok('arrows and the rotate point sit inside the drawing area', hs.filter((h) => h.kind === 'arw' || h.kind === 'turn').every((h) => h.x > 0 && h.x < 1280 && h.y > 0 && h.y < 860));
  await shot(p, 'arrows');
  let a = hs.find((h) => h.kind === 'arw' && h.dir === 'r');
  await p.mouse.click(a.x, a.y); await p.waitForTimeout(250);
  let q = await part(p, 'sh');
  ok('tapping → moves the board one step right', q.x > 0 && q.x <= 50 && q.z === 400, JSON.stringify([q.x, q.z]));
  const step = q.x;
  await undo(p);
  ok('one undo puts it back', (await part(p, 'sh')).x === 0);
  a = (await H(p)).find((h) => h.kind === 'arw' && h.dir === 'u');
  await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.waitForTimeout(1100); await p.mouse.up(); await p.waitForTimeout(250);
  q = await part(p, 'sh');
  ok('holding ↑ keeps moving it up', q.z >= 400 + step * 3 && q.x === 0, JSON.stringify([q.z, step]));
  await undo(p);
  ok('the whole hold is one undo', (await part(p, 'sh')).z === 400);
  a = (await H(p)).find((h) => h.kind === 'arw' && h.dir === 'l');
  const sc = await scale(p);
  await drag(p, a, { x: a.x - 100 * sc, y: a.y - 160 * sc });
  q = await part(p, 'sh');
  ok('dragging an arrow moves only along its own axis', q.x < -50 && q.z === 400, JSON.stringify([q.x, q.z]));
  await undo(p);

  /* ══ 2) PC: 돌리기 점 · 기운 판의 크기 점 · 두 번째 그림에서 더 돌리기 ══ */
  const t = (await H(p)).find((h) => h.kind === 'turn'), cen = await centre(p, 'sh');
  const ang = Math.atan2(-(t.y - cen.y), t.x - cen.x), rr = Math.hypot(t.x - cen.x, t.y - cen.y), a2 = ang + (31 * Math.PI) / 180;
  await p.mouse.move(t.x, t.y); await p.mouse.down();
  await p.mouse.move(cen.x + rr * Math.cos(ang + 0.2), cen.y - rr * Math.sin(ang + 0.2), { steps: 4 });
  await p.mouse.move(cen.x + rr * Math.cos(a2), cen.y - rr * Math.sin(a2), { steps: 4 });
  await shot(p, 'turning');
  await p.mouse.up(); await p.waitForTimeout(250);
  q = await part(p, 'sh');
  ok('dragging the rotate point by 31° tilts the board 30° (snaps to 15° steps)', q.ra === 'y' && q.rd === 30 && q.w === 600 && q.h === 18, JSON.stringify([q.ra, q.rd]));
  hs = await H(p);
  ok('a tilted board: arrows, rotate point and two size points along the board', hs.filter((h) => h.kind === 'lbox').length === 2 && hs.some((h) => h.kind === 'turn') && !hs.some((h) => h.kind === 'box'), JSON.stringify(hs.map((h) => h.kind)));
  const lb = hs.find((h) => h.kind === 'lbox' && h.sg === 1), lbo = hs.find((h) => h.kind === 'lbox' && h.sg === -1);
  const ux = lb.x - lbo.x, uy = lb.y - lbo.y, ul = Math.hypot(ux, uy);
  await drag(p, lb, { x: lb.x + (ux / ul) * 100 * sc, y: lb.y + (uy / ul) * 100 * sc });
  q = await part(p, 'sh');
  ok('dragging a size point lengthens the tilted board along itself (tilt kept)', q.w > 650 && q.w < 760 && q.ra === 'y' && q.rd === 30 && q.h === 18, JSON.stringify([q.w, q.rd]));
  await undo(p);
  await shot(p, 'tilted');
  await p.evaluate(() => { App.designUI.setView('top'); App.plan.fitToContent(); }); await p.waitForTimeout(300);
  const t2 = (await H(p)).find((h) => h.kind === 'turn');
  await p.mouse.click(t2.x, t2.y); await p.waitForTimeout(350);
  const dlg = await p.evaluate(() => ({ title: document.getElementById('dialogTitle') ? document.getElementById('dialogTitle').textContent : '', chips: [...document.querySelectorAll('#dsTiltCh [data-deg]')].map((b) => +b.dataset.deg), flips: document.querySelectorAll('.ds-flip [data-flip]').length, field: !!document.getElementById('dsTiltF') }));
  ok('tapping the rotate point opens the rotate dialog: turn-by chips, flips, a number field', /돌리기/.test(dlg.title) && dlg.chips.includes(90) && dlg.chips.includes(-45) && dlg.chips.includes(180) && dlg.flips === 2 && dlg.field, JSON.stringify(dlg));
  await shot(p, 'rotate-dialog');
  await p.evaluate(() => { document.querySelector('#dsTiltCh [data-deg="45"]').click(); }); await foot(p, 'ok'); await p.waitForTimeout(300);
  q = await part(p, 'sh');
  ok('turning again in the top view makes it a two-way rotation (cut size kept)', Array.isArray(q.rm) && q.rm.length === 9 && !q.ra && q.w === 600 && q.d === 250 && q.h === 18, JSON.stringify(q));
  const pr = await p.evaluate(() => ({ txt: (document.getElementById('dsPart') || document.body).innerText, flat: !!document.querySelector('[data-act="ds-part-flat"]') }));
  ok('properties say it is turned two ways and offer “곧게 되돌리기”', /두 방향/.test(pr.txt) && pr.flat);
  const bm = await p.evaluate(() => App.design.bom(App.design.current()).panels.find((r) => r.n === '선반'));
  ok('the cut list keeps 600 × 250 × 18 and notes the turn', bm.l === 600 && bm.w === 250 && bm.t === 18 && /두 방향으로 돌림/.test(bm.nt), JSON.stringify(bm));
  await p.evaluate(() => { App.designUI.setView('front'); App.plan.fitToContent(); }); await p.waitForTimeout(300);
  await shot(p, 'two-way');
  await p.evaluate(() => { App.designUI.select('sh'); document.querySelector('[data-act="ds-part-tilt"]').click(); }); await p.waitForTimeout(300);
  await p.evaluate(() => { document.querySelector('.ds-flip [data-flip="h"]').click(); }); await p.waitForTimeout(300);
  const fq = await part(p, 'sh');
  ok('“좌우 뒤집기” in the dialog mirrors the turned board', Array.isArray(fq.rm) && fq.rm.some((v, i) => Math.abs(v - q.rm[i]) > 0.01), JSON.stringify(fq.rm));
  await p.evaluate(() => { document.querySelector('[data-act="ds-part-flat"]').click(); }); await p.waitForTimeout(300);
  q = await part(p, 'sh');
  ok('“곧게 되돌리기” makes it a plain board again', !q.rm && !q.ra && !q.rd && q.w === 600, JSON.stringify(q));

  /* ══ 3) PC: 3D 돌리기 점 ══ */
  await p.evaluate(() => { App.designUI.select('sh'); App.designUI.setView('iso'); }); await p.waitForTimeout(900);
  const h3 = await p.evaluate(() => { const r = document.getElementById('ds3dView').getBoundingClientRect(); return App.design3d.handles().map((h) => ({ kind: h.kind, x: Math.round(r.left + h.x), y: Math.round(r.top + h.y) })); });
  const tt = h3.find((h) => h.kind === 'turn');
  ok('3D: the picked board has a rotate point next to ↕', !!tt && h3.some((h) => h.kind === 'lift'), JSON.stringify(h3.map((h) => h.kind)));
  const before3 = await part(p, 'sh');
  await drag(p, tt, { x: tt.x + 60, y: tt.y }, 6);
  q = await part(p, 'sh');
  const turned3 = (q.ra === 'z' && Math.abs(q.rd) >= 20) || Array.isArray(q.rm) || q.w !== before3.w;
  ok('3D: dragging it sideways turns the board as seen from above', turned3, JSON.stringify([q.ra, q.rd, q.w, q.d]));
  await shot(p, '3d-turn');
  await undo(p);
  await p.evaluate(() => { App.designUI.setView('front'); App.plan.fitToContent(); }); await p.waitForTimeout(400);

  /* ══ 4) PC: 모양 그리기 (점 찍기) ══ */
  await p.evaluate(() => { App.designUI.select(null); }); await p.waitForTimeout(100);
  const penBtn = await p.evaluate(() => { const b = document.querySelector('#toolbar [data-tool="dpen"]'); if (b) b.click(); return !!b; }); await p.waitForTimeout(250);
  ok('the design toolbar has the “모양” drawing tool', penBtn && (await p.evaluate(() => App.ui.tool === 'dpen')));
  const pts5 = [[1100, 100], [1700, 102], [1900, 450], [1700, 800], [1100, 800]];
  for (const [u, v] of pts5.slice(0, 4)) { const pt = await xy(p, u, v); await p.mouse.click(pt.x, pt.y); await p.waitForTimeout(400); }
  ok('each tap adds a point (45°/grid snapped)', (await p.evaluate(() => App.tools.current.pts.length)) === 4);
  await p.keyboard.press('Backspace'); await p.waitForTimeout(150);
  ok('Backspace removes the last point', (await p.evaluate(() => App.tools.current.pts.length)) === 3);
  for (const [u, v] of pts5.slice(3)) { const pt = await xy(p, u, v); await p.mouse.click(pt.x, pt.y); await p.waitForTimeout(400); }
  const hv = await xy(p, 1400, 600); await p.mouse.move(hv.x, hv.y); await p.waitForTimeout(150);
  const pb = await quick(p);
  ok('the bottom bar shows the point count with undo, done and quit', pb.state === 'pen' && /점 5개/.test(pb.text) && ['pen-undo', 'pen-done', 'pen-quit'].every((k) => pb.btn.some((b) => b.dq === k)), JSON.stringify(pb));
  await shot(p, 'pen');
  const first = await xy(p, 1100, 100); await p.mouse.click(first.x, first.y); await p.waitForTimeout(400);
  let pq = await byName(p, '모양 판');
  ok('tapping the first point closes it into a 5-sided board, picked, back to the pick tool', pq && pq.s === 'poly' && pq.pts.length === 5 && pq.pg === true && (await p.evaluate(() => App.ui.tool)) === 'dselect' && (await p.evaluate(() => App.designUI.selected())) === pq.id, JSON.stringify(pq));
  ok('drawn over the back panel it goes in front of it (sheet thickness, no overlap)', pq && pq.d === 18 && pq.y === -18 && Math.abs(pq.w - 800) <= 20 && Math.abs(pq.h - 700) <= 20, JSON.stringify(pq && [pq.y, pq.w, pq.d, pq.h]));
  await p.evaluate(() => App.ui.pickTool('dpen')); await p.waitForTimeout(200);
  for (const [u, v] of [[300, 1000], [500, 1000], [400, 1200]]) { const pt = await xy(p, u, v); await p.mouse.click(pt.x, pt.y); await p.waitForTimeout(400); }
  await p.keyboard.press('Enter'); await p.waitForTimeout(400);
  const tri = await byName(p, '모양 판');
  ok('Enter finishes a drawing (a triangle); in an empty spot it sits flush with the front', tri && tri.pts.length === 3 && tri.id !== pq.id && tri.y === -18, JSON.stringify(tri && [tri.pts, tri.y]));
  await undo(p);
  await p.evaluate(() => App.ui.pickTool('dpen')); await p.waitForTimeout(200);
  for (const [u, v] of [[300, 1000], [500, 1000]]) { const pt = await xy(p, u, v); await p.mouse.click(pt.x, pt.y); await p.waitForTimeout(400); }
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  ok('Escape drops the unfinished points', (await p.evaluate(() => App.tools.current && App.tools.current.pts ? App.tools.current.pts.length : 0)) === 0);
  await p.evaluate(() => { App.ui.pickTool('dselect'); }); await p.waitForTimeout(150);
  await p.evaluate((id) => App.designUI.select(id), pq.id); await p.waitForTimeout(250);

  /* ══ 5) PC: 꼭짓점 둥글게 · 변 휘기 · 점 넣기 · 지우기 ══ */
  hs = await H(p);
  ok('the drawn board shows vertex and edge points', hs.filter((h) => h.kind === 'vtx').length === 5 && hs.filter((h) => h.kind === 'mid').length >= 4, JSON.stringify(hs.map((h) => h.kind)));
  const v2 = hs.find((h) => h.kind === 'vtx' && h.i === 2);
  await p.mouse.click(v2.x, v2.y); await p.waitForTimeout(250);
  let qb = await quick(p);
  ok('tapping a vertex picks it: the bar offers R −, R ＋ and delete', qb.state === 'vsel' && /꼭짓점 3/.test(qb.text) && qb.btn.some((b) => b.dq === 'vr' && b.d === '1') && qb.btn.some((b) => b.dq === 'vdel'), JSON.stringify(qb));
  for (let k = 0; k < 4; k++) { await dq(p, '[data-dq="vr"][data-d="1"]'); await p.waitForTimeout(120); }
  pq = await part(p, pq.id);
  const r4 = pq.rv ? pq.rv[2] : 0;
  ok('R ＋ rounds that corner more each time', r4 >= 30 && pq.rv.filter((r) => r > 0).length === 1, JSON.stringify(pq.rv));
  await dq(p, '[data-dq="vr"][data-d="-1"]'); await p.waitForTimeout(150);
  ok('R − rounds it less', (await part(p, pq.id)).rv[2] < r4);
  await shot(p, 'vertex-round');
  hs = await H(p);
  const e3 = hs.find((h) => h.kind === 'mid' && h.i === 3);
  await p.mouse.click(e3.x, e3.y); await p.waitForTimeout(250);
  qb = await quick(p);
  ok('tapping an edge point picks the edge: make it a curve or add a point', qb.state === 'vsel' && /변/.test(qb.text) && ['ebend', 'eadd'].every((k) => qb.btn.some((b) => b.dq === k)), JSON.stringify(qb.btn.map((b) => b.dq)));
  await dq(p, '[data-dq="ebend"]'); await p.waitForTimeout(250);
  pq = await part(p, pq.id);
  ok('“곡선으로” bends that edge outward', pq.bw && Math.abs(pq.bw[3]) > 20 && pq.h > 700, JSON.stringify([pq.bw, pq.h]));
  ok('a curved edge also offers “반대로”', (await quick(p)).btn.some((b) => b.dq === 'eflip'));
  const hBefore = pq.h;
  const m3 = (await H(p)).find((h) => h.kind === 'mid' && h.i === 3);
  ok('a curved edge’s point sits on the arc top', !!m3 && m3.curved);
  await drag(p, m3, { x: m3.x, y: m3.y - 80 * sc });
  pq = await part(p, pq.id);
  ok('dragging the arc top bends it more (the box grows)', pq.h > hBefore + 40, JSON.stringify([pq.h, hBefore, pq.bw]));
  const bw3 = pq.bw[3];
  await dq(p, '[data-dq="eflip"]'); await p.waitForTimeout(200);
  pq = await part(p, pq.id);
  ok('“반대로” bends it the other way', pq.bw[3] === -bw3, JSON.stringify([pq.bw[3], bw3]));
  await dq(p, '[data-dq="eflip"]'); await p.waitForTimeout(200);
  await dq(p, '[data-dq="eadd"]'); await p.waitForTimeout(250);
  pq = await part(p, pq.id);
  ok('“점 넣기” splits the curved edge into two curved edges', pq.pts.length === 6 && pq.bw.length === 6 && pq.rv.length === 6 && Math.sign(pq.bw[3]) === Math.sign(bw3) && Math.sign(pq.bw[4]) === Math.sign(bw3), JSON.stringify(pq.bw));
  await shot(p, 'edge-curve');
  qb = await quick(p);
  if (qb.btn.some((b) => b.dq === 'vdel')) { await dq(p, '[data-dq="vdel"]'); await p.waitForTimeout(250); }
  pq = await part(p, pq.id);
  ok('deleting the new point joins the two halves back into the same curve', pq.pts.length === 5 && pq.bw && pq.bw.length === 5 && pq.rv.length === 5 && Math.abs(pq.bw[3] - bw3) <= 1, JSON.stringify([pq.pts.length, pq.bw, pq.rv, bw3]));
  const cut = await p.evaluate((id) => { const q0 = App.design.current().parts.find((x) => x.id === id); return App.design.bom(App.design.current()).panels.find((r) => r.n === q0.n).cut; }, pq.id);
  ok('the cut list cuts it along a curve', cut === 'curve', cut);
  const v0e = (await H(p)).find((h) => h.kind === 'vtx' && h.i === 0);
  await p.mouse.click(v0e.x, v0e.y); await p.waitForTimeout(250);
  const picked0 = (await quick(p)).state === 'vsel';
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  ok('Escape lets go of the vertex first (the board stays picked)', picked0 && (await quick(p)).state !== 'vsel' && (await p.evaluate(() => App.designUI.selected())) === pq.id);

  /* ══ 6) PC: 모양 21가지 ══ */
  await p.evaluate(() => { App.designUI.select('bk'); App.designUI.shapePart(); }); await p.waitForTimeout(350);
  const sd = await p.evaluate(() => [...document.querySelectorAll('#dsShape [data-v]')].map((b) => ({ v: b.dataset.v, svg: !!b.querySelector('svg') })));
  ok('the shape dialog shows 21 choices with pictures', sd.length === 21 && sd[0].v === 'round' && ['rrect', 'arch', 'diamond', 'arrow', 'arrow2', 'chev', 'star', 'cross', 'ushape', 'tee', 'heart'].every((k) => sd.some((s) => s.v === k)) && sd.filter((s) => s.v !== 'round').every((s) => s.svg), JSON.stringify(sd.map((s) => s.v)));
  await shot(p, 'shapes');
  await p.evaluate(() => { document.querySelector('#dsShape [data-v="star"]').click(); }); await foot(p, 'ok'); await p.waitForTimeout(300);
  let bk = await part(p, 'bk');
  ok('star: ten points, not squashed (inside 1200 × 900)', bk.s === 'poly' && bk.pts.length === 10 && bk.w <= 1200.5 && bk.h <= 900.5 && Math.abs(bk.w / bk.h - 1.0515) < 0.03, JSON.stringify([bk.w, bk.h]));
  await undo(p);
  await p.evaluate(() => { App.designUI.select('bk'); App.designUI.shapePart(); }); await p.waitForTimeout(300);
  await p.evaluate(() => { document.querySelector('#dsShape [data-v="arrow"]').click(); document.getElementById('dsShapeFu').checked = true; }); await foot(p, 'ok'); await p.waitForTimeout(300);
  bk = await part(p, 'bk');
  const tip = bk.pts.find((pt) => Math.abs(pt[1] - bk.h / 2) < 1 && (pt[0] === 0 || pt[0] === bk.w));
  ok('arrow with “좌우 뒤집기” points left', bk.pts.length === 7 && tip && tip[0] === 0, JSON.stringify(bk.pts));
  await undo(p);
  await p.evaluate(() => { App.designUI.select('bk'); App.designUI.shapePart(); }); await p.waitForTimeout(300);
  await p.evaluate(() => { document.querySelector('#dsShape [data-v="heart"]').click(); }); await foot(p, 'ok'); await p.waitForTimeout(300);
  bk = await part(p, 'bk');
  ok('heart: two curved lobes, fits the board', bk.pts.length === 4 && bk.bw && bk.bw.filter((v) => Math.abs(v) > 1).length === 2 && bk.w <= 1200.5 && bk.h <= 900.5 && Math.max(bk.w / 1200, bk.h / 900) > 0.98, JSON.stringify([bk.w, bk.h, bk.bw]));
  await shot(p, 'heart');
  await undo(p);
  await p.evaluate(() => { App.designUI.select('bk'); App.designUI.shapePart(); }); await p.waitForTimeout(300);
  await p.evaluate(() => { document.querySelector('#dsShape [data-v="rrect"]').click(); }); await p.waitForTimeout(100);
  await p.fill('#dsShapeA', '120'); await foot(p, 'ok'); await p.waitForTimeout(300);
  bk = await part(p, 'bk');
  ok('rounded rectangle: four corners of R120, size unchanged', bk.pts.length === 4 && bk.rv && bk.rv.every((r) => r === 120) && bk.w === 1200 && bk.h === 900, JSON.stringify([bk.rv, bk.w, bk.h]));
  await undo(p);
  await p.evaluate(() => { App.designUI.select('bk'); App.designUI.shapePart(); }); await p.waitForTimeout(300);
  await p.evaluate(() => { document.querySelector('#dsShape [data-v="arch"]').click(); }); await foot(p, 'ok'); await p.waitForTimeout(300);
  bk = await part(p, 'bk');
  ok('arch: the top edge is one curve, full height kept', bk.pts.length === 4 && bk.bw && bk.bw.filter((v) => Math.abs(v) > 1).length === 1 && bk.h === 900 && bk.w === 1200, JSON.stringify([bk.bw, bk.w, bk.h]));
  await p.evaluate(() => { App.designUI.setView('iso'); }); await p.waitForTimeout(900);
  await shot(p, 'shapes-3d');
  await p.evaluate(() => { App.designUI.setView('front'); App.plan.fitToContent(); }); await p.waitForTimeout(300);
  await c.close();

  /* ══ 7) 휴대폰 ══ */
  const mc = await browser.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), m = await mc.newPage(); watch(m);
  await m.goto(URL); await m.waitForTimeout(700);
  await m.evaluate(async () => { await App.projects.create('폰 시험', 'design-blank'); }); await m.waitForTimeout(300);
  await start(m, '폰'); await m.waitForTimeout(500);
  hs = await H(m);
  ok('phone: arrows and the rotate point are on screen, apart enough to hit', hs.filter((h) => h.kind === 'arw' || h.kind === 'turn').length === 5 && hs.filter((h) => h.kind === 'arw' || h.kind === 'turn').every((h) => h.x > 8 && h.x < 352 && h.y > 8 && h.y < 772), JSON.stringify(hs.map((h) => [h.kind + (h.dir || ''), h.x, h.y])));
  const ra = hs.find((h) => h.kind === 'arw' && h.dir === 'r');
  await m.touchscreen.tap(ra.x, ra.y); await m.waitForTimeout(300);
  ok('phone: tapping → moves the board', (await part(m, 'sh')).x > 0);
  await m.screenshot({ path: path.join(OUT, '84-phone-arrows.png') });
  const mt = (await H(m)).find((h) => h.kind === 'turn');
  await m.touchscreen.tap(mt.x, mt.y); await m.waitForTimeout(400);
  const fit = await m.evaluate(() => { const els = [...document.querySelectorAll('#dsTiltCh [data-deg], .ds-flip .btn, #dialogFoot button')]; return { n: els.length, over: els.filter((e) => e.getBoundingClientRect().right > innerWidth + 1).length, small: els.filter((e) => e.getBoundingClientRect().height < 36).length }; });
  ok('phone: the rotate dialog’s chips and buttons fit and are finger sized', fit.n >= 12 && fit.over === 0 && fit.small === 0, JSON.stringify(fit));
  await m.screenshot({ path: path.join(OUT, '84-phone-rotate.png') });
  await m.evaluate(() => { document.querySelector('#dsTiltCh [data-deg="30"]').click(); }); await foot(m, 'ok'); await m.waitForTimeout(400);
  ok('phone: +30 tilts the board', (await part(m, 'sh')).rd === 30);
  await m.evaluate(() => App.ui.pickTool('dpen')); await m.waitForTimeout(300);
  for (const [u, v] of [[0, 0], [500, 0], [250, 600]]) { const pt = await xy(m, u, v); await m.touchscreen.tap(pt.x, pt.y); await m.waitForTimeout(450); }
  const mp = await quick(m);
  ok('phone: the drawing bar fits with finger-sized buttons', mp.state === 'pen' && mp.right <= 360 && mp.btn.every((b) => b.h >= 40 && b.r <= 360 && !b.clip), JSON.stringify(mp));
  await m.screenshot({ path: path.join(OUT, '84-phone-pen.png') });
  await m.evaluate(() => document.querySelector('#dsQuick [data-dq="pen-done"]').click()); await m.waitForTimeout(400);
  const mtri = await byName(m, '모양 판');
  ok('phone: “완료” makes the triangle', mtri && mtri.pts.length === 3);
  const mv0 = (await H(m)).find((h) => h.kind === 'vtx');
  await m.touchscreen.tap(mv0.x, mv0.y); await m.waitForTimeout(400);
  const mvb = await quick(m);
  ok('phone: the vertex bar fits', mvb.state === 'vsel' && mvb.right <= 360 && mvb.btn.every((b) => b.h >= 40 && b.r <= 360 && !b.clip), JSON.stringify(mvb));
  await m.screenshot({ path: path.join(OUT, '84-phone-vertex.png') });
  await m.evaluate(() => { App.designUI.select('bk'); App.designUI.shapePart(); }); await m.waitForTimeout(400);
  const ms = await m.evaluate(() => { const bs = [...document.querySelectorAll('#dsShape [data-v]')].map((b) => b.getBoundingClientRect()); return { n: bs.length, over: bs.filter((r) => r.right > innerWidth + 1).length, small: bs.filter((r) => r.height < 44).length, cols: new Set(bs.map((r) => Math.round(r.left))).size }; });
  ok('phone: shape dialog is a three-column picture grid', ms.n === 21 && ms.over === 0 && ms.small === 0 && ms.cols === 3, JSON.stringify(ms));
  await m.screenshot({ path: path.join(OUT, '84-phone-shapes.png') });
  await foot(m, 'cancel'); await m.waitForTimeout(200);

  ok('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  const fail = results.filter((x) => x.startsWith('FAIL')).length;
  console.log(`check84: ${results.length - fail}/${results.length} passed`);
  process.exit(fail ? 1 : 0);
})();
