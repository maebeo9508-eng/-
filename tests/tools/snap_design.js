// 설계물 그림 찍기 (눈으로 모양 확인·예시 그림용).
//   node tests/tools/snap_design.js <결과 폴더> <종류> [규격 예시 번호|all] [front,top,side,all,3d …]
//   예) node tests/tools/snap_design.js .localtest/snap artwall all front,3d
// 서버: cd www && python3 -m http.server 8765 --bind 127.0.0.1
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.resolve(process.argv[2] || '.localtest/snap');
const KIND = process.argv[3] || 'artwall';
const WHICH = process.argv[4] || 'all';
const VIEWS = (process.argv[5] || 'front,3d').split(',');
const URL = process.env.HJDM_URL || 'http://127.0.0.1:8765/index.html';
const SCALE = Number(process.env.SNAP_SCALE || 1);
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: SCALE });
  const p = await c.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e.stack || e)));
  p.on('console', (m) => { if (m.type() === 'error' && !/GL Driver|GPU stall|WebGL/.test(m.text())) errs.push(m.text()); });
  await p.goto(URL); await p.waitForTimeout(700);
  await p.evaluate(async () => { await App.projects.create('그림', 'design-blank'); }); await p.waitForTimeout(500);
  const n = await p.evaluate((k) => (App.design.KINDS[k] ? App.design.KINDS[k].presets.length : -1), KIND);
  if (n < 0) { console.log('no such kind', KIND); process.exit(1); }
  const list = WHICH === 'all' ? Array.from({ length: n }, (_, i) => i) : WHICH === 'default' ? [-1] : WHICH.split(',').map(Number);
  for (const i of list) {
    const name = await p.evaluate(([k, idx]) => {
      App.design.all().forEach((e) => App.designUI.remove(e));
      const K = App.design.KINDS[k], pr = idx >= 0 ? K.presets[idx] : ['기본', {}];
      App.designUI.add(k, pr[1], pr[0].replace(/\s*\(.*$/, ''));
      return pr[0];
    }, [KIND, i]);
    const tag = `${KIND}-${i < 0 ? 'def' : i}`;
    for (const v of VIEWS) {
      if (v === '3d') {
        await p.evaluate(() => { App.designUI.open3d(); }); await p.waitForTimeout(900);
        const cv = await p.$('#ds3dCanvas');
        if (cv) await cv.screenshot({ path: path.join(OUT, `${tag}-3d.png`) });
        await p.evaluate(() => { const x = document.querySelector('#dialogFoot [data-id="close"]'); if (x) x.click(); }); await p.waitForTimeout(250);
      } else {
        await p.evaluate((vv) => { App.designUI.setView(vv); App.plan.fitToContent(); }, v); await p.waitForTimeout(350);
        await p.screenshot({ path: path.join(OUT, `${tag}-${v}.png`) });
      }
    }
    console.log(tag, name);
  }
  if (errs.length) console.log('ERRORS', errs.slice(0, 5).join('\n'));
  await b.close();
})();
