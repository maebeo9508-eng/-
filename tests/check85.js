// 3.14: 도면은 모드마다 따로 — 새 도면 창·목록·지우기가 지금 모드만 다룸, 예전에 한 도면에 섞인 설계·평면은 두 도면으로 나눔
//       (백업을 열 때도), 벽 → 아트월은 ‘… 설계’ 도면으로. 설계 속성은 비슷한 것끼리 묶은 서랍(머리에 지금 값 · 연 상태 기억 · 맨 위 3D 보기),
//       부재를 고르면 ‘편집’ → 그 부재만 고치는 칸(값으로 만든 부재는 해당 값, 직접 넣은 부재는 크기·자리·돌리기·모양),
//       입체(3D) 손잡이 모드: 크기(면 점·↕·↻) · 옮기기(X·Y·Z 화살표) · 돌리기(X·Y·Z 고리), 휴대폰 3D 단추
// 쓰는 법: (cd www && python3 -m http.server 8765 --bind 127.0.0.1 &)  →  node tests/check85.js [그림 폴더]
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
  const shot = (pg, name) => pg.screenshot({ path: path.join(OUT, `85-${name}.png`) });
  const foot = (pg, id) => pg.evaluate((i) => { const b = document.querySelector(`#dialogFoot [data-id="${i}"]`); if (b) b.click(); return !!b; }, id);
  const list = (pg) => pg.evaluate(() => App.projects.list().map((x) => ({ name: x.name, mode: x.mode, count: x.count, designs: x.designs || 0 })));
  const noToast = (pg) => pg.evaluate(() => { document.querySelectorAll('#toast, #toolHint').forEach((t) => t.classList.remove('is-show')); });
  const part = (pg, id) => pg.evaluate((i) => JSON.parse(JSON.stringify(App.design.current().parts.find((x) => x.id === i) || null)), id);
  const H3 = (pg) => pg.evaluate(() => { const r = document.getElementById('ds3dView').getBoundingClientRect(); return App.design3d.handles().map((h) => { const o = { kind: h.kind, k: h.k, x: Math.round(r.left + h.x), y: Math.round(r.top + h.y) }; if (h.poly) { const i = h.poly.findIndex((pt) => pt.t === h.t0), a = h.poly[i], b = h.poly[(i + 1) % h.poly.length], l = Math.hypot(b.x - a.x, b.y - a.y) || 1; o.tx = (b.x - a.x) / l; o.ty = (b.y - a.y) / l; } return o; }); }); // 고리는 점 자리의 접선(각도가 커지는 쪽)도
  const rect = (pg, sel) => pg.evaluate((s) => { const e = document.querySelector(s); if (!e || !e.offsetParent) return null; const r = e.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; }, sel);
  const SETUP = [
    { id: 'l', s: 'box', n: '옆판', m: 'ply18', x: 0, y: 0, z: 0, w: 18, d: 350, h: 1200 },
    { id: 'r', s: 'box', n: '옆판', m: 'ply18', x: 782, y: 0, z: 0, w: 18, d: 350, h: 1200 },
    { id: 't', s: 'box', n: '천판', m: 'ply18', x: 18, y: 0, z: 1182, w: 764, d: 350, h: 18 },
    { id: 'b', s: 'box', n: '지판', m: 'ply18', x: 18, y: 0, z: 0, w: 764, d: 350, h: 18 },
    { id: 'sh', s: 'box', n: '선반', m: 'ply18', x: 18, y: 0, z: 600, w: 764, d: 350, h: 18 },
  ];
  const freeDesign = (pg, name) => pg.evaluate(([nm, parts]) => { App.designUI.add('free', null, nm); App.ui.pickTool('dselect'); const el = App.design.current(); App.doc.transact('시험', () => App.doc.update(el.id, { parts })); App.designUI.select('sh'); App.designUI.setView('front'); App.plan.fitToContent(); }, [name, SETUP]);

  /* ══ 1) PC: 예전에 한 도면에 섞인 설계·평면 → 모드별 두 도면 ══ */
  const c = await browser.newContext({ viewport: { width: 1280, height: 860 } }), p = await c.newPage(); watch(p);
  await p.goto(URL); await p.waitForTimeout(800);
  await p.evaluate(async () => {
    await App.projects.create('섞인 집', 'room');
    App.current.mode = 'design'; // 3.13까지: 모드만 바꾸고 같은 도면에 설계를 넣었음
    App.designUI.add('cabinet', null, '옛 수납장');
    App.projects.saveNow();
    localStorage.removeItem('hjdm.modesplit'); localStorage.removeItem('hjdm.lastByMode');
  });
  await p.reload(); await p.waitForTimeout(1300);
  let L = await list(p);
  const dsg = L.find((x) => x.name === '섞인 집'), itr = L.find((x) => x.name === '섞인 집 (인테리어)');
  ok('an old drawing holding both a design and a plan is split into two drawings, one per mode', !!dsg && !!itr && dsg.mode === 'design' && itr.mode === 'interior' && dsg.designs === 1 && dsg.count === 0 && itr.designs === 0 && itr.count > 0, JSON.stringify(L));
  ok('the split is told once', /모드별 두 도면으로 나눴습니다/.test(await p.evaluate(() => document.getElementById('toast').textContent)) && (await p.evaluate(() => !!localStorage.getItem('hjdm.modesplit'))));
  await p.reload(); await p.waitForTimeout(1000);
  ok('reopening does not split again', (await list(p)).length === L.length);

  /* 모드를 바꾸면 그 모드의 도면이 열림 */
  const sw = await p.evaluate(async () => {
    const out = [];
    for (const m of ['interior', 'event', 'design', 'interior']) {
      await App.modes.set(m, true);
      out.push({ m, mode: App.modes.get(), name: App.projects.current.name, designs: [...App.doc.all()].filter((e) => e.type === 'design').length, walls: [...App.doc.all()].filter((e) => e.type === 'wall').length });
    }
    return out;
  });
  ok('interior mode opens the interior half (walls, no design)', sw[0].name === '섞인 집 (인테리어)' && sw[0].walls > 0 && sw[0].designs === 0, JSON.stringify(sw[0]));
  ok('event mode has no drawing yet, so a blank “행사장 1” is made', sw[1].mode === 'event' && /^행사장 \d+$/.test(sw[1].name) && sw[1].walls === 0 && sw[1].designs === 0, JSON.stringify(sw[1]));
  ok('design mode opens the design half (the cabinet only)', sw[2].name === '섞인 집' && sw[2].designs === 1 && sw[2].walls === 0, JSON.stringify(sw[2]));
  ok('going back to interior reopens the last interior drawing', sw[3].name === '섞인 집 (인테리어)', JSON.stringify(sw[3]));

  /* 새 도면 창: 지금 모드의 시작 모양만 */
  const TPL = await p.evaluate(() => App.projects.TEMPLATES.map((t) => [t.id, t.mode]));
  for (const m of ['interior', 'event', 'design']) {
    await p.evaluate(async (mm) => { await App.modes.set(mm, true); }, m); await p.waitForTimeout(200);
    await p.evaluate(() => { App.projects.newDialog(); }); await p.waitForTimeout(300);
    const d = await p.evaluate(() => ({ title: (document.getElementById('dialogTitle') || {}).textContent || '', tpls: [...document.querySelectorAll('#dialog [data-tpl]')].map((x) => x.dataset.tpl), seg: !!document.querySelector('#dialog [data-newmode]'), name: (document.querySelector('#d-pname') || {}).value || '' }));
    const want = TPL.filter((t) => t[1] === m).map((t) => t[0]);
    ok(`new drawing in ${m} mode lists only ${m} starting shapes, no mode switch inside`, d.tpls.length === want.length && d.tpls.every((t) => want.includes(t)) && !d.seg, JSON.stringify(d));
    ok(`its default name follows the mode (${m})`, { interior: /^현장 \d+$/, event: /^행사장 \d+$/, design: /^설계 \d+$/ }[m].test(d.name), d.name);
    if (m === 'design') await shot(p, 'new-design');
    await foot(p, 'cancel'); await p.waitForTimeout(200);
  }

  /* 도면 목록: 지금 모드만 + 다른 모드에 몇 개 있는지 */
  await p.evaluate(async () => { await App.modes.set('design', true); App.projects.listDialog(); }); await p.waitForTimeout(350);
  const ld = await p.evaluate(() => ({ title: (document.getElementById('dialogTitle') || {}).textContent || '', rows: [...document.querySelectorAll('#dialog .prj b')].map((x) => x.textContent), small: [...document.querySelectorAll('#dialog .prj small')].map((x) => x.textContent).join(' | '), others: (document.querySelector('#dialog .prj-others') || {}).textContent || '' }));
  ok('the design list shows only design drawings, counted by designs', /설계 도면 목록/.test(ld.title) && ld.rows.includes('섞인 집') && !ld.rows.includes('섞인 집 (인테리어)') && /설계물 1개/.test(ld.small), JSON.stringify(ld));
  ok('it says how many drawings the other modes have', /인테리어 \d+개/.test(ld.others) && /조감도 \d+개/.test(ld.others), ld.others);
  await shot(p, 'list-design');
  await foot(p, 'close'); await p.waitForTimeout(200);
  // 모드를 바꾸자마자 도면 목록을 열어도 전체 미리보기가 그려짐 (닫은 뒤 검은 칸으로 남던 것)
  const pvv = await p.evaluate(async () => {
    const box = document.getElementById('dsPreview'), v0 = +(box.dataset.ver || 0);
    await App.modes.set('interior', true);
    await App.modes.set('design', true);
    App.projects.listDialog();
    await new Promise((r) => setTimeout(r, 400));
    const v1 = +(box.dataset.ver || 0);
    document.querySelector('#dialogFoot [data-id="close"]').click();
    await new Promise((r) => setTimeout(r, 400));
    return { shown: !box.hidden, v0, v1, v2: +(box.dataset.ver || 0) };
  });
  ok('the whole-design preview is drawn after a mode switch even with the drawing list open', pvv.shown && pvv.v1 > pvv.v0 && pvv.v2 >= pvv.v1, JSON.stringify(pvv));

  /* 지우기: 지금 모드의 도면만 — 다른 모드는 그대로 */
  const del = await p.evaluate(async () => {
    const before = App.projects.list().map((x) => `${x.name}:${x.mode}`);
    await App.projects.remove(App.projects.current.id);
    return { before, after: App.projects.list().map((x) => `${x.name}:${x.mode}`), cur: App.projects.current.name, mode: App.modes.get() };
  });
  ok('deleting the open design drawing keeps the interior and event drawings', !del.after.includes('섞인 집:design') && del.after.includes('섞인 집 (인테리어):interior') && del.after.some((x) => /:event$/.test(x)), JSON.stringify(del));
  ok('…and stays in design mode with a blank design drawing', del.mode === 'design' && /^설계 \d+$/.test(del.cur), JSON.stringify(del));

  /* 백업: 섞인 백업을 열면 두 도면으로 */
  const imp = await p.evaluate(async () => {
    await App.modes.set('interior', true);
    const n0 = App.projects.list().length;
    const data = { kind: 'hyeonjang-domyeon', name: '백업 집', elements: JSON.parse(JSON.stringify([...App.doc.all()])), current: { mode: 'interior' } };
    await App.modes.set('design', true);
    App.designUI.add('table', null, '백업 테이블');
    data.elements.push(...JSON.parse(JSON.stringify([...App.doc.all()].filter((e) => e.type === 'design'))));
    const okk = await App.projects.importBackup({ text: async () => JSON.stringify(data) });
    await new Promise((r) => setTimeout(r, 300));
    return { okk, added: App.projects.list().length - n0, modes: App.projects.list().slice(0, 4).map((x) => `${x.name}:${x.mode}:${x.count}:${x.designs || 0}`), toast: document.getElementById('toast').textContent };
  });
  ok('opening a backup with both a design and a plan makes one drawing per mode', imp.okk !== false && imp.added >= 2 && /따로 넣었습니다/.test(imp.toast), JSON.stringify(imp));

  /* 벽 → 아트월: 인테리어 도면은 그대로, ‘… 설계’ 도면으로 */
  await p.evaluate(async () => { await App.modes.set('interior', true); await App.projects.create('거실', 'room'); }); await p.waitForTimeout(600);
  const wl = await p.evaluate(() => { const w = [...App.doc.all()].find((e) => e.type === 'wall'); App.selection.set([w.id]); return Math.round(Math.hypot(w.end.x - w.start.x, w.end.y - w.start.y)); });
  await p.waitForTimeout(300);
  await p.click('#pane-props [data-act="wall-art"]'); await p.waitForTimeout(900);
  const wa = await p.evaluate(() => ({ cur: App.projects.current.name, mode: App.modes.get(), kinds: App.design.all().map((e) => e.kind), list: App.projects.list().map((x) => `${x.name}:${x.mode}:${x.designs || 0}`) }));
  ok('“design as an art wall” opens the design drawing “거실 설계” with the art wall', wa.cur === '거실 설계' && wa.mode === 'design' && wa.kinds.includes('artwall') && wa.list.includes('거실:interior:0'), JSON.stringify(wa));
  await p.evaluate(() => App.ui.toast && document.getElementById('toast').classList.remove('is-show'));
  await p.click('#pane-props [data-act="ds-part-back"]').catch(() => {});
  ok('the art wall takes the wall’s length', await p.evaluate((w) => { const A = App.design.current(); return !!A && A.kind === 'artwall' && Math.abs(App.design.build(A).size.w - Math.max(600, w)) < 1; }, wl));

  /* ══ 2) PC: 설계 속성 — 서랍 ══ */
  await p.evaluate(async () => { await App.projects.create('서랍 시험', 'design-cabinet'); App.designUI.select(null); }); await p.waitForTimeout(900);
  const secs = await p.evaluate(() => [...document.querySelectorAll('#pane-props .ds-sec')].map((d) => ({ id: d.dataset.sec, open: d.open, t: d.querySelector('.ds-sec-t').textContent, sum: (d.querySelector('.ds-sec-sum') || {}).textContent || '', h: Math.round(d.querySelector('.ds-sec-head').getBoundingClientRect().height) })));
  const ids = secs.map((s) => s.id);
  ok('design properties are grouped drawers: size, build, material, detail, info, manage', ['size', 'build', 'mat', 'detail', 'info', 'manage'].every((k) => ids.includes(k)) && ids.indexOf('size') < ids.indexOf('build') && ids.indexOf('build') < ids.indexOf('mat'), JSON.stringify(ids));
  ok('only size and build start open; the rest are closed', secs.filter((s) => s.open).map((s) => s.id).sort().join() === 'build,size', JSON.stringify(secs.map((s) => [s.id, s.open])));
  ok('closed drawers show the current values in their head', secs.filter((s) => !s.open && s.id !== 'manage').every((s) => s.sum.trim().length > 0), JSON.stringify(secs.map((s) => [s.id, s.sum])));
  ok('drawer heads are finger sized', secs.every((s) => s.h >= 44), JSON.stringify(secs.map((s) => s.h)));
  const acts = await p.evaluate(() => { const a = document.querySelector('#pane-props .ds-acts'), b = a && a.querySelector('.ds-act-3d'), s = document.querySelector('#pane-props .ds-secs'); return { has: !!b, primary: !!b && b.classList.contains('btn-primary'), text: b ? b.textContent.trim() : '', above: !!a && !!s && a.getBoundingClientRect().bottom <= s.getBoundingClientRect().top + 1 }; });
  ok('“3D 보기” is a primary button at the top, above the drawers', acts.has && acts.primary && /3D 보기/.test(acts.text) && acts.above, JSON.stringify(acts));
  await shot(p, 'drawers');
  // 서랍을 열면 기억 — 다시 그려도 열려 있음
  await p.click('#pane-props .ds-sec[data-sec="mat"] > summary'); await p.waitForTimeout(200);
  ok('opening a drawer is remembered', await p.evaluate(() => JSON.parse(localStorage.getItem('hjdm.dsSec') || '{}').mat === true));
  await p.evaluate(() => { const els = App.design.all(); App.designUI.setCurrent(els[1].id); }); await p.waitForTimeout(250);
  await p.evaluate(() => { const els = App.design.all(); App.designUI.setCurrent(els[0].id); }); await p.waitForTimeout(250);
  ok('…and stays open after switching designs', await p.evaluate(() => document.querySelector('#pane-props .ds-sec[data-sec="mat"]').open));
  // 값을 바꾸면 닫힌 서랍 머리의 값도 바뀜
  const sum0 = await p.evaluate(() => document.querySelector('#pane-props [data-sum="size"]').textContent);
  await p.fill('#pane-props [data-p="W"]', '900'); await p.keyboard.press('Tab'); await p.waitForTimeout(300);
  const sum1 = await p.evaluate(() => document.querySelector('#pane-props [data-sum="size"]').textContent);
  ok('changing a value updates the drawer head summary', sum0 !== sum1 && /900/.test(sum1), JSON.stringify([sum0, sum1]));
  await p.click('#pane-props .ds-sec[data-sec="mat"] > summary'); await p.waitForTimeout(150);

  /* ══ 3) PC: 부재 ‘편집’ ══ */
  // 값으로 만든 부재 (문짝): 그 부재에 해당하는 값
  await p.evaluate(() => { const el = App.design.current(); App.designUI.select(App.design.build(el).parts.find((q) => /문/.test(q.n)).id); }); await p.waitForTimeout(400);
  const qe = await p.evaluate(() => { const b = document.querySelector('#dsQuick [data-dq="edit"]'); return b ? { text: b.textContent.replace(/\s+/g, ' ').trim(), w: Math.round(b.getBoundingClientRect().width) } : null; });
  ok('picking a part shows a “편집” button first in the bottom bar', !!qe && /^편집/.test(qe.text), JSON.stringify(qe));
  await p.click('#dsQuick [data-dq="edit"]'); await p.waitForTimeout(400);
  const gp = await p.evaluate(() => ({ part: !!document.querySelector('#pane-props .ds-props.is-part #dsPart'), back: !!document.querySelector('#dsPart [data-act="ds-part-back"]'), rel: !!document.querySelector('#dsPart .ds-sec[data-sec="g-rel"][open]'), fields: [...document.querySelectorAll('#dsPart .ds-sec[data-sec="g-rel"] [data-p]')].map((e) => e.dataset.p), explode: !!document.querySelector('#dsPart [data-act="ds-explode"]') }));
  ok('“편집” on a generated door shows the values that belong to it, open', gp.part && gp.back && gp.rel && gp.fields.length >= 2 && gp.explode, JSON.stringify(gp));
  await shot(p, 'edit-generated');
  await p.click('#dsPart [data-act="ds-part-back"]'); await p.waitForTimeout(300);
  ok('“‹ 설계 전체” goes back to the design page (nothing picked)', await p.evaluate(() => !App.designUI.selected() && !!document.querySelector('#pane-props .ds-secs') && !document.querySelector('#dsPart')));

  // 직접 넣은 부재: 크기 · 자리·옮기기 · 돌리기 · 모양 · 이름·자재
  await p.evaluate(async () => { await App.projects.create('편집 시험', 'design-blank'); }); await p.waitForTimeout(500);
  await freeDesign(p, '내 책장'); await p.waitForTimeout(400); await noToast(p);
  await p.click('#dsQuick [data-dq="edit"]'); await p.waitForTimeout(400);
  const up = await p.evaluate(() => ({ secs: [...document.querySelectorAll('#dsPart .ds-sec')].map((d) => `${d.dataset.sec}:${d.open ? 1 : 0}`), head: (document.querySelector('#dsPart .ds-ph') || {}).textContent || '', foot: [...document.querySelectorAll('#dsPart .ds-part-foot [data-act]')].map((b) => b.dataset.act) }));
  ok('“편집” on a free board: size and place open first, name·material closed', ['p-size:1', 'p-pos:1', 'p-base:0', 'p-rot:0', 'p-shape:0'].every((k) => up.secs.includes(k)) && up.secs[0].startsWith('p-base'), JSON.stringify(up.secs));
  ok('the edit page heads with the part’s name and size, copy and delete at the bottom', /선반/.test(up.head) && /764 × 350 × 18/.test(up.head) && up.foot.includes('ds-part-copy') && up.foot.includes('ds-part-del'), JSON.stringify(up));
  await shot(p, 'edit-free');
  await p.click('#dsPart [data-act="ds-part-nudge"][data-ax="0"][data-d="1"]'); await p.waitForTimeout(250);
  ok('“오른쪽 →” nudges the board one step (10 mm)', (await part(p, 'sh')).x === 28);
  await p.click('#dsPart [data-act="ds-part-step"]'); await p.waitForTimeout(150);
  const st = await p.evaluate(() => document.querySelector('#dsPart .ds-nudge-step').textContent.trim());
  await p.click('#dsPart [data-act="ds-part-nudge"][data-ax="2"][data-d="1"]'); await p.waitForTimeout(250);
  ok('the step button cycles (10 → 50 mm) and “위 ↑” uses it', st === '50mm' && (await part(p, 'sh')).z === 650, JSON.stringify([st, (await part(p, 'sh')).z]));
  await p.fill('#dsPart [data-part="w"]', '700'); await p.keyboard.press('Tab'); await p.waitForTimeout(300);
  ok('typing a size on the edit page changes the board', (await part(p, 'sh')).w === 700);
  await p.evaluate(() => { App.actions.undo(); App.actions.undo(); App.actions.undo(); }); await p.waitForTimeout(300);
  const back3 = await part(p, 'sh');
  ok('undo brings it back (size, height, place)', back3.x === 18 && back3.z === 600 && back3.w === 764, JSON.stringify(back3));

  /* ══ 4) PC: 입체(3D) 손잡이 모드 ══ */
  await p.evaluate(() => { App.designUI.select('sh'); App.designUI.setView('iso'); }); await p.waitForTimeout(1300); await noToast(p);
  const gz0 = await p.evaluate(() => ({ shown: !document.querySelector('.ds-gz').hidden, mode: App.design3d.gizmo(), btns: [...document.querySelectorAll('.ds-gz [data-gz]')].map((b) => `${b.dataset.gz}:${b.getAttribute('aria-checked')}`) }));
  ok('3D: picking a free board shows the size · move · turn buttons (size first)', gz0.shown && gz0.mode === 'size' && gz0.btns.join() === 'size:true,move:false,turn:false', JSON.stringify(gz0));
  let h3 = await H3(p);
  ok('3D size mode: face points, ↕ and ↻ as before', h3.some((h) => h.kind === 'face') && h3.some((h) => h.kind === 'lift') && h3.some((h) => h.kind === 'turn'), JSON.stringify(h3.map((h) => h.kind)));
  await p.click('.ds-gz [data-gz="move"]'); await p.waitForTimeout(400); await noToast(p);
  h3 = await H3(p);
  ok('3D move mode: X · Y · Z arrows (looking at an angle all three show)', h3.filter((h) => h.kind === 'axis').map((h) => h.k).sort().join() === '0,1,2' && h3.every((h) => h.kind === 'axis'), JSON.stringify(h3));
  const gzr = await rect(p, '.ds-gz');
  ok('3D: the arrow ends are not under the mode buttons', h3.every((h) => !(h.x > gzr.l - 6 && h.x < gzr.r + 6 && h.y > gzr.t - 6 && h.y < gzr.b + 6)), JSON.stringify([gzr, h3]));
  await shot(p, '3d-move');
  const drag = async (pg, a, b, steps = 8) => { await pg.mouse.move(a.x, a.y); await pg.mouse.down(); for (let i = 1; i <= steps; i++) { await pg.mouse.move(a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps); await pg.waitForTimeout(30); } await pg.waitForTimeout(100); await pg.mouse.up(); await pg.waitForTimeout(300); };
  const az = h3.find((h) => h.k === 2);
  await drag(p, az, { x: az.x, y: az.y - 60 });
  let q = await part(p, 'sh');
  ok('dragging the Z arrow up raises the board only (10 mm steps)', q.z > 650 && q.z % 10 === 0 && q.x === 18 && q.y === 0, JSON.stringify([q.x, q.y, q.z]));
  await p.evaluate(() => App.actions.undo()); await p.waitForTimeout(250);
  const ax = (await H3(p)).find((h) => h.kind === 'axis' && h.k === 0);
  await drag(p, ax, { x: ax.x + 40, y: ax.y + 25 });
  q = await part(p, 'sh');
  ok('dragging the X arrow moves it left–right only', q.x !== 18 && q.y === 0 && q.z === 600, JSON.stringify([q.x, q.y, q.z]));
  await p.evaluate(() => App.actions.undo()); await p.waitForTimeout(250);
  const ay = (await H3(p)).find((h) => h.kind === 'axis' && h.k === 1);
  await p.mouse.click(ay.x, ay.y); await p.waitForTimeout(400);
  const dly = await p.evaluate(() => (document.getElementById('dialogTitle') || {}).textContent || '');
  ok('tapping the Y arrow asks how far to move (앞뒤)', /앞뒤\(Y\)로 옮기기/.test(dly), dly);
  await p.fill('#dsNum', '-50'); await foot(p, 'ok'); await p.waitForTimeout(300);
  ok('…and moves it by that much', (await part(p, 'sh')).y === -50);
  await p.evaluate(() => App.actions.undo()); await p.waitForTimeout(250);

  await p.click('.ds-gz [data-gz="turn"]'); await p.waitForTimeout(400); await noToast(p);
  h3 = await H3(p);
  ok('3D turn mode: X · Y · Z rings', h3.filter((h) => h.kind === 'ring').map((h) => h.k).sort().join() === '0,1,2' && h3.every((h) => h.kind === 'ring'), JSON.stringify(h3));
  await shot(p, '3d-turn');
  const rz = h3.find((h) => h.k === 2), cen = await p.evaluate(() => { const qq = App.design.current().parts.find((x) => x.id === 'sh'); return App.design3d.screenOf([qq.x + qq.w / 2, qq.y + qq.d / 2, qq.z + qq.h / 2]); });
  const a0 = Math.atan2(rz.y - cen.y, rz.x - cen.x), rr = Math.hypot(rz.x - cen.x, rz.y - cen.y);
  await p.mouse.move(rz.x, rz.y); await p.mouse.down();
  for (let i = 1; i <= 10; i++) { const a = a0 + (i / 10) * 0.8; await p.mouse.move(cen.x + rr * Math.cos(a), cen.y + rr * Math.sin(a)); await p.waitForTimeout(30); }
  await p.waitForTimeout(100);
  const lab = await p.evaluate(() => App.design3d.handles().length);
  await shot(p, '3d-turning');
  await p.mouse.up(); await p.waitForTimeout(300);
  q = await part(p, 'sh');
  ok('dragging along the Z ring turns the board as seen from above (only that ring shows while turning)', q.ra === 'z' && Math.abs(q.rd) >= 15 && q.w === 764 && lab >= 1, JSON.stringify([q.ra, q.rd, q.w, lab]));
  await p.evaluate(() => App.actions.undo()); await p.waitForTimeout(300);
  const rx = (await H3(p)).find((h) => h.kind === 'ring' && h.k === 0);
  await p.mouse.move(rx.x, rx.y); await p.mouse.down();
  for (let i = 1; i <= 10; i++) { await p.mouse.move(rx.x + rx.tx * i * 5, rx.y + rx.ty * i * 5); await p.waitForTimeout(30); } // 고리를 따라
  await p.mouse.up(); await p.waitForTimeout(300);
  q = await part(p, 'sh');
  ok('dragging the X ring tips the board the other way (a turn no 2D view gives in one go)', (q.ra === 'x' && Math.abs(q.rd) >= 5) || Array.isArray(q.rm), JSON.stringify([q.ra, q.rd, q.rm]));
  await p.evaluate(() => App.actions.undo()); await p.waitForTimeout(300);
  const ry = (await H3(p)).find((h) => h.kind === 'ring' && h.k === 1);
  await p.mouse.click(ry.x, ry.y); await p.waitForTimeout(450);
  const dlr = await p.evaluate(() => ({ t: (document.getElementById('dialogTitle') || {}).textContent || '', ax: (document.querySelector('#dialogBody [data-seg="dsTiltAx"] [aria-pressed="true"], #dialogBody [aria-checked="true"]') || {}).textContent || '' }));
  ok('tapping the Y ring’s dot opens the rotate dialog set to “정면에서”', /돌리기/.test(dlr.t) && /정면에서/.test(dlr.ax), JSON.stringify(dlr));
  await foot(p, 'cancel'); await p.waitForTimeout(200);
  await p.evaluate(() => { App.designUI.select(null); }); await p.waitForTimeout(300);
  ok('3D: with nothing picked the mode buttons hide', await p.evaluate(() => document.querySelector('.ds-gz').hidden));
  await p.evaluate(() => { App.designUI.select('sh'); }); await p.waitForTimeout(300);
  ok('3D: the mode stays as chosen while working', await p.evaluate(() => App.design3d.gizmo() === 'turn' && !document.querySelector('.ds-gz').hidden));
  await p.evaluate(() => { App.design3d.gizmo('size'); App.designUI.setView('front'); }); await p.waitForTimeout(300);

  /* ══ 5) 휴대폰 ══ */
  const mc = await browser.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await mc.addInitScript(() => { try { localStorage.setItem('hjdm.foldHint', '1'); } catch (e) { /* */ } });
  const m = await mc.newPage(); watch(m);
  await m.goto(URL); await m.waitForTimeout(800);
  await m.evaluate(async () => { await App.projects.create('폰 설계', 'design-cabinet'); App.designUI.select(null); }); await m.waitForTimeout(900); await noToast(m);
  const f3 = await rect(m, '#btn3d'), fa = await rect(m, '.ds-quick .ds-q-main .btn'), ff = await rect(m, '#btnFit');
  ok('phone: the 3D button is on screen in design mode, apart from ＋ 넣기 and 화면 맞춤', !!f3 && !!fa && !!ff && f3.l >= fa.r && f3.r <= ff.l && f3.h >= 40 && f3.r <= 360, JSON.stringify([f3, fa, ff]));
  await shot(m, 'phone-design');
  await m.evaluate(() => document.getElementById('btn3d').click()); await m.waitForTimeout(700);
  ok('phone: the 3D button opens the big 3D view', await m.evaluate(() => !document.getElementById('dialog').hidden && !!document.getElementById('ds3dCanvas')));
  await foot(m, 'close'); await m.waitForTimeout(300);
  await m.evaluate(() => { document.querySelector('#dialogFoot button') && !document.getElementById('dialog').hidden && document.querySelector('#dialogFoot button').click(); }); await m.waitForTimeout(200);
  // 속성 서랍 (휴대폰 서랍 칸)
  await m.evaluate(() => { App.ui.sheet && App.ui.sheet.open ? App.ui.sheet.open('props') : document.getElementById('tab-props').click(); }); await m.waitForTimeout(500);
  const ms = await m.evaluate(() => [...document.querySelectorAll('#pane-props .ds-sec')].map((d) => { const r = d.getBoundingClientRect(), h = d.querySelector('.ds-sec-head').getBoundingClientRect(); return { id: d.dataset.sec, l: Math.round(r.left), r: Math.round(r.right), hh: Math.round(h.height) }; }));
  ok('phone: drawers fit the width with finger-sized heads', ms.length >= 5 && ms.every((x) => x.l >= 0 && x.r <= 360 && x.hh >= 44), JSON.stringify(ms));
  await shot(m, 'phone-drawers');
  // 부재를 고르고 ‘편집’ (서랍을 닫고)
  await m.evaluate(async () => { App.ui.sheet.collapse(); await App.projects.create('폰 편집', 'design-blank'); }); await m.waitForTimeout(500);
  await freeDesign(m, '폰 책장'); await m.waitForTimeout(500); await noToast(m);
  const me = await rect(m, '#dsQuick [data-dq="edit"]');
  ok('phone: the “편집” button is in the bottom bar, finger sized', !!me && me.h >= 40 && me.r <= 360, JSON.stringify(me));
  const mt = await m.evaluate(() => { const b = document.querySelector('#dsQuick [data-dq="edit"]'), bb = b.querySelector('b'), vis = [...b.querySelectorAll('small')].filter((x) => getComputedStyle(x).display !== 'none').map((x) => x.textContent), row = b.closest('.ds-q-row'); return { b: bb.innerText.trim(), cut: bb.scrollWidth > bb.clientWidth + 1, small: vis, over: row.scrollWidth > row.clientWidth + 1 }; });
  ok('phone: the word “편집” shows in full, with the part’s name under it (no cut-off row)', mt.b === '편집' && !mt.cut && mt.small.join() === '선반' && !mt.over, JSON.stringify(mt));
  await m.tap('#dsQuick [data-dq="edit"]'); await m.waitForTimeout(700);
  const mp = await m.evaluate(() => { const b = document.querySelector('#dsPart [data-act="ds-part-back"]'), s = document.querySelector('#dsPart .ds-sec[data-sec="p-size"]'); const r = b ? b.getBoundingClientRect() : null; return { back: !!r && r.top >= 0 && r.bottom <= innerHeight, size: !!s && s.open, w: document.documentElement.scrollWidth }; });
  ok('phone: “편집” opens the part page in the drawer (back button visible, size open)', mp.back && mp.size && mp.w <= 361, JSON.stringify(mp));
  await shot(m, 'phone-edit');
  await m.evaluate(() => App.ui.sheet.collapse()); await m.waitForTimeout(400);
  // 3D 손잡이 모드
  await m.evaluate(() => { App.designUI.select('sh'); App.designUI.setView('iso'); }); await m.waitForTimeout(1400); await noToast(m);
  const mg = await m.evaluate(() => { const g = document.querySelector('.ds-gz'); return { shown: !g.hidden, btn: [...g.querySelectorAll('.btn')].map((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }), r: Math.round(g.getBoundingClientRect().right) }; });
  ok('phone 3D: the mode buttons are narrow but finger sized', mg.shown && mg.btn.length === 3 && mg.btn.every(([w, h]) => w >= 44 && h >= 44) && mg.r <= 64, JSON.stringify(mg));
  await m.tap('.ds-gz [data-gz="turn"]'); await m.waitForTimeout(500); await noToast(m);
  const mh = await H3(m), mgr = await rect(m, '.ds-gz');
  ok('phone 3D: ring dots are on screen and not under the mode buttons', mh.length >= 2 && mh.every((h) => h.x > 8 && h.x < 352 && h.y > 60 && h.y < 740 && !(h.x > mgr.l - 6 && h.x < mgr.r + 6 && h.y > mgr.t - 6 && h.y < mgr.b + 6)), JSON.stringify([mgr, mh]));
  await shot(m, 'phone-3d-turn');
  await m.tap('.ds-gz [data-gz="move"]'); await m.waitForTimeout(500); await noToast(m);
  const mz = (await H3(m)).find((h) => h.kind === 'axis' && h.k === 2);
  await m.evaluate(([x, y]) => { // 손가락으로 Z 화살표 끝을 위로 끌기
    const box = document.getElementById('ds3dView'), mk = (t, X, Y) => new PointerEvent(t, { pointerId: 7, pointerType: 'touch', clientX: X, clientY: Y, bubbles: true, isPrimary: true, button: 0 });
    box.dispatchEvent(mk('pointerdown', x, y)); for (let i = 1; i <= 8; i++) box.dispatchEvent(mk('pointermove', x, y - i * 8)); box.dispatchEvent(mk('pointerup', x, y - 64));
  }, [mz.x, mz.y]);
  await m.waitForTimeout(400);
  ok('phone 3D: dragging the Z arrow with a finger raises the board', (await part(m, 'sh')).z > 600, JSON.stringify(await part(m, 'sh')));
  await shot(m, 'phone-3d-move');

  ok('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  const fail = results.filter((x) => x.startsWith('FAIL')).length;
  console.log(`check85: ${results.length - fail}/${results.length} passed`);
  process.exit(fail ? 1 : 0);
})();
