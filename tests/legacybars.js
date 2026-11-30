// 3.9 이전 시험들: 휴대폰 막대를 ‘늘 보이기’(3.8까지의 배치)로 두고 돌림 — 접어 둔 기본 화면은 check78이 따로 봄.
// 설정에 아직 값이 없을 때만 넣으므로, 시험이 스스로 접기로 바꾼 것은 그대로 남음
const pw = require('playwright');
const INIT = () => {
  try {
    const k = 'hjdm.settings', s = JSON.parse(localStorage.getItem(k) || '{}') || {};
    if (!('phoneTop' in s)) { s.phoneTop = 'open'; s.phoneTools = 'open'; localStorage.setItem(k, JSON.stringify(s)); }
    localStorage.setItem('hjdm.foldHint', '1');
  } catch (e) { /* 저장이 막힌 곳 */ }
};
const launch = pw.chromium.launch.bind(pw.chromium);
pw.chromium.launch = async (...a) => {
  const b = await launch(...a);
  const nc = b.newContext.bind(b);
  b.newContext = async (...x) => { const c = await nc(...x); await c.addInitScript(INIT); return c; };
  b.newPage = async (...x) => { const c = await b.newContext(...x); return c.newPage(); };
  return b;
};
