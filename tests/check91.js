// 3.20: 잠그기 · 숨기기 · 내 부품 — 숨긴 부재는 2D·3D 작업 화면(미리보기 포함)에서만 빠지고 PDF·그림 저장·부재표에는 그대로,
//       잠근 부재는 눌러도 안 골라지고(뒤 부재가 골라지거나 빈 곳) 끌면 화면이 움직임 · 모두 고르기·상자·함께 고르기에서도 빠짐,
//       위쪽 주황 단추(휴대폰은 아이콘+개수)에서 하나씩·모두 풀기 · 이것만 보기 · 실행 취소 · 저장 뒤에도 그대로 · PC Ctrl+Shift+H·L,
//       내 부품: 고른 것(묶음)을 이름 붙여 저장 → 다른 설계에 그림을 보고 넣기(한 묶음 · 오른쪽 바닥에) · 이름 고치기·지우기 ·
//       파일로 내보내기·가져오기(같은 것은 건너뜀) · PC Ctrl+C·X·V (다른 설계에는 같은 자리, 같은 설계에는 옆·위로)
// 쓰는 법: (cd www && python3 -m http.server 8765 --bind 127.0.0.1 &)  →  node tests/check91.js [그림 폴더]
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
  const shot = (pg, name) => pg.screenshot({ path: path.join(OUT, `91-${name}.png`) });
  const noToast = (pg) => pg.evaluate(() => { document.querySelectorAll('#toast, #toolHint').forEach((t) => t.classList.remove('is-show')); });
  const toastText = (pg) => pg.evaluate(() => { const t = document.getElementById('toast'); return t ? t.textContent.trim() : ''; });
  const val = (pg, k, ids) => pg.evaluate(([K, I]) => I.map((i) => { const q = App.design.current().parts.find((x) => x.id === i); return q ? (q[K] === undefined ? null : q[K]) : 'gone'; }), [k, ids]);
  const picked = (pg) => pg.evaluate(() => App.designUI.picked().slice().sort());
  const lh = (pg) => pg.evaluate(() => App.designUI.lhCount());
  const chip = (pg) => pg.evaluate(() => { const b = document.getElementById('btnDsLocks'); if (!b || b.hidden || !b.offsetParent) return null; const r = b.getBoundingClientRect(); return { t: b.dataset.t, segs: [...b.querySelectorAll('[data-lhs]')].filter((g) => !g.hidden).map((g) => `${g.dataset.lhs}${g.querySelector('.ds-lh-n').textContent}`), words: [...b.querySelectorAll('.ds-lh-w')].some((w) => w.offsetParent), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom) }; });
  const scr = (pg, u, v, vw = 'front') => pg.evaluate(([U, V, W]) => { const el = App.design.current(), p = App.designDraw.paperOf(App.designDraw.layout(el), W, U, V), s = App.plan.view.toScreen(p.x, p.y), r = App.plan.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [u, v, vw]);
  const ptr = (pg, type, x, y, id = 5) => pg.evaluate(([t, X, Y, I]) => { App.plan.canvas.dispatchEvent(new PointerEvent(t, { pointerId: I, pointerType: 'touch', clientX: X, clientY: Y, bubbles: true, isPrimary: true, button: 0, buttons: t === 'pointerup' ? 0 : 1 })); }, [type, x, y, id]);
  const tap = async (pg, p) => { await ptr(pg, 'pointerdown', p.x, p.y); await pg.waitForTimeout(40); await ptr(pg, 'pointerup', p.x, p.y); await pg.waitForTimeout(350); };
  const drag = async (pg, a, b, n = 8) => { await ptr(pg, 'pointerdown', a.x, a.y); await pg.waitForTimeout(40); for (let i = 1; i <= n; i++) { await ptr(pg, 'pointermove', a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n); await pg.waitForTimeout(25); } await ptr(pg, 'pointerup', b.x, b.y); await pg.waitForTimeout(400); };
  const quick = (pg, dq, k) => pg.evaluate(([d, kk]) => { const b = document.querySelector(`#dsQuick [data-dq="${d}"]${kk ? `[data-k="${kk}"]` : ''}`); if (!b) return false; b.click(); return true; }, [dq, k]);
  const act = (pg, a) => pg.evaluate((x) => { const b = document.querySelector(`#dsPart [data-act="${x}"]`); if (!b) return false; b.click(); return true; }, a);
  const setParts = async (pg, list, pick, view = 'front') => { await pg.evaluate(([L, s, v]) => { const el = App.design.current(); App.designUI.select(null); App.designUI.setPickMode(false); App.doc.transact('시험', () => App.doc.update(el.id, { parts: L })); App.designUI.select(s); App.designUI.setView(v); App.plan.fitToContent(); }, [list, pick, view]); await pg.waitForTimeout(1000); await noToast(pg); };
  const openMore = async (pg) => { const e = await pg.getAttribute('#dsQuick [data-dq="more"]', 'aria-expanded'); if (e !== 'true') await quick(pg, 'more'); await pg.waitForTimeout(300); };
  const undo = async (pg) => { await pg.evaluate(() => App.actions.undo()); await pg.waitForTimeout(300); };
  const dlgClick = async (pg, css) => { await pg.evaluate((c) => document.querySelector(`#dialogBody ${c}`).click(), css); await pg.waitForTimeout(350); };
  const footClick = async (pg, id) => { await pg.evaluate((i) => document.querySelector(`#dialogFoot [data-id="${i}"]`).click(), id); await pg.waitForTimeout(350); };
  const dlgOpen = (pg) => pg.evaluate(() => !document.getElementById('dialog').hidden);
  const mpNames = (pg) => pg.evaluate(() => App.designUI.myParts.list().map((e) => e.n));
  /** 캔버스에 무언가 그려졌는지 (투명·한 색이 아닌 픽셀 수) */
  const inked = (pg, css) => pg.evaluate((c) => { const cv = document.querySelector(c); if (!cv) return -1; const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 40) n++; return n; }, css);
  const BOX = (id, n, x, y, z, w, d, h, more = {}) => ({ id, s: 'box', n, m: 'ply18', user: true, x, y, z, w, d, h, ...more });
  // 문짝 달린 수납장: 옆판 둘 · 천판 · 지판 · 뒤판 · 선반 · 문짝(앞)
  const CAB = [BOX('L', '옆판', 0, 0, 0, 18, 400, 900), BOX('R', '옆판', 782, 0, 0, 18, 400, 900), BOX('T', '천판', 18, 0, 882, 764, 400, 18), BOX('B', '지판', 18, 0, 0, 764, 400, 18),
    BOX('K', '뒤판', 18, 382, 18, 764, 18, 864), BOX('S', '선반', 18, 0, 400, 764, 380, 18), BOX('D', '문짝', 0, -18, 0, 800, 18, 900)];
  // 서랍 한 벌(묶음) + 뒤판
  const DRW = [BOX('F', '서랍 앞판', 1000, -18, 300, 500, 18, 200, { gp: 'gdrw' }), BOX('A', '서랍 옆판', 1010, 0, 310, 15, 380, 150, { gp: 'gdrw' }), BOX('C', '서랍 옆판', 1475, 0, 310, 15, 380, 150, { gp: 'gdrw' }), BOX('W', '뒤판', 0, 400, 0, 800, 18, 900)];

  /* ══ 1) 휴대폰 ══ */
  const mc = await browser.newContext({ viewport: { width: 412, height: 890 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await mc.addInitScript(() => { try { localStorage.setItem('hjdm.foldHint', '1'); } catch (e) { /* */ } });
  const m = await mc.newPage(); watch(m);
  await m.goto(URL); await m.waitForTimeout(900);
  await m.evaluate(async () => { await App.modes.set('design', true); await App.projects.create('잠금', 'design-blank'); App.designUI.add('free', null, '수납장'); App.ui.pickTool('dselect'); App.pointerTouch = true; });
  await m.waitForTimeout(400);
  await setParts(m, CAB, null);
  ok('phone: no lock/hide chip while nothing is locked or hidden', (await chip(m)) === null, J(await chip(m)));

  /* 문짝을 고르면 편집 칸 위쪽에 숨기기 · 이것만 보기 · 잠그기 */
  await m.evaluate(() => App.designUI.select('D')); await m.waitForTimeout(300);
  const acts = await m.evaluate(() => [...document.querySelectorAll('#dsPart .ds-lh-acts .btn')].map((b) => b.textContent.trim()));
  ok('phone: a picked part’s edit panel has 숨기기 · 이것만 보기 · 잠그기', J(acts) === J(['숨기기', '이것만 보기', '잠그기']), J(acts));
  await act(m, 'ds-lh-hide'); await m.waitForTimeout(400);
  let c = await chip(m), t = await toastText(m);
  ok('phone: 숨기기 hides the door (flag set, selection cleared, sheet closed)', J(await val(m, 'hide', ['D'])) === J([true]) && !(await m.evaluate(() => App.designUI.selected())), J(await val(m, 'hide', ['D'])));
  ok('…the orange chip appears with just an eye icon and 1 (phone: no words, room for 정면)', c && J(c.segs) === J(['hide1']) && !c.words && c.t === '숨김 1', J(c));
  ok('…the toast says where to bring it back and that PDF·부재표 keep it', /주황 단추/.test(t) && /PDF·부재표/.test(t), t);
  await shot(m, 'phone-hidden');
  /* 숨긴 문짝 자리를 누르면 그 뒤가 골라짐 · 출력에는 그대로 */
  await tap(m, await scr(m, 400, 650)); await m.waitForTimeout(200);
  ok('phone: tapping where the hidden door is no longer picks the door', (await m.evaluate(() => App.designUI.selected())) !== 'D', J(await m.evaluate(() => App.designUI.selected())));
  await m.evaluate(() => App.designUI.select(null));
  const out = await m.evaluate(() => {
    const el = App.design.current(), B = App.design.build(el);
    const shotOf = (o) => { const cv = document.createElement('canvas'); cv.width = 300; cv.height = 300; const ctx = cv.getContext('2d'), L = App.designDraw.layout(el), V = L.views.front, k = Math.min(260 / V.w, 260 / V.h); ctx.translate(20, 20); ctx.scale(k, k); ctx.translate(-V.x, -V.y); App.designDraw.drawSheet(ctx, el, { px: 1 / k, view: 'front', dims: false, caption: false, ...o }); return cv.toDataURL(); };
    const bom = JSON.stringify(App.design.bom(el));
    return { boxesAll: App.design.toBoxes(B.parts, {}).length, boxesScreen: App.design.toBoxes(B.parts, { hideHidden: true }).length, sameOut: shotOf({}) === shotOf({ hideHidden: false }), diffScreen: shotOf({}) !== shotOf({ hideHidden: true }), bomDoor: bom.includes('문짝') };
  });
  ok('phone: the hidden door is left out of the 3D work view (screen boxes one fewer) but not out of the full model', out.boxesScreen === out.boxesAll - 1, J(out));
  ok('…outputs (PDF·PNG draw without the screen flag) still draw it; only the work screen leaves it out', out.sameOut && out.diffScreen, J(out));
  ok('…and the parts list (부재표) still has the door', out.bomDoor, J(out));

  /* 뒤판 잠그기: 그 자리를 눌러도 안 골라지고, 끌면 화면이 움직임 */
  await m.evaluate(() => App.designUI.select('K')); await m.waitForTimeout(300);
  await act(m, 'ds-lh-lock'); await m.waitForTimeout(400);
  c = await chip(m);
  ok('phone: 잠그기 locks the back panel; the chip shows lock 1 · eye 1', J(await val(m, 'lock', ['K'])) === J([true]) && c && J(c.segs) === J(['lock1', 'hide1']) && c.t === '잠금 1 · 숨김 1', J(c));
  await noToast(m);
  await tap(m, await scr(m, 400, 650)); await m.waitForTimeout(200);
  await tap(m, await scr(m, 400, 650)); await m.waitForTimeout(200); // 칸이 풀리면 예전에는 뒤판이 골라졌음
  ok('phone: tapping the locked back panel twice never picks it', (await m.evaluate(() => App.designUI.selected())) !== 'K', J(await m.evaluate(() => App.designUI.selected())));
  await m.evaluate(() => { App.designUI.select(null); App.designUI.pickCell(null); }); await m.waitForTimeout(200);
  const v0 = await m.evaluate(() => App.plan.view.ox), k0 = await val(m, 'x', ['K']);
  const a0 = await scr(m, 400, 650);
  await drag(m, a0, { x: a0.x + 90, y: a0.y });
  const v1 = await m.evaluate(() => App.plan.view.ox);
  ok('phone: dragging on the locked back panel pans the view and leaves the panel where it was', Math.abs(v1 - v0 - 90) < 3 && J(await val(m, 'x', ['K'])) === J(k0), J({ v0, v1, k: await val(m, 'x', ['K']) }));
  await m.evaluate(() => App.designUI.pickAll()); await m.waitForTimeout(250);
  ok('phone: 모두 (pick all) leaves out the locked and the hidden part', J(await picked(m)) === J(['B', 'L', 'R', 'S', 'T']), J(await picked(m)));
  await m.evaluate(() => App.designUI.setPicks(['K', 'L', 'R'])); await m.waitForTimeout(200);
  ok('…and a pick list cannot take a locked part in', J(await picked(m)) === J(['L', 'R']), J(await picked(m)));
  await m.evaluate(() => App.designUI.select(null)); await m.waitForTimeout(200);

  /* 360px: 칩과 ‘정면’이 한 줄에 */
  await m.setViewportSize({ width: 360, height: 780 }); await m.waitForTimeout(500);
  const top360 = await m.evaluate(() => { const v = document.querySelector('#btnDsViewMenu') || document.querySelector('.ds-views .ds-view[aria-selected="true"]'); const b = document.getElementById('btnDsLocks').getBoundingClientRect(), r = [...document.querySelectorAll('#stageTop .ds-views, #stageTop [class*="ds-view"]')].filter((x) => x.offsetParent).map((x) => Math.round(x.getBoundingClientRect().top)); return { chipTop: Math.round(b.top), viewTops: r, sw: document.documentElement.scrollWidth }; });
  ok('phone 360px: the chip and the view button stay on one line (no wrap), no sideways scroll', top360.viewTops.length && top360.viewTops.every((y) => Math.abs(y - top360.chipTop) < 12) && top360.sw <= 361, J(top360));
  await shot(m, 'phone-360-chip');
  await m.setViewportSize({ width: 412, height: 890 }); await m.waitForTimeout(500);

  /* 칩 → 잠금·숨김 창: 줄마다 풀기·보이기, 모두 풀기, 실행 취소 */
  await m.click('#btnDsLocks'); await m.waitForTimeout(400);
  const rows = await m.evaluate(() => [...document.querySelectorAll('#dialogBody .ds-lh-row')].map((r) => r.textContent.replace(/\s+/g, ' ').trim()));
  ok('phone: the chip opens 잠금·숨김 with one row per part (뒤판 locked · 문짝 hidden)', rows.length === 2 && rows.some((r) => /뒤판.*잠금.*풀기/.test(r)) && rows.some((r) => /문짝.*숨김.*보이기/.test(r)), J(rows));
  await shot(m, 'phone-lh-dialog');
  await dlgClick(m, '.ds-lh-row [data-lh="hide"]');
  ok('…보이기 on the door row shows the door again; one row is left', J(await val(m, 'hide', ['D'])) === J([null]) && (await m.evaluate(() => document.querySelectorAll('#dialogBody .ds-lh-row').length)) === 1, J(await val(m, 'hide', ['D'])));
  await footClick(m, 'all');
  ok('…모두 풀기 releases the rest and the chip goes away', J(await lh(m)) === J({ lock: 0, hide: 0 }) && (await chip(m)) === null && !(await dlgOpen(m)), J(await lh(m)));
  await undo(m);
  ok('…one undo brings the lock back', J(await lh(m)) === J({ lock: 1, hide: 0 }), J(await lh(m)));
  await undo(m);
  ok('…another undo brings the hidden door back', J(await lh(m)) === J({ lock: 1, hide: 1 }), J(await lh(m)));
  await m.evaluate(() => App.designUI.release('all')); await m.waitForTimeout(300);

  /* 더보기의 숨김·잠금 → 이것만 보기 */
  await m.evaluate(() => App.designUI.setPicks(['L', 'R'])); await m.waitForTimeout(300);
  await openMore(m);
  await quick(m, 'plh'); await m.waitForTimeout(400);
  const opts = await m.evaluate(() => [...document.querySelectorAll('#dialogBody [data-id2]')].map((b) => b.dataset.id2));
  ok('phone: 더보기 → 숨김·잠금 offers 숨기기 · 이것만 보기 · 잠그기', J(opts) === J(['hide', 'iso', 'lock']), J(opts));
  await dlgClick(m, '[data-id2="iso"]'); await m.waitForTimeout(300);
  ok('…이것만 보기 hides every other own part and keeps the two picked', J(await lh(m)) === J({ lock: 0, hide: 5 }) && J(await picked(m)) === J(['L', 'R']), J({ lh: await lh(m), p: await picked(m) }));
  await shot(m, 'phone-isolate');
  await m.evaluate(() => { App.designUI.release('all'); App.designUI.select(null); }); await m.waitForTimeout(300);

  /* ══ 2) 내 부품 (휴대폰) ══ */
  await m.evaluate(() => { try { localStorage.removeItem('hjdm.myParts'); } catch (e) { /* */ } App.designUI.add('free', null, '서랍장'); }); await m.waitForTimeout(400);
  await setParts(m, DRW, null);
  await m.evaluate(() => App.designUI.tapPart('F')); await m.waitForTimeout(300);
  await openMore(m);
  const ops = await m.evaluate(() => [...document.querySelectorAll('#dsQuick .ds-q-ops .btn')].map((b) => b.textContent.trim()));
  ok('phone: the group’s 더보기 ends with 숨김·잠금 · 부품 저장 (eight, four a line)', ops.slice(-2).join() === '숨김·잠금,부품 저장' && ops.length === 8, J(ops));
  await quick(m, 'pmp'); await m.waitForTimeout(500);
  const sv = await m.evaluate(() => ({ title: (document.getElementById('dialogTitle') || {}).textContent, name: document.querySelector('#dsMpName').value, meta: document.querySelector('.ds-mp-save .props-meta').textContent }));
  ok('phone: 부품 저장 asks for a name (default from the first part) and shows size and count', /내 부품에 저장/.test(sv.title) && sv.name === '서랍 앞판 외 2개' && /묶음 3개 · 500 × 398 × 200/.test(sv.meta), J(sv));
  ok('…with a small drawing of what is saved', (await inked(m, '#dsMpShot')) > 30, String(await inked(m, '#dsMpShot')));
  await shot(m, 'phone-mp-save');
  await m.fill('#dsMpName', '서랍 한 벌'); await footClick(m, 'ok');
  let L = await m.evaluate(() => App.designUI.myParts.list());
  const mins = L[0] ? [0, 1, 2].map((k) => Math.min(...L[0].parts.map((q) => [q.x, q.y, q.z][k]))) : null;
  ok('phone: saved as ‘서랍 한 벌’ — three parts moved so the corner is 0,0,0, group kept, no lock/hide', L.length === 1 && L[0].n === '서랍 한 벌' && L[0].parts.length === 3 && J(mins) === J([0, 0, 0]) && L[0].parts.every((q) => q.gp === 'gdrw' && !q.lock && !q.hide) && J(L[0].size) === J([500, 398, 200]), J(L[0]));
  await quick(m, 'pmp'); await m.waitForTimeout(500);
  await m.fill('#dsMpName', '서랍 한 벌'); await footClick(m, 'ok');
  ok('…saving the same name again keeps both: ‘서랍 한 벌 (2)’', J(await mpNames(m)) === J(['서랍 한 벌 (2)', '서랍 한 벌']), J(await mpNames(m)));
  await m.evaluate(() => App.designUI.select(null));

  /* 다른 설계(빈 것)에 넣기: ＋ 넣기 → 내 부품 → 그림 누르기 */
  await m.evaluate(() => App.designUI.add('free', null, '책상')); await m.waitForTimeout(500);
  await quick(m, 'add-open'); await m.waitForTimeout(300);
  ok('phone: the opened ＋ 넣기 row has 내 부품', await m.evaluate(() => !!document.querySelector('#dsQuick [data-dq="mp"]')), '');
  await quick(m, 'mp'); await m.waitForTimeout(500);
  const lib = await m.evaluate(() => ({ cards: [...document.querySelectorAll('#dialogBody .ds-mp-card')].map((x) => x.querySelector('.ds-mp-n').textContent), count: document.querySelector('.ds-mp-count').textContent }));
  ok('phone: 내 부품 lists both as picture cards (newest first) with a count', J(lib.cards) === J(['서랍 한 벌 (2)', '서랍 한 벌']) && /2개/.test(lib.count), J(lib));
  ok('…each card has a drawing', (await inked(m, '#dialogBody .ds-mp-card:nth-child(2) canvas')) > 30, String(await inked(m, '#dialogBody .ds-mp-card:nth-child(2) canvas')));
  await shot(m, 'phone-mp-library');
  await dlgClick(m, '.ds-mp-card:nth-child(2) [data-mpi]'); await m.waitForTimeout(400);
  let ps = await m.evaluate(() => App.design.current().parts.map((q) => ({ id: q.id, n: q.n, x: q.x, y: q.y, z: q.z, gp: q.gp || null })));
  ok('phone: a tap puts the three parts in, as one new group, at the corner of the empty design', ps.length === 3 && ps.every((q) => q.gp && q.gp === ps[0].gp && q.gp !== 'gdrw') && Math.min(...ps.map((q) => q.x)) === 0 && Math.min(...ps.map((q) => q.z)) === 0 && !(await dlgOpen(m)), J(ps));
  ok('…they come in picked, ready to drag', (await picked(m)).length === 3, J(await picked(m)));
  await m.evaluate(() => App.designUI.myParts.insert(App.designUI.myParts.list()[1].id)); await m.waitForTimeout(300);
  ps = await m.evaluate(() => App.design.current().parts.map((q) => ({ x: q.x, gp: q.gp })));
  ok('…a second one goes to the right of what is there (200 apart), as its own group', ps.length === 6 && Math.min(...ps.slice(3).map((q) => q.x)) === 700 && ps[3].gp !== ps[0].gp, J(ps));
  await undo(m);
  ok('…one undo takes the whole second set out', (await m.evaluate(() => App.design.current().parts.length)) === 3, '');
  await shot(m, 'phone-mp-inserted');

  /* 파일로 내보내기·가져오기 */
  const ex = await m.evaluate(() => { let got = null; const o = App.exporter.download; App.exporter.download = (n, d) => { got = { n, d }; return 'download'; }; App.designUI.myParts.export(); App.exporter.download = o; return got; });
  const exj = ex ? JSON.parse(ex.d) : null;
  ok('phone: 파일로 내보내기 writes 내부품-날짜.json with both items', ex && /^내부품-\d{8}-\d{4}\.json$/.test(ex.n) && exj.type === 'hjdm-myparts' && exj.items.length === 2, J(ex && ex.n));
  let n = await m.evaluate((x) => App.designUI.myParts.merge(x), ex.d);
  ok('…bringing the same file back adds nothing (same ones are skipped)', n === 0 && /이미 있는 2개/.test(await toastText(m)), await toastText(m));
  const mod = JSON.parse(ex.d); mod.items[0].parts[0].w = 520; mod.items.push({ id: 'bad', n: '깨진 것', parts: [{ s: 'box', w: 'x' }, null] });
  n = await m.evaluate((x) => App.designUI.myParts.merge(x), JSON.stringify(mod));
  ok('…a changed item comes in under a free name; a broken one is left out', n === 1 && (await mpNames(m)).length === 3 && /읽을 수 없는 1개/.test(await toastText(m)), J({ n, names: await mpNames(m), t: await toastText(m) }));
  n = await m.evaluate(() => App.designUI.myParts.merge('{"hello":1}'));
  ok('…any other file is refused with a clear note', n === 0 && /내 부품 파일이 아닙니다/.test(await toastText(m)), await toastText(m));

  /* 이름 고치기·지우기 */
  await m.evaluate(() => { App.designUI.myParts.dialog(); }); await m.waitForTimeout(500);
  await dlgClick(m, '[data-mpt="edit"]');
  const inp = await m.$('#dialogBody .ds-mp-card:nth-child(1) .ds-mp-in');
  await inp.fill('넓은 서랍'); await inp.press('Tab'); await m.waitForTimeout(200);
  await dlgClick(m, '.ds-mp-card:nth-child(2) [data-mpdel]');
  const armed = await m.evaluate(() => document.querySelector('#dialogBody .ds-mp-card:nth-child(2) [data-mpdel]').textContent);
  await dlgClick(m, '.ds-mp-card:nth-child(2) [data-mpdel]');
  ok('phone: 이름 고치기 renames; 지우기 asks once (정말 지우기) then removes', armed === '정말 지우기' && (await mpNames(m)).length === 2 && (await mpNames(m))[0] === '넓은 서랍', J({ armed, names: await mpNames(m) }));
  await shot(m, 'phone-mp-edit');
  await footClick(m, 'close');

  /* 360px: 넣기 줄(일곱 칸)이 잘리지 않음 */
  await setParts(m, [BOX('P', '판', 0, 0, 0, 18, 400, 900)], null);
  await m.setViewportSize({ width: 360, height: 780 }); await m.waitForTimeout(500);
  if (!(await m.evaluate(() => !!document.querySelector('#dsQuick [data-dq="mp"]')))) { await quick(m, 'add-open'); await m.waitForTimeout(300); }
  const add360 = await m.evaluate(() => { const bs = [...document.querySelectorAll('#dsQuick .ds-q-main .btn')]; return { t: bs.map((b) => b.textContent.trim()), rows: new Set(bs.map((b) => Math.round(b.getBoundingClientRect().top))).size, clip: bs.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent.trim()), sw: document.documentElement.scrollWidth }; });
  ok('phone 360px: the ＋ 넣기 row with 내 부품 fits (two lines when needed), nothing clipped', add360.t.includes('내 부품') && !add360.clip.length && add360.sw <= 361, J(add360));
  await shot(m, 'phone-360-add');
  await mc.close();

  /* ══ 3) PC ══ */
  const pc = await browser.newContext({ viewport: { width: 1366, height: 820 }, deviceScaleFactor: 1 });
  await pc.addInitScript(() => { try { localStorage.setItem('hjdm.foldHint', '1'); } catch (e) { /* */ } });
  const p = await pc.newPage(); watch(p);
  await p.goto(URL); await p.waitForTimeout(900);
  await p.evaluate(async () => { await App.modes.set('design', true); await App.projects.create('잠금 PC', 'design-blank'); App.designUI.add('free', null, '수납장'); App.ui.pickTool('dselect'); });
  await p.waitForTimeout(400);
  await setParts(p, [...CAB, BOX('Z', '장식판', 1400, 0, 0, 400, 18, 600)], 'D'); // 장식판: 따로 선 큰 판 (잠근 판을 클릭해 볼 자리)
  const row = await p.evaluate(() => { const bs = [...document.querySelectorAll('#dsPart .ds-lh-acts .btn')]; return { t: bs.map((b) => b.textContent.trim()), h: Math.max(...bs.map((b) => Math.round(b.getBoundingClientRect().height))), tops: new Set(bs.map((b) => Math.round(b.getBoundingClientRect().top))).size }; });
  ok('PC: the edit panel’s 숨기기 · 이것만 보기 · 잠그기 sit on one line (no wrapped label)', J(row.t) === J(['숨기기', '이것만 보기', '잠그기']) && row.h <= 40 && row.tops === 1, J(row));
  await p.mouse.move(600, 450);
  await p.keyboard.press('Control+Shift+KeyH'); await p.waitForTimeout(300);
  await p.evaluate(() => App.designUI.select('Z'));
  await p.keyboard.press('Control+Shift+KeyL'); await p.waitForTimeout(300);
  c = await chip(p);
  ok('PC: Ctrl+Shift+H hides the door, Ctrl+Shift+L locks the stand-alone panel; the chip reads 잠금 1 · 숨김 1 with words', J(await val(p, 'hide', ['D'])) === J([true]) && J(await val(p, 'lock', ['Z'])) === J([true]) && c && c.words && c.t === '잠금 1 · 숨김 1', J(c));
  const lay = await p.evaluate(() => { const pv = document.getElementById('dsPreview'), st = document.getElementById('stageTop'); const a = pv.getBoundingClientRect(), b = st.getBoundingClientRect(), ch = document.getElementById('btnDsLocks').getBoundingClientRect(); return { pv: [Math.round(a.left), Math.round(a.top), Math.round(a.right), Math.round(a.bottom)], chip: [Math.round(ch.left), Math.round(ch.top), Math.round(ch.right), Math.round(ch.bottom)], shown: !pv.hidden, stBottom: Math.round(b.bottom) }; });
  const overlap = lay.shown && !(lay.chip[2] <= lay.pv[0] || lay.chip[0] >= lay.pv[2] || lay.chip[3] <= lay.pv[1] || lay.chip[1] >= lay.pv[3]);
  ok('PC: the 3D preview box moves out of the way of the longer top row (no overlap with the chip)', !overlap, J(lay));
  await shot(p, 'pc-chip');
  /* 잠근 판을 클릭: 안 골라지고 까닭을 알려 줌 (한 번) · 끌면 화면이 움직임 */
  await p.evaluate(() => App.designUI.select(null)); await p.waitForTimeout(200); await noToast(p);
  const sp = await scr(p, 1600, 300);
  await p.mouse.click(sp.x, sp.y); await p.waitForTimeout(400);
  ok('PC: clicking the locked panel does not pick it, and says why', !(await p.evaluate(() => App.designUI.selected())) && /잠근 부재/.test(await toastText(p)), J({ sel: await p.evaluate(() => App.designUI.selected()), t: await toastText(p) }));
  const pz0 = await p.evaluate(() => App.plan.view.ox), zx0 = await val(p, 'x', ['Z']);
  await p.mouse.move(sp.x, sp.y); await p.mouse.down(); for (let i = 1; i <= 6; i++) { await p.mouse.move(sp.x - i * 12, sp.y); await p.waitForTimeout(20); } await p.mouse.up(); await p.waitForTimeout(300);
  ok('PC: dragging the locked panel with the mouse pans the view, the panel stays', Math.abs((await p.evaluate(() => App.plan.view.ox)) - pz0 + 72) < 3 && J(await val(p, 'x', ['Z'])) === J(zx0), J({ pz0, now: await p.evaluate(() => App.plan.view.ox), z: await val(p, 'x', ['Z']) }));
  await p.evaluate(() => { App.designUI.select(null); App.designUI.pickCell(null); }); await p.waitForTimeout(200);
  await p.keyboard.press('Control+Shift+KeyL'); await p.waitForTimeout(300);
  ok('PC: Ctrl+Shift+L with nothing picked unlocks everything', J(await lh(p)) === J({ lock: 0, hide: 1 }) && /풀었습니다/.test(await toastText(p)), J(await lh(p)));
  /* 저장했다 다시 열어도 그대로 */
  await p.evaluate(() => App.projects.saveNow()); await p.waitForTimeout(300);
  await p.reload(); await p.waitForTimeout(1500);
  await p.evaluate(() => { App.modes.set('design', true); App.ui.pickTool('dselect'); App.designUI.setView('front'); App.plan.fitToContent(); }); await p.waitForTimeout(800);
  c = await chip(p);
  ok('PC: after saving and opening again the door is still hidden and the chip is back', J(await val(p, 'hide', ['D'])) === J([true]) && c && c.t === '숨김 1', J(c));

  /* 3D: 숨긴 문짝은 없고, 잠근 부재는 클릭해도 안 골라짐 */
  await p.evaluate(() => { App.designUI.select('K'); App.designUI.lock(); App.designUI.select(null); App.designUI.setView('iso'); }); await p.waitForTimeout(1500);
  const has3d = await p.evaluate(() => !!(App.design3d && App.design3d.state().gl));
  if (has3d) {
    const r3 = await p.evaluate(() => {
      const el = App.design.current(), q = el.parts.find((x) => x.id === 'K'), box = document.getElementById('ds3dView').getBoundingClientRect();
      const s0 = App.design3d.screenOf([q.x + q.w * 0.5, q.y, q.z + q.h * 0.75]);
      if (!s0) return null;
      const x = s0.x - box.left, y = s0.y - box.top;
      return { x: s0.x, y: s0.y, pick: App.design3d.pickAll(x, y).map((o) => o.q.id), all: App.design3d.pickAll(x, y, true).map((o) => o.q.id) };
    });
    ok('3D: the hidden door is not there to pick; the locked back panel is skipped (but still there for drawing on)', r3 && !r3.pick.includes('D') && !r3.pick.includes('K') && r3.all.includes('K') && !r3.all.includes('D'), J(r3));
    if (r3) { await p.mouse.click(r3.x, r3.y); await p.waitForTimeout(500); }
    ok('3D: clicking the locked back panel picks nothing', (await p.evaluate(() => App.designUI.selected())) !== 'K', J(await p.evaluate(() => App.designUI.selected())));
    await shot(p, '3d-locked');
  } else ok('3D view could not start (no WebGL) — skipped', true);
  await p.evaluate(() => { App.designUI.setView('front'); App.designUI.release('all'); }); await p.waitForTimeout(500);

  /* Ctrl+C · Ctrl+V · Ctrl+X */
  await p.evaluate(() => { App.designUI.add('free', null, '서랍장'); }); await p.waitForTimeout(400);
  await setParts(p, DRW, null);
  const A = await p.evaluate(() => App.design.current().id);
  const pos = () => p.evaluate(() => App.design.current().parts.map((q) => [q.x, q.y, q.z].join(',')));
  await p.mouse.move(600, 450); await noToast(p);
  await p.keyboard.press('Control+KeyC'); await p.waitForTimeout(200);
  ok('PC: Ctrl+C with nothing picked is left alone (no note, nothing copied)', !(await toastText(p)) || !/복사/.test(await toastText(p)), await toastText(p));
  await p.evaluate(() => App.designUI.tapPart('F')); await p.waitForTimeout(300);
  await p.keyboard.press('Control+KeyC'); await p.waitForTimeout(200);
  ok('PC: Ctrl+C copies the picked group', /부재 3개를 복사했습니다/.test(await toastText(p)), await toastText(p));
  await p.keyboard.press('Control+KeyV'); await p.waitForTimeout(300);
  let P = await pos();
  ok('PC: Ctrl+V in the same design puts a copy beside it like 복제 (wide → above, 450 up), picked', P.length === 7 && J(P.slice(4)) === J(['1000,-18,750', '1010,0,760', '1475,0,760']) && (await picked(p)).length === 3, J(P));
  await p.evaluate(() => App.designUI.add('free', null, '책상')); await p.waitForTimeout(400);
  await p.keyboard.press('Control+KeyV'); await p.waitForTimeout(300);
  P = await pos();
  ok('PC: in another design Ctrl+V keeps the same spot', J(P) === J(['1000,-18,300', '1010,0,310', '1475,0,310']), J(P));
  await p.keyboard.press('Control+KeyV'); await p.waitForTimeout(300);
  P = await pos();
  ok('…and the next Ctrl+V there goes one step over, not on top', P.length === 6 && J(P.slice(3)) === J(['1000,-18,750', '1010,0,760', '1475,0,760']), J(P));
  const gps = await p.evaluate(() => [...new Set(App.design.current().parts.map((q) => q.gp))]);
  ok('…each paste is its own new group', gps.length === 2 && gps.every((g) => g && g !== 'gdrw'), J(gps));
  await p.evaluate((id) => App.designUI.setCurrent(id), A); await p.waitForTimeout(400);
  await p.evaluate(() => App.designUI.setPicks(['F', 'A', 'C'])); await p.waitForTimeout(200);
  await p.keyboard.press('Control+KeyX'); await p.waitForTimeout(300);
  P = await pos();
  ok('PC: Ctrl+X cuts the group out', P.length === 4 && !P.includes('1000,-18,300') && /잘라 냈습니다/.test(await toastText(p)), J(P));
  await p.keyboard.press('Control+KeyV'); await p.waitForTimeout(300);
  P = await pos();
  ok('…and Ctrl+V puts it back in the same place', P.length === 7 && P.slice(-3).join('|') === '1000,-18,300|1010,0,310|1475,0,310', J(P));
  await undo(p); await undo(p);
  ok('…undo, undo: back to the copy, then back before the cut', (await pos()).length === 7, J(await pos()));
  await shot(p, 'pc-paste');
  await setParts(p, [BOX('L1', '선반', 0, 0, 0, 600, 300, 18), BOX('L2', '선반', 0, 0, 400, 600, 300, 18)], null);
  await p.evaluate(() => App.designUI.setPicks(['L1', 'L2'])); await p.waitForTimeout(200);
  await p.keyboard.press('Control+KeyC'); await p.waitForTimeout(200);
  await p.keyboard.press('Control+KeyV'); await p.waitForTimeout(300);
  const lo = await p.evaluate(() => App.design.current().parts.map((q) => q.gp || null));
  ok('PC: loose parts paste as loose parts (no group made), both picked', lo.length === 4 && lo.every((g) => !g) && (await picked(p)).length === 2, J(lo));

  ok('no page errors', !errors.length, errors.join('\n').slice(0, 1500));
  await browser.close();
  const fail = results.filter((r) => r.startsWith('FAIL')).length;
  console.log(`\n${results.length - fail}/${results.length} passed`);
  process.exit(fail ? 1 : 0);
})();
