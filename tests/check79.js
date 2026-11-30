// 3.9: AI 연결(선택) — 자기 Claude API 키로 평면도 그림을 읽어 벽·문·창문·방을 만듦.
//      실제 SDK 묶음(lib/anthropic)을 페이지에서 쓰고, api.anthropic.com 요청만 가로채 정해 둔 답을 돌려줌 (키·요금 없이 요청 모양·흐름·오류 처리 확인)
const { chromium } = require('playwright');
require('./legacybars');
const OUT = process.argv[2] || 'shots';
const URL = process.env.HJDM_URL || 'http://127.0.0.1:8765/index.html';
const results = [];
const ok = (name, cond, extra = '') => { results.push(`${cond ? 'PASS' : 'FAIL'}  ${name} ${cond ? '' : extra}`); console.log(results[results.length - 1]); };
const KEY = 'sk-ant-api03-TESTKEY-abcdefghijklmnopqrstuvwxyz-0123456789';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-expose-headers': '*' };
// 보낸 그림(830×630: 800×600 그림 + 눈금자 30) 위의 평면도: 바깥 500×300px(= 10 × 6 m), 가운데 세로벽, 문 1, 창 1. 일부러 몇 픽셀씩 어긋나고 윗벽은 창 자리에서 끊어 적음
const PLAN = {
  is_floor_plan: true, note: '',
  dimensions: [{ x1: 130, y1: 100, x2: 630, y2: 100, mm: 10000 }, { x1: 100, y1: 130, x2: 100, y2: 430, mm: 6000 }, { x1: 130, y1: 460, x2: 380, y2: 460, mm: 5020 }, { x1: 380, y1: 460, x2: 630, y2: 460, mm: 9000 }],
  walls: [
    { x1: 131, y1: 129, x2: 205, y2: 131, thick: 10, outer: true }, { x1: 281, y1: 130, x2: 628, y2: 132, thick: 10, outer: true }, // 윗벽 (창 자리에서 끊김)
    { x1: 632, y1: 127, x2: 629, y2: 433, thick: 10, outer: true }, { x1: 633, y1: 429, x2: 127, y2: 431, thick: 10, outer: true }, { x1: 129, y1: 434, x2: 131, y2: 126, thick: 10, outer: true },
    { x1: 381, y1: 135, x2: 379, y2: 424, thick: 6, outer: false }, // 안쪽 세로벽 (위아래가 조금 모자람)
  ],
  doors: [{ x1: 380, y1: 255, x2: 380, y2: 300, ax: 410, ay: 270, kind: 'swing' }],
  windows: [{ x1: 205, y1: 130, x2: 281, y2: 130 }],
  rooms: [{ name: '거실', x: 250, y: 280 }, { name: '방', x: 500, y: 280 }],
};
const sse = (obj, stop = 'end_turn') => {
  const ev = (type, data) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
  return ev('message_start', { message: { id: 'msg_test', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 2100, output_tokens: 1 } } })
    + ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } })
    + ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: typeof obj === 'string' ? obj : JSON.stringify(obj) } })
    + ev('content_block_stop', { index: 0 })
    + ev('message_delta', { delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 640 } })
    + ev('message_stop', {});
};
// 키가 실린 머리글: SDK 판에 따라 x-api-key 또는 Authorization: Bearer
const keyOf = (c) => c.headers['x-api-key'] || String(c.headers.authorization || '').replace(/^Bearer /, '');
const apiError = (status, type, message) => ({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify({ type: 'error', error: { type, message }, request_id: 'req_test' }) });

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(String(e.stack)));
  p.on('console', (m) => { if (m.type() === 'error' && !/GL Driver|GPU stall|WebGL|Failed to load resource|net::ERR/.test(m.text())) errors.push(m.text()); });
  // api.anthropic.com: 시험마다 바꿔 끼우는 처리기
  const calls = [];
  let handler = null;
  await ctx.route('https://api.anthropic.com/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    let body = null; try { body = req.postDataJSON(); } catch (_) { /* GET */ }
    const call = { method: req.method(), url: req.url(), headers: req.headers(), body };
    calls.push(call);
    const res = handler ? await handler(call) : apiError(500, 'api_error', 'no handler');
    if (res === 'abort') return route.abort('internetdisconnected');
    return route.fulfill(res);
  });
  const streamOk = (obj, stop) => ({ status: 200, headers: { ...CORS, 'content-type': 'text/event-stream' }, body: sse(obj, stop) });
  await p.goto(URL); await p.waitForTimeout(700);
  await p.evaluate(async () => { await App.projects.create('원래 도면', 'room'); }); await p.waitForTimeout(500);
  const dlg = () => p.evaluate(() => (document.getElementById('dialog').hidden ? null : { title: document.getElementById('dialogTitle').textContent, text: document.getElementById('dialogBody').textContent.replace(/\s+/g, ' ').trim(), ids: [...document.querySelectorAll('#dialogFoot [data-id]')].map((b) => b.dataset.id).join() }));
  const press = async (id) => { await p.click(`#dialogFoot [data-id="${id}"]`); await p.waitForTimeout(250); };
  const waitDlg = async (re, ms = 8000) => { const t0 = Date.now(); for (;;) { const d = await dlg(); if (d && re.test(d.title)) return d; if (Date.now() - t0 > ms) return d; await p.waitForTimeout(80); } };
  // 시험 그림 파일 (800×600 흰 바탕에 네모)을 페이지 안에서 만들어 importPlan에 넘김
  const startImport = () => p.evaluate(() => { const cv = document.createElement('canvas'); cv.width = 800; cv.height = 600; const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, 800, 600); c.strokeStyle = '#000'; c.lineWidth = 8; c.strokeRect(100, 100, 500, 300);
    return new Promise((res) => cv.toBlob((b) => { window.__ai = App.ai.importPlan(new File([b], '우리집 평면도.png', { type: 'image/png' })).then((r) => { window.__aiDone = r; return r; }); res(true); }, 'image/png')); });

  /* ══ 1) 다듬기 (화면 없이): 직각 맞춤 · 끝점 붙이기 · 끊긴 벽 합치기 · 축척 ══ */
  {
    const n = await p.evaluate((raw) => { const n = App.aiPlan.normalize(raw, { width: 830, height: 630 }); return { ok: n.ok, scale: n.scale, walls: n.walls, doors: n.doors, windows: n.windows, rooms: n.rooms, counts: n.counts, origin: n.origin }; }, PLAN);
    const key = (w) => [w.a.x, w.a.y, w.b.x, w.b.y].join();
    ok('walls: 6 crooked pieces become 5 straight walls (the split top wall is joined across the window)', n.ok && n.walls.length === 5, JSON.stringify(n.walls.map(key)));
    const pts = n.walls.flatMap((w) => [w.a, w.b]), xs = [...new Set(pts.map((q) => q.x))].sort((a, b) => a - b), ys = [...new Set(pts.map((q) => q.y))].sort((a, b) => a - b);
    ok('all walls are axis aligned and share exact corner coordinates', n.walls.every((w) => w.a.x === w.b.x || w.a.y === w.b.y) && xs.length === 3 && ys.length === 2, JSON.stringify({ xs, ys }));
    ok('scale from the dimension texts ignores the wrong one (median, within 10%): 20 mm per pixel', n.scale.source === 'dimension' && Math.abs(n.scale.mmPerPx - 20) < 0.3 && n.scale.n === 3 && n.scale.of === 4, JSON.stringify(n.scale));
    ok('size in mm: 10 m × 6 m with the inner wall at 5 m (within 60 mm)', Math.abs(xs[2] - 10000) <= 60 && Math.abs(ys[1] - 6000) <= 60 && Math.abs(xs[1] - 5000) <= 60, JSON.stringify({ xs, ys }));
    const inner = n.walls.findIndex((w) => w.a.x === xs[1] && w.b.x === xs[1]), d = n.doors[0], wi = n.windows[0];
    ok('inner wall was stretched to meet the top and bottom walls', inner >= 0 && n.walls[inner].a.y === ys[0] && n.walls[inner].b.y === ys[1]);
    ok('door sits on the inner wall: 900 wide, hinge at the upper jamb, opening to the right', n.doors.length === 1 && d.wall === inner && d.width === 900 && d.hinge === 'start' && d.side === -1 && Math.abs(d.t - 0.49) < 0.04, JSON.stringify(d));
    ok('window sits on the top wall, about 1,500 wide', n.windows.length === 1 && n.walls[wi.wall].a.y === ys[0] && n.walls[wi.wall].b.y === ys[0] && Math.abs(wi.width - 1500) <= 50, JSON.stringify(wi));
    const s = await p.evaluate((raw) => { const N = (r, o) => { const n = App.aiPlan.normalize(r, { width: 830, height: 630, ...o }); return n.scale ? { src: n.scale.source, v: Math.round(n.scale.mmPerPx * 100) / 100 } : null; };
      const noDim = { ...raw, dimensions: [] }, noDoor = { ...noDim, doors: [] };
      return { user: N(raw, { knownWidthMm: 8000 }), door: N(noDim), none: N(noDoor), empty: App.aiPlan.normalize({ walls: [] }).ok, notPlan: App.aiPlan.normalize({ is_floor_plan: false, walls: [] }).isPlan, junk: App.aiPlan.normalize({ walls: [{ x1: 'a' }, null, { x1: 1, y1: 1, x2: 2, y2: 2, thick: 1, outer: false }] }).ok }; }, PLAN);
    ok('scale: a width the user gives wins; without dimensions a door (900) is used; with neither it is left open', s.user.src === 'user' && Math.abs(s.user.v - 8000 / 510) < 0.5 && s.door.src === 'door' && s.door.v === 20 && s.none === null, JSON.stringify(s));
    ok('empty, non-plan and broken answers are rejected without errors', s.empty === false && s.notPlan === false && s.junk === false, JSON.stringify(s));
  }

  /* ══ 2) 연결: 키는 이 기기에만, 확인은 요금 없는 모델 조회로 ══ */
  {
    await p.click('#btnSettings'); await p.waitForTimeout(300);
    const st = await p.evaluate(() => ({ text: document.getElementById('setAiState').textContent, btn: document.querySelector('[data-act="ai"]').textContent, info: document.getElementById('settingsBody').textContent.includes('AI 연결을 켜서 평면도를 읽을 때만') }));
    ok('settings has an AI section, not connected by default (no internet use)', /연결하지 않음/.test(st.text) && st.btn === 'AI 연결하기' && st.info, JSON.stringify(st));
    await p.click('[data-act="ai"]'); await p.waitForTimeout(300);
    let d = await dlg();
    ok('connect dialog explains key, cost and what is sent', d && /AI 연결/.test(d.title) && /이 기기에만/.test(d.text) && /내 AI 계정/.test(d.text) && /platform\.claude\.com\/settings\/keys/.test(d.text) && d.ids === 'cancel,save', JSON.stringify(d));
    ok('the SDK bundle is not loaded until it is needed', (await p.evaluate(() => typeof window.AnthropicSDK)) === 'undefined');
    // 틀린 키
    handler = async () => apiError(401, 'authentication_error', 'invalid x-api-key');
    await p.fill('#aiKey', 'sk-ant-wrong'); await press('save');
    d = await waitDlg(/연결하지 못했습니다/);
    ok('a wrong key is refused with a plain message and nothing is stored', d && /AI 키가 맞지 않습니다/.test(d.text) && (await p.evaluate(() => localStorage.getItem('hjdm.ai'))) === null, JSON.stringify(d));
    const c0 = calls[calls.length - 1];
    ok('the check asks only for the model (no generation, no cost) with the browser header', c0.method === 'GET' && /\/v1\/models\/claude-opus-5-5/.test(c0.url) && keyOf(c0) === 'sk-ant-wrong' && c0.headers['anthropic-dangerous-direct-browser-access'] === 'true', JSON.stringify({ m: c0.method, u: c0.url }));
    await press('ok');
    d = await waitDlg(/AI 연결/);
    // 맞는 키 + 모델 바꾸기
    handler = async (c) => ({ status: 200, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify({ id: c.url.split('/').pop().split('?')[0], type: 'model', display_name: 'x', created_at: '2026-01-01T00:00:00Z' }) });
    await p.fill('#aiKey', KEY); await p.selectOption('#aiModel', 'claude-sonnet-5-5'); await press('save');
    await p.waitForTimeout(700);
    const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('hjdm.ai') || 'null'));
    ok('a good key is saved on this device with the chosen model', saved && saved.key === KEY && saved.model === 'claude-sonnet-5-5' && /claude-sonnet-5-5/.test(calls[calls.length - 1].url), JSON.stringify(saved && { m: saved.model }));
    const st2 = await p.evaluate(() => ({ text: document.getElementById('setAiState').textContent, btn: document.querySelector('[data-act="ai"]').textContent }));
    ok('settings shows it connected with the key masked', /연결됨/.test(st2.text) && !st2.text.includes(KEY.slice(12, 30)) && /Sonnet 5\.5/.test(st2.text) && /바꾸기/.test(st2.btn), JSON.stringify(st2));
    await p.evaluate(() => { const o = JSON.parse(localStorage.getItem('hjdm.ai')); o.model = 'claude-opus-5-5'; localStorage.setItem('hjdm.ai', JSON.stringify(o)); App.settingsUI.close(); });
    await p.evaluate(() => App.projects.flush && App.projects.flush()); await p.waitForTimeout(300);
    const leak = await p.evaluate((k) => Object.keys(localStorage).filter((n) => n !== 'hjdm.ai' && String(localStorage.getItem(n)).includes(k)), KEY);
    ok('the key is nowhere else in storage (not in settings or drawings)', leak.length === 0 && !(await p.evaluate((k) => JSON.stringify(App.settings).includes(k), KEY)), JSON.stringify(leak));
  }

  /* ══ 3) 읽기: 요청 모양, 결과 창, 새 도면 + 밑그림 ══ */
  {
    handler = async () => streamOk(PLAN);
    const before = calls.length;
    await startImport();
    let d = await waitDlg(/AI로 평면도 읽기/);
    ok('import asks before sending: shows the picture, optional width, wall kind and the cost note', d && /전체 가로 길이/.test(d.text) && /기존 벽/.test(d.text) && /요금이 청구됩니다/.test(d.text) && /Claude Opus 5\.5/.test(d.text) && calls.length === before && (await p.evaluate(() => !!document.querySelector('#dialogBody .ai-thumb'))), JSON.stringify(d));
    await press('ok');
    d = await waitDlg(/읽은 결과/);
    const c = calls[calls.length - 1], b = c.body || {};
    ok('one streaming request to the Messages API with the key', calls.length === before + 1 && c.method === 'POST' && /\/v1\/messages/.test(c.url) && keyOf(c) === KEY && b.stream === true, JSON.stringify({ u: c.url, n: calls.length - before }));
    ok('model claude-opus-5-5, effort high, no thinking budget or sampling params', b.model === 'claude-opus-5-5' && b.output_config && b.output_config.effort === 'high' && !('thinking' in b) && !('temperature' in b) && !('top_p' in b) && b.max_tokens === 32000, JSON.stringify({ model: b.model, oc: b.output_config && b.output_config.effort, mt: b.max_tokens }));
    ok('structured output: JSON schema with the plan fields', b.output_config.format && b.output_config.format.type === 'json_schema' && ['walls', 'doors', 'windows', 'rooms', 'dimensions'].every((k) => b.output_config.format.schema.properties[k]) && b.output_config.format.schema.additionalProperties === false);
    ok('refusal fallback is on by default (beta header + fallbacks: default)', b.fallbacks === 'default' && /server-side-fallback-2026-07-01/.test(c.headers['anthropic-beta'] || ''), JSON.stringify({ f: b.fallbacks, beta: c.headers['anthropic-beta'] }));
    const content = (b.messages && b.messages[0] && b.messages[0].content) || [];
    ok('message: the picture (JPEG base64) first, then the instructions with its pixel size and the ruler', content.length === 2 && content[0].type === 'image' && content[0].source.type === 'base64' && content[0].source.media_type === 'image/jpeg' && content[0].source.data.length > 2000 && content[1].type === 'text' && /830 x 630 pixels/.test(content[1].text) && /ruler/.test(content[1].text), JSON.stringify({ t: content.map((x) => x.type) }));
    ok('result dialog: counts, size, how the scale was found and the usage', d && /벽 5 · 문 1 · 창문 1 · 방 이름 2/.test(d.text) && /치수 글자 3개/.test(d.text) && /입력 2,100 · 출력 640 토큰/.test(d.text) && d.ids === 'cancel,ok', JSON.stringify(d));
    await p.screenshot({ path: `${OUT}/79-ai-result.png` });
    await press('ok'); await p.waitForTimeout(1200);
    const made = await p.evaluate(() => { const els = [...App.doc.all()], w = els.filter((e) => e.type === 'wall'), u = els.find((e) => e.type === 'underlay'), d = u && App.underlay.data(u);
      const bx = w.length ? { minX: Math.min(...w.flatMap((x) => [x.start.x, x.end.x])), maxX: Math.max(...w.flatMap((x) => [x.start.x, x.end.x])), minY: Math.min(...w.flatMap((x) => [x.start.y, x.end.y])), maxY: Math.max(...w.flatMap((x) => [x.start.y, x.end.y])) } : null;
      return { name: App.projects.current.name, mode: App.modes.get(), walls: w.length, phase: [...new Set(w.map((x) => x.phase))].join(), type: [...new Set(w.map((x) => (App.doc.get(x.typeId) || {}).name))].join(), doors: els.filter((e) => e.type === 'door').map((x) => `${x.width}/${x.hinge}/${x.side}/${x.kind}`).join(), windows: els.filter((e) => e.type === 'window').length, rooms: els.filter((e) => e.type === 'room').map((r) => `${r.name}:${Math.round(App.model.TYPES.room.floorArea(r) / 1e5) / 10}`).sort().join(), bx, u: u && d ? { x: Math.round(u.x), y: Math.round(u.y), w: Math.round(d.width), op: u.opacity, locked: u.locked } : null, done: window.__aiDone && { walls: window.__aiDone.walls, rooms: window.__aiDone.rooms } }; });
    ok('a new drawing is made (the old one is untouched) in interior mode', /우리집 평면도 \(AI\)/.test(made.name) && made.mode === 'interior' && (await p.evaluate(() => App.projects.list ? App.projects.list().some((x) => x.name === '원래 도면') : true)), JSON.stringify({ n: made.name }));
    ok('walls are existing walls of a solid type; door, window and both rooms exist', made.walls === 5 && made.phase === 'keep' && /콘크리트/.test(made.type) && made.doors === '900/start/-1/여닫이' && made.windows === 1 && /^거실:\d+(\.\d)?,방:\d+(\.\d)?$/.test(made.rooms), JSON.stringify(made));
    ok('rooms have the right areas (about 5 × 6 m each, inside the walls)', made.rooms.split(',').every((r) => { const a = Number(r.split(':')[1]); return a > 25 && a < 31; }), made.rooms);
    ok('the original picture lies under the walls at the same scale (16 m wide, shifted so the walls match)', made.u && Math.abs(made.u.w - 16000) <= 250 && Math.abs(made.u.x + 2000) <= 120 && Math.abs(made.u.y + 2000) <= 120 && made.u.op < 0.6 && made.bx.minX === 0 && made.bx.minY === 0, JSON.stringify(made.u));
    await p.screenshot({ path: `${OUT}/79-ai-built.png` });
    const undo = await p.evaluate(() => { App.actions.undo(); App.actions.undo(); return [...App.doc.all()].filter((e) => e.type === 'wall').length; });
    ok('it can be undone (rooms, then walls)', undo === 0);
  }

  /* ══ 4) 크기를 알 수 없을 때 · 넣어 준 가로 · 새 벽으로 ══ */
  {
    handler = async () => streamOk({ ...PLAN, dimensions: [], doors: [], note: '치수 글자가 흐려서 읽지 못했습니다.' });
    await startImport();
    await waitDlg(/AI로 평면도 읽기/);
    await p.click('#aiPhase [data-v="new"]');
    await press('ok');
    let d = await waitDlg(/도면 크기/);
    ok('no readable dimensions and no door: it asks for the overall width', d && /전체 가로 길이/.test(d.text), JSON.stringify(d));
    await p.fill('#aiW2', '8000'); await press('ok');
    d = await waitDlg(/읽은 결과/);
    ok('then shows the result with that size and the AI note', d && /넣어 주신 전체 가로 길이/.test(d.text) && /8,000 mm/.test(d.text) && /치수 글자가 흐려서/.test(d.text), JSON.stringify(d));
    await press('ok'); await p.waitForTimeout(900);
    const r = await p.evaluate(() => { const w = [...App.doc.all()].filter((e) => e.type === 'wall'); return { n: w.length, phase: [...new Set(w.map((x) => x.phase || 'new'))].join(), span: Math.max(...w.flatMap((x) => [x.start.x, x.end.x])) - Math.min(...w.flatMap((x) => [x.start.x, x.end.x])), type: [...new Set(w.map((x) => (App.doc.get(x.typeId) || {}).name))].join() }; });
    ok('‘새로 세울 벽’ makes new walls of the current wall type, about 8 m wide', r.n === 5 && r.phase === 'new' && Math.abs(r.span - 7840) <= 160 && !/콘크리트/.test(r.type), JSON.stringify(r));
    // 처음부터 가로를 넣으면 그 값으로
    handler = async () => streamOk(PLAN);
    await startImport(); await waitDlg(/AI로 평면도 읽기/);
    await p.fill('#aiW', '12000'); await press('ok');
    d = await waitDlg(/읽은 결과/);
    const hint = calls[calls.length - 1].body.messages[0].content[1].text;
    ok('a width typed up front is told to the AI and used for the scale', /12000 mm/.test(hint) && /넣어 주신 전체 가로 길이/.test(d.text) && /12,000 mm/.test(d.text), JSON.stringify(d));
    await press('cancel');
    ok('버리기 leaves the drawing as it was', (await p.evaluate(() => [...App.doc.all()].filter((e) => e.type === 'wall').length)) === 5);
  }

  /* ══ 5) 잘못되는 경우: 베타 거절 → 다시, 거절, 평면도 아님, 키·한도·인터넷, 취소 ══ */
  {
    const tryRead = async (h, re = /읽지 못했습니다|읽은 결과|평면도를 찾지/) => { handler = h; const n0 = calls.length; await startImport(); await waitDlg(/AI로 평면도 읽기/); await press('ok'); const d = await waitDlg(re, 15000); return { d, n: calls.length - n0, last: calls[calls.length - 1] }; };
    let r = await tryRead(async (c) => (c.body && c.body.fallbacks ? apiError(400, 'invalid_request_error', 'fallbacks: Extra inputs are not permitted') : streamOk(PLAN)));
    ok('if the fallback beta is refused (400) it retries once without it', r.d && /읽은 결과/.test(r.d.title) && r.n === 2 && !('fallbacks' in r.last.body) && !/server-side-fallback/.test(r.last.headers['anthropic-beta'] || '') && r.last.body.output_config.format.type === 'json_schema', JSON.stringify({ n: r.n, t: r.d && r.d.title }));
    await press('cancel');
    r = await tryRead(async () => streamOk('', 'refusal'));
    ok('a refusal is reported plainly', r.d && /거절했습니다/.test(r.d.text), JSON.stringify(r.d)); await press('ok');
    r = await tryRead(async () => streamOk({ is_floor_plan: false, note: '고양이 사진입니다.', dimensions: [], walls: [], doors: [], windows: [], rooms: [] }));
    ok('a picture that is not a plan: says so, with the AI note', r.d && /평면도가 아닌 그림/.test(r.d.text) && /고양이 사진/.test(r.d.text), JSON.stringify(r.d)); await press('ok');
    r = await tryRead(async () => streamOk(JSON.stringify(PLAN).slice(0, 300), 'max_tokens'));
    ok('an answer cut off at the token limit is not used', r.d && /중간에 끊겼습니다/.test(r.d.text), JSON.stringify(r.d)); await press('ok');
    r = await tryRead(async () => apiError(401, 'authentication_error', 'invalid x-api-key'));
    ok('a rejected key points to the AI settings', r.d && /키가 맞지 않습니다/.test(r.d.text) && r.n === 1, JSON.stringify(r.d)); await press('ok');
    r = await tryRead(async () => apiError(429, 'rate_limit_error', 'rate limited'));
    ok('rate limit: says to try later', r.d && /한도/.test(r.d.text), JSON.stringify(r.d)); await press('ok');
    r = await tryRead(async () => apiError(400, 'invalid_request_error', 'Your credit balance is too low to access the Anthropic API.'));
    ok('a 400 for another reason (e.g. no credit) is shown with the server text after the single retry', r.d && /잔액/.test(r.d.text) && /credit balance is too low/.test(r.d.text) && r.n === 2, JSON.stringify({ d: r.d, n: r.n })); await press('ok');
    r = await tryRead(async () => 'abort');
    ok('no internet: says so', r.d && /인터넷에 연결되지 않아/.test(r.d.text), JSON.stringify(r.d)); await press('ok');
    // 취소: 답이 늦게 오는 동안 취소를 누름
    handler = async () => { await new Promise((res) => setTimeout(res, 2500)); return streamOk(PLAN); };
    const walls0 = await p.evaluate(() => [...App.doc.all()].filter((e) => e.type === 'wall').length), name0 = await p.evaluate(() => App.projects.current.name);
    await startImport(); await waitDlg(/AI로 평면도 읽기/); await press('ok');
    let d = await waitDlg(/읽는 중/);
    ok('while reading a waiting dialog with 취소 is shown', d && /읽는 중/.test(d.title) && d.ids === 'cancel', JSON.stringify(d));
    await press('cancel'); await p.waitForTimeout(3200);
    ok('cancel stops quietly: no dialog, no new drawing', (await dlg()) === null && (await p.evaluate(() => App.projects.current.name)) === name0 && (await p.evaluate(() => [...App.doc.all()].filter((e) => e.type === 'wall').length)) === walls0 && (await p.evaluate(() => window.__aiDone)) == null);
  }

  /* ══ 6) 연결하지 않았을 때 · 키 지우기 · 메뉴 ══ */
  {
    await p.evaluate(() => { App.ai.settingsDialog(); }); await p.waitForTimeout(300); // (창이 닫힐 때까지 기다리는 약속을 돌려주지 않게)
    let d = await dlg();
    ok('connected: the dialog offers 키 지우기 and shows the key masked', d && d.ids === 'clear,cancel,save' && /sk-ant-…|sk-ant-a…/.test(d.text) && !d.text.includes(KEY), JSON.stringify(d));
    await press('clear');
    ok('키 지우기 removes the key from the device', !(await p.evaluate(() => (JSON.parse(localStorage.getItem('hjdm.ai') || '{}')).key)) && !(await p.evaluate(() => App.ai.connected())));
    const n0 = calls.length;
    await p.click('#btnFile'); await p.waitForTimeout(150); await p.click('#menuAiPlan'); await p.waitForTimeout(300);
    d = await dlg();
    ok('file menu → AI로 평면도 읽기 without a key: explains and offers to connect (nothing is sent)', d && /Claude API 키/.test(d.text) && /사진 밑그림/.test(d.text) && d.ids === 'cancel,go' && calls.length === n0, JSON.stringify(d));
    await press('cancel');
  }

  /* ══ 7) 휴대폰 (접은 화면) ══ */
  {
    const c2 = await browser.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await c2.addInitScript(() => { try { localStorage.setItem('hjdm.foldHint', '1'); const o = JSON.parse(localStorage.getItem('hjdm.settings') || '{}'); o.phoneTop = 'fold'; o.phoneTools = 'fold'; localStorage.setItem('hjdm.settings', JSON.stringify(o)); } catch (e) { /* */ } }); // 접은 기본 화면으로 (legacybars가 넣은 ‘늘 보이기’를 되돌림)
    const m = await c2.newPage();
    m.on('pageerror', (e) => errors.push(String(e.stack)));
    await m.goto(URL); await m.waitForTimeout(700);
    await m.tap('#btnTop'); await m.waitForTimeout(250); await m.tap('#btnFile'); await m.waitForTimeout(250);
    const it = await m.evaluate(() => { const b = document.getElementById('menuAiPlan'), r = b.getBoundingClientRect(); return { w: r.width, h: Math.round(r.height), inside: r.left >= 0 && r.right <= innerWidth }; });
    ok('phone: the menu item is reachable from ☰ → 파일', it.w > 100 && it.h >= 40 && it.inside, JSON.stringify(it));
    await m.tap('#menuAiPlan'); await m.waitForTimeout(350);
    const md = await m.evaluate(() => ({ open: !document.getElementById('dialog').hidden, top: document.documentElement.classList.contains('top-open'), w: document.querySelector('#dialog .modal-card').getBoundingClientRect().width }));
    ok('phone: choosing it closes the panel and opens the dialog inside the screen', md.open && !md.top && md.w <= 360, JSON.stringify(md));
    await m.screenshot({ path: `${OUT}/79-ai-phone.png` });
    await c2.close();
  }

  ok('no console errors', errors.length === 0, errors.slice(0, 3).join(' || '));
  await browser.close();
  const pass = results.filter((r) => r.startsWith('PASS')).length;
  console.log(`\n${pass}/${results.length} passed`);
  process.exit(pass === results.length ? 0 : 1);
})().catch((e) => { console.error('CRASH', e); process.exit(2); });
