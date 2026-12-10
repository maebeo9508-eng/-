// 3.20 예시 그림: 잠그기 · 숨기기 · 내 부품 — PC(문짝 숨기면 속이 보임·위쪽 주황 단추, 잠근 뒤판은 눌러도 안 골라짐,
//   풀기·보이기 창, 3D에서도 빠짐, 내 부품에 저장 창, 내 부품 창 → 넣기, 이름 고치기·지우기, Ctrl+C·Ctrl+V),
//   휴대폰(더보기 → 숨김·잠금·부품 저장, 숨기기 고르는 창, 주황 단추는 그림과 개수만, ＋ 넣기 → 내 부품, 가져온 내 부품 창)
//   (cd www && python3 -m http.server 8765 --bind 127.0.0.1 &)  →  node tests/tools/make_examples320.js [결과 폴더]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.resolve(process.argv[2] || '.localtest/out/examples320');
const URL = process.env.HJDM_URL || 'http://127.0.0.1:8765/index.html';
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const open = async (vp, extra = {}) => { const c = await b.newContext({ viewport: vp, deviceScaleFactor: 2, ...extra }); await c.addInitScript(() => { try { localStorage.setItem('hjdm.foldHint', '1'); } catch (e) { /* */ } }); const p = await c.newPage(); p.on('pageerror', (e) => errs.push(String(e))); await p.goto(URL); await p.waitForTimeout(900); return p; };
  const noToast = (p) => p.evaluate(() => { document.querySelectorAll('#toast, #toolHint, .toast').forEach((t) => t.classList.remove('is-show')); });
  /** 부재를 통째로 넣고 고른 뒤 그 그림으로 (화면이 맞춰질 때까지 기다림) */
  const setup = async (p, list, pick, view) => { await p.evaluate(([L, s, v]) => { App.ui.pickTool('dselect'); App.designUI.select(null); App.designUI.setPickMode(false); const el = App.design.current(); App.doc.transact('예시', () => App.doc.update(el.id, { parts: L })); App.designUI.select(s); App.designUI.setView(v); App.plan.fitToContent(); }, [list, pick, view]); await p.waitForTimeout(1300); await noToast(p); };
  const scr = (p, u, v, vw = 'front') => p.evaluate(([U, V, W]) => { const el = App.design.current(), q = App.designDraw.paperOf(App.designDraw.layout(el), W, U, V), s = App.plan.view.toScreen(q.x, q.y), r = App.plan.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; }, [u, v, vw]);
  const quick = (p, dq, k) => p.evaluate(([d, kk]) => { const x = [...document.querySelectorAll(`#dsQuick [data-dq="${d}"]${kk ? `[data-k="${kk}"]` : ''}`)].find((e) => e.getBoundingClientRect().width > 0); if (x) x.click(); return !!x; }, [dq, k]);
  const openMore = async (p) => { const mb = p.locator('#dsQuick [data-dq="more"]'); if ((await mb.count()) && (await mb.isVisible()) && (await mb.getAttribute('aria-expanded')) !== 'true') await mb.click(); await p.waitForTimeout(300); };
  const dlg = (p, css) => p.evaluate((c) => { const x = document.querySelector(`#dialogBody ${c}`); if (x) x.click(); return !!x; }, css);
  const foot = async (p, id) => { await p.evaluate((i) => { const x = document.querySelector(`#dialogFoot [data-id="${i}"]`); if (x) x.click(); }, id); await p.waitForTimeout(450); };
  let n = 0;
  const num = () => String(++n).padStart(2, '0');
  const shot = (p, label) => p.screenshot({ path: path.join(OUT, `${num()}-${label}.png`) });
  const BX = (id, nm, x, y, z, w, d, h, m = 'ply18', more = {}) => ({ id, s: 'box', n: nm, m, user: true, x, y, z, w, d, h, ...more });
  // 수납장: 옆판·천판·지판·걸레받이·뒤판·선반 + 문짝 둘 + 안쪽 서랍 한 벌(묶음)
  const CARC = [BX('L', '옆판', 0, 0, 0, 18, 400, 900), BX('R', '옆판', 782, 0, 0, 18, 400, 900), BX('T', '천판', 18, 0, 882, 764, 400, 18), BX('B', '지판', 18, 0, 60, 764, 400, 18),
    BX('K', '걸레받이', 18, 20, 0, 764, 18, 60), BX('BK', '뒤판', 18, 382, 78, 764, 18, 804, 'mdf9'), BX('S1', '선반', 18, 0, 480, 764, 370, 18)];
  const DOORS = [BX('D1', '문짝', 0, -18, 60, 399, 18, 840, 'ply18'), BX('D2', '문짝', 401, -18, 60, 399, 18, 840, 'ply18')];
  const DRAWER = [BX('F', '서랍 앞판', 40, 10, 100, 720, 18, 200, 'ply18', { gp: 'gdrw' }), BX('A', '서랍 옆판', 48, 28, 110, 15, 340, 160, 'ply15', { gp: 'gdrw' }), BX('C', '서랍 옆판', 737, 28, 110, 15, 340, 160, 'ply15', { gp: 'gdrw' }),
    BX('E', '서랍 뒤판', 63, 353, 110, 674, 15, 160, 'ply15', { gp: 'gdrw' }), BX('G', '서랍 밑판', 63, 28, 104, 674, 325, 6, 'ply5', { gp: 'gdrw' })];
  const CAB = [...CARC, ...DRAWER, ...DOORS];
  // 내 부품으로 모아 둘 것: 선반과 받침, 테이블 다리 넷, 손잡이
  const SBK = [BX('SB', '선반', 0, 0, 180, 700, 250, 18, 'ply18', { gp: 'gsb' }), BX('K1', '받침', 60, 0, 0, 18, 200, 180, 'ply18', { gp: 'gsb' }), BX('K2', '받침', 622, 0, 0, 18, 200, 180, 'ply18', { gp: 'gsb' })];
  const LEGS = [BX('G1', '다리', 0, 0, 0, 60, 60, 720, 'wood60', { gp: 'glg' }), BX('G2', '다리', 1140, 0, 0, 60, 60, 720, 'wood60', { gp: 'glg' }), BX('G3', '다리', 0, 640, 0, 60, 60, 720, 'wood60', { gp: 'glg' }), BX('G4', '다리', 1140, 640, 0, 60, 60, 720, 'wood60', { gp: 'glg' }),
    BX('A1', '앞뒤 띠장', 60, 0, 620, 1080, 20, 100, 'wood60', { gp: 'glg' }), BX('A2', '앞뒤 띠장', 60, 680, 620, 1080, 20, 100, 'wood60', { gp: 'glg' })];
  const HANDLE = [BX('H1', '손잡이', 0, -30, 0, 160, 30, 24, 'al30')];
  /** 고른 것을 내 부품으로 저장 (창 → 이름 → 저장) */
  const saveMp = async (p, ids, name) => {
    await p.evaluate((I) => { if (I.length > 1) App.designUI.setPicks(I); else App.designUI.select(I[0]); }, ids); await p.waitForTimeout(250);
    await p.evaluate(() => { App.designUI.myParts.save(); }); await p.waitForTimeout(500);
    await p.evaluate((nm) => { const i = document.querySelector('#dsMpName'); if (i) i.value = nm; }, name);
    await foot(p, 'ok');
  };

  /* PC */
  const p = await open({ width: 1280, height: 820 });
  await p.evaluate(async () => { await App.modes.set('design', true); await App.projects.create('잠그기·내 부품', 'design-blank'); App.designUI.add('free', null, '수납장'); });
  await p.waitForTimeout(500);
  await setup(p, CAB, null, 'front');
  await p.evaluate(() => App.designUI.tapPart('D1')); await p.waitForTimeout(400); await noToast(p);
  await shot(p, '문짝을-고르면-편집-칸에-숨기기·이것만-보기·잠그기');
  await p.evaluate(() => App.designUI.setPicks(['D1', 'D2'])); await p.waitForTimeout(300);
  await p.keyboard.press('Control+Shift+KeyH'); await p.waitForTimeout(600);
  await shot(p, 'Ctrl+Shift+H-문짝을-숨기면-속이-보임-위쪽-주황-단추');
  await p.evaluate(() => App.designUI.tapPart('BK')); await p.waitForTimeout(300);
  await p.keyboard.press('Control+Shift+KeyL'); await p.waitForTimeout(500); await noToast(p);
  const bk = await scr(p, 400, 700);
  await p.mouse.click(bk.x, bk.y); await p.waitForTimeout(500);
  await shot(p, '뒤판을-잠그면-눌러도-안-골라지고-그-앞의-칸이-골라짐');
  await noToast(p);
  await p.click('#btnDsLocks'); await p.waitForTimeout(500);
  await shot(p, '주황-단추를-누르면-하나씩-풀기·보이기-모두-풀기');
  await foot(p, 'close');
  await p.evaluate(() => { App.designUI.select(null); App.designUI.setView('iso'); }); await p.waitForTimeout(1600); await noToast(p);
  await shot(p, '3D에서도-숨긴-문짝은-빠짐-PDF·부재표에는-그대로');
  await p.evaluate(() => { App.designUI.setView('front'); App.designUI.release('all'); }); await p.waitForTimeout(600); await noToast(p);
  // 내 부품: 서랍 한 벌 저장 창
  await p.evaluate(() => App.designUI.tapPart('F')); await p.waitForTimeout(300);
  await p.evaluate(() => { App.designUI.myParts.save(); }); await p.waitForTimeout(600);
  await p.evaluate(() => { const i = document.querySelector('#dsMpName'); if (i) i.value = '서랍 한 벌 (720)'; });
  await shot(p, '내-부품에-저장-그림과-이름');
  await foot(p, 'ok'); await noToast(p);
  // 더 모아 두기: 선반과 받침 · 테이블 다리 · 손잡이
  await p.evaluate(() => App.designUI.add('free', null, '모아 두기')); await p.waitForTimeout(500);
  await setup(p, [...SBK, ...LEGS.map((q) => ({ ...q, x: q.x + 1000 })), ...HANDLE.map((q) => ({ ...q, x: q.x + 2500 }))], null, 'front');
  await saveMp(p, ['SB'], '벽선반과 받침');
  await saveMp(p, ['G1'], '테이블 다리 (1200×700)');
  await saveMp(p, ['H1'], '손잡이 160');
  await noToast(p);
  // 새 설계: 빈 수납장에 내 부품 넣기
  await p.evaluate(() => App.designUI.add('free', null, '새 수납장')); await p.waitForTimeout(500);
  await setup(p, CARC, null, 'front');
  if (!(await quick(p, 'mp'))) await p.evaluate(() => { App.designUI.myParts.dialog(); });
  await p.waitForTimeout(800);
  await shot(p, '내-부품-창-그림을-누르면-지금-설계에-넣기');
  await p.evaluate(() => { const c = [...document.querySelectorAll('#dialogBody [data-mpi]')].find((x) => /서랍/.test(x.textContent)); if (c) c.click(); }); await p.waitForTimeout(900);
  await shot(p, '넣은-서랍-한-벌-오른쪽-빈-자리-바닥에-한-묶음');
  await noToast(p);
  if (!(await quick(p, 'mp'))) await p.evaluate(() => { App.designUI.myParts.dialog(); });
  await p.waitForTimeout(600);
  await dlg(p, '[data-mpt="edit"]'); await p.waitForTimeout(400);
  await shot(p, '이름-고치기·지우기-파일로-내보내기·가져오기');
  await foot(p, 'close');
  // Ctrl+C · Ctrl+V
  await p.keyboard.press('Control+KeyC'); await p.waitForTimeout(300);
  await p.keyboard.press('Control+KeyV'); await p.waitForTimeout(500);
  await p.evaluate(() => App.plan.fitToContent()); await p.waitForTimeout(900);
  await shot(p, 'Ctrl+C·Ctrl+V-같은-설계는-옆으로-비켜서-다른-설계는-같은-자리');
  const items = await p.evaluate(() => App.designUI.myParts.list());

  /* 휴대폰 */
  const m = await open({ width: 412, height: 890 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  await m.evaluate(async () => { await App.modes.set('design', true); await App.projects.create('폰 수납장', 'design-blank'); App.designUI.add('free', null, '수납장'); App.pointerTouch = true; }); await m.waitForTimeout(500);
  await setup(m, CAB, null, 'front');
  await m.evaluate(() => App.designUI.setPicks(['D1', 'D2'])); await m.waitForTimeout(400);
  await openMore(m); await noToast(m);
  await shot(m, '휴대폰-더보기-숨김·잠금·부품-저장');
  await quick(m, 'plh'); await m.waitForTimeout(500);
  await shot(m, '휴대폰-숨기기·이것만-보기·잠그기-고르는-창');
  await dlg(m, '[data-id2="hide"]'); await m.waitForTimeout(700);
  await shot(m, '휴대폰-문짝을-숨기면-위쪽-주황-단추는-그림과-개수만');
  await noToast(m);
  // PC에서 내보낸 내 부품 파일을 휴대폰에서 가져오기 (파일 고르기 대신 같은 내용을 바로 넣음)
  await m.evaluate((L) => { App.designUI.myParts.merge(JSON.stringify({ type: 'hjdm-myparts', v: 1, at: Date.now(), items: L })); }, items); await m.waitForTimeout(500); await noToast(m);
  await m.evaluate(() => App.designUI.select(null)); await m.waitForTimeout(300);
  await quick(m, 'add-open'); await m.waitForTimeout(400); await noToast(m);
  await shot(m, '휴대폰-넣기-줄에-내-부품');
  await quick(m, 'mp'); await m.waitForTimeout(800);
  await shot(m, '휴대폰-내-부품-창-PC에서-가져온-것');
  await b.close();
  console.log(`${fs.readdirSync(OUT).length} images → ${OUT}${errs.length ? `\nERRORS ${errs.slice(0, 3).join(' | ')}` : ''}`);
})();
