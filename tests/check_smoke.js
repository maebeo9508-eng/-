// 전체 훑기: 예시 도면(인테리어·조감도·설계)을 하나씩 열어 그리기·집계·3D·설계도면(PDF 쪽)까지 오류 없이 도는지.
// 세세한 값은 보지 않고, 어느 모드든 열리고 그려지고 콘솔 오류가 없는지를 봄 (설계 모드의 세부는 check81과 단위 시험)
// 쓰는 법: (cd www && python3 -m http.server 8765 --bind 127.0.0.1 &)  →  node tests/check_smoke.js
const { chromium } = require('playwright');
const URL = process.env.HJDM_URL || 'http://127.0.0.1:8765/index.html';
const results = [];
const ok = (name, cond, extra = '') => { results.push(`${cond ? 'PASS' : 'FAIL'}  ${name} ${cond ? '' : extra}`); console.log(results[results.length - 1]); };
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const watch = (pg) => { pg.on('pageerror', (e) => errors.push(String(e.stack))); pg.on('console', (m) => { if (m.type() === 'error' && !/GL Driver|GPU stall|WebGL|Failed to load resource/.test(m.text())) errors.push(m.text()); }); };
  for (const [label, vp] of [['pc', { viewport: { width: 1280, height: 860 } }], ['phone', { viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }]]) {
    const c = await browser.newContext(vp);
    await c.addInitScript(() => { try { localStorage.setItem('hjdm.foldHint', '1'); } catch (e) { /* */ } });
    const p = await c.newPage(); watch(p);
    await p.goto(URL); await p.waitForTimeout(800);
    const tpls = await p.evaluate(() => App.projects.TEMPLATES.map((t) => [t.id, t.mode]));
    if (label === 'pc') ok('templates include the new art wall and shaped furniture examples', tpls.some((t) => t[0] === 'design-artwall') && tpls.some((t) => t[0] === 'design-shape') && tpls.length >= 14, JSON.stringify(tpls.map((t) => t[0])));
    for (const [id, mode] of label === 'pc' ? tpls : tpls.filter((t) => ['furnished', 'festival', 'design-artwall', 'design-shape', 'design-kitchen'].includes(t[0]))) {
      const before = errors.length;
      await p.evaluate(async (t) => { await App.projects.create(`훑기 ${t}`, t); }, id); await p.waitForTimeout(mode === 'design' ? 500 : 900);
      const st = await p.evaluate(() => ({ mode: App.modes.is('design') ? 'design' : App.modes.is('event') ? 'event' : 'interior', n: [...App.doc.all()].length, designs: App.design.all().length, w: App.plan.width, h: App.plan.height }));
      let extra = true;
      if (mode === 'design') {
        const d = await p.evaluate(() => App.design.all().map((el) => { const B = App.design.build(el); return el.kind === 'model' || (B.parts.length > 0 && App.design.bomRows(el).length > 3 && App.designOut.buildDxf(el).count > 0); }));
        extra = d.every(Boolean) && (st.designs > 0 || id === 'design-blank');
        if (st.designs) { const pages = await p.evaluate(() => App.designOut.pagesOf([App.design.current()]).length); extra = extra && pages >= 2; }
        for (const v of ['top', 'side', 'all', 'front']) { await p.evaluate((vv) => { App.designUI.setView(vv); App.plan.fitToContent(); }, v); await p.waitForTimeout(120); }
      } else {
        await p.evaluate(() => { const t = document.getElementById('tab-summary'); if (t) t.click(); }); await p.waitForTimeout(250);
        const sum = await p.evaluate(() => document.getElementById('pane-summary').textContent.length);
        await p.evaluate(() => { const t = document.getElementById('tab-props'); if (t) t.click(); });
        extra = sum > 50 || /blank/.test(id);
        if (!/blank/.test(id) && label === 'pc') { // 3D 열고 닫기
          await p.evaluate(() => { App.view3d.open(); }); await p.waitForTimeout(1200);
          const open = await p.evaluate(() => App.view3d.isOpen());
          await p.evaluate(() => { App.view3d.close(); }); await p.waitForTimeout(300);
          extra = extra && open;
        }
      }
      ok(`${label}: ${id} opens in ${mode} mode, draws, lists${mode === 'design' ? ', exports' : ' and shows 3D'}`, st.mode === mode && st.w > 100 && extra && errors.length === before, `${JSON.stringify(st)} ${errors.slice(before, before + 2).join(' | ')}`);
    }
    await c.close();
  }
  ok('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  const fail = results.filter((x) => x.startsWith('FAIL')).length;
  console.log(`${results.length - fail}/${results.length} passed`);
  process.exit(fail ? 1 : 0);
})();
