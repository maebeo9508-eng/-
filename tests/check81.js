// 3.10: 아트월(장식 벽)·게이트, 네모가 아닌 가구(나무 책장·벌집 선반·사다리 선반·의자·원형/육각 테이블·둥근 데스크),
//       자유 설계의 기울이기·모양(다각형)·테이퍼·꼭짓점 끌기, 집계의 마감재, 인테리어 벽 → 아트월
// 쓰는 법: (cd www && python3 -m http.server 8765 --bind 127.0.0.1 &)  →  node tests/check81.js [그림 폴더]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.resolve(process.argv[2] || '.localtest/shots');
const URL = process.env.HJDM_URL || 'http://127.0.0.1:8765/index.html';
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const ok = (name, cond, extra = '') => { results.push(`${cond ? 'PASS' : 'FAIL'}  ${name} ${cond ? '' : extra}`); console.log(results[results.length - 1]); };
const near = (a, b, tol = 1) => Math.abs(a - b) <= tol;
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const watch = (pg) => { pg.on('pageerror', (e) => errors.push(String(e.stack))); pg.on('console', (m) => { if (m.type() === 'error' && !/GL Driver|GPU stall|WebGL/.test(m.text())) errors.push(m.text()); }); };
  const shot = (pg, name) => pg.screenshot({ path: path.join(OUT, `81-${name}.png`) });
  const closeDialog = (pg) => pg.evaluate(() => { const x = document.querySelector('#dialogFoot [data-id="close"], #dialogFoot [data-id="cancel"]'); if (x) x.click(); });
  const cur = (pg) => pg.evaluate(() => { const el = App.design.current(); if (!el) return null; const B = App.design.build(el), b = App.design.bom(el); return { kind: el.kind, name: el.name, n: B.parts.length, size: B.size, fin: b.fin, sheets: b.sheets.length, stocks: b.stocks.length, info: B.info }; });
  /** 부재의 종이 위 가운데를 화면 좌표로 */
  const partXY = (pg, id, view) => pg.evaluate(([pid, v]) => { const el = App.design.current(), q = App.design.build(el).parts.find((x) => x.id === pid), L = App.designDraw.layout(el), sp = App.designDraw.partSpan(q, v), p = App.designDraw.paperOf(L, v, (sp.lo[0] + sp.hi[0]) / 2, (sp.lo[1] + sp.hi[1]) / 2), s = App.plan.view.toScreen(p.x, p.y), r = App.plan.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [id, view]);
  const handleXY = (pg, kind, i = 0) => pg.evaluate(([k, idx]) => { const hs = App.designUI.handles().filter((h) => h.kind === k), h = hs[idx]; if (!h) return null; const s = App.plan.view.toScreen(h.x, h.y), r = App.plan.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y, n: hs.length }; }, [kind, i]);
  const drag = async (pg, a, b) => { await pg.mouse.move(a.x, a.y); await pg.mouse.down(); await pg.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 }); await pg.mouse.move(b.x, b.y, { steps: 4 }); await pg.mouse.up(); await pg.waitForTimeout(150); };
  const userPart = (pg, id) => pg.evaluate((pid) => { const q = (App.design.current().parts || []).find((x) => x.id === pid); return q ? JSON.parse(JSON.stringify(q)) : null; }, id);

  /* ══ 1) PC: 새 설계 창 → 아트월 ══ */
  const c = await browser.newContext({ viewport: { width: 1280, height: 860 } }), p = await c.newPage(); watch(p);
  await p.goto(URL); await p.waitForTimeout(700);
  await p.evaluate(async () => { await App.projects.create('시험', 'design-blank'); }); await p.waitForTimeout(500);
  await p.evaluate(() => { App.designUI.newDialog(); }); await p.waitForTimeout(300);
  const dlg = await p.evaluate(() => ({ groups: [...document.querySelectorAll('.ds-new-sub')].map((e) => e.textContent.trim()), kinds: [...new Set([...document.querySelectorAll('.ds-new [data-kind]')].map((b) => b.dataset.kind))], art: document.querySelectorAll('.ds-new [data-kind="artwall"]').length }));
  ok('new-design dialog groups walls · shaped furniture · furniture · frames', dlg.groups.length === 4 && /아트월/.test(dlg.groups[0]) && /모양 가구/.test(dlg.groups[1]), JSON.stringify(dlg.groups));
  ok('it lists the new kinds (art wall, gate, tree shelf, honeycomb, ladder, seats)', ['artwall', 'gate', 'treeshelf', 'hexshelf', 'ladder', 'seat'].every((k) => dlg.kinds.includes(k)) && dlg.art >= 8, JSON.stringify(dlg.kinds));
  await shot(p, 'new-dialog');
  await p.click('.ds-new [data-kind="artwall"][data-preset="0"]'); await p.waitForTimeout(500);
  let A = await cur(p);
  ok('picking the slat art wall preset makes it', A && A.kind === 'artwall' && A.size.w === 3600 && A.size.h === 2400 && A.n > 80, JSON.stringify(A && [A.kind, A.size, A.n]));
  ok('summary quantities: slats by piece, paint by area, base moulding by length', A.fin.some((x) => /템바 살 30×20/.test(x.n) && x.u === '개' && x.q === 36) && A.fin.some((x) => /퍼티·도장/.test(x.n) && x.u === '㎡' && x.q > 2) && A.fin.some((x) => /걸레받이/.test(x.n) && x.u === 'm'), JSON.stringify(A.fin));
  await shot(p, 'artwall-slat-tv');
  // 속성: 구역·개구부 목록
  const lists = await p.evaluate(() => [...document.querySelectorAll('#pane-props [data-list]')].map((b) => ({ k: b.dataset.list, rows: b.querySelectorAll('[data-i]').length, head: (b.querySelector('.field-group-label') || b.closest('.ds-sec').querySelector('.ds-sec-head')).textContent.replace(/\s+/g, ' ').trim() }))); // 3.14: 목록은 서랍 안 (머리가 이름·요약)
  ok('properties list the zones and the openings', lists.length === 2 && lists[0].k === 'zones' && lists[0].rows === 3 && lists[1].k === 'ops' && lists[1].rows === 1 && !/폭 합/.test(lists[0].head), JSON.stringify(lists));
  // 구역 1을 육각 타일로 → 타일 수량이 생김
  await p.selectOption('#pane-props [data-list="zones"] [data-i="0"] [data-li="t"]', 'hex'); await p.waitForTimeout(350);
  A = await cur(p);
  const z0 = await p.evaluate(() => App.design.current().p.zones[0]);
  ok('changing a zone to hexagon tiles resets its size to the tile default', z0.t === 'hex' && z0.a === 200, JSON.stringify(z0));
  ok('tile quantities appear (pieces with 10% spare, adhesive by area)', A.fin.some((x) => /육각 타일 200/.test(x.n) && x.u === '장' && x.q > 20 && /여유 10%/.test(x.note)) && A.fin.some((x) => /타일 본드/.test(x.n)), JSON.stringify(A.fin.map((x) => x.n)));
  // 폭 0 = 남는 폭, 경계 기울기(음수), 비우기
  const setLi = async (list, i, k, v) => { const s = `#pane-props [data-list="${list}"] [data-i="${i}"] input[data-li="${k}"]`; await p.fill(s, String(v)); await p.dispatchEvent(s, 'change'); await p.waitForTimeout(200); };
  await setLi('zones', 0, 'w', 0);
  ok('a zone width of 0 is accepted (takes the remaining width)', (await p.evaluate(() => App.design.current().p.zones[0].w)) === 0);
  await setLi('zones', 0, 'lean', -400);
  ok('a slanted boundary may lean left (negative)', (await p.evaluate(() => App.design.current().p.zones[0].lean)) === -400);
  await setLi('zones', 0, 'lean', '');
  ok('clearing an optional field removes it', (await p.evaluate(() => App.design.current().p.zones[0].lean)) === undefined);
  await p.evaluate(() => { const d = document.querySelector('#pane-props [data-list="ops"]').closest('details'); if (d && !d.open) d.querySelector('summary').click(); }); await p.waitForTimeout(150); // 개구부 서랍을 열고
  await p.click('#pane-props [data-list="ops"] [data-act="ds-li-add"]'); await p.waitForTimeout(300);
  A = await cur(p);
  ok('adding an opening adds a niche (two openings now)', (await p.evaluate(() => App.design.current().p.ops.length)) === 2 && /니치 1/.test(JSON.stringify(A.info)), JSON.stringify(A.info));
  await p.evaluate(() => App.actions.undo()); await p.waitForTimeout(200);
  // 집계
  await p.click('#tab-summary'); await p.waitForTimeout(250);
  const sum = await p.evaluate(() => [...document.querySelectorAll('#pane-summary .sum-title')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
  ok('summary has a finish-materials section', sum.some((t) => /^마감재/.test(t)) && sum.some((t) => /^각재 30×30/.test(t)) && sum.some((t) => /^합판 9T/.test(t)), JSON.stringify(sum));
  await shot(p, 'artwall-summary');
  const csv = await p.evaluate(() => App.design.bomRows(App.design.current()).filter((r) => r[0] === '마감재').map((r) => r[2] + '|' + r[7]));
  ok('CSV rows carry the finish materials', csv.length >= 4 && csv.some((t) => /육각 타일/.test(t)), JSON.stringify(csv));
  const cost = await p.evaluate(() => App.design.cost(App.design.current()).lines.filter((l) => /^fin:/.test(l.key)).length);
  ok('cost table has a price line per finish material', cost === csv.length, `${cost} vs ${csv.length}`);
  const pdf = await p.evaluate(() => App.designOut.pagesOf([App.design.current()]).map((x) => x.kind));
  ok('PDF: drawing page + cut-list pages', pdf[0] === 'sheet' && pdf.length >= 3, JSON.stringify(pdf));
  const dxf = await p.evaluate(() => { const r = App.designOut.buildDxf(App.design.current()); return { n: r.count, layers: r.layers }; });
  ok('DXF builds with the four views', dxf.n > 300 && dxf.layers.includes('D-FRONT') && dxf.layers.includes('D-ISO'), JSON.stringify(dxf));
  await p.click('#tab-props'); await p.waitForTimeout(150);
  // 3D
  await p.evaluate(() => { App.designUI.open3d(); }); await p.waitForTimeout(900);
  ok('3D view opens', !!(await p.$('#ds3dCanvas')));
  await (await p.$('#ds3dCanvas')).screenshot({ path: path.join(OUT, '81-artwall-3d.png') });
  await closeDialog(p); await p.waitForTimeout(250);
  // 전체(네 그림)·입체
  await p.evaluate(() => { App.designUI.setView('all'); App.plan.fitToContent(); }); await p.waitForTimeout(350);
  await shot(p, 'artwall-all');
  await p.evaluate(() => { App.designUI.setView('front'); App.plan.fitToContent(); }); await p.waitForTimeout(250);
  // 부재로 풀기: 틀·바탕판·마감 조각이 직접 고칠 수 있는 부재로
  const before = await p.evaluate(() => App.design.build(App.design.current()).parts.filter((q) => !q.halo && !q.hd).length);
  await p.evaluate(() => App.designUI.explode(App.design.current())); await p.waitForTimeout(400);
  const ex = await p.evaluate(() => { const el = App.design.current(), B = App.design.build(el), b = App.design.bom(el); return { kind: el.kind, n: B.parts.filter((q) => !q.halo && !q.hd).length, fix: B.parts.filter((q) => q.role === 'fix' && !q.hd).length, tilesInBom: b.panels.some((r) => /타일|살/.test(r.n)), panels: b.panels.length, bars: b.bars.length }; });
  ok('explode keeps every part and turns the wall into a free design', ex.kind === 'free' && ex.n === before && ex.fix > 30, `${JSON.stringify(ex)} before ${before}`);
  ok('exploded tiles and slats stay bought-in pieces (not sheet panels)', !ex.tilesInBom && ex.panels > 3 && ex.bars > 5, JSON.stringify(ex));
  await p.evaluate(() => App.actions.undo()); await p.waitForTimeout(250);
  ok('undo brings the art wall back', (await cur(p)).kind === 'artwall');

  /* ══ 2) 다른 아트월 예시·게이트: 모두 만들어지고 그림이 나옴 ══ */
  const kinds = await p.evaluate(() => {
    const D = App.design, out = {};
    ['artwall', 'gate', 'treeshelf', 'hexshelf', 'ladder', 'seat'].forEach((k) => { out[k] = D.KINDS[k].presets.map(([name, pr]) => { const el = { kind: k, name, p: { ...D.KINDS[k].defaults, ...pr }, parts: [] }, B = D.build(el), b = D.bom(el); const bad = B.parts.some((q) => [q.x, q.y, q.z, q.w, q.d, q.h, ...(q.a || []), ...(q.b || [])].some((v) => v != null && !Number.isFinite(v))); return { name, n: B.parts.length, bad, warn: (B.info || []).filter((r) => r[0] === '알림' || /너무|확인/.test(r[1])).length, rows: D.bomRows(el).length, lines: App.designDraw.outlines(el).lines.length, fin: b.fin.length }; }); });
    return out;
  });
  Object.entries(kinds).forEach(([k, list]) => ok(`${k}: all ${list.length} presets build cleanly`, list.every((x) => x.n > 4 && !x.bad && !x.warn && x.rows > 4 && x.lines > 10), JSON.stringify(list.filter((x) => !(x.n > 4 && !x.bad && !x.warn)))));
  ok('every art wall preset counts finish materials', kinds.artwall.every((x) => x.fin >= 1) && kinds.gate.every((x) => x.fin >= 1));
  for (const [k, i, name] of [['artwall', 1, 'wainscot-brick'], ['artwall', 2, 'hex-fade'], ['artwall', 3, 'arch-niche'], ['artwall', 5, 'slat-slant'], ['gate', 1, 'gate-counter'], ['treeshelf', 0, 'treeshelf'], ['hexshelf', 0, 'hexshelf'], ['seat', 4, 'chair'], ['table', 6, 'hex-table'], ['counter', 3, 'round-counter']]) {
    await p.evaluate(([kind, idx]) => { const K = App.design.KINDS[kind], pr = K.presets[idx]; App.designUI.add(kind, pr[1], pr[0].replace(/\s*\(.*$/, '')); App.designUI.setView('front'); App.plan.fitToContent(); }, [k, i]); await p.waitForTimeout(350);
    await shot(p, `kind-${name}`);
  }
  // 테이블: 상판 모양·다리 모양을 바꾸면 칸이 따라 바뀜
  await p.evaluate(() => { const K = App.design.KINDS.table; App.designUI.add('table', K.presets[0][1], '책상'); }); await p.waitForTimeout(300);
  const t0 = await p.evaluate(() => ({ fields: [...document.querySelectorAll('#pane-props [data-p]')].map((e) => e.dataset.p), n: App.design.build(App.design.current()).parts.length }));
  ok('a plain desk still has its old parts and gains shape · leg style fields', t0.n === 9 && t0.fields.includes('shape') && t0.fields.includes('legs') && !t0.fields.includes('splay'), JSON.stringify(t0));
  await p.selectOption('#pane-props [data-p="legs"]', 'splay'); await p.waitForTimeout(300);
  await p.selectOption('#pane-props [data-p="shape"]', 'round'); await p.waitForTimeout(300);
  const t1 = await p.evaluate(() => { const el = App.design.current(), B = App.design.build(el); return { fields: [...document.querySelectorAll('#pane-props [data-p]')].map((e) => e.dataset.p), top: B.parts[0].s, legs: B.parts.filter((q) => q.n === '다리').map((q) => [q.s, q.tp]) }; });
  ok('round top + splayed legs: ellipse top, four tapered slanted legs, splay fields shown', t1.top === 'rnd' && t1.legs.length === 4 && t1.legs.every((l) => l[0] === 'bar' && l[1] === 0.6) && t1.fields.includes('splay') && t1.fields.includes('taper'), JSON.stringify(t1));

  /* ══ 3) 자유 설계: 기울이기 · 돌리기 점 · 모양(다각형) · 꼭짓점 · 테이퍼 ══ */
  await p.evaluate(() => { App.designUI.add('free', null, '모양 시험'); App.ui.pickTool('dselect'); }); await p.waitForTimeout(300);
  await p.evaluate(() => { const el = App.design.current(); App.doc.transact('시험', () => App.doc.update(el.id, { parts: [
    { id: 'sh', s: 'box', n: '선반', m: 'ply18', x: 100, y: 0, z: 400, w: 600, d: 250, h: 18 },
    { id: 'sd', s: 'box', n: '옆판', m: 'ply18', x: 0, y: 0, z: 0, w: 18, d: 250, h: 900 },
    { id: 'tp', s: 'box', n: '상판', m: 'ply18', x: 0, y: 0, z: 900, w: 800, d: 400, h: 18 },
    { id: 'lg', s: 'box', n: '다리', m: 'wood45', x: 700, y: 0, z: 0, w: 45, d: 45, h: 900 },
  ] })); App.designUI.select('sh'); App.plan.fitToContent(); }); await p.waitForTimeout(300);
  // 더보기 줄: 모양·기울기
  const ops = await p.evaluate(() => [...document.querySelectorAll('#dsQuick .ds-q-ops [data-dq]')].map((b) => b.dataset.dq));
  ok('quick bar offers shape and tilt for a board', ['move', 'array', 'cut', 'bend', 'shape', 'tilt'].every((k) => ops.includes(k)) && !ops.includes('taper'), JSON.stringify(ops));
  // 기울이기 창
  await p.evaluate(() => { App.designUI.tiltPart(); }); await p.waitForTimeout(300);
  await shot(p, 'tilt-dialog');
  await p.click('#dsTiltCh [data-deg="30"]'); await p.click('#dialogFoot [data-id="ok"]'); await p.waitForTimeout(300);
  let q = await userPart(p, 'sh');
  ok('tilt dialog: +30° about the front view axis, cut size kept', q.ra === 'y' && q.rd === 30 && q.w === 600 && q.h === 18, JSON.stringify(q));
  const hs = await p.evaluate(() => App.designUI.handles().map((h) => h.kind));
  ok('a tilted board shows arrows, one rotate point and two along-the-board size points (no box handles)', hs.filter((k) => k === 'turn').length === 1 && hs.filter((k) => k === 'lbox').length === 2 && ['arw'].every((k) => hs.filter((x) => x === k).length === 4) && !hs.includes('box'), JSON.stringify(hs));
  // 돌리기 점을 끌어 각도를 바꿈
  const rh = await handleXY(p, 'turn'), cen = await partXY(p, 'sh', 'front');
  const ang = Math.atan2(-(rh.y - cen.y), rh.x - cen.x), r = Math.hypot(rh.x - cen.x, rh.y - cen.y), a2 = ang + (20 * Math.PI) / 180;
  await drag(p, rh, { x: cen.x + r * Math.cos(a2), y: cen.y - r * Math.sin(a2) });
  q = await userPart(p, 'sh');
  ok('dragging the rotate handle turns the board in 5° steps', q.rd === 50, JSON.stringify(q.rd));
  await shot(p, 'tilted-shelf');
  const tb = await p.evaluate(() => App.design.bom(App.design.current()).panels.find((r) => r.n === '선반'));
  ok('cut list keeps 600 × 250 × 18 and notes the tilt', tb.l === 600 && tb.w === 250 && tb.t === 18 && /기울여 붙임 50°/.test(tb.nt), JSON.stringify(tb));
  ok('properties show the tilt fields', await p.evaluate(() => !!document.querySelector('#dsPart [data-part="rd"]') && !!document.querySelector('#dsPart [data-part="ra"]')));
  await p.fill('#dsPart [data-part="rd"]', '-45'); await p.dispatchEvent('#dsPart [data-part="rd"]', 'change'); await p.waitForTimeout(200);
  ok('typing an angle in properties works (negative allowed)', (await userPart(p, 'sh')).rd === -45);
  await p.fill('#dsPart [data-part="rd"]', '0'); await p.dispatchEvent('#dsPart [data-part="rd"]', 'change'); await p.waitForTimeout(200);
  q = await userPart(p, 'sh');
  ok('angle 0 makes it a plain board again (resize handles return)', q.rd === undefined && (await p.evaluate(() => App.designUI.handles().some((h) => h.kind === 'box'))), JSON.stringify(q));
  // 모양: 옆판을 사다리꼴로 (옆에서 본 모양)
  await p.evaluate(() => { App.designUI.select('sd'); App.designUI.shapePart(); }); await p.waitForTimeout(300);
  await shot(p, 'shape-dialog');
  const shapes = await p.evaluate(() => [...document.querySelectorAll('#dsShape [data-v]')].map((b) => b.dataset.v));
  ok('shape dialog lists round + nine polygons', shapes[0] === 'round' && ['trap', 'slope', 'para', 'tri', 'cham', 'hex', 'oct', 'house', 'notch'].every((k) => shapes.includes(k)) && !shapes.includes('box'), JSON.stringify(shapes));
  await p.click('#dsShape [data-v="slope"]'); await p.fill('#dsShapeA', '150'); await p.click('#dialogFoot [data-id="ok"]'); await p.waitForTimeout(300);
  q = await userPart(p, 'sd');
  ok('a side panel becomes a side-view polygon (thin axis X) with one sloped edge', q.s === 'poly' && q.ax === 'x' && q.pg === true && q.pts.length === 4 && q.w === 18 && q.d === 250 && q.h === 900 && q.pts.some((pt) => pt[0] === 150 && pt[1] === 900), JSON.stringify(q));
  const pb = await p.evaluate(() => App.design.bom(App.design.current()).panels.find((r) => r.n === '옆판'));
  ok('cut list: bounding size, cut as a polygon', pb.l === 900 && pb.w === 250 && pb.t === 18 && pb.cut === 'poly', JSON.stringify(pb));
  // 측면도에서 꼭짓점 끌기 + 변 가운데로 꼭짓점 더하기
  await p.evaluate(() => { App.designUI.setView('side'); App.plan.fitToContent(); }); await p.waitForTimeout(300);
  const vh = await p.evaluate(() => App.designUI.handles().map((h) => h.kind));
  ok('in the facing view the polygon shows vertex and edge handles', vh.filter((k) => k === 'vtx').length === 4 && vh.filter((k) => k === 'mid').length >= 3, JSON.stringify(vh));
  const sc = await p.evaluate(() => App.plan.view.scale);
  const iTop = await p.evaluate(() => { const pts = App.design.current().parts.find((x) => x.id === 'sd').pts; return pts.findIndex((pt) => pt[0] === 150 && pt[1] === 900); });
  const v0 = await handleXY(p, 'vtx', iTop);
  await drag(p, v0, { x: v0.x + 50 * sc, y: v0.y });
  q = await userPart(p, 'sd');
  ok('dragging a vertex moves it (snapped)', q.pts.length === 4 && q.pts.some((pt) => near(pt[0], 200, 6) && pt[1] === 900), JSON.stringify(q.pts));
  const m0 = await handleXY(p, 'mid', 0), nMid = m0.n;
  await drag(p, m0, { x: m0.x + 30, y: m0.y - 40 });
  q = await userPart(p, 'sd');
  ok('dragging an edge handle adds a vertex', q.pts.length === 5 && nMid >= 3, JSON.stringify(q.pts));
  await shot(p, 'polygon-vertices');
  await p.evaluate(() => App.actions.undo()); await p.waitForTimeout(200);
  ok('one undo removes the added vertex', (await userPart(p, 'sd')).pts.length === 4);
  // 상판을 육각형으로 (위에서 본 모양) → 다시 네모로
  await p.evaluate(() => { App.designUI.setView('top'); App.designUI.select('tp'); App.designUI.shapePart(); }); await p.waitForTimeout(300);
  await p.click('#dsShape [data-v="hex"]'); await p.click('#dialogFoot [data-id="ok"]'); await p.waitForTimeout(300);
  q = await userPart(p, 'tp');
  ok('a top becomes a plan-view hexagon', q.s === 'poly' && q.ax === 'z' && q.pts.length === 6 && q.h === 18 && q.w === 800 && q.d === 400, JSON.stringify(q));
  await p.evaluate(() => { App.plan.fitToContent(); }); await p.waitForTimeout(250);
  await shot(p, 'hex-top');
  await p.evaluate(() => { App.designUI.rotateInView(); }); await p.waitForTimeout(200);
  q = await userPart(p, 'tp');
  ok('90° turns the polygon in its plane', q.w === 400 && q.d === 800 && q.pts.length === 6, JSON.stringify([q.w, q.d]));
  await p.evaluate(() => { App.actions.undo(); App.designUI.select('tp'); App.designUI.shapePart(); }); await p.waitForTimeout(300);
  ok('a polygon can go back to a rectangle', await p.evaluate(() => !!document.querySelector('#dsShape [data-v="box"]')));
  await p.click('#dsShape [data-v="box"]'); await p.click('#dialogFoot [data-id="ok"]'); await p.waitForTimeout(300);
  q = await userPart(p, 'tp');
  ok('back to a plain 800 × 400 × 18 board', q.s === 'box' && q.w === 800 && q.d === 400 && q.h === 18 && q.pts === undefined && q.ax === undefined, JSON.stringify(q));
  // 테이퍼: 세운 각재 → 아래가 가는 막대
  await p.evaluate(() => { App.designUI.setView('front'); App.designUI.select('lg'); App.plan.fitToContent(); }); await p.waitForTimeout(250);
  const ops2 = await p.evaluate(() => [...document.querySelectorAll('#dsQuick .ds-q-ops [data-dq]')].map((b) => b.dataset.dq));
  ok('quick bar offers taper for a timber leg', ops2.includes('taper') && ops2.includes('tilt') && !ops2.includes('move'), JSON.stringify(ops2));
  await p.evaluate(() => { App.designUI.taperPart(); }); await p.waitForTimeout(300);
  await p.fill('#dsTaper', '55'); await p.click('#dialogFoot [data-id="ok"]'); await p.waitForTimeout(300);
  q = await userPart(p, 'lg');
  ok('a standing leg becomes a bar that thins toward the floor', q.s === 'bar' && q.tp === 0.55 && q.a[2] === 900 && q.b[2] === 0 && near(q.a[0], 722.5) && q.w === undefined, JSON.stringify(q));
  const bb = await p.evaluate(() => App.design.bom(App.design.current()).bars.find((r) => r.n === '다리'));
  ok('cut list: 900 long, tapered to 55%, not called slanted', bb.len === 900 && bb.taper === 0.55 && bb.slant === false, JSON.stringify(bb));
  await shot(p, 'taper-leg');
  await p.evaluate(() => { App.designUI.open3d(); }); await p.waitForTimeout(800);
  await (await p.$('#ds3dCanvas')).screenshot({ path: path.join(OUT, '81-free-3d.png') });
  await closeDialog(p); await p.waitForTimeout(200);
  // 입체(3D 작업 화면)에서도 오류 없이
  await p.evaluate(() => { App.designUI.select('sh'); App.designUI.tiltPart(); }); await p.waitForTimeout(250);
  await p.click('#dsTiltCh [data-deg="45"]'); await p.click('#dialogFoot [data-id="ok"]'); await p.waitForTimeout(250);
  await p.evaluate(() => { App.designUI.setView('iso'); }); await p.waitForTimeout(900);
  await shot(p, 'free-3d-work');
  ok('3D work screen is active with the tilted board selected', await p.evaluate(() => App.design3d.active() && App.designUI.selected() === 'sh'));
  await p.evaluate(() => { App.designUI.setView('front'); }); await p.waitForTimeout(300);

  /* ══ 4) 인테리어 벽 → 아트월, 예시 도면 ══ */
  await p.evaluate(async () => { await App.projects.create('집', 'room'); }); await p.waitForTimeout(700);
  const wid = await p.evaluate(() => { const w = [...App.doc.all()].find((e) => e.type === 'wall'); App.selection.set([w.id]); return w.id; });
  await p.waitForTimeout(300);
  const btn = await p.$('#pane-props [data-act="wall-art"]');
  ok('a selected wall offers “design as an art wall”', !!btn && !!wid);
  const wl = await p.evaluate((id) => { const w = App.doc.get(id); return Math.round(Math.hypot(w.end.x - w.start.x, w.end.y - w.start.y)); }, wid); // 누르기 전에 (3.14: 아트월은 따로 된 설계 도면으로 감)
  if (btn) { await btn.click(); await p.waitForTimeout(900); }
  A = await cur(p);
  ok('it makes an art wall of that wall’s length in design mode', A && A.kind === 'artwall' && A.size.w === Math.max(600, wl) && (await p.evaluate(() => App.modes.is('design'))), JSON.stringify([A && A.size, wl]));
  ok('the art wall goes to its own design drawing “집 설계”; the interior drawing keeps its walls only', await p.evaluate(() => { const L = App.projects.list(), d = L.find((x) => x.name === '집 설계'), h = L.find((x) => x.name === '집'); return App.projects.current.name === '집 설계' && !!d && d.mode === 'design' && !!h && h.mode === 'interior' && !(h.designs > 0); }));
  for (const [tpl, n] of [['design-artwall', 8], ['design-shape', 12]]) {
    await p.evaluate(async (id) => { await App.projects.create('예시', id); }, tpl); await p.waitForTimeout(600);
    const list = await p.evaluate(() => App.design.all().map((e) => [e.kind, App.design.build(e).parts.length]));
    ok(`template ${tpl} opens with ${n} designs`, list.length === n && list.every((x) => x[1] > 4), JSON.stringify(list));
    await shot(p, `tpl-${tpl}`);
  }

  /* ══ 5) 휴대폰 (접어 둔 기본 화면) ══ */
  const pc = await browser.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await pc.addInitScript(() => { try { localStorage.setItem('hjdm.foldHint', '1'); } catch (e) { /* */ } });
  const m = await pc.newPage(); watch(m);
  await m.goto(URL); await m.waitForTimeout(700);
  await m.evaluate(async () => { await App.projects.create('폰', 'design-blank'); }); await m.waitForTimeout(500);
  await m.evaluate(() => { App.designUI.newDialog(); }); await m.waitForTimeout(350);
  const fit = await m.evaluate(() => { const b = document.querySelector('.ds-new'), chips = [...b.querySelectorAll('.chip')]; return { over: chips.filter((c) => c.getBoundingClientRect().right > innerWidth + 1).length, n: chips.length, sw: document.documentElement.scrollWidth }; });
  ok('phone: the new-design dialog fits the width', fit.over === 0 && fit.n > 40 && fit.sw <= 361, JSON.stringify(fit));
  await m.screenshot({ path: path.join(OUT, '81-phone-new.png') });
  await m.evaluate(() => { document.querySelector('.ds-new [data-kind="artwall"][data-preset="2"]').click(); }); await m.waitForTimeout(600);
  await m.screenshot({ path: path.join(OUT, '81-phone-artwall.png') });
  const ph = await m.evaluate(() => { const el = App.design.current(), b = App.designDraw.bounds(), P = App.plan; const a = P.view.toScreen(0, 0), L = App.designDraw.layout(el), z = P.view.toScreen(L.s.w, -L.s.h); return { kind: el.kind, w: Math.round(z.x - a.x), h: Math.round(a.y - z.y) }; });
  ok('phone: the art wall fills the width left by the dimension lines', ph.kind === 'artwall' && ph.w >= 215, JSON.stringify(ph));
  // 속성 서랍: 구역 목록이 폭 안에
  await m.evaluate(() => { document.getElementById('btnSheet').click(); }); await m.waitForTimeout(500);
  const sheet = await m.evaluate(() => { const rows = [...document.querySelectorAll('#pane-props [data-list="zones"] .ds-li')]; return { n: rows.length, over: [...document.querySelectorAll('#pane-props [data-list] input, #pane-props [data-list] select')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 1 || r.left < -1); }).length, small: [...document.querySelectorAll('#pane-props [data-list="zones"] select, #pane-props [data-list="zones"] input')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height < 36; }).length }; });
  ok('phone: zone rows fit and are finger sized', sheet.n === 2 && sheet.over === 0 && sheet.small === 0, JSON.stringify(sheet));
  await m.screenshot({ path: path.join(OUT, '81-phone-zones.png') });
  await m.evaluate(() => { const x = document.getElementById('sheetClose'); if (x) x.click(); }); await m.waitForTimeout(400);
  // 자유 설계: 더보기 줄이 한 줄에 들어가는지, 모양 창
  await m.evaluate(() => { App.designUI.add('free', null, '폰 시험'); App.ui.pickTool('dselect'); const el = App.design.current(); App.doc.transact('시험', () => App.doc.update(el.id, { parts: [{ id: 'sh', s: 'box', n: '선반', m: 'ply18', x: 0, y: 0, z: 300, w: 600, d: 250, h: 18 }, { id: 'sd', s: 'box', n: '옆판', m: 'ply18', x: 0, y: 0, z: 0, w: 18, d: 250, h: 700 }] })); App.designUI.select('sh'); App.plan.fitToContent(); }); await m.waitForTimeout(400);
  await m.tap('#dsQuick [data-dq="more"]'); await m.waitForTimeout(300);
  const row = await m.evaluate(() => { const bs = [...document.querySelectorAll('#dsQuick .ds-q-ops [data-dq]')].map((b) => { const r = b.getBoundingClientRect(); return { k: b.dataset.dq, w: Math.round(r.width), h: Math.round(r.height), y: Math.round(r.top), r: Math.round(r.right), clip: b.scrollWidth > b.clientWidth + 1 }; }); return bs; });
  ok('phone: the eight extra buttons (3.17 adds 구멍, 3.18 더 고르기) sit four to a line in two lines, finger sized, labels not clipped', row.length === 8 && new Set(row.map((b) => b.y)).size === 2 && row.every((b) => b.h >= 40 && b.w >= 64 && !b.clip && b.r <= 360), JSON.stringify(row));
  await m.screenshot({ path: path.join(OUT, '81-phone-more.png') });
  await m.tap('#dsQuick [data-dq="shape"]'); await m.waitForTimeout(350);
  const sd = await m.evaluate(() => { const bs = [...document.querySelectorAll('#dsShape [data-v]')].map((b) => b.getBoundingClientRect()); return { n: bs.length, over: bs.filter((r) => r.right > innerWidth + 1).length, small: bs.filter((r) => r.height < 44).length, cols: new Set(bs.map((r) => Math.round(r.left))).size }; });
  ok('phone: shape dialog is a three-column picture grid of finger-sized choices', sd.n === 21 && sd.over === 0 && sd.small === 0 && sd.cols === 3, JSON.stringify(sd));
  await m.screenshot({ path: path.join(OUT, '81-phone-shape.png') });
  await m.tap('#dsShape [data-v="house"]'); await m.tap('#dialogFoot [data-id="ok"]'); await m.waitForTimeout(350);
  const hq = await m.evaluate(() => { const q0 = App.design.current().parts.find((x) => x.id === 'sh'); return { s: q0.s, ax: q0.ax, n: q0.pts && q0.pts.length }; });
  ok('phone: the shelf becomes a five-sided plan polygon', hq.s === 'poly' && hq.ax === 'z' && hq.n === 5, JSON.stringify(hq));
  await m.tap('#dsQuick [data-dq="tilt"]').catch(() => {}); await m.waitForTimeout(200);
  await m.evaluate(() => { App.designUI.select('sd'); }); await m.waitForTimeout(250);
  await m.evaluate(() => { App.designUI.tiltPart(); }); await m.waitForTimeout(350);
  const td = await m.evaluate(() => { const bs = [...document.querySelectorAll('#dsTiltCh [data-deg]')].map((b) => b.getBoundingClientRect()); return { n: bs.length, over: bs.filter((r) => r.right > innerWidth + 1).length, small: bs.filter((r) => r.height < 36).length }; });
  ok('phone: tilt dialog angle chips fit', td.n === 9 && td.over === 0 && td.small === 0, JSON.stringify(td));
  await m.screenshot({ path: path.join(OUT, '81-phone-tilt.png') });
  await m.tap('#dsTiltCh [data-deg="-15"]'); await m.tap('#dialogFoot [data-id="ok"]'); await m.waitForTimeout(350);
  ok('phone: the side panel leans 15° clockwise', await m.evaluate(() => { const q0 = App.design.current().parts.find((x) => x.id === 'sd'); return q0.ra === 'y' && q0.rd === -15; }));
  const rot = await m.evaluate(() => { const h = App.designUI.handles().find((x) => x.kind === 'turn'); if (!h) return null; const s = App.plan.view.toScreen(h.x, h.y), r = App.plan.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; });
  ok('phone: the rotate handle is on screen', !!rot && rot.x > 4 && rot.x < 356 && rot.y > 4 && rot.y < 776, JSON.stringify(rot));
  await m.screenshot({ path: path.join(OUT, '81-phone-tilted.png') });

  ok('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  const fail = results.filter((x) => x.startsWith('FAIL')).length;
  console.log(`${results.length - fail}/${results.length} passed`);
  process.exit(fail ? 1 : 0);
})();
